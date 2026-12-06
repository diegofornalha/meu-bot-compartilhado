// A página fala só com o próprio serviço (mesma origem). Com o meu-bot ela só tem uma porta: abrir
// /__meu-bot/acao?acao=chat&texto=… preenche a caixa do chat (até 500 caracteres); quem envia é a pessoa.
const el = (id) => document.getElementById(id);

async function carregar() {
  try {
    const r = await fetch('/api/estado');
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || `resposta ${r.status}`);
    el('saudacao').textContent = j.saudacao;
    el('produto').textContent = j.produto;
    el('versao').textContent = j.versao || 'sem versão';
    el('dados').textContent = j.dados;
  } catch (e) {
    el('saudacao').textContent = 'Exemplo';
    el('erro').textContent = `Não deu para ler o estado do módulo: ${e.message}`;
    el('erro').hidden = false;
  }
}

el('pedir').addEventListener('click', () => {
  window.open(`/__meu-bot/acao?acao=chat&texto=${encodeURIComponent('Abra a página do Exemplo e me diga o que ela mostra.')}`);
});

carregar();
