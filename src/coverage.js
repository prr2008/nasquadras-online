// "Fio da cobertura": enquanto ativo, cada post responde ao anterior,
// formando um fio único por jogo no Threads, no Bluesky, no Mastodon e no X.
// Cada rede guarda seu ponto do fio numa chave própria, porque as duas
// publicações correm em paralelo e não podem sobrescrever uma à outra.

const META = 'cov:meta';
const NET = { threads: 'cov:threads', bluesky: 'cov:bluesky', mastodon: 'cov:mastodon', x: 'cov:x' };

const read = async (env, key) => JSON.parse((await env.KV.get(key)) || 'null');

export async function get(env) {
  const [meta, threads, bluesky, mastodon, x] = await Promise.all([
    read(env, META), read(env, NET.threads), read(env, NET.bluesky), read(env, NET.mastodon), read(env, NET.x),
  ]);
  return {
    active: Boolean(meta?.active),
    title: meta?.title || '',
    startedAt: meta?.startedAt || null,
    slug: meta?.slug || null,
    endedAt: meta?.active ? null : meta?.endedAt || null,
    threads: threads ? { count: threads.count, rootUrl: threads.rootUrl } : { count: 0 },
    bluesky: bluesky ? { count: bluesky.count, rootUrl: bluesky.rootUrl } : { count: 0 },
    mastodon: mastodon ? { count: mastodon.count, rootUrl: mastodon.rootUrl } : { count: 0 },
    x: x ? { count: x.count, rootUrl: x.rootUrl, lastUrl: x.lastUrl || null, anchored: Boolean(x.anchored) } : { count: 0 },
  };
}

/** Começa um fio novo: o próximo post vira o primeiro do fio. */
export async function start(env, title = '') {
  await Promise.all(Object.values(NET).map((k) => env.KV.delete(k)));
  await env.KV.put(META, JSON.stringify({ active: true, title: String(title).slice(0, 80), startedAt: Date.now() }));
  return get(env);
}

/** Dados brutos do fio atual (título, início, página do site). */
export async function meta(env) {
  return read(env, META);
}

/** Liga o fio atual à página dele no site. */
export async function setSlug(env, slug) {
  const m = await read(env, META);
  if (!m) return;
  await env.KV.put(META, JSON.stringify({ ...m, slug }));
}

/** Encerra o fio: os próximos posts saem soltos. */
export async function stop(env) {
  const meta = await read(env, META);
  await env.KV.put(META, JSON.stringify({ ...(meta || {}), active: false, endedAt: Date.now() }));
  return get(env);
}

export const RESUME_WINDOW_MS = 30 * 60 * 1000;

/** Reabre o fio encerrado há pouco: o próximo post continua respondendo nele. */
export async function resume(env, now = Date.now()) {
  const meta = await read(env, META);
  if (!meta || meta.active) throw new Error('Não há cobertura encerrada para retomar.');
  if (!meta.endedAt || now - meta.endedAt > RESUME_WINDOW_MS) throw new Error('A cobertura foi encerrada há mais de 30 minutos.');
  const { endedAt, ...rest } = meta;
  await env.KV.put(META, JSON.stringify({ ...rest, active: true }));
  return get(env);
}

async function isActive(env) {
  return Boolean((await read(env, META))?.active);
}

// ---------- Threads ----------

/** ID do último post do fio (para usar em reply_to_id), ou null se for o primeiro. */
export async function threadsReplyTo(env) {
  if (!(await isActive(env))) return null;
  return (await read(env, NET.threads))?.lastId || null;
}

export async function threadsAppend(env, { id, url }) {
  if (!(await isActive(env))) return;
  const cur = await read(env, NET.threads);
  await env.KV.put(NET.threads, JSON.stringify({
    rootId: cur?.rootId || id,
    rootUrl: cur?.rootUrl || url || null,
    lastId: id,
    count: (cur?.count || 0) + 1,
  }));
}

// ---------- Bluesky ----------

export async function blueskyReplyTo(env) {
  if (!(await isActive(env))) return null;
  const cur = await read(env, NET.bluesky);
  return cur ? { root: cur.root, parent: cur.parent } : null;
}

export async function blueskyAppend(env, { root, last, rootUrl, parts }) {
  if (!(await isActive(env))) return;
  const cur = await read(env, NET.bluesky);
  await env.KV.put(NET.bluesky, JSON.stringify({
    root: cur?.root || root,
    rootUrl: cur?.rootUrl || rootUrl,
    parent: last,
    count: (cur?.count || 0) + (parts || 1),
  }));
}

// ---------- Mastodon ----------

export async function mastodonReplyTo(env) {
  if (!(await isActive(env))) return null;
  return (await read(env, NET.mastodon))?.lastId || null;
}

export async function mastodonAppend(env, { id, url, lastId, parts }) {
  if (!(await isActive(env))) return;
  const cur = await read(env, NET.mastodon);
  await env.KV.put(NET.mastodon, JSON.stringify({
    rootId: cur?.rootId || id,
    rootUrl: cur?.rootUrl || url || null,
    lastId: lastId || id,
    count: (cur?.count || 0) + (parts || 1),
  }));
}

// ---------- X ----------
// O fio do X pode começar fora do app (ex.: abertura agendada no Buffer):
// xAnchor recebe o link do último post desse fio e o app continua dali.

export async function xReplyTo(env) {
  if (!(await isActive(env))) return null;
  return (await read(env, NET.x))?.lastId || null;
}

export async function xAppend(env, { id, url }) {
  if (!(await isActive(env))) return;
  const cur = await read(env, NET.x);
  await env.KV.put(NET.x, JSON.stringify({
    rootId: cur?.rootId || id,
    rootUrl: cur?.rootUrl || url || null,
    lastId: id,
    lastUrl: url || null,
    anchored: Boolean(cur?.anchored),
    count: (cur?.count || 0) + 1,
  }));
}

/** Liga a cobertura ativa a um fio do X que já existe: o próximo post responde a `id`. */
export async function xAnchor(env, { id, url }) {
  if (!(await isActive(env))) throw new Error('Inicie a cobertura do jogo antes de ligar o fio do X.');
  if (!id) throw new Error('Link do X inválido. Cole o endereço do último post do fio (x.com/…/status/…).');
  await env.KV.put(NET.x, JSON.stringify({ rootId: id, rootUrl: url || null, lastId: id, lastUrl: url || null, anchored: true, count: 0 }));
  return get(env);
}
