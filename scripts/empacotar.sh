#!/usr/bin/env bash
# Junta num zip tudo o que o App Service precisa: servidor standalone, ficheiros estáticos, migrações e arranque.js.
set -euo pipefail
cd "$(dirname "$0")/.."
S=.next/standalone
cp -r public "$S/" 2>/dev/null || true
mkdir -p "$S/.next" && cp -r .next/static "$S/.next/"
rm -rf "$S/drizzle" && cp -r drizzle "$S/drizzle"
rm -f "$S/.env" # as variáveis vêm das definições do App Service
(cd "$S" && zip -qr ../../pacote.zip .)
echo "pacote.zip: $(du -h pacote.zip | cut -f1)"
