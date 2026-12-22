#!/bin/sh
# Desliga o módulo: tira o turno.json, o regras.md e o imagem-mcp.mjs (o agente volta a ser o da máquina, sem os MCPs
# `computador` e `imagem` e sem a trava de ferramentas) e limpa o que a versão com página (0.1.0) deixou. Não há serviço para parar. Não mexe no Claude
# Code da máquina, em conta nenhuma nem na ponte "Este computador" (ela é do app).
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
limpar_restos
rm -f "$MODULO_DIR/turno.json" "$MODULO_DIR/turno.json.novo" "$MODULO_DIR/regras.md" "$MODULO_DIR/regras.md.novo" \
  "$MODULO_DIR/maquina.json" "$MODULO_DIR/maquina.json.novo" "$MODULO_DIR/$MCP_IMAGEM" "$MODULO_DIR/$MCP_IMAGEM.novo"
echo "$ID=desligado (o Claude Code e as contas desta máquina continuam como estavam)"
