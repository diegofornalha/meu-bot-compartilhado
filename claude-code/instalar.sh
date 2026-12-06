#!/bin/sh
# Liga o módulo: copia o serviço e a página para a pasta do módulo na máquina e sobe a página só em 127.0.0.1:<PORTA>.
# Quem roda é o meu-bot (página Módulos), neste Mac ou por SSH numa cópia desta pasta: nada aqui olha para fora dela.
# Recebe MODULO_DIR (pasta do módulo na máquina), MODULO_PAGINA_TOKEN (arquivo com o token da página), MODULO_OPCOES
# (opcoes.json), MODULO_PRODUTO e MODULO_VERSAO. Pode rodar de novo à vontade: opção salva e versão nova chamam de novo.
set -eu
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
: "${MODULO_DIR:?rode pelo meu-bot (página Módulos): falta MODULO_DIR}"
: "${MODULO_PAGINA_TOKEN:?rode pelo meu-bot (página Módulos): falta MODULO_PAGINA_TOKEN}"
command -v node >/dev/null 2>&1 || { echo "falta o Node 20 ou mais novo nesta máquina (comando node)"; exit 2; }
PRODUTO=${MODULO_PRODUTO:-meu-bot-compartilhado}
# Os dados ficam fora da pasta do módulo e do repositório: baixar, atualizar ou desligar nunca apaga trabalho.
DADOS=${MODULO_DADOS:-$HOME/.local/share/$PRODUTO}
mkdir -p "$MODULO_DIR" "$DADOS"
chmod go-rwx "$MODULO_DIR" "$DADOS"

# Cópia inteira ou nenhuma: monta ao lado e troca.
rm -rf "$MODULO_DIR/app.novo"; mkdir "$MODULO_DIR/app.novo"
cp -R "$AQUI/servico" "$AQUI/pagina" "$MODULO_DIR/app.novo/"
parar
rm -rf "$MODULO_DIR/app"; mv "$MODULO_DIR/app.novo" "$MODULO_DIR/app"

# Vigia: um laço em volta do node que sobe a página de novo se ela sair. O PID do laço fica em servico.pid; ao receber
# o sinal de parada ele leva a página junto.
export PORTA MODULO_PAGINA_TOKEN MODULO_PRODUTO="$PRODUTO" MODULO_VERSAO="${MODULO_VERSAO:-}" MODULO_OPCOES="${MODULO_OPCOES:-$MODULO_DIR/opcoes.json}" MODULO_DADOS="$DADOS"
nohup sh -c 'echo $$ >"$1"; trap "kill \$F 2>/dev/null; exit 0" TERM INT; while :; do node "$2" & F=$!; wait $F; echo "[vigia] a página saiu; volta em 3 s"; sleep 3; done' vigia "$MODULO_DIR/servico.pid" "$MODULO_DIR/app/servico/servidor.mjs" >"$MODULO_DIR/servico.log" 2>&1 &

i=0; while [ $i -lt 40 ]; do porta_aberta && { echo "$ID=no-ar porta=$PORTA"; exit 0; }; sleep 0.25; i=$((i+1)); done
echo "a página não subiu em 127.0.0.1:$PORTA: $(tail -n 3 "$MODULO_DIR/servico.log" | tr '\n' ' ')"; exit 3
