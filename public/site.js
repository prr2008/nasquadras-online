// Botão "Copiar código Pix" da caixa Apoie.
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.pix-copy');
  if (!btn) return;
  try {
    await navigator.clipboard.writeText(btn.dataset.copy);
    const old = btn.textContent;
    btn.textContent = 'Código copiado ✓';
    setTimeout(() => { btn.textContent = old; }, 2500);
  } catch {
    window.prompt('Copie o código Pix:', btn.dataset.copy);
  }
});

// Páginas públicas das coberturas: atualização ao vivo e "Apagar" para o autor logado.
(() => {
  const game = document.querySelector('.game');
  if (!game) return;
  const slug = game.dataset.slug;
  const postsEl = document.getElementById('posts');
  const banner = document.getElementById('new-posts');
  let last = Number(game.dataset.last) || 0;
  let pending = [];
  let live = document.body.dataset.live === '1';
  const POLL_MS = 20000;

  const atTop = () => window.scrollY < 300;

  function insert(items) {
    if (!items.length) return;
    postsEl.querySelector('.empty')?.remove();
    // Os itens chegam do mais novo para o mais antigo.
    const frag = document.createDocumentFragment();
    for (const it of items) {
      const tpl = document.createElement('template');
      tpl.innerHTML = it.html.trim();
      const el = tpl.content.firstElementChild;
      if (document.getElementById(el.id)) continue;
      el.classList.add('fresh');
      frag.append(el);
    }
    postsEl.prepend(frag);
  }

  function showBanner() {
    if (!pending.length) { banner.hidden = true; return; }
    banner.hidden = false;
    banner.innerHTML = `<button type="button">${pending.length} ${pending.length === 1 ? 'novo post' : 'novos posts'} ↑</button>`;
  }

  banner.addEventListener('click', () => {
    insert(pending);
    pending = [];
    showBanner();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  async function poll() {
    if (document.visibilityState !== 'visible') return;
    try {
      const res = await fetch(`/api/public/c/${encodeURIComponent(slug)}?since=${last}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const board = document.getElementById('board');
      if (board && data.board) board.outerHTML = data.board;
      if (data.posts.length) {
        last = Math.max(last, ...data.posts.map((p) => p.id));
        // Quem está no topo vê o post entrar; quem está lendo mais abaixo recebe um aviso.
        if (atTop() && !pending.length) insert(data.posts);
        else { pending = [...data.posts, ...pending]; showBanner(); }
      }
      if (!data.live) { live = false; clearInterval(timer); }
    } catch { /* tenta de novo no próximo ciclo */ }
  }

  let timer = null;
  if (live) {
    timer = setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', () => { if (live) poll(); });
  }

  // Escolher a foto de capa da cobertura (só no app, logado).
  postsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.set-cover');
    if (!btn) return;
    btn.disabled = true;
    const slug = document.querySelector('.game')?.dataset.slug;
    const res = await fetch(`/api/site/game/${slug}/cover`, { method: 'PUT', headers: { 'X-NQ': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ key: btn.dataset.key }) });
    btn.disabled = false;
    if (!res.ok) return alert('Não foi possível trocar a capa. Entre no app e tente de novo.');
    document.querySelectorAll('.set-cover').forEach((b) => {
      const on = b.dataset.key === btn.dataset.key;
      b.classList.toggle('on', on);
      b.textContent = on ? '★ Capa' : '☆ Usar como capa';
    });
  });

  // Apagar post (só aparece para o autor logado no app).
  postsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.del');
    if (!btn) return;
    if (!confirm('Apagar este post do site? (Threads e Bluesky não são afetados.)')) return;
    const res = await fetch(`/api/site/post/${btn.dataset.id}`, { method: 'DELETE', headers: { 'X-NQ': '1' } });
    if (res.ok) btn.closest('.post').remove();
    else alert('Não foi possível apagar. Entre no app e tente de novo.');
  });
})();

// Barra "Compartilhar" (blog e coberturas): copiar link e compartilhamento do celular.
// O lugar do botão "Mais opções" já vem reservado (invisível), para a fileira
// de ícones não se mexer quando ele aparece.
document.querySelectorAll('.share-more').forEach((b) => {
  if (navigator.share) { b.classList.add('on'); b.removeAttribute('tabindex'); b.removeAttribute('aria-hidden'); }
});
document.addEventListener('click', async (e) => {
  const bar = e.target.closest('.share');
  if (!bar) return;
  const { url, title } = bar.dataset;
  if (e.target.closest('.share-copy')) {
    const btn = e.target.closest('.share-copy');
    const status = bar.querySelector('.share-status');
    try {
      await navigator.clipboard.writeText(url);
      btn.classList.add('done');
      if (status) status.textContent = 'Link copiado';
    } catch {
      window.prompt('Copie o link:', url);
    }
    setTimeout(() => { btn.classList.remove('done'); if (status) status.textContent = ''; }, 2500);
  } else if (e.target.closest('.share-more')) {
    try { await navigator.share({ title, url }); } catch { /* cancelado */ }
  }
});

// Página de marcador: filtro por tipo (Tudo, Blog, Cobertura, Coluna JB, Podcast).
document.querySelectorAll('.tag-filter').forEach((nav) => {
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (!b) return;
    nav.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tag-list > [data-kind]').forEach((it) => { it.hidden = Boolean(b.dataset.kind) && it.dataset.kind !== b.dataset.kind; });
  });
});

// Contador de acessos: avisa o servidor quando alguém abre uma cobertura ou um texto do blog,
// e quando clica numa coluna para ler no Jornal do Brasil. Nada de cookies nem dados pessoais.
// Para não contar as próprias visitas neste aparelho: abrir o site com ?nao-contar (e ?contar desfaz).
(() => {
  const KEY = 'nq_nao_contar';
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  const q = new URLSearchParams(location.search);
  try {
    if (q.has('nao-contar')) store?.setItem(KEY, '1');
    if (q.has('contar')) store?.removeItem(KEY);
  } catch { /* sem armazenamento: segue contando */ }
  let skip = false;
  try { skip = store?.getItem(KEY) === '1'; } catch { /* idem */ }
  if (skip) return;
  const send = (data) => {
    const body = JSON.stringify(data);
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/public/hit', new Blob([body], { type: 'text/plain' })))) {
      fetch('/api/public/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  };
  if (/^\/(blog|c)\/[a-z0-9-]+\/?$/.test(location.pathname)) send({ p: location.pathname });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="http"]');
    // O servidor só conta se o link for de uma coluna cadastrada; os outros são ignorados.
    if (a && a.host !== location.host) send({ col: a.href });
  });
})();
