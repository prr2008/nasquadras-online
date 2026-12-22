// Contador de acessos por item (coberturas, blog e cliques nas colunas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as views from '../src/views.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

test('conta coberturas, textos publicados e cliques em colunas; ignora robôs e o que não é item', async () => {
  const DB = d1();
  const env = { DB };
  const now = Date.now();
  DB.raw.prepare("INSERT INTO games (slug, title, status, started_at, updated_at) VALUES ('fla-x-pau', 'Flamengo x Paulistano', 'ended', ?, ?)").run(now, now);
  DB.raw.prepare("INSERT INTO articles (slug, title, summary, body_html, category, status, published_at, created_at, updated_at) VALUES ('texto', 'Texto', '', '<p>x</p>', 'NBB', 'published', ?, ?, ?)").run(now, now, now);
  DB.raw.prepare("INSERT INTO articles (slug, title, summary, body_html, category, status, published_at, created_at, updated_at) VALUES ('rascunho', 'R', '', '', 'NBB', 'draft', NULL, ?, ?)").run(now, now);
  DB.raw.prepare("INSERT INTO columns (url, title, published_at, created_at, updated_at) VALUES ('https://www.jb.com.br/coluna-1', 'Coluna 1', ?, ?, ?)").run(now, now, now);

  assert.deepEqual(await views.recordHit(env, { p: '/c/fla-x-pau' }, UA), { kind: 'game', id: 'fla-x-pau' });
  await views.recordHit(env, { p: '/c/fla-x-pau/' }, UA);
  assert.equal((await views.recordHit(env, { p: '/blog/texto' }, UA)).kind, 'blog');
  assert.equal(await views.recordHit(env, { p: '/blog/rascunho' }, UA), null, 'rascunho não conta');
  assert.equal(await views.recordHit(env, { p: '/c/nao-existe' }, UA), null);
  assert.equal(await views.recordHit(env, { p: '/sobre' }, UA), null);
  assert.equal((await views.recordHit(env, { col: 'https://www.jb.com.br/coluna-1' }, UA)).kind, 'column');
  assert.equal(await views.recordHit(env, { col: 'https://x.com/prr2008' }, UA), null, 'link que não é coluna não conta');
  assert.equal(await views.recordHit(env, { p: '/c/fla-x-pau' }, 'Googlebot/2.1'), null, 'robô não conta');
  assert.equal(await views.recordHit(env, { p: '/c/fla-x-pau' }, ''), null, 'sem User-Agent não conta');

  const g = await views.viewsOf(env, 'game');
  assert.deepEqual(g['fla-x-pau'], { total: 2, counted: 2, imported: 0 });
  await views.setImported(env, 'game', 'fla-x-pau', 10);
  await views.setImported(env, 'blog', '99', 4);
  assert.deepEqual((await views.viewsOf(env, 'game'))['fla-x-pau'], { total: 12, counted: 2, imported: 10 });
  assert.equal((await views.viewsOf(env, 'blog'))['99'].total, 4);
  assert.equal(Object.keys(await views.viewsOf(env, 'column')).length, 1);
});
