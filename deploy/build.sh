#!/usr/bin/env bash
set -euo pipefail

(cd VoiceGuard && VITE_HOSTED=1 npm run build && cp -R demo frontend/dist/)

# Bundle a relocatable Linux interpreter alongside the Node function.
python3 -m pip install -q --target /tmp/vg-tools uv
uv=/tmp/vg-tools/bin/uv
export UV_PYTHON_INSTALL_DIR=/tmp/vg-python UV_PYTHON_BIN_DIR=/tmp/vg-bin UV_PYTHON_DOWNLOADS=manual
"$uv" python install 3.12
cp -a /tmp/vg-python/cpython-3.12.*-linux-x86_64-gnu runtime
python=runtime/bin/python3.12
"$uv" pip install --python "$python" --target runtime/lib/python3.12/site-packages \
  $(grep -E '^(av|numpy|onnxruntime|webrtcvad-wheels)==' VoiceGuard/backend/requirements.txt)
"$uv" pip install --python "$python" --target /tmp/vg-onnx onnx
PYTHONPATH=/tmp/vg-onnx "$python" deploy/models.py --external
du -sh runtime VoiceGuard/backend/models
