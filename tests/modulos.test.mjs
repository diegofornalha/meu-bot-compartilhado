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
  assert.ok(m.passos.some((p) => /Este computador/.test(p.titulo)), 'um passo manda ligar Este computador');
  assert.match(m.guia.paraQue, /Mais contas do Claude/);
});

test('regras.md: cabe no corte do backend e diz o essencial ao Claude Code', () => {
  const r = fs.readFileSync(path.join(RAIZ, 'claude-code', 'regras.md'), 'utf8');
  assert.ok(r.trim().length <= 6000, `regras.md tem ${r.trim().length} caracteres (o backend corta em 8000)`);
  for (const trecho of ['~/.local/share/meu-bot/ponte-local/ponte.json', 'mcp__computador__ssh_connect', '`address` = `endereco`', '`username` = `usuario`', '`key_path` = `chave`', '`ligada`', '`pasta`', 'Este computador', 'WhatsApp', 'localhost', '~/.local/share/meu-bot/modulos/claude-code/maquina.json', '`lidaEm`', 'Testar conexão', '`acesso`', '`open -a "<Nome>"`', 'acesso completo']) assert.ok(r.includes(trecho), `regras.md sem "${trecho}"`);
  // Dois níveis, lidos do ponte.json. "pasta" (ou ausente): só a pasta, e o agente explica onde ligar o acesso completo.
  assert.match(r, /\*\*`acesso` é `"pasta"`, ou não existe:\*\* você só alcança `pasta`/);
  assert.match(r, /não tente e não responda só "não consigo"/);
  // O agente não liga sozinho: oferece o link que o app transforma em pedido (com a confirmação do sistema), quando
  // o pedido precisa sair da pasta ou quando a pessoa pede o acesso completo. O endereço é o que o app reconhece
  // (LINK_ACESSO_COMPLETO e LINK_SO_A_PASTA, src/shared/ponte-local.ts do meu-bot).
  assert.match(r, /Se o pedido precisar sair da pasta \(abrir um aplicativo, mexer em outro lugar\) ou se pedirem o acesso completo/);
  assert.ok(r.includes('[Ligar o acesso completo](https://agentesgrok.com/app/este-computador?acesso=completo)'));
  assert.ok(r.includes('[Voltar para só a pasta](https://agentesgrok.com/app/este-computador?acesso=pasta)'));
  assert.match(r, /Tutoriais › \*\*Acesso completo\*\*/);
  // "completo": comandos no computador inteiro, com as cautelas.
  assert.match(r, /\*\*`acesso` é `"completo"`:\*\* a pessoa deixou você rodar comandos no computador inteiro/);
  assert.match(r, /é pedido de aplicativo, mesmo que a pasta de trabalho tenha o mesmo nome: use `open -a`, não liste a pasta/);
  assert.match(r, /Antes de apagar, sobrescrever, instalar ou mexer em algo fora de `pasta` que você não criou, confirme com ela/);
  assert.match(r, /Não leia nem mostre senhas, chaves e tokens sem ela pedir/);
  // "permitir suporte" no chat: o agente oferece o link que o app intercepta (src/shared/suporte-remoto.ts no app).
  assert.ok(r.includes('[Permitir suporte](https://agentesgrok.com/app/suporte?permitir=1)'));
  // Sem prazo e sem faixa: desliga em Configurações › Suporte.
  assert.ok(r.includes('Configurações › Suporte') && !/2 horas|faixa do alto/.test(r));
  assert.match(r, /"permitir suporte"/);
  // O comando `abrir` (desenho abandonado) não existe: a regra não pode mandar usá-lo.
  assert.ok(!/abrir app|abrir mostrar|`abrir`/.test(r), 'sem o comando abrir');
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
  // O MCP de SSH de mentira (só precisa existir no PATH) e o backend do meu-bot, primeiro numa versão sem a trava.
  const mcp = path.join(bin, 'ssh-mcp-stdio');
  fs.writeFileSync(mcp, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const backend = path.join(tmp, '.local', 'share', 'meu-bot', 'backend');
  fs.mkdirSync(backend, { recursive: true });
  fs.writeFileSync(path.join(backend, 'VERSION'), '1.18.12\n');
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

    // O que o backend do meu-bot vai ler: o MCP com caminho absoluto da home de quem instalou, a trava e as regras.
    const turno = JSON.parse(fs.readFileSync(path.join(dir, 'turno.json'), 'utf8'));
    assert.equal(turno.produto, manifesto.produto);
    assert.deepEqual(turno.perfis, ['agente'], 'só o agente: o modo Conversa não usa ferramentas');
    assert.deepEqual(turno.mcp, { computador: { command: 'ssh-mcp-stdio', env: { SSH_MCP_KNOWN_HOSTS: path.join(tmp, '.local', 'share', 'meu-bot', 'ponte-local', 'known_hosts') } } });
    assert.ok(!JSON.stringify(turno).includes('${'), 'nada de ${VAR}: o backend trocaria por vazio');
    assert.deepEqual(turno.bloqueadas.slice(0, 8), ['Bash', 'BashOutput', 'KillShell', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Task']);
    for (const f of ['mcp__computador__ssh_download', 'mcp__computador__ssh_rsync', 'mcp__computador__ssh_upload']) assert.ok(turno.bloqueadas.includes(f), `${f} levaria arquivo de uma máquina para a outra`);
    assert.ok(turno.bloqueadas.length <= 40 && turno.bloqueadas.every((f) => /^[A-Za-z][A-Za-z0-9_-]{0,99}$/.test(f)), 'o formato e o teto que o backend aceita');
    for (const f of ['Read', 'mcp__computador__ssh_connect', 'mcp__computador__ssh_exec']) assert.ok(!turno.bloqueadas.includes(f), `${f} tem de continuar liberada`);
    assert.equal(turno.regras, 'regras.md');
    assert.equal(fs.readFileSync(path.join(dir, 'regras.md'), 'utf8'), fs.readFileSync(path.join(pasta, 'regras.md'), 'utf8'));
    for (const f of ['turno.json', 'regras.md', 'maquina.json']) assert.equal(fs.statSync(path.join(dir, f)).mode & 0o077, 0, `${f} só do dono`);
    // O que o agente responde sobre a máquina sem rodar comando nela: a versão do Claude Code e quando foi lida.
    const maquina = JSON.parse(fs.readFileSync(path.join(dir, 'maquina.json'), 'utf8'));
    assert.deepEqual([maquina.claudeCode, maquina.backend], ['2.1.312', '1.18.12']);
    assert.match(maquina.lidaEm, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    assert.ok(Math.abs(Date.now() - Date.parse(maquina.lidaEm)) < 120_000, 'lida agora');
    assert.match(i.stdout, /^aviso: o backend desta máquina é o 1\.18\.12 e a trava de ferramentas chega no 1\.18\.13/m, 'backend velho: instala e avisa');

    const t = sh(m.testar);
    assert.match(t.stdout, /^ferramenta\tclaude\tClaude Code 2\.1\.312$/m, 'a versão vem do comando claude da máquina');
    assert.match(t.stdout, /^ferramenta\tconta-padrao\t.*ausente/m, 'sem claude-global.json: ausente');
    assert.match(t.stdout, /^ferramenta\tcomputador\tMCP de SSH/m);
    assert.match(t.stdout, /^ferramenta\ttrava\tAviso: o backend desta máquina é o 1\.18\.12 e a trava chega no 1\.18\.13/m, 'backend velho: o teste avisa e não falha');
    assert.match(t.stdout, /^ferramenta\teste-computador\tEste computador: desligado/m, 'sem ponte.json: desligado');
    assert.equal(fim(t), 'teste=ok', t.stdout);
    for (const l of t.stdout.trim().split('\n').slice(0, -1)) assert.match(l, /^ferramenta\t[A-Za-z0-9_.:-]{1,80}\t.+$/, 'o formato que o app lê');

    fs.mkdirSync(meuBot, { recursive: true });
    fs.writeFileSync(path.join(meuBot, 'claude-global.json'), JSON.stringify({ url: 'http://127.0.0.1:18780', chave: 'CHAVE-SECRETA', email: 'root@exemplo.com' }));
    // Backend novo e a ponte ligada pelo app: a trava vale e o teste diz "ligado", sem endereço nem chave.
    fs.writeFileSync(path.join(backend, 'VERSION'), '1.18.13\n');
    const ponte = path.join(meuBot, 'ponte-local');
    fs.mkdirSync(ponte, { recursive: true });
    fs.writeFileSync(path.join(ponte, 'ponte.json'), JSON.stringify({ v: 1, ligada: true, porta: 43210, endereco: '127.0.0.1:43210', usuario: 'pessoa-secreta', chave: path.join(ponte, 'chave'), pasta: '/Users/pessoa-secreta/Projetos' }, null, 2));
    // O Claude Code da máquina foi atualizado: o "Testar conexão" põe o maquina.json em dia.
    fs.writeFileSync(claude, '#!/bin/sh\necho "2.1.400 (Claude Code)"\n', { mode: 0o755 });
    const t2 = sh(m.testar);
    assert.deepEqual(((j) => [j.claudeCode, j.backend])(JSON.parse(fs.readFileSync(path.join(dir, 'maquina.json'), 'utf8'))), ['2.1.400', '1.18.13'], 'o teste regrava o maquina.json');
    assert.match(t2.stdout, /^ferramenta\tconta-padrao\t.*presente/m, 'com claude-global.json: presente');
    assert.match(t2.stdout, /^ferramenta\ttrava\tO agente não roda comandos nem grava arquivos nesta máquina \(backend 1\.18\.13\)$/m);
    assert.match(t2.stdout, /^ferramenta\teste-computador\tEste computador: ligado$/m);
    assert.equal(fim(t2), 'teste=ok');
    for (const segredo of ['CHAVE-SECRETA', '18780', 'root@exemplo.com', '43210', 'pessoa-secreta']) assert.ok(!(t2.stdout + t2.stderr).includes(segredo), 'da conta padrão e da ponte só a presença sai');
    fs.writeFileSync(path.join(ponte, 'ponte.json'), JSON.stringify({ v: 1, ligada: false }));
    assert.match(sh(m.testar).stdout, /Este computador: desligado/, 'ponte desligada pelo app');
    fs.writeFileSync(path.join(backend, 'VERSION'), '1.19.0\n');
    assert.match(sh(m.testar).stdout, /^ferramenta\ttrava\tO agente não roda.*\(backend 1\.19\.0\)$/m, '1.19.0 é mais novo que 1.18.13');
    assert.doesNotMatch(sh(m.instalar).stdout, /^aviso:/m, 'backend novo: instala sem aviso');
    fs.rmSync(path.join(backend, 'VERSION'));
    assert.match(sh(m.testar).stdout, /^ferramenta\ttrava\tAviso: não achei a versão do backend/m);
    assert.equal(fim(sh(m.testar)), 'teste=ok', 'sem saber a versão do backend o teste avisa e não falha');

    // turno.json estragado ou sem a trava: o teste manda religar. Sem o MCP de SSH: o teste e o instalador dizem.
    const guardado = fs.readFileSync(path.join(dir, 'turno.json'), 'utf8');
    fs.writeFileSync(path.join(dir, 'turno.json'), JSON.stringify({ ...JSON.parse(guardado), bloqueadas: ['Bash'] }));
    assert.match(fim(sh(m.testar)), /^teste=erro o turno\.json não bloqueia Write: desligue e ligue/);
    fs.rmSync(path.join(dir, 'turno.json'));
    assert.match(fim(sh(m.testar)), /^teste=erro o arquivo turno\.json não foi gravado/);
    fs.writeFileSync(path.join(dir, 'turno.json'), guardado);
    fs.rmSync(mcp);
    if (!['/opt/homebrew/bin/ssh-mcp-stdio', '/usr/local/bin/ssh-mcp-stdio', '/usr/bin/ssh-mcp-stdio'].some((f) => fs.existsSync(f))) {
      assert.match(fim(sh(m.testar)), /^teste=erro falta o MCP de SSH/);
      const r = sh(m.instalar);
      assert.equal(r.status, 2, 'sem o MCP de SSH o instalador recusa');
      assert.match(r.stdout, /\(comando ssh-mcp-stdio\)/);
    }
    fs.writeFileSync(mcp, '#!/bin/sh\nexit 0\n', { mode: 0o755 });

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
    for (const f of ['turno.json', 'regras.md', 'maquina.json']) assert.ok(!fs.existsSync(path.join(dir, f)), `desligar tira o ${f}: o agente volta a ser o da máquina`);
    assert.ok(fs.existsSync(path.join(tmp, 'dados')) && fs.existsSync(path.join(meuBot, 'claude-global.json')), 'desligar não apaga dados nem a conta padrão');
  } finally {
    vigia.kill('SIGKILL');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('fim de linha: o .gitattributes força LF, porque no Windows o git do app trocaria para CRLF e o sh do Linux sai com código 2', () => {
  const ga = fs.readFileSync(path.join(RAIZ, '.gitattributes'), 'utf8');
  assert.match(ga, /^\* text=auto eol=lf$/m);
  for (const m of manifesto.modulos) {
    for (const f of fs.readdirSync(path.join(RAIZ, m.pasta))) {
      assert.ok(!fs.readFileSync(path.join(RAIZ, m.pasta, f), 'utf8').includes('\r'), `${m.pasta}/${f} sem CR`);
    }
  }
});

test('navegador: regras só para quem tem o adicional; instalar → testar → desinstalar numa pasta com espaço', () => {
  const m = manifesto.modulos.find((x) => x.id === 'navegador');
  assert.equal(m.pagina, undefined, 'sem página: o Navegador é o do app');
  const pasta = path.join(RAIZ, m.pasta || m.id);
  const r = fs.readFileSync(path.join(pasta, 'regras.md'), 'utf8');
  assert.ok(r.trim().length <= 6000, `navegador/regras.md tem ${r.trim().length} caracteres`);
  for (const trecho of ['mcp__navegador__*', 'NUNCA', 'Este computador', 'ligar o 🤖']) assert.ok(r.includes(trecho), `navegador/regras.md sem "${trecho}"`);
  // O Claude Code não manda mais ignorar o navegador: quem tem o adicional recebe as regras deste módulo.
  assert.ok(!/link público, navegador/.test(fs.readFileSync(path.join(RAIZ, 'claude-code', 'regras.md'), 'utf8')));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'modulo com espaco '));
  const dir = path.join(tmp, 'modulos', m.id);
  const env = { ...process.env, HOME: tmp, MODULO_ID: m.id, MODULO_PRODUTO: manifesto.produto, MODULO_VERSAO: m.versao, MODULO_DIR: dir };
  const meuBot = path.join(tmp, '.local', 'share', 'meu-bot');
  fs.mkdirSync(path.join(meuBot, 'backend'), { recursive: true });
  fs.writeFileSync(path.join(meuBot, 'backend', 'VERSION'), '1.18.26\n');
  const sh = (script, e = env) => spawnSync('sh', [path.join(pasta, script)], { cwd: pasta, env: e, encoding: 'utf8', timeout: 60_000 });
  const fim = (x) => x.stdout.trim().split('\n').at(-1);
  try {
    assert.notEqual(sh(m.instalar, { ...env, MODULO_DIR: '' }).status, 0, 'sem MODULO_DIR o instalador recusa');
    const i = sh(m.instalar);
    assert.equal(i.status, 0, i.stdout + i.stderr);
    assert.match(i.stdout, /^navegador=ligado/m);
    assert.match(i.stdout, /chega no 1\.18\.27/, 'avisa do backend antigo');
    assert.match(i.stdout, /ligue o 🤖/, 'avisa que o Navegador ainda não foi preparado');
    // O turno.json: o produto é o do adicional (o backend só junta as regras de quem o tem), sem MCP e sem bloqueio.
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'turno.json'), 'utf8')), { produto: 'meu-bot-navegador', perfis: ['agente'], regras: 'regras.md' });
    assert.equal(fs.readFileSync(path.join(dir, 'regras.md'), 'utf8'), r);
    assert.equal(fs.statSync(path.join(dir, 'regras.md')).mode & 0o777, 0o600);
    // Backend antigo: o teste diz o que falta. Atualizado e sem o Navegador preparado: ok, com o aviso. Preparado: ok.
    assert.match(fim(sh(m.testar)), /^teste=erro o backend desta máquina é o 1\.18\.26/);
    fs.writeFileSync(path.join(meuBot, 'backend', 'VERSION'), '1.18.27\n');
    let t = sh(m.testar);
    assert.equal(fim(t), 'teste=ok', t.stdout);
    assert.match(t.stdout, /ainda não foi preparado/);
    fs.writeFileSync(path.join(meuBot, 'navegador-mcp.mjs'), '');
    t = sh(m.testar);
    assert.equal(fim(t), 'teste=ok', t.stdout);
    assert.match(t.stdout, /está preparado/);
    fs.writeFileSync(path.join(dir, 'turno.json'), '{"produto":"meu-bot-compartilhado","perfis":["agente"],"regras":"regras.md"}');
    assert.match(fim(sh(m.testar)), /^teste=erro o turno\.json não é do adicional/);
    const d = sh(m.desinstalar);
    assert.equal(d.status, 0, d.stdout + d.stderr);
    for (const f of ['turno.json', 'regras.md']) assert.ok(!fs.existsSync(path.join(dir, f)), `sobrou ${f}`);
    assert.ok(fs.existsSync(path.join(meuBot, 'navegador-mcp.mjs')), 'desligar não mexe no Navegador do app');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
