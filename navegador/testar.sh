#!/bin/sh
# Teste do módulo (contrato do meu-bot): uma linha "ferramenta<TAB>nome<TAB>descrição" por coisa que o módulo oferece
# e, no fim, "teste=ok" ou "teste=erro <motivo>" (o motivo aparece para a pessoa: escreva para ela).
# Confere o turno.json gravado (o produto do adicional, o agente, as regras), se o lado da máquina do Navegador está
# preparado e se o backend já libera o Navegador pelo adicional. A licença não é lida aqui: quem confere é o backend.
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
DIR="${MODULO_DIR:-$HOME/.local/share/meu-bot/modulos/$ID}"
command -v node >/dev/null 2>&1 || { echo "teste=erro falta o Node nesta máquina (comando node)"; exit 0; }
FALTA=$(DIR="$DIR" ADDON="$ADDON" node -e '
  const fs = require("fs"), path = require("path");
  let t; try { t = JSON.parse(fs.readFileSync(path.join(process.env.DIR, "turno.json"), "utf8")); } catch { console.log("o arquivo turno.json não foi gravado ou está ilegível"); process.exit(0); }
  if (!t || t.produto !== process.env.ADDON) { console.log("o turno.json não é do adicional Navegador do agente"); process.exit(0); }
  if (!Array.isArray(t.perfis) || !t.perfis.includes("agente")) { console.log("o turno.json não vale para o agente"); process.exit(0); }
  let r = ""; try { r = fs.readFileSync(path.join(process.env.DIR, String(t.regras)), "utf8"); } catch { /* sem regras */ }
  if (t.regras !== "regras.md" || r.trim() === "") { console.log("as regras do agente (regras.md) não foram gravadas"); process.exit(0); }
' 2>/dev/null) || FALTA="não deu para conferir o turno.json (o comando node falhou)"
[ -z "$FALTA" ] || { echo "teste=erro $FALTA: desligue e ligue o módulo de novo"; exit 0; }
printf 'ferramenta\tregras\tAs regras do Navegador entram nas conversas de quem tem o adicional Navegador do agente\n'
if [ -f "$NAV_MCP" ]; then
  printf 'ferramenta\tnavegador\tO lado da máquina do Navegador está preparado\n'
else
  printf 'ferramenta\tnavegador\tO Navegador ainda não foi preparado nesta máquina: abra o Navegador no app e ligue o 🤖\n'
fi
B=$(backend_versao)
if [ -n "$B" ] && ! versao_ge "$B" "$BACKEND_MIN"; then
  echo "teste=erro o backend desta máquina é o $B e o Navegador pelo adicional chega no $BACKEND_MIN: peça a quem administra a máquina para atualizar"; exit 0
fi
echo "teste=ok"
