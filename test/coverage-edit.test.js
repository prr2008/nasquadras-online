// Aba "Coberturas": editar dados do jogo, posts, capa e apagar a cobertura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as site from '../src/site.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const ddl = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  db.exec(ddl.slice(0, ddl.indexOf('-- Blog:')));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => stmt(sql) };
}

async function setup() {
  const env = { DB: d1() };
  const slug = await site.ensureGame(env, { title: 'Flamengo x Franca', startedAt: Date.parse('2026-12-05T22:00:00Z') });
  const img = (k) => ({ key: k, kind: 'image' });
  const p1 = await site.addPost(env, slug, { text: 'Começou', media: [img('a.jpg'), img('b.jpg')] });
  const p2 = await site.addPost(env, slug, { text: 'Fim de jogo', media: [img('c.jpg')] });
  return { env, slug, p1: p1.id, p2: p2.id };
}

test('editar dados do jogo: título, times, placar, período e situação (o endereço não muda)', async () => {
  const { env, slug } = await setup();
  const g = await site.updateGame(env, slug, { title: 'Flamengo 88 x 80 Franca', home: 'Flamengo', away: 'Franca', home_score: '88', away_score: 80, period: 'FINAL', status: 'ended' });
  assert.deepEqual([g.slug, g.title, g.home, g.away, g.home_score, g.away_score, g.period, g.status], [slug, 'Flamengo 88 x 80 Franca', 'Flamengo', 'Franca', 88, 80, 'FINAL', 'ended']);
  const g2 = await site.updateGame(env, slug, { period: 'XYZ', status: 'outro', title: '   ' });
  assert.equal(g2.period, null, 'período inválido vira vazio');
  assert.equal(g2.status, 'ended', 'situação inválida mantém a anterior');
  assert.equal(g2.title, 'Flamengo 88 x 80 Franca', 'título vazio mantém o anterior');
  assert.equal(await site.updateGame(env, 'nao-existe', {}), null);
});

test('capa: trocar, e quando a foto da capa sai do post a capa passa para outra foto', async () => {
  const { env, slug, p1 } = await setup();
  assert.equal((await site.getGame(env, slug)).cover_key, 'a.jpg', 'primeira foto vira capa');
  assert.ok(await site.setCover(env, slug, 'b.jpg'));
  assert.ok(!(await site.setCover(env, slug, 'outra.jpg')), 'só fotos da própria cobertura');
  await site.updatePost(env, p1, { keep: ['a.jpg'] });
  assert.equal((await site.getGame(env, slug)).cover_key, 'a.jpg', 'tirou a capa (b) do post: volta para a mais antiga que sobrou');
  await site.deletePost(env, p1);
  assert.equal((await site.getGame(env, slug)).cover_key, 'c.jpg', 'apagou o post da capa: usa a foto que sobrou');
});

test('corrigir texto de post; não deixa o post vazio nem acrescentar fotos', async () => {
  const { env, p1, p2 } = await setup();
  const p = await site.updatePost(env, p1, { text: 'Começou o jogo!', keep: ['a.jpg', 'b.jpg', 'intrusa.jpg'] });
  assert.equal(p.text, 'Começou o jogo!');
  assert.deepEqual(p.media.map((m) => m.key), ['a.jpg', 'b.jpg']);
  await assert.rejects(site.updatePost(env, p2, { text: '', keep: [] }), /ficaria vazio/);
  assert.equal(await site.updatePost(env, 999, { text: 'x' }), null);
});

test('apagar a cobertura remove a página e os posts', async () => {
  const { env, slug } = await setup();
  assert.ok(await site.deleteGame(env, slug));
  assert.equal(await site.getGame(env, slug), null);
  assert.deepEqual(await site.getPosts(env, slug), []);
  assert.ok(!(await site.deleteGame(env, slug)));
});

test('enquadramento da capa: salva, valida, gera o estilo e volta ao centro ao trocar a foto', async () => {
  const { env, slug } = await setup();
  assert.equal(site.parseCoverPos('50 20'), '50 20');
  assert.equal(site.parseCoverPos('33.4% 120%'), '33 100');
  assert.equal(site.parseCoverPos('cima'), null);
  assert.equal(site.coverStyle('50 20'), ' style="object-position:50% 20%"');
  assert.equal(site.coverStyle('50 50'), '', 'centro não precisa de estilo');
  assert.equal(site.coverStyle('x" onload="1'), '', 'valor estranho não vai para o HTML');

  assert.equal(await site.setCoverPos(env, slug, '50 15'), true);
  assert.equal((await site.getGame(env, slug)).cover_pos, '50 15');
  await assert.rejects(site.setCoverPos(env, slug, 'topo'), /inválido/);
  assert.equal(await site.setCoverPos(env, 'nao-existe', '50 10'), false);

  const cur = (await site.getGame(env, slug)).cover_key;
  await site.setCover(env, slug, cur);
  assert.equal((await site.getGame(env, slug)).cover_pos, '50 15', 'mesma foto mantém o enquadramento');
  await site.setCover(env, slug, 'c.jpg');
  assert.equal((await site.getGame(env, slug)).cover_pos, null, 'foto nova começa centralizada');

  await site.setCoverPos(env, slug, '40 30');
  const html = site.indexPage([{ ...(await site.getGame(env, slug)), n_posts: 2 }], 'https://nasquadras.online');
  assert.match(html, /object-position:40% 30%/);
});
