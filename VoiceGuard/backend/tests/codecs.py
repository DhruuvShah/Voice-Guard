"""Encode four seconds in three containers, then measure the production decoder."""

import json
from io import BytesIO

import av
import numpy as np

from app.audio import RATE, decode


def duration(ext, codec, fmt):
    target = BytesIO()
    frame = av.AudioFrame.from_ndarray(np.zeros((1, RATE * 4), dtype=np.int16), layout="mono")
    frame.sample_rate = RATE
    with av.open(target, "w", format=fmt) as output:
        track = output.add_stream(codec, rate=48000)
        track.layout = "mono"
        output.mux(track.encode(frame))
        output.mux(track.encode())
    return len(decode(target, "voice." + ext)) / RATE


formats = [("mp3", "mp3", "mp3"), ("m4a", "aac", "mp4"), ("ogg", "libopus", "ogg")]
print(json.dumps([duration(*entry) for entry in formats]))
