// X (Twitter) direto pela API v2, usado no fio da cobertura: cada post
// responde ao anterior (reply.in_reply_to_tweet_id), coisa que o Buffer não faz.
// Fora do fio, o X continua indo pelo Buffer (buffer.js).
//
// Autenticação OAuth 1.0a da própria conta (@prr2008). As 4 chaves saem do
// portal de desenvolvedor do X (developer.x.com → Projects & Apps → Keys and
// tokens), com o app em "Read and write", e entram na Cloudflare como Secret:
//   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET

const API = 'https://api.x.com';
const enc = new TextEncoder();

export const configured = (env) => Boolean(env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET);

/** Percent-encoding do OAuth (RFC 3986): encodeURIComponent também escapa !'()*. */
export const pct = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

async function hmacSha1(key, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

/**
 * Cabeçalho Authorization OAuth 1.0a. `params` são os da query (e de corpo
 * form-urlencoded, se houver); corpo JSON ou multipart não entra na assinatura.
 * nonce/timestamp podem ser fixados (testes).
 */
export async function oauthHeader({ method, url, params = {}, consumerKey, consumerSecret, token, tokenSecret, nonce, timestamp }) {
  const oauth = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: nonce || crypto.randomUUID().replace(/-/g, ''),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(timestamp || Math.floor(Date.now() / 1000)),
    oauth_token: token,
    oauth_version: '1.0',
  };
  const all = { ...params, ...oauth };
  const paramStr = Object.keys(all).map((k) => [pct(k), pct(all[k])]).sort(([a, av], [b, bv]) => (a === b ? (av < bv ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`).join('&');
  const base = `${method.toUpperCase()}&${pct(url)}&${pct(paramStr)}`;
  const signature = await hmacSha1(`${pct(consumerSecret)}&${pct(tokenSecret)}`, base);
  const header = { ...oauth, oauth_signature: signature };
  return `OAuth ${Object.keys(header).sort().map((k) => `${pct(k)}="${pct(header[k])}"`).join(', ')}`;
}

const auth = (env, method, url) => oauthHeader({
  method, url,
  consumerKey: env.X_API_KEY, consumerSecret: env.X_API_SECRET,
  token: env.X_ACCESS_TOKEN, tokenSecret: env.X_ACCESS_SECRET,
});

function explain(status, data) {
  const detail = data?.detail || data?.errors?.[0]?.message || data?.title || '';
  if (status === 401) return 'X: chaves inválidas (confira X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN e X_ACCESS_SECRET).';
  if (status === 403 && /duplicate/i.test(detail)) return 'X: texto igual a um post recente. Mude alguma coisa e publique de novo.';
  if (status === 403) return `X: sem permissão para publicar (${detail || 'o app precisa estar em "Read and write" e o token ser gerado depois disso'}).`;
  if (status === 429) return 'X: limite de posts da API atingido. Espere alguns minutos ou confira o plano da API.';
  return `X: ${detail || `HTTP ${status}`}`;
}

async function call(env, method, path, { json, form } = {}) {
  if (!configured(env)) throw new Error('X não configurado: cadastre X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN e X_ACCESS_SECRET na Cloudflare.');
  const url = `${API}${path}`;
  const headers = { Authorization: await auth(env, method, url) };
  let reqBody;
  if (json) { headers['Content-Type'] = 'application/json'; reqBody = JSON.stringify(json); }
  if (form) reqBody = form; // multipart: o fetch põe o Content-Type com o boundary
  const res = await fetch(url, { method, headers, body: reqBody });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.errors?.length && !data.data)) throw new Error(explain(res.status, data));
  return data;
}

/** Confere as chaves sem publicar nada. */
export async function check(env) {
  if (!configured(env)) return { ok: false, error: 'Chaves do X não cadastradas.' };
  try {
    const d = await call(env, 'GET', '/2/users/me');
    return { ok: true, username: d.data?.username || null };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

const IMAGE_MAX = 5 * 1024 * 1024;

/** Sobe uma foto (do R2) para o X e devolve o media_id. */
async function uploadImage(env, m) {
  const obj = await env.MEDIA?.get(m.key);
  if (!obj) throw new Error('foto não encontrada');
  if (obj.size > IMAGE_MAX) throw new Error('foto maior que 5 MB');
  const form = new FormData();
  form.append('media', new Blob([await obj.arrayBuffer()], { type: m.mime || 'image/jpeg' }), m.key);
  form.append('media_category', 'tweet_image');
  const d = await call(env, 'POST', '/2/media/upload', { form });
  const id = d.data?.id || d.media_id_string;
  if (!id) throw new Error('o X não devolveu o ID da foto');
  if (m.alt) {
    await call(env, 'POST', '/2/media/metadata', { json: { id, metadata: { alt_text: { text: m.alt.slice(0, 1000) } } } }).catch(() => {});
  }
  return id;
}

export const postUrl = (id) => `https://x.com/i/status/${id}`;

/**
 * Publica no X. Com replyToId, responde a esse post (continua o fio).
 * Fotos: até 4. Vídeo ainda não vai pela API direta: o post sai só com o texto
 * e a resposta traz um aviso (note).
 */
export async function post(env, { text = '', media = [], replyToId = null }) {
  const notes = [];
  const mediaIds = [];
  if (media.some((m) => m.kind === 'video')) notes.push('X: vídeo não vai no fio direto; o post saiu só com o texto e as fotos.');
  for (const m of media.filter((x) => x.kind !== 'video').slice(0, 4)) {
    try { mediaIds.push(await uploadImage(env, m)); } catch (err) { notes.push(`X: uma foto não foi (${err.message}).`); }
  }
  const body = { text: String(text).trim() };
  if (replyToId) body.reply = { in_reply_to_tweet_id: String(replyToId) };
  if (mediaIds.length) body.media = { media_ids: mediaIds };
  if (!body.text && !mediaIds.length) throw new Error('X: nada para publicar (o vídeo não vai no fio direto).');
  const d = await call(env, 'POST', '/2/tweets', { json: body });
  const id = d.data?.id;
  if (!id) throw new Error('X: o post não foi aceito.');
  return { id, url: postUrl(id), note: notes.join(' ') || undefined };
}

/** "https://x.com/usuario/status/123…" (ou só o número) -> "123…". */
export function parseStatusId(input) {
  const s = String(input || '').trim();
  const m = s.match(/(?:twitter|x)\.com\/(?:[^/\s]+|i(?:\/web)?)\/status(?:es)?\/(\d{5,25})/i);
  if (m) return m[1];
  return /^\d{5,25}$/.test(s) ? s : null;
}
