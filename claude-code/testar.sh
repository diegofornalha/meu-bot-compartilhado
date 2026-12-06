#!/bin/sh
# Teste do módulo (contrato do meu-bot): uma linha "ferramenta<TAB>nome<TAB>descrição" por coisa que o módulo oferece
# e, no fim, "teste=ok" ou "teste=erro <motivo>" (o motivo aparece para a pessoa: escreva para ela).
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
printf 'ferramenta\tpagina\tPágina do Claude Code em 127.0.0.1:%s\n' "$PORTA"
TOKEN=""
for f in "${MODULO_PAGINA_TOKEN:-}" "${MODULO_DIR:-$HOME/.local/share/meu-bot/modulos/$ID}/pagina.token"; do
  [ -n "$f" ] && [ -f "$f" ] && { TOKEN=$(cat "$f"); break; }
done
[ -n "$TOKEN" ] || { echo "teste=erro o módulo não está ligado nesta máquina (sem o token da página)"; exit 0; }
R=$(node -e '
fetch(`http://127.0.0.1:${process.argv[1]}/api/saude`, { headers: { authorization: `Bearer ${process.argv[2]}` }, signal: AbortSignal.timeout(5000) })
  .then(async r => { const j = await r.json().catch(() => ({})); console.log(r.ok && j.ok ? (j.licenca === false ? "licenca" : j.claude === false ? "semclaude" : "ok") : `resposta ${r.status}`); })
  .catch(() => console.log("fora"));' "$PORTA" "$TOKEN")
case "$R" in
  ok) echo "teste=ok" ;;
  semclaude) echo "teste=erro o Claude Code não está instalado nesta máquina (comando claude não encontrado)" ;;
  licenca) echo "teste=erro a licença desta máquina não tem este produto (peça a liberação do add-on)" ;;
  fora) echo "teste=erro a página não respondeu em 127.0.0.1:$PORTA (desligue e ligue o módulo)" ;;
  *) echo "teste=erro a página respondeu errado ($R)" ;;
esac
