// Páginas do site principal: Início, Blog, artigo, categoria, páginas fixas, RSS e sitemap.

import { layout, esc, fmtDate, PERIOD_LABEL, SOCIAL, SUBSTACK, BOOKING, shareBar, tagChips, authorLine, AVATAR_BIG, coverStyle } from './site.js';
import { CATEGORIES, PAGES, categorySlug, excerpt, readingMinutes, wrapTables } from './blog.js';
import { episodeLabel } from './zona.js';
import { episodeTag, fmtDuration } from './podcast.js';

const TZ = 'America/Sao_Paulo';
const shortDate = (ms) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms)).replace('.', '');
const coverUrl = (origin, key) => (key ? `${origin}/m/${key}` : '');

function articleCard(a) {
  return `<a class="card article-card" href="/blog/${esc(a.slug)}">
    ${a.cover_key ? `<img loading="lazy" src="/m/${esc(a.cover_key)}" alt="">` : '<div class="card-ph" aria-hidden="true"></div>'}
    <div class="card-body">
      <span class="card-date"><span class="cat">${esc(a.category)}</span> · ${shortDate(a.published_at)}</span>
      <strong>${esc(a.title)}</strong>
      <span class="card-excerpt">${esc(excerpt(a, 140))}</span>
    </div>
  </a>`;
}

function coverageCard(g) {
  const live = g.status === 'live' && g.period !== 'FINAL';
  const score = g.home ? `${esc(g.home)} <b>${g.home_score ?? 0}</b> x <b>${g.away_score ?? 0}</b> ${esc(g.away)}` : esc(g.title);
  return `<a class="card" href="/c/${esc(g.slug)}">
    ${g.cover_key ? `<img loading="lazy" src="/m/${esc(g.cover_key)}" alt=""${coverStyle(g.cover_pos)}>` : '<div class="card-ph" aria-hidden="true"></div>'}
    <div class="card-body">
      <span class="card-date">${shortDate(g.started_at)}${live ? ' · <span class="live-dot">ao vivo</span>' : ''}</span>
      <strong>${esc(g.title)}</strong>
      <span class="card-score">${score}</span>
    </div>
  </a>`;
}

const categoryNav = (active = '') => `<nav class="tabs cats" aria-label="Categorias">
  <a href="/blog"${active ? '' : ' class="on"'}>Todos</a>
  ${CATEGORIES.map((c) => `<a href="/blog/categoria/${categorySlug(c)}"${c === active ? ' class="on"' : ''}>${esc(c)}</a>`).join('')}
</nav>`;

// ---------- Início ----------

// ---------- Destaques do Início: coberturas e coluna ----------

function featureCoverage(games) {
  const [main, ...rest] = games;
  const head = '<header class="block-head"><h2>Coberturas</h2><a href="/c">Ver todas →</a></header>';
  if (!main) return `<section class="feature">${head}<p class="empty">As coberturas ao vivo vão aparecer aqui.</p></section>`;
  const score = (g) => (g.home ? `${esc(g.home)} <b>${g.home_score ?? 0}</b> x <b>${g.away_score ?? 0}</b> ${esc(g.away)}` : '');
  const status = main.status === 'live' && main.period !== 'FINAL' ? '<span class="live-pill">Ao vivo</span>' : (main.period === 'FINAL' || main.status === 'ended') ? '<span class="tag">Final</span>' : '';
  return `<section class="feature">
    ${head}
    <a class="feature-main" href="/c/${esc(main.slug)}">
      ${main.cover_key ? `<img src="/m/${esc(main.cover_key)}" alt="" loading="lazy"${coverStyle(main.cover_pos)}>` : '<div class="card-ph feature-ph" aria-hidden="true"><span class="ball"></span></div>'}
      <div class="feature-body">
        <span class="card-date">${shortDate(main.started_at)} ${status}</span>
        <strong>${esc(main.title)}</strong>
        ${main.home ? `<span class="feature-score">${score(main)}</span>` : ''}
        <span class="column-cta">${main.n_posts ? `${main.n_posts} posts · ` : ''}Ver a cobertura →</span>
      </div>
    </a>
    ${rest.length ? `<ul class="feature-list">${rest.map((g) => `<li><a href="/c/${esc(g.slug)}"><span class="card-date">${shortDate(g.started_at)}</span><span>${esc(g.title)}</span>${g.home ? `<span class="card-score">${score(g)}</span>` : ''}</a></li>`).join('')}</ul>` : ''}
  </section>`;
}

function featureColumn(columns) {
  const [main, ...rest] = columns;
  const head = '<header class="block-head"><h2>Coluna Nas Quadras</h2><a href="/coluna">Ver todas →</a></header>';
  if (!main) return `<section class="feature">${head}<p class="empty">Toda semana no Jornal do Brasil.</p></section>`;
  const img = main.image_key ? `/m/${esc(main.image_key)}` : (main.image_url ? esc(main.image_url) : '');
  return `<section class="feature">
    ${head}
    <a class="feature-main" href="${esc(main.url)}" target="_blank" rel="noopener">
      ${img ? `<img src="${img}" alt="" loading="lazy">` : '<div class="card-ph feature-ph" aria-hidden="true"></div>'}
      <div class="feature-body">
        <span class="card-date">${esc(main.source)} · ${shortDate(main.published_at)}</span>
        <strong>${esc(main.title)}</strong>
        ${main.summary ? `<span class="card-excerpt">${esc(main.summary)}</span>` : ''}
        <span class="column-cta">Ler no ${esc(main.source)} ↗</span>
      </div>
    </a>
    ${rest.length ? `<ul class="feature-list">${rest.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener"><span class="card-date">${shortDate(c.published_at)}</span><span>${esc(c.title)}</span></a></li>`).join('')}</ul>` : ''}
  </section>`;
}

// ---------- Capa do Início: os itens mais recentes do site ----------

/** Junta coberturas, colunas, textos do blog e episódios do podcast numa lista só,
 *  do mais recente para o mais antigo. A cobertura ao vivo fica de fora (tem o próprio destaque). */
export function latestItems({ games = [], columns = [], articles = [], podcasts = [], skip = null, limit = 4 }) {
  const score = (g) => (g.home ? `${esc(g.home)} <b>${g.home_score ?? 0}</b> x <b>${g.away_score ?? 0}</b> ${esc(g.away)}` : '');
  const items = [
    ...games.filter((g) => g && g !== skip).map((g) => ({
      kind: 'Cobertura', date: g.started_at, title: g.title, href: `/c/${g.slug}`,
      img: g.cover_key ? `/m/${g.cover_key}` : '', pos: g.cover_pos || null, score: score(g),
      cta: `${g.n_posts ? `${g.n_posts} posts · ` : ''}Ver a cobertura →`,
    })),
    ...columns.map((c) => ({
      kind: 'Coluna', date: c.published_at, title: c.title, href: c.url, external: true,
      img: c.image_key ? `/m/${c.image_key}` : c.image_url || '', excerpt: c.summary || '',
      cta: `Ler no ${c.source || 'Jornal do Brasil'} ↗`,
    })),
    ...articles.map((a) => ({
      kind: a.category ? `Blog · ${a.category}` : 'Blog', date: a.published_at, title: a.title, href: `/blog/${a.slug}`,
      img: a.cover_key ? `/m/${a.cover_key}` : '', excerpt: excerpt(a, 180), cta: 'Ler o texto →',
    })),
    ...podcasts.map((e) => ({
      kind: 'Podcast', date: e.published_at, title: e.title, href: `/podcast/${e.slug}`,
      img: e.image_url || '', excerpt: e.summary || '', cta: 'Ouvir o episódio →',
    })),
  ].filter((i) => i.date && i.title);
  return items.sort((a, b) => b.date - a.date).slice(0, limit);
}

function coverLink(i, cls, body) {
  const ext = i.external ? ' target="_blank" rel="noopener"' : '';
  return `<a class="${cls}" href="${esc(i.href)}"${ext}>${body}</a>`;
}

function coverSection(items) {
  if (!items.length) return '';
  const [main, ...rest] = items;
  const img = (i, eager) => (i.img ? `<img src="${esc(i.img)}" alt=""${eager ? ' fetchpriority="high"' : ' loading="lazy"'}${coverStyle(i.pos)}>` : '<div class="card-ph cover-ph" aria-hidden="true"><span class="ball"></span></div>');
  const meta = (i) => `<span class="card-date"><span class="cover-kind">${esc(i.kind)}</span> · ${shortDate(i.date)}</span>`;
  const mainCard = coverLink(main, 'cover-main', `${img(main, true)}
      <div class="cover-body">
        ${meta(main)}
        <strong>${esc(main.title)}</strong>
        ${main.score ? `<span class="feature-score">${main.score}</span>` : ''}
        ${main.excerpt ? `<span class="card-excerpt">${esc(main.excerpt)}</span>` : ''}
        <span class="column-cta">${esc(main.cta)}</span>
      </div>`);
  const side = rest.map((i) => coverLink(i, 'cover-item', `${img(i, false)}
        <div class="cover-item-body">${meta(i)}<strong>${esc(i.title)}</strong>${i.score ? `<span class="card-score">${i.score}</span>` : ''}</div>`)).join('');
  return `<section class="cover" aria-label="Mais recentes">
      ${mainCard}
      ${side ? `<div class="cover-side">${side}</div>` : ''}
    </section>`;
}

/** Faixa da cobertura que está no ar (Início e página do TikTok). */
function liveHero(live) {
  return live ? `<section class="live-hero">
      <a href="/c/${esc(live.slug)}" class="live-hero-link">
        <span class="live-pill">Ao vivo agora</span>
        <strong>${esc(live.title)}</strong>
        ${live.home ? `<span class="hero-score">${esc(live.home)} <b>${live.home_score ?? 0}</b> x <b>${live.away_score ?? 0}</b> ${esc(live.away)} · ${esc(PERIOD_LABEL[live.period] || '')}</span>` : ''}
        <span class="hero-cta">Acompanhar a cobertura →</span>
      </a>
    </section>` : '';
}

export function homePage({ games, articles, origin, home = '/', columns = [], latestEpisode = null, support = null, latestPodcast = null, podcasts = null }) {
  const live = games.find((g) => g.status === 'live' && g.period !== 'FINAL');
  const liveBlock = liveHero(live);

  const coverages = games.filter((g) => g !== live).slice(0, 4);
  const cover = coverSection(latestItems({ games, columns, articles, podcasts: podcasts || (latestPodcast ? [latestPodcast] : []), skip: live }));
  return layout({
    title: 'Nas Quadras · Basquete por Pedro Rodrigues',
    description: 'Coberturas ao vivo, análises e a coluna Nas Quadras: basquete brasileiro e NBA por Pedro Rodrigues.',
    url: `${origin}/`,
    type: 'website',
    nav: 'inicio',
    home,
    body: `<section class="intro">
        <h1 class="page-title">Nas Quadras</h1>
        <p class="lede">Basquete brasileiro e NBA por <strong>Pedro Rodrigues</strong>: coberturas ao vivo, análises e a coluna no Jornal do Brasil.</p>
      </section>
      ${liveBlock}
      ${cover}
      <div class="features">
        ${featureCoverage(coverages)}
        ${featureColumn(columns)}
      </div>
      <div class="home-grid">
      <div class="home-main">
      <section class="home-block">
        <header class="block-head"><h2>Do blog</h2><a href="/blog">Ver todos →</a></header>
        ${articles.length ? `<div class="cards">${articles.slice(0, 6).map(articleCard).join('')}</div>` : '<p class="empty">Os primeiros textos estão a caminho.</p>'}
      </section>
      </div>
      <aside class="home-side">
      <section class="home-block promo">
        <a class="promo-card" href="${latestPodcast ? `/podcast/${esc(latestPodcast.slug)}` : '/podcast'}"><strong>Podcast</strong><span>${latestPodcast ? `Episódio mais recente: ${esc(latestPodcast.title)}` : 'A Temporada, no Spotify'}</span></a>
        <a class="promo-card" href="/zona-de-conforto"><strong>Zona de Conforto</strong><span>${latestEpisode ? `Playlist mais recente: ${esc(episodeLabel(latestEpisode))}` : 'Música, cultura e esporte'}</span></a>
      </section>
      ${newsletterBox()}
      ${supportBox(support)}
      <section class="home-block follow">
        <h2>Siga</h2>
        <ul>
          ${SOCIAL.map(([n, u]) => `<li><a href="${u}" rel="me noopener" target="_blank">${n}</a></li>`).join('')}
          <li><a href="https://www.jb.com.br/esportes/nas-quadras" rel="noopener" target="_blank">Coluna no JB</a></li>
        </ul>
      </section>
      </aside>
      </div>`,
  });
}

// ---------- Blog ----------

export function blogIndexPage({ articles, origin, category = '', home = '/' }) {
  const title = category ? `${category} · Blog` : 'Blog';
  return layout({
    title: `${title} · Nas Quadras`,
    description: category ? `Textos sobre ${category} no blog Nas Quadras.` : 'Análises e textos de Pedro Rodrigues sobre basquete.',
    url: category ? `${origin}/blog/categoria/${categorySlug(category)}` : `${origin}/blog`,
    type: 'website',
    nav: 'blog',
    home,
    body: `<h1 class="page-title">${esc(title)}</h1>
      ${categoryNav(category)}
      ${articles.length ? `<div class="cards">${articles.map(articleCard).join('')}</div>` : '<p class="empty">Nenhum texto publicado aqui ainda.</p>'}`,
  });
}

/** Scripts do X e do Instagram, só nas páginas que têm posts deles incorporados. */
function socialScripts(html) {
  const out = [];
  if (/class="twitter-tweet"/.test(html)) out.push('<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>');
  if (/class="instagram-media"/.test(html)) out.push('<script async src="https://www.instagram.com/embed.js"></script>');
  return out.join('');
}

/** Caixa de inscrição na newsletter (formulário oficial do Substack). */
export function newsletterBox({ title = 'Newsletter', text = 'Receba os textos, as coberturas e as playlists do Zona de Conforto no seu e-mail. É de graça.' } = {}) {
  return `<section class="home-block newsletter" id="newsletter">
    <h2>${esc(title)}</h2>
    <p>${esc(text)}</p>
    <iframe src="${SUBSTACK}/embed" title="Inscrição na newsletter de Pedro Rodrigues no Substack" loading="lazy" scrolling="no" frameborder="0"></iframe>
    <a class="newsletter-link" href="${SUBSTACK}" target="_blank" rel="noopener">Ver as edições no Substack ↗</a>
  </section>`;
}

/** Caixa "Apoie": Ko-fi e Pix (QR Code + copia e cola). Some quando nada está configurado. */
export function supportBox(support, { title = 'Apoie o Nas Quadras', text = 'O site é independente e sem anúncios. Se o trabalho te ajuda a acompanhar o basquete, você pode contribuir com qualquer valor.' } = {}) {
  if (!support || (!support.kofi && !support.pix)) return '';
  const { kofi, pix } = support;
  return `<section class="home-block support" id="apoie">
    <h2>${esc(title)}</h2>
    <p>${esc(text)}</p>
    <div class="support-ways">
      ${pix ? `<div class="pix">
        <div class="pix-qr" role="img" aria-label="QR Code do Pix">${pix.svg}</div>
        <div class="pix-info">
          <strong>Pix</strong>
          <span>Aponte a câmera do app do banco para o QR Code ou copie o código.</span>
          <button type="button" class="pix-copy" data-copy="${esc(pix.code)}">Copiar código Pix</button>
          <small>Chave: <span class="pix-key">${esc(pix.key)}</span></small>
        </div>
      </div>` : ''}
      ${kofi ? `<a class="kofi-btn" href="${esc(kofi)}" target="_blank" rel="noopener">☕ Pague um café no Ko-fi</a>` : ''}
    </div>
  </section>`;
}

/** Página /apoie (endereço curto para divulgar). */
export function supportPage({ support, origin, home = '/' }) {
  return layout({
    title: 'Apoie · Nas Quadras',
    description: 'Apoie o Nas Quadras com um Pix ou pelo Ko-fi.',
    url: `${origin}/apoie`,
    type: 'website',
    nav: 'apoie',
    home,
    body: `<article class="article"><h1 class="article-title">Apoie</h1></article>
    ${supportBox(support, { title: 'Pix ou Ko-fi' }) || '<p class="empty">Em breve.</p>'}
    ${newsletterBox({ title: 'Ou assine a newsletter' })}`,
  });
}

const LEGAL_UPDATED = '7 de dezembro de 2026';
const CONTACT = 'pedro.rodrigues@nasquadras.online';

function legalPage({ origin, home, path, title, description, html: content }) {
  return layout({
    title: `${title} · Nas Quadras`,
    description,
    url: `${origin}${path}`,
    type: 'website',
    home,
    body: `<article class="article legal">
      <h1 class="article-title">${title}</h1>
      <p class="meta">Atualizado em ${LEGAL_UPDATED}</p>
      ${content}
    </article>`,
  });
}

/** Página /privacidade: o que o site, o app e os assistentes de voz coletam (quase nada). */
export function privacyPage({ origin, home = '/' }) {
  return legalPage({
    origin, home, path: '/privacidade', title: 'Política de privacidade',
    description: 'Como o Nas Quadras trata dados pessoais no site, no app e nos assistentes de voz (Alexa e Siri).',
    html: `
      <p>O Nas Quadras (nasquadras.online) é o site de basquete do jornalista Pedro Rodrigues, responsável por este site e por esta política. Esta página explica, em linguagem simples, que dados pessoais circulam quando você usa o site, a skill do Nas Quadras na Alexa ou o atalho do Nas Quadras na Siri, de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, LGPD).</p>

      <h2>Resumo</h2>
      <ul>
        <li>O Nas Quadras não pede cadastro, não vende dados e não usa cookies de publicidade.</li>
        <li>Para saber quantas pessoas leem o site e o que mais interessa, usamos o Cloudflare Web Analytics (sem cookies) e o Google Analytics (com cookies de medição). Nenhum dos dois é usado para publicidade.</li>
        <li>A skill da Alexa e o atalho da Siri só leem resultados e notícias. Não pedem nem guardam seu nome, e-mail, localização ou gravações de voz.</li>
      </ul>

      <h2>Site nasquadras.online</h2>
      <ul>
        <li><strong>Medição de audiência:</strong> usamos duas ferramentas. O <strong>Cloudflare Web Analytics</strong> conta visitas e páginas vistas sem cookies e sem montar perfil do visitante. O <strong>Google Analytics 4</strong> usa cookies de medição (como <code>_ga</code>) para contar visitantes, entender de onde vêm (redes sociais, buscas, links) e quais textos são mais lidos. Desligamos os recursos de publicidade e de perfis do Google (Google Signals e personalização de anúncios), e o Google Analytics não guarda o endereço IP completo. Vemos apenas números agregados, como total de visitas, páginas mais lidas, origem, país e tipo de aparelho. Os dados do Google Analytics ficam com o Google, conforme a <a href="https://policies.google.com/privacy?hl=pt-BR" target="_blank" rel="noopener">política de privacidade do Google</a>.</li>
        <li><strong>Como recusar a medição do Google:</strong> você pode bloquear ou apagar os cookies no seu navegador, usar a navegação privada ou instalar o <a href="https://tools.google.com/dlpage/gaoptout?hl=pt-BR" target="_blank" rel="noopener">complemento de desativação do Google Analytics</a>. O site continua funcionando normalmente.</li>
        <li><strong>Hospedagem e segurança:</strong> o site roda na Cloudflare, que processa dados técnicos de cada acesso, como endereço IP e navegador, para entregar as páginas e bloquear ataques e robôs. Esses dados ficam com a Cloudflare, conforme a política dela, e não são usados pelo Nas Quadras para identificar leitores.</li>
        <li><strong>Conteúdo de terceiros:</strong> algumas páginas mostram conteúdos de outros serviços, como o formulário da newsletter (Substack), a agenda de horários (Google Agenda), playlists e episódios (Spotify) e vídeos (YouTube, em modo de privacidade reforçada). Ao interagir com eles, valem as políticas de privacidade de cada serviço.</li>
        <li><strong>Apoio:</strong> o Pix e o Ko-fi são processados pelo seu banco e pelo Ko-fi. O Nas Quadras recebe apenas o que essas plataformas informam sobre a contribuição, como o nome de quem enviou.</li>
        <li><strong>Contato:</strong> se você escrever para o Nas Quadras ou marcar uma conversa, seu nome e e-mail serão usados só para responder ou para a conversa combinada.</li>
      </ul>

      <h2>App de cobertura (app.nasquadras.online)</h2>
      <p>O app é uma ferramenta de trabalho de uso exclusivo do Pedro Rodrigues. O acesso exige senha, e o único cookie usado é o de sessão do próprio Pedro. Leitores não usam o app nem têm dados guardados nele.</p>

      <h2>Alexa e Siri</h2>
      <ul>
        <li><strong>Skill do Nas Quadras na Alexa:</strong> responde com resultados de jogos e notícias de basquete. A skill não pede vinculação de conta, não coleta nome, e-mail, telefone ou localização e não guarda o que você fala. Para responder, a Amazon envia ao Nas Quadras apenas o pedido (por exemplo, "resultados de ontem") com identificadores técnicos anônimos da sessão, que não são guardados depois da resposta. As gravações de voz e o histórico ficam com a Amazon e podem ser gerenciados por você no app Alexa, conforme a política de privacidade da Amazon.</li>
        <li><strong>Atalho do Nas Quadras na Siri:</strong> o atalho roda no seu iPhone e só baixa o texto público do resumo em nasquadras.online. Nenhum dado seu é enviado ao Nas Quadras além do acesso técnico à página.</li>
      </ul>

      <h2>Compartilhamento</h2>
      <p>O Nas Quadras não vende, aluga nem compartilha dados pessoais. Os únicos terceiros envolvidos são os serviços citados acima, que operam o site, medem a audiência (Cloudflare e Google) e exibem os conteúdos incorporados.</p>

      <h2>Seus direitos</h2>
      <p>Pela LGPD, você pode pedir confirmação, acesso, correção ou exclusão de dados pessoais seus que estejam com o Nas Quadras, como um e-mail que você tenha enviado. Basta escrever para <a href="mailto:${CONTACT}">${CONTACT}</a>. Respondemos em até 15 dias.</p>

      <h2>Crianças</h2>
      <p>O conteúdo é jornalístico e de interesse geral. O Nas Quadras não coleta intencionalmente dados de crianças.</p>

      <h2>Mudanças nesta política</h2>
      <p>Se algo mudar, esta página será atualizada, e a data no topo indica a última revisão.</p>

      <h2>Contato</h2>
      <p>Pedro Rodrigues, Nas Quadras · <a href="mailto:${CONTACT}">${CONTACT}</a></p>`,
  });
}

/** Página /termos: termos de uso do site, da skill da Alexa e do atalho da Siri. */
export function termsPage({ origin, home = '/' }) {
  return legalPage({
    origin, home, path: '/termos', title: 'Termos de uso',
    description: 'Regras de uso do site Nas Quadras, da skill da Alexa e do atalho da Siri.',
    html: `
      <p>Ao usar o site nasquadras.online, a skill do Nas Quadras na Alexa ou o atalho do Nas Quadras na Siri, você concorda com estes termos.</p>

      <h2>O que é o Nas Quadras</h2>
      <p>Um projeto jornalístico independente do jornalista Pedro Rodrigues sobre basquete: coberturas ao vivo, coluna, blog, podcast e resumos de resultados, como os do NBB e da NBA.</p>

      <h2>Resultados e estatísticas</h2>
      <ul>
        <li>Os placares e estatísticas vêm de fontes públicas das ligas e de serviços de dados esportivos e são usados com finalidade exclusivamente jornalística, com crédito à fonte. Os dados do NBB são da Liga Nacional de Basquete (LNB).</li>
        <li>Fazemos o possível para que os resultados estejam corretos e atualizados, mas eles podem conter atrasos ou erros das fontes. Os resultados oficiais são os publicados pelas próprias ligas.</li>
        <li>Os conteúdos não devem ser usados para apostas, e o Nas Quadras não se responsabiliza por decisões tomadas com base neles.</li>
      </ul>

      <h2>Marcas</h2>
      <p>NBA, NBB, LNB, FIBA e os nomes e marcas de times pertencem aos seus titulares e são citados apenas como informação jornalística. O Nas Quadras não é afiliado a essas organizações nem endossado por elas.</p>

      <h2>Direitos autorais</h2>
      <p>Textos, áudios e fotos do Nas Quadras são de Pedro Rodrigues, salvo indicação em contrário. Você pode compartilhar links e citar trechos com crédito e link para a fonte. Para reproduzir conteúdo completo, peça autorização.</p>

      <h2>Alexa e Siri</h2>
      <p>A skill e o atalho são gratuitos e podem mudar, ficar fora do ar ou ser encerrados sem aviso, inclusive por mudanças nas plataformas da Amazon e da Apple. O uso da Alexa segue também os termos da Amazon, e o da Siri, os termos da Apple.</p>

      <h2>Links e serviços de terceiros</h2>
      <p>O site tem links e conteúdos de outros serviços, como Substack, Spotify, YouTube, Google Agenda e Ko-fi, que seguem seus próprios termos.</p>

      <h2>Privacidade</h2>
      <p>Veja a <a href="/privacidade">política de privacidade</a>.</p>

      <h2>Contato</h2>
      <p>Pedro Rodrigues, Nas Quadras · <a href="mailto:${CONTACT}">${CONTACT}</a></p>`,
  });
}

/** Página /resultados: resultados da noite anterior (NBB e NBA), o mesmo resumo da Alexa e da Siri. */
export function resultsPage({ b, origin, home = '/' }) {
  const score = (g) => {
    const homeWon = g.homeScore >= g.awayScore;
    const row = (name, pts, won) => `<div class="rs-team${won ? ' won' : ''}"><span>${esc(name)}</span><b>${pts}</b></div>`;
    const note = [g.overtime ? 'Prorrogação' : '', !g.final ? 'Em andamento' : '', g.top?.name ? `Cestinha: ${esc(g.top.name)}, ${g.top.pts} pts` : ''].filter(Boolean).join(' · ');
    return `<li class="rs-game">${row(g.away, g.awayScore, g.final && !homeWon)}${row(g.home, g.homeScore, g.final && homeWon)}${note ? `<p class="rs-note">${note}</p>` : ''}</li>`;
  };
  const block = (label, games, none) => `<section class="rs-league"><h2>${label}</h2>${games.length ? `<ul class="rs-list">${games.map(score).join('')}</ul>` : `<p class="rs-empty">${none}</p>`}</section>`;
  const [y, m, d] = b.date.split('-');
  return layout({
    title: `Resultados de ${d}/${m} · Nas Quadras`,
    description: `Resultados do NBB e da NBA de ${d}/${m}/${y}, com os cestinhas de cada jogo.`,
    url: `${origin}/resultados`,
    type: 'website',
    home,
    body: `<article class="article results">
      <h1 class="article-title">Resultados da noite</h1>
      <p class="lede">NBB e NBA de ${esc(b.title.replace(/^Nas Quadras: resultados de /, ''))}. Visitante em cima, mandante embaixo.</p>
      ${block('NBB', b.nbb, 'Sem jogos do NBB.')}
      ${block('NBA', b.nba, 'Sem jogos da NBA.')}
      <p class="rs-credit">Dados: LNB e ESPN. Também na Alexa ("Alexa, abre Nas Quadras") e no atalho da Siri.</p>
    </article>`,
  });
}

/** Página /tiktok: chegada de quem vem dos vídeos. A coluna do JB vem primeiro. */
export function tiktokPage({ live = null, game = null, article = null, columns = [], podcast = null, origin, home = '/' }) {
  const link = (href, title, text, external = false) => `<a class="promo-card" href="${esc(href)}"${external ? ' target="_blank" rel="noopener"' : ''}><strong>${esc(title)}</strong><span>${esc(text)}</span></a>`;
  return layout({
    title: 'Veio do TikTok? · Nas Quadras',
    description: 'A coluna Nas Quadras no Jornal do Brasil, as coberturas ao vivo e o podcast de basquete de Pedro Rodrigues.',
    image: columns[0]?.image_key ? coverUrl(origin, columns[0].image_key) : columns[0]?.image_url || '',
    url: `${origin}/tiktok`,
    type: 'website',
    nav: '',
    home,
    head: '<meta name="robots" content="noindex, follow">',
    body: `<div class="landing">
      <section class="intro">
        <h1 class="page-title">Veio do TikTok?</h1>
        <p class="lede">O vídeo é só o começo. Leia a coluna, acompanhe os jogos do NBB e ouça o podcast.</p>
      </section>
      ${liveHero(live)}
      ${featureColumn(columns)}
      <section class="home-block promo landing-links" aria-label="Mais do Nas Quadras">
        ${game ? link(`/c/${game.slug}`, 'Coberturas', `Mais recente: ${game.title}`) : link('/c', 'Coberturas', 'Os jogos do NBB, lance a lance')}
        ${podcast ? link(`/podcast/${podcast.slug}`, 'Podcast', `Episódio mais recente: ${podcast.title}`) : link('/podcast', 'Podcast', 'NBA e NBB, dentro e fora da quadra')}
        ${article ? link(`/blog/${article.slug}`, 'Blog', article.title) : ''}
        ${link('https://www.youtube.com/@prr2008', 'Entrevistas', 'Mais conversas com jogadores e técnicos no YouTube ↗', true)}
      </section>
      ${newsletterBox()}
    </div>`,
  });
}

/** Página /conversar: horários livres da agenda pública do Google. */
export function talkPage({ origin, home = '/' }) {
  return layout({
    title: 'Vamos conversar · Nas Quadras',
    description: 'Entrevista, pauta, podcast ou projeto: escolha um horário livre na agenda de Pedro Rodrigues.',
    url: `${origin}/conversar`,
    type: 'website',
    nav: 'conversar',
    home,
    body: `<article class="article">
      <h1 class="article-title">Vamos conversar</h1>
      <p class="lede">Entrevista, pauta, convite para podcast ou um projeto: escolha um horário livre na agenda abaixo e a conversa já fica marcada.</p>
    </article>
    <section class="booking">
      <iframe src="${BOOKING.embed}" title="Agenda de horários de Pedro Rodrigues" loading="lazy" frameborder="0"></iframe>
      <a class="booking-link" href="${BOOKING.link}" target="_blank" rel="noopener">Abrir a agenda em outra janela ↗</a>
    </section>`,
  });
}

export function articlePage({ a, origin, admin = false, related = [], home = '/', support = null, coverSize = null, labels = [] }) {
  const draft = a.status !== 'published';
  const when = a.published_at ? fmtDate(a.published_at) : 'Rascunho';
  const updated = a.published_at && a.updated_at - a.published_at > 60 * 60 * 1000
    ? ` · atualizado em ${shortDate(a.updated_at)}` : '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: a.title,
    description: excerpt(a),
    datePublished: a.published_at ? new Date(a.published_at).toISOString() : undefined,
    dateModified: new Date(a.updated_at).toISOString(),
    author: { '@type': 'Person', name: 'Pedro Rodrigues', url: `${origin}/sobre`, image: `${origin}${AVATAR_BIG}` },
    image: a.cover_key ? coverUrl(origin, a.cover_key) : undefined,
    mainEntityOfPage: `${origin}/blog/${a.slug}`,
  };
  return layout({
    title: `${a.title} · Nas Quadras`,
    description: excerpt(a),
    image: coverUrl(origin, a.cover_key),
    url: `${origin}/blog/${a.slug}`,
    nav: 'blog',
    home,
    head: `${draft ? '<meta name="robots" content="noindex">' : ''}<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
    body: `<article class="article">
      ${draft ? '<p class="draft-banner">Pré-visualização de rascunho — só você está vendo esta página.</p>' : ''}
      <p class="crumbs"><a href="/blog">Blog</a> · <a href="/blog/categoria/${categorySlug(a.category)}">${esc(a.category)}</a></p>
      <h1 class="article-title">${esc(a.title)}</h1>
      ${a.summary ? `<p class="lede">${esc(a.summary)}</p>` : ''}
      ${authorLine('Por', ` · ${esc(when)}${updated} · ${readingMinutes(a.body_html)} min de leitura`)}
      ${a.cover_key ? `<img class="article-cover" src="/m/${esc(a.cover_key)}" alt=""${coverSize ? ` width="${coverSize.width}" height="${coverSize.height}"` : ''} fetchpriority="high">` : ''}
      ${draft ? '' : shareBar({ url: `${origin}/blog/${a.slug}`, title: a.title, text: a.summary || excerpt(a) })}
      <div class="article-body prose">${wrapTables(a.body_html)}</div>
      ${draft ? '' : shareBar({ url: `${origin}/blog/${a.slug}`, title: a.title, text: a.summary || excerpt(a) })}
      ${draft ? '' : tagChips(labels)}
      ${admin ? `<p class="admin-note"><a href="/app#blog/${a.id}">Editar no app</a></p>` : ''}
    </article>
    ${socialScripts(a.body_html)}
    ${draft ? '' : newsletterBox({ title: 'Gostou? Assine a newsletter' })}
    ${draft ? '' : supportBox(support)}
    ${related.length ? `<section class="home-block"><header class="block-head"><h2>Leia também</h2></header><div class="cards">${related.map(articleCard).join('')}</div></section>` : ''}`,
  });
}

// ---------- Páginas fixas ----------

/** Bloco "Minhas redes" da página Sobre. */
function socialBox(extra = []) {
  const links = [...SOCIAL.filter(([n]) => n !== 'Substack'), ...extra,
    ['Newsletter (Substack)', SUBSTACK], ['Podcast', '/podcast'], ['RSS do site', '/rss.xml']];
  return `<section class="social-box" aria-labelledby="redes">
    <h2 id="redes">Minhas redes</h2>
    <ul class="social-list">${links.map(([n, u]) => {
      const ext = /^https?:/.test(u);
      return `<li><a href="${esc(u)}"${ext ? ' target="_blank" rel="noopener me"' : ''}>${esc(n)}</a></li>`;
    }).join('')}</ul>
  </section>`;
}

export function staticPage({ page, slug, origin, admin = false, home = '/', support = null, social = [] }) {
  const navKey = { sobre: 'sobre', coluna: 'coluna', 'zona-de-conforto': 'zona' }[slug];
  const body = page.body_html?.trim()
    ? page.body_html
    : `<p class="empty">${esc(PAGES[slug].placeholder)}</p>`;
  return layout({
    title: `${page.title} · Nas Quadras`,
    description: excerpt({ body_html: page.body_html }, 160) || PAGES[slug].placeholder,
    url: `${origin}/${slug}`,
    type: 'website',
    nav: navKey,
    home,
    body: `<article class="article">
      <h1 class="article-title">${esc(page.title)}</h1>
      ${slug === 'sobre' ? '<img class="about-portrait" src="/img/pedro-desenho-480.webp" width="240" height="240" alt="Desenho de Pedro Rodrigues, de óculos e camisa polo preta">' : ''}
      <div class="article-body prose">${wrapTables(body)}</div>
      ${admin ? `<p class="admin-note"><a href="/app#paginas/${slug}">Editar no app</a></p>` : ''}
    </article>
    ${slug === 'sobre' ? socialBox(social) + newsletterBox() + supportBox(support) : ''}`,
  });
}

// ---------- RSS e sitemap ----------

const xml = (s) => String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

export function rssFeed({ articles, origin }) {
  const items = articles.map((a) => `<item>
  <title>${xml(a.title)}</title>
  <link>${origin}/blog/${xml(a.slug)}</link>
  <guid isPermaLink="true">${origin}/blog/${xml(a.slug)}</guid>
  <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>
  <category>${xml(a.category)}</category>
  <description>${xml(excerpt(a, 400))}</description>
  ${a.body_html ? `<content:encoded><![CDATA[${String(a.body_html).replace(/]]>/g, ']]]]><![CDATA[>').replace(/(src|href)="\//g, `$1="${origin}/`)}]]></content:encoded>` : ''}
</item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Nas Quadras — Blog</title>
  <link>${origin}/blog</link>
  <atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml"/>
  <description>Basquete por Pedro Rodrigues</description>
  <language>pt-BR</language>
${items}
</channel>
</rss>`;
}

export function sitemap({ articles, games, origin, podcasts = [] }) {
  const url = (loc, ms) => `<url><loc>${xml(loc)}</loc>${ms ? `<lastmod>${new Date(ms).toISOString()}</lastmod>` : ''}</url>`;
  const fixed = ['/', '/blog', '/c', '/coluna', '/zona-de-conforto', '/podcast', '/sobre', '/apoie', '/conversar', '/privacidade', '/termos', '/resultados', '/marcadores', '/marcador/flamengo', '/marcador/botafogo', '/marcador/nbb', `/marcador/${new Date().getUTCFullYear()}`].map((p) => url(`${origin}${p}`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...fixed,
    ...articles.map((a) => url(`${origin}/blog/${a.slug}`, a.updated_at)),
    ...games.map((g) => url(`${origin}/c/${g.slug}`, g.updated_at)),
    ...podcasts.map((e) => url(`${origin}/podcast/${e.slug}`, e.updated_at))].join('\n')}
</urlset>`;
}

// ---------- Podcast ----------

const longDate = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
const podMeta = (e) => [longDate(e.published_at), fmtDuration(e.duration_s), episodeTag(e)].filter(Boolean).join(' · ');
const player = (e) => `<audio class="pod-audio" controls preload="none" src="${esc(e.audio_url)}" type="${esc(e.audio_type)}"></audio>`;

function podcastCard(e, fallbackImg) {
  const img = e.image_url || fallbackImg;
  return `<article class="pod-ep">
    ${img ? `<a href="/podcast/${esc(e.slug)}" class="pod-cover"><img loading="lazy" src="${esc(img)}" alt=""></a>` : ''}
    <div class="pod-body">
      <span class="card-date">${esc(podMeta(e))}</span>
      <h2><a href="/podcast/${esc(e.slug)}">${esc(e.title)}</a></h2>
      ${e.summary ? `<p class="card-excerpt">${esc(e.summary)}</p>` : ''}
      ${player(e)}
    </div>
  </article>`;
}

function podcastLinks(channel, feed) {
  return [channel?.link ? `<a href="${esc(channel.link)}" target="_blank" rel="noopener">Spotify ↗</a>` : '',
    feed ? `<a href="${esc(feed)}" target="_blank" rel="noopener">RSS</a>` : ''].filter(Boolean).join(' · ');
}

export function podcastPage({ channel, episodes, origin, feed = '', home = '/' }) {
  const title = channel?.title || 'Podcast';
  return layout({
    title: `${title} · Nas Quadras`,
    description: channel?.description || 'O podcast de basquete de Pedro Rodrigues: NBA e NBB, dentro e fora da quadra.',
    image: channel?.image || '',
    url: `${origin}/podcast`,
    type: 'website',
    nav: 'podcast',
    home,
    body: `<header class="pod-head">
        ${channel?.image ? `<img class="pod-show" src="${esc(channel.image)}" alt="Capa do podcast ${esc(title)}">` : ''}
        <div>
          <h1 class="page-title">${esc(title)}</h1>
          ${channel?.description ? `<p class="lede">${esc(channel.description)}</p>` : ''}
          <p class="pod-links">${podcastLinks(channel, feed)}</p>
        </div>
      </header>
      ${episodes.length
        ? `<h2 class="section-title">Episódios</h2><div class="pod-list">${episodes.map((e) => podcastCard(e, channel?.image)).join('')}</div>`
        : '<p class="empty">Os episódios vão aparecer aqui.</p>'}`,
  });
}

export function podcastEpisodePage({ e, channel, others = [], origin, feed = '', home = '/', labels = [] }) {
  const show = channel?.title || 'Podcast';
  const img = e.image_url || channel?.image || '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'PodcastEpisode',
    name: e.title,
    datePublished: new Date(e.published_at).toISOString(),
    description: e.summary,
    url: `${origin}/podcast/${e.slug}`,
    ...(e.duration_s ? { timeRequired: `PT${Math.round(e.duration_s / 60)}M` } : {}),
    associatedMedia: { '@type': 'MediaObject', contentUrl: e.audio_url },
    partOfSeries: { '@type': 'PodcastSeries', name: show, url: `${origin}/podcast` },
  };
  return layout({
    title: `${e.title} · ${show}`,
    description: e.summary,
    image: img,
    url: `${origin}/podcast/${e.slug}`,
    type: 'article',
    nav: 'podcast',
    home,
    head: `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
    body: `<article class="article pod-article">
        <a class="back" href="/podcast">← ${esc(show)}</a>
        <div class="pod-hero">
          ${img ? `<img src="${esc(img)}" alt="">` : ''}
          <div>
            <span class="card-date">${esc(podMeta(e))}</span>
            <h1 class="article-title">${esc(e.title)}</h1>
          </div>
        </div>
        ${player(e)}
        <div class="prose">${e.description_html || ''}</div>
        <p class="pod-links">Ouça também: ${podcastLinks(channel, feed)}</p>
        ${tagChips(labels)}
      </article>
      ${others.length ? `<section class="related"><h2 class="section-title">Outros episódios</h2><div class="pod-list">${others.map((o) => podcastCard(o, channel?.image)).join('')}</div></section>` : ''}`,
  });
}

// ---------- Coluna Nas Quadras (cards com link para o texto original) ----------

function columnCard(c) {
  const img = c.image_key ? `/m/${esc(c.image_key)}` : (c.image_url ? esc(c.image_url) : '');
  return `<div class="column-item"><a class="column-card" href="${esc(c.url)}" target="_blank" rel="noopener">
    ${img ? `<img loading="lazy" src="${img}" alt="">` : '<div class="card-ph" aria-hidden="true"></div>'}
    <div class="column-body">
      <span class="card-date">${esc(c.source)} · ${shortDate(c.published_at)}</span>
      <strong>${esc(c.title)}</strong>
      ${c.summary ? `<span class="card-excerpt">${esc(c.summary)}</span>` : ''}
      <span class="column-cta">Ler no ${esc(c.source)} ↗</span>
    </div>
  </a>${tagChips(c.labels || [])}</div>`;
}

// ---------- Marcadores (assuntos e anos) ----------

const KIND_ICON = { blog: 'Blog', game: 'Cobertura', column: 'Coluna JB', podcast: 'Podcast' };
const countText = (k, n) => ({
  blog: `${n} ${n === 1 ? 'texto' : 'textos'} do blog`,
  game: `${n} ${n === 1 ? 'cobertura' : 'coberturas'}`,
  column: `${n} ${n === 1 ? 'coluna' : 'colunas'} no JB`,
  podcast: `${n} ${n === 1 ? 'episódio' : 'episódios'} de podcast`,
}[k]);

function tagItemCard(it) {
  return `<a class="tag-item" href="${esc(it.url)}"${it.external ? ' target="_blank" rel="noopener"' : ''}>
    ${it.image ? `<img loading="lazy" src="${esc(it.image)}" alt=""${coverStyle(it.pos)}>` : '<div class="card-ph" aria-hidden="true"></div>'}
    <span class="tag-item-body">
      <span class="card-date">${esc(KIND_ICON[it.kind] || it.label)} · ${shortDate(it.date)}</span>
      <strong>${esc(it.title)}</strong>
      ${it.summary ? `<span class="card-excerpt">${esc(it.summary)}</span>` : ''}
      ${it.external ? '<span class="column-cta">Ler no Jornal do Brasil ↗</span>' : ''}
    </span>
  </a>`;
}

/** Página /marcador/<slug>: tudo de um assunto ou de um ano, com filtro por tipo. */
export function tagPage({ slug, name, items, origin, home = '/', isYear = false }) {
  const kinds = ['blog', 'game', 'column', 'podcast'].filter((k) => items.some((i) => i.kind === k));
  const counts = Object.fromEntries(kinds.map((k) => [k, items.filter((i) => i.kind === k).length]));
  const title = isYear ? `Publicado em ${name}` : name;
  return layout({
    title: `${title} · Nas Quadras`,
    description: isYear
      ? `Tudo o que o Nas Quadras publicou em ${name}: blog, coberturas, coluna no JB e podcast.`
      : `${name} no Nas Quadras: textos do blog, coberturas ao vivo, coluna no JB e podcast.`,
    url: `${origin}/marcador/${slug}`,
    type: 'website',
    nav: '',
    home,
    body: `<p class="crumbs"><a href="/marcadores">Marcadores</a></p>
      <h1 class="page-title">${esc(title)}</h1>
      <p class="lede">${items.length} ${items.length === 1 ? 'item' : 'itens'}${kinds.length ? `: ${kinds.map((k) => countText(k, counts[k])).join(', ')}` : ''}.</p>
      ${kinds.length > 1 ? `<nav class="tag-filter" aria-label="Filtrar por tipo"><button type="button" class="on" data-kind="">Tudo</button>${kinds.map((k) => `<button type="button" data-kind="${k}">${KIND_ICON[k]}</button>`).join('')}</nav>` : ''}
      ${items.length ? `<div class="tag-list">${items.map((it) => `<div data-kind="${it.kind}">${tagItemCard(it)}</div>`).join('')}</div>` : '<p class="empty">Nada por aqui ainda.</p>'}`,
  });
}

/** Página /marcadores: os assuntos e os anos. */
export function tagsIndexPage({ topics, years, origin, home = '/' }) {
  return layout({
    title: 'Marcadores · Nas Quadras',
    description: 'Navegue pelo Nas Quadras por assunto (Flamengo, Botafogo, NBB) ou por ano.',
    url: `${origin}/marcadores`,
    type: 'website',
    nav: '',
    home,
    body: `<h1 class="page-title">Marcadores</h1>
      <p class="lede">Blog, coberturas, coluna no JB e podcast, por assunto ou por ano.</p>
      <h2 class="section-title">Assuntos</h2>
      <p class="tag-chips big">${topics.map((t) => `<a class="tag-chip" href="/marcador/${esc(t.slug)}">${esc(t.name)} <small>${t.count}</small></a>`).join('')}</p>
      <h2 class="section-title">Anos</h2>
      <p class="tag-chips big">${years.map((y) => `<a class="tag-chip" href="/marcador/${y.year}">${y.year} <small>${y.count}</small></a>`).join('')}</p>`,
  });
}

export function columnPage({ columns, page, origin, admin = false, home = '/' }) {
  const intro = page?.body_html?.trim() ? `<div class="prose column-intro">${wrapTables(page.body_html)}</div>` : '';
  return layout({
    title: `${page?.title || 'Coluna Nas Quadras'} · Nas Quadras`,
    description: 'A coluna Nas Quadras, de Pedro Rodrigues, no Jornal do Brasil: NBA, NBB e o basquete brasileiro.',
    url: `${origin}/coluna`,
    type: 'website',
    nav: 'coluna',
    home,
    body: `<h1 class="page-title">${esc(page?.title || 'Coluna Nas Quadras')}</h1>
      ${intro || '<p class="lede">Toda semana no Jornal do Brasil: NBA, NBB e o basquete brasileiro.</p>'}
      ${columns.length
        ? `<div class="column-list">${columns.map(columnCard).join('')}</div>`
        : '<p class="empty">As colunas publicadas vão aparecer aqui.</p>'}
      ${admin ? '<p class="admin-note"><a href="/app#coluna">Adicionar coluna no app</a></p>' : ''}`,
  });
}

export { columnCard };

// ---------- Zona de Conforto ----------

function episodeCard(e) {
  const id = esc(e.playlist_id);
  return `<article class="episode" id="ep-${e.id}">
    <header>
      <span class="card-date">${esc(episodeLabel(e))}</span>
      ${e.title ? `<h2>${esc(e.title)}</h2>` : ''}
      ${e.summary ? `<p class="card-excerpt">${esc(e.summary)}</p>` : ''}
    </header>
    <iframe class="spotify" src="https://open.spotify.com/embed/playlist/${id}?utm_source=generator&amp;theme=0"
      title="Playlist: ${esc(e.playlist_name || episodeLabel(e))}" loading="lazy"
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>
    <a class="column-cta" href="https://open.spotify.com/playlist/${id}" target="_blank" rel="noopener">Abrir no Spotify ↗</a>
  </article>`;
}

export function zonaPage({ page, episodes, origin, admin = false, home = '/' }) {
  const intro = page?.body_html?.trim()
    ? `<div class="prose column-intro">${wrapTables(page.body_html)}</div>`
    : '<p class="lede">Música, cultura e esporte. Às terças na rádio web Internova, com reprise aos sábados. Aqui ficam as playlists de cada edição.</p>';
  return layout({
    title: `${page?.title || 'Zona de Conforto'} · Nas Quadras`,
    description: 'Zona de Conforto: música, cultura e esporte com Pedro Rodrigues. As playlists de cada edição do programa.',
    url: `${origin}/zona-de-conforto`,
    type: 'website',
    nav: 'zona',
    home,
    body: `<h1 class="page-title">${esc(page?.title || 'Zona de Conforto')}</h1>
      ${intro}
      ${episodes.length
        ? `<h2 class="section-title">Edições</h2><div class="episodes">${episodes.map(episodeCard).join('')}</div>`
        : '<p class="empty">As playlists das edições vão aparecer aqui.</p>'}
      ${admin ? '<p class="admin-note"><a href="/app#zona">Adicionar edição no app</a> · <a href="/app#paginas/zona-de-conforto">Editar apresentação</a></p>' : ''}`,
  });
}
