#!/usr/bin/env bash
# Arranca a versão de produção (build standalone) com as variáveis do .env.
set -euo pipefail
cd "$(dirname "$0")/.."
cp -r public .next/standalone/ 2>/dev/null || true
cp -r .next/static .next/standalone/.next/
set -a; [ -f .env ] && . ./.env; set +a
exec node .next/standalone/server.js
