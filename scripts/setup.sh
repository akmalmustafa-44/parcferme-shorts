#!/usr/bin/env bash
# One-time setup: Remotion studio deps, Python venv, offline Kokoro TTS model (fallback voice).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "==> studio (npm)"
(cd studio && npm install --no-audit --no-fund)

echo "==> .venv (numpy, scipy, soundfile, kokoro-onnx)"
[[ -d .venv ]] || python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt

echo "==> Kokoro TTS model (offline voiceover fallback, ~350 MB)"
mkdir -p models
BASE="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [[ -s "models/$f" ]] || curl -fL --retry 3 -o "models/$f" "$BASE/$f"
done
command -v ffmpeg >/dev/null || echo "WARNING: ffmpeg not found on PATH (required)"
echo "==> setup complete"
