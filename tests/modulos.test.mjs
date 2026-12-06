// O contrato do repositório com o meu-bot: o manifesto, as versões, e uma instalação de verdade (instalar, testar,
// desinstalar) numa pasta temporária com espaço no nome, como a "Application Support" onde o app guarda os módulos.
// Nenhum módulo tem página própria hoje; o que o manifesto exige de uma página continua conferido para quando houver.
//   node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
    const cfg = fs.readFileSync(path.join(RAIZ, pasta, 'config.sh'), 'utf8');
    assert.equal(/^ID=(.+)$/m.exec(cfg)?.[1], m.id, `${pasta}/config.sh: o ID é o do modulos.json`);
    if (m.pagina) {
      assert.ok(Number.isInteger(m.pagina.porta) && m.pagina.porta >= 1024 && m.pagina.porta <= 65535, `${m.id}: porta da página`);
      assert.ok(!portas.has(m.pagina.porta), `${m.id}: porta repetida`); portas.add(m.pagina.porta);
      assert.match(m.pagina.caminho, /^\//, `${m.id}: caminho da página`);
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

test('claude-code: sem página e sem serviço (as contas ficam nos tutoriais do meu-bot)', () => {
  const m = manifesto.modulos.find((x) => x.id === 'claude-code');
  assert.equal(m.pagina, undefined, 'sem `pagina` o app não mostra Abrir nem cria token');
  for (const d of ['pagina', 'servico']) assert.ok(!fs.existsSync(path.join(RAIZ, m.pasta, d)), `claude-code/${d} não existe mais`);
  assert.equal(m.passos.at(-1).conclui, 'manual');
  assert.match(m.passos.at(-1).texto, /Mais contas do Claude/, 'o último passo manda abrir o tutorial');
  assert.match(m.guia.paraQue, /Mais contas do Claude/);
});

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('instalar → testar → desinstalar numa pasta com espaço; os restos da 0.1.0 (vigia, app, token) saem', async () => {
  const m = manifesto.modulos.find((x) => x.id === 'claude-code');
  const pasta = path.join(RAIZ, m.pasta || m.id);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'modulo com espaco '));
  const dir = path.join(tmp, 'modulos', m.id);
  const env = { ...process.env, HOME: tmp, MODULO_ID: m.id, MODULO_PRODUTO: manifesto.produto, MODULO_VERSAO: m.versao, MODULO_DIR: dir, MODULO_OPCOES: path.join(dir, 'opcoes.json') };
  // A máquina de mentira: um comando claude e, mais adiante, a conta padrão do administrador.
  const bin = path.join(tmp, '.local', 'bin'), claude = path.join(bin, 'claude');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(claude, '#!/bin/sh\necho "2.1.312 (Claude Code)"\n', { mode: 0o755 });
  const meuBot = path.join(tmp, '.local', 'share', 'meu-bot');
  fs.mkdirSync(path.join(tmp, 'dados'), { recursive: true });
  const sh = (script, e = env) => spawnSync('sh', [path.join(pasta, script)], { cwd: pasta, env: e, encoding: 'utf8', timeout: 60_000 });
  const fim = (r) => r.stdout.trim().split('\n').at(-1);
  // O que a 0.1.0 deixava na pasta do módulo: o vigia rodando (PID em servico.pid), a cópia em app/ e o token.
  fs.mkdirSync(path.join(dir, 'app', 'servico'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'app', 'servico', 'servidor.mjs'), '');
  fs.writeFileSync(path.join(dir, 'pagina.token'), 'tokenDeTeste123', { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'servico.log'), '');
  const vigia = spawn('sh', ['-c', 'echo $$ >"$1"; while :; do sleep 1; done', 'vigia', path.join(dir, 'servico.pid'), path.join(dir, 'app', 'servico', 'servidor.mjs')], { stdio: 'ignore' });
  const saiu = new Promise((ok) => vigia.on('exit', ok));
  try {
    for (let i = 0; i < 40 && !fs.existsSync(path.join(dir, 'servico.pid')); i++) await new Promise((ok) => setTimeout(ok, 50));
    assert.ok(fs.readFileSync(path.join(dir, 'servico.pid'), 'utf8').trim() !== '', 'o vigia de mentira subiu');

    assert.notEqual(sh(m.instalar, { ...env, MODULO_DIR: '' }).status, 0, 'sem MODULO_DIR o instalador recusa');
    assert.ok(vivo(vigia.pid), 'recusar não mexe em nada');

    const i = sh(m.instalar);
    assert.equal(i.status, 0, i.stdout + i.stderr);
    assert.match(i.stdout, new RegExp(`^${m.id}=ligado`, 'm'));
    await saiu;
    assert.ok(!vivo(vigia.pid), 'o vigia da página antiga foi parado');
    for (const f of ['servico.pid', 'servico.log', 'app', 'app.novo', 'pagina.token']) assert.ok(!fs.existsSync(path.join(dir, f)), `sobrou ${f}`);

    const t = sh(m.testar);
    assert.match(t.stdout, /^ferramenta\tclaude\tClaude Code 2\.1\.312$/m, 'a versão vem do comando claude da máquina');
    assert.match(t.stdout, /^ferramenta\tconta-padrao\t.*ausente/m, 'sem claude-global.json: ausente');
    assert.equal(fim(t), 'teste=ok', t.stdout);
    for (const l of t.stdout.trim().split('\n').slice(0, -1)) assert.match(l, /^ferramenta\t[A-Za-z0-9_.:-]{1,80}\t.+$/, 'o formato que o app lê');

    fs.mkdirSync(meuBot, { recursive: true });
    fs.writeFileSync(path.join(meuBot, 'claude-global.json'), JSON.stringify({ url: 'http://127.0.0.1:18780', chave: 'CHAVE-SECRETA', email: 'root@exemplo.com' }));
    const t2 = sh(m.testar);
    assert.match(t2.stdout, /^ferramenta\tconta-padrao\t.*presente/m, 'com claude-global.json: presente');
    assert.equal(fim(t2), 'teste=ok');
    for (const segredo of ['CHAVE-SECRETA', '18780', 'root@exemplo.com']) assert.ok(!(t2.stdout + t2.stderr).includes(segredo), 'do arquivo da conta padrão só a presença sai');

    const de_novo = sh(m.instalar);
    assert.equal(de_novo.status, 0, 'instalar de novo (versão nova) funciona: ' + de_novo.stdout + de_novo.stderr);

    // PID de outro processo num servico.pid velho: o instalador não mata o que não é o vigia da página.
    fs.writeFileSync(path.join(dir, 'servico.pid'), String(process.pid));
    assert.equal(sh(m.instalar).status, 0);
    assert.ok(!fs.existsSync(path.join(dir, 'servico.pid')), 'o servico.pid velho sai');

    fs.writeFileSync(claude, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    assert.match(fim(sh(m.testar)), /^teste=erro .*não respondeu a versão/, 'claude que não responde: o teste diz o motivo');
    fs.rmSync(claude);
    const semClaude = { ...env, PATH: '/usr/bin:/bin' };
    if (!['/opt/homebrew/bin/claude', '/usr/local/bin/claude', '/usr/bin/claude', '/bin/claude'].some((f) => fs.existsSync(f))) {
      const r = sh(m.instalar, semClaude);
      assert.equal(r.status, 2, 'sem requisito o instalador recusa: ' + r.stdout + r.stderr);
      assert.match(r.stdout, /\(comando (node|claude)\)/);
      assert.match(fim(sh(m.testar, semClaude)), /^teste=erro .*comando claude não encontrado/);
    }

    fs.mkdirSync(path.join(dir, 'app'), { recursive: true });
    const d = sh(m.desinstalar);
    assert.equal(d.status, 0, d.stdout + d.stderr);
    assert.match(d.stdout, new RegExp(`^${m.id}=desligado`, 'm'));
    assert.ok(!fs.existsSync(path.join(dir, 'app')), 'desligar também limpa os restos');
    assert.ok(fs.existsSync(path.join(tmp, 'dados')) && fs.existsSync(path.join(meuBot, 'claude-global.json')), 'desligar não apaga dados nem a conta padrão');
  } finally {
    vigia.kill('SIGKILL');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
