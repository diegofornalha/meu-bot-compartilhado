#!/bin/sh
# Liga o módulo: grava na pasta dele o regras.md (como o agente usa o Navegador da pessoa no Claude Code Compartilhado)
# e o turno.json, que o backend do meu-bot só junta ao turno de quem tem o adicional Navegador do agente. Não sobe
# serviço nenhum e não instala o Navegador: o lado da máquina dele quem prepara é o app, ao ligar o 🤖 no Navegador.
# Quem roda é o meu-bot (página Módulos), neste Mac ou por SSH numa cópia desta pasta: nada aqui olha para fora dela.
# Recebe MODULO_DIR (pasta do módulo na máquina). Pode rodar de novo à vontade: versão nova chama de novo.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
mkdir -p "$MODULO_DIR"
chmod go-rwx "$MODULO_DIR"
# As regras antes do turno.json: o backend só passa a ver o módulo novo quando as duas partes já estão no lugar.
cp -f "$AQUI/regras.md" "$MODULO_DIR/regras.md.novo"
chmod 600 "$MODULO_DIR/regras.md.novo"
mv -f "$MODULO_DIR/regras.md.novo" "$MODULO_DIR/regras.md"
gravar_turno
V=$(backend_versao)
if [ -n "$V" ] && ! versao_ge "$V" "$BACKEND_MIN"; then
  echo "aviso: o backend desta máquina é o $V e o Navegador pelo adicional chega no $BACKEND_MIN: até atualizar, só o Pro o libera"
fi
[ -f "$NAV_MCP" ] || echo "aviso: o Navegador ainda não foi preparado nesta máquina: abra o Navegador no app e ligue o 🤖 (ele prepara sozinho)"
echo "$ID=ligado (com o adicional Navegador do agente, abra o Navegador na lateral do app e ligue o 🤖)"
