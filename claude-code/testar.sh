#!/bin/sh
# Teste do módulo (contrato do meu-bot): uma linha "ferramenta<TAB>nome<TAB>descrição" por coisa que o módulo oferece
# e, no fim, "teste=ok" ou "teste=erro <motivo>" (o motivo aparece para a pessoa: escreva para ela).
# Confere que o comando claude responde e diz se a máquina tem a conta padrão do administrador: só a presença do
# arquivo, nunca a chave nem o endereço que estão dentro dele.
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
command -v claude >/dev/null 2>&1 || { echo "teste=erro o Claude Code não está instalado nesta máquina (comando claude não encontrado)"; exit 0; }
V=$(claude --version 2>/dev/null </dev/null | sed -n 's/^[^0-9]*\([0-9][0-9]*\.[0-9][0-9.]*\).*/\1/p' | head -1)
[ -n "$V" ] || { echo "teste=erro o comando claude não respondeu a versão (rode claude --version na máquina para ver o erro)"; exit 0; }
printf 'ferramenta\tclaude\tClaude Code %s\n' "$V"
if [ -f "$CONTA_PADRAO" ]; then
  printf 'ferramenta\tconta-padrao\tConta padrão da máquina: presente (a do administrador, servida a todos)\n'
else
  printf 'ferramenta\tconta-padrao\tConta padrão da máquina: ausente (cada pessoa entra com a própria conta)\n'
fi
echo "teste=ok"
