#!/bin/sh
# Liga o módulo: a partir daqui o Claude Code desta máquina compartilhada trabalha no computador da pessoa, pela ponte
# "Este computador" do app, e não grava nada aqui. Não sobe serviço nenhum: confere os requisitos (comandos node, claude
# e ssh-mcp-stdio) e grava na pasta do módulo o turno.json (os MCPs `computador` e `imagem`, as ferramentas bloqueadas),
# o imagem-mcp.mjs (o MCP que mostra imagens ao agente), o regras.md, que o backend do meu-bot lê a cada turno do
# agente, e o maquina.json (a versão do Claude Code, para o agente responder
# sem rodar comando aqui). Também limpa o que a versão com página (0.1.0) deixou.
# Quem roda é o meu-bot (página Módulos), neste Mac ou por SSH numa cópia desta pasta: nada aqui olha para fora dela.
# Recebe MODULO_DIR (pasta do módulo na máquina). Pode rodar de novo à vontade: versão nova chama de novo.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
command -v node >/dev/null 2>&1 || { echo "falta o Node 20 ou mais novo nesta máquina (comando node)"; exit 2; }
command -v claude >/dev/null 2>&1 || { echo "falta o Claude Code nesta máquina (comando claude)"; exit 2; }
command -v "$MCP_SSH" >/dev/null 2>&1 || { echo "falta o MCP de SSH nesta máquina (comando $MCP_SSH): quem administra a máquina instala"; exit 2; }
mkdir -p "$MODULO_DIR"
chmod go-rwx "$MODULO_DIR"
limpar_restos
# O MCP `imagem` e as regras antes do turno.json: o backend só passa a ver o módulo novo quando tudo já está no lugar.
cp -f "$AQUI/$MCP_IMAGEM" "$MODULO_DIR/$MCP_IMAGEM.novo"
chmod 600 "$MODULO_DIR/$MCP_IMAGEM.novo"
mv -f "$MODULO_DIR/$MCP_IMAGEM.novo" "$MODULO_DIR/$MCP_IMAGEM"
cp -f "$AQUI/regras.md" "$MODULO_DIR/regras.md.novo"
chmod 600 "$MODULO_DIR/regras.md.novo"
mv -f "$MODULO_DIR/regras.md.novo" "$MODULO_DIR/regras.md"
gravar_turno
# O que o agente responde sobre esta máquina (ele não roda comando aqui): a versão do Claude Code, lida agora.
C=$(claude_versao)
[ -z "$C" ] || gravar_maquina "$C"
V=$(backend_versao)
if [ -z "$V" ]; then
  echo "aviso: não achei a versão do backend do meu-bot nesta máquina; a trava de ferramentas precisa do backend $BACKEND_MIN ou mais novo"
elif ! versao_ge "$V" "$BACKEND_MIN"; then
  echo "aviso: o backend desta máquina é o $V e a trava de ferramentas chega no $BACKEND_MIN: até atualizar, o agente ainda consegue gravar nesta máquina"
fi
command -v ssh >/dev/null 2>&1 || echo "aviso: esta máquina não tem o comando ssh: o agente trabalha no computador da pessoa, mas não consegue ver imagens de lá (quem administra a máquina instala o openssh-client)"
echo "$ID=ligado (o agente trabalha no computador da pessoa: ligue Este computador na lateral do app)"
