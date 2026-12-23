// TikTok pelo Buffer (na hora e agendado) e a página /tiktok.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as buffer from '../src/buffer.js';
import * as schedule from '../src/schedule.js';
import { tiktokPage } from '../src/pages.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    first: async () => db.prepare(sql).get(...a) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => stmt(sql) };
}
const KEY = '1766500000000-00000000-0000-0000-0000-000000000000.mp4';
const kv = () => ({ get: async () => null, put: async () => {} });
const env = () => ({ BUFFER_API_KEY: 'k', BUFFER_X_CHANNEL: 'x1', BUFFER_TIKTOK_CHANNEL: 'tt1', DB: d1(), KV: kv() });

let sent; let queue; let refuse; let refuseDelete;
function mock() {
  sent = []; queue = new Set(); refuse = null; refuseDelete = false; let n = 0;
  globalThis.fetch = async (_u, init) => {
    const { query, variables } = JSON.parse(init.body);
    const reply = (data) => new Response(JSON.stringify({ data }));
    if (/deletePost/.test(query)) {
      if (refuseDelete) return new Response(JSON.stringify({ errors: [{ message: 'fora do ar' }] }));
      queue.delete(variables.input.id); return reply({});
    }
    if (variables.input.channelId === refuse) return reply({ createPost: { message: 'recusado' } });
    sent.push(variables.input); const id = `b${++n}`; queue.add(id);
    return reply({ createPost: { post: { id } } });
  };
}
const input = (o = {}) => ({ runAt: Date.now() + 3600e3, text: 'Yago na estreia', media: [{ key: KEY, kind: 'video' }],
  targets: { tiktok: true, tags: '#NBB #NasQuadras' }, thread: 'none', ...o });

test('legenda: no máximo 5 hashtags e sem repetir as do texto', () => {
  assert.equal(buffer.tiktokCaption('Oi #NBB', ['#nbb', '#A', '#B', '#C', '#D', '#E']), 'Oi #NBB\n\n#A #B #C #D');
  assert.equal(buffer.tiktokCaption('Oi'), 'Oi');
});

test('na hora: só o vídeo vai, para o canal do TikTok', async () => {
  mock();
  await buffer.tiktokNow(env(), { text: 'a', media: [{ kind: 'image', url: 'i' }, { kind: 'video', url: 'v' }] });
  assert.deepEqual(sent[0], { channelId: 'tt1', schedulingType: 'automatic', text: 'a', assets: [{ video: { url: 'v' } }], mode: 'shareNow' });
  await assert.rejects(buffer.tiktokNow(env(), { text: 'a', media: [{ kind: 'image', url: 'i' }] }), /precisa de um vídeo/);
  await assert.rejects(buffer.tiktokNow({ ...env(), BUFFER_TIKTOK_CHANNEL: '' }, { text: 'a', media: [] }), /não configurado/);
});

test('agendar, editar e cancelar mantêm um só vídeo na fila', async () => {
  mock(); const e = env();
  const a = await schedule.create(e, input({ x: { text: 'no X' } }), 'https://app.nasquadras.online');
  assert.deepEqual(sent.map((s) => s.channelId), ['tt1', 'x1']);
  assert.equal(sent[0].text, 'Yago na estreia\n\n#NBB #NasQuadras');
  assert.equal(sent[0].assets[0].video.url, `https://app.nasquadras.online/m/${KEY}`);
  assert.equal(a.targets.tiktokId, 'b1');
  const b = await schedule.update(e, a.id, input(), 'https://app.nasquadras.online');
  assert.deepEqual([...queue], [b.targets.tiktokId]);
  await schedule.cancel(e, a.id);
  assert.equal(queue.size, 0);
});

test('X recusado ao criar: o vídeo sai da fila do TikTok e nada é gravado', async () => {
  mock(); const e = env(); refuse = 'x1';
  await assert.rejects(schedule.create(e, input({ x: { text: 'no X' } }), 'https://a'), /recusado/);
  assert.equal(queue.size, 0);
  assert.equal((await schedule.list(e)).pending.length, 0);
});

test('edição com falha: não duplica e a lista conta a verdade', async () => {
  mock(); const e = env();
  const a = await schedule.create(e, input(), 'https://a');
  refuseDelete = true;
  await assert.rejects(schedule.update(e, a.id, input({ text: 'novo' }), 'https://a'), /fora do ar/);
  assert.equal(sent.length, 1);
  assert.equal((await schedule.get(e, a.id)).targets.tiktokId, a.targets.tiktokId);
  refuseDelete = false; refuse = 'tt1';
  await assert.rejects(schedule.update(e, a.id, input({ text: 'novo' }), 'https://a'), /O TikTok saiu deste agendamento/);
  const cur = await schedule.get(e, a.id);
  assert.equal(cur.targets.tiktok, false);
  assert.equal(cur.targets.tiktokId, undefined);
});

test('no horário, um agendamento só do TikTok vira publicado', async () => {
  mock(); const e = env();
  const a = await schedule.create(e, input(), 'https://a');
  const r = await schedule.claimAndPublish(e, a.id);
  assert.equal(r.status, 'sent');
  assert.equal(r.result.tiktok, 'buffer');
});

test('sem vídeo não agenda', async () => {
  mock();
  await assert.rejects(schedule.create(env(), input({ media: [] }), 'https://a'), /precisa de um vídeo/);
});

test('/tiktok: coluna primeiro, sem quebrar quando falta conteúdo', () => {
  const html = tiktokPage({ columns: [{ url: 'https://www.jb.com.br/x', title: 'A <b>', source: 'Jornal do Brasil', published_at: 1 }], origin: 'https://nasquadras.online' });
  assert.ok(html.indexOf('jb.com.br/x') < html.indexOf('landing-links'));
  assert.ok(html.includes('A &lt;b&gt;'));
  assert.ok(html.includes('noindex'));
  assert.ok(tiktokPage({ origin: 'https://nasquadras.online' }).includes('href="/c"'));
});

test('vídeo só para o TikTok não mexe na cobertura', async () => {
  mock(); const e = env();
  const a = await schedule.create(e, input({ thread: 'start', title: 'Jogo' }), 'https://a');
  assert.equal(a.thread, 'none');
  const b = await schedule.create(e, input({ thread: 'start', title: 'Jogo', targets: { tiktok: true, threads: true } }), 'https://a');
  assert.equal(b.thread, 'start');
});

// Envio do arquivo ao Buffer (em vez do endereço).
function uploadEnv() {
  const m = new Map();
  return { ...env(), BUFFER_ORG: 'org1',
    KV: { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) },
    MEDIA: { get: async (k) => (k === KEY ? { size: 5, body: 'bytes' } : null) } };
}
function mockUpload(status, body = {}, post = { post: { id: 'p1' } }) {
  const log = { uploads: [], posts: [] };
  globalThis.fetch = async (u, init) => {
    if (String(u).startsWith('https://uploads.buffer.com/')) { log.uploads.push(init); return new Response(JSON.stringify(body), { status }); }
    log.posts.push(JSON.parse(init.body).variables.input);
    return new Response(JSON.stringify({ data: { createPost: post } }));
  };
  return log;
}
const video = [{ key: KEY, kind: 'video', url: `https://a/m/${KEY}` }];

test('vídeo: envia o arquivo, usa o id e não envia duas vezes', async () => {
  const e = uploadEnv(); const log = mockUpload(201, { id: 'asset1', status: 'ready' });
  await buffer.tiktokNow(e, { text: 'a', media: video });
  await buffer.postNow(e, { text: 'a', media: video });
  assert.equal(log.uploads.length, 1);
  assert.equal(log.uploads[0].headers['Upload-Length'], '5');
  assert.equal(log.uploads[0].headers['Upload-Metadata'], `filename ${btoa(KEY)},organizationId ${btoa('org1')}`);
  assert.deepEqual(log.posts.map((p) => p.assets), [[{ video: { id: 'asset1' } }], [{ video: { id: 'asset1' } }]]);
});

test('vídeo: chave sem permissão vira um aviso que diz o que fazer', async () => {
  mockUpload(403, {}, { message: 'Invalid post: Video could not be read from its URL.' });
  await assert.rejects(buffer.tiktokNow(uploadEnv(), { text: 'a', media: video }), /crie uma nova com todas as permissões/);
});

test('vídeo que o Buffer não abre não gera post', async () => {
  const log = mockUpload(422);
  await assert.rejects(buffer.tiktokNow(uploadEnv(), { text: 'a', media: video }), /MP4/);
  assert.equal(log.posts.length, 0);
});
