#!/usr/bin/env bash
# Instala el servicio de voz local (reconocimiento con Whisper + voz con Kokoro).
# Requiere un Mac con chip Apple (M1/M2/M3/M4). Se corre una sola vez.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"

if ! command -v uv >/dev/null; then
  echo "→ Instalando uv (gestor de Python)…"
  curl -LsSf https://astral.sh/uv/install.sh | sh
fi
if ! command -v ffmpeg >/dev/null; then
  echo "→ Instalando ffmpeg…"
  uv tool install static-ffmpeg && static_ffmpeg_paths >/dev/null
  ln -sf "$(static_ffmpeg_paths | grep -o '/[^ ]*ffmpeg$' | head -1)" "$HOME/.local/bin/ffmpeg" 2>/dev/null || true
fi

echo "→ Creando entorno de Python 3.12…"
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt

mkdir -p models
base="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
[ -f models/kokoro-v1.0.onnx ] || curl -L -o models/kokoro-v1.0.onnx "$base/kokoro-v1.0.onnx"
[ -f models/voices-v1.0.bin ] || curl -L -o models/voices-v1.0.bin "$base/voices-v1.0.bin"

echo "→ Descargando el modelo de reconocimiento de voz (≈1,6 GB, solo la primera vez)…"
.venv/bin/python -c "import mlx_whisper, numpy as np; mlx_whisper.transcribe(np.zeros(16000, dtype=np.float32), path_or_hf_repo='mlx-community/whisper-large-v3-turbo', language='es')"
echo "✓ Voz instalada."
