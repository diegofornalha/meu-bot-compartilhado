#!/bin/sh
# Teste do módulo (contrato do meu-bot): uma linha "ferramenta<TAB>nome<TAB>descrição" por coisa que o módulo oferece
# e, no fim, "teste=ok" ou "teste=erro <motivo>" (o motivo aparece para a pessoa: escreva para ela).
# Confere que o comando claude responde, que o MCP de SSH está na máquina, que o turno.json gravado na instalação está
# inteiro (os MCPs `computador` e `imagem`, as ferramentas bloqueadas, as regras) e se o backend desta máquina já obedece à trava
# (mais velho que o BACKEND_MIN: avisa, sem falhar). Da conta padrão e da ponte, só a presença e o ligado/desligado:
# nunca a chave nem o endereço.
AQUI=$(cd "$(dirname "$0")" && pwd)
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
. "$AQUI/config.sh"
DIR="${MODULO_DIR:-$HOME/.local/share/meu-bot/modulos/$ID}"
command -v claude >/dev/null 2>&1 || { echo "teste=erro o Claude Code não está instalado nesta máquina (comando claude não encontrado)"; exit 0; }
V=$(claude_versao)
[ -n "$V" ] || { echo "teste=erro o comando claude não respondeu a versão (rode claude --version na máquina para ver o erro)"; exit 0; }
printf 'ferramenta\tclaude\tClaude Code %s\n' "$V"
# O teste também põe em dia o que o agente responde sobre esta máquina (maquina.json), se o módulo está instalado.
if [ -f "$DIR/turno.json" ]; then MODULO_DIR="$DIR"; gravar_maquina "$V" 2>/dev/null || true; fi
if [ -f "$CONTA_PADRAO" ]; then
  printf 'ferramenta\tconta-padrao\tConta padrão da máquina: presente (a do administrador, servida a todos)\n'
else
  printf 'ferramenta\tconta-padrao\tConta padrão da máquina: ausente (cada pessoa entra com a própria conta)\n'
fi
command -v "$MCP_SSH" >/dev/null 2>&1 || { echo "teste=erro falta o MCP de SSH nesta máquina (comando $MCP_SSH não encontrado): quem administra a máquina instala"; exit 0; }
printf 'ferramenta\tcomputador\tMCP de SSH (%s): é por ele que o agente trabalha no seu computador\n' "$MCP_SSH"
# O turno.json: o que o backend vai ler. O node diz, numa linha, o que falta (vazio = inteiro).
FALTA=$(DIR="$DIR" MCP_SSH="$MCP_SSH" MCP_IMAGEM="$MCP_IMAGEM" PONTE="$PONTE" KH="$PONTE/known_hosts" node -e '
  const fs = require("fs"), path = require("path");
  let t; try { t = JSON.parse(fs.readFileSync(path.join(process.env.DIR, "turno.json"), "utf8")); } catch { console.log("o arquivo turno.json não foi gravado ou está ilegível"); process.exit(0); }
  const c = t && t.mcp && t.mcp.computador;
  if (!c || c.command !== process.env.MCP_SSH) { console.log("o turno.json não traz o MCP computador"); process.exit(0); }
  if (!c.env || c.env.SSH_MCP_KNOWN_HOSTS !== process.env.KH || !path.isAbsolute(process.env.KH)) { console.log("o turno.json aponta a chave conhecida do computador para outro lugar"); process.exit(0); }
  const i = t.mcp.imagem, arq = path.join(process.env.DIR, process.env.MCP_IMAGEM);
  if (!i || !Array.isArray(i.args) || i.args[0] !== arq || i.args[1] !== "--ponte" || i.args[2] !== process.env.PONTE) { console.log("o turno.json não traz o MCP imagem (o que mostra imagens ao agente)"); process.exit(0); }
  if (!path.isAbsolute(String(i.command)) || !fs.existsSync(i.command)) { console.log("o Node que o MCP imagem usa mudou de lugar"); process.exit(0); }
  if (!fs.existsSync(arq)) { console.log("o arquivo do MCP imagem não está na pasta do módulo"); process.exit(0); }
  if (!Array.isArray(t.perfis) || !t.perfis.includes("agente")) { console.log("o turno.json não vale para o agente"); process.exit(0); }
  const b = Array.isArray(t.bloqueadas) ? t.bloqueadas : [];
  for (const f of ["Bash", "Write", "Edit", "NotebookEdit", "Workflow"]) if (!b.includes(f)) { console.log("o turno.json não bloqueia " + f); process.exit(0); }
  let r = ""; try { r = fs.readFileSync(path.join(process.env.DIR, String(t.regras)), "utf8"); } catch { /* sem regras */ }
  if (t.regras !== "regras.md" || r.trim() === "") { console.log("as regras do agente (regras.md) não foram gravadas"); process.exit(0); }
  if (r.trim().length > 8000) { console.log("as regras do agente passam de 8000 caracteres e seriam cortadas"); process.exit(0); }
' 2>/dev/null) || FALTA="não deu para conferir o turno.json (o comando node falhou)"
[ -z "$FALTA" ] || { echo "teste=erro $FALTA: desligue e ligue o módulo de novo"; exit 0; }
if command -v ssh >/dev/null 2>&1; then
  printf 'ferramenta\timagem\tVer imagem: o agente enxerga as imagens (JPG e PNG) do seu computador, sem abrir nada na sua tela\n'
else
  printf 'ferramenta\timagem\tAviso: esta máquina não tem o comando ssh, então o agente não consegue ver imagens do seu computador (quem administra a máquina instala o openssh-client)\n'
fi
B=$(backend_versao)
if [ -z "$B" ]; then
  printf 'ferramenta\ttrava\tAviso: não achei a versão do backend do meu-bot nesta máquina; a trava precisa do %s ou mais novo\n' "$BACKEND_MIN"
elif versao_ge "$B" "$BACKEND_MIN"; then
  printf 'ferramenta\ttrava\tO agente não roda comandos nem grava arquivos nesta máquina (backend %s)\n' "$B"
else
  printf 'ferramenta\ttrava\tAviso: o backend desta máquina é o %s e a trava chega no %s. Até atualizar, o agente ainda consegue gravar nesta máquina\n' "$B" "$BACKEND_MIN"
fi
# A ponte é do app: aqui só se ela está ligada agora (o que o agente vai encontrar), sem endereço nem chave.
if [ -f "$PONTE/ponte.json" ] && tr -d ' \n\t' <"$PONTE/ponte.json" | grep -q '"ligada":true'; then
  printf 'ferramenta\teste-computador\tEste computador: ligado\n'
else
  printf 'ferramenta\teste-computador\tEste computador: desligado (ligue na lateral do app e escolha a pasta)\n'
fi
echo "teste=ok"
