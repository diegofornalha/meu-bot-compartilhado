#!/bin/sh
# Desliga o módulo: para a página. Nunca apaga os dados (~/.local/share/<produto>).
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
parar
echo "$ID=parado (os dados ficaram em ${MODULO_DADOS:-$HOME/.local/share/${MODULO_PRODUTO:-meu-bot-compartilhado}})"
