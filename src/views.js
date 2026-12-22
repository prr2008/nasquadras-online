// Contador de acessos dos itens do site: coberturas, textos do blog e cliques nas colunas do JB.
// O navegador do leitor avisa (site.js, navigator.sendBeacon) e aqui o acesso vira +1 no D1.
// Robôs não rodam o site.js, e os que rodam costumam se identificar no User-Agent.

const BOT_UA = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly|whatsapp|telegram|discord|curl|wget|python|java\/|go-http/i;

export const VIEW_KINDS = new Set(['blog', 'game', 'column']);

async function bump(env, kind, id) {
  await env.DB.prepare(
    `INSERT INTO page_views (kind, item_id, views, imported, updated_at) VALUES (?, ?, 1, 0, ?)
     ON CONFLICT (kind, item_id) DO UPDATE SET views = views + 1, updated_at = excluded.updated_at`,
  ).bind(kind, String(id), Date.now()).run();
}

/**
 * Traduz o que o navegador mandou num item do site e soma 1.
 * { p: '/blog/slug' } ou { p: '/c/slug' } (página aberta); { col: 'https://…' } (clique numa coluna).
 * Devolve o item contado, ou null quando não é um item (ou é robô).
 */
export async function recordHit(env, data = {}, userAgent = '') {
  if (!userAgent || BOT_UA.test(userAgent)) return null;
  if (typeof data.col === 'string' && data.col.length < 600) {
    const row = await env.DB.prepare('SELECT id FROM columns WHERE url = ?').bind(data.col).first();
    if (!row) return null;
    await bump(env, 'column', row.id);
    return { kind: 'column', id: String(row.id) };
  }
  const path = typeof data.p === 'string' ? data.p : '';
  let m = path.match(/^\/blog\/([a-z0-9-]{1,200})\/?$/);
  if (m) {
    const row = await env.DB.prepare("SELECT id FROM articles WHERE slug = ? AND status = 'published'").bind(m[1]).first();
    if (!row) return null;
    await bump(env, 'blog', row.id);
    return { kind: 'blog', id: String(row.id) };
  }
  m = path.match(/^\/c\/([a-z0-9-]{1,200})\/?$/);
  if (m) {
    const row = await env.DB.prepare('SELECT slug FROM games WHERE slug = ?').bind(m[1]).first();
    if (!row) return null;
    await bump(env, 'game', row.slug);
    return { kind: 'game', id: row.slug };
  }
  return null;
}

/** { id: total } de um tipo de item (contados + estimativa importada). */
export async function viewsOf(env, kind) {
  const { results } = await env.DB.prepare('SELECT item_id, views, imported FROM page_views WHERE kind = ?').bind(kind).all();
  const out = {};
  for (const r of results || []) out[r.item_id] = { total: r.views + r.imported, counted: r.views, imported: r.imported };
  return out;
}

/** Grava a estimativa histórica (substitui a anterior; não mexe no que já foi contado). */
export async function setImported(env, kind, id, n) {
  await env.DB.prepare(
    `INSERT INTO page_views (kind, item_id, views, imported, updated_at) VALUES (?, ?, 0, ?, ?)
     ON CONFLICT (kind, item_id) DO UPDATE SET imported = excluded.imported, updated_at = excluded.updated_at`,
  ).bind(kind, String(id), Math.max(0, Math.round(n)), Date.now()).run();
}
