#!/usr/bin/env bash
# Levanta el Dojo completo: servicio de voz (puerto 8787) + app web (puerto 3000).
# Uso: ./start.sh          → modo normal (compila la app la primera vez)
#      ./start.sh --dev    → modo desarrollo (recarga al editar código)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="$HOME/.local/bin:$HOME/.asdf/shims:$PATH"
mkdir -p "$ROOT/logs"
PORT="${PORT:-3000}"

# 1) Voz
if curl -s -m 2 http://127.0.0.1:8787/health >/dev/null 2>&1; then
  echo "✓ Servicio de voz ya estaba corriendo."
elif [ -x "$ROOT/voice/.venv/bin/python" ]; then
  echo "→ Iniciando servicio de voz…"
  (cd "$ROOT/voice" && nohup .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port 8787 >"$ROOT/logs/voice.log" 2>&1 &)
else
  echo "⚠ Servicio de voz no instalado (corre ./voice/setup.sh). La app usará la voz del navegador."
fi

# 2) App web
cd "$ROOT/web"
[ -d node_modules ] || npm install
export DOJO_INSECURE_COOKIES=1   # app local por http
if [ "${1:-}" = "--dev" ]; then
  exec npx next dev -p "$PORT"
fi
if [ ! -f .next/BUILD_ID ] || [ -n "$(find src -newer .next/BUILD_ID -type f | head -1)" ]; then
  echo "→ Compilando la app (toma ~1 minuto)…"
  npx next build >"$ROOT/logs/build.log" 2>&1 || { echo "✗ Falló la compilación, ver logs/build.log"; exit 1; }
fi
echo "✓ Abre http://localhost:$PORT"
exec npx next start -p "$PORT"
