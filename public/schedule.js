// Agendamento de posts do Ao vivo: horário, fio da cobertura e X pelo Buffer.
// Usa as funções do app expostas em window.NQ (app.js).

const $ = (sel) => document.querySelector(sel);
const NQ = () => window.NQ;

let rows = { pending: [], done: [] };
let bufferOn = false;
let editingId = null;

const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtWhen = (ms) => new Date(ms).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const MODE = { start: '🧵 abre a cobertura', reply: '↳ no fio', none: 'solto' };

function targets() {
  return { threads: $('#t-threads').checked, bluesky: $('#t-bluesky').checked, mastodon: NQ().mastodonOn(), site: $('#t-site').checked, tiktok: NQ().tiktokOn(), tags: NQ().tagsValue() };
}

function renderTargets() {
  const t = targets();
  const names = [t.threads && 'Threads', t.bluesky && 'Bluesky', t.mastodon && 'Mastodon', t.site && 'Site', NQ().xOn() && 'X (Buffer)', t.tiktok && 'TikTok (Buffer)'].filter(Boolean);
  $('#sched-targets').textContent = names.join(', ') || 'nenhum';
  $('#sched-x-note').hidden = !NQ().xOn();
  $('#sched-tiktok-note').hidden = !t.tiktok;
}

function renderThreadNote() {
  const mode = $('#sched-thread').value;
  $('#sched-title-row').hidden = mode !== 'start';
  $('#sched-thread-note').textContent = {
    start: 'No horário, este post abre o fio da cobertura no Threads e no Bluesky e cria a página do jogo no site. Se houver outra cobertura ativa, ela é encerrada.',
    reply: 'Sai como resposta no fio da cobertura ativa no horário (se não houver cobertura, sai solto).',
    none: 'Sai como post avulso, fora do fio.',
  }[mode];
}

function defaultTitle() {
  const g = NQ().state.game || {};
  return g.away || g.home ? `${g.away || 'Mandante'} x ${g.home || 'Visitante'}` : '';
}

function openPanel(row = null) {
  editingId = row?.id || null;
  $('#sched-heading').textContent = row ? 'Editar agendamento' : 'Agendar post';
  $('#sched-save').textContent = row ? 'Salvar alterações' : 'Agendar';
  const last = rows.pending.filter((r) => r.id !== editingId).at(-1);
  let when = row?.run_at;
  // Sem horário: o mesmo do último agendado (entra na sequência), ou daqui a ~30 min (múltiplo de 5).
  if (!when) when = last && last.run_at > Date.now() + 60_000 ? last.run_at : Math.ceil((Date.now() + 30 * 60_000) / 300_000) * 300_000;
  $('#sched-at').value = toLocalInput(when);
  const hasStart = rows.pending.some((r) => r.thread === 'start' && r.id !== editingId);
  $('#sched-thread').value = row?.thread || (NQ().tiktokOn() ? 'none' : hasStart ? 'reply' : 'start');
  $('#sched-title').value = row?.title || defaultTitle();
  renderThreadNote();
  renderTargets();
  $('#sched-more').hidden = Boolean(row);
  renderSeqNote();
  $('#sched-panel').hidden = false;
  $('#sched-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closePanel() {
  $('#sched-panel').hidden = true;
  editingId = null;
}

/** Quantos posts já estão agendados no horário escolhido (a sequência). */
function sameTime() {
  const at = new Date($('#sched-at').value).getTime();
  return rows.pending.filter((r) => r.run_at === at && r.id !== editingId).length;
}

function renderSeqNote() {
  const n = editingId ? 0 : sameTime();
  const el = $('#sched-seq-note');
  el.hidden = !n;
  if (n) {
    el.textContent = `Sequência: ${n} ${n === 1 ? 'post já agendado' : 'posts já agendados'} neste horário. Este sai como o ${n + 1}º, segundos depois do anterior.`
      + (NQ().xOn() ? ` No X, ${n} min depois do 1º.` : '');
  }
}

$('#sched-open').addEventListener('click', () => {
  if (!$('#sched-panel').hidden && !editingId) return closePanel();
  openPanel();
});
$('#sched-close').addEventListener('click', closePanel);
$('#sched-thread').addEventListener('change', renderThreadNote);
$('#sched-at').addEventListener('change', renderSeqNote);
['#t-threads', '#t-bluesky', '#t-mastodon', '#t-site', '#t-x', '#t-tiktok'].forEach((id) => $(id).addEventListener('change', () => { renderTargets(); renderSeqNote(); }));
// Vídeo para o TikTok é post solto, a menos que você escolha outra opção.
$('#t-tiktok').addEventListener('change', () => {
  if ($('#t-tiktok').checked && !$('#sched-panel').hidden && !editingId) { $('#sched-thread').value = 'none'; renderThreadNote(); }
});
async function save({ more = false } = {}) {
  const st = NQ().state;
  if (st.media.some((m) => m.status === 'uploading' || m.status === 'preparing')) return NQ().toast('Aguarde o envio das mídias terminar.');
  if (st.media.some((m) => m.status === 'failed')) return NQ().toast('Remova as mídias com erro antes de agendar.');
  const runAt = new Date($('#sched-at').value).getTime();
  if (!Number.isFinite(runAt)) return NQ().toast('Escolha a data e a hora.');
  const xOn = NQ().xOn();
  const xText = NQ().xText();
  if (xOn && NQ().xLength(xText) > NQ().X_MAX) return NQ().toast(`A versão para o X passa de ${NQ().X_MAX} caracteres.`);
  if (NQ().tiktokProblem()) return NQ().toast(NQ().tiktokProblem());
  const payload = {
    runAt,
    text: NQ().bodyText(),
    media: st.media.map(({ key, kind, mime, width, height, alt }) => ({ key, kind, mime, width, height, alt })),
    targets: targets(),
    thread: $('#sched-thread').value,
    title: $('#sched-title').value.trim(),
    lnbId: st.lnb?.id || null,
    x: xOn ? { text: xText } : null,
  };
  $('#sched-save').disabled = true;
  $('#sched-more').disabled = true;
  try {
    const saved = editingId
      ? await NQ().api(`/api/schedule/${editingId}`, payload, 'PUT')
      : await NQ().api('/api/schedule', payload);
    if (!more) closePanel();
    $('#text').value = '';
    st.media = [];
    NQ().renderMedia();
    NQ().resetX();
    NQ().resetTiktok();
    NQ().onTextChange();
    await refresh();
    if (more) {
      // Mesmo horário, agora respondendo no fio: é só escrever o próximo.
      $('#sched-thread').value = 'reply';
      renderThreadNote();
      renderSeqNote();
      $('#text').focus();
      NQ().toast(`${sameTime()}º post da sequência agendado para ${fmtWhen(saved.run_at)}. Escreva o próximo.`, 5000);
    } else {
      NQ().toast(`Agendado para ${fmtWhen(saved.run_at)}.${saved.buffer_id ? ' O X foi para a fila do Buffer.' : ''}${saved.targets?.tiktokId ? ' O vídeo está na fila do TikTok.' : ''}`, 5000);
    }
  } catch (err) {
    NQ().toast(err.message, 6000);
  } finally {
    $('#sched-save').disabled = false;
    $('#sched-more').disabled = false;
  }
}
$('#sched-save').addEventListener('click', () => save());
$('#sched-more').addEventListener('click', () => save({ more: true }));

// ---------- Lista ----------

function dests(r) {
  const t = r.targets || {};
  return [t.threads && 'Threads', t.bluesky && 'Bluesky', t.mastodon && 'Mastodon', t.site && 'Site', r.x_text != null && 'X', t.tiktok && 'TikTok'].filter(Boolean).join(' · ');
}

function resultLinks(r) {
  const x = r.result || {};
  const esc = NQ().esc;
  const parts = [];
  if (x.threads) parts.push(x.threads !== 'ok' ? `<a href="${esc(x.threads)}" target="_blank" rel="noopener">Threads ↗</a>` : 'Threads ✓');
  if (x.bluesky) parts.push(`<a href="${esc(x.bluesky)}" target="_blank" rel="noopener">Bluesky ↗</a>`);
  if (x.mastodon) parts.push(`<a href="${esc(x.mastodon)}" target="_blank" rel="noopener">Mastodon ↗</a>`);
  if (x.site) parts.push(`<a href="${esc(x.site)}" target="_blank" rel="noopener">Site ↗</a>`);
  if (r.buffer_id) parts.push('X pelo Buffer');
  if (r.targets?.tiktokId) parts.push('TikTok pelo Buffer');
  const errs = ['threads', 'bluesky', 'mastodon', 'site'].filter((k) => x[`${k}Error`]).map((k) => `${k}: ${x[`${k}Error`]}`);
  if (x.error) errs.push(x.error);
  return parts.join(' · ') + (errs.length ? `<span class="sched-err">Falhou — ${esc(errs.join('; '))}</span>` : '');
}

function render() {
  const esc = NQ().esc;
  const all = [...rows.pending, ...rows.done];
  // Posts pendentes no mesmo horário: "sequência 2/3".
  const groups = new Map();
  for (const r of rows.pending) groups.set(r.run_at, [...(groups.get(r.run_at) || []), r.id]);
  const seqLabel = (r) => {
    const g = r.status === 'pending' || r.status === 'sending' ? groups.get(r.run_at) : null;
    return g && g.length > 1 ? ` <span class="seq">· sequência ${g.indexOf(r.id) + 1}/${g.length}</span>` : '';
  };
  $('#sched-wrap').hidden = !all.length;
  $('#sched-list').innerHTML = all.map((r) => {
    const pending = r.status === 'pending';
    const label = { pending: '', sending: 'Publicando…', sent: 'Publicado', partial: 'Publicado em parte', error: 'Erro' }[r.status] || '';
    const media = r.media?.length ? ` · ${r.media.length} ${r.media.length === 1 ? 'mídia' : 'mídias'}` : '';
    return `<li class="sched-item ${r.status}" data-id="${r.id}">
      <div class="sched-when"><strong>${esc(fmtWhen(r.run_at))}</strong> <span>${MODE[r.thread] || ''}${r.thread === 'start' && r.title ? ` · ${esc(r.title)}` : ''}</span>${seqLabel(r)}</div>
      <div class="sched-text">${esc(r.text || r.x_text || '(só mídia)')}</div>
      <div class="meta"><span>${esc(dests(r))}${media}</span>${label ? `<span class="badge ${r.status === 'sent' ? 'published' : r.status === 'pending' ? '' : 'draft'}">${label}</span>` : ''}</div>
      ${pending ? '' : `<div class="meta">${resultLinks(r)}</div>`}
      <div class="sched-actions">
        ${pending ? `<button type="button" class="link small" data-act="now">Publicar agora</button>
          <button type="button" class="link small" data-act="edit">Editar</button>
          <button type="button" class="link small danger" data-act="cancel">Cancelar</button>`
        : r.status === 'sending' ? '' : '<button type="button" class="link small" data-act="cancel">Tirar da lista</button>'}
      </div>
    </li>`;
  }).join('');
}

let lastPendingDue = 0;
async function refresh() {
  const data = await NQ().api('/api/schedule');
  const hadDue = rows.pending.some((r) => r.run_at <= Date.now());
  rows = { pending: data.pending, done: data.done };
  bufferOn = data.buffer;
  if (!bufferChecked) { NQ().state.buffer = bufferOn; NQ().state.tiktok = Boolean(data.tiktok); NQ().renderX(); NQ().renderTiktok(); }
  render();
  // Algo saiu desde a última olhada: atualiza o fio e o histórico.
  if (hadDue || data.done.some((r) => r.updated_at > lastPendingDue)) {
    NQ().refreshThread().catch(() => {});
    NQ().api('/api/history').then((h) => NQ().renderHistory(h.items)).catch(() => {});
  }
  lastPendingDue = Math.max(lastPendingDue, ...data.done.map((r) => r.updated_at), 0);
}

$('#sched-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = Number(btn.closest('li').dataset.id);
  const row = [...rows.pending, ...rows.done].find((r) => r.id === id);
  const act = btn.dataset.act;
  try {
    if (act === 'cancel') {
      const pending = row?.status === 'pending';
      if (pending && !confirm(`Cancelar o post de ${fmtWhen(row.run_at)}?${row.buffer_id || row.targets?.tiktokId ? ' Ele também sai da fila do Buffer.' : ''}`)) return;
      const r = await NQ().api(`/api/schedule/${id}`, undefined, 'DELETE');
      if (r.note) NQ().toast(r.note, 7000); else if (pending) NQ().toast('Agendamento cancelado.');
    } else if (act === 'now') {
      if (!confirm('Publicar este post agora?')) return;
      btn.disabled = true;
      NQ().toast('Publicando…');
      const r = await NQ().api(`/api/schedule/${id}/now`, {});
      const viaBuffer = [row?.buffer_id && 'X', row?.targets?.tiktokId && 'TikTok'].filter(Boolean).join(' e ');
      const xNote = viaBuffer ? ` No Buffer, segue no horário marcado: ${viaBuffer}.` : '';
      NQ().toast(r.status === 'sent' ? `Publicado!${xNote}` : `Publicado com falhas: veja na lista.${xNote}`, 6000);
    } else if (act === 'edit') {
      const st = NQ().state;
      if (($('#text').value.trim() || st.media.length) && !confirm('Substituir o texto e as mídias da caixa pelo post agendado?')) return;
      let text = row.text;
      if (row.targets.tags != null) {
        // Agendamento novo: texto e hashtags guardados separados.
        $('#auto-tags').checked = Boolean(row.targets.tags);
        if (row.targets.tags) $('#tags').value = row.targets.tags;
        $('#tags').dispatchEvent(new Event('input')); $('#auto-tags').dispatchEvent(new Event('change'));
      } else {
        // Agendamento antigo: as hashtags estão no fim do texto.
        const tags = $('#tags').value.trim();
        if ($('#auto-tags').checked && tags && text.endsWith(tags)) text = text.slice(0, -tags.length).trim();
        else if ($('#auto-tags').checked) { $('#auto-tags').checked = false; $('#auto-tags').dispatchEvent(new Event('change')); }
      }
      $('#text').value = text;
      st.media = (row.media || []).map((m) => ({ ...m, id: crypto.randomUUID(), status: 'ready', progress: 1, preview: `/m/${m.key}` }));
      $('#t-threads').checked = !!row.targets.threads;
      $('#t-bluesky').checked = !!row.targets.bluesky;
      $('#t-site').checked = !!row.targets.site;
      if (!$('#t-mastodon').disabled) $('#t-mastodon').checked = !!row.targets.mastodon;
      $('#t-x').checked = row.x_text != null;
      if (!$('#t-tiktok').disabled) $('#t-tiktok').checked = !!row.targets.tiktok;
      NQ().renderMedia(); NQ().onTextChange();
      // Versão do X diferente do texto do post: abre a caixa com ela.
      if (row.x_text != null && row.x_text !== row.text) { $('#x-text').value = row.x_text; $('#x-text').dispatchEvent(new Event('input')); }
      NQ().renderWarnings();
      openPanel(row);
      return;
    }
  } catch (err) {
    NQ().toast(err.message, 6000);
  }
  await refresh().catch(() => {});
});

// Confere a conexão com o Buffer uma vez por sessão.
let bufferChecked = false;
async function checkBuffer() {
  if (bufferChecked || !bufferOn) return;
  bufferChecked = true;
  const r = await NQ().api('/api/buffer/check');
  NQ().state.buffer = r.ok;
  NQ().state.tiktok = Boolean(r.tiktok?.ok);
  NQ().renderTiktok();
  NQ().renderX();
  NQ().renderWarnings();
  if (!r.ok) NQ().toast(`Buffer: ${r.error}`, 7000);
  else if (r.tiktok?.error) NQ().toast(`TikTok: ${r.tiktok.error}`, 7000);
}

window.addEventListener('nq:ready', () => {
  refresh().then(checkBuffer).catch(() => {});
  setInterval(() => { if (!document.hidden && !$('#app').hidden) refresh().catch(() => {}); }, 30_000);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && window.NQ) refresh().catch(() => {}); });
