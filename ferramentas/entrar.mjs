#!/usr/bin/env node
// PR entra sozinha na main (como no meu-bot). Repositório privado no plano grátis não tem proteção de branch nem o
// auto-merge do GitHub, então quem prova e mescla é este script, rodado pelo workflow .github/workflows/entrar.yml.
// Para cada PR aberta contra a main, na ordem do número, de quem é do repositório, fora de rascunho e sem marca de
// "não mesclar": espera a Revisão Claude terminar, exige as conversas da revisão resolvidas, junta a PR com a main de
// agora, roda ferramentas/checar.sh no resultado e, passando, mescla, apaga o branch, aponta para a main as PRs que
// estavam empilhadas nele e põe a marca <id>-v<versão> de cada módulo do modulos.json. Depois olha a fila de novo (a empilhada virou a vez).
//   node ferramentas/entrar.mjs           decide e executa
//   node ferramentas/entrar.mjs --check   só mostra o que faria (não prova nem mescla)
// Precisa do gh logado (GH_TOKEN no Actions) e de rodar dentro de um clone com o origin deste repositório.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const AUTORES = ['diegofornalha', 'box-grok'];
export const ROTULO_NAO_MESCLAR = 'nao-mesclar';
/** O prefixo da marca de versão de um módulo no git, quando não é o padrão `<id>-v` (ex.: { 'meu-modulo': 'v' }). */
export const MARCAS = {};
const TITULO_NAO_MESCLAR = /n[aã]o\s+mesclar/i;

/** A PR está na fila? `{ entra, motivo }`; `pr` = { autor, deFork, rascunho, rotulos, titulo, base }. */
export function naFila(pr, principal) {
  if (pr.deFork) return { entra: false, motivo: 'PR de fork' };
  if (!AUTORES.includes(pr.autor)) return { entra: false, motivo: `autor ${pr.autor} fora da lista` };
  if (pr.rascunho) return { entra: false, motivo: 'rascunho' };
  if (pr.rotulos.includes(ROTULO_NAO_MESCLAR)) return { entra: false, motivo: `rótulo ${ROTULO_NAO_MESCLAR}` };
  if (TITULO_NAO_MESCLAR.test(pr.titulo)) return { entra: false, motivo: 'título diz NÃO MESCLAR' };
  if (pr.base !== principal) return { entra: false, motivo: `empilhada em ${pr.base}: entra depois dela` };
  return { entra: true, motivo: 'na fila' };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const soMostra = process.argv.includes('--check');
  const roda = (cmd, a, opt = {}) => spawnSync(cmd, a, { encoding: 'utf8', ...opt });
  const gh = a => { const r = roda('gh', a); if (r.status !== 0) throw new Error(`gh ${a.slice(0, 3).join(' ')}: ${(r.stderr || r.stdout || '').trim()}`); return r.stdout.trim(); };
  const git = a => { const r = roda('git', a); if (r.status !== 0) throw new Error(`git ${a.slice(0, 2).join(' ')}: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ')}`); return r.stdout.trim(); };
  const REPO = process.env.GITHUB_REPOSITORY || gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
  const [DONO, NOME] = REPO.split('/');
  const PRINCIPAL = gh(['repo', 'view', REPO, '--json', 'defaultBranchRef', '--jq', '.defaultBranchRef.name']);

  const abertas = () => JSON.parse(gh(['pr', 'list', '-R', REPO, '--state', 'open', '--limit', '100', '--json', 'number,title,author,isDraft,isCrossRepository,labels,baseRefName,headRefName,headRefOid']))
    .map(v => ({ n: v.number, titulo: v.title, autor: v.author.login, deFork: v.isCrossRepository, rascunho: v.isDraft, rotulos: v.labels.map(l => l.name), base: v.baseRefName, ramo: v.headRefName, sha: v.headRefOid }))
    .sort((a, b) => a.n - b.n);
  const revisando = pr => { try { return JSON.parse(gh(['run', 'list', '-R', REPO, '--workflow', 'revisao-pr.yml', '--branch', pr.ramo, '--limit', '20', '--json', 'headSha,status'])).some(r => r.headSha === pr.sha && r.status !== 'completed'); } catch { return false; } };
  const conversasAbertas = pr => JSON.parse(gh(['api', 'graphql', '-f', `query=query { repository(owner: "${DONO}", name: "${NOME}") { pullRequest(number: ${pr.n}) { reviewThreads(first: 100) { nodes { isResolved } } } } }`]))
    .data.repository.pullRequest.reviewThreads.nodes.filter(t => !t.isResolved).length;

  /** Junta a PR com a main de agora e roda a checagem no resultado. Devolve o motivo da recusa, ou null se passou. */
  function provar(pr) {
    git(['fetch', '-q', 'origin', PRINCIPAL, pr.ramo]);
    git(['checkout', '-q', '--detach', `origin/${PRINCIPAL}`]);
    const m = roda('git', ['-c', 'user.name=entrar', '-c', 'user.email=entrar@users.noreply.github.com', 'merge', '-q', '--no-ff', '--no-edit', pr.sha]);
    if (m.status !== 0) { roda('git', ['merge', '--abort']); return `conflito com a ${PRINCIPAL}: atualize o branch`; }
    const c = roda('sh', ['ferramentas/checar.sh']);
    console.log((c.stdout || '').split('\n').filter(l => !l.startsWith('ok ')).join('\n').trim());
    return c.status === 0 ? null : 'a checagem (ferramentas/checar.sh) falhou';
  }

  function mesclar(pr, todas) {
    const sha = gh(['api', '-X', 'PUT', `repos/${REPO}/pulls/${pr.n}/merge`, '-f', 'merge_method=merge', '-f', `sha=${pr.sha}`, '--jq', '.sha']);
    // As empilhadas neste branch passam a apontar para a main ANTES de ele sumir (branch-base apagado fecharia a PR).
    for (const f of todas.filter(x => x.base === pr.ramo)) { gh(['pr', 'edit', String(f.n), '-R', REPO, '--base', PRINCIPAL]); console.log(`   #${f.n} agora aponta para a ${PRINCIPAL}`); }
    try { gh(['api', '-X', 'DELETE', `repos/${REPO}/git/refs/heads/${pr.ramo}`]); } catch (e) { console.log(`   branch ${pr.ramo} não apagado: ${e.message}`); }
    try {
      // uma marca por módulo: <id>-v<versão>
      const mods = JSON.parse(Buffer.from(gh(['api', `repos/${REPO}/contents/modulos.json?ref=${sha}`, '--jq', '.content']), 'base64').toString('utf8')).modulos;
      for (const m of mods) {
        const marca = `${MARCAS[m.id] ?? `${m.id}-v`}${m.versao}`;
        if (roda('gh', ['api', `repos/${REPO}/git/ref/tags/${marca}`]).status !== 0) { gh(['api', '-X', 'POST', `repos/${REPO}/git/refs`, '-f', `ref=refs/tags/${marca}`, '-f', `sha=${sha}`]); console.log(`   marca ${marca} criada`); }
      }
    } catch (e) { console.log(`   marca da versão não criada: ${e.message}`); }
  }

  const vistas = new Set(); let recusas = 0;
  for (let volta = 0; volta < 30; volta++) {
    const todas = abertas(), pr = todas.find(p => !vistas.has(p.n));
    if (!pr) break;
    vistas.add(pr.n);
    const f = naFila(pr, PRINCIPAL);
    if (!f.entra) { console.log(`#${pr.n} fica: ${f.motivo}`); continue; }
    if (revisando(pr)) { console.log(`#${pr.n} espera: a Revisão Claude ainda está rodando (o fim dela chama de novo)`); continue; }
    const abertasN = conversasAbertas(pr);
    if (abertasN) { console.log(`#${pr.n} espera: ${abertasN} conversa(s) da revisão sem resolver`); continue; }
    if (soMostra) { console.log(`#${pr.n} seria provada e, passando, mesclada`); continue; }
    const recusa = provar(pr);
    if (recusa) { recusas++; console.log(`#${pr.n} NÃO entra: ${recusa}`); continue; }
    mesclar(pr, todas); console.log(`#${pr.n} entrou na ${PRINCIPAL}: ${pr.titulo}`);
    for (const p of todas) if (p.base === pr.ramo) vistas.delete(p.n); // as empilhadas nela viraram a vez: olha de novo
  }
  process.exit(recusas ? 1 : 0);
}
