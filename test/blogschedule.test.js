// Artigos do blog com hora marcada: agendar, remarcar, cancelar e publicar uma vez só.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as sched from '../src/blogschedule.js';
import * as blog from '../src/blog.js';

globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  const kv = new Map();
  return {
    DB: { prepare: (s) => stmt(s), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } },
    KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } },
  };
}
const SITE = 'https://nasquadras.online';
const draft = (env) => blog.createArticle(env, { title: 'O Natal da NBA', category: 'NBA', body_html: '<p>x</p>', status: 'draft' });
const H = 3600e3;

test('só sai no horário, uma vez, e fica com a data marcada', async () => {
  const env = makeEnv();
  const a = await draft(env);
  const now = Date.now();
  const s = await sched.set(env, a.id, { runAt: now + H });
  assert.equal(s.scheduled_at, now + H);
  assert.equal(await sched.runDue(env, SITE, { now: now + H - 1 }), null);
  assert.equal(await blog.getArticleBySlug(env, a.slug), null);
  const r = await sched.runDue(env, SITE, { now: now + H + 5, announce: () => assert.fail('não pediu divulgação') });
  assert.equal(r.slug, a.slug);
  const p = await blog.getArticleById(env, a.id);
  assert.deepEqual([p.status, p.published_at, p.updated_at, p.scheduled_at], ['published', now + H, now + H + 5, null]);
  assert.equal(await sched.runDue(env, SITE, { now: now + 2 * H }), null);
});

test('editar mantém o agendamento e publica a última versão; remarcar troca o horário', async () => {
  const env = makeEnv();
  const a = await draft(env);
  const now = Date.now();
  await sched.set(env, a.id, { runAt: now + H });
  await sched.set(env, a.id, { runAt: now + 3 * H, announce: true });
  const e = await blog.updateArticle(env, a.id, { ...a, title: 'Título novo', body_html: '<p>novo</p>', status: 'draft' });
  assert.equal(e.scheduled_at, now + 3 * H);
  assert.equal(await sched.runDue(env, SITE, { now: now + 2 * H }), null);
  let said;
  await sched.runDue(env, SITE, { now: now + 3 * H, announce: async (_, t) => { said = t; return { threads: 'ok', bluesky: 'https://bsky.app/x' }; } });
  assert.equal(said, `📝 Novo no blog: Título novo\n\n${SITE}/blog/titulo-novo`);
  assert.equal((await blog.getArticleById(env, a.id)).body_html, '<p>novo</p>');
});

test('cancelar, publicar à mão e excluir tiram o agendamento', async () => {
  const env = makeEnv();
  const now = Date.now();
  const late = { now: now + 2 * H };
  const a = await draft(env);
  await sched.set(env, a.id, { runAt: now + H });
  assert.equal((await sched.cancel(env, a.id)).scheduled_at, null);
  assert.equal(await sched.runDue(env, SITE, late), null);
  assert.equal((await blog.getArticleById(env, a.id)).status, 'draft');
  await sched.set(env, a.id, { runAt: now + H });
  await blog.updateArticle(env, a.id, { ...a, status: 'published' });
  // Voltou para rascunho: não pode ressurgir pelo agendamento antigo.
  await blog.updateArticle(env, a.id, { ...a, status: 'draft' });
  assert.equal(await sched.runDue(env, SITE, late), null);
  await sched.set(env, a.id, { runAt: now + H });
  await blog.deleteArticle(env, a.id);
  assert.equal(await sched.runDue(env, SITE, late), null);
});

test('recusa horário passado, longe demais, vazio e artigo publicado', async () => {
  const env = makeEnv();
  const a = await draft(env);
  await assert.rejects(sched.set(env, a.id, { runAt: Date.now() - 1 }), /já passou/);
  await assert.rejects(sched.set(env, a.id, { runAt: Date.now() + 61 * 86400e3 }), /60 dias/);
  await assert.rejects(sched.set(env, a.id, {}), /data e a hora/);
  assert.equal(await sched.set(env, 999, { runAt: Date.now() + H }), null);
  await blog.updateArticle(env, a.id, { ...a, status: 'published' });
  await assert.rejects(sched.set(env, a.id, { runAt: Date.now() + H }), /já está publicado/);
});

test('falha na divulgação não tira o artigo do ar e aparece no histórico', async () => {
  const env = makeEnv();
  const a = await draft(env);
  const now = Date.now();
  await sched.set(env, a.id, { runAt: now + H, announce: true });
  const r = await sched.runDue(env, SITE, { now: now + H, announce: async () => ({ threads: { error: 'token' }, bluesky: 'https://bsky.app/x' }) });
  assert.deepEqual(r.failed, ['Threads']);
  assert.equal((await blog.getArticleById(env, a.id)).status, 'published');
  assert.match(JSON.parse(await env.KV.get('history'))[0].text, /não divulgado no Threads/);
});

test('a lista do app põe os agendados primeiro', async () => {
  const env = makeEnv();
  const a = await draft(env);
  await blog.createArticle(env, { title: 'Outro', body_html: '', status: 'published' });
  await sched.set(env, a.id, { runAt: Date.now() + H });
  assert.deepEqual((await blog.listAllArticles(env)).map((x) => Boolean(x.scheduled_at)), [true, false]);
});
