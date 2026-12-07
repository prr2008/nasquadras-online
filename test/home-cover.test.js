import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestItems, homePage } from '../src/pages.js';

const D = (s) => Date.parse(s);
const games = [
  { slug: 'mogi-nacional', title: 'Mogi x Nacional', started_at: D('2026-12-06T22:10:00Z'), home: 'Mogi', away: 'Nacional', home_score: 80, away_score: 77, period: 'FINAL', status: 'ended' },
  { slug: 'fla-bsb', title: 'Flamengo x Brasília', started_at: D('2026-12-06T19:10:00Z'), status: 'ended' },
];
const columns = [{ url: 'https://www.jb.com.br/x.html', title: 'Confronto ao quadrado', source: 'Jornal do Brasil', published_at: D('2026-12-05T13:00:00Z') }];
const articles = [{ slug: 'pressao', title: 'Pressão', category: 'NBB', published_at: D('2026-12-06T23:30:00Z'), excerpt: 'Resumo' }];

test('capa ordena tudo do mais recente para o mais antigo', () => {
  const items = latestItems({ games, columns, articles });
  assert.deepEqual(items.map((i) => i.title), ['Pressão', 'Mogi x Nacional', 'Flamengo x Brasília', 'Confronto ao quadrado']);
  assert.equal(items[3].external, true);
});

test('capa deixa de fora a cobertura ao vivo e respeita o limite', () => {
  const items = latestItems({ games, columns, articles, skip: games[0], limit: 2 });
  assert.deepEqual(items.map((i) => i.title), ['Pressão', 'Flamengo x Brasília']);
});

test('Início mostra a capa antes dos destaques', () => {
  const html = homePage({ games, articles, columns, origin: 'https://nasquadras.online' });
  const cover = html.indexOf('class="cover"');
  assert.ok(cover > 0 && cover < html.indexOf('class="features"'));
  assert.ok(html.indexOf('/blog/pressao') > cover);
});
