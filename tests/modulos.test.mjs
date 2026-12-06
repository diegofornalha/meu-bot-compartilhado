// O contrato do repositório com o meu-bot: o manifesto, as versões, e uma instalação de verdade (instalar, testar,
// desinstalar) numa pasta temporária com espaço no nome, como a "Application Support" onde o app guarda os módulos.
//   node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { produtoOk, createLicenca } from '../claude-code/servico/licenca.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifesto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'modulos.json'), 'utf8'));

test('modulos.json: o que o meu-bot exige de cada módulo', () => {
  assert.match(manifesto.produto, /^meu-bot-[a-z0-9-]{1,30}$/, 'produto = meu-bot-<nome> (o add-on na licença)');
  assert.ok(manifesto.modulos.length > 0, 'pelo menos um módulo');
  const ids = new Set(), portas = new Set();
  for (const m of manifesto.modulos) {
    assert.match(m.id, /^[a-z][a-z0-9-]{1,40}$/, `id ${m.id}`);
    assert.ok(!ids.has(m.id), `id repetido: ${m.id}`); ids.add(m.id);
    assert.match(m.versao, /^\d+\.\d+\.\d+$/, `${m.id}: versao x.y.z`);
    const pasta = m.pasta || m.id;
    for (const s of [m.instalar || 'instalar.sh', m.desinstalar || 'desinstalar.sh', ...(m.testar ? [m.testar] : [])]) {
      assert.match(s, /^[a-z0-9-]+\.sh$/, `${m.id}: ${s} é um <nome>.sh dentro da pasta`);
      assert.ok(fs.existsSync(path.join(RAIZ, pasta, s)), `${m.id}: falta ${pasta}/${s}`);
    }
    assert.ok((m.descricao || '').length >= 20, `${m.id}: descricao de verdade`);
    assert.ok((m.exemplos || []).length <= 6, `${m.id}: até 6 exemplos (o app corta o resto)`);
    assert.ok((m.passos || []).length <= 10, `${m.id}: até 10 passos`);
    const chaves = (m.opcoes || []).map((o) => o.chave);
    for (const o of m.opcoes || []) { assert.match(o.chave, /^[a-zA-Z][A-Za-z0-9_]{0,40}$/, `${m.id}: opção ${o.chave}`); assert.ok(['texto', 'numero', 'booleano'].includes(o.tipo), `${m.id}: tipo da opção ${o.chave}`); }
    for (const p of m.passos || []) {
      assert.match(p.id, /^[a-z][a-z0-9-]{0,40}$/, `${m.id}: passo ${p.id}`);
      assert.match(p.conclui, /^(credenciais|ligado|testado|manual|opcao:[a-zA-Z][A-Za-z0-9_]{0,40})$/, `${m.id}: passo ${p.id} conclui`);
      if (p.conclui.startsWith('opcao:')) assert.ok(chaves.includes(p.conclui.slice(6)), `${m.id}: passo ${p.id} aponta para opção que não existe`);
    }
    if (m.guia?.completo) assert.match(m.guia.completo, /^https:\/\//, `${m.id}: guia completo só https`);
    if (m.pagina) {
      assert.ok(Number.isInteger(m.pagina.porta) && m.pagina.porta >= 1024 && m.pagina.porta <= 65535, `${m.id}: porta da página`);
      assert.ok(!portas.has(m.pagina.porta), `${m.id}: porta repetida`); portas.add(m.pagina.porta);
      assert.match(m.pagina.caminho, /^\//, `${m.id}: caminho da página`);
      const cfg = fs.readFileSync(path.join(RAIZ, pasta, 'config.sh'), 'utf8');
      assert.equal(/^ID=(.+)$/m.exec(cfg)?.[1], m.id, `${pasta}/config.sh: o ID é o do modulos.json`);
      assert.equal(Number(/^PORTA=\$\{PORTA_DE_TESTE:-(\d+)\}$/m.exec(cfg)?.[1]), m.pagina.porta, `${pasta}/config.sh: a PORTA é a do modulos.json`);
    }
  }
});

test('versão: o modulos.json e a seção de cima do CHANGELOG.md de cada módulo andam juntos', () => {
  for (const m of manifesto.modulos) {
    const topo = /^## (\d+\.\d+\.\d+)/m.exec(fs.readFileSync(path.join(RAIZ, m.pasta || m.id, 'CHANGELOG.md'), 'utf8'))?.[1];
    assert.equal(topo, m.versao, `${m.id}: o CHANGELOG.md diz ${topo}`);
  }
});

test('licença: só libera com o produto na lista e sem vencer; sem backend, a última boa vale por 10 min', async () => {
  const P = 'meu-bot-compartilhado';
  assert.equal(produtoOk(null, P), false);
  assert.equal(produtoOk({ produtos: ['meu-bot'] }, P), false);
  assert.equal(produtoOk({ produtos: [P] }, P), true);
  assert.equal(produtoOk({ produtos: [P], status: 'expired' }, P), false);
  assert.equal(produtoOk({ produtos: [P], expiresAt: '2020-01-01T00:00:00Z' }, P), false);
  let t = 0, falha = false;
  const l = createLicenca(P, { ler: async () => { if (falha) throw new Error('fora'); return { produtos: [P] }; }, agora: () => t });
  await l.atualizar(); assert.equal(l.ok(), true);
  falha = true; t = 5 * 60_000; await l.atualizar(); assert.equal(l.ok(), true, 'backend fora há 5 min: ainda vale');
  t = 11 * 60_000; await l.atualizar(); assert.equal(l.ok(), false, 'backend fora há mais de 10 min: sem licença');
});

const portaLivre = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

test('instalar → página só com token → estado do Claude Code → testar → desinstalar, numa pasta com espaço', async () => {
  const m = manifesto.modulos.find((x) => x.pagina);
  const pasta = path.join(RAIZ, m.pasta || m.id);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'modulo com espaco '));
  const porta = await portaLivre();
  const dir = path.join(tmp, 'modulos', m.id), token = 'tokenDeTeste123';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'pagina.token'), token, { mode: 0o600 });
  const env = { ...process.env, HOME: tmp, PORTA_DE_TESTE: String(porta), MODULO_ID: m.id, MODULO_PRODUTO: manifesto.produto, MODULO_VERSAO: m.versao, MODULO_DIR: dir, MODULO_OPCOES: path.join(dir, 'opcoes.json'), MODULO_PAGINA_TOKEN: path.join(dir, 'pagina.token'), MODULO_DADOS: path.join(tmp, 'dados') };
  // A máquina de mentira: um comando claude, a conta padrão do administrador e o registro de contas do meu-bot.
  fs.mkdirSync(path.join(tmp, '.local', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.local', 'bin', 'claude'), '#!/bin/sh\necho "2.1.312 (Claude Code)"\n', { mode: 0o755 });
  const meuBot = path.join(tmp, '.local', 'share', 'meu-bot');
  fs.mkdirSync(meuBot, { recursive: true });
  fs.writeFileSync(path.join(meuBot, 'claude-global.json'), JSON.stringify({ url: 'http://127.0.0.1:18780', chave: 'CHAVE-SECRETA', email: 'root@exemplo.com' }));
  fs.writeFileSync(path.join(meuBot, 'contas-claude.json'), JSON.stringify({ versao: 1, contas: [{ id: 'c1', rotulo: 'Minha conta', email: 'eu@exemplo.com', ativa: true }, { id: 'padrao', rotulo: 'Login padrão', email: null }] }));
  const sh = (script) => spawnSync('sh', [path.join(pasta, script)], { cwd: pasta, env, encoding: 'utf8', timeout: 60_000 });
  const base = `http://127.0.0.1:${porta}`;
  try {
    const semDir = spawnSync('sh', [path.join(pasta, m.instalar || 'instalar.sh')], { cwd: pasta, env: { ...env, MODULO_DIR: '' }, encoding: 'utf8' });
    assert.notEqual(semDir.status, 0, 'sem MODULO_DIR o instalador recusa');

    const i = sh(m.instalar || 'instalar.sh');
    assert.equal(i.status, 0, i.stdout + i.stderr);
    assert.match(i.stdout, new RegExp(`${m.id}=no-ar porta=${porta}`));

    assert.equal((await fetch(`${base}/`)).status, 403, 'sem token: recusado');
    assert.equal((await fetch(`${base}/api/saude`, { headers: { authorization: 'Bearer errado' } })).status, 403, 'token errado: recusado');
    const primeira = await fetch(`${base}${m.pagina.caminho}?token=${token}`, { redirect: 'manual' });
    assert.equal(primeira.status, 303, '?token= certo: redireciona sem o token');
    assert.equal(primeira.headers.get('location'), m.pagina.caminho);
    const cookie = primeira.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/);
    const pagina = await fetch(`${base}/`, { headers: { cookie: cookie.split(';')[0] } });
    assert.equal(pagina.status, 200);
    assert.match(pagina.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal((await fetch(`${base}/../../etc/passwd`, { headers: { cookie: cookie.split(';')[0] } })).status, 404);

    const bearer = { headers: { authorization: `Bearer ${token}` } };
    assert.deepEqual(await (await fetch(`${base}/api/saude`, bearer)).json(), { ok: true, licenca: true, versao: m.versao, claude: true });
    const e = await (await fetch(`${base}/api/estado`, bearer)).json();
    assert.equal(e.claude, '2.1.312', 'a versão vem do comando claude da máquina');
    assert.deepEqual(e.global, { email: 'root@exemplo.com' }, 'da conta padrão só o e-mail');
    assert.deepEqual(e.proprias, [{ rotulo: 'Minha conta', email: 'eu@exemplo.com', ativa: true }, { rotulo: 'Login padrão', email: null, ativa: true }]);
    assert.ok(!JSON.stringify(e).includes('CHAVE-SECRETA') && !JSON.stringify(e).includes('18780'), 'a chave e o endereço do intermediário nunca saem pela página');

    const t = sh(m.testar);
    assert.match(t.stdout, /^ferramenta\t[A-Za-z0-9_.:-]+\t.+$/m, 'uma linha de ferramenta');
    assert.match(t.stdout.trim().split('\n').at(-1), /^teste=ok$/, t.stdout);

    const de_novo = sh(m.instalar || 'instalar.sh');
    assert.equal(de_novo.status, 0, 'instalar de novo (versão nova, opção salva) funciona: ' + de_novo.stdout + de_novo.stderr);
    assert.equal((await fetch(`${base}/api/saude`, bearer)).status, 200);

    const d = sh(m.desinstalar || 'desinstalar.sh');
    assert.equal(d.status, 0, d.stdout + d.stderr);
    await assert.rejects(fetch(`${base}/api/saude`, bearer), 'depois de desligar a página sai do ar');
    assert.ok(fs.existsSync(path.join(tmp, 'dados')), 'desligar não apaga os dados');
    assert.match(sh(m.testar).stdout.trim().split('\n').at(-1), /^teste=erro /, 'desligado: o teste diz o motivo');
  } finally {
    sh(m.desinstalar || 'desinstalar.sh');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
