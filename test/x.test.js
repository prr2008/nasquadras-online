import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as x from '../src/x.js';
import * as coverage from '../src/coverage.js';

const memKV = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), m }; };
const KEYS = { X_API_KEY: 'k', X_API_SECRET: 's', X_ACCESS_TOKEN: 't', X_ACCESS_SECRET: 'ts' };

test('assinatura OAuth 1.0a bate com o exemplo da documentação do X', async () => {
  const h = await x.oauthHeader({
    method: 'POST',
    url: 'https://api.twitter.com/1.1/statuses/update.json',
    params: { include_entities: 'true', status: 'Hello Ladies + Gentlemen, a signed OAuth request!' },
    consumerKey: 'xvz1evFS4wEEPTGEFPHBog',
    consumerSecret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw',
    token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb',
    tokenSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE',
    nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg',
    timestamp: 1318622958,
  });
  assert.match(h, /^OAuth /);
  assert.ok(h.includes(`oauth_signature="${x.pct('hCtSmYh+iHYCEqBWrE7C7hYmtUk=')}"`), h);
});

test('lê o ID do post de vários formatos de link', () => {
  assert.equal(x.parseStatusId('https://x.com/prr2008/status/1871234567890123456?s=20'), '1871234567890123456');
  assert.equal(x.parseStatusId('https://twitter.com/prr2008/status/1871234567890123456'), '1871234567890123456');
  assert.equal(x.parseStatusId('https://x.com/i/web/status/1871234567890123456'), '1871234567890123456');
  assert.equal(x.parseStatusId('1871234567890123456'), '1871234567890123456');
  assert.equal(x.parseStatusId('https://x.com/prr2008'), null);
  assert.equal(x.parseStatusId(''), null);
});

test('fio ligado ao Buffer: cada post responde ao anterior e o ponteiro avança', async () => {
  const env = { KV: memKV(), ...KEYS };
  await assert.rejects(() => coverage.xAnchor(env, { id: '100', url: 'u' }), /Inicie a cobertura/);
  await coverage.start(env, 'Pinheiros x Botafogo');
  assert.equal(await coverage.xReplyTo(env), null);
  const cov = await coverage.xAnchor(env, { id: '100', url: 'https://x.com/prr2008/status/100' });
  assert.equal(cov.x.anchored, true);
  assert.equal(cov.x.count, 0);

  const sent = [];
  let next = 200;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    assert.match(init.headers.Authorization, /^OAuth .*oauth_signature=/);
    return new Response(JSON.stringify({ data: { id: String(next++), text: 'ok' } }), { status: 201 });
  };
  try {
    for (const text of ['1º quarto', 'Intervalo']) {
      const res = await x.post(env, { text, replyToId: await coverage.xReplyTo(env) });
      await coverage.xAppend(env, res);
    }
  } finally { globalThis.fetch = realFetch; }

  assert.equal(sent[0].url, 'https://api.x.com/2/tweets');
  assert.deepEqual(sent[0].body.reply, { in_reply_to_tweet_id: '100' });
  assert.deepEqual(sent[1].body.reply, { in_reply_to_tweet_id: '200' });
  const after = await coverage.get(env);
  assert.equal(after.x.count, 2);
  assert.equal(after.x.lastUrl, 'https://x.com/i/status/201');
  assert.equal(after.x.rootUrl, 'https://x.com/prr2008/status/100');

  // Cobertura nova zera o fio do X.
  await coverage.start(env, 'Outro jogo');
  assert.equal(await coverage.xReplyTo(env), null);
});

test('sem vídeo no fio direto: posta o texto e avisa', async () => {
  const env = { KV: memKV(), ...KEYS };
  const realFetch = globalThis.fetch;
  let body;
  globalThis.fetch = async (url, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ data: { id: '9' } }), { status: 201 }); };
  try {
    const res = await x.post(env, { text: 'Toco!', media: [{ kind: 'video', key: 'v.mp4' }] });
    assert.equal(body.media, undefined);
    assert.match(res.note, /vídeo/);
  } finally { globalThis.fetch = realFetch; }
});

test('erros do X viram mensagens claras', async () => {
  const env = { KV: memKV(), ...KEYS };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'You are not allowed to create a Tweet with duplicate content.' }), { status: 403 });
  try {
    await assert.rejects(() => x.post(env, { text: 'igual' }), /texto igual/);
  } finally { globalThis.fetch = realFetch; }
  await assert.rejects(() => x.post({ KV: memKV() }, { text: 'a' }), /X não configurado/);
});
