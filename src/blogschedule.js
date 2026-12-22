// Artigos do blog com hora marcada. O artigo continua como rascunho até o
// horário; a rotina de cada minuto publica os que venceram e, se pedido,
// divulga no Threads e no Bluesky. Um agendamento por artigo.

import * as blog from './blog.js';
import * as gdocs from './gdocs.js';
import { appendHistory } from './schedule.js';

const MAX_AHEAD_MS = 60 * 86400e3;

/** Agenda (ou muda o horário de) um rascunho. Devolve o artigo já com o agendamento. */
export async function set(env, id, { runAt, announce = false } = {}, now = Date.now()) {
  const a = await blog.getArticleById(env, id);
  if (!a) return null;
  if (a.status === 'published') throw new Error('Este artigo já está publicado.');
  const at = Number(runAt);
  if (!runAt || !Number.isFinite(at)) throw new Error('Escolha a data e a hora.');
  if (at <= now) throw new Error('Esse horário já passou.');
  if (at > now + MAX_AHEAD_MS) throw new Error('Agende para no máximo 60 dias à frente.');
  // Só grava se ainda for rascunho (a rotina pode publicar neste instante).
  await env.DB.prepare(
    `INSERT INTO article_schedule (article_id, run_at, announce, updated_at)
     SELECT id, ?, ?, ? FROM articles WHERE id = ? AND status = 'draft'
     ON CONFLICT(article_id) DO UPDATE SET run_at = excluded.run_at, announce = excluded.announce, updated_at = excluded.updated_at`,
  ).bind(at, announce ? 1 : 0, now, id).run();
  return blog.getArticleById(env, id);
}

/** Cancela: o artigo segue como rascunho. */
export async function cancel(env, id) {
  if (!(await blog.getArticleById(env, id))) return null;
  await env.DB.prepare('DELETE FROM article_schedule WHERE article_id = ?').bind(id).run();
  return blog.getArticleById(env, id);
}

/**
 * Publica o próximo artigo que venceu (um por execução). Publicar e tirar o
 * agendamento acontecem juntos no banco: ou os dois, ou nenhum. Se a divulgação
 * falhar, o artigo continua no ar e o aviso vai para "Últimos posts".
 */
export async function runDue(env, origin, { now = Date.now(), announce = gdocs.announce } = {}) {
  const due = await env.DB.prepare(
    'SELECT article_id, run_at, announce FROM article_schedule WHERE run_at <= ? ORDER BY run_at ASC LIMIT 1',
  ).bind(now).first();
  if (!due) return null;
  const [pub] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE articles SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ?
       WHERE id = ? AND status = 'draft'
         AND EXISTS (SELECT 1 FROM article_schedule WHERE article_id = ? AND run_at = ?)`,
    ).bind(due.run_at, now, due.article_id, due.article_id, due.run_at),
    env.DB.prepare('DELETE FROM article_schedule WHERE article_id = ? AND run_at = ?').bind(due.article_id, due.run_at),
  ]);
  if (!pub.meta.changes) return null; // cancelado, remarcado ou publicado à mão neste instante

  const a = await blog.getArticleById(env, due.article_id);
  const url = `${origin}/blog/${a.slug}`;
  let r = null;
  if (due.announce) {
    try { r = await announce(env, `📝 Novo no blog: ${a.title}\n\n${url}`); } catch (err) { r = { threads: { error: err.message }, bluesky: { error: err.message } }; }
  }
  const failed = r ? [['threads', 'Threads'], ['bluesky', 'Bluesky']].filter(([k]) => r[k]?.error).map(([, n]) => n) : [];
  const link = (v) => (typeof v === 'string' ? v : null);
  await appendHistory(env, {
    text: `⏰ Blog: ${a.title}${failed.length ? ` (não divulgado no ${failed.join(' e no ')})` : ''}`.slice(0, 200),
    threads: link(r?.threads), bluesky: link(r?.bluesky), mastodon: null, site: url, x: null,
  }).catch((err) => console.error('blog agendado: histórico', err.message));
  return { id: a.id, slug: a.slug, announced: r, failed };
}
