"""Fetch pinned detector weights for a fresh checkout or a Vercel build."""

from argparse import ArgumentParser
from hashlib import file_digest
from pathlib import Path
from shutil import copyfileobj
from urllib.request import Request, urlopen

DEST = Path(__file__).resolve().parents[1] / "VoiceGuard/backend/models"
MODELS = {
    "tropa": (
        "ali-kuba/tropa-voice-mini-onnx/resolve/"
        "25f5b204da15e552c35e4a35cbdc2667b3d7f8eb/model_int8.onnx",
        "3fbd370c4087895574ea9c8b4f8651b6888a117fe044cbda88825766fe7baefe",
    ),
    "dhwani": (
        "ayush2635/Dhwani-Multilingual-Deepfake-Audio-Detection-Model/resolve/"
        "ee0187142973e1f02050e47d2a31c55ee0263065/best_model.onnx",
        "d1c232bf4d7990526804b375c15804c0ee4e9b566478b908c5a57431491b7342",
    ),
}


def fetch(name, source, checksum):
    path = DEST / f"{name}.onnx"
    tmp = path.with_suffix(".onnx.part")
    try:
        if not path.exists():
            print(f"Fetching {name}", flush=True)
            req = Request("https://huggingface.co/" + source + "?download=true")
            with urlopen(req, timeout=120) as response, tmp.open("wb") as output:
                copyfileobj(response, output, 1024 * 1024)
        with (path if path.exists() else tmp).open("rb") as stream:
            if file_digest(stream, "sha256").hexdigest() != checksum:
                raise ValueError(f"Invalid {name} model checksum")
        if not path.exists():
            tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    return path


def externalize(path):
    # Keep tensor bytes unchanged and let ONNX Runtime map them from disk.
    import onnx

    model = onnx.load(path)
    onnx.save_model(
        model, path, save_as_external_data=True, all_tensors_to_one_file=True,
        location=path.name + ".data", size_threshold=65536,
    )


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--external", action="store_true", help="For disposable builds only")
    args = parser.parse_args()
    for name, (source, checksum) in MODELS.items():
        model_file = fetch(name, source, checksum)
        if args.external:
            externalize(model_file)
