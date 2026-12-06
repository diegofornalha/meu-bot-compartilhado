#!/bin/sh
# Liga o módulo: marca que esta máquina tem o Claude Code Compartilhado. Não sobe nada: só confere os requisitos
# (comandos node e claude) e limpa o que a versão com página (0.1.0) deixou rodando.
# Quem roda é o meu-bot (página Módulos), neste Mac ou por SSH numa cópia desta pasta: nada aqui olha para fora dela.
# Recebe MODULO_DIR (pasta do módulo na máquina). Pode rodar de novo à vontade: versão nova chama de novo.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
command -v node >/dev/null 2>&1 || { echo "falta o Node 20 ou mais novo nesta máquina (comando node)"; exit 2; }
command -v claude >/dev/null 2>&1 || { echo "falta o Claude Code nesta máquina (comando claude)"; exit 2; }
mkdir -p "$MODULO_DIR"
chmod go-rwx "$MODULO_DIR"
limpar_restos
echo "$ID=ligado (as contas ficam em Tutoriais > Mais contas do Claude)"
