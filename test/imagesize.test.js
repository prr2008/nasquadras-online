// Dimensões das imagens lidas do cabeçalho (para reservar o espaço da foto de capa).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSize, imageSize } from '../src/imagesize.js';

const png = () => {
  const b = new Uint8Array(32);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  b.set([0, 0, 0x07, 0x80], 16); // 1920
  b.set([0, 0, 0x04, 0x38], 20); // 1080
  return b;
};
// JPEG: SOI, APP0 curto, SOF0 com altura 800 e largura 1200.
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x03, 0x20, 0x04, 0xb0, 3, 0, 0, 0, 0]);
const gif = () => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]);
const webpX = () => {
  const b = new Uint8Array(32);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
  b.set([0x7f, 0x02, 0x00], 24); // 640 - 1
  b.set([0xdf, 0x01, 0x00], 27); // 480 - 1
  return b;
};

test('lê largura e altura de PNG, JPEG, GIF e WebP', () => {
  assert.deepEqual(parseSize(png()), { width: 1920, height: 1080 });
  assert.deepEqual(parseSize(jpeg()), { width: 1200, height: 800 });
  assert.deepEqual(parseSize(gif()), { width: 320, height: 240 });
  assert.deepEqual(parseSize(webpX()), { width: 640, height: 480 });
  assert.equal(parseSize(new Uint8Array([1, 2, 3])), null);
});

test('imageSize: lê do R2 uma vez e guarda no KV', async () => {
  const kv = new Map();
  let reads = 0;
  const env = {
    KV: { get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null), put: async (k, v) => void kv.set(k, v) },
    MEDIA: { get: async () => { reads++; return { arrayBuffer: async () => jpeg().buffer }; } },
  };
  assert.deepEqual(await imageSize(env, 'capa.jpg'), { width: 1200, height: 800 });
  assert.deepEqual(await imageSize(env, 'capa.jpg'), { width: 1200, height: 800 });
  assert.equal(reads, 1);
  assert.equal(await imageSize(env, ''), null);
});
