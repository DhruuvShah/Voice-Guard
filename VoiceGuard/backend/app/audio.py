"""Decode short recordings in memory and score speech with two local detectors."""

from collections.abc import Iterator
from dataclasses import dataclass
from functools import lru_cache
from hashlib import file_digest
from io import BytesIO
from math import ceil
from os import getenv
from pathlib import Path
from threading import Lock
from typing import BinaryIO

import av
import numpy as np
import onnxruntime as ort
import webrtcvad

ROOT = Path(__file__).resolve().parents[2]
MODEL = ROOT / "backend/models/dhwani.onnx"
CHECKSUM = "d1c232bf4d7990526804b375c15804c0ee4e9b566478b908c5a57431491b7342"
RATE = 16_000
FRAME, HOP = 480, 3 * RATE
DHWANI_WINDOW, TROPA_WINDOW = 3 * RATE, 6 * RATE
MIN_CLIP, MIN_VOICED_FRAMES = RATE * 3 // 2, 35
# Tropa's published serving_head.json defines the calibration and operating points.
AI_THRESHOLD, HUMAN_THRESHOLD = 0.9614021873019508, 0.2
TOP_FRACTION = 0.3
MAX_BYTES, MAX_SECONDS = 50_000_000, 60
FORMATS = {".mp3": "mp3", ".m4a": "mov", ".ogg": "ogg", ".wav": "wav"}
# Only one CPU inference job may hold the model and decoder at once.
inference_lock = Lock()


@dataclass
class Result:
    seconds: float
    verdict: str
    confidence: float | None
    reason: str
    segments: int = 0
    dhwani: float | None = None
    tropa: float | None = None
    method: str = "tropa-v1"


def decode(stream: BinaryIO, filename: str) -> np.ndarray:
    suffix = Path(filename).suffix.lower()
    if suffix not in FORMATS:
        raise ValueError("Choose an MP3, WAV, M4A or OGG file.")
    if stream.seek(0, 2) > MAX_BYTES:
        raise ValueError("Choose a file up to 50 MB.")
    stream.seek(0)
    chunks = []
    length = 0
    try:
        # Force the demuxer and disable external media references.
        with av.open(
            BytesIO(stream.read()),
            format=FORMATS[suffix],
            options={"protocol_whitelist": "pipe"},
        ) as media:
            if not media.streams.audio or media.streams.video and suffix != ".mp3":
                raise ValueError("Upload an audio-only recording.")
            track = media.streams.audio[0]
            convert = av.AudioResampler(format="s16", layout="mono", rate=RATE)
            for frame in media.decode(track):
                for pcm in convert.resample(frame):
                    length += pcm.samples
                    if length > MAX_SECONDS * RATE:
                        raise ValueError("Choose a recording of 60 seconds or less.")
                    chunks.append(pcm.to_ndarray().ravel())
            chunks.extend(pcm.to_ndarray().ravel() for pcm in convert.resample(None))
    except (av.error.FFmpegError, EOFError, OSError, OverflowError) as exc:
        raise ValueError(
            "Could not read this recording. Check its file format."
        ) from exc
    if not chunks:
        raise ValueError("The recording is empty.")
    return np.concatenate(chunks)


@lru_cache(maxsize=2)
def model(path=MODEL):
    checksum = (
        CHECKSUM
        if path == MODEL
        else "3fbd370c4087895574ea9c8b4f8651b6888a117fe044cbda88825766fe7baefe"
    )
    opts = ort.SessionOptions()
    if getenv("VOICEGUARD_HOSTED") == "1":
        # The build verifies both original files before separating their tensors.
        opts.intra_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
        opts.add_session_config_entry("session.disable_prepacking", "1")
    else:
        with path.open("rb") as f:
            if file_digest(f, "sha256").hexdigest() != checksum:
                raise RuntimeError("Model integrity check failed.")
        opts.intra_op_num_threads = 4
    return ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])


def dhwani_score(audio: np.ndarray) -> float:
    # Reproduce the training normalization on each three-second window.
    x = np.pad(audio, (0, DHWANI_WINDOW - len(audio))).astype(np.float32) / 32768
    x = (x - x.mean()) / np.sqrt(x.var() + 1e-5)
    session = model()
    logits = session.run(
        None, {session.get_inputs()[0].name: x[None].astype(np.float32)}
    )[0][0]
    weights = np.exp(logits - logits.max())
    return float(weights[1] / weights.sum())


def tropa_logit(clip: np.ndarray) -> float:
    # The model normalizes its input internally.
    session = model(MODEL.with_name("tropa.onnx"))
    x = clip[None].astype(np.float32) / 32768
    return session.run(None, {"wav": x})[0].item()


def calibrate(logit: float) -> float:
    value = 1.4467909565475723 * logit + 1.3162840910986644
    return float(np.exp(-np.logaddexp(0, -value)))


def classify(seconds: float, logits: list[float], dhwani: float | None) -> Result:
    if not logits:
        return Result(
            seconds,
            "Inconclusive",
            None,
            "Too little clear speech. Try six seconds of speech in a quiet room.",
        )
    if not np.isfinite(logits).all() or (dhwani is not None and not 0 <= dhwani <= 1):
        raise RuntimeError("Invalid model output")
    # Tropa calibrates the average of the strongest raw outputs.
    ordered = sorted(logits)
    k = ceil(len(ordered) * TOP_FRACTION)
    score = calibrate(float(np.mean(ordered[-k:])))
    lowest, highest = calibrate(ordered[0]), calibrate(ordered[-1])
    result = Result(seconds, "Inconclusive", None, "", len(logits), dhwani, score)
    if lowest <= HUMAN_THRESHOLD and highest >= AI_THRESHOLD:
        result.reason = (
            "Some parts sound human and others synthetic. Check each part separately."
        )
    elif score >= AI_THRESHOLD:
        result.verdict = "Likely AI-generated"
        result.confidence = score
        result.reason = "Tropa found patterns typical of synthetic speech."
        if dhwani is not None and dhwani <= HUMAN_THRESHOLD:
            result.reason += " Dhwani leaned human, so treat the result with caution."
    elif score <= HUMAN_THRESHOLD and highest < 0.5:
        result.verdict = "Likely human"
        result.confidence = 1 - score
        result.reason = "Tropa found patterns typical of human speech."
        if dhwani is not None and dhwani >= 0.8:
            result.reason += " Dhwani disagreed, so treat the result with caution."
    else:
        result.reason = "The model is uncertain. Try a longer, clearer recording."
    return result


def speech_windows(
    samples: np.ndarray, voiced: list[bool], width: int
) -> Iterator[np.ndarray]:
    # Include the end of the recording once, without padding a short tail with silence.
    last = max(0, len(samples) - width)
    for start in [*range(0, last, HOP), last]:
        clip = samples[start : start + width]
        first = start // FRAME
        frames = voiced[first : first + len(clip) // FRAME]
        if len(clip) >= MIN_CLIP and sum(frames) >= MIN_VOICED_FRAMES:
            yield clip


def analyze(stream: BinaryIO, filename: str) -> Result:
    with inference_lock:
        samples = decode(stream, filename)
        vad = webrtcvad.Vad(2)
        # Run stateful VAD once in time order, including quiet speech.
        voiced = [
            vad.is_speech(samples[i : i + FRAME].tobytes(), RATE)
            for i in range(0, len(samples) - FRAME + 1, FRAME)
        ]
        logits = [tropa_logit(w) for w in speech_windows(samples, voiced, TROPA_WINDOW)]
        checks = [dhwani_score(w) for w in speech_windows(samples, voiced, DHWANI_WINDOW)]
        dhwani = float(np.mean(checks)) if checks else None
        return classify(round(len(samples) / RATE, 2), logits, dhwani)
