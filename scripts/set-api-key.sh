#!/usr/bin/env bash
# Guarda la API key de Anthropic que copiaste (está en el portapapeles) en web/.env.local.
# No la muestra en pantalla ni la manda a ningún lado salvo a Anthropic, para comprobar que funciona.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/web/.env.local"

KEY="$(pbpaste | tr -d '[:space:]')"
if [[ ! "$KEY" =~ ^sk-ant-[A-Za-z0-9_-]{20,}$ ]]; then
  echo "✗ Lo que tienes copiado no parece una API key de Anthropic (debe empezar con sk-ant-)."
  echo "  Copia la llave desde la consola de Anthropic y vuelve a correr este comando."
  exit 1
fi

echo "→ Probando la llave con Anthropic…"
code="$(curl -s -o /dev/null -w '%{http_code}' https://api.anthropic.com/v1/models \
  -H "x-api-key: $KEY" -H "anthropic-version: 2023-06-01")"
if [ "$code" != "200" ]; then
  echo "✗ Anthropic rechazó la llave (código $code). Revisa que esté activa y que la organización tenga saldo."
  exit 1
fi

touch "$ENV_FILE"
chmod 600 "$ENV_FILE"
grep -v '^ANTHROPIC_API_KEY=' "$ENV_FILE" > "$ENV_FILE.tmp" || true
echo "ANTHROPIC_API_KEY=$KEY" >> "$ENV_FILE.tmp"
mv "$ENV_FILE.tmp" "$ENV_FILE"
chmod 600 "$ENV_FILE"
printf '' | pbcopy   # limpia el portapapeles
echo "✓ Llave guardada en web/.env.local (termina en …${KEY: -4}). Portapapeles limpiado."
echo "  Reinicia la app (Ctrl+C y ./start.sh) para que tome la llave."
