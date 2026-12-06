// O serviço do módulo na máquina: a página (../pagina) e a API dela, só em 127.0.0.1. Node puro, sem npm.
//
// Quem pode entrar: só quem traz o token desta instalação (o arquivo que o meu-bot cria ao ligar o módulo, caminho em
// MODULO_PAGINA_TOKEN). A página chega com `?token=` uma vez: o serviço grava um cookie HttpOnly e redireciona para a
// mesma rota sem o token (ele não fica na barra nem no histórico). Scripts e o agente mandam `Authorization: Bearer`.
// Sem o arquivo do token, todo pedido é recusado.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLicenca } from './licenca.mjs';

/** true = a API só responde se o produto estiver na licença da máquina (add-on pago). false = basta o módulo estar ligado. */
const EXIGE_LICENCA = false;

const PORTA = Number(process.env.PORTA || 8845);
const PRODUTO = process.env.MODULO_PRODUTO || 'meu-bot-exemplo';
const VERSAO = process.env.MODULO_VERSAO || '';
const TOKEN_ARQ = process.env.MODULO_PAGINA_TOKEN || '';
const OPCOES_ARQ = process.env.MODULO_OPCOES || '';
const DADOS = process.env.MODULO_DADOS || path.join(os.homedir(), '.local', 'share', PRODUTO);
const PAGINA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'pagina');
const COOKIE = 'modulo';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
// A página só carrega o que vem daqui.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'";

const log = (m) => process.stdout.write(`${new Date().toISOString()} ${m}\n`);
const licenca = createLicenca(PRODUTO, { log });

function json(res, status, corpo, extra = {}) {
  const dados = JSON.stringify(corpo);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(dados), 'Cache-Control': 'no-store', ...extra });
  res.end(dados);
}

/** O token desta instalação (relido se o arquivo mudar: religar o módulo não pede reinício). */
let tokenCache = { mtime: -1, valor: null };
function tokenAtual() {
  try {
    const st = fs.statSync(TOKEN_ARQ);
    if (st.mtimeMs !== tokenCache.mtime) tokenCache = { mtime: st.mtimeMs, valor: fs.readFileSync(TOKEN_ARQ, 'utf8').trim() || null };
  } catch { tokenCache = { mtime: -1, valor: null }; }
  return tokenCache.valor;
}
const igual = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function cookieDe(req) {
  for (const p of String(req.headers.cookie || '').split(';')) { const [k, ...v] = p.trim().split('='); if (k === COOKIE) return v.join('='); }
  return null;
}
function autorizado(req) {
  const t = tokenAtual();
  if (t === null) return false;
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ') && igual(auth.slice(7).trim(), t)) return true;
  return igual(cookieDe(req), t);
}

/** As opções que a pessoa salvou no meu-bot (página Módulos). Lidas a cada pedido: mudar não pede reinício. */
function opcoes() {
  try { const o = JSON.parse(fs.readFileSync(OPCOES_ARQ, 'utf8')); return o !== null && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
}

function servirArquivo(res, rota) {
  const nome = rota === '/' ? 'index.html' : rota.slice(1);
  if (!/^[a-z0-9-]+\.(html|js|css|svg)$/.test(nome)) return json(res, 404, { erro: 'não encontrado' });
  let dados;
  try { dados = fs.readFileSync(path.join(PAGINA, nome)); } catch { return json(res, 404, { erro: 'não encontrado' }); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(nome)], 'Content-Length': dados.length, 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(dados);
}

const servidor = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://127.0.0.1:${PORTA}`);
    // A primeira visita traz ?token=: vira cookie e o endereço fica limpo.
    const t = tokenAtual(), naUrl = u.searchParams.get('token');
    if (naUrl !== null && t !== null && igual(naUrl, t)) {
      u.searchParams.delete('token');
      res.writeHead(303, { Location: u.pathname + u.search, 'Set-Cookie': `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/`, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (!autorizado(req)) return json(res, 403, { erro: 'sem token' });

    if (EXIGE_LICENCA) await licenca.atualizar();
    const comLicenca = !EXIGE_LICENCA || licenca.ok();
    if (u.pathname === '/api/saude') return json(res, 200, { ok: true, licenca: comLicenca, versao: VERSAO });
    if (u.pathname.startsWith('/api/') && !comLicenca) return json(res, 403, { erro: 'a licença desta máquina não tem este produto', codigo: 'sem_licenca' });

    // A API do módulo começa aqui. Troque pelo que o seu módulo faz.
    if (u.pathname === '/api/estado' && req.method === 'GET') {
      const o = opcoes();
      return json(res, 200, { saudacao: typeof o.SAUDACAO === 'string' && o.SAUDACAO.trim() ? o.SAUDACAO.trim().slice(0, 80) : 'Olá', produto: PRODUTO, versao: VERSAO, dados: DADOS });
    }
    if (u.pathname.startsWith('/api/')) return json(res, 404, { erro: 'não encontrado' });
    if (req.method !== 'GET') return json(res, 405, { erro: 'método não aceito' });
    return servirArquivo(res, u.pathname);
  } catch (e) {
    log(`erro: ${e.stack || e.message}`);
    return json(res, 500, { erro: 'erro interno' });
  }
});
servidor.listen(PORTA, '127.0.0.1', () => log(`${PRODUTO}: página em http://127.0.0.1:${PORTA}`));
