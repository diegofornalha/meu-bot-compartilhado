// O MCP `imagem` do módulo claude-code (claude-code/imagem-mcp.mjs): as partes puras e o servidor inteiro, falando o
// protocolo pela entrada padrão, com um `ssh` de mentira no PATH que roda o roteiro nesta máquina (o mesmo roteiro que
// roda no computador da pessoa: sh do macOS e do Linux). Quem reduz é o que a máquina do teste tiver (sips, ffmpeg ou
// nada): os três caminhos são aceitos, cada um com o que promete.
//   node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { aspasSh, argumentosSsh, caminhosDe, comandoRemoto, ladoDe, lerPonte, lerResposta, medir, motivoSsh, FERRAMENTAS, LADO_PADRAO, TETO_BYTES } from '../claude-code/imagem-mcp.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVIDOR = path.join(RAIZ, 'claude-code', 'imagem-mcp.mjs');

// Um PNG de verdade, de uma cor só, sem biblioteca: assinatura, IHDR, IDAT (linhas com filtro 0) e IEND.
const TABELA = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = TABELA[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const pedaco = (tipo, dados) => { const t = Buffer.from(tipo, 'latin1'), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(dados.length); c.writeUInt32BE(crc(Buffer.concat([t, dados]))); return Buffer.concat([n, t, dados, c]); };
function png(largura, altura) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(largura, 0); ihdr.writeUInt32BE(altura, 4); ihdr[8] = 8; ihdr[9] = 2;
  const linha = Buffer.alloc(1 + largura * 3, 0x66); linha[0] = 0;
  const cru = Buffer.concat(Array.from({ length: altura }, () => linha));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pedaco('IHDR', ihdr), pedaco('IDAT', zlib.deflateSync(cru)), pedaco('IEND', Buffer.alloc(0))]);
}
const tem = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' }).status === 0;

test('medir: tipo e tamanho pelos primeiros bytes (PNG, JPEG, e o que não é imagem)', () => {
  assert.deepEqual(medir(png(64, 48)), { mime: 'image/png', largura: 64, altura: 48 });
  // JPEG: SOI, um APP0 qualquer, e o SOF0 com altura 1920 e largura 1080.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0x80, 0x04, 0x38, 0x03, 0x01, 0x22, 0x00]);
  assert.deepEqual(medir(jpeg), { mime: 'image/jpeg', largura: 1080, altura: 1920 });
  assert.equal(medir(Buffer.from('oi, sou um texto com nome de imagem\n')), null);
  assert.equal(medir(Buffer.alloc(0)), null);
});

test('o pedido: caminhos conferidos (só JPG e PNG, até 6, sem caractere de controle) e o lado dentro da faixa', () => {
  assert.deepEqual(caminhosDe({ caminho: 'a.png' }), { ok: true, caminhos: ['a.png'] });
  assert.deepEqual(caminhosDe({ caminho: 'a.JPG', caminhos: ['b/c d.jpeg'] }).caminhos, ['a.JPG', 'b/c d.jpeg']);
  assert.match(caminhosDe({}).erro, /diga qual imagem/);
  assert.match(caminhosDe({ caminhos: Array(7).fill('a.png') }).erro, /no máximo 6/);
  assert.match(caminhosDe({ caminho: 'segredo.txt' }).erro, /só JPG e PNG/);
  assert.match(caminhosDe({ caminho: 'a.png\nrm -rf x.png' }).erro, /quebra de linha/);
  assert.match(caminhosDe({ caminhos: ['a.png', 7] }).erro, /vazio/);
  assert.equal(ladoDe(undefined), LADO_PADRAO);
  assert.deepEqual([ladoDe(10), ladoDe(99999), ladoDe('900'), ladoDe('x')], [256, 2000, 900, LADO_PADRAO]);
  assert.deepEqual(FERRAMENTAS.map((f) => f.name), ['ver_imagem']);
});

test('lerPonte: só segue com a ponte ligada, e cada campo que vira argumento do ssh é conferido', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte de teste '));
  try {
    const grava = (j) => fs.writeFileSync(path.join(tmp, 'ponte.json'), JSON.stringify(j));
    assert.match(lerPonte(tmp).erro, /não está ligado/, 'sem arquivo');
    const boa = { v: 1, ligada: true, endereco: '127.0.0.1:43210', usuario: 'pessoa', chave: '/x/chave', pasta: '/Users/pessoa/Projetos' };
    grava({ ...boa, ligada: false });
    assert.match(lerPonte(tmp).erro, /não está ligado/);
    grava(boa);
    assert.deepEqual(lerPonte(tmp), { ok: true, host: '127.0.0.1', porta: 43210, usuario: 'pessoa', chave: '/x/chave', knownHosts: path.join(tmp, 'known_hosts') });
    grava({ ...boa, knownHosts: '/y/known_hosts' });
    assert.equal(lerPonte(tmp).knownHosts, '/y/known_hosts');
    // O que viraria opção do ssh ou comando: recusado antes de chegar lá.
    for (const ruim of [{ usuario: '-oProxyCommand=x' }, { usuario: 'a b' }, { endereco: '-oProxyCommand=x:22' }, { endereco: '127.0.0.1' }, { endereco: '127.0.0.1:99999' }, { chave: 'chave' }, { chave: '' }]) {
      grava({ ...boa, ...ruim });
      assert.equal(lerPonte(tmp).ok, false, JSON.stringify(ruim));
    }
    const p = lerPonte((grava(boa), tmp));
    const args = argumentosSsh(p, 'comando');
    assert.deepEqual(args.slice(-8), ['-i', '/x/chave', '-p', '43210', '-l', 'pessoa', '127.0.0.1', 'comando']);
    for (const o of ['BatchMode=yes', 'IdentitiesOnly=yes', 'StrictHostKeyChecking=yes', `UserKnownHostsFile=${path.join(tmp, 'known_hosts')}`, 'GlobalKnownHostsFile=/dev/null', 'ControlMaster=no']) assert.ok(args.includes(o), o);
    assert.deepEqual(args.slice(0, 2), ['-F', '/dev/null'], 'sem ler a configuração de ssh de ninguém');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a resposta do roteiro e do ssh: marcas, erros com a frase certa, e nenhuma porta na frase', () => {
  const b64 = png(64, 48).toString('base64');
  const r = lerResposta(`aviso do shell de login\nMEUBOT-IMAGEM original 123 64 48\n${b64}\nMEUBOT-FIM\n`, 'a.png');
  assert.deepEqual([r.ok, r.mime, r.largura, r.altura, r.reduzida, r.bytesDoArquivo], [true, 'image/png', 64, 48, false, 123]);
  assert.equal(r.base64, b64);
  assert.match(lerResposta('MEUBOT-ERRO nao-existe\n', 'a.png').erro, /não achei a\.png/);
  assert.match(lerResposta('MEUBOT-ERRO sem-redutor\n', 'a.png').erro, /reduza por comando/);
  assert.match(lerResposta(`MEUBOT-IMAGEM original 3 0 0\n${Buffer.from('oi\n').toString('base64')}\nMEUBOT-FIM\n`, 'a.png').erro, /não é uma imagem JPG nem PNG de verdade/);
  assert.match(lerResposta(`MEUBOT-IMAGEM original 9 0 0\n${b64.slice(0, 40)}`, 'a.png').erro, /cortada/);
  assert.equal(lerResposta('', 'a.png').erro, null, 'sem marca nenhuma: quem explica é o motivo do ssh');
  const recusa = motivoSsh(255, 'ssh: connect to host 127.0.0.1 port 43210: Connection refused');
  assert.match(recusa, /Este computador parece desligado/);
  assert.ok(!/43210|127\.0\.0\.1/.test(recusa));
  assert.match(motivoSsh(255, 'Host key verification failed.'), /releia o ponte\.json/);
  assert.match(motivoSsh(97, 'ponte: a pasta escolhida não existe mais'), /^ponte: a pasta escolhida não existe mais$/);
  assert.match(motivoSsh('ENOENT', ''), /não tem o comando ssh/);
});

// Fala com o servidor como o Claude Code fala: uma mensagem por linha. Devolve as respostas por id.
function conversar(env, pasta, pedidos) {
  return new Promise((ok, erro) => {
    const f = spawn(process.execPath, [SERVIDOR, '--ponte', pasta], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    f.stdout.on('data', (c) => { out += c; });
    f.stderr.on('data', (c) => { err += c; });
    f.on('error', erro);
    f.on('close', () => { try { ok(Object.fromEntries(out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((j) => [j.id, j]))); } catch (e) { erro(new Error(`${e.message}\n${err}\n${out.slice(0, 300)}`)); } });
    pedidos.forEach((p, i) => f.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...p })}\n`));
    f.stdin.end();
  });
}
const ver = (argumentos) => ({ method: 'tools/call', params: { name: 'ver_imagem', arguments: argumentos } });

test('o servidor inteiro, com um ssh de mentira: devolve a imagem ao modelo, reduz a grande, recusa o resto e não grava nada', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'imagem com espaco ')));
  try {
    const bin = path.join(tmp, 'bin'), ponte = path.join(tmp, 'maquina', 'ponte-local'), pasta = path.join(tmp, 'computador da pessoa', 'pasta');
    for (const d of [bin, ponte, pasta, path.join(tmp, 'temporarios')]) fs.mkdirSync(d, { recursive: true });
    // O ssh de mentira: anota os argumentos (menos o comando) e roda o comando na "pasta", como o invólucro da ponte.
    fs.writeFileSync(path.join(bin, 'ssh'), `#!/bin/sh\nfor a; do ult=$a; done\nprintf '%s\\n' "$@" | sed '$d' >>${aspasSh(path.join(tmp, 'ssh-args'))}\ncd ${aspasSh(pasta)} && exec sh -c "$ult"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(ponte, 'ponte.json'), JSON.stringify({ v: 1, ligada: true, endereco: '127.0.0.1:43210', usuario: 'pessoa', chave: path.join(ponte, 'chave'), pasta, acesso: 'pasta' }));
    const pequena = png(64, 48), grande = png(1600, 900);
    fs.writeFileSync(path.join(pasta, 'pequena.png'), pequena);
    fs.writeFileSync(path.join(pasta, 'grande.png'), grande);
    fs.writeFileSync(path.join(pasta, "qua'dro 1 $(touch fui).png"), pequena);
    fs.writeFileSync(path.join(pasta, 'falsa.png'), 'oi, sou um texto\n');
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: path.join(tmp, 'maquina'), TMPDIR: path.join(tmp, 'temporarios') };
    const antes = fs.readdirSync(path.join(tmp, 'maquina'), { recursive: true }).sort();

    const r = await conversar(env, ponte, [
      { method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { method: 'tools/list' },
      ver({ caminho: 'pequena.png' }),
      ver({ caminho: 'grande.png', lado_max: 400 }),
      ver({ caminhos: [path.join(pasta, 'pequena.png'), 'nao-existe.png', "qua'dro 1 $(touch fui).png"] }),
      ver({ caminho: 'falsa.png' }),
      ver({ caminho: 'segredo.txt' }),
      { method: 'tools/call', params: { name: 'outra', arguments: {} } },
      { method: 'ping' },
    ]);
    assert.equal(r[1].result.serverInfo.name, 'meu-bot-imagem');
    assert.equal(r[1].result.protocolVersion, '2025-06-18');
    assert.deepEqual(r[2].result.tools.map((t) => t.name), ['ver_imagem']);
    assert.deepEqual(r[9].result, {});

    // A pequena chega inteira. Com sips (macOS) o roteiro sabe o tamanho e devolve o próprio arquivo; sem sips e com
    // ffmpeg ela passa pelo redutor e chega em JPG do mesmo tamanho; sem os dois, o próprio arquivo.
    const [texto, imagem] = r[3].result.content;
    assert.equal(r[3].result.isError, undefined);
    assert.match(texto.text, /^pequena\.png: 64×48 px/);
    const bytes = Buffer.from(imagem.data, 'base64');
    assert.deepEqual([medir(bytes).largura, medir(bytes).altura], [64, 48]);
    assert.equal(imagem.mimeType, medir(bytes).mime);
    if (tem('sips') || !tem('ffmpeg')) assert.ok(bytes.equals(pequena), 'o próprio arquivo, byte a byte');

    // A grande (1600×900) com lado_max 400: reduzida onde há redutor; onde não há, volta como está e a frase diz.
    const [tg, ig] = r[4].result.content;
    const mg = medir(Buffer.from(ig.data, 'base64'));
    if (tem('sips') || tem('ffmpeg')) {
      assert.ok(Math.max(mg.largura, mg.altura) <= 400 && mg.largura > mg.altura, `reduzida para ${mg.largura}×${mg.altura}`);
      assert.equal(ig.mimeType, 'image/jpeg');
      if (tem('sips')) assert.match(tg.text, /reduzida para caber; o arquivo tem 1600×900 px/);
    } else {
      assert.deepEqual([mg.largura, mg.altura], [1600, 900]);
      assert.match(tg.text, /maior que os 400 px pedidos: este computador não tinha como reduzir/);
    }

    // Várias de uma vez: cada uma com a sua linha; a que não existe vira uma frase, sem derrubar as outras.
    const varias = r[5].result.content;
    assert.equal(r[5].result.isError, undefined, 'uma falha entre várias não é erro do pedido');
    assert.equal(varias.filter((b) => b.type === 'image').length, 2);
    assert.ok(varias.some((b) => b.type === 'text' && /^Erro: não achei nao-existe\.png/.test(b.text)));
    assert.ok(!fs.existsSync(path.join(pasta, 'fui')), 'o nome do arquivo não vira comando');

    assert.deepEqual([r[6].result.isError, r[7].result.isError, r[8].result.isError], [true, true, true]);
    assert.match(r[6].result.content[0].text, /falsa\.png não é uma imagem JPG nem PNG de verdade/);
    assert.match(r[7].result.content[0].text, /só JPG e PNG/);
    assert.match(r[8].result.content[0].text, /ferramenta desconhecida/);

    // O ssh recebeu a chave e a chave de host da ponte, e nada desta máquina mudou (nem temporário sobrou).
    const args = fs.readFileSync(path.join(tmp, 'ssh-args'), 'utf8');
    for (const a of [path.join(ponte, 'chave'), `UserKnownHostsFile=${path.join(ponte, 'known_hosts')}`, '43210', 'pessoa', '127.0.0.1', 'BatchMode=yes']) assert.ok(args.includes(`${a}\n`), `o ssh recebe ${a}`);
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'maquina'), { recursive: true }).sort(), antes, 'nada gravado na máquina');
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'temporarios')), [], 'o temporário do redutor é apagado');

    // Um arquivo acima do teto sem redutor nenhum: o roteiro manda reduzir por comando (PATH só com o básico e sem sips/ffmpeg).
    const basico = path.join(tmp, 'basico');
    fs.mkdirSync(basico);
    for (const c of ['sh', 'wc', 'tr', 'base64', 'sed', 'head', 'cat', 'printf']) { const de = spawnSync('sh', ['-c', `command -v ${c}`], { encoding: 'utf8' }).stdout.trim(); if (path.isAbsolute(de)) fs.symlinkSync(de, path.join(basico, c)); }
    fs.writeFileSync(path.join(bin, 'ssh'), `#!/bin/sh\nfor a; do ult=$a; done\ncd ${aspasSh(pasta)} && PATH=${aspasSh(basico)} exec sh -c "$ult"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(pasta, 'enorme.png'), Buffer.concat([png(8, 8), Buffer.alloc(TETO_BYTES + 10)]));
    const semRedutor = await conversar(env, ponte, [ver({ caminho: 'enorme.png' }), ver({ caminho: 'pequena.png' })]);
    assert.match(semRedutor[1].result.content[0].text, /^Erro: enorme\.png passa de 3,0 MB e este computador não tem como reduzir/);
    assert.ok(Buffer.from(semRedutor[2].result.content[1].data, 'base64').equals(pequena), 'sem redutor a que cabe volta como está');

    // A ponte desligada, e o ssh que não conecta: a frase para a pessoa, sem endereço.
    fs.writeFileSync(path.join(bin, 'ssh'), '#!/bin/sh\necho "ssh: connect to host 127.0.0.1 port 43210: Connection refused" >&2\nexit 255\n', { mode: 0o755 });
    const caiu = await conversar(env, ponte, [ver({ caminho: 'pequena.png' })]);
    assert.equal(caiu[1].result.isError, true);
    assert.match(caiu[1].result.content[0].text, /Este computador parece desligado/);
    assert.ok(!/43210/.test(JSON.stringify(caiu[1].result)));
    fs.writeFileSync(path.join(ponte, 'ponte.json'), JSON.stringify({ v: 1, ligada: false }));
    const desligada = await conversar(env, ponte, [ver({ caminho: 'pequena.png' })]);
    assert.match(desligada[1].result.content[0].text, /^Erro: Este computador não está ligado/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('o comando que vai para o ssh: o roteiro e o caminho entre aspas, os números por último', () => {
  const c = comandoRemoto("a'b.png", 900);
  assert.ok(c.startsWith("/bin/sh -c '"));
  assert.ok(c.endsWith(` meu-bot-ver 'a'\\''b.png' 900 ${TETO_BYTES} ${40 * 1024 * 1024}`));
  assert.equal(aspasSh("x'y"), "'x'\\''y'");
});
