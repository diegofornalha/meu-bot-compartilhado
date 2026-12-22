#!/usr/bin/env node
/**
 * imagem-mcp.mjs — servidor MCP (stdio) "imagem" do Claude Code Compartilhado, um arquivo só, sem dependências.
 * Uma ferramenta, `ver_imagem`: mostra ao agente uma imagem (JPG ou PNG) que está no computador da pessoa. Sem ela o
 * agente só recebia texto da ponte "Este computador" e trabalhava com imagem às cegas (medindo, ou abrindo no Navegador
 * da pessoa, na frente dela).
 *
 * Caminho: lê o ponte.json que o app grava nesta máquina, chama o `ssh` daqui com a chave e o known_hosts da ponte (a
 * chave nunca é lida: só o caminho dela vai para o ssh) e roda no computador da pessoa um roteiro de sh que devolve a
 * imagem em base64 entre duas marcas. Passa pelo mesmo invólucro da ponte: com o acesso "só a pasta", arquivo de fora da
 * pasta não é lido. Nada é gravado nesta máquina. No computador da pessoa, só um temporário do `sips`, apagado em seguida.
 *
 * Tamanho: imagem dentro de `lado_max` (maior lado, padrão 1280 px) e do teto de bytes volta como está. Maior, é
 * reduzida lá: `sips` (macOS; não funciona dentro do sandbox do "só a pasta", que nega a pasta temporária dele) e,
 * se não der, `ffmpeg` (funciona nos dois níveis e no Linux do Windows). Sem redutor, a original volta se couber no teto.
 *
 * Uso: node imagem-mcp.mjs [--ponte <pasta do ponte.json>]
 * Protocolo: JSON-RPC 2.0, uma mensagem por linha (initialize, tools/list, tools/call, ping, notifications).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const LADO_PADRAO = 1280;
export const LADO_MIN = 256;
export const LADO_MAX = 2000;
/** O que volta ao modelo, em bytes do arquivo: em base64 fica abaixo dos 5 MB que a API aceita por imagem. */
export const TETO_BYTES = 3_000_000;
/** Acima disto o arquivo nem é aberto para reduzir. */
export const TETO_ORIGINAL = 40 * 1024 * 1024;
export const MAX_POR_PEDIDO = 6;
const ESPERA_MS = 60_000;

/** Texto entre aspas simples para o shell (sh, bash e zsh), com qualquer caractere dentro. */
export const aspasSh = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/**
 * O roteiro que roda no computador da pessoa (sh do macOS e do Linux). Argumentos: caminho, lado máximo, teto de bytes
 * do que volta, teto do arquivo original. Responde "MEUBOT-IMAGEM <original|reduzida> <bytes do arquivo> <largura>
 * <altura>" (0 0 = não soube medir), a imagem em base64 numa linha e "MEUBOT-FIM"; ou "MEUBOT-ERRO <código>".
 * As marcas existem porque o shell de login da pessoa pode escrever outras coisas antes.
 */
export const ROTEIRO = [
  'f=$1; L=$2; T=$3; G=$4',
  'case "$f" in "~/"*) f="$HOME/${f#??}";; esac',
  'fim() { echo "MEUBOT-ERRO $1"; exit 0; }',
  '[ -f "$f" ] || fim nao-existe',
  '[ -r "$f" ] || fim sem-leitura',
  's=$(wc -c <"$f" 2>/dev/null | tr -d " \\t")',
  'case "$s" in ""|*[!0-9]*) fim sem-leitura;; esac',
  '[ "$s" -le "$G" ] || fim grande',
  'w=0; h=0',
  'if command -v sips >/dev/null 2>&1; then',
  '  d=$(sips -g pixelWidth -g pixelHeight "$f" 2>/dev/null)',
  '  w=$(printf "%s\\n" "$d" | sed -n "s/^ *pixelWidth: *\\([0-9][0-9]*\\).*/\\1/p" | head -1)',
  '  h=$(printf "%s\\n" "$d" | sed -n "s/^ *pixelHeight: *\\([0-9][0-9]*\\).*/\\1/p" | head -1)',
  '  w=${w:-0}; h=${h:-0}',
  'fi',
  'm=$w; [ "$h" -gt "$m" ] && m=$h',
  'manda() { echo "MEUBOT-IMAGEM $1 $s $w $h"; base64 <"$2" | tr -d "\\n"; echo; echo "MEUBOT-FIM"; }',
  'if [ "$m" -gt 0 ] && [ "$m" -le "$L" ] && [ "$s" -le "$T" ]; then manda original "$f"; exit 0; fi',
  // sips: só quando sabe o tamanho (o -Z também aumenta imagem pequena; por isso o Z nunca passa do maior lado).
  'if [ "$m" -gt 0 ]; then',
  '  Z=$L; [ "$m" -lt "$Z" ] && Z=$m',
  '  D=$(mktemp -d "${TMPDIR:-/tmp}/meu-bot-ver.XXXXXX" 2>/dev/null) || D=',
  '  if [ -n "$D" ]; then',
  '    if sips -Z "$Z" -s format jpeg -s formatOptions 82 "$f" --out "$D/i.jpg" >/dev/null 2>&1 && [ -s "$D/i.jpg" ]; then',
  '      manda reduzida "$D/i.jpg"; rm -f "$D/i.jpg"; rmdir "$D" 2>/dev/null; exit 0',
  '    fi',
  '    rm -f "$D/i.jpg"; rmdir "$D" 2>/dev/null',
  '  fi',
  'fi',
  'if command -v ffmpeg >/dev/null 2>&1; then',
  '  b=$(ffmpeg -v error -nostdin -i "$f" -frames:v 1 -vf "scale=\'min($L,iw)\':\'min($L,ih)\':force_original_aspect_ratio=decrease:force_divisible_by=2" -f image2pipe -c:v mjpeg -q:v 4 - 2>/dev/null | base64 | tr -d "\\n")',
  '  if [ -n "$b" ]; then echo "MEUBOT-IMAGEM reduzida $s $w $h"; printf "%s\\n" "$b"; echo "MEUBOT-FIM"; exit 0; fi',
  'fi',
  'if [ "$s" -le "$T" ]; then manda original "$f"; exit 0; fi',
  'fim sem-redutor',
].join('\n');

/** O comando inteiro que vai para o ssh (uma string: o sshd da ponte entrega ao shell da pessoa). */
export function comandoRemoto(caminho, lado) {
  return `/bin/sh -c ${aspasSh(ROTEIRO)} meu-bot-ver ${aspasSh(caminho)} ${lado} ${TETO_BYTES} ${TETO_ORIGINAL}`;
}

/** O lado máximo pedido, dentro da faixa; sem número, o padrão. */
export function ladoDe(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return LADO_PADRAO;
  return Math.min(LADO_MAX, Math.max(LADO_MIN, n));
}

/** Os caminhos do pedido (`caminho`, `caminhos` ou os dois), conferidos. Devolve { ok, caminhos } ou { ok: false, erro }. */
export function caminhosDe(args) {
  const lista = [];
  if (typeof args?.caminho === 'string') lista.push(args.caminho);
  if (Array.isArray(args?.caminhos)) for (const c of args.caminhos) lista.push(c);
  if (lista.length === 0) return { ok: false, erro: 'diga qual imagem: caminho (uma) ou caminhos (até 6)' };
  if (lista.length > MAX_POR_PEDIDO) return { ok: false, erro: `no máximo ${MAX_POR_PEDIDO} imagens por pedido (vieram ${lista.length}): peça em partes` };
  for (const c of lista) {
    if (typeof c !== 'string' || c.trim() === '') return { ok: false, erro: 'caminho vazio' };
    if (c.length > 2000) return { ok: false, erro: 'caminho comprido demais' };
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(c)) return { ok: false, erro: 'caminho com quebra de linha ou caractere de controle' };
    if (!/\.(png|jpe?g)$/i.test(c)) return { ok: false, erro: `só JPG e PNG (${path.basename(c)} não é): converta por comando no computador da pessoa e peça de novo` };
  }
  return { ok: true, caminhos: lista };
}

/**
 * O que o ssh precisa saber da ponte, lido do ponte.json. Confere cada campo: eles viram argumentos de um comando.
 * Devolve { ok, host, porta, usuario, chave, knownHosts } ou { ok: false, erro }.
 */
export function lerPonte(pasta) {
  const desligada = 'Este computador não está ligado: peça à pessoa para abrir Este computador na lateral do app, escolher a pasta e ligar';
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(pasta, 'ponte.json'), 'utf8')); } catch { return { ok: false, erro: desligada }; }
  if (j === null || typeof j !== 'object' || j.ligada !== true) return { ok: false, erro: desligada };
  const m = /^([A-Za-z0-9][A-Za-z0-9.-]{0,252}):(\d{2,5})$/.exec(String(j.endereco || ''));
  const porta = m ? Number(m[2]) : 0;
  if (!m || porta < 1 || porta > 65535) return { ok: false, erro: 'o endereço de Este computador veio num formato que não conheço: atualize o app' };
  const usuario = String(j.usuario || '');
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/.test(usuario)) return { ok: false, erro: 'o nome de usuário de Este computador veio num formato que não conheço' };
  const chave = String(j.chave || '');
  if (!path.isAbsolute(chave)) return { ok: false, erro: 'a ponte não diz onde está a chave: desligue e ligue Este computador' };
  const knownHosts = typeof j.knownHosts === 'string' && path.isAbsolute(j.knownHosts) ? j.knownHosts : path.join(pasta, 'known_hosts');
  return { ok: true, host: m[1], porta, usuario, chave, knownHosts };
}

/** Os argumentos do ssh: só a chave da ponte, só a chave de host conhecida, sem ler configuração e sem gravar nada aqui. */
export function argumentosSsh(p, comando) {
  return [
    '-F', '/dev/null', '-T',
    '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'IdentityAgent=none',
    '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${p.knownHosts}`, '-o', 'GlobalKnownHostsFile=/dev/null',
    '-o', 'ControlMaster=no', '-o', 'ControlPath=none', '-o', 'ConnectTimeout=15', '-o', 'LogLevel=ERROR',
    '-i', p.chave, '-p', String(p.porta), '-l', p.usuario, p.host, comando,
  ];
}

/** Tipo e tamanho de uma imagem pelos primeiros bytes; null = não é PNG nem JPEG. */
export function medir(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    return { mime: 'image/png', largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marca = buf[i + 1];
      if (marca === 0xff) { i += 1; continue; }
      // SOF0 a SOF15, menos DHT (C4), JPG (C8) e DAC (CC): é onde ficam a altura e a largura.
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { mime: 'image/jpeg', largura: buf.readUInt16BE(i + 7), altura: buf.readUInt16BE(i + 5) };
      }
      if (marca === 0xd8 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7)) { i += 2; continue; }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return { mime: 'image/jpeg', largura: 0, altura: 0 };
  }
  return null;
}

const mb = (n) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

/** O que dizer quando o roteiro recusa. */
export function motivo(codigo, caminho) {
  if (codigo === 'nao-existe') return `não achei ${caminho} no computador da pessoa (confira o nome com ls; com o acesso só à pasta, arquivo de fora dela não aparece)`;
  if (codigo === 'sem-leitura') return `não consegui ler ${caminho} (sem permissão)`;
  if (codigo === 'grande') return `${caminho} passa de ${mb(TETO_ORIGINAL)}: gere uma versão menor por comando e peça de novo`;
  if (codigo === 'sem-redutor') return `${caminho} passa de ${mb(TETO_BYTES)} e este computador não tem como reduzir por aqui: reduza por comando (ffmpeg -i <imagem> -vf scale=1280:-2 <saída>.jpg, ou sips -Z 1280 fora do acesso só à pasta) e peça a versão menor`;
  return `o computador da pessoa respondeu algo que não entendi (${String(codigo).slice(0, 60)})`;
}

/**
 * Lê a resposta do roteiro. Devolve { ok, mime, base64, largura, altura, reduzida, bytesDoArquivo, larguraOriginal,
 * alturaOriginal } ou { ok: false, erro }.
 */
export function lerResposta(texto, caminho) {
  const erro = /^MEUBOT-ERRO ([a-z-]{1,30})\s*$/m.exec(texto);
  const cab = /^MEUBOT-IMAGEM (original|reduzida) (\d{1,12}) (\d{1,6}) (\d{1,6})\r?\n/m.exec(texto);
  if (!cab) return { ok: false, erro: erro ? motivo(erro[1], caminho) : null };
  const ini = cab.index + cab[0].length;
  const fim = texto.indexOf('MEUBOT-FIM', ini);
  if (fim < 0) return { ok: false, erro: `a imagem ${caminho} chegou cortada: tente de novo` };
  const b64 = texto.slice(ini, fim).replace(/[^A-Za-z0-9+/=]/g, '');
  const buf = Buffer.from(b64, 'base64');
  const med = medir(buf);
  if (!med) return { ok: false, erro: `${caminho} não é uma imagem JPG nem PNG de verdade (o nome diz que é, o conteúdo não)` };
  if (buf.length > TETO_BYTES * 1.5) return { ok: false, erro: motivo('sem-redutor', caminho) };
  return {
    ok: true, mime: med.mime, base64: buf.toString('base64'), largura: med.largura, altura: med.altura,
    reduzida: cab[1] === 'reduzida', bytesDoArquivo: Number(cab[2]), larguraOriginal: Number(cab[3]), alturaOriginal: Number(cab[4]),
  };
}

/** O que dizer quando o ssh falha antes de o roteiro responder. Sem endereço nem porta na frase. */
export function motivoSsh(codigo, stderr) {
  const e = String(stderr || '');
  if (/Connection refused|Connection timed out|No route to host|Connection closed|Connection reset/i.test(e)) return 'não consegui falar com o computador da pessoa: Este computador parece desligado (ou o app fechou). Releia o ponte.json e, se ele disser ligado, peça à pessoa para desligar e ligar Este computador';
  if (/Host key verification failed|REMOTE HOST IDENTIFICATION|Permission denied/i.test(e)) return 'a ponte mudou desde a última leitura: releia o ponte.json e tente de novo; se repetir, peça à pessoa para desligar e ligar Este computador';
  const ponte = /^ponte: .{1,200}$/m.exec(e);
  if (ponte) return ponte[0];
  if (codigo === 'ENOENT') return 'esta máquina não tem o comando ssh: quem administra a máquina instala (pacote openssh-client)';
  if (codigo === 'tempo') return 'o computador da pessoa não respondeu em 60 s: tente de novo';
  return `não consegui buscar a imagem (o ssh saiu com ${codigo})`;
}

/** Roda o ssh e junta a saída (com teto). Devolve { codigo, saida, stderr }. */
function rodarSsh(args) {
  return new Promise((resolve) => {
    let filho;
    try { filho = spawn('ssh', args, { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { resolve({ codigo: e.code || 'erro', saida: '', stderr: '' }); return; }
    const partes = []; let tam = 0; let stderr = ''; let acabou = false;
    const teto = Math.ceil(TETO_BYTES * 1.5 * 4 / 3) + 200_000;
    const fim = (codigo) => { if (acabou) return; acabou = true; clearTimeout(relogio); resolve({ codigo, saida: Buffer.concat(partes).toString('latin1'), stderr }); };
    const relogio = setTimeout(() => { try { filho.kill('SIGKILL'); } catch { /* já saiu */ } fim('tempo'); }, ESPERA_MS);
    filho.stdout.on('data', (c) => { tam += c.length; if (tam > teto) { try { filho.kill('SIGKILL'); } catch { /* já saiu */ } return; } partes.push(c); });
    filho.stderr.on('data', (c) => { if (stderr.length < 4000) stderr += c.toString('utf8'); });
    filho.on('error', (e) => fim(e.code || 'erro'));
    filho.on('close', (codigo) => fim(codigo));
  });
}

/** Busca uma imagem. Devolve os blocos de conteúdo do MCP (um texto e, se deu certo, a imagem) e se falhou. */
export async function ver(pastaDaPonte, caminho, lado) {
  const p = lerPonte(pastaDaPonte);
  if (!p.ok) return { falhou: true, blocos: [{ type: 'text', text: `Erro: ${p.erro}` }] };
  const r = await rodarSsh(argumentosSsh(p, comandoRemoto(caminho, lado)));
  const lida = lerResposta(r.saida, caminho);
  if (!lida.ok) return { falhou: true, blocos: [{ type: 'text', text: `Erro: ${lida.erro || motivoSsh(r.codigo, r.stderr)}` }] };
  const tam = lida.largura && lida.altura ? `${lida.largura}×${lida.altura} px` : 'tamanho não medido';
  const de = lida.larguraOriginal && lida.alturaOriginal ? `${lida.larguraOriginal}×${lida.alturaOriginal} px, ` : '';
  // "reduzida" no roteiro quer dizer "passou pelo redutor": sem saber o tamanho do arquivo (Linux, sem sips), o ffmpeg
  // regrava em JPG mesmo quando a imagem já cabia.
  const menor = lida.larguraOriginal > lida.largura || lida.alturaOriginal > lida.altura;
  let nota = '';
  if (lida.reduzida) nota = menor ? ` (reduzida para caber; o arquivo tem ${de}${mb(lida.bytesDoArquivo)})` : ` (regravada em JPG no caminho; o arquivo tem ${de}${mb(lida.bytesDoArquivo)})`;
  if (!lida.reduzida && Math.max(lida.largura, lida.altura) > lado) nota = ` (maior que os ${lado} px pedidos: este computador não tinha como reduzir, veio como está)`;
  return { falhou: false, blocos: [{ type: 'text', text: `${caminho}: ${tam}${nota}` }, { type: 'image', data: lida.base64, mimeType: lida.mime }] };
}

export const FERRAMENTAS = [{
  name: 'ver_imagem',
  description: 'Mostra a você uma imagem (JPG ou PNG) que está no computador da pessoa: foto, captura de tela, quadro de vídeo, folha de quadros. Passe caminho (relativo à pasta de trabalho, ou absoluto); para várias de uma vez, caminhos (até 6). Imagem maior que lado_max (maior lado em pixels, padrão 1280, até 2000) chega reduzida; para ver um detalhe fino, recorte ou amplie o trecho por comando e peça o recorte. Use esta ferramenta sempre que precisar enxergar uma imagem, em vez de abri-la no Navegador. Nada é gravado nesta máquina.',
  inputSchema: {
    type: 'object',
    properties: {
      caminho: { type: 'string', description: 'Uma imagem. Relativo à pasta de trabalho, ou absoluto.' },
      caminhos: { type: 'array', items: { type: 'string' }, maxItems: MAX_POR_PEDIDO, description: 'Várias imagens de uma vez (até 6).' },
      lado_max: { type: 'number', description: 'Maior lado, em pixels, da imagem que chega (256 a 2000; padrão 1280).' },
    },
    additionalProperties: false,
  },
}];

/** Atende um pedido tools/call de ver_imagem: o resultado do MCP ({ content, isError? }). */
export async function atender(pastaDaPonte, args) {
  const c = caminhosDe(args);
  if (!c.ok) return { content: [{ type: 'text', text: `Erro: ${c.erro}` }], isError: true };
  const lado = ladoDe(args?.lado_max);
  const feitos = await Promise.all(c.caminhos.map((caminho) => ver(pastaDaPonte, caminho, lado)));
  const content = feitos.flatMap((f) => f.blocos);
  return feitos.every((f) => f.falhou) ? { content, isError: true } : { content };
}

function servir() {
  const arg = (nome) => process.argv.find((a, i) => process.argv[i - 1] === nome);
  const pasta = arg('--ponte') || path.join(os.homedir(), '.local', 'share', 'meu-bot', 'ponte-local');
  const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params } = msg;
    if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'meu-bot-imagem', version: '1.0.0' } } });
    if (typeof method === 'string' && method.startsWith('notifications/')) return undefined;
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: FERRAMENTAS } });
    if (method === 'tools/call') {
      try {
        if (params?.name !== 'ver_imagem') throw new Error(`ferramenta desconhecida: ${params?.name}`);
        send({ jsonrpc: '2.0', id, result: await atender(pasta, params?.arguments || {}) });
      } catch (e) {
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Erro: ${e.message}` }], isError: true } });
      }
      return undefined;
    }
    if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `método não suportado: ${method}` } });
    return undefined;
  });
  // Sem process.exit ao fechar a entrada: a resposta de uma imagem é grande e a escrita no pipe termina depois; o
  // processo sai sozinho quando não sobra pedido em andamento.
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) servir();
