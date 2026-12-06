#!/bin/sh
# Desliga o módulo. Não há serviço para parar: só limpa o que a versão com página (0.1.0) deixou. Não mexe no Claude
# Code da máquina nem em conta nenhuma.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
limpar_restos
echo "$ID=desligado (o Claude Code e as contas desta máquina continuam como estavam)"
