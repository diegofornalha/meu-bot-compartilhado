#!/bin/sh
# A prova do repositório, a mesma que o workflow Entrar roda antes de mesclar uma PR. Só lê: não muda nada.
#   sh ferramentas/checar.sh
RAIZ=$(cd "$(dirname "$0")/.." && pwd); cd "$RAIZ"; ERROS=0
# O Node é o que o ambiente entrega (no GitHub, o do setup-node); as pastas abaixo só entram no fim, para quem roda de
# um lugar sem PATH (hook, launchd). Na frente, elas trocavam o Node pedido pelo que já vinha na máquina.
export PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
echo "node  $(node -v 2>/dev/null || echo ausente) ($(command -v node 2>/dev/null))"
for f in ferramentas/*.mjs tests/*.mjs */servico/*.mjs */pagina/*.js; do
  [ -f "$f" ] || continue; node --check "$f" 2>/dev/null && echo "ok   js    $f" || { echo "ERRO js    $f"; ERROS=$((ERROS+1)); }; done
for f in */*.sh ferramentas/*.sh; do
  [ -f "$f" ] || continue; sh -n "$f" 2>/dev/null && echo "ok   sh    $f" || { echo "ERRO sh    $f"; ERROS=$((ERROS+1)); }; done
node -e "JSON.parse(require('fs').readFileSync('modulos.json','utf8'))" 2>/dev/null && echo "ok   json  modulos.json" || { echo "ERRO json  modulos.json"; ERROS=$((ERROS+1)); }
# A versão de cada módulo: o modulos.json e a seção de cima do CHANGELOG.md da pasta dele andam juntos; a marca do git
# (<id>-v<versão>) é criada pelo workflow Entrar ao mesclar.
node -e "for (const m of require('$RAIZ/modulos.json').modulos) console.log(m.id, m.pasta || m.id, m.versao)" 2>/dev/null | while read -r ID PASTA V; do
  C=$(sed -n 's/^## \([0-9][0-9.]*\).*/\1/p' "$PASTA/CHANGELOG.md" 2>/dev/null | head -1)
  [ "$V" = "$C" ] && echo "ok   versão $ID $V no modulos.json e no $PASTA/CHANGELOG.md" || { echo "ERRO versão $ID: modulos.json diz $V e o $PASTA/CHANGELOG.md diz ${C:-nada}"; exit 1; }
  git rev-parse -q --verify "refs/tags/$ID-v$V" >/dev/null 2>&1 && echo "ok   marca $ID-v$V no git" || echo "aviso falta a marca $ID-v$V no git (o workflow Entrar cria ao mesclar)"
done || ERROS=$((ERROS+1))
# Os testes: o contrato do manifesto e uma instalação de verdade numa pasta temporária.
if node --test tests/*.test.mjs >/tmp/checar-testes.$$ 2>&1; then echo "ok   testes (node --test tests/*.test.mjs)"; else echo "ERRO testes:"; tail -n 40 /tmp/checar-testes.$$; ERROS=$((ERROS+1)); fi
rm -f /tmp/checar-testes.$$
echo "erros: $ERROS"; [ $ERROS -eq 0 ]
