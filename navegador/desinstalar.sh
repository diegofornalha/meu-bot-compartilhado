#!/bin/sh
# Desliga o módulo: tira o turno.json e o regras.md (o agente deixa de receber as regras do Navegador). Não mexe no
# Navegador do app, no MCP dele nem no adicional: quem tem o adicional continua com a página Navegador no app.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
rm -f "$MODULO_DIR/turno.json" "$MODULO_DIR/turno.json.novo" "$MODULO_DIR/regras.md" "$MODULO_DIR/regras.md.novo"
echo "$ID=desligado (o Navegador do app continua como estava)"
