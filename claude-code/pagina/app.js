// A página fala só com o próprio serviço (mesma origem). Com o meu-bot ela só tem uma porta: abrir
// /__meu-bot/acao?acao=chat&texto=… preenche a caixa do chat (até 500 caracteres); quem envia é a pessoa.
const el = (id) => document.getElementById(id);
const conta = (c) => `${c.rotulo}${c.email ? ` (${c.email})` : ' (sem login)'}${c.ativa ? '' : ', desligada'}`;

async function carregar() {
  try {
    const r = await fetch('/api/estado');
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || `resposta ${r.status}`);
    el('claude').textContent = j.claude ? `Claude Code ${j.claude}` : 'não instalado nesta máquina';
    el('global').textContent = j.global ? (j.global.email || 'ligada') : 'esta máquina não tem conta padrão';
    el('proprias').textContent = j.proprias.length ? j.proprias.map(conta).join('; ') : 'nenhuma incluída';
    el('usuario').textContent = `${j.usuario} em ${j.maquina}`;
    el('resumo').textContent = !j.claude ? 'O Claude Code ainda não está instalado nesta máquina.'
      : j.global ? 'Pronto para usar: o Claude Code desta máquina responde pela conta padrão, e as suas contas entram como reserva.'
      : j.proprias.some((c) => c.email) ? 'Pronto para usar com a sua conta do Claude.'
      : 'O Claude Code está instalado, mas ainda não há conta para ele usar: inclua a sua.';
  } catch (e) {
    el('resumo').textContent = '';
    el('erro').textContent = `Não deu para ler o estado do Claude Code: ${e.message}`;
    el('erro').hidden = false;
  }
}

el('pedir').addEventListener('click', () => {
  window.open(`/__meu-bot/acao?acao=chat&texto=${encodeURIComponent('Quero incluir a minha conta do Claude nesta máquina: me diga o passo a passo.')}`);
});

carregar();
