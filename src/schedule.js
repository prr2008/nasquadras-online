// Posts agendados: ficam no D1 e a rotina de cada minuto publica os que
// venceram no Threads, no Bluesky e no site. O post pode abrir a cobertura do
// jogo (vira o 1º do fio e cria a página no site) ou responder no fio.
// O X e o TikTok vão para a fila do Buffer no momento do agendamento. O id do
// post do TikTok fica em targets.tiktokId (não precisa de coluna nova no D1).

import * as threads from './threads.js';
import * as bluesky from './bluesky.js';
import * as mastodon from './mastodon.js';
import * as coverage from './coverage.js';
import * as site from './site.js';
import * as buffer from './buffer.js';
import { graphemeLength } from './text.js';
import { applyMentions, compose, getMentions, splitTags } from './compose.js';

const KEY_RE = /^[0-9]{13}-[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|mov|webm)$/;
const THREAD_MODES = new Set(['start', 'reply', 'none']);
const STUCK_MS = 20 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cleanMedia(media) {
  return (Array.isArray(media) ? media : [])
    .filter((m) => m && KEY_RE.test(m.key))
    .slice(0, 10)
    .map((m) => ({
      key: m.key,
      kind: m.kind === 'video' ? 'video' : 'image',
      mime: String(m.mime || ''),
      width: Number(m.width) || undefined,
      height: Number(m.height) || undefined,
      alt: typeof m.alt === 'string' ? m.alt.slice(0, 1000) : '',
    }));
}

const withUrls = (origin, media) => media.map((m) => ({ ...m, url: `${origin}/m/${m.key}` }));

function parseRow(r) {
  if (!r) return null;
  return {
    ...r,
    media: JSON.parse(r.media || '[]'),
    targets: JSON.parse(r.targets || '{}'),
    result: r.result ? JSON.parse(r.result) : null,
  };
}

function validate(input, origin) {
  const runAt = Number(input.runAt);
  if (!Number.isFinite(runAt)) throw new Error('Escolha a data e a hora.');
  if (runAt < Date.now() - 60_000) throw new Error('Esse horário já passou.');
  if (runAt > Date.now() + 60 * 86400e3) throw new Error('Agende para no máximo 60 dias à frente.');
  const text = String(input.text || '').trim();
  const media = cleanMedia(input.media);
  const t = input.targets || {};
  // As hashtags fixas vão junto, para cada rede montar o seu texto no horário.
  const targets = { threads: Boolean(t.threads), bluesky: Boolean(t.bluesky), mastodon: Boolean(t.mastodon), site: Boolean(t.site), tiktok: Boolean(t.tiktok), tags: String(t.tags || '').slice(0, 200) };
  const xText = input.x && typeof input.x.text === 'string' ? input.x.text.trim() : null;
  if (!targets.threads && !targets.bluesky && !targets.mastodon && !targets.site && !targets.tiktok && xText == null) throw new Error('Escolha pelo menos um destino.');
  if (!text && !media.length) throw new Error('Escreva algo ou anexe uma mídia.');
  if (targets.threads && graphemeLength(text) > 500) {
    throw new Error('Texto passa de 500 caracteres para o Threads.');
  }
  if (targets.tiktok && !media.some((m) => m.kind === 'video')) throw new Error('O TikTok precisa de um vídeo.');
  if (xText != null && !xText && !media.length) throw new Error('Escreva o texto para o X.');
  // Vídeo só para o TikTok (com ou sem X) nunca abre nem encerra cobertura.
  const onlyTiktok = targets.tiktok && !targets.threads && !targets.bluesky && !targets.mastodon && !targets.site;
  const thread = !onlyTiktok && THREAD_MODES.has(input.thread) ? input.thread : 'none';
  return {
    run_at: runAt,
    text,
    media,
    targets,
    thread,
    title: thread === 'start' ? String(input.title || '').trim().slice(0, 80) || 'Cobertura' : null,
    lnb_id: input.lnbId ? String(input.lnbId).slice(0, 20) : null,
    origin: origin.replace(/^http:\/\/(?!localhost|127\.)/, 'https://'),
    x_text: xText,
  };
}

/**
 * Posts no mesmo horário formam uma sequência (saem em ordem, segundos entre
 * si). No X, o Buffer não garante a ordem no mesmo minuto: cada post seguinte
 * da sequência vai 1 minuto depois do anterior.
 */
async function sequenceIndex(env, runAt, exceptId = 0) {
  const r = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM scheduled WHERE status = 'pending' AND run_at = ? AND id != ?" + (exceptId ? ' AND id < ?' : ''),
  ).bind(...(exceptId ? [runAt, exceptId, exceptId] : [runAt, 0])).first();
  return Number(r?.n) || 0;
}

async function sendToBuffer(env, v, exceptId = 0) {
  if (v.x_text == null) return null;
  const text = applyMentions(v.x_text, 'x', await getMentions(env));
  const idx = await sequenceIndex(env, v.run_at, exceptId);
  return buffer.schedulePost(env, { text, dueAt: v.run_at + idx * 60_000, media: withUrls(v.origin, v.media) });
}

/** Agenda o vídeo no TikTok (pelo Buffer) e guarda o id em targets. */
async function sendToTiktok(env, v) {
  if (!v.targets.tiktok) return null;
  const text = buffer.tiktokCaption(applyMentions(v.text, 'tiktok', await getMentions(env)), splitTags(v.targets.tags));
  const id = await buffer.scheduleTiktok(env, { text, dueAt: v.run_at, media: withUrls(v.origin, v.media) });
  v.targets.tiktokId = id;
  return id;
}

/** Tira do Buffer o que acabou de entrar, quando o resto do agendamento falhou. */
async function undoing(env, id, fn) {
  try { return await fn(); } catch (err) {
    if (id) {
      try { await buffer.deletePost(env, id); } catch { throw new Error(`${err.message} O vídeo ficou na fila do TikTok: apague no Buffer.`); }
    }
    throw err;
  }
}

export async function create(env, input, origin) {
  const v = validate(input, origin);
  const tiktokId = await sendToTiktok(env, v);
  const bufferId = await undoing(env, tiktokId, () => sendToBuffer(env, v));
  const now = Date.now();
  const res = await env.DB.prepare(
    `INSERT INTO scheduled (run_at, text, media, targets, thread, title, lnb_id, origin, x_text, buffer_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
  ).bind(v.run_at, v.text, JSON.stringify(v.media), JSON.stringify(v.targets), v.thread, v.title, v.lnb_id, v.origin,
    v.x_text, bufferId, now, now).run();
  return get(env, res.meta.last_row_id);
}

/**
 * O vídeo antigo já saiu da fila e o novo não entrou: a lista precisa mostrar
 * que o TikTok não vai mais, em vez de um id que não existe.
 */
async function undoTarget(env, cur, fn) {
  try { return await fn(); } catch (err) {
    if (!cur.targets.tiktokId) throw err;
    const { tiktokId, ...targets } = { ...cur.targets, tiktok: false };
    await env.DB.prepare("UPDATE scheduled SET targets = ?, updated_at = ? WHERE id = ? AND status = 'pending'")
      .bind(JSON.stringify(targets), Date.now(), cur.id).run();
    throw new Error(`${err.message} O TikTok saiu deste agendamento: marque de novo e salve.`);
  }
}

/** Editar = trocar o conteúdo de um agendamento que ainda não saiu. */
export async function update(env, id, input, origin) {
  const cur = await get(env, id);
  if (!cur) return null;
  if (cur.status !== 'pending') throw new Error('Esse post já saiu ou foi cancelado.');
  const v = validate(input, origin);
  // TikTok: tira o vídeo antigo antes. Se o Buffer recusar, nada muda (evita vídeo repetido).
  if (cur.targets.tiktokId) await buffer.deletePost(env, cur.targets.tiktokId);
  const tiktokId = await undoTarget(env, cur, () => sendToTiktok(env, v));
  if (cur.buffer_id) await buffer.deletePost(env, cur.buffer_id).catch(() => {});
  const bufferId = await undoTarget(env, cur, () => undoing(env, tiktokId, () => sendToBuffer(env, v, id)));
  const r = await env.DB.prepare(
    `UPDATE scheduled SET run_at = ?, text = ?, media = ?, targets = ?, thread = ?, title = ?, lnb_id = ?, origin = ?,
       x_text = ?, buffer_id = ?, updated_at = ? WHERE id = ? AND status = 'pending'`,
  ).bind(v.run_at, v.text, JSON.stringify(v.media), JSON.stringify(v.targets), v.thread, v.title, v.lnb_id, v.origin,
    v.x_text, bufferId, Date.now(), id).run();
  if (!r.meta.changes) await undoing(env, tiktokId, () => { throw new Error('Esse post acabou de sair.'); });
  return get(env, id);
}

export async function cancel(env, id) {
  const cur = await get(env, id);
  if (!cur) return false;
  if (cur.status === 'pending') {
    const r = await env.DB.prepare("UPDATE scheduled SET status = 'canceled', updated_at = ? WHERE id = ? AND status = 'pending'")
      .bind(Date.now(), id).run();
    if (!r.meta.changes) throw new Error('Esse post acabou de sair.');
    let note = null;
    if (cur.buffer_id) {
      try { await buffer.deletePost(env, cur.buffer_id); } catch (err) { note = `Não consegui tirar do Buffer (${err.message}). Apague lá o post do X.`; }
    }
    if (cur.targets.tiktokId) {
      try { await buffer.deletePost(env, cur.targets.tiktokId); } catch (err) { note = `${note ? `${note} ` : ''}Não consegui tirar o vídeo do TikTok (${err.message}). Apague no Buffer.`; }
    }
    return { ok: true, note };
  }
  // Já saiu, deu erro ou foi cancelado: só tira da lista.
  await env.DB.prepare('DELETE FROM scheduled WHERE id = ?').bind(id).run();
  return { ok: true };
}

export async function get(env, id) {
  return parseRow(await env.DB.prepare('SELECT * FROM scheduled WHERE id = ?').bind(id).first());
}

/** Pendentes (por horário) e os últimos que já saíram. */
export async function list(env) {
  const { results: pending } = await env.DB.prepare(
    "SELECT * FROM scheduled WHERE status IN ('pending', 'sending') ORDER BY run_at ASC LIMIT 50",
  ).all();
  const { results: done } = await env.DB.prepare(
    "SELECT * FROM scheduled WHERE status IN ('sent', 'error', 'partial') AND run_at > ? ORDER BY run_at DESC LIMIT 10",
  ).bind(Date.now() - 2 * 86400e3).all();
  return { pending: pending.map(parseRow), done: done.map(parseRow) };
}

/** Mídias de agendamentos pendentes ou recentes: a limpeza diária não pode apagar. */
export async function referencedKeys(env) {
  const { results } = await env.DB.prepare(
    "SELECT media FROM scheduled WHERE status IN ('pending', 'sending') OR run_at > ?",
  ).bind(Date.now() - 3 * 86400e3).all();
  const keys = new Set();
  for (const r of results) for (const m of JSON.parse(r.media || '[]')) keys.add(m.key);
  return keys;
}

// ---------- Publicação ----------

async function threadsPost(env, text, media, replyToId, topicTag) {
  let { containerId, itemIds } = await threads.createContainers(env, { text, media, replyToId, topicTag });
  const wait = async (ids, maxTries) => {
    for (let i = 0; i < maxTries; i++) {
      const st = await threads.containerStatus(env, ids);
      const bad = st.find((s) => s.status === 'ERROR' || s.status === 'EXPIRED');
      if (bad) throw new Error(bad.error || 'o Threads não aceitou a mídia');
      if (st.every((s) => s.status === 'FINISHED')) return;
      await sleep(media.some((m) => m.kind === 'video') ? 5000 : 2000);
    }
    throw new Error('o Threads demorou demais para processar a mídia');
  };
  if (itemIds.length) {
    await wait(itemIds, 60);
    containerId = (await threads.createCarousel(env, { text, itemIds, replyToId, topicTag })).containerId;
  }
  await wait([containerId], 60);
  return threads.publish(env, containerId);
}

export async function appendHistory(env, entry) {
  const list = JSON.parse((await env.KV.get('history')) || '[]');
  list.unshift({ ...entry, at: new Date().toISOString() });
  await env.KV.put('history', JSON.stringify(list.slice(0, 40)));
}

/** Publica um agendamento agora (chamado pela rotina ou por "Publicar agora"). */
export async function publish(env, row) {
  const media = withUrls(row.origin, row.media);
  const { targets } = row;
  const result = {};

  if (row.thread === 'start') {
    const cov = await coverage.start(env, row.title || 'Cobertura');
    if (targets.site) {
      const slug = await site.ensureGame(env, { title: cov.title || 'Cobertura', startedAt: cov.startedAt, lnbId: row.lnb_id });
      await coverage.setSlug(env, slug);
    }
  }
  const inThread = row.thread !== 'none' && (await coverage.get(env)).active;
  const mentions = await getMentions(env);
  const tags = targets.tags || '';

  const jobs = [];
  if (targets.threads) {
    jobs.push((async () => {
      const auth = await threads.getAuth(env);
      const replyToId = inThread && threads.canReply(auth) ? await coverage.threadsReplyTo(env) : null;
      const c = compose({ network: 'threads', text: row.text, tags, mentions });
      const r = await threadsPost(env, c.text, media, replyToId, c.topic);
      if (inThread) await coverage.threadsAppend(env, r);
      result.threads = r.url || 'ok';
    })().catch((err) => { result.threadsError = err.message; }));
  }
  if (targets.bluesky) {
    jobs.push((async () => {
      const replyTo = inThread ? await coverage.blueskyReplyTo(env) : null;
      const c = compose({ network: 'bluesky', text: row.text, tags, inThread, threadFirst: !replyTo, mentions });
      const r = await bluesky.post(env, { text: c.text, media, replyTo });
      if (inThread) await coverage.blueskyAppend(env, r);
      result.bluesky = r.url;
    })().catch((err) => { result.blueskyError = err.message; }));
  }
  if (targets.mastodon) {
    jobs.push((async () => {
      const replyToId = inThread ? await coverage.mastodonReplyTo(env) : null;
      const c = compose({ network: 'mastodon', text: row.text, tags, inThread, threadFirst: !replyToId, mentions });
      const r = await mastodon.post(env, { text: c.text, media, replyToId });
      if (inThread) await coverage.mastodonAppend(env, r);
      result.mastodon = r.url;
    })().catch((err) => { result.mastodonError = err.message; }));
  }
  if (targets.site) {
    jobs.push((async () => {
      const m = await coverage.meta(env);
      if (!m?.active) throw new Error('nenhuma cobertura ativa no horário (o post não foi para o site)');
      let slug = m.slug;
      if (!slug) {
        slug = await site.ensureGame(env, { title: m.title || 'Cobertura', startedAt: m.startedAt || Date.now(), lnbId: row.lnb_id });
        await coverage.setSlug(env, slug);
      }
      await site.addPost(env, slug, { text: compose({ network: 'site', text: row.text, mentions }).text, media, lnbId: row.lnb_id });
      result.site = `${row.origin}/c/${slug}`;
    })().catch((err) => { result.siteError = err.message; }));
  }
  await Promise.all(jobs);
  if (row.buffer_id) result.x = 'buffer';
  if (targets.tiktokId) result.tiktok = 'buffer';

  const ok = ['threads', 'bluesky', 'mastodon', 'site'].filter((k) => result[k]);
  const failed = ['threads', 'bluesky', 'mastodon', 'site'].filter((k) => result[`${k}Error`]);
  const status = failed.length ? (ok.length ? 'partial' : 'error') : 'sent';
  await env.DB.prepare('UPDATE scheduled SET status = ?, result = ?, updated_at = ? WHERE id = ?')
    .bind(status, JSON.stringify(result), Date.now(), row.id).run();
  if (ok.length || row.buffer_id || targets.tiktokId) {
    await appendHistory(env, { text: `⏰ ${row.text || row.x_text}`.slice(0, 200), threads: result.threads || null, bluesky: result.bluesky || null, mastodon: result.mastodon || null, site: result.site || null, x: row.buffer_id ? true : null, tiktok: targets.tiktokId ? true : null });
  }
  return { status, result };
}

/** Reserva o agendamento (evita publicar duas vezes) e publica. */
export async function claimAndPublish(env, id, { now = false } = {}) {
  const t = Date.now();
  const r = await env.DB.prepare(
    `UPDATE scheduled SET status = 'sending', updated_at = ?${now ? ', run_at = ?' : ''} WHERE id = ? AND status = 'pending'`,
  ).bind(...(now ? [t, t, id] : [t, id])).run();
  if (!r.meta.changes) throw new Error('Esse post já saiu ou foi cancelado.');
  return publish(env, await get(env, id));
}

/**
 * Publica o próximo agendado que venceu (um por execução: cada execução tem o
 * seu limite de chamadas externas). Se houver mais na fila, `next()` abre uma
 * nova execução, que publica o seguinte segundos depois. A rotina de cada
 * minuto também chama esta função: é a rede de segurança se a corrente parar.
 */
export async function runDue(env, { next = null } = {}) {
  const now = Date.now();
  await env.DB.prepare("UPDATE scheduled SET status = 'error', result = ?, updated_at = ? WHERE status = 'sending' AND updated_at < ?")
    .bind(JSON.stringify({ error: 'Publicação interrompida. Confira as redes antes de tentar de novo.' }), now, now - STUCK_MS).run();
  // Um post ainda saindo: espera, para as respostas do fio não passarem na frente.
  const busy = await env.DB.prepare("SELECT id FROM scheduled WHERE status = 'sending' LIMIT 1").first();
  if (busy) return 0;
  const row = await env.DB.prepare(
    "SELECT id FROM scheduled WHERE status = 'pending' AND run_at <= ? ORDER BY run_at ASC, id ASC LIMIT 1",
  ).bind(now).first();
  if (!row) return 0;
  try { await claimAndPublish(env, row.id); } catch (err) { console.error('agendado', row.id, err); }
  const more = await env.DB.prepare("SELECT id FROM scheduled WHERE status = 'pending' AND run_at <= ? LIMIT 1").bind(Date.now()).first();
  if (more && next) {
    try { await next(); } catch (err) { console.error('agendados: próxima execução', err); }
  }
  return 1;
}
