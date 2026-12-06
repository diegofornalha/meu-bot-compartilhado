# O que os três scripts dividem. O ID é o do modulos.json (o tests/modulos.test.mjs confere que bate).
ID=claude-code
CONTA_PADRAO="$HOME/.local/share/meu-bot/claude-global.json"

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
