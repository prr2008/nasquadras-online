// Marcadores do site: assuntos (Flamengo, Botafogo, NBB) e o ano de publicação.
// Valem para os quatro tipos de item: Blog, Coberturas, Coluna JB e Podcast.
//
// - O ano (2026, 2027…) não é guardado: sai da data do item.
// - Os assuntos ficam na tabela item_tags. Cada item novo recebe sugestões
//   automáticas uma única vez (pelo título e texto); depois disso vale o que
//   for marcado no app (tabela tagged_items registra os itens já marcados).

export const TOPICS = [
  { slug: 'flamengo', name: 'Flamengo', re: /\bflamengo\b|\bfla\s?basquete\b|\bmeng[ãa]o\b|\bfla\b/i },
  { slug: 'botafogo', name: 'Botafogo', re: /\bbotafogo\b|\bfog[ãa]o\b/i },
  { slug: 'nbb', name: 'NBB', re: /\bNBB\b|novo basquete brasil/i },
];
const TOPIC = Object.fromEntries(TOPICS.map((t) => [t.slug, t]));
export const isTopic = (slug) => Boolean(TOPIC[slug]);
export const topicName = (slug) => TOPIC[slug]?.name || slug;

const TZ = 'America/Sao_Paulo';
/** Ano (no horário de Brasília) de uma data em ms. */
export const yearOf = (ms) => (ms ? Number(new Intl.DateTimeFormat('en', { timeZone: TZ, year: 'numeric' }).format(new Date(ms))) : null);
export const isYear = (slug) => /^20\d\d$/.test(String(slug));

/** Os tipos de item e onde cada um fica no banco. */
export const KINDS = {
  blog: {
    label: 'Blog', table: 'articles', id: 'id', date: 'published_at', visible: "status = 'published'",
    text: (r) => `${r.title} ${r.summary || ''} ${r.category === 'NBB' ? 'NBB' : ''} ${String(r.body_html || '').replace(/<[^>]+>/g, ' ')}`,
    url: (r) => `/blog/${r.slug}`, image: (r) => (r.cover_key ? `/m/${r.cover_key}` : null),
  },
  game: {
    label: 'Cobertura', table: 'games', id: 'slug', date: 'started_at', visible: '1 = 1',
    // Jogo vinculado à LNB (não à FIBA) é do NBB.
    text: (r) => `${r.title} ${r.home || ''} ${r.away || ''} ${r.lnb_id && !String(r.lnb_id).startsWith('fiba:') ? 'NBB' : ''}`,
    url: (r) => `/c/${r.slug}`, image: (r) => (r.cover_key ? `/m/${r.cover_key}` : null),
  },
  column: {
    label: 'Coluna JB', table: 'columns', id: 'id', date: 'published_at', visible: '1 = 1',
    text: (r) => `${r.title} ${r.summary || ''}`,
    url: (r) => r.url, image: (r) => (r.image_key ? `/m/${r.image_key}` : r.image_url || null), external: true,
  },
  podcast: {
    label: 'Podcast', table: 'podcast_episodes', id: 'id', date: 'published_at', visible: 'hidden = 0',
    text: (r) => `${r.title} ${r.summary || ''}`,
    url: (r) => `/podcast/${r.slug}`, image: (r) => r.image_url || null,
  },
};

/** Assuntos sugeridos para um item, pelo título e pelo texto. */
export function suggest(kind, row) {
  const text = KINDS[kind].text(row);
  return TOPICS.filter((t) => t.re.test(text)).map((t) => t.slug);
}

/** Assuntos guardados de vários itens de um tipo: { id: ['flamengo', …] }. */
export async function tagsOf(env, kind, ids = null) {
  const { results } = await env.DB.prepare('SELECT item_id, tag FROM item_tags WHERE kind = ?').bind(kind).all();
  const want = ids ? new Set(ids.map(String)) : null;
  const map = {};
  for (const r of results || []) {
    if (want && !want.has(r.item_id)) continue;
    (map[r.item_id] ||= []).push(r.tag);
  }
  for (const k of Object.keys(map)) map[k].sort((a, b) => TOPICS.findIndex((t) => t.slug === a) - TOPICS.findIndex((t) => t.slug === b));
  return map;
}

/** Marcadores de um item para exibir: assuntos + ano. */
export async function labelsFor(env, kind, id, dateMs) {
  const topics = (await tagsOf(env, kind, [id]))[String(id)] || [];
  const year = yearOf(dateMs);
  return [...topics.map((s) => ({ slug: s, name: topicName(s) })), ...(year ? [{ slug: String(year), name: String(year) }] : [])];
}

/** Troca os assuntos de um item (marcação feita no app). */
export async function setTags(env, kind, id, slugs = []) {
  if (!KINDS[kind]) throw new Error('Tipo de item inválido.');
  const clean = [...new Set((slugs || []).map(String).filter(isTopic))];
  const sid = String(id);
  const stmts = [
    env.DB.prepare('DELETE FROM item_tags WHERE kind = ? AND item_id = ?').bind(kind, sid),
    ...clean.map((t) => env.DB.prepare('INSERT INTO item_tags (kind, item_id, tag) VALUES (?, ?, ?)').bind(kind, sid, t)),
    env.DB.prepare('INSERT OR IGNORE INTO tagged_items (kind, item_id, at) VALUES (?, ?, ?)').bind(kind, sid, Date.now()),
  ];
  await env.DB.batch(stmts);
  return clean;
}

/**
 * Marca sozinho os itens que ainda não foram marcados (uma vez só por item).
 * Coberturas só depois de encerradas (ou 4 horas depois de começar), quando o
 * título já tem os times.
 */
export async function autoTagNew(env, { now = Date.now() } = {}) {
  const done = {};
  for (const [kind, k] of Object.entries(KINDS)) {
    const extra = kind === 'game' ? ` AND (t.status = 'ended' OR t.started_at < ${now - 4 * 3600e3})` : '';
    const { results } = await env.DB.prepare(
      `SELECT t.* FROM ${k.table} t LEFT JOIN tagged_items x ON x.kind = ? AND x.item_id = CAST(t.${k.id} AS TEXT)
       WHERE x.item_id IS NULL AND ${k.visible.replace(/\b(status|hidden)\b/g, 't.$1')}${extra}`,
    ).bind(kind).all();
    const stmts = [];
    for (const r of results || []) {
      const sid = String(r[k.id]);
      for (const t of suggest(kind, r)) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO item_tags (kind, item_id, tag) VALUES (?, ?, ?)').bind(kind, sid, t));
      stmts.push(env.DB.prepare('INSERT OR IGNORE INTO tagged_items (kind, item_id, at) VALUES (?, ?, ?)').bind(kind, sid, now));
    }
    for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
    done[kind] = (results || []).length;
  }
  return done;
}

/** Itens de um marcador (assunto ou ano), dos mais novos para os mais antigos. */
export async function itemsFor(env, slug) {
  const items = [];
  const year = isYear(slug) ? Number(slug) : null;
  if (!year && !isTopic(slug)) return null;
  const range = year ? [Date.UTC(year, 0, 1, 3), Date.UTC(year + 1, 0, 1, 3)] : null; // 1º de janeiro, 0h de Brasília
  for (const [kind, k] of Object.entries(KINDS)) {
    const sql = year
      ? `SELECT t.* FROM ${k.table} t WHERE ${k.visible.replace(/\b(status|hidden)\b/g, 't.$1')} AND t.${k.date} >= ? AND t.${k.date} < ?`
      : `SELECT t.* FROM ${k.table} t JOIN item_tags x ON x.kind = ? AND x.item_id = CAST(t.${k.id} AS TEXT) AND x.tag = ?
         WHERE ${k.visible.replace(/\b(status|hidden)\b/g, 't.$1')}`;
    const { results } = await (year ? env.DB.prepare(sql).bind(...range) : env.DB.prepare(sql).bind(kind, slug)).all();
    for (const r of results || []) {
      items.push({
        kind, label: k.label, id: String(r[k.id]), title: r.title, url: k.url(r), external: Boolean(k.external),
        image: k.image(r), pos: r.cover_pos || null, date: r[k.date], summary: r.summary || '',
      });
    }
  }
  return items.sort((a, b) => b.date - a.date);
}

/** Anos que têm itens publicados (para os links de marcadores). */
export async function years(env) {
  const set = new Set();
  for (const k of Object.values(KINDS)) {
    const { results } = await env.DB.prepare(`SELECT MIN(${k.date}) AS a, MAX(${k.date}) AS b FROM ${k.table} WHERE ${k.visible}`).all();
    const r = results?.[0];
    if (r?.a) for (let y = yearOf(r.a); y <= yearOf(r.b); y++) set.add(y);
  }
  return [...set].sort((a, b) => b - a);
}
