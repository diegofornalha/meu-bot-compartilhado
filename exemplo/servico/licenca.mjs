// O produto deste módulo está na licença desta máquina? Pergunta ao backend do meu-bot (GET /v1/meu-bot/license, com a
// chave do .env dele; o backend já conferiu a assinatura) e guarda a resposta por 60 s. Sem o backend, a última resposta
// boa vale por 10 min; depois disso, sem licença. Só é usado quando o servidor.mjs liga EXIGE_LICENCA.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const CACHE_MS = 60_000, VALIDADE_SEM_BACKEND_MS = 10 * 60_000;

/** O .env do backend do meu-bot nesta máquina (MEU_BOT_BACKEND_ENV troca o caminho, para teste). */
export function backendEnv() {
  const arq = process.env.MEU_BOT_BACKEND_ENV || path.join(os.homedir(), '.local', 'share', 'meu-bot', 'backend', '.env');
  const env = {};
  try { for (const l of fs.readFileSync(arq, 'utf8').split('\n')) { const m = /^([A-Z_]+)=(.*)$/.exec(l.trim()); if (m) env[m[1]] = m[2]; } } catch { /* sem .env */ }
  return { key: env.OPENAI_COMPAT_KEY ?? '', port: Number(env.PORT ?? 8080), host: env.HOST ?? '127.0.0.1' };
}

/** A licença (o `license` da resposta do backend) libera o produto? */
export function produtoOk(lic, produto, agora = Date.now()) {
  if (lic === null || typeof lic !== 'object') return false;
  if (lic.status === 'expired') return false;
  if (typeof lic.expiresAt === 'string' && Date.parse(lic.expiresAt) < agora) return false;
  return Array.isArray(lic.produtos) && lic.produtos.includes(produto);
}

function lerDoBackend(be) {
  return new Promise((resolve, reject) => {
    if (be.key === '') return reject(new Error('backend do meu-bot não encontrado nesta máquina'));
    const req = http.request({ host: be.host, port: be.port, path: '/v1/meu-bot/license', method: 'GET', headers: { Authorization: `Bearer ${be.key}`, Accept: 'application/json' }, timeout: 10_000 }, (res) => {
      let s = ''; res.setEncoding('utf8'); res.on('data', (c) => { s += c; });
      res.on('end', () => { if (res.statusCode !== 200) return reject(new Error(`o backend respondeu ${res.statusCode}`)); try { resolve(JSON.parse(s)?.license ?? null); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('o backend não respondeu a tempo')));
    req.on('error', reject);
    req.end();
  });
}

/** `ler` e `agora` são trocáveis no teste. `atualizar()` nunca lança; `ok()` responde com o que foi lido por último. */
export function createLicenca(produto, { ler = () => lerDoBackend(backendEnv()), agora = () => Date.now(), log = () => {} } = {}) {
  let ultima = { lic: null, em: -Infinity }, tentou = -Infinity, emCurso = null;
  return {
    atualizar() {
      if (agora() - ultima.em < CACHE_MS || agora() - tentou < 15_000) return emCurso ?? Promise.resolve();
      tentou = agora();
      emCurso ??= ler().then((lic) => { ultima = { lic, em: agora() }; }, (e) => { log(`licença: ${e.message}`); if (agora() - ultima.em > VALIDADE_SEM_BACKEND_MS) ultima = { lic: null, em: -Infinity }; }).finally(() => { emCurso = null; });
      return emCurso;
    },
    ok: () => produtoOk(ultima.lic, produto, agora()),
  };
}
