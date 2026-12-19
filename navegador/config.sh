# O que os três scripts dividem. O ID é o do modulos.json (o tests/modulos.test.mjs confere que bate).
ID=navegador
# O adicional que libera o Navegador do agente na licença da máquina (ADDON_NAVEGADOR do meu-bot). O turno.json leva
# este produto: o backend só junta as regras ao turno de quem tem o Navegador do agente na licença (quem tem só o Pro
# usa o Navegador com a regra geral do backend, sem as deste módulo).
ADDON=meu-bot-navegador
# O lado da máquina do Navegador: o MCP que o app instala (instalar-navegador do meu-bot, ao ligar o 🤖 no Navegador)
# e a primeira versão do backend que libera o Navegador pelo adicional (licenca.navegadorOk).
NAV_MCP="$HOME/.local/share/meu-bot/navegador-mcp.mjs"
BACKEND_VERSAO_ARQ="$HOME/.local/share/meu-bot/backend/VERSION"
BACKEND_MIN=1.18.27

# $1 >= $2, as duas no formato x.y.z (o que falta conta como 0; o que não é número, também).
versao_ge() {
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

# A versão do backend desta máquina (vazio = não achou o arquivo).
backend_versao() { [ -f "$BACKEND_VERSAO_ARQ" ] && head -c 20 "$BACKEND_VERSAO_ARQ" | tr -cd '0-9.' || true; }

# Grava o turno.json do módulo (o backend lê a cada turno): só as regras, para o agente, com o produto do adicional.
# Não traz MCP: o do Navegador entra no turno pelo próprio backend, quando o app manda a porta. Arquivo ao lado e troca.
gravar_turno() {
  GT_T="$MODULO_DIR/turno.json.novo"
  ( umask 077; printf '{ "produto": "%s", "perfis": ["agente"], "regras": "regras.md" }\n' "$ADDON" >"$GT_T" )
  mv -f "$GT_T" "$MODULO_DIR/turno.json"
}
