// Marcadores: sugestões automáticas, ano pela data e páginas de marcador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as tags from '../src/tags.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { raw: db, prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) db.prepare(s.sql).run(...s.args); return []; } };
}

const D = (s) => Date.parse(s);

function seed(db) {
  const ins = (sql, ...a) => db.raw.prepare(sql).run(...a);
  ins("INSERT INTO articles (slug, title, summary, body_html, category, status, published_at, created_at, updated_at) VALUES ('a1','O Baralle do Minas nunca chegou à Gávea','Flamengo e o mercado','<p>Texto</p>','Opinião','published',?,?,?)", D('2026-11-26T12:00:00Z'), 1, 1);
  ins("INSERT INTO articles (slug, title, summary, body_html, category, status, published_at, created_at, updated_at) VALUES ('a2','Rodada do NBB','','','NBB','published',?,?,?)", D('2026-12-01T12:00:00Z'), 1, 1);
  ins("INSERT INTO articles (slug, title, summary, body_html, category, status, published_at, created_at, updated_at) VALUES ('a3','Rascunho do Fogão','','','Opinião','draft',NULL,1,1)");
  ins("INSERT INTO games (slug, title, lnb_id, home, away, status, started_at, updated_at) VALUES ('flamengo-x-franca','Flamengo x Franca','27150','Flamengo','Franca','ended',?,1)", D('2026-11-10T22:00:00Z'));
  ins("INSERT INTO games (slug, title, lnb_id, home, away, status, started_at, updated_at) VALUES ('flamengo-x-boca','Flamengo x Boca Juniors','fiba:131200','Flamengo','Boca','ended',?,1)", D('2026-11-15T22:00:00Z'));
  ins("INSERT INTO games (slug, title, status, started_at, updated_at) VALUES ('ao-vivo','Cobertura','live',?,1)", D('2026-12-07T12:00:00Z'));
  ins("INSERT INTO columns (url, title, summary, published_at, created_at, updated_at) VALUES ('https://jb/1','Botafogo surpreende','',?,1,1)", D('2026-10-20T12:00:00Z'));
  ins("INSERT INTO podcast_episodes (guid, slug, title, audio_url, published_at, created_at, updated_at) VALUES ('g1','ep-1','Gringos do FlaBasquete','x',?,1,1)", D('2026-11-27T12:00:00Z'));
  ins("INSERT INTO podcast_episodes (guid, slug, title, audio_url, published_at, created_at, updated_at) VALUES ('g2','ep-antigo','Episódio de 2021','x',?,1,1)", D('2021-05-01T12:00:00Z'));
}

test('sugestões: Flamengo, Botafogo e NBB pelo texto; NBB também pela LNB e pela categoria do blog', () => {
  assert.deepEqual(tags.suggest('blog', { title: 'Mengão vence', summary: '', category: 'NBB', body_html: '' }), ['flamengo', 'nbb']);
  assert.deepEqual(tags.suggest('game', { title: 'Flamengo x Boca', lnb_id: 'fiba:1' }), ['flamengo']);
  assert.deepEqual(tags.suggest('game', { title: 'Minas x Pinheiros', lnb_id: '27151' }), ['nbb']);
  assert.deepEqual(tags.suggest('column', { title: 'O Fogão no NBB', summary: '' }), ['botafogo', 'nbb']);
  assert.deepEqual(tags.suggest('podcast', { title: 'Inflação e reflação', summary: '' }), [], 'não confunde "fla" dentro de palavras');
});

test('ano pela data, no horário de Brasília', () => {
  assert.equal(tags.yearOf(D('2027-01-01T02:00:00Z')), 2026, '31/12 às 23h em Brasília ainda é 2026');
  assert.equal(tags.yearOf(D('2027-01-01T03:00:00Z')), 2027);
});

test('marcação automática: uma vez por item, ignora rascunho e cobertura ao vivo; marcação manual vale', async () => {
  const env = { DB: d1() };
  seed(env.DB);
  const r = await tags.autoTagNew(env, { now: D('2026-12-07T13:00:00Z') });
  assert.deepEqual(r, { blog: 2, game: 2, column: 1, podcast: 2 });
  assert.deepEqual(await tags.tagsOf(env, 'game'), { 'flamengo-x-franca': ['flamengo', 'nbb'], 'flamengo-x-boca': ['flamengo'] });
  // Desmarcado no app: a rodada seguinte não marca de novo.
  await tags.setTags(env, 'game', 'flamengo-x-boca', []);
  await tags.autoTagNew(env, { now: D('2026-12-07T14:00:00Z') });
  assert.deepEqual((await tags.tagsOf(env, 'game'))['flamengo-x-boca'], undefined);
  await assert.rejects(tags.setTags(env, 'outro', 'x', []), /inválido/);
  assert.deepEqual(await tags.setTags(env, 'column', 1, ['botafogo', 'xyz', 'botafogo']), ['botafogo']);
});

test('páginas de marcador: assunto e ano, com os quatro tipos', async () => {
  const env = { DB: d1() };
  seed(env.DB);
  await tags.autoTagNew(env, { now: D('2026-12-07T13:00:00Z') });
  const fla = await tags.itemsFor(env, 'flamengo');
  assert.deepEqual(fla.map((i) => `${i.kind}:${i.title}`), [
    'podcast:Gringos do FlaBasquete', 'blog:O Baralle do Minas nunca chegou à Gávea', 'game:Flamengo x Boca Juniors', 'game:Flamengo x Franca',
  ]);
  const y = await tags.itemsFor(env, '2026');
  assert.equal(y.length, 9 - 1 - 1, 'tudo de 2026 menos o rascunho e o episódio de 2021');
  assert.ok(y.some((i) => i.kind === 'column' && i.external && i.url === 'https://jb/1'));
  assert.equal(await tags.itemsFor(env, 'qualquer'), null);
  assert.deepEqual(await tags.years(env), [2026, 2025, 2024, 2023, 2022, 2021]);
  const labels = await tags.labelsFor(env, 'blog', 2, D('2026-12-01T12:00:00Z'));
  assert.deepEqual(labels, [{ slug: 'nbb', name: 'NBB' }, { slug: '2026', name: '2026' }]);
});
