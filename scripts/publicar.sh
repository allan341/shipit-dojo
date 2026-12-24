#!/usr/bin/env bash
# Deja el Dojo disponible por internet con https (para que el micrófono funcione en otros
# computadores) usando un túnel de Cloudflare desde este Mac. La voz y los datos siguen aquí.
# Uso: ./scripts/publicar.sh      → levanta la app si no está, abre el túnel e imprime el link.
# El túnel (https://….trycloudflare.com) cambia cada vez, pero el link fijo de workers.dev
# (deploy/worker) se actualiza solo para apuntar al túnel nuevo.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.local/bin:$HOME/.asdf/shims:$PATH"
PORT="${PORT:-3000}"
mkdir -p logs

command -v cloudflared >/dev/null || { echo "✗ Falta cloudflared (https://github.com/cloudflare/cloudflared/releases)."; exit 1; }

# 1) App
if ! curl -s -m 3 -o /dev/null "http://127.0.0.1:$PORT/login"; then
  echo "→ Levantando la app…"
  nohup ./start.sh >logs/app.log 2>&1 &
  for _ in $(seq 1 120); do
    curl -s -m 2 -o /dev/null "http://127.0.0.1:$PORT/login" && break
    sleep 2
  done
  curl -s -m 3 -o /dev/null "http://127.0.0.1:$PORT/login" || { echo "✗ La app no levantó, ver logs/app.log"; exit 1; }
fi
echo "✓ App corriendo en el puerto $PORT."

# 2) Túnel (cierra uno anterior de este mismo script, si quedó abierto)
if [ -f logs/tunnel.pid ] && kill -0 "$(cat logs/tunnel.pid)" 2>/dev/null; then kill "$(cat logs/tunnel.pid)"; sleep 1; fi
: >logs/tunnel.log
nohup cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" >logs/tunnel.log 2>&1 &
echo $! >logs/tunnel.pid
URL=""
for _ in $(seq 1 30); do
  URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' logs/tunnel.log | head -1 || true)"
  [ -n "$URL" ] && break
  sleep 1
done
[ -n "$URL" ] || { echo "✗ El túnel no entregó un link, ver logs/tunnel.log"; exit 1; }
echo "$URL" >logs/url-publica.txt

# 3) Que el Mac no se duerma mientras el túnel esté abierto
nohup caffeinate -ims -w "$(cat logs/tunnel.pid)" >/dev/null 2>&1 &

# 4) Link fijo: el Worker de workers.dev pasa a apuntar al túnel nuevo
FIXED=""
if (cd deploy/worker && WRANGLER_HIDE_BANNER=true npx --yes wrangler@4 deploy --var "ORIGIN:$URL" >"$ROOT/logs/worker.log" 2>&1); then
  FIXED="$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' logs/worker.log | head -1 || true)"
fi

if [ -n "$FIXED" ]; then
  echo "$FIXED" >logs/url-fija.txt
  echo "✓ Dojo publicado en: $FIXED"
  echo "  (túnel de hoy: $URL; el Mac debe seguir prendido y conectado)"
else
  echo "⚠ No se pudo actualizar el link fijo (ver logs/worker.log). Link de hoy: $URL"
fi
