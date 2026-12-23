// Nas Quadras Online — publica coberturas ao vivo no Threads e no Bluesky.

import { clearCookie, isLoggedIn, safeEqual, sessionCookie } from './auth.js';
import * as threads from './threads.js';
import * as bluesky from './bluesky.js';
import * as mastodon from './mastodon.js';
import * as coverage from './coverage.js';
import * as lnb from './lnb.js';
import * as fiba from './fiba.js';
import * as site from './site.js';
import * as blog from './blog.js';
import * as blogschedule from './blogschedule.js';
import * as pages from './pages.js';
import * as coluna from './coluna.js';
import * as zona from './zona.js';
import * as spotify from './spotify.js';
import * as wpimport from './wpimport.js';
import * as gdocs from './gdocs.js';
import * as schedule from './schedule.js';
import * as buffer from './buffer.js';
import * as xapi from './x.js';
import * as indexnow from './indexnow.js';
import { supportInfo } from './pix.js';
import * as linkpreview from './linkpreview.js';
import * as podcast from './podcast.js';
import * as briefing from './briefing.js';
import * as alexa from './alexa.js';
import { imageSize } from './imagesize.js';
import * as tags from './tags.js';
import * as views from './views.js';
import { applyMentions, compose, getMentions, saveMentions, splitTags } from './compose.js';

const MAX_UPLOAD = 100 * 1024 * 1024; // limite de corpo de requisição dos Workers
const MEDIA_TTL_MS = 24 * 3600 * 1000;
const DAILY_CRON = '17 9 * * *'; // igual ao wrangler.jsonc
const KEY_RE = /^[0-9]{13}-[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|mov|webm)$/;
const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
};

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});

const fail = (message, status = 400) => json({ error: message }, status);

async function body(request) {
  try { return await request.json(); } catch { return {}; }
}

/** Monta as URLs públicas da mídia a partir das chaves (nunca confia em URL vinda do navegador). */
function normalizeMedia(origin, media) {
  if (!Array.isArray(media)) return [];
  return media
    .filter((m) => m && KEY_RE.test(m.key))
    .map((m) => ({
      key: m.key,
      kind: m.kind === 'video' ? 'video' : 'image',
      mime: m.mime,
      width: Number(m.width) || undefined,
      height: Number(m.height) || undefined,
      alt: typeof m.alt === 'string' ? m.alt.slice(0, 1000) : '',
      url: `${origin}/m/${m.key}`,
    }));
}

async function serveMedia(request, env, key) {
  if (!KEY_RE.test(key)) return new Response('Not found', { status: 404 });
  const wantsRange = request.headers.has('Range');
  const obj = await env.MEDIA.get(key, wantsRange ? { range: request.headers } : undefined);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=86400');
  if (wantsRange && obj.range && 'offset' in obj.range) {
    const start = obj.range.offset;
    const end = start + obj.range.length - 1;
    headers.set('Content-Range', `bytes ${start}-${end}/${obj.size}`);
    headers.set('Content-Length', String(obj.range.length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set('Content-Length', String(obj.size));
  return new Response(request.method === 'HEAD' ? null : obj.body, { headers });
}

async function uploadMedia(request, env, origin) {
  const mime = (request.headers.get('Content-Type') || '').split(';')[0].trim();
  const ext = EXT[mime];
  if (!ext) return fail('Formato não suportado. Use JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.', 415);
  const size = Number(request.headers.get('Content-Length') || 0);
  if (!size) return fail('Arquivo vazio.');
  if (size > MAX_UPLOAD) return fail('Arquivo maior que 100 MB.', 413);

  const key = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(key, request.body, { httpMetadata: { contentType: mime } });
  return json({ key, url: `${origin}/m/${key}` });
}

async function history(env, entry) {
  const list = JSON.parse((await env.KV.get('history')) || '[]');
  if (!entry) return list;
  list.unshift({ ...entry, at: new Date().toISOString() });
  const trimmed = list.slice(0, 40);
  await env.KV.put('history', JSON.stringify(trimmed));
  return trimmed;
}

async function handleApi(request, env, url) {
  const { pathname } = url;
  const method = request.method;

  if (pathname === '/api/login' && method === 'POST') {
    if (!env.APP_PASSWORD || !env.SESSION_SECRET) {
      return fail('App sem senha configurada: cadastre APP_PASSWORD e SESSION_SECRET na Cloudflare.', 500);
    }
    const { password } = await body(request);
    if (!safeEqual(password || '', env.APP_PASSWORD)) {
      await new Promise((r) => setTimeout(r, 800)); // freia tentativas
      return fail('Senha incorreta.', 401);
    }
    return json({ ok: true }, 200, { 'Set-Cookie': await sessionCookie(env) });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });
  }

  // Google Docs: o script do documento entra com o código de conexão (sem cookie).
  if (pathname.startsWith('/api/gdocs/') && request.headers.has('Authorization')) {
    if (!(await gdocs.checkToken(env, request))) {
      await new Promise((r) => setTimeout(r, 800));
      return fail('Código de conexão inválido. Gere um novo no app (Blog → Google Docs).', 401);
    }
    const base = { site: canonical(env, url), app: url.origin };
    if (method === 'POST' && pathname === '/api/gdocs/info') return json(await gdocs.info(env, await body(request), base));
    if (method === 'POST' && pathname === '/api/gdocs/import') return json(await gdocs.importDoc(env, await body(request), base));
    return fail('Rota não encontrada.', 404);
  }

  if (!(await isLoggedIn(request, env))) return fail('Faça login.', 401);

  // Proteção simples contra requisições forjadas de outros sites.
  if (method !== 'GET' && request.headers.get('X-NQ') !== '1') return fail('Requisição inválida.', 403);

  const origin = url.origin;

  switch (`${method} ${pathname}`) {
    case 'GET /api/status': {
      const [t, b, cov, mst] = await Promise.all([threads.getAuth(env), bluesky.status(env), coverage.get(env), mastodon.status(env)]);
      return json({
        threads: t
          ? { connected: t.expiresAt > Date.now(), username: t.username, expiresAt: t.expiresAt, canReply: threads.canReply(t) }
          : { connected: false, configured: Boolean(env.THREADS_APP_SECRET) },
        bluesky: b,
        mastodon: mst,
        coverage: cov,
        x: { configured: xapi.configured(env) },
        redirectUri: threads.redirectUri(origin),
      });
    }

    case 'PUT /api/media':
      return uploadMedia(request, env, origin);

    case 'POST /api/threads/containers': {
      const { text = '', tags = '', media, thread } = await body(request);
      const items = normalizeMedia(origin, media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const replyToId = thread ? await coverage.threadsReplyTo(env) : null;
      const c = compose({ network: 'threads', text, tags, mentions: await getMentions(env) });
      return json(await threads.createContainers(env, { text: c.text, topicTag: c.topic, media: items, replyToId }));
    }

    case 'POST /api/threads/carousel': {
      const { text = '', tags = '', itemIds = [], thread } = await body(request);
      const replyToId = thread ? await coverage.threadsReplyTo(env) : null;
      const c = compose({ network: 'threads', text, tags, mentions: await getMentions(env) });
      return json(await threads.createCarousel(env, { text: c.text, topicTag: c.topic, itemIds, replyToId }));
    }

    case 'POST /api/threads/status': {
      const { ids = [] } = await body(request);
      return json({ items: await threads.containerStatus(env, ids) });
    }

    case 'POST /api/threads/publish': {
      const { containerId, thread } = await body(request);
      if (!containerId) return fail('containerId ausente.');
      const published = await threads.publish(env, containerId);
      if (thread) await coverage.threadsAppend(env, published);
      return json(published);
    }

    case 'POST /api/threads/disconnect':
      await threads.disconnect(env);
      return json({ ok: true });

    case 'POST /api/bluesky/post': {
      const { text = '', tags = '', final = false, media, thread } = await body(request);
      const items = normalizeMedia(origin, media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const replyTo = thread ? await coverage.blueskyReplyTo(env) : null;
      const c = compose({ network: 'bluesky', text, tags, inThread: Boolean(thread), threadFirst: !replyTo, final, mentions: await getMentions(env) });
      const res = await bluesky.post(env, { text: c.text, media: items, replyTo });
      if (thread) await coverage.blueskyAppend(env, res);
      return json({ url: res.url, parts: res.parts, note: res.note });
    }

    case 'GET /api/coverage':
      return json(await coverage.get(env));

    case 'POST /api/coverage/start': {
      const { title = '', lnbId = null } = await body(request);
      const cov = await coverage.start(env, title);
      // Cada cobertura ganha uma página no site.
      const slug = await site.ensureGame(env, { title: cov.title || 'Cobertura', startedAt: cov.startedAt, lnbId });
      await coverage.setSlug(env, slug);
      return json(await coverage.get(env));
    }

    // ---------- Podcast ----------
    case 'GET /api/podcast': {
      const [episodes, channel] = await Promise.all([podcast.list(env, { includeHidden: true }), podcast.getChannel(env)]);
      return json({ configured: podcast.configured(env), feed: podcast.feedUrl(env), channel, episodes });
    }

    case 'POST /api/podcast/sync':
      return json(await podcast.sync(env));

    case 'POST /api/coverage/resume': {
      const cov = await coverage.resume(env);
      if (cov.slug) await site.setGameStatus(env, cov.slug, 'live');
      return json(cov);
    }

    case 'POST /api/coverage/stop': {
      const m = await coverage.meta(env);
      if (m?.slug) await site.setGameStatus(env, m.slug, 'ended');
      return json(await coverage.stop(env));
    }

    // ---------- Site ----------
    case 'POST /api/site/post': {
      const { text = '', media, game = null, lnbId = null } = await body(request);
      const items = normalizeMedia(origin, media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const m = await coverage.meta(env);
      if (!m?.active) return fail('Inicie a cobertura do jogo para publicar no site.');
      let slug = m.slug;
      if (!slug) { // fio aberto antes de o site existir
        slug = await site.ensureGame(env, { title: m.title || 'Cobertura', startedAt: m.startedAt || Date.now(), lnbId });
        await coverage.setSlug(env, slug);
      }
      const c = compose({ network: 'site', text, mentions: await getMentions(env) });
      const res = await site.addPost(env, slug, { text: c.text, media: items, game, lnbId });
      return json({ ...res, url: `${origin}/c/${slug}` });
    }

    // ---------- Dados da LNB ----------
    case 'GET /api/lnb/today':
      return json({ games: await lnb.listToday() });

    case 'POST /api/mastodon/post': {
      const { text = '', tags = '', final = false, media, thread } = await body(request);
      const items = normalizeMedia(origin, media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const replyToId = thread ? await coverage.mastodonReplyTo(env) : null;
      const c = compose({ network: 'mastodon', text, tags, inThread: Boolean(thread), threadFirst: !replyToId, final, mentions: await getMentions(env) });
      const res = await mastodon.post(env, { text: c.text, media: items, replyToId });
      if (thread) await coverage.mastodonAppend(env, res);
      return json({ url: res.url, parts: res.parts, note: res.note });
    }

    case 'GET /api/lnb/game':
      return json(await liveGame(url.searchParams.get('id')));

    // ---------- FIBA (Liga Sul-Americana e outros campeonatos das Américas) ----------
    case 'GET /api/alexa/log': {
      const { results } = await env.DB.prepare('SELECT * FROM alexa_log ORDER BY id DESC LIMIT 20').all();
      return json(results || []);
    }
    case 'GET /api/briefing': {
      const fresh = url.searchParams.get('fresh') === '1';
      return json(await briefing.get(env, { fresh }));
    }
    case 'GET /api/fiba/events':
      return json({ events: fiba.EVENTS.map(({ key, label, short }) => ({ key, label, short })) });

    case 'GET /api/fiba/games':
      return json({ games: await fiba.listGames(url.searchParams.get('event')) });

    case 'POST /api/fiba/resolve': {
      const { input } = await body(request);
      return json({ id: fiba.resolveGameId(input) });
    }

    case 'POST /api/lnb/resolve': {
      const { input = '' } = await body(request);
      return json({ id: await lnb.resolveMatchId(input) });
    }

    case 'GET /api/history':
      return json({ items: await history(env) });

    case 'POST /api/history': {
      const entry = await body(request);
      return json({
        items: await history(env, {
          text: String(entry.text || '').slice(0, 200),
          threads: entry.threads || null,
          bluesky: entry.bluesky || null,
          mastodon: typeof entry.mastodon === 'string' ? entry.mastodon : null,
          site: typeof entry.site === 'string' && entry.site.startsWith(origin) ? entry.site : null,
          x: typeof entry.x === 'string' && /^https:\/\/x\.com\//.test(entry.x) ? entry.x : entry.x ? true : null,
          tiktok: entry.tiktok ? true : null,
        }),
      });
    }

    // ---------- Blog (editor do app) ----------
    case 'GET /api/blog':
      return json({ articles: await blog.listAllArticles(env), categories: blog.CATEGORIES });

    case 'POST /api/blog':
      return json(await blog.createArticle(env, await body(request)));

    // Importação do WordPress, em lotes (o app chama até terminar).
    case 'POST /api/blog/import-wp':
      return json(await wpimport.importBatch(env, await body(request)));

    // ---------- Coluna (links das colunas no JB) ----------
    case 'GET /api/coluna':
      return json({ columns: await coluna.list(env) });

    case 'POST /api/link/preview': {
      const { url: link } = await body(request);
      return json(await linkpreview.preview(link));
    }

    case 'GET /api/link/image':
      return linkpreview.image(url.searchParams.get('url'));

    case 'POST /api/coluna/preview': {
      const { url: link } = await body(request);
      return json(await coluna.fetchPreview(coluna.validUrl(link)));
    }

    case 'POST /api/coluna':
      return json(await coluna.add(env, await body(request)));

    // ---------- Zona de Conforto (edições com playlist) ----------
    case 'GET /api/zona':
      return json({ episodes: await zona.list(env) });

    case 'POST /api/zona/preview': {
      const { url: link } = await body(request);
      return json(await zona.fetchPreview(link));
    }

    case 'POST /api/zona':
      return json(await zona.add(env, await body(request)));

    // ---------- Spotify: nova edição a partir da lista ----------
    case 'GET /api/spotify/status':
      return json({ ...(await spotify.status(env)), redirectUri: spotify.redirectUri(origin) });

    case 'POST /api/spotify/disconnect':
      await spotify.disconnect(env);
      return json({ ok: true });

    case 'POST /api/spotify/match': {
      const { lines = [] } = await body(request);
      return json({ results: await spotify.matchLines(env, Array.isArray(lines) ? lines : String(lines).split('\n')) });
    }

    case 'POST /api/spotify/search': {
      const { q = '' } = await body(request);
      if (!String(q).trim()) return fail('Digite o que buscar.');
      const p = spotify.parseLine(q);
      const tracks = (await spotify.searchTracks(env, String(q).replace(/\s+[-–—]\s+/g, ' ')))
        .map((t) => ({ ...t, score: Math.round(spotify.score(t, p) * 100) / 100 }));
      return json({ tracks });
    }

    case 'POST /api/zona/create':
      return json(await zona.createFromList(env, spotify, await body(request), canonical(env, url)));

    case 'GET /api/spotify/zona-playlists': {
      const [lists, eps] = await Promise.all([spotify.zonaPlaylists(env), zona.list(env)]);
      const onSite = new Set(eps.map((e) => e.playlist_id));
      return json({ playlists: lists.map((p) => ({ ...p, onSite: onSite.has(p.id), ...zona.parseName(p.name) })) });
    }

    case 'POST /api/zona/import': {
      const { items = [] } = await body(request);
      return json({ results: await zona.importPlaylists(env, spotify, items) });
    }

    case 'GET /api/pages':
      return json({ pages: await blog.listPages(env) });

    // ---------- Agendamento ----------
    case 'GET /api/schedule':
      return json({ ...(await schedule.list(env)), buffer: buffer.configured(env), tiktok: buffer.tiktokConfigured(env) });

    case 'POST /api/buffer/post': {
      const { text = '', media } = await body(request);
      const items = normalizeMedia(origin.replace(/^http:\/\/(?!localhost|127\.)/, 'https://'), media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const xText = applyMentions(text.trim(), 'x', await getMentions(env));
      return json({ id: await buffer.postNow(env, { text: xText, media: items }) });
    }

    case 'POST /api/tiktok/post': {
      const { text = '', tags: fixed = '', media } = await body(request);
      const items = normalizeMedia(origin.replace(/^http:\/\/(?!localhost|127\.)/, 'https://'), media);
      const caption = buffer.tiktokCaption(applyMentions(text.trim(), 'tiktok', await getMentions(env)), splitTags(fixed));
      return json({ id: await buffer.tiktokNow(env, { text: caption, media: items }) });
    }

    // ---------- Menções por rede ----------
    case 'GET /api/mentions':
      return json({ mentions: await getMentions(env) });

    case 'PUT /api/mentions': {
      const { mentions = [] } = await body(request);
      return json({ mentions: await saveMentions(env, mentions) });
    }

    case 'GET /api/buffer/check':
      return json({ ...(await buffer.check(env)), tiktok: await buffer.checkTiktok(env) });

    // ---------- X direto (fio da cobertura) ----------
    case 'GET /api/x/check':
      return json(await xapi.check(env));

    case 'POST /api/x/post': {
      const { text = '', media, thread } = await body(request);
      const items = normalizeMedia(origin, media);
      if (!text.trim() && !items.length) return fail('Escreva um texto ou anexe uma mídia.');
      const replyToId = thread ? await coverage.xReplyTo(env) : null;
      const xText = applyMentions(text.trim(), 'x', await getMentions(env));
      const res = await xapi.post(env, { text: xText, media: items, replyToId });
      if (thread) await coverage.xAppend(env, res);
      return json(res);
    }

    case 'POST /api/coverage/x-anchor': {
      const { url: link = '' } = await body(request);
      const id = xapi.parseStatusId(link);
      return json(await coverage.xAnchor(env, { id, url: id ? (/^https?:/.test(link.trim()) ? link.trim().split('?')[0] : xapi.postUrl(id)) : null }));
    }

    case 'POST /api/schedule':
      return json(await schedule.create(env, await body(request), origin));

    // ---------- Google Docs (código de conexão) ----------
    case 'GET /api/gdocs':
      return json(await gdocs.status(env));

    case 'POST /api/gdocs/token':
      // O código leva o endereço do app (sempre https fora do computador local) e o token.
      return json({ code: `${url.origin.replace(/^http:\/\/(?!localhost|127\.)/, 'https://')}#${await gdocs.newToken(env)}` });

    case 'DELETE /api/gdocs/token':
      await gdocs.revoke(env);
      return json({ ok: true });

    default: {
      const art = pathname.match(/^\/api\/blog\/(\d+)$/);
      if (art) {
        const id = Number(art[1]);
        if (method === 'GET') {
          const a = await blog.getArticleById(env, id);
          return a ? json(a) : fail('Artigo não encontrado.', 404);
        }
        if (method === 'PUT') {
          const input = await body(request);
          // `base` = data da versão que o editor abriu. Aba antiga (sem `base`, ou
          // aberta antes de outra alteração) não grava por cima do que está salvo.
          const conflict = blog.saveConflict(await blog.getArticleById(env, id), input.base);
          if (conflict) return fail(conflict, 409);
          // O artigo pode ter saído pelo agendamento com o editor aberto: salvar
          // o rascunho não o tira do ar (só o botão "Voltar para rascunho").
          if (input.status !== 'published' && !input.unpublish && (await blog.getArticleById(env, id))?.status === 'published') {
            return fail('Este artigo já foi publicado. Copie o que mudou, recarregue a página e use "Atualizar publicação".', 409);
          }
          const a = await blog.updateArticle(env, id, input);
          return a ? json(a) : fail('Artigo não encontrado.', 404);
        }
        if (method === 'DELETE') {
          return (await blog.deleteArticle(env, id)) ? json({ ok: true }) : fail('Artigo não encontrado.', 404);
        }
      }
      const artSched = pathname.match(/^\/api\/blog\/(\d+)\/schedule$/);
      if (artSched && (method === 'PUT' || method === 'DELETE')) {
        const id = Number(artSched[1]);
        const a = method === 'PUT' ? await blogschedule.set(env, id, await body(request)) : await blogschedule.cancel(env, id);
        return a ? json(a) : fail('Artigo não encontrado.', 404);
      }
      const col = pathname.match(/^\/api\/coluna\/(\d+)$/);
      if (col && method === 'PUT') {
        const c = await coluna.update(env, Number(col[1]), await body(request));
        return c ? json(c) : fail('Coluna não encontrada.', 404);
      }
      if (col && method === 'DELETE') {
        return (await coluna.remove(env, Number(col[1]))) ? json({ ok: true }) : fail('Coluna não encontrada.', 404);
      }

      const sch = pathname.match(/^\/api\/schedule\/(\d+)(\/now)?$/);
      if (sch) {
        const id = Number(sch[1]);
        if (sch[2] && method === 'POST') return json(await schedule.claimAndPublish(env, id, { now: true }));
        if (!sch[2] && method === 'PUT') {
          const r = await schedule.update(env, id, await body(request), origin);
          return r ? json(r) : fail('Agendamento não encontrado.', 404);
        }
        if (!sch[2] && method === 'DELETE') {
          const r = await schedule.cancel(env, id);
          return r ? json(r) : fail('Agendamento não encontrado.', 404);
        }
      }

      const ep = pathname.match(/^\/api\/zona\/(\d+)$/);
      if (ep && method === 'PUT') {
        const e = await zona.update(env, Number(ep[1]), await body(request));
        return e ? json(e) : fail('Edição não encontrada.', 404);
      }
      if (ep && method === 'DELETE') {
        return (await zona.remove(env, Number(ep[1]))) ? json({ ok: true }) : fail('Edição não encontrada.', 404);
      }

      const pc = pathname.match(/^\/api\/podcast\/(\d+)(\/announce)?$/);
      if (pc && method === 'PUT') {
        const { hidden } = await body(request);
        const e = await podcast.setHidden(env, Number(pc[1]), Boolean(hidden));
        return e ? json(e) : fail('Episódio não encontrado.', 404);
      }
      if (pc && pc[2] && method === 'POST') {
        const e = (await podcast.list(env, { includeHidden: true })).find((x) => x.id === Number(pc[1]));
        if (!e) return fail('Episódio não encontrado.', 404);
        const result = await podcast.announce(env, e, canonical(env, url));
        await env.DB.prepare('UPDATE podcast_episodes SET announced = 1, announce_result = ? WHERE id = ?').bind(JSON.stringify(result), e.id).run();
        return json({ result });
      }

      const pg = pathname.match(/^\/api\/pages\/([a-z-]+)$/);
      if (pg && method === 'PUT') return json(await blog.savePage(env, pg[1], await body(request)));

      // Marcadores (assuntos) dos itens: lista por tipo, troca e marcação automática.
      const tk = pathname.match(/^\/api\/tags\/(blog|game|column|podcast)(?:\/([a-z0-9-]+))?$/);
      if (tk && method === 'GET' && !tk[2]) return json({ topics: tags.TOPICS.map(({ slug, name }) => ({ slug, name })), tags: await tags.tagsOf(env, tk[1]) });
      if (tk && method === 'PUT' && tk[2]) {
        const { tags: list } = await body(request);
        return json({ tags: await tags.setTags(env, tk[1], tk[2], list) });
      }
      if (pathname === '/api/tags/auto' && method === 'POST') return json({ tagged: await tags.autoTagNew(env) });

      // Acessos por item (listas do app).
      const vk = pathname.match(/^\/api\/views\/([a-z]+)$/);
      if (vk && method === 'GET') {
        if (!views.VIEW_KINDS.has(vk[1])) return fail('Tipo inválido.', 400);
        return json({ views: await views.viewsOf(env, vk[1]) });
      }
      // Aba "Coberturas" do app: lista, edição e exclusão.
      if (pathname === '/api/site/games' && method === 'GET') {
        return json({ games: await site.listGames(env, 200), active: (await coverage.get(env)).slug || null });
      }
      const gm = pathname.match(/^\/api\/site\/game\/([a-z0-9-]+)$/);
      if (gm && method === 'GET') {
        const g = await site.getGame(env, gm[1]);
        if (!g) return fail('Cobertura não encontrada.', 404);
        const cov = await coverage.get(env);
        return json({ game: g, posts: await site.getPosts(env, gm[1]), active: cov.active && cov.slug === gm[1] });
      }
      if (gm && method === 'PUT') {
        const g = await site.updateGame(env, gm[1], await body(request));
        return g ? json({ game: g }) : fail('Cobertura não encontrada.', 404);
      }
      if (gm && method === 'DELETE') {
        const cov = await coverage.get(env);
        if (cov.active && cov.slug === gm[1]) return fail('Esta cobertura está em andamento. Encerre a cobertura no Ao vivo antes de apagar.', 409);
        return (await site.deleteGame(env, gm[1])) ? json({ ok: true }) : fail('Cobertura não encontrada.', 404);
      }
      const pe = pathname.match(/^\/api\/site\/post\/(\d+)$/);
      if (pe && method === 'PUT') {
        try {
          const post = await site.updatePost(env, Number(pe[1]), await body(request));
          return post ? json({ post }) : fail('Post não encontrado.', 404);
        } catch (err) { return fail(err.message, 400); }
      }
      const cov = pathname.match(/^\/api\/site\/game\/([a-z0-9-]+)\/cover$/);
      if (cov && method === 'PUT') {
        const { key } = await body(request);
        return (await site.setCover(env, cov[1], String(key || ''))) ? json({ ok: true }) : fail('Foto não encontrada nesta cobertura.', 404);
      }
      const cpos = pathname.match(/^\/api\/site\/game\/([a-z0-9-]+)\/cover-pos$/);
      if (cpos && method === 'PUT') {
        try {
          const { pos } = await body(request);
          return (await site.setCoverPos(env, cpos[1], pos)) ? json({ ok: true, pos: site.parseCoverPos(pos) }) : fail('Cobertura não encontrada.', 404);
        } catch (err) { return fail(err.message, 400); }
      }
      const del = pathname.match(/^\/api\/site\/post\/(\d+)$/);
      if (del && method === 'DELETE') {
        return (await site.deletePost(env, Number(del[1]))) ? json({ ok: true }) : fail('Post não encontrado.', 404);
      }
      return fail('Rota não encontrada.', 404);
    }
  }
}

async function handleAuth(request, env, url) {
  if (url.pathname === '/auth/threads/start') {
    if (!(await isLoggedIn(request, env))) return Response.redirect(`${url.origin}/`, 302);
    if (!env.THREADS_APP_SECRET) return new Response('Cadastre THREADS_APP_SECRET na Cloudflare.', { status: 500 });
    const state = crypto.randomUUID();
    await env.KV.put(`oauth:${state}`, '1', { expirationTtl: 600 });
    return Response.redirect(threads.authorizeUrl(env, url.origin, state), 302);
  }

  if (url.pathname === '/auth/threads/callback') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const back = (q) => Response.redirect(`${url.origin}/?${q}`, 302);
    if (url.searchParams.get('error')) return back('threads=cancelado');
    if (!state || !(await env.KV.get(`oauth:${state}`))) return back('threads=estado-invalido');
    await env.KV.delete(`oauth:${state}`);
    try {
      // A Meta às vezes anexa "#_" ao código.
      await threads.handleCallback(env, url.origin, (code || '').replace(/#_$/, ''));
      return back('threads=ok');
    } catch (err) {
      console.error('threads oauth callback:', err.message);
      return back(`threads=erro&msg=${encodeURIComponent(err.message.replace(/^Threads:\s*/, ''))}`);
    }
  }

  if (url.pathname === '/auth/spotify/start') {
    if (!(await isLoggedIn(request, env))) return Response.redirect(`${url.origin}/`, 302);
    try {
      return Response.redirect(await spotify.authorizeUrl(env, url.origin), 302);
    } catch (err) {
      return new Response(err.message, { status: 500 });
    }
  }

  if (url.pathname === '/auth/spotify/callback') {
    const back = (q) => Response.redirect(`${url.origin}/app#zona?spotify=${q}`, 302);
    if (url.searchParams.get('error')) return back('cancelado');
    try {
      await spotify.handleCallback(env, url.origin, { code: url.searchParams.get('code'), state: url.searchParams.get('state') });
      return back('ok');
    } catch (err) {
      console.error('spotify oauth callback:', err.message);
      return back(`erro&msg=${encodeURIComponent(err.message.replace(/^Spotify:\s*/, ''))}`);
    }
  }

  return new Response('Not found', { status: 404 });
}

const html = (body, status = 200, extra = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...extra },
});

/** Jogo vinculado: LNB (número) ou FIBA ("fiba:<número>"). */
const liveGame = (id) => (fiba.isFibaId(id) ? fiba.getGame(id) : lnb.getGame(id));

/** Placar ao vivo: se a página está ligada a um jogo da LNB, usa o dado mais recente. */
async function withLiveScore(g) {
  if (!g.lnb_id || g.status !== 'live' || g.period === 'FINAL') return g;
  try {
    const live = await liveGame(g.lnb_id);
    const period = live.status === 'final' ? 'FINAL' : live.period > 4 ? 'OT' : `${Math.max(1, live.period)}Q`;
    return { ...g, home: live.home.name, away: live.away.name, home_score: live.home.score, away_score: live.away.score, period };
  } catch {
    return g;
  }
}

// ---------- Site principal (nasquadras.online) ----------

const SITE_HOSTS = new Set(['nasquadras.online']);
const isSiteHost = (url) => SITE_HOSTS.has(url.hostname);
/** No domínio principal o início é "/"; nos outros endereços "/" é o app e o site fica em "/inicio". */
const homeOf = (url) => (isSiteHost(url) ? '/' : '/inicio');

/** Páginas do site público que também abrem pelo endereço do app. */
const SITE_PATHS = /^\/(c|inicio|blog|coluna|zona-de-conforto|podcast|sobre|apoie|conversar|privacidade|termos|resultados|marcadores|marcador|tiktok)(\/|$)/;

/**
 * Páginas abertas pelo endereço do app (o autor conferindo o site) não entram
 * na medição de audiência: tira os scripts do Cloudflare Web Analytics e do
 * Google Analytics.
 */
function withoutAnalytics(url, res) {
  if (isSiteHost(url) || !res || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  return new HTMLRewriter()
    .on('script[data-analytics], script[src*="cloudflareinsights.com"]', { element: (el) => el.remove() })
    .transform(res);
}
/** Endereço oficial usado em links de compartilhamento, RSS e sitemap. */
const canonical = (env, url) => (env.SITE_URL || url.origin).replace(/\/$/, '');

async function handleSite(request, env, url) {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const parts = url.pathname.split('/').filter(Boolean); // ['c', slug, 'fotos']
  const origin = canonical(env, url);
  const home = homeOf(url);

  if (parts.length === 1) return html(site.indexPage(await site.listGames(env), origin, { home }));

  const slug = decodeURIComponent(parts[1] || '');
  const game = await site.getGame(env, slug);
  if (!game || parts.length > 3 || (parts[2] && parts[2] !== 'fotos')) return html(site.notFoundPage({ home }), 404);

  const [g, posts] = await Promise.all([withLiveScore(game), site.getPosts(env, slug)]);
  if (parts[2] === 'fotos') return html(site.galleryPage(g, posts, origin, { home }));
  const [admin, labels] = await Promise.all([isLoggedIn(request, env), tags.labelsFor(env, 'game', slug, g.started_at)]);
  return html(site.gamePage(g, posts, origin, { admin, home, labels }));
}

const xmlRes = (body, type) => new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'public, max-age=600' } });

/** Páginas do site principal. Devolve null quando o caminho não é do site. */
async function handleMainSite(request, env, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const origin = canonical(env, url);
  const home = homeOf(url);

  if ((p === '/' && isSiteHost(url)) || p === '/inicio') {
    if (p === '/inicio' && isSiteHost(url)) return Response.redirect(`${url.origin}/`, 301);
    const [games, articles, cols, eps, pods] = await Promise.all([site.listGames(env, 8), blog.listPublished(env, { limit: 6 }), coluna.list(env, 4), zona.list(env, 1), podcast.list(env, { limit: 3 }).catch(() => [])]);
    const live = games.find((g) => g.status === 'live' && g.period !== 'FINAL');
    const withLive = live ? await withLiveScore(live) : null;
    return html(pages.homePage({ games: games.map((g) => (g === live ? withLive : g)), articles, origin, home, columns: cols, latestEpisode: eps[0] || null, latestPodcast: pods[0] || null, podcasts: pods, support: supportInfo(env) }));
  }

  if (p === '/blog') return html(pages.blogIndexPage({ articles: await blog.listPublished(env), origin, home }));

  const cat = p.match(/^\/blog\/categoria\/([a-z0-9-]+)$/);
  if (cat) {
    const category = blog.CATEGORIES.find((c) => blog.categorySlug(c) === cat[1]);
    if (!category) return html(site.notFoundPage({ home }), 404);
    return html(pages.blogIndexPage({ articles: await blog.listPublished(env, { category }), origin, category, home }));
  }

  const art = p.match(/^\/blog\/([a-z0-9-]+)$/);
  if (art) {
    const admin = await isLoggedIn(request, env);
    const a = await blog.getArticleBySlug(env, art[1], { includeDrafts: admin });
    if (!a) return html(site.notFoundPage({ home }), 404);
    const related = (await blog.listPublished(env, { category: a.category, limit: 4 })).filter((x) => x.id !== a.id).slice(0, 3);
    const [coverSize, labels] = await Promise.all([imageSize(env, a.cover_key), tags.labelsFor(env, 'blog', a.id, a.published_at)]);
    return html(pages.articlePage({ a, origin, admin, related, home, support: supportInfo(env), coverSize, labels }));
  }

  if (p === '/coluna') {
    const [columns, page, admin, colTags] = await Promise.all([coluna.list(env), blog.getPage(env, 'coluna'), isLoggedIn(request, env), tags.tagsOf(env, 'column')]);
    const withLabels = columns.map((c) => ({ ...c, labels: [...(colTags[String(c.id)] || []).map((t) => ({ slug: t, name: tags.topicName(t) })), { slug: String(tags.yearOf(c.published_at)), name: String(tags.yearOf(c.published_at)) }] }));
    return html(pages.columnPage({ columns: withLabels, page, origin, admin, home }));
  }

  if (p === '/zona-de-conforto') {
    const [episodes, page, admin] = await Promise.all([zona.list(env), blog.getPage(env, 'zona-de-conforto'), isLoggedIn(request, env)]);
    return html(pages.zonaPage({ page, episodes, origin, admin, home }));
  }

  if (p === '/podcast') {
    const [episodes, channel] = await Promise.all([podcast.list(env), podcast.getChannel(env)]);
    return html(pages.podcastPage({ channel, episodes, origin, feed: podcast.feedUrl(env), home }));
  }
  const pod = p.match(/^\/podcast\/([a-z0-9-]+)$/);
  if (pod) {
    const e = await podcast.getBySlug(env, pod[1]);
    if (!e) return html(site.notFoundPage({ home }), 404);
    const [channel, all] = await Promise.all([podcast.getChannel(env), podcast.list(env, { limit: 6 })]);
    const others = all.filter((o) => o.id !== e.id).slice(0, 3);
    const labels = await tags.labelsFor(env, 'podcast', e.id, e.published_at);
    return html(pages.podcastEpisodePage({ e, channel, others, origin, feed: podcast.feedUrl(env), home, labels }));
  }

  // Marcadores: assuntos (Flamengo, Botafogo, NBB) e anos.
  if (p === '/marcadores') {
    const ys = await tags.years(env);
    const topics = await Promise.all(tags.TOPICS.map(async (t) => ({ slug: t.slug, name: t.name, count: (await tags.itemsFor(env, t.slug)).length })));
    const years = await Promise.all(ys.map(async (y) => ({ year: y, count: (await tags.itemsFor(env, String(y))).length })));
    return html(pages.tagsIndexPage({ topics, years: years.filter((y) => y.count), origin, home }));
  }
  const mk = p.match(/^\/marcador\/([a-z0-9-]+)$/);
  if (mk) {
    const items = await tags.itemsFor(env, mk[1]);
    if (!items) return html(site.notFoundPage({ home }), 404);
    return html(pages.tagPage({ slug: mk[1], name: tags.isYear(mk[1]) ? mk[1] : tags.topicName(mk[1]), items, origin, home, isYear: tags.isYear(mk[1]) }));
  }

  // Resumo da noite anterior (NBB e NBA): página, texto do atalho da Siri e
  // feed do Resumo de Notícias da Alexa.
  if (p === '/resultados' || p === '/briefing.txt' || p === '/briefing.json') {
    let b;
    try { b = await briefing.get(env); } catch (err) {
      console.error('briefing', err);
      return p === '/resultados' ? html(site.notFoundPage({ home }), 503) : new Response('Resultados indisponíveis agora.', { status: 503 });
    }
    const cache = { 'Cache-Control': 'public, max-age=300' };
    if (p === '/briefing.txt') return new Response(b.text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...cache } });
    if (p === '/briefing.json') return json(briefing.flashBriefing(b, origin), 200, cache);
    return html(pages.resultsPage({ b, origin, home }));
  }

  // Página de chegada de quem vem do TikTok (link da bio e dos vídeos).
  if (p === '/tiktok') {
    const [games, articles, cols, pods] = await Promise.all([site.listGames(env, 4), blog.listPublished(env, { limit: 1 }), coluna.list(env, 3), podcast.list(env, { limit: 1 }).catch(() => [])]);
    const live = games.find((g) => g.status === 'live' && g.period !== 'FINAL');
    return html(pages.tiktokPage({ live: live ? await withLiveScore(live) : null, game: games.find((g) => g !== live) || null, article: articles[0] || null, columns: cols, podcast: pods[0] || null, origin, home }));
  }

  if (p === '/conversar') return html(pages.talkPage({ origin, home }));
  if (p === '/privacidade') return html(pages.privacyPage({ origin, home }));
  if (p === '/termos') return html(pages.termsPage({ origin, home }));
  if (p === '/apoie') return html(pages.supportPage({ support: supportInfo(env), origin, home }));

  const fixed = p.match(/^\/(sobre)$/);
  if (fixed) {
    const [page, admin, mst] = await Promise.all([blog.getPage(env, fixed[1]), isLoggedIn(request, env), mastodon.status(env).catch(() => null)]);
    // Mastodon: o endereço vem da conta conectada ao app.
    const social = mst?.connected && mst.url ? [['Mastodon', mst.url]] : [];
    return html(pages.staticPage({ page, slug: fixed[1], origin, admin, home, support: supportInfo(env), social }));
  }

  if (p === '/rss.xml') {
    return xmlRes(pages.rssFeed({ articles: await blog.listPublished(env, { limit: 30, withBody: true }), origin }), 'application/rss+xml');
  }
  if (p === '/sitemap.xml') {
    const [articles, games, podcasts] = await Promise.all([blog.listPublished(env, { limit: 1000 }), site.listGames(env, 1000), podcast.list(env).catch(() => [])]);
    return xmlRes(pages.sitemap({ articles, games, origin, podcasts }), 'application/xml');
  }
  if (p === '/.well-known/security.txt' || p === '/security.txt') {
    // RFC 9116: validade sempre 1 ano à frente, para o arquivo nunca vencer.
    const expires = new Date(Date.now() + 365 * 86400e3).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return xmlRes(`Contact: mailto:pedro.rodrigues@nasquadras.online\nExpires: ${expires}\nPreferred-Languages: pt, en\nCanonical: ${origin}/.well-known/security.txt\n`, 'text/plain');
  }
  const key = indexnow.keyFile(env, p);
  if (key) return new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (p === '/robots.txt') {
    return xmlRes(`User-agent: *\nDisallow: /api/\nDisallow: /app\nSitemap: ${origin}/sitemap.xml\n`, 'text/plain');
  }
  return null;
}

/** Atualizações da página ao vivo: posts novos (já em HTML) e o placar. */
async function handlePublicApi(request, env, url) {
  // Contador de acessos: o site.js avisa cada página de cobertura/blog aberta e cada clique numa coluna.
  // As visitas do Pedro (logado) e de robôs não contam.
  if (url.pathname === '/api/public/hit' && request.method === 'POST') {
    try {
      if (!(await isLoggedIn(request, env))) {
        const text = await request.text();
        if (text.length < 2000) await views.recordHit(env, JSON.parse(text || '{}'), request.headers.get('User-Agent') || '');
      }
    } catch { /* aviso malformado: ignora */ }
    return new Response(null, { status: 204 });
  }
  const m = url.pathname.match(/^\/api\/public\/c\/([^/]+)$/);
  if (!m || request.method !== 'GET') return fail('Rota não encontrada.', 404);
  const game = await site.getGame(env, decodeURIComponent(m[1]));
  if (!game) return fail('Cobertura não encontrada.', 404);
  const since = Number(url.searchParams.get('since')) || 0;
  const [g, posts, admin] = await Promise.all([withLiveScore(game), site.getPosts(env, game.slug, since), isLoggedIn(request, env)]);
  return json({
    board: site.boardHtml(g),
    live: g.status === 'live' && g.period !== 'FINAL',
    posts: posts.map((p) => ({ id: p.id, html: site.postHtml(p, { admin }) })),
  });
}

/**
 * Sequência de agendados: cada post sai numa execução nova do próprio Worker
 * (ligação SELF), com limite de chamadas próprio. Só a rotina usa esta rota.
 */
const INTERNAL_PATH = '/__agendados/proximo';
const chainNext = (env) => (env.SELF && env.SESSION_SECRET
  ? async () => {
    const res = await env.SELF.fetch(`https://interno${INTERNAL_PATH}`, { method: 'POST', headers: { 'x-nq-interno': env.SESSION_SECRET } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }
  : null);

async function handleChain(request, env) {
  if (request.method !== 'POST' || !env.SESSION_SECRET || !safeEqual(request.headers.get('x-nq-interno') || '', env.SESSION_SECRET)) {
    return new Response('Not found', { status: 404 });
  }
  const n = await schedule.runDue(env, { next: chainNext(env) });
  return new Response(String(n));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === INTERNAL_PATH) return await handleChain(request, env);
      if (url.pathname.startsWith('/m/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return await serveMedia(request, env, url.pathname.slice(3));
      }
      if (url.pathname.startsWith('/auth/')) return await handleAuth(request, env, url);
      // Skill da Alexa: só pedidos assinados pela Amazon.
      if (url.pathname === '/alexa' && request.method === 'POST') {
        // Registro curto de cada pedido (diagnóstico da skill; os 200 mais recentes).
        const log = (ok, info) => env.DB.prepare('INSERT INTO alexa_log (at, colo, ok, info) VALUES (?, ?, ?, ?)')
          .bind(new Date().toISOString(), request.cf?.colo || '', ok ? 1 : 0, String(info).slice(0, 1000)).run()
          .then(() => env.DB.prepare('DELETE FROM alexa_log WHERE id <= (SELECT MAX(id) - 200 FROM alexa_log)').run())
          .catch(() => {});
        let body;
        try { body = await alexa.verify(request, env); } catch (err) {
          console.warn('alexa recusado', err.message);
          await log(false, `${err?.message || err} | ${String(err?.stack || '').split('\n').slice(0, 3).join(' / ')} | headers: ${[...request.headers.keys()].join(',')}`);
          return json({ error: 'Pedido inválido.' }, 400);
        }
        try {
          const out = await alexa.handle(body, env);
          await log(true, `${body.request?.type} ${body.request?.intent?.name || ''}`);
          return json(out);
        } catch (err) {
          await log(false, `handle: ${err?.message || err}`);
          throw err;
        }
      }
      if (url.hostname === 'www.nasquadras.online') {
        return Response.redirect(`https://nasquadras.online${url.pathname}${url.search}`, 301);
      }
      // Páginas públicas abertas pelo endereço do app: quem não está logado vai
      // para o nasquadras.online (um endereço só para leitores e buscadores).
      if (!isSiteHost(url) && (request.method === 'GET' || request.method === 'HEAD') && SITE_PATHS.test(url.pathname)
        && !(await isLoggedIn(request, env))) {
        const path = url.pathname.replace(/\/+$/, '') === '/inicio' ? '/' : url.pathname;
        return Response.redirect(`${(env.SITE_URL || 'https://nasquadras.online').replace(/\/$/, '')}${path}${url.search}`, 301);
      }
      if (url.pathname === '/c' || url.pathname.startsWith('/c/')) return withoutAnalytics(url, await handleSite(request, env, url));
      // No domínio do site, o app fica no endereço próprio dele.
      if (isSiteHost(url) && url.pathname === '/app') return Response.redirect('https://app.nasquadras.online/', 302);
      if (url.pathname === '/app') return env.ASSETS.fetch(new Request(new URL('/', url), request));
      if (request.method === 'GET' && !url.pathname.startsWith('/api/')) {
        const page = await handleMainSite(request, env, url);
        if (page) return withoutAnalytics(url, page);
      }
      if (url.pathname.startsWith('/api/public/')) return await handlePublicApi(request, env, url);
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url);
      const asset = await env.ASSETS.fetch(request);
      // Markdown (Novidades) em UTF-8, para os acentos aparecerem certos.
      if (url.pathname.endsWith('.md') && asset.ok) {
        const res = new Response(asset.body, asset);
        res.headers.set('Content-Type', 'text/markdown; charset=utf-8');
        return res;
      }
      return asset;
    } catch (err) {
      console.error(err);
      return fail(err.message || 'Erro inesperado.', 502);
    }
  },

  // Rotina diária: renova o token do Threads e apaga mídia com mais de 24h.
  async scheduled(event, env, ctx) {
    // A cada minuto: publica os posts agendados que venceram.
    ctx.waitUntil(schedule.runDue(env, { next: chainNext(env) }).catch((err) => console.error('agendados', err)));
    // A cada minuto: publica o artigo do blog com hora marcada que venceu.
    ctx.waitUntil(blogschedule.runDue(env, (env.SITE_URL || 'https://nasquadras.online').replace(/\/$/, ''))
      .then((r) => r && console.log('blog agendado publicado', JSON.stringify(r)))
      .catch((err) => console.error('blog agendado', err.message)));
    // A cada hora (minuto 37): confere o feed do podcast e divulga episódio novo.
    if (podcast.configured(env) && new Date(event.scheduledTime).getUTCMinutes() === 37) {
      const origin = (env.SITE_URL || 'https://nasquadras.online').replace(/\/$/, '');
      ctx.waitUntil(podcast.sync(env)
        .then(() => podcast.announcePending(env, origin))
        .then((r) => r && console.log('podcast divulgado', JSON.stringify(r)))
        .catch((err) => console.error('podcast', err.message)));
    }
    // A cada hora (minuto 47): marcadores automáticos (Flamengo, Botafogo, NBB) dos itens novos.
    if (new Date(event.scheduledTime).getUTCMinutes() === 47) {
      ctx.waitUntil(tags.autoTagNew(env).then((r) => Object.values(r).some(Boolean) && console.log('marcadores', JSON.stringify(r))).catch((err) => console.error('marcadores', err.message)));
    }
    // A cada 10 minutos: avisa os buscadores (IndexNow) do que mudou no site.
    if (new Date(event.scheduledTime).getUTCMinutes() % 10 === 3) {
      const origin = (env.SITE_URL || 'https://nasquadras.online').replace(/\/$/, '');
      ctx.waitUntil(indexnow.run(env, origin).then((r) => r.sent && console.log('indexnow enviado', r.sent, r.status, r.via)).catch((err) => console.error('indexnow', err.message)));
    }
    // A cada 10 minutos, das 11h às 3h (Brasília): guarda os jogos do NBB do dia
    // para o resumo da manhã seguinte; às 6h05 já deixa o resumo pronto.
    {
      const t = new Date(event.scheduledTime);
      const hBrt = (t.getUTCHours() + 21) % 24;
      if (t.getUTCMinutes() % 10 === 5 && (hBrt >= 11 || hBrt < 3)) {
        ctx.waitUntil(briefing.captureNbb(env, { now: t.getTime() })
          .then((r) => r.saved && console.log('nbb guardado', JSON.stringify(r)))
          .catch((err) => console.error('nbb captura', err.message)));
      }
      if (hBrt === 6 && t.getUTCMinutes() === 5) {
        ctx.waitUntil(briefing.get(env, { now: t.getTime(), fresh: true }).catch((err) => console.error('briefing', err.message)));
      }
    }
    if (event.cron !== DAILY_CRON) return;

    ctx.waitUntil((async () => {
      try { await threads.refreshToken(env); } catch (err) { console.error('refresh threads', err); }

      // Mídia publicada no site fica guardada; o resto sai depois de 24h.
      let keep;
      try {
        const [a, b, c, d] = await Promise.all([site.referencedKeys(env), blog.referencedKeys(env), coluna.referencedKeys(env), schedule.referencedKeys(env)]);
        keep = new Set([...a, ...b, ...c, ...d]);
      } catch (err) { console.error('site keys', err); return; }
      let cursor;
      const cutoff = Date.now() - MEDIA_TTL_MS;
      do {
        const page = await env.MEDIA.list({ cursor, limit: 1000 });
        const old = page.objects.filter((o) => o.uploaded.getTime() < cutoff && !keep.has(o.key)).map((o) => o.key);
        if (old.length) await env.MEDIA.delete(old);
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    })());
  },
};
