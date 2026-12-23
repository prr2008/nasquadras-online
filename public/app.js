// Nas Quadras Online — interface de publicação ao vivo.

const $ = (sel) => document.querySelector(sel);
const THREADS_MAX = 500;
const BLUESKY_MAX = 300;
const X_MAX = 280; // só para o contador: o X recebe o texto pelo botão Copiar
const IMAGE_TARGET_BYTES = 950 * 1024;   // cabe no limite de imagem do Bluesky
const IMAGE_MAX_SIDE = 2048;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const PERIOD_LABEL = { '1Q': '1º quarto', '2Q': '2º quarto', INT: 'Intervalo', '3Q': '3º quarto', '4Q': '4º quarto', OT: 'Prorrogação', FINAL: 'Final' };

const seg = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });
const glen = (s) => { let n = 0; for (const _ of seg.segment(s)) n++; return n; };

// ---------- Estado salvo no aparelho ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(`nq:${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`nq:${k}`, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};

const state = {
  game: store.get('game', { away: '', home: '', sa: 0, sh: 0, period: '1Q' }),
  media: [],      // { id, file, kind, mime, width, height, alt, key, status, progress, preview }
  status: null,
  busy: false,
};

// ---------- API ----------
async function api(path, data, method = data === undefined ? 'GET' : 'POST') {
  if (!navigator.onLine) throw new Error('Sem conexão. Tente de novo quando o sinal voltar.');
  const res = await fetch(path, {
    method,
    headers: data === undefined ? { 'X-NQ': '1' } : { 'Content-Type': 'application/json', 'X-NQ': '1' },
    body: data === undefined ? undefined : JSON.stringify(data),
    credentials: 'same-origin',
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Sessão expirada.'); }
  if (!res.ok) throw new Error(body.error || `Erro ${res.status}`);
  return body;
}

function toast(msg, ms = 3500) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------- Login ----------
function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#password').focus(); }
function showApp() { $('#login').hidden = true; $('#app').hidden = false; }

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-error').textContent = '';
  try {
    await api('/api/login', { password: $('#password').value });
    $('#password').value = '';
    await boot();
  } catch (err) { $('#login-error').textContent = err.message; }
});

$('#logout').addEventListener('click', async () => {
  await api('/api/logout', {}).catch(() => {});
  showLogin();
});

// ---------- Contas ----------
function renderAccounts() {
  const s = state.status;
  $('#acc-threads').classList.toggle('on', !!s?.threads?.connected);
  $('#acc-bluesky').classList.toggle('on', !!s?.bluesky?.connected);
  $('#acc-threads').textContent = s?.threads?.username ? `@${s.threads.username}` : 'Threads';
  $('#acc-bluesky').textContent = s?.bluesky?.handle ? `@${s.bluesky.handle.replace('.bsky.social', '')}` : 'Bluesky';
  const m = s?.mastodon || {};
  $('#acc-mastodon').classList.toggle('on', !!m.connected);
  $('#acc-mastodon').textContent = m.acct ? `@${m.acct.split('@')[0]}` : 'Mastodon';
  renderMastodonTarget();
}

// ---------- Mastodon ----------
function mastodonReady() { return Boolean(state.status?.mastodon?.connected); }
function mastodonOn() { return mastodonReady() && $('#t-mastodon').checked; }
function renderMastodonTarget() {
  const ready = mastodonReady();
  $('#t-mastodon').disabled = !ready;
  $('#t-mastodon-wrap').title = ready ? `Publica no Mastodon (${state.status.mastodon.acct})` : 'Cadastre MASTODON_TOKEN na Cloudflare para publicar no Mastodon';
  $('#count-mastodon').hidden = !mastodonOn();
}

function openDialog(title, html) {
  $('#dlg-title').textContent = title;
  $('#dlg-body').innerHTML = html;
  $('#account-dialog').showModal();
}

$('#acc-threads').addEventListener('click', () => {
  const t = state.status?.threads || {};
  if (t.connected) {
    const days = Math.max(0, Math.round((t.expiresAt - Date.now()) / 86400000));
    openDialog('Threads', `<p>Conectado como <strong>@${esc(t.username || '')}</strong>.</p>
      <p>O acesso é renovado automaticamente todo dia (válido por mais ${days} dias).</p>
      <div class="row"><button type="button" class="ghost" id="th-disconnect">Desconectar</button></div>`);
    $('#th-disconnect').onclick = async () => {
      await api('/api/threads/disconnect', {});
      $('#account-dialog').close();
      await refreshStatus();
    };
  } else {
    openDialog('Threads', `<p>Para conectar, a URL abaixo precisa estar cadastrada no app da Meta como <em>URL de redirecionamento</em>:</p>
      <p><code>${esc(state.status?.redirectUri || '')}</code></p>
      <div class="row"><a class="primary" style="text-decoration:none;padding:10px 14px" href="/auth/threads/start">Conectar Threads</a></div>`);
  }
});

$('#acc-mastodon').addEventListener('click', () => {
  const m = state.status?.mastodon || {};
  openDialog('Mastodon', m.connected
    ? `<p>Conectado como <strong>@${esc(m.acct)}</strong>${m.url ? ` · <a href="${esc(m.url)}" target="_blank" rel="noopener">perfil ↗</a>` : ''}.</p>
      <p class="small" style="color:var(--muted)">No fio da cobertura, o 1º post sai público e as respostas saem "não listadas" (quem segue vê, sem encher as linhas do tempo públicas).</p>`
    : `<p>Não conectado.</p><p class="error">${esc(m.reason || 'Cadastre o segredo MASTODON_TOKEN no Worker na Cloudflare.')}</p>`);
});

$('#acc-bluesky').addEventListener('click', () => {
  const b = state.status?.bluesky || {};
  openDialog('Bluesky', b.connected
    ? `<p>Conectado como <strong>@${esc(b.handle)}</strong> com senha de app.</p>`
    : `<p>Não conectado.</p><p class="error">${esc(b.reason === 'not_configured'
      ? 'Cadastre BLUESKY_HANDLE e BLUESKY_APP_PASSWORD nos Secrets do Worker na Cloudflare.'
      : (b.reason || ''))}</p>`);
});

async function refreshStatus() {
  state.status = await api('/api/status');
  renderAccounts();
  renderThread();
  renderX();
}

// ---------- Fio da cobertura ----------
function threadOn() {
  return Boolean(state.status?.coverage?.active) && $('#thread-reply').checked;
}

function renderThread() {
  const c = state.status?.coverage || {};
  $('#thread-bar').classList.toggle('active', !!c.active);
  $('#thread-bar .thread-off').hidden = !!c.active;
  $('#thread-bar .thread-on').hidden = !c.active;
  if (!c.active) return renderWarnings();
  $('#thread-title').textContent = c.title ? `· ${c.title}` : '';
  const links = [];
  if (c.threads?.rootUrl) links.push(`<a href="${esc(c.threads.rootUrl)}" target="_blank" rel="noopener">Threads (${c.threads.count})</a>`);
  else if (c.threads?.count) links.push(`Threads (${c.threads.count})`);
  if (c.bluesky?.rootUrl) links.push(`<a href="${esc(c.bluesky.rootUrl)}" target="_blank" rel="noopener">Bluesky (${c.bluesky.count})</a>`);
  if (c.mastodon?.rootUrl) links.push(`<a href="${esc(c.mastodon.rootUrl)}" target="_blank" rel="noopener">Mastodon (${c.mastodon.count})</a>`);
  const xUrl = c.x?.lastUrl || c.x?.rootUrl;
  if (xUrl) links.push(`<a href="${esc(xUrl)}" target="_blank" rel="noopener" title="Último post do fio no X">X (${c.x.anchored ? `fio ligado + ${c.x.count}` : c.x.count})</a>`);
  $('#thread-x').hidden = !xDirect();
  $('#thread-x').textContent = xUrl ? '🔗 Trocar fio do X' : '🔗 Continuar fio no X';
  const started = c.startedAt ? new Date(c.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  if (c.slug) links.push(`<a href="/c/${encodeURIComponent(c.slug)}" target="_blank" rel="noopener">Página ↗</a>`, `<a href="#coberturas/${encodeURIComponent(c.slug)}" title="Editar título, placar, capa e posts">Editar cobertura</a>`);
  $('#thread-meta').innerHTML = links.length
    ? `desde ${started} · ${links.join(' · ')}`
    : 'o próximo post abre o fio';
  renderWarnings();
}

async function refreshThread() {
  if (!state.status) return;
  state.status.coverage = await api('/api/coverage');
  renderThread();
}

$('#thread-start').addEventListener('click', async () => {
  const g = state.game;
  const title = g.away || g.home ? `${g.away || 'Mandante'} x ${g.home || 'Visitante'}` : '';
  state.status.coverage = await api('/api/coverage/start', { title, lnbId: state.lnb?.id || null });
  $('#thread-reply').checked = true;
  renderThread();
  toast('Cobertura iniciada: o próximo post abre o fio e a página do jogo no site.');
});

$('#thread-stop').addEventListener('click', async () => {
  if (!confirm('Encerrar a cobertura? Os próximos posts sairão soltos, a página do site fica como encerrada e o placar e os times são zerados.')) return;
  state.status.coverage = await api('/api/coverage/stop', {});
  // Jogo novo começa do zero: placar, times, período e vínculo com a LNB.
  state.game = { away: '', home: '', sa: 0, sh: 0, period: '1Q' };
  renderGame();
  if (state.lnb) unlinkLnb();
  renderThread();
  toast('Cobertura encerrada. Placar e times zerados.');
});

/**
 * Post logo depois de encerrar (até 30 min): pergunta se continua no mesmo
 * fio. Sim = reabre a cobertura e o post responde nele. Pergunta uma vez só.
 */
const RESUME_MS = 30 * 60 * 1000;
let resumeAsked = null;
async function maybeResume() {
  const c = state.status?.coverage;
  if (!c || c.active || !c.endedAt || Date.now() - c.endedAt > RESUME_MS || resumeAsked === c.endedAt) return false;
  resumeAsked = c.endedAt;
  const min = Math.max(1, Math.round((Date.now() - c.endedAt) / 60000));
  const ok = confirm(`A cobertura${c.title ? ` "${c.title}"` : ''} foi encerrada há ${min} min. Publicar este post no mesmo fio?\n\nOK = responde no fio (e entra na página do jogo no site). Cancelar = sai solto.`);
  if (!ok) return false;
  state.status.coverage = await api('/api/coverage/resume', {});
  $('#thread-reply').checked = true;
  renderThread();
  return true;
}

$('#thread-reply').addEventListener('change', () => { renderX(); renderWarnings(); });

// Fio do X aberto fora do app (ex.: abertura agendada no Buffer): cola o link
// do último post e os próximos posts da cobertura respondem a ele.
$('#thread-x').addEventListener('click', async () => {
  const link = prompt('Cole o link do ÚLTIMO post do fio no X (ex.: o 5/5 da abertura).\nOs próximos posts da cobertura vão responder a ele.');
  if (!link) return;
  try {
    state.status.coverage = await api('/api/coverage/x-anchor', { url: link });
    $('#t-x').checked = true;
    store.set('tx', true);
    renderThread();
    onTextChange();
    toast('Fio do X ligado: o próximo post com "X" marcado responde a ele.');
  } catch (err) { toast(err.message); }
});

// ---------- Placar ----------
function renderGame() {
  const g = state.game;
  $('#away').value = g.away; $('#home').value = g.home;
  // Não sobrescreve o campo enquanto ele está sendo digitado.
  if (document.activeElement !== $('#sa')) $('#sa').value = g.sa;
  if (document.activeElement !== $('#sh')) $('#sh').value = g.sh;
  $('#period').value = g.period;
  store.set('game', g);
}

document.querySelectorAll('.score-btns').forEach((box) => {
  box.addEventListener('click', (e) => {
    const d = Number(e.target.dataset.d);
    if (!d) return;
    const k = box.dataset.team === 'a' ? 'sa' : 'sh';
    state.game[k] = Math.max(0, state.game[k] + d);
    navigator.vibrate?.(10);
    renderGame();
  });
});
// Placar digitado: aceita só números; ao sair do campo, corrige vazio para 0.
for (const id of ['sa', 'sh']) {
  const el = $(`#${id}`);
  el.addEventListener('focus', () => el.select());
  el.addEventListener('input', () => {
    const n = parseInt(el.value.replace(/\D/g, ''), 10);
    state.game[id] = Number.isFinite(n) ? Math.min(999, n) : 0;
    store.set('game', state.game);
  });
  el.addEventListener('blur', () => { el.value = state.game[id]; });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
}
$('#away').addEventListener('input', (e) => { state.game.away = e.target.value; store.set('game', state.game); });
$('#home').addEventListener('input', (e) => { state.game.home = e.target.value; store.set('game', state.game); });
$('#period').addEventListener('change', (e) => { state.game.period = e.target.value; renderGame(); });
$('#reset-game').addEventListener('click', () => {
  if (!confirm('Zerar placar e times?')) return;
  state.game = { away: '', home: '', sa: 0, sh: 0, period: '1Q' };
  renderGame();
});

// Fim do período: "Fim do 1º quarto", "Intervalo", "Fim do 3º quarto"…
const END_LABEL = { '1Q': 'Fim do 1º quarto', '2Q': 'Intervalo', INT: 'Intervalo', '3Q': 'Fim do 3º quarto', '4Q': 'Fim do 4º quarto', OT: 'Fim da prorrogação', FINAL: 'Final' };

/** Relógio da LNB zerado com o jogo em andamento = o período acabou. */
function periodEnded() {
  const g = state.lnbGame;
  return Boolean(state.lnb && g && g.status === 'live' && /^0?0:00$/.test(g.clock || ''));
}

/**
 * Situação do jogo para o placar: com a LNB, mostra o relógio durante o
 * quarto ("1º quarto · 05:32") e "Fim do 1º quarto"/"Intervalo" no fim.
 */
function periodText({ ended = periodEnded() } = {}) {
  const g = state.game;
  if (ended || g.period === 'INT' || g.period === 'FINAL') return END_LABEL[g.period];
  const clock = state.lnb && state.lnbGame?.status === 'live' && state.lnbGame.clock ? ` · ${state.lnbGame.clock}` : '';
  return `${PERIOD_LABEL[g.period]}${clock}`;
}

function scoreLine(opts) {
  const g = state.game;
  return `🏀 ${g.away || 'Mandante'} ${g.sa} x ${g.sh} ${g.home || 'Visitante'} | ${periodText(opts)}`;
}

function insertAtCursor(snippet) {
  const ta = $('#text');
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const before = value.slice(0, s);
  const sep = before && !/\s$/.test(before) ? ' ' : '';
  ta.value = before + sep + snippet + value.slice(e);
  const pos = (before + sep + snippet).length;
  ta.setSelectionRange(pos, pos);
  ta.focus();
  onTextChange();
}

$('#insert-score').addEventListener('click', () => insertAtCursor(`${scoreLine()}\n`));

$('#templates').addEventListener('click', (e) => {
  let t = e.target.dataset.t;
  if (!t) return;
  // Fim do quarto: placar com "Fim do Nº quarto"/"Intervalo" e, com a LNB, a parcial do quarto.
  if (t === '{fimq}') t = `${scoreLine({ ended: true })}\n${state.lnbGame ? `\n${lnbSnippet('quarto')}` : ''}`;
  if (t === '{final}') {
    state.game.period = 'FINAL'; renderGame();
    t = `FIM DE JOGO!\n${scoreLine()}\n`;
  }
  insertAtCursor(t);
});

// ---------- Jogo vinculado à LNB (placar automático) ----------
const LNB_POLL_MS = 30000;
state.lnb = store.get('lnb', null); // { id, label, src } — id da LNB ou "fiba:<número>"
state.lnbGame = null;
let lnbTimer = null;

const ORD = (n) => `${n}º`;

/** Converte o período da LNB para o seletor do placar. */
function periodValue(g) {
  if (g.status === 'final') return 'FINAL';
  if (g.status === 'scheduled') return '1Q';
  if (g.period > 4) return 'OT';
  if (g.period === 2 && g.clock === '00:00') return 'INT';
  return `${Math.max(1, g.period)}Q`;
}

const isFiba = () => String(state.lnb?.id || '').startsWith('fiba:');
/** Nome da fonte do jogo vinculado: "LNB" ou o campeonato da FIBA ("LSA"). */
const srcLabel = () => (isFiba() ? state.lnb?.src || 'FIBA' : 'LNB');

function renderLnb() {
  const linked = Boolean(state.lnb);
  $('#lnb-link').classList.toggle('on', linked && !isFiba());
  $('#fiba-link').classList.toggle('on', linked && isFiba());
  $('#lnb-status').hidden = !linked;
  $('#lnb-chips').hidden = !state.lnbGame;
  if (!linked) return;
  const g = state.lnbGame;
  const box = $('#lnb-status');
  box.classList.toggle('live', g?.status === 'live');
  box.classList.toggle('final', g?.status === 'final');
  box.classList.toggle('error', Boolean(state.lnbError));
  if (state.lnbError) {
    $('#lnb-text').textContent = `${srcLabel()}: ${state.lnbError}`;
  } else if (g) {
    const when = new Date(g.fetchedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const clock = g.status === 'live' && g.clock ? ` ${g.clock}` : '';
    const st = g.status === 'live' ? 'Ao vivo' : g.status === 'final' ? 'Encerrado' : 'Não começou';
    $('#lnb-text').textContent = `${srcLabel()} · ${st} · ${g.label}${clock} · atualizado ${when}`;
  } else {
    $('#lnb-text').textContent = `Buscando dados (${srcLabel()})…`;
  }
}

function applyLnbGame(g) {
  state.lnbGame = g;
  state.lnbError = null;
  state.game.away = g.home.name; // à esquerda: mandante
  state.game.home = g.away.name; // à direita: visitante
  state.game.sa = g.home.score;
  state.game.sh = g.away.score;
  state.game.period = periodValue(g);
  renderGame();
  renderLnb();
}

async function lnbRefresh() {
  if (!state.lnb) return;
  try {
    applyLnbGame(await api(`/api/lnb/game?id=${encodeURIComponent(state.lnb.id)}`));
  } catch (err) {
    state.lnbError = err.message;
    renderLnb();
  }
}

function lnbStartPolling() {
  clearInterval(lnbTimer);
  if (!state.lnb) return;
  lnbRefresh();
  lnbTimer = setInterval(() => {
    // Só consulta com a tela visível; quando o jogo acaba, para sozinho.
    if (document.visibilityState === 'visible' && state.lnbGame?.status !== 'final') lnbRefresh();
  }, LNB_POLL_MS);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.lnb && state.lnbGame?.status !== 'final') lnbRefresh();
});

async function linkGame(id, label = '', src = '') {
  state.lnb = { id: String(id), label, src };
  state.lnbGame = null;
  store.set('lnb', state.lnb);
  $('#account-dialog').close();
  renderLnb();
  lnbStartPolling();
}

function unlinkLnb() {
  clearInterval(lnbTimer);
  state.lnb = null;
  state.lnbGame = null;
  state.lnbError = null;
  store.set('lnb', null);
  renderLnb();
}
$('#lnb-unlink').addEventListener('click', () => {
  unlinkLnb();
  toast('Jogo desvinculado. O placar volta a ser manual.');
});
$('#lnb-refresh').addEventListener('click', lnbRefresh);

$('#lnb-link').addEventListener('click', async () => {
  openDialog('Vincular jogo da LNB', `
    <p class="small" style="color:var(--muted);margin-top:0">O placar passa a ser atualizado sozinho a cada 30 segundos.</p>
    <ul id="lnb-games" class="game-list"><li class="small" style="color:var(--muted)">Carregando jogos de hoje…</li></ul>
    <p class="small" style="color:var(--muted)">Ou cole o link da página do jogo no site da LNB:</p>
    <div class="paste-row">
      <input id="lnb-input" type="url" inputmode="url" placeholder="https://lnb.com.br/partidas/…" aria-label="Link do jogo na LNB">
      <button type="button" id="lnb-go" class="ghost small">Vincular</button>
    </div>
    <p id="lnb-err" class="error"></p>`);

  $('#lnb-go').onclick = async () => {
    $('#lnb-err').textContent = '';
    try {
      const { id } = await api('/api/lnb/resolve', { input: $('#lnb-input').value });
      linkGame(id);
    } catch (err) { $('#lnb-err').textContent = err.message; }
  };

  try {
    const { games } = await api('/api/lnb/today');
    const list = $('#lnb-games');
    if (!games.length) { list.innerHTML = '<li class="small" style="color:var(--muted)">Nenhum jogo hoje na LNB.</li>'; return; }
    list.innerHTML = games.map((g) => {
      const score = g.status === 'scheduled' ? g.start : `${g.homeScore} x ${g.awayScore}`;
      const st = g.status === 'live' ? `● ${g.label} ${g.clock}` : g.status === 'final' ? 'Encerrado' : 'Hoje';
      return `<li><button type="button" data-id="${esc(g.id)}" data-label="${esc(`${g.home} x ${g.away}`)}">
        <strong>${esc(g.home)} ${esc(score)} ${esc(g.away)}</strong>
        <span class="st ${g.status === 'live' ? 'live' : ''}">${esc(st)}</span></button></li>`;
    }).join('');
    list.onclick = (e) => {
      const b = e.target.closest('button[data-id]');
      if (b) linkGame(b.dataset.id, b.dataset.label);
    };
  } catch (err) {
    $('#lnb-games').innerHTML = `<li class="error">${esc(err.message)}</li>`;
  }
});

// ---------- Jogo da FIBA (Liga Sul-Americana) ----------
$('#fiba-link').addEventListener('click', async (ev) => {
  const eventKey = ev.currentTarget.dataset.event || 'lsa';
  const src = ev.currentTarget.textContent.replace(/[^A-Za-z]/g, '') || 'FIBA';
  openDialog('Vincular jogo da Liga Sul-Americana', `
    <p class="small" style="color:var(--muted);margin-top:0">Dados oficiais da FIBA. O placar passa a ser atualizado sozinho a cada 30 segundos, e os atalhos (Parciais, Cestinhas, Destaques…) usam as estatísticas do jogo.</p>
    <ul id="fiba-games" class="game-list"><li class="small" style="color:var(--muted)">Carregando jogos…</li></ul>
    <p class="small" style="color:var(--muted)">Ou cole o link da página do jogo no site da FIBA:</p>
    <div class="paste-row">
      <input id="fiba-input" type="url" inputmode="url" placeholder="https://www.fiba.basketball/…/games/…" aria-label="Link do jogo no site da FIBA">
      <button type="button" id="fiba-go" class="ghost small">Vincular</button>
    </div>
    <p id="fiba-err" class="error"></p>`);

  $('#fiba-go').onclick = async () => {
    $('#fiba-err').textContent = '';
    try {
      const { id } = await api('/api/fiba/resolve', { input: $('#fiba-input').value });
      linkGame(id, '', src);
    } catch (err) { $('#fiba-err').textContent = err.message; }
  };

  try {
    const { games } = await api(`/api/fiba/games?event=${encodeURIComponent(eventKey)}`);
    const list = $('#fiba-games');
    if (!games.length) { list.innerHTML = '<li class="small" style="color:var(--muted)">Nenhum jogo entre ontem e os próximos 3 dias.</li>'; return; }
    list.innerHTML = games.map((g) => {
      const score = g.status === 'scheduled' ? 'x' : `${g.homeScore} x ${g.awayScore}`;
      const st = g.status === 'live' ? `● ${g.label} ${g.clock}` : g.status === 'final' ? `Encerrado · ${g.start}` : g.start;
      return `<li><button type="button" data-id="${esc(g.id)}" data-label="${esc(`${g.home} x ${g.away}`)}">
        <strong>${esc(g.home)} ${esc(score)} ${esc(g.away)}</strong>
        <span class="st ${g.status === 'live' ? 'live' : ''}">${esc(st)}${g.round ? ` · ${esc(g.round)}` : ''}</span></button></li>`;
    }).join('');
    list.onclick = (e) => {
      const b = e.target.closest('button[data-id]');
      if (b) linkGame(b.dataset.id, b.dataset.label, src);
    };
  } catch (err) {
    $('#fiba-games').innerHTML = `<li class="error">${esc(err.message)}</li>`;
  }
});

// Textos montados com os dados reais do jogo.
function lnbSnippet(kind) {
  const g = state.lnbGame;
  if (!g) return '';
  const H = g.home.short;
  const A = g.away.short;
  const fmt = (list, unit) => list.map((p) => `${p.name} ${p.value}${unit}`).join(', ');
  switch (kind) {
    case 'parciais': {
      const qs = g.quarters.map((q) => `${q.home}-${q.away}`).join(' | ');
      return `📊 Parciais (${H} x ${A}): ${qs}\n`;
    }
    case 'cestinhas': {
      const h = g.leaders.home.pts[0];
      const a = g.leaders.away.pts[0];
      const parts = [h && `${h.name} (${H}) ${h.value} pts`, a && `${a.name} (${A}) ${a.value} pts`].filter(Boolean);
      return parts.length ? `🏆 Cestinhas: ${parts.join(' e ')}\n` : '';
    }
    case 'lideres': {
      // Líder de cada time em pontos, rebotes, assistências, roubos, tocos e erros (turnovers).
      // Empate no topo: os nomes aparecem juntos ("Fulano e Beltrano 3").
      const lead = (list = []) => {
        if (!list.length) return '';
        const best = list.filter((p) => p.value === list[0].value).map((p) => p.name);
        const names = best.length > 1 ? `${best.slice(0, -1).join(', ')} e ${best.at(-1)}` : best[0];
        return `${names} ${list[0].value}`;
      };
      const line = (side, short) => {
        const L = g.leaders[side];
        const bits = [['Pts', L.pts], ['Reb', L.reb], ['Ast', L.ast], ['Roubos', L.stl], ['Tocos', L.blk], ['Erros', L.tov]]
          .map(([k, v]) => { const t = lead(v); return t && `${k}: ${t}`; })
          .filter(Boolean);
        return bits.length ? `${short} — ${bits.join(' · ')}` : '';
      };
      const lines = [line('home', H), line('away', A)].filter(Boolean);
      return lines.length ? `📋 Líderes\n${lines.join('\n')}\n` : '';
    }
    case 'erros': {
      // Erros (turnovers) de cada time, com quem mais errou em cada lado.
      const who = (side) => {
        const l = g.leaders[side].tov || [];
        if (!l.length) return '';
        const best = l.filter((p) => p.value === l[0].value).map((p) => p.name);
        return `${best.length > 1 ? `${best.slice(0, -1).join(', ')} e ${best.at(-1)}` : best[0]} ${l[0].value}`;
      };
      const h = g.home.tov ?? 0;
      const a = g.away.tov ?? 0;
      const detail = [[H, who('home')], [A, who('away')]].filter(([, t]) => t).map(([s, t]) => `${s}: ${t}`).join(' · ');
      return `🔄 Erros: ${H} ${h} x ${a} ${A}\n${detail ? `Mais erros — ${detail}\n` : ''}`;
    }
    case 'lances': {
      // Lances livres de cada time: convertidos/tentados e aproveitamento.
      const ft = (t, short) => {
        const { made = 0, att = 0 } = t.ft || {};
        const pct = att ? `${(made / att * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '—';
        return `${short} ${made}/${att} (${pct})`;
      };
      return `🎯 Lances livres: ${ft(g.home, H)} · ${ft(g.away, A)}\n`;
    }
    case 'destaques': {
      // O mesmo jogador liderando mais de uma estatística aparece uma vez só:
      // "Vini Chagas 27 pts e 9 reb · Vithinho 8 ast".
      const line = (side, short) => {
        const L = g.leaders[side];
        const byPlayer = new Map();
        for (const [key, unit] of [['pts', 'pts'], ['reb', 'reb'], ['ast', 'ast']]) {
          const p = L[key][0];
          if (!p) continue;
          if (!byPlayer.has(p.name)) byPlayer.set(p.name, []);
          byPlayer.get(p.name).push(`${p.value} ${unit}`);
        }
        const bits = [...byPlayer].map(([name, stats]) => `${name} ${stats.length > 1 ? `${stats.slice(0, -1).join(', ')} e ${stats.at(-1)}` : stats[0]}`);
        return `${short}: ${bits.join(' · ')}`;
      };
      return `⭐ Destaques\n${line('home', H)}\n${line('away', A)}\n`;
    }
    case 'quarto': {
      const q = g.quarterLeaders.period;
      const part = g.quarters.find((x) => x.q === q);
      const name = q > 4 ? 'da prorrogação' : `do ${ORD(q)} quarto`;
      const head = part ? `${H} ${part.home} x ${part.away} ${A}` : `${H} x ${A}`;
      const h = fmt(g.quarterLeaders.home, ' pts');
      const a = fmt(g.quarterLeaders.away, ' pts');
      return `⏱️ Parcial ${name}: ${head}\n${h ? `${H}: ${h}\n` : ''}${a ? `${A}: ${a}\n` : ''}`;
    }
    case 'ultima': {
      const p = g.plays.find((x) => x.scoring);
      if (!p) return '';
      const q = p.period > 4 ? 'prorr.' : `${ORD(p.period)}Q`;
      return `🏀 ${p.text} (${p.team ? `${p.team} · ` : ''}${p.score}, ${q} ${p.clock})\n`;
    }
    default:
      return '';
  }
}

$('#lnb-chips').addEventListener('click', (e) => {
  const kind = e.target.closest('button')?.dataset.lnb;
  if (!kind) return;
  const text = lnbSnippet(kind);
  if (text) insertAtCursor(text);
  else toast('Ainda não há dados para esse atalho.');
});

// ---------- Texto e contadores ----------
const tagsInput = $('#tags');
const autoTags = $('#auto-tags');
tagsInput.value = store.get('tags', '#NBA #NasQuadras');
autoTags.checked = store.get('autoTags', true);
tagsInput.addEventListener('input', () => { store.set('tags', tagsInput.value); onTextChange(); });
autoTags.addEventListener('change', () => { store.set('autoTags', autoTags.checked); onTextChange(); });

// O texto do post e as hashtags fixas vão separados: o servidor monta a
// versão de cada rede (tema no Threads, hashtags no Bluesky só no começo do
// fio e no fim de jogo, site sem hashtags). finalText() é a versão completa,
// usada no X e no botão Copiar.
function bodyText() {
  return $('#text').value.trim();
}

function tagsValue() {
  return autoTags.checked ? tagsInput.value.trim() : '';
}

function finalText() {
  const body = bodyText();
  const tags = tagsValue();
  return tags ? `${body}\n\n${tags}`.trim() : body;
}

/** Fim de jogo: a partir daqui o Bluesky volta a receber as hashtags. */
function isFinal(body = bodyText()) {
  return state.game.period === 'FINAL' || /FIM DE JOGO/i.test(body);
}

/** Texto que o Bluesky vai receber (para o contador). */
function blueskyText() {
  const cov = state.status?.coverage;
  const first = !threadOn() || !(cov?.bluesky?.count);
  return first || isFinal() ? finalText() : bodyText();
}

function onTextChange() {
  store.set('draft', $('#text').value);
  const n = glen(bodyText());
  const nb = glen(blueskyText());
  const ct = $('#count-threads');
  ct.textContent = `Threads ${n}/${THREADS_MAX}`;
  ct.className = `count ${n > THREADS_MAX ? 'over' : n > THREADS_MAX - 40 ? 'near' : ''}`;
  const cb = $('#count-bluesky');
  if (nb > BLUESKY_MAX) {
    const parts = Math.ceil(nb / (BLUESKY_MAX - 20));
    cb.textContent = `Bluesky ${nb}/${BLUESKY_MAX} · fio de ~${parts}`;
    cb.className = 'count thread';
  } else {
    cb.textContent = `Bluesky ${nb}/${BLUESKY_MAX}`;
    cb.className = `count ${nb > BLUESKY_MAX - 30 ? 'near' : ''}`;
  }
  const nm = glen(blueskyText());
  const cm = $('#count-mastodon');
  cm.textContent = nm > 500 ? `Mastodon ${nm}/500 · fio de ~${Math.ceil(nm / 480)}` : `Mastodon ${nm}/500`;
  cm.className = `count ${nm > 500 ? 'thread' : nm > 470 ? 'near' : ''}`;
  const nx = xLength(xOn() ? xText() : finalText());
  const cx = $('#count-x');
  cx.textContent = `X ${nx}/${X_MAX}`;
  cx.className = `count ${nx > X_MAX ? 'over' : nx > X_MAX - 20 ? 'near' : ''}`;
  renderX();
  renderTiktok();
  renderWarnings();
  watchLink();
}

// ---------- Prévia do link ----------
// Mostra no editor o card que as redes vão montar (segue bit.ly e afins até a
// página final). A imagem pode virar foto do post.
const linkState = { url: null, data: null, loading: false, timer: null };

function firstLink(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/);
  return m ? m[0].replace(/[.,;:!?)\]]+$/, '') : null;
}

function watchLink() {
  const url = firstLink($('#text').value);
  if (url === linkState.url) return;
  linkState.url = url;
  linkState.data = null;
  clearTimeout(linkState.timer);
  if (!url) return renderLinkPreview();
  linkState.loading = true;
  renderLinkPreview();
  linkState.timer = setTimeout(async () => {
    try {
      const data = await api('/api/link/preview', { url });
      if (linkState.url === url) linkState.data = data;
    } catch (err) {
      if (linkState.url === url) linkState.data = { ok: false, error: err.message };
    }
    if (linkState.url === url) { linkState.loading = false; renderLinkPreview(); }
  }, 700);
}

function renderLinkPreview() {
  const box = $('#link-preview');
  if (!box) return;
  const { url, data, loading } = linkState;
  if (!url) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  if (loading || !data) { box.innerHTML = '<p class="lp-note">Lendo a prévia do link…</p>'; return; }
  if (!data.ok) { box.innerHTML = `<p class="lp-note warn">${esc(data.error || 'Sem prévia para este link.')}</p>`; return; }
  const notes = [];
  if (state.media.length) notes.push('Com foto ou vídeo anexado, o card do link não aparece no Threads nem no Bluesky.');
  if (!data.image) notes.push('Esta página não tem imagem de prévia: o card sai só com o texto.');
  else if (data.imageTooBig) notes.push('No Bluesky, o card sai sem a imagem (arquivo grande demais para a miniatura).');
  box.innerHTML = `
    <div class="lp-card">
      ${data.image ? `<img src="${esc(data.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      <div class="lp-body">
        <span class="lp-host">${esc(data.host)}${data.shortened ? ` <small>(via ${esc(new URL(data.url).hostname.replace(/^www\./, ''))})</small>` : ''}</span>
        <strong>${esc(data.title || data.host)}</strong>
        ${data.description ? `<span class="lp-desc">${esc(data.description)}</span>` : ''}
      </div>
    </div>
    ${notes.map((n) => `<p class="lp-note warn">${esc(n)}</p>`).join('')}
    ${data.image ? '<button type="button" id="lp-use" class="ghost small">🖼️ Usar a imagem como foto do post</button>' : ''}`;
}

document.addEventListener('click', async (e) => {
  if (e.target.id !== 'lp-use') return;
  const data = linkState.data;
  if (!data?.image) return;
  const btn = e.target;
  btn.disabled = true;
  btn.textContent = 'Baixando a imagem…';
  try {
    const res = await fetch(`/api/link/image?url=${encodeURIComponent(data.image)}`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Não consegui baixar a imagem.');
    const blob = await res.blob();
    const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    const file = new File([blob], `prévia.${ext}`, { type: blob.type });
    await addFile(file);
    const item = state.media.at(-1);
    if (item && !item.alt && data.title) { item.alt = `Imagem de: ${data.title}`.slice(0, 1000); renderMedia(); }
    toast('Imagem anexada como foto. O card do link deixa de aparecer nas redes.', 5000);
  } catch (err) {
    toast(err.message, 5000);
    btn.disabled = false;
    btn.textContent = '🖼️ Usar a imagem como foto do post';
  }
});

// ---------- X pelo Buffer ----------
// O texto do X acompanha o do post até ser editado à mão na "Versão para o X".
let xTouched = false;
let xOpened = false;
state.buffer = false; // vira true quando a chave do Buffer está ok (schedule.js)

/** X direto pela API (chaves X_* cadastradas): usado no fio da cobertura. */
function xDirect() {
  return Boolean(state.status?.x?.configured);
}

function xOn() {
  return (state.buffer || xDirect()) && $('#t-x').checked;
}

/** O post vai direto ao X respondendo no fio (e não pelo Buffer)? */
function xViaApi() {
  return xDirect() && (threadOn() || !state.buffer);
}

function xText() {
  return xTouched ? $('#x-text').value.trim() : finalText();
}

function renderX() {
  $('#t-x').disabled = !state.buffer && !xDirect();
  $('#t-x-wrap').title = xViaApi() ? 'Publica direto no X, respondendo no fio da cobertura'
    : state.buffer ? 'Publica no X pelo Buffer' : 'Cadastre BUFFER_API_KEY (ou as chaves X_*) na Cloudflare para publicar no X';
  $('#x-via').textContent = xViaApi() ? '(direto no X, no fio da cobertura)' : '(vai pelo Buffer)';
  const on = xOn();
  if (!xTouched) $('#x-text').value = finalText();
  const n = xLength(xText());
  const show = on && (xOpened || xTouched || n > X_MAX);
  $('#x-box').hidden = !show;
  $('#x-edit').hidden = !on || show;
  const c = $('#x-count');
  c.textContent = `X ${n}/${X_MAX}`;
  c.className = `count ${n > X_MAX ? 'over' : n > X_MAX - 20 ? 'near' : ''}`;
}

function resetX() {
  xTouched = false;
  xOpened = false;
  renderX();
}

// ---------- TikTok pelo Buffer ----------
// Só vídeo. A opção não fica guardada: desmarca depois de cada post, para os
// posts da cobertura não irem parar no TikTok sem querer.
const TIKTOK_MAX = 2200;
state.tiktok = false; // vira true quando o canal do TikTok está ok (schedule.js)

function tiktokOn() { return state.tiktok && $('#t-tiktok').checked; }
const hasVideo = () => state.media.some((m) => m.kind === 'video');

/** O que impede o envio ao TikTok (vazio = pode ir). */
function tiktokProblem() {
  if (!tiktokOn()) return '';
  if (!hasVideo()) return 'TikTok: anexe um vídeo (ou desmarque o TikTok).';
  if (finalText().length > TIKTOK_MAX) return `TikTok: a legenda passa de ${TIKTOK_MAX} caracteres.`;
  const d = state.media.find((m) => m.kind === 'video').duration;
  if (d && (d < 3 || d > 600)) return 'TikTok: o vídeo precisa ter de 3 segundos a 10 minutos.';
  return '';
}

function renderTiktok() {
  $('#t-tiktok').disabled = !state.tiktok;
  $('#t-tiktok-wrap').title = state.tiktok ? 'Publica o vídeo no TikTok pelo Buffer' : 'Conecte o TikTok no Buffer para publicar por aqui';
  const c = $('#count-tiktok');
  const n = finalText().length;
  c.hidden = !tiktokOn();
  c.textContent = `TikTok ${n}/${TIKTOK_MAX}`;
  c.className = `count ${n > TIKTOK_MAX ? 'over' : ''}`;
}

function resetTiktok() { $('#t-tiktok').checked = false; renderTiktok(); }

$('#t-tiktok').addEventListener('change', onTextChange);
$('#t-mastodon').checked = store.get('tm', true);
$('#t-mastodon').addEventListener('change', () => { store.set('tm', $('#t-mastodon').checked); renderMastodonTarget(); onTextChange(); });
$('#t-x').checked = store.get('tx', false);
$('#t-x').addEventListener('change', () => { store.set('tx', $('#t-x').checked); onTextChange(); });
$('#x-text').addEventListener('input', () => { xTouched = true; onTextChange(); });
$('#x-edit').addEventListener('click', () => { xOpened = true; renderX(); $('#x-text').focus(); });
$('#x-reset').addEventListener('click', () => { resetX(); onTextChange(); });

// ---------- Copiar (para colar no X/Twitter) ----------
/** Contagem do X: links valem 23 caracteres e emojis valem 2. */
function xLength(text) {
  const withoutUrls = text.replace(/https?:\/\/\S+/g, '');
  const urls = (text.match(/https?:\/\/\S+/g) || []).length;
  let n = urls * 23;
  for (const { segment } of seg.segment(withoutUrls)) n += /\p{Extended_Pictographic}/u.test(segment) ? 2 : 1;
  return n;
}

let lastPublishedText = '';

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Alternativa para navegadores que bloqueiam a área de transferência.
    const tmp = document.createElement('textarea');
    tmp.value = text;
    tmp.setAttribute('readonly', '');
    tmp.style.position = 'fixed';
    tmp.style.opacity = '0';
    document.body.append(tmp);
    tmp.select();
    tmp.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    tmp.remove();
    return ok;
  }
}

$('#copy').addEventListener('click', async () => {
  // Sem texto na caixa (ex.: logo depois de publicar), copia o último post publicado.
  const text = finalText() || lastPublishedText;
  if (!text) return toast('Nada para copiar ainda.');
  if (!(await copyText(text))) return toast('Não consegui copiar. Selecione o texto e copie manualmente.');
  const btn = $('#copy');
  btn.classList.add('done');
  btn.textContent = '✓ Copiado';
  setTimeout(() => { btn.classList.remove('done'); btn.textContent = '📋 Copiar'; }, 1800);
  const nx = xLength(text);
  const extra = state.media.length ? ' Fotos e vídeos precisam ser anexados direto no X.' : '';
  toast(nx > X_MAX
    ? `Copiado, mas passa do limite do X (${nx}/${X_MAX}).${extra}`
    : `Copiado! Cole no X.${extra}`);
});
$('#text').value = store.get('draft', '');
$('#text').addEventListener('input', onTextChange);

function renderWarnings() {
  const w = [];
  const n = glen(bodyText());
  const toThreads = $('#t-threads').checked;
  const toBsky = $('#t-bluesky').checked;
  const videos = state.media.filter((m) => m.kind === 'video').length;
  const images = state.media.length - videos;
  if (toThreads && n > THREADS_MAX) w.push(`Threads aceita até ${THREADS_MAX} caracteres.`);
  if (toThreads && state.media.length > 10) w.push('Threads aceita até 10 mídias por post.');
  if (toBsky && videos && state.media.length > 1) w.push('Bluesky: só o vídeo será enviado (1 vídeo por post, sem fotos junto).');
  if (toBsky && !videos && images > 4) w.push('Bluesky: só as 4 primeiras fotos serão enviadas.');
  if (state.media.some((m) => m.duration > 300)) w.push('Threads aceita vídeos de até 5 minutos.');
  const t = state.status?.threads;
  if (toThreads && threadOn() && t?.connected && !t.canReply) {
    w.push('Para o fio no Threads, toque em "Threads" no topo, desconecte e conecte de novo (nova permissão de respostas). Até lá, o Threads recebe posts soltos.');
  }
  if (threadOn() && toThreads !== toBsky) w.push('O fio só avança na rede selecionada.');
  if (xOn() && threadOn() && xDirect() && !state.status?.coverage?.x?.lastUrl && !state.status?.coverage?.x?.count) w.push('X: se a abertura já saiu pelo Buffer, toque em "🔗 Continuar fio no X" e cole o link do último post. Senão, este post abre um fio novo no X.');
  if ($('#t-site').checked && !state.status?.coverage?.active) w.push('Para publicar no site, toque em "Iniciar cobertura do jogo".');
  if (mastodonOn()) {
    if (videos && state.media.length > 1) w.push('Mastodon: só o vídeo será enviado.');
    else if (images > 4) w.push('Mastodon: só as 4 primeiras fotos serão enviadas.');
  }
  if (xOn()) {
    if (xLength(xText()) > X_MAX) w.push(`X: deixe a versão para o X com até ${X_MAX} caracteres.`);
    if (videos && xViaApi()) w.push('X: no fio direto o vídeo não vai (só texto e fotos). Para vídeo no X, desmarque o fio ou poste pelo app do X.');
    else if (videos && state.media.length > 1) w.push('X: só o vídeo será enviado.');
    else if (images > 4) w.push('X: só as 4 primeiras fotos serão enviadas.');
  }
  if (tiktokOn()) {
    const problem = tiktokProblem();
    if (problem) w.push(problem);
    else if (state.media.length > 1) w.push('TikTok: só o primeiro vídeo será enviado.');
    if (/https?:\/\//.test(bodyText())) w.push('TikTok: link na legenda não é clicável. Use "link na bio".');
    if ((finalText().match(/#[\p{L}\p{N}_]*\p{L}/gu) || []).length > 5) w.push('TikTok: no máximo 5 hashtags.');
  }
  $('#warnings').textContent = w.join(' ');
  renderLinkPreview();
}
$('#t-threads').addEventListener('change', renderWarnings);
$('#t-bluesky').addEventListener('change', renderWarnings);
$('#t-site').addEventListener('change', renderWarnings);

// ---------- Mídia ----------
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Abre a imagem por createImageBitmap ou, se o navegador não conseguir, por <img>.
async function decodeImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, source: img };
  }
}

function toJpeg(src, w, h, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // fundo branco para PNG transparente
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((resolve, reject) => canvas.toBlob(
    (b) => (b ? resolve(b) : reject(new Error('Falha ao converter a imagem.'))), 'image/jpeg', quality,
  ));
}

async function compressImage(file) {
  const bmp = await decodeImage(file);
  const src = bmp.source || bmp;
  if (file.type === 'image/gif' && file.size <= IMAGE_TARGET_BYTES) {
    return { blob: file, width: bmp.width, height: bmp.height, mime: 'image/gif' };
  }
  let scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bmp.width, bmp.height));
  let quality = 0.9;
  for (let attempt = 0; attempt < 8; attempt++) {
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const blob = await toJpeg(src, w, h, quality);
    if (blob.size <= IMAGE_TARGET_BYTES) return { blob, width: w, height: h, mime: 'image/jpeg' };
    if (quality > 0.65) quality -= 0.1; else scale *= 0.8;
  }
  throw new Error('Não consegui reduzir a imagem o suficiente.');
}

function videoMeta(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration, url: v.src });
    v.onerror = () => resolve({ width: 0, height: 0, duration: 0, url: v.src });
    v.src = URL.createObjectURL(file);
  });
}

function uploadBlob(item, blob, mime) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', '/api/media');
    xhr.setRequestHeader('Content-Type', mime);
    xhr.setRequestHeader('X-NQ', '1');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) { item.progress = e.loaded / e.total; renderMedia(); } };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* resposta vazia */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || `Erro ${xhr.status} no envio`));
    };
    xhr.onerror = () => reject(new Error('Falha de rede no envio.'));
    xhr.send(blob);
  });
}

async function addFile(file) {
  const kind = file.type.startsWith('video/') ? 'video' : 'image';
  const item = { id: crypto.randomUUID(), kind, alt: '', status: 'preparing', progress: 0, preview: '' };
  state.media.push(item);
  renderMedia();
  try {
    let blob = file;
    let mime = file.type;
    if (kind === 'image') {
      const r = await compressImage(file);
      Object.assign(item, { width: r.width, height: r.height });
      blob = r.blob; mime = r.mime;
      item.preview = URL.createObjectURL(blob);
    } else {
      if (file.size > VIDEO_MAX_BYTES) throw new Error('Vídeo maior que 100 MB.');
      if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(mime)) throw new Error('Use vídeo MP4 ou MOV.');
      const meta = await videoMeta(file);
      Object.assign(item, { width: meta.width, height: meta.height, duration: meta.duration, preview: meta.url });
    }
    item.mime = mime;
    item.status = 'uploading';
    renderMedia();
    const { key } = await uploadBlob(item, blob, mime);
    item.key = key;
    item.status = 'ready';
  } catch (err) {
    item.status = 'failed';
    item.error = err.message;
    toast(err.message);
  }
  renderMedia();
  renderWarnings();
}

function renderMedia() {
  const grid = $('#media');
  grid.innerHTML = state.media.map((m) => `
    <div class="thumb ${m.status === 'failed' ? 'failed' : ''}" data-id="${m.id}">
      ${m.preview ? (m.kind === 'video'
        ? `<video src="${m.preview}" muted playsinline preload="metadata"></video>`
        : `<img src="${m.preview}" alt="">`) : '<div style="aspect-ratio:1"></div>'}
      <span class="badge">${m.status === 'ready' ? (m.kind === 'video' ? '▶ vídeo' : 'ok') : m.status === 'failed' ? 'erro' : m.status === 'uploading' ? `${Math.round(m.progress * 100)}%` : '…'}</span>
      ${m.status === 'uploading' ? `<span class="bar" style="width:${Math.round(m.progress * 100)}%"></span>` : ''}
      <button type="button" class="rm" aria-label="Remover">×</button>
      <input class="alt" placeholder="Descrição (alt)" value="${esc(m.alt)}" aria-label="Texto alternativo">
    </div>`).join('');
}

$('#media').addEventListener('click', (e) => {
  if (!e.target.classList.contains('rm')) return;
  const id = e.target.closest('.thumb').dataset.id;
  state.media = state.media.filter((m) => m.id !== id);
  renderMedia(); renderWarnings();
});
$('#media').addEventListener('input', (e) => {
  if (!e.target.classList.contains('alt')) return;
  const m = state.media.find((x) => x.id === e.target.closest('.thumb').dataset.id);
  if (m) m.alt = e.target.value;
});

$('#file').addEventListener('change', (e) => {
  for (const f of e.target.files) addFile(f);
  e.target.value = '';
});

// ---------- Publicação ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitThreads(ids, onTick) {
  const started = Date.now();
  while (Date.now() - started < 5 * 60 * 1000) {
    const { items } = await api('/api/threads/status', { ids });
    const bad = items.find((i) => i.status === 'ERROR' || i.status === 'EXPIRED');
    if (bad) throw new Error(`Threads recusou a mídia: ${bad.error || bad.status}`);
    if (items.every((i) => i.status === 'FINISHED')) return;
    onTick?.();
    await sleep(2500);
  }
  throw new Error('Threads demorou demais para processar a mídia.');
}

async function postThreads(text, media, step, thread, tags = '') {
  step(thread ? 'Respondendo no fio…' : 'Criando post…');
  const r = await api('/api/threads/containers', { text, tags, media, thread });
  let containerId = r.containerId;
  if (r.itemIds.length) {
    step('Processando mídias…');
    await waitThreads(r.itemIds);
    containerId = (await api('/api/threads/carousel', { text, tags, itemIds: r.itemIds, thread })).containerId;
  }
  step(media.some((m) => m.kind === 'video') ? 'Processando vídeo…' : 'Preparando…');
  await waitThreads([containerId]);
  step('Publicando…');
  return api('/api/threads/publish', { containerId, thread });
}

function progressRow(name) {
  const el = document.createElement('div');
  el.className = 'step';
  el.innerHTML = `<span>${name}</span><span class="msg">…</span>`;
  $('#progress').append(el);
  return {
    set: (msg) => { el.querySelector('.msg').textContent = msg; },
    ok: (url) => { el.classList.add('ok'); el.querySelector('.msg').innerHTML = url ? `<a href="${esc(url)}" target="_blank" rel="noopener">Publicado ↗</a>` : 'Publicado'; },
    bad: (msg) => { el.classList.add('bad'); el.querySelector('.msg').textContent = msg; },
  };
}

$('#publish').addEventListener('click', async () => {
  if (state.busy) return;
  try { await maybeResume(); } catch (err) { toast(err.message); }
  const text = bodyText();
  const tags = tagsValue();
  const final = isFinal(text);
  const toThreads = $('#t-threads').checked;
  const toBsky = $('#t-bluesky').checked;
  // O site recebe o post só com uma cobertura ativa (cada cobertura é uma página).
  const toSite = $('#t-site').checked && Boolean(state.status?.coverage?.active);
  const toX = xOn();
  const toMastodon = mastodonOn();
  const toTiktok = tiktokOn();
  const xt = toX ? xText() : '';
  if (!toThreads && !toBsky && !toMastodon && !toSite && !toX && !toTiktok) return toast('Escolha pelo menos um destino.');
  if (toX && xLength(xt) > X_MAX) return toast(`A versão para o X passa de ${X_MAX} caracteres.`);
  if (state.media.some((m) => m.status === 'uploading' || m.status === 'preparing')) return toast('Aguarde o envio das mídias terminar.');
  if (state.media.some((m) => m.status === 'failed')) return toast('Remova as mídias com erro antes de publicar.');
  const media = state.media.map(({ key, kind, mime, width, height, alt }) => ({ key, kind, mime, width, height, alt }));
  if (!text && !media.length) return toast('Escreva algo ou anexe uma mídia.');
  if (tiktokProblem()) return toast(tiktokProblem());
  if (toThreads && glen(text) > THREADS_MAX) return toast(`Texto passa de ${THREADS_MAX} caracteres para o Threads.`);

  state.busy = true;
  $('#publish').disabled = true;
  $('#progress').innerHTML = '';
  const result = { text: finalText() };
  const jobs = [];

  const inThread = threadOn();
  const threadsInThread = inThread && state.status?.threads?.canReply !== false;

  if (toThreads) {
    const row = progressRow('Threads');
    jobs.push(postThreads(text, media, row.set, threadsInThread, tags)
      .then((r) => { row.ok(r.url); result.threads = r.url || 'ok'; })
      .catch((err) => { row.bad(err.message); result.threadsError = err.message; }));
  }
  if (toBsky) {
    const row = progressRow('Bluesky');
    row.set(media.length ? 'Enviando mídia…' : 'Publicando…');
    jobs.push(api('/api/bluesky/post', { text, tags, final, media, thread: inThread })
      .then((r) => { row.ok(r.url); result.bluesky = r.url; if (r.note) toast(r.note); })
      .catch((err) => { row.bad(err.message); result.blueskyError = err.message; }));
  }

  if (toMastodon) {
    const row = progressRow('Mastodon');
    row.set(media.length ? 'Enviando mídia…' : 'Publicando…');
    jobs.push(api('/api/mastodon/post', { text, tags, final, media, thread: inThread })
      .then((r) => { row.ok(r.url); result.mastodon = r.url; if (r.note) toast(r.note); })
      .catch((err) => { row.bad(err.message); result.mastodonError = err.message; }));
  }

  if (toSite) {
    const row = progressRow('Site');
    row.set('Publicando…');
    jobs.push(api('/api/site/post', { text, media, game: state.game, lnbId: state.lnb?.id || null })
      .then((r) => { row.ok(r.url); result.site = r.url; })
      .catch((err) => { row.bad(err.message); result.siteError = err.message; }));
  }

  if (toX && xViaApi()) {
    const row = progressRow('X');
    row.set(media.length ? 'Enviando mídia…' : inThread ? 'Respondendo no fio…' : 'Publicando…');
    jobs.push(api('/api/x/post', { text: xt, media, thread: inThread })
      .then((r) => { row.ok(r.url); result.x = r.url || true; if (r.note) toast(r.note); })
      .catch((err) => { row.bad(err.message); result.xError = err.message; }));
  } else if (toX) {
    const row = progressRow('X');
    row.set('Enviando ao Buffer…');
    jobs.push(api('/api/buffer/post', { text: xt, media })
      .then(() => { row.ok(null); row.set('Enviado pelo Buffer ✓'); result.x = true; })
      .catch((err) => { row.bad(err.message); result.xError = err.message; }));
  }

  if (toTiktok) {
    const row = progressRow('TikTok');
    row.set('Enviando o vídeo ao Buffer…');
    jobs.push(api('/api/tiktok/post', { text, tags, media })
      .then(() => { row.ok(null); row.set('Enviado pelo Buffer ✓'); result.tiktok = true; })
      .catch((err) => { row.bad(err.message); result.tiktokError = err.message; }));
  }

  await Promise.all(jobs);
  state.busy = false;
  $('#publish').disabled = false;

  const anyOk = result.threads || result.bluesky || result.mastodon || result.site || result.x || result.tiktok;
  const anyFail = result.threadsError || result.blueskyError || result.mastodonError || result.siteError || result.xError || result.tiktokError;
  if (anyOk) {
    api('/api/history', { text: (result.threads || result.bluesky || result.mastodon || result.site || result.tiktok ? text : xt).slice(0, 200), threads: result.threads, bluesky: result.bluesky, mastodon: result.mastodon, site: result.site, x: result.x, tiktok: result.tiktok })
      .then((h) => renderHistory(h.items)).catch(() => {});
    if (inThread) refreshThread().catch(() => {});
  }
  if (anyOk && !anyFail) {
    lastPublishedText = result.text;
    $('#text').value = '';
    state.media = [];
    renderMedia();
    resetX();
    resetTiktok();
    onTextChange();
    navigator.vibrate?.([20, 40, 20]);
    toast('Publicado!');
  }
});

// ---------- Histórico ----------
function renderHistory(items = []) {
  $('#history').innerHTML = items.map((h) => `
    <li>${esc(h.text)}
      <div class="meta">
        <span>${new Date(h.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        ${h.threads && h.threads !== 'ok' ? `<a href="${esc(h.threads)}" target="_blank" rel="noopener">Threads ↗</a>` : h.threads ? '<span>Threads ✓</span>' : ''}
        ${h.bluesky ? `<a href="${esc(h.bluesky)}" target="_blank" rel="noopener">Bluesky ↗</a>` : ''}
        ${h.mastodon ? `<a href="${esc(h.mastodon)}" target="_blank" rel="noopener">Mastodon ↗</a>` : ''}
        ${h.site ? `<a href="${esc(h.site)}" target="_blank" rel="noopener">Site ↗</a>` : ''}
        ${typeof h.x === 'string' ? `<a href="${esc(h.x)}" target="_blank" rel="noopener">X ↗</a>` : h.x ? '<span>X ✓</span>' : ''}
        ${h.tiktok ? '<span>TikTok ✓</span>' : ''}
      </div>
    </li>`).join('');
}

// Funções compartilhadas com o editor do blog (editor.js).
window.NQ = {
  api, toast, esc, compressImage, postThreads, threadOn, state, lnbRefresh, copyText,
  finalText, bodyText, tagsValue, mastodonOn, xLength, X_MAX, glen, xOn, xText, renderX, resetX, tiktokOn, tiktokProblem, renderTiktok, resetTiktok, renderMedia, renderWarnings, onTextChange, refreshThread, renderHistory,
};

// ---------- Início ----------
async function boot() {
  try {
    await refreshStatus();
  } catch (err) {
    // 401 já abre o login; outros erros (ex.: app sem senha configurada) aparecem lá também.
    showLogin();
    if (err.message !== 'Sessão expirada.') $('#login-error').textContent = err.message;
    return;
  }
  showApp();
  window.dispatchEvent(new Event('nq:ready'));
  renderGame();
  onTextChange();
  renderLnb();
  lnbStartPolling();
  api('/api/history').then((h) => renderHistory(h.items)).catch(() => {});

  const q = new URLSearchParams(location.search);
  if (q.has('threads')) {
    const r = q.get('threads');
    toast(r === 'ok' ? 'Threads conectado!' : `Threads: ${q.get('msg') || r}`, 6000);
    history.replaceState(null, '', '/');
  }
}

boot();

// No computador: Ctrl+Enter (ou ⌘+Enter) publica direto da caixa de texto.
for (const id of ['#text', '#x-text']) {
  $(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !state.busy) {
      e.preventDefault();
      $('#publish').click();
    }
  });
}


// ---------- Menções por rede ----------
// O mesmo @ vale numa rede e não na outra (ex.: @nbb existe no Threads e no X,
// mas não no Bluesky). Cada apelido aponta para o perfil de cada rede; sem
// perfil naquela rede, sai só o nome.
function mentionRow(m = {}) {
  return `<div class="mention-row">
    <input data-f="key" placeholder="apelido" value="${esc(m.key || '')}" aria-label="Apelido (o que você digita depois do @)">
    <input data-f="name" placeholder="Nome" value="${esc(m.name || '')}" aria-label="Nome por extenso">
    <input data-f="threads" placeholder="Threads" value="${esc(m.threads || '')}" aria-label="Perfil no Threads">
    <input data-f="bluesky" placeholder="Bluesky" value="${esc(m.bluesky || '')}" aria-label="Perfil no Bluesky (ex.: fulano.bsky.social)">
    <input data-f="x" placeholder="X" value="${esc(m.x || '')}" aria-label="Perfil no X">
    <input data-f="mastodon" placeholder="Mastodon" value="${esc(m.mastodon || '')}" aria-label="Perfil no Mastodon (ex.: fulano@mastodon.social)">
    <button type="button" class="link small danger" data-rm aria-label="Remover">×</button>
  </div>`;
}

$('#mentions-open').addEventListener('click', async () => {
  let list = [];
  try { list = (await api('/api/mentions')).mentions; } catch (err) { return toast(err.message); }
  openDialog('Menções por rede', `
    <p class="small" style="color:var(--muted);margin-top:0">Escreva <strong>@apelido</strong> no post e cada rede recebe o perfil certo. Sem perfil numa rede, sai o nome (ex.: "NBB"). Perfis sem o @.</p>
    <div class="mention-head"><span>Apelido</span><span>Nome</span><span>Threads</span><span>Bluesky</span><span>X</span><span>Mastodon</span><span></span></div>
    <div id="mention-rows">${(list.length ? list : [{}]).map(mentionRow).join('')}</div>
    <div class="mention-actions">
      <button type="button" id="mention-add" class="ghost small">＋ Adicionar</button>
      <button type="button" id="mention-save" class="primary small-btn">Salvar</button>
    </div>`);
  $('#account-dialog').classList.add('wide');
  $('#account-dialog').addEventListener('close', () => $('#account-dialog').classList.remove('wide'), { once: true });
  $('#mention-add').onclick = () => $('#mention-rows').insertAdjacentHTML('beforeend', mentionRow());
  $('#mention-rows').onclick = (e) => { if (e.target.closest('[data-rm]')) e.target.closest('.mention-row').remove(); };
  $('#mention-save').onclick = async () => {
    const rows = [...document.querySelectorAll('#mention-rows .mention-row')].map((r) => Object.fromEntries(
      [...r.querySelectorAll('input')].map((i) => [i.dataset.f, i.value.trim()]),
    )).filter((m) => m.key);
    try {
      const { mentions } = await api('/api/mentions', { mentions: rows }, 'PUT');
      toast(`${mentions.length} ${mentions.length === 1 ? 'menção salva' : 'menções salvas'}.`);
      $('#account-dialog').close();
    } catch (err) { toast(err.message); }
  };
});


// ---------- Novidades (CHANGELOG.md) ----------
function renderMarkdown(md) {
  const inline = (t) => esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  let html = '';
  let list = null; // 'ul' | 'ol'
  let table = [];
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
  const closeTable = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !/^\|[\s:|-]+\|$/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())));
    const [head, ...body] = rows;
    html += `<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    table = [];
  };
  for (const line of md.split('\n')) {
    if (/^\|.*\|\s*$/.test(line)) { closeList(); table.push(line.trim()); continue; }
    closeTable();
    const item = line.match(/^(- |\d+\. )(.*)$/);
    if (item) {
      const kind = item[1] === '- ' ? 'ul' : 'ol';
      if (list !== kind) { closeList(); html += `<${kind}>`; list = kind; }
      html += `<li>${inline(item[2])}</li>`;
      continue;
    }
    closeList();
    if (/^## /.test(line)) html += `<h3>${inline(line.slice(3))}</h3>`;
    else if (/^# /.test(line)) continue; // o título já está no diálogo
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  closeList();
  closeTable();
  return html;
}

/** Abre um .md de /public num diálogo largo (novidades, ajudas). */
async function openMarkdownDialog(title, path) {
  const md = await (await fetch(path, { cache: 'no-store' })).text();
  openDialog(title, `<div class="changelog">${renderMarkdown(md)}</div>`);
  $('#account-dialog').classList.add('wide');
  $('#account-dialog').addEventListener('close', () => $('#account-dialog').classList.remove('wide'), { once: true });
}

$('#changelog-open').addEventListener('click', () => {
  openMarkdownDialog('Novidades do Nas Quadras', '/CHANGELOG.md').catch(() => toast('Não consegui abrir as novidades.'));
});

$('#thread-x-help').addEventListener('click', () => {
  openMarkdownDialog('Fio no X: como usar', '/ajuda-fio-x.md').catch(() => toast('Não consegui abrir a ajuda.'));
});

// ---------- App instalado (Tela de Início) e aviso de sem conexão ----------
(() => {
  const bar = document.getElementById('offline-bar');
  const sync = () => { if (bar) bar.hidden = navigator.onLine; };
  addEventListener('online', sync);
  addEventListener('offline', sync);
  sync();
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
