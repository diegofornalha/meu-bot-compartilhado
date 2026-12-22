# O que os três scripts dividem. O ID é o do modulos.json (o tests/modulos.test.mjs confere que bate).
ID=claude-code
CONTA_PADRAO="$HOME/.local/share/meu-bot/claude-global.json"
# A ponte "Este computador": o app grava aqui, nesta máquina, o endereço do computador da pessoa (ponte.json), a chave
# do agente e a chave de host conhecida (known_hosts). O módulo só aponta o MCP de SSH para o known_hosts e manda o
# Claude Code ler o ponte.json (regras.md); nunca lê a chave.
PONTE="$HOME/.local/share/meu-bot/ponte-local"
MCP_SSH=ssh-mcp-stdio
# O MCP `imagem` (0.7.0): o arquivo do módulo que mostra ao agente uma imagem do computador da pessoa. O instalador o
# copia para a pasta do módulo; ele usa o comando ssh desta máquina com a chave da ponte, sem ler a chave.
MCP_IMAGEM=imagem-mcp.mjs
# O backend do meu-bot desta máquina e a primeira versão dele que obedece ao `bloqueadas` do turno.json. Antes dela o
# módulo liga, mas nada impede o agente de gravar nesta máquina: instalar e testar avisam.
BACKEND_VERSAO_ARQ="$HOME/.local/share/meu-bot/backend/VERSION"
BACKEND_MIN=1.18.13
# Fora do turno do agente enquanto o módulo está ligado. Do Claude Code: rodar comando, gravar arquivo e abrir
# worktree ou workflow nesta máquina. Subagente (Task, Agent) fica liberado desde a 0.6.0: ele nasce com a mesma lista
# (o Claude Code aplica o --disallowedTools ao subagente; conferido no 2.1.312 e no 2.1.353), então também não roda
# comando nem grava aqui, e trabalha no computador da pessoa pelo MCP `computador`. Sem ele, skill que separa quem faz
# de quem confere não funcionava no chat. Do MCP `computador`: o que traria arquivo para cá (download, rsync), o que
# levaria arquivo daqui para o computador da pessoa (upload; criar arquivo lá é por comando) ou abriria
# porta ou dispositivo daqui (forward, serial). Ler continua liberado: é por onde o agente lê o ponte.json.
BLOQUEADAS='"Bash","BashOutput","KillShell","Write","Edit","MultiEdit","NotebookEdit","Workflow","EnterWorktree","ExitWorktree","mcp__computador__ssh_download","mcp__computador__ssh_upload","mcp__computador__ssh_rsync","mcp__computador__ssh_forward","mcp__computador__serial_open"'

# $1 >= $2, as duas no formato x.y.z (o que falta conta como 0; o que não é número, também).
versao_ge() {
  # Nomes próprios: em sh as variáveis de uma função são as do script que a chama.
  VG_A=$1; VG_B=$2; VG_N=0
  while [ $VG_N -lt 3 ]; do
    VG_X=$(printf '%s' "${VG_A%%.*}" | tr -cd '0-9'); VG_Y=$(printf '%s' "${VG_B%%.*}" | tr -cd '0-9')
    VG_X=${VG_X:-0}; VG_Y=${VG_Y:-0}
    [ "$VG_X" -gt "$VG_Y" ] && return 0
    [ "$VG_X" -lt "$VG_Y" ] && return 1
    case "$VG_A" in *.*) VG_A=${VG_A#*.} ;; *) VG_A=0 ;; esac
    case "$VG_B" in *.*) VG_B=${VG_B#*.} ;; *) VG_B=0 ;; esac
    VG_N=$((VG_N+1))
  done
  return 0
}

# A versão do Claude Code desta máquina, pelo próprio comando (vazio = não respondeu).
claude_versao() { claude --version 2>/dev/null </dev/null | sed -n 's/^[^0-9]*\([0-9][0-9]*\.[0-9][0-9.]*\).*/\1/p' | head -1; }

# Grava o maquina.json do módulo: o que o agente responde sobre esta máquina sem rodar comando nela (o Bash daqui está
# bloqueado). Só versões e a hora da leitura (UTC); instalar e "Testar conexão" regravam. $1 = versão do Claude Code.
gravar_maquina() {
  GM_C=$(printf '%s' "$1" | tr -cd '0-9.'); GM_B=$(backend_versao)
  GM_T="$MODULO_DIR/maquina.json.novo"
  ( umask 077; printf '{ "claudeCode": "%s", "backend": "%s", "lidaEm": "%s" }\n' "$GM_C" "$GM_B" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$GM_T" )
  mv -f "$GM_T" "$MODULO_DIR/maquina.json"
}

# A versão do backend desta máquina (vazio = não achou o arquivo).
backend_versao() { [ -f "$BACKEND_VERSAO_ARQ" ] && head -c 20 "$BACKEND_VERSAO_ARQ" | tr -cd '0-9.' || true; }

# Grava o turno.json do módulo (o backend lê a cada turno) com o caminho absoluto da home de quem instala: o backend
# só troca ${VAR} por credenciais do módulo, e variável ausente vira vazio. Grava num arquivo ao lado e troca de uma vez.
gravar_turno() {
  GT_H=$(printf '%s' "$PONTE/known_hosts" | sed 's/\\/\\\\/g; s/"/\\"/g')
  # O MCP `imagem` com caminhos absolutos: o Node achado agora (quem sobe o MCP pode não ter o mesmo PATH), o arquivo
  # copiado para a pasta do módulo e a pasta da ponte.
  GT_N=$(command -v node | sed 's/\\/\\\\/g; s/"/\\"/g')
  GT_I=$(printf '%s' "$MODULO_DIR/$MCP_IMAGEM" | sed 's/\\/\\\\/g; s/"/\\"/g')
  GT_P=$(printf '%s' "$PONTE" | sed 's/\\/\\\\/g; s/"/\\"/g')
  GT_T="$MODULO_DIR/turno.json.novo"
  ( umask 077; cat >"$GT_T" <<FIM
{ "produto": "meu-bot-compartilhado", "perfis": ["agente"],
  "mcp": { "computador": { "command": "$MCP_SSH",
           "env": { "SSH_MCP_KNOWN_HOSTS": "$GT_H" } },
           "imagem": { "command": "$GT_N", "args": ["$GT_I", "--ponte", "$GT_P"] } },
  "bloqueadas": [$BLOQUEADAS],
  "regras": "regras.md" }
FIM
  )
  mv -f "$GT_T" "$MODULO_DIR/turno.json"
}

# Até a 0.1.0 o módulo subia uma página própria (vigia em servico.pid, cópia em app/). Quem atualiza ou desliga vindo
# dela para o vigia (que leva a página junto) e apaga o que ficou. Sem restos, não faz nada. Nunca toca em dados.
limpar_restos() {
  PIDF="$MODULO_DIR/servico.pid"
  if [ -f "$PIDF" ]; then
    P=$(tr -cd '0-9' <"$PIDF")
    # Só mata se o PID ainda é o vigia da página (o número pode ter sido reaproveitado por outro processo).
    if [ -n "$P" ] && ps -p "$P" -o command= 2>/dev/null | grep -q 'servidor\.mjs'; then
      kill "$P" 2>/dev/null || true
      i=0; while [ $i -lt 20 ] && kill -0 "$P" 2>/dev/null; do sleep 0.25; i=$((i+1)); done
    fi
  fi
  rm -rf "$PIDF" "$MODULO_DIR/servico.log" "$MODULO_DIR/app" "$MODULO_DIR/app.novo" "$MODULO_DIR/pagina.token"
}
