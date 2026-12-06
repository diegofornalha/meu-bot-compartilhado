# O que os três scripts dividem. O ID e a PORTA são os do modulos.json (o tests/modulos.test.mjs confere que batem).
ID=claude-code
PORTA=${PORTA_DE_TESTE:-8875}

# Para o serviço: primeiro o vigia (que mataria e subiria a página de novo), depois espera a porta soltar.
parar() {
  PIDF="$MODULO_DIR/servico.pid"
  if [ -f "$PIDF" ]; then kill "$(cat "$PIDF")" 2>/dev/null || true; rm -f "$PIDF"; fi
  i=0; while [ $i -lt 20 ] && porta_aberta; do sleep 0.25; i=$((i+1)); done
}
porta_aberta() { node -e 'require("net").connect(+process.argv[1],"127.0.0.1").on("connect",()=>process.exit(0)).on("error",()=>process.exit(1))' "$PORTA" 2>/dev/null; }
