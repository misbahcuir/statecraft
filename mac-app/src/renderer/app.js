{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STORE = 'igaic-radar-ui-v2';

const NEWS_RANGES = [[1, 'Today'], [3, '3 days'], [4, '4 days'], [7, 'Week'], [30, 'Month']];
const RES_RANGES = [[1, 'Today'], [3, '3 days'], [7, 'Week'], [30, 'Month'], [90, '3 months'], [365, 'Year']];
const STOP = new Set(('the a an and or of to in on for with at by from as is are was were be been it its this that these those after over into about amid says said say new will can could would should may might than more most how why what who when where which not but has have had his her their our your you we they he she them us vs via up out off just also ai artificial intelligence a.i. news live video watch report opinion analysis world first year years week day today amp it\'s get gets make makes could use using used one two three big top latest people').split(' '));
const VOCAB = ['governance', 'regulation', 'EU AI Act', 'geopolitics', 'China', 'United States', 'European Union', 'Global South', 'Africa', 'India', 'national security', 'military', 'autonomous weapons', 'diplomacy', 'international cooperation', 'United Nations', 'sovereignty', 'democracy', 'elections', 'disinformation', 'deepfakes', 'surveillance', 'human rights', 'ethics', 'accountability', 'transparency', 'trust', 'fairness', 'bias', 'labour', 'inequality', 'public sector', 'public administration', 'law', 'liability', 'copyright', 'privacy', 'data protection', 'risk', 'safety', 'generative AI', 'large language models', 'ChatGPT', 'chips', 'export controls', 'climate', 'health', 'education', 'power', 'responsible AI', 'standards'];

const IR_PRESETS = ['Great power', 'China', 'United States', 'Russia', 'Ukraine', 'Middle East', 'South Asia', 'Bangladesh', 'Global South', 'United Nations', 'security', 'nuclear', 'trade', 'climate', 'migration', 'human rights', 'peace', 'regional'];
let defaults = { journals: [], themes: [], presets: [], outlets: [] };
let settings = {};
let library = { folders: [], items: [] };
const ui = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const S = {
  tab: ui.tab || 'news',
  mode: ui.mode === 'ir' ? 'ir' : 'ai',
  irLevel: ui.irLevel || 'Q1',
  news: { days: ui.newsDays || 1, outlets: 'all', sort: 'new', theme: null, word: null, query: '', data: null, loading: false, run: 0 },
  res: { days: ui.resDays || 30, scope: ['s2', 'scholar'].includes(ui.resScope) ? ui.resScope : 'journals', journal: '', sort: 'newest', oa: false, query: '', preset: null, keywords: new Set(), items: [], errors: [], done: 0, total: 0, loading: false, run: 0, loadedKey: '' },
  lib: { folder: 'all' }
};
let filterText = '';
function persist() { try { localStorage.setItem(STORE, JSON.stringify({ tab: S.tab, mode: S.mode, irLevel: S.irLevel, newsDays: S.news.days, resDays: S.res.days, resScope: S.res.scope })); } catch {} }

// ---------- helpers ----------
function timeAgo(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `${Math.max(m, 1)} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
function dayLabel(d) {
  const x = new Date(d); const t = new Date(); const y = new Date(Date.now() - 86400e3);
  if (x.toDateString() === t.toDateString()) return 'Today';
  if (x.toDateString() === y.toDateString()) return 'Yesterday';
  return x.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}
const fmtDate = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const isoDay = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function hl(text) {
  const t = esc(text);
  const words = filterText.split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return t;
  return t.replace(new RegExp(`(${words.map(w => reEsc(esc(w))).join('|')})`, 'gi'), '<mark>$1</mark>');
}
const matchesFilter = s => !filterText || filterText.toLowerCase().split(/\s+/).every(w => s.toLowerCase().includes(w));
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
function spin(on) { $('refresh').classList.toggle('spin', !!on); }
function skeleton(n, withLead) {
  const w = () => 40 + Math.round(Math.random() * 50);
  return (withLead ? '<div class="sk sk-lead"></div>' : '') + Array.from({ length: n }, () =>
    `<div class="sk-item"><div class="sk" style="height:18px;width:${w() + 10}%"></div><div class="sk" style="height:12px;width:${w() - 20}%"></div><div class="sk" style="height:12px;width:${w()}%"></div></div>`).join('');
}
// A small in-app prompt (no browser alert or confirm boxes).
function askText(title, value = '', okLabel = 'OK') {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2 style="font-size:17px">${esc(title)}</h2><input name="v" value="${esc(value)}" autofocus><div class="row end"><button value="cancel" class="btn">Cancel</button><button value="ok" class="btn primary">${esc(okLabel)}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? d.querySelector('input').value.trim() : null; d.remove(); resolve(v || null); });
    d.showModal();
  });
}

// ---------- tabs and range ----------
function setTab(tab) {
  S.tab = tab; persist();
  document.querySelectorAll('[data-tab]').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('f-news').hidden = tab !== 'news'; $('f-research').hidden = tab !== 'research';
  for (const id of ['news', 'research', 'library']) {
    const v = $(id); v.hidden = id !== tab;
    if (id === tab) { v.style.animation = 'none'; void v.offsetWidth; v.style.animation = ''; }
  }
  $('side-folders').hidden = tab !== 'library';
  $('range').hidden = tab === 'library';
  $('refresh').hidden = tab === 'library';
  $('q').placeholder = tab === 'news' ? 'Filter stories. Press Enter to search all news' : tab === 'research' ? 'Filter papers. Press Enter to search the sources' : 'Search your library';
  $('q').value = tab === 'news' ? S.news.query : tab === 'research' ? S.res.query : '';
  filterText = '';
  renderRange();
  $('content').scrollTop = 0;
  if (tab === 'news') { if (!S.news.data && !S.news.loading) loadNews(); else renderNews(); }
  if (tab === 'research') { if (resKey() !== S.res.loadedKey && !S.res.loading) loadResearch(); else renderResearch(); }
  if (tab === 'library') renderLibrary();
}
function renderMode() {
  $('mode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.mode));
  $('ir-level-wrap').hidden = S.mode !== 'ir' || S.res.scope !== 'journals';
  $('ir-level').value = S.irLevel;
  for (const o of $('ir-level').options) { const n = defaults.irJournals.filter(j => (j.q || 'Q1') <= o.value).length; o.textContent = o.textContent.replace(/ \(\d+\)$/, '') + ` (${n})`; }
}
$('ir-level').addEventListener('change', e => { S.irLevel = e.target.value; persist(); loadResearch(); });
$('mode').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.v === S.mode) return;
  S.mode = b.dataset.v; persist(); renderMode();
  S.news.data = null; S.news.theme = null; S.news.word = null; S.res.loadedKey = ''; S.res.preset = null;
  if (S.tab === 'news') loadNews(); else if (S.tab === 'research') loadResearch();
});
function renderRange() {
  const el = $('range');
  const list = S.tab === 'research' ? RES_RANGES : NEWS_RANGES;
  const cur = S.tab === 'research' ? S.res.days : S.news.days;
  el.innerHTML = list.map(([v, l]) => `<button data-v="${v}" aria-pressed="${v == cur}">${esc(l)}</button>`).join('');
}
$('range').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const v = Number(b.dataset.v);
  [...$('range').children].forEach(c => c.setAttribute('aria-pressed', c === b));
  if (S.tab === 'news') { S.news.days = v; persist(); loadNews(); }
  else { S.res.days = v; persist(); loadResearch(); }
});

// ---------- news pictures ----------
const imgMemo = new Map(); // story url -> picture url ('' = none)
function picFor(it) { return it.image || imgMemo.get(it.url); }
function thumbHtml(k, it, cls) {
  const known = picFor(it);
  if (known === '') return '';
  return known ? `<img class="${cls}" data-read="${esc(k)}" src="${esc(known)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<img class="${cls} sk" data-read="${esc(k)}" data-imgfor="${esc(k)}" alt="" referrerpolicy="no-referrer">`;
}
const imgQueue = []; let imgActive = 0;
const io = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); imgQueue.push(e.target); }
  pumpImages();
}, { root: document.getElementById('content'), rootMargin: '400px' });
function pumpImages() {
  while (imgActive < 4 && imgQueue.length) {
    const el = imgQueue.shift();
    const it = register.get(el.dataset.imgfor);
    if (!it || !el.isConnected) continue;
    imgActive++;
    window.radar.image(it.url).then(r => {
      imgMemo.set(it.url, r.image || '');
      if (r.url && /news\.google\.com/.test(it.url)) realLink.set(it.url, r.url);
      document.querySelectorAll(`[data-imgfor="${CSS.escape(el.dataset.imgfor)}"]`).forEach(x => showPic(x, r.image));
    }).catch(() => showPic(el, '')).finally(() => { imgActive--; pumpImages(); });
  }
}
const realLink = new Map();
function showPic(el, src) {
  if (!src) { const item = el.closest('.item'); el.remove(); item?.classList.remove('has-img'); return; }
  el.addEventListener('load', () => el.classList.remove('sk'), { once: true });
  el.addEventListener('error', () => showPic(el, ''), { once: true });
  el.src = src;
}
function watchImages(root) {
  root.querySelectorAll('img[src]').forEach(el => { if (!el.dataset.imgfor) el.addEventListener('error', () => showPic(el, ''), { once: true }); });
  root.querySelectorAll('[data-imgfor]').forEach(el => io.observe(el));
}

// ---------- NEWS ----------
async function loadNews() {
  const N = S.news; const run = ++N.run;
  N.loading = true; spin(true);
  $('lead').innerHTML = ''; $('news-words').innerHTML = '';
  $('news-list').innerHTML = skeleton(7, !N.query); masonry($('news-list'));
  $('news-status').textContent = N.query ? `Searching news for “${N.query}”` : S.mode === 'ir' ? 'Collecting world politics news from 30+ outlets' : 'Collecting AI politics and policy news from 30+ outlets';
  try {
    const data = await window.radar.news({ days: N.days, query: N.query, mode: S.mode });
    if (run !== N.run) return;
    N.data = data;
  } catch (e) {
    if (run !== N.run) return;
    N.data = null;
    $('news-list').innerHTML = ''; masonry($('news-list'));
    $('news-status').innerHTML = `<span class="err">Could not load news: ${esc(e.message)}.</span> <button data-act="retry-news">Try again</button>`;
    return;
  } finally { if (run === N.run) { N.loading = false; spin(false); } }
  renderNews();
}

function newsWords(items) {
  const counts = new Map();
  for (const it of items) {
    const seen = new Set();
    for (const w of it.title.replace(/[‘’]/g, "'").split(/[^A-Za-z0-9'\-]+/)) {
      if (w.length < 3 || STOP.has(w.toLowerCase()) || /^\d+$/.test(w)) continue;
      const key = /^[A-Z]/.test(w) ? w : w.toLowerCase();
      if (!seen.has(key)) { seen.add(key); counts.set(key, (counts.get(key) || 0) + 1); }
    }
  }
  return [...counts].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 18);
}
function newsVisible() {
  const N = S.news;
  let items = N.data?.items || [];
  if (N.outlets === 'major') items = items.filter(i => i.tier === 3);
  else if (N.outlets !== 'all') items = items.filter(i => i.source === N.outlets);
  if (N.theme) items = items.filter(i => (i.themes || []).includes(N.theme));
  if (N.word) { const re = new RegExp(`\\b${reEsc(N.word)}\\b`, 'i'); items = items.filter(i => re.test(i.title)); }
  items = items.filter(i => matchesFilter(`${i.title} ${i.snippet} ${i.source}`));
  if (N.sort === 'top') items = [...items].sort((a, b) => (b.score || 0) - (a.score || 0) || new Date(b.published) - new Date(a.published));
  return items;
}
const register = new Map(); // id -> item, for buttons
const reg = (kind, it) => { const key = kind + ':' + it.id; register.set(key, { ...it, kind }); return key; };

function renderNews() {
  const N = S.news;
  if (N.loading) return;
  const d = N.data || { items: [], topPicks: [], errors: [] };
  const all = d.items;
  const sources = [...new Set(all.map(i => i.source))].sort();
  const sel = $('news-outlets');
  sel.innerHTML = `<option value="all">All (${sources.length})</option><option value="major">Major international</option>` +
    sources.map(s => `<option value="${esc(s)}">${esc(s)} (${all.filter(i => i.source === s).length})</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === N.outlets) ? N.outlets : 'all';
  $('news-sort').value = N.sort;

  $('news-themes').innerHTML = defaults.themes.map(t => {
    const n = all.filter(i => (i.themes || []).includes(t.id)).length;
    return n ? `<button data-theme="${esc(t.id)}" aria-pressed="${N.theme === t.id}">${esc(t.label)}<span class="n">${n}</span></button>` : '';
  }).join('');
  const words = newsWords(all);
  $('news-words').innerHTML = words.length ? '<span class="lbl">Trending</span>' + words.map(([w, n]) =>
    `<button class="chip" data-word="${esc(w)}" aria-pressed="${N.word === w}">${esc(w)}<span class="n">${n}</span></button>`).join('') : '';

  const rangeName = (NEWS_RANGES.find(r => r[0] == N.days) || [, ''])[1].toLowerCase();
  const errs = d.errors?.length ? ` <span class="err">${d.errors.length} source${d.errors.length > 1 ? 's' : ''} did not answer.</span>` : '';
  $('news-status').innerHTML = `${all.length} stories from ${sources.length} outlets${N.query ? `, matching “${esc(N.query)}”` : ''}, ${esc(rangeName)}. Updated ${d.fetchedAt ? new Date(d.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}.${errs}`;

  // Lead: today's top picks
  const showLead = !N.theme && !N.word && !filterText && N.outlets === 'all' && d.topPicks?.length;
  if (showLead) {
    const [first, ...rest] = d.topPicks.slice(0, 6);
    const k = reg('news', first);
    $('lead').innerHTML = `<div class="first">
        ${thumbHtml(k, first, 'pic')}
        <span class="cov">Top story · covered by ${first.coverage.length} outlet${first.coverage.length > 1 ? 's' : ''}</span>
        <h2><a data-read="${esc(k)}">${esc(first.title)}</a></h2>
        ${first.snippet ? `<p>${esc(first.snippet.slice(0, 260))}</p>` : ''}
        <span class="cov">${esc(first.coverage.slice(0, 6).join(', '))}${first.coverage.length > 6 ? ' and more' : ''}</span>
      </div>
      <ol class="rest">${rest.map(p => `<li><div><a data-read="${esc(reg('news', p))}">${esc(p.title)}</a><span>${esc(p.source)} · ${p.coverage.length} outlet${p.coverage.length > 1 ? 's' : ''}</span></div></li>`).join('')}</ol>`;
    watchImages($('lead'));
  } else $('lead').innerHTML = '';

  const items = newsVisible();
  if (!items.length) {
    $('news-list').innerHTML = `<p class="empty">${all.length ? 'No stories match these filters. Clear a topic or word to see more.' : 'No stories found for this time range. Try a longer range.'}</p>`; masonry($('news-list'));
    return;
  }
  let html = ''; let lastDay = '';
  for (const it of items.slice(0, 400)) {
    const day = N.sort === 'new' ? dayLabel(it.published) : '';
    if (day && day !== lastDay) { html += `<h3 class="day">${esc(day)}</h3>`; lastDay = day; }
    const k = reg('news', it);
    const also = it.coverage && it.coverage.length > 1 ? `<span>also in ${esc(it.coverage.filter(c => c !== it.source).slice(0, 3).join(', '))}</span>` : '';
    const th = thumbHtml(k, it, 'thumb');
    html += `<article class="item${th ? ' has-img' : ''}">
      ${th}
      <a class="t" data-read="${esc(k)}">${hl(it.title)}</a>
      <div class="meta"><span class="src">${esc(it.source)}</span><span>${esc(timeAgo(it.published))}</span>${also}</div>
      ${it.snippet ? `<p class="snip">${hl(it.snippet.slice(0, 280))}</p>` : ''}
      <div class="acts"><button class="btn" data-read="${esc(k)}">Read</button><button class="btn ${savedId('news', it.id) ? 'on' : ''}" data-save="${esc(k)}">${savedId('news', it.id) ? 'Saved' : 'Save'}</button><button class="btn" data-copy="${esc(safeUrl(it.url))}">Copy link</button></div>
    </article>`;
  }
  $('news-list').innerHTML = html; masonry($('news-list'));
  watchImages($('news-list'));
}

$('news-themes').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (!b) return; S.news.theme = S.news.theme === b.dataset.theme ? null : b.dataset.theme; renderNews(); });
$('news-words').addEventListener('click', e => { const b = e.target.closest('[data-word]'); if (!b) return; S.news.word = S.news.word === b.dataset.word ? null : b.dataset.word; renderNews(); });
$('news-outlets').addEventListener('change', e => { S.news.outlets = e.target.value; renderNews(); });
$('news-sort').addEventListener('change', e => { S.news.sort = e.target.value; renderNews(); });

// ---------- RESEARCH ----------
function resRange() {
  const to = isoDay(Date.now());
  const from = isoDay(Date.now() - (S.res.days - 1) * 86400e3);
  return { from, to };
}
const resKey = () => [S.mode, S.irLevel, S.res.scope, S.res.days, S.res.query, journals().map(j => j.issn[0]).join()].join('|');
const journals = () => (S.mode === 'ir' ? defaults.irJournals.filter(j => (j.q || 'Q1') <= S.irLevel) : settings.journals && settings.journals.length ? settings.journals : defaults.journals);
function scholarUrl() {
  const q = S.res.query || 'artificial intelligence governance OR policy OR geopolitics';
  const y = new Date(Date.now() - (S.res.days - 1) * 86400e3).getFullYear();
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}&as_ylo=${y}&scisbd=1`;
}

async function loadResearch() {
  const R = S.res; const run = ++R.run;
  R.items = []; R.errors = []; R.done = 0; R.captcha = ''; R.loading = true; R.loadedKey = resKey();
  R.journal = ''; R.keywords.clear();
  spin(true);
  $('res-keywords').innerHTML = '';
  $('res-list').innerHTML = skeleton(8); masonry($('res-list'));
  const { from, to } = resRange();
  const seen = new Set();
  const add = list => { for (const p of list) { const k = p.doi || p.title.toLowerCase(); if (!seen.has(k)) { seen.add(k); R.items.push(p); } } };
  try {
    if (R.scope === 'scholar') {
      R.total = 1; progress();
      $('res-status').textContent = 'Searching Google Scholar';
      try {
        const r = await window.radar.scholar({ query: R.query, days: R.days, mode: S.mode });
        if (run !== R.run) return;
        if (r.captcha) { R.captcha = r.url; } else add(r.items);
      } catch (e) { if (run !== R.run) return; R.errors.push(`Google Scholar: ${e.message}`); }
      R.done = 1;
    } else if (R.scope === 's2') {
      R.total = 1; progress();
      $('res-status').textContent = 'Asking Semantic Scholar';
      try { add(await window.radar.s2({ from, to, query: R.query, mode: S.mode })); }
      catch (e) { R.errors.push(`Semantic Scholar: ${e.message}`); }
      if (run !== R.run) return;
      R.done = 1;
    } else {
      const list = journals(); R.total = list.length; progress();
      let next = 0;
      const worker = async () => {
        while (next < list.length) {
          const j = list[next++];
          try {
            const got = await window.radar.journal({ journal: j, from, to, query: R.query, mode: S.mode });
            if (run !== R.run) return;
            add(got);
          } catch (e) { if (run !== R.run) return; R.errors.push(`${j.name}: ${e.message}`); }
          R.done++; progress();
          renderResearch(true);
        }
      };
      await Promise.all(Array.from({ length: settings.email ? 5 : 3 }, worker));
      if (run !== R.run) return;
    }
  } finally { if (run === R.run) { R.loading = false; spin(false); $('res-progress').hidden = true; } }
  renderResearch();
}
function progress() {
  const R = S.res;
  $('res-progress').hidden = false;
  $('res-fill').style.width = `${R.total ? Math.round(100 * R.done / R.total) : 0}%`;
  $('res-ptext').textContent = R.scope === 'scholar' ? 'Searching Google Scholar' : R.scope === 's2' ? 'Searching Semantic Scholar' : `Reading journals: ${R.done} of ${R.total}`;
}

function presetMatch(p, preset) {
  const words = preset.toLowerCase().split(/\s+/).filter(w => !['ai', 'and', 'of', 'on', 'the'].includes(w));
  const text = `${p.title} ${p.abstract}`.toLowerCase();
  return words.every(w => text.includes(w.length > 6 ? w.slice(0, 6) : w));
}
const vocabRe = new Map(VOCAB.map(v => [v, new RegExp(`\\b${reEsc(v)}`, v === v.toLowerCase() ? 'i' : '')]));
function resVisible(ignoreJournal) {
  const R = S.res;
  let items = R.items;
  if (R.journal && !ignoreJournal) items = items.filter(p => p.journal === R.journal);
  if (R.oa) items = items.filter(p => p.openAccess || p.pdf);
  if (R.preset) items = items.filter(p => presetMatch(p, R.preset));
  for (const k of R.keywords) { const re = vocabRe.get(k); items = items.filter(p => re.test(`${p.title} ${p.abstract}`)); }
  items = items.filter(p => matchesFilter(`${p.title} ${p.abstract} ${p.journal} ${(p.authors || []).join(' ')}`));
  return [...items].sort(R.sort === 'cited' ? (a, b) => (b.citations || 0) - (a.citations || 0) : (a, b) => (b.date || '').localeCompare(a.date || ''));
}

function renderResearch(partial) {
  const R = S.res;
  $('res-scope').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === R.scope));
  $('res-presets').innerHTML = (S.mode === 'ir' ? IR_PRESETS : defaults.presets).map(p => `<button data-preset="${esc(p)}" aria-pressed="${R.preset === p}">${esc(p)}</button>`).join('');
  $('res-sort').value = R.sort; $('res-oa').checked = R.oa;

  const base = resVisible(true);
  const js = new Map(); base.forEach(p => js.set(p.journal, (js.get(p.journal) || 0) + 1));
  const sel = $('res-journal');
  sel.innerHTML = `<option value="">All (${js.size})</option>` + [...js].sort((a, b) => b[1] - a[1]).map(([j, n]) => `<option value="${esc(j)}">${esc(j)} (${n})</option>`).join('');
  sel.value = js.has(R.journal) ? R.journal : '';

  const items = resVisible();
  const counts = VOCAB.map(v => [v, items.filter(p => vocabRe.get(v).test(`${p.title} ${p.abstract}`)).length]).filter(([v, n]) => n >= 2 || R.keywords.has(v)).sort((a, b) => b[1] - a[1]).slice(0, 20);
  $('res-keywords').innerHTML = counts.length ? '<span class="lbl">Keywords</span>' + counts.map(([w, n]) => `<button class="chip" data-kw="${esc(w)}" aria-pressed="${R.keywords.has(w)}">${esc(w)}<span class="n">${n}</span></button>`).join('') : '';

  const rangeName = (RES_RANGES.find(r => r[0] == R.days) || [, ''])[1].toLowerCase();
  const nj = new Set(R.items.map(p => p.journal)).size;
  const errs = R.errors.length ? ` <span class="err" title="${esc(R.errors.join('\n'))}">${R.errors.length} source${R.errors.length > 1 ? 's' : ''} did not answer.</span> <button data-act="retry-res">Try again</button>` : '';
  const src = R.scope === 'scholar' ? 'Google Scholar (newest first)' : R.scope === 's2' ? 'Semantic Scholar' : `${nj} of ${R.total} journals`;
  $('res-status').innerHTML = `${R.items.length} papers from ${src}${R.query ? `, matching “${esc(R.query)}”` : ''}, ${esc(rangeName)}.${partial ? ' Still loading…' : ''}${errs}`;

  if (R.captcha && !partial) {
    $('res-status').textContent = 'Google Scholar wants to check that you are not a robot.';
    $('res-list').innerHTML = `<div class="empty"><p>Google asks for this when there are many searches. Open Scholar, tick the box once, then press Try again.</p><p><button class="btn primary" data-act="scholar-verify">Open Google Scholar</button> <button class="btn" data-act="retry-res">Try again</button></p></div>`; masonry($('res-list'));
    return;
  }
  if (!items.length) {
    $('res-list').innerHTML = partial ? skeleton(6) : `<p class="empty">${R.items.length ? 'No papers match these filters.' : 'No papers in this time range yet. Journals publish in batches, so try Month or 3 months.'}</p>`; masonry($('res-list'));
    return;
  }
  const shown = items.slice(0, 300);
  $('res-list').innerHTML = shown.map(p => paperHtml(p)).join('') + (items.length > shown.length ? `<p class="empty">Showing the first 300 of ${items.length}. Pick a journal or keyword to narrow down.</p>` : ''); masonry($('res-list'));
}
function paperHtml(p, extra = '', inLib = false) {
  const k = reg('paper', p);
  const au = (p.authors || []);
  const auTxt = au.length > 3 ? `${au.slice(0, 3).join(', ')} and ${au.length - 3} more` : au.join(', ');
  const s = savedId('paper', p.id);
  return `<article class="item">
    <a class="t" data-read="${esc(k)}">${hl(p.title)}</a>
    <div class="meta"><span class="src">${esc(p.journal)}</span><span>${esc(p.dateApprox ? (p.date || '').slice(0, 4) : fmtDate(p.date))}</span>${auTxt ? `<span>${esc(auTxt)}</span>` : ''}${p.citations ? `<span>${p.citations} citations</span>` : ''}${p.openAccess || p.pdf ? '<span>Free to read</span>' : ''}</div>
    ${p.abstract ? `<p class="abs" data-abs>${hl(p.abstract.length > 320 ? p.abstract.slice(0, 320) + '…' : p.abstract)}</p>${p.abstract.length > 320 ? `<button class="more" data-full="${esc(k)}">Show full abstract</button>` : ''}` : ''}
    <div class="acts"><button class="btn" data-read="${esc(k)}">Read</button>${safeUrl(p.pdf) ? `<button class="btn" data-open="${esc(p.pdf)}">PDF</button>` : ''}${inLib ? '' : `<button class="btn ${s ? 'on' : ''}" data-save="${esc(k)}">${s ? 'Saved' : 'Save'}</button>`}<button class="btn" data-cite="${esc(k)}">Copy citation</button>${extra}</div>
  </article>`;
}

$('res-scope').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.res.scope = b.dataset.v; persist(); renderMode(); loadResearch();
});
$('res-presets').addEventListener('click', e => { const b = e.target.closest('[data-preset]'); if (!b) return; S.res.preset = S.res.preset === b.dataset.preset ? null : b.dataset.preset; renderResearch(S.res.loading); });
$('res-keywords').addEventListener('click', e => { const b = e.target.closest('[data-kw]'); if (!b) return; const k = b.dataset.kw; S.res.keywords.has(k) ? S.res.keywords.delete(k) : S.res.keywords.add(k); renderResearch(S.res.loading); });
$('res-journal').addEventListener('change', e => { S.res.journal = e.target.value; renderResearch(S.res.loading); });
$('res-sort').addEventListener('change', e => { S.res.sort = e.target.value; renderResearch(S.res.loading); });
$('res-oa').addEventListener('change', e => { S.res.oa = e.target.checked; renderResearch(S.res.loading); });

function citation(p) {
  const au = (p.authors || []);
  const a = au.length > 2 ? `${au[0]} et al.` : au.join(' & ');
  return `${a ? a + ' ' : ''}(${(p.date || '').slice(0, 4)}). ${p.title}. ${p.journal}.${p.doi ? ` https://doi.org/${p.doi}` : p.url ? ' ' + p.url : ''}`;
}

// ---------- READER ----------
let readerItem = null;
// Sites that refuse to show inside other apps (bot walls): these open straight in Chrome.
const BLOCKS_EMBED = /(^|\.)(reuters\.com|wsj\.com|bloomberg\.com|ft\.com|economist\.com|washingtonpost\.com|politico\.(com|eu)|foreignaffairs\.com|foreignpolicy\.com|jstor\.org|tandfonline\.com|sciencedirect\.com|scholar\.google\.com)$/;
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
async function openReader(it) {
  let url = safeUrl(realLink.get(it.url) || it.url); if (!url) return;
  if (BLOCKS_EMBED.test(hostOf(url))) { window.radar.openChrome(url); toast(`${hostOf(url)} does not allow reading inside apps, so it opened in Chrome`); return; }
  if (/news\.google\.com/.test(url)) {
    $('reader').hidden = false; document.querySelector('.shell').classList.add('reading'); $('r-load').classList.add('on');
    $('r-title').textContent = it.title || ''; $('r-host').textContent = 'Finding the article…';
    url = safeUrl(await window.radar.resolve(url)) || url; realLink.set(it.url, url);
    if (BLOCKS_EMBED.test(hostOf(url))) { closeReader(); window.radar.openChrome(url); toast(`${hostOf(url)} does not allow reading inside apps, so it opened in Chrome`); return; }
  }
  readerItem = it.kind ? it : null;
  $('reader').hidden = false; document.querySelector('.shell').classList.add('reading'); $('r-fail')?.remove();
  $('r-title').textContent = it.title || '';
  $('r-host').textContent = new URL(url).hostname.replace(/^www\./, '');
  $('r-save').hidden = !readerItem;
  $('webview').src = url;
  document.querySelectorAll('.item.active').forEach(x => x.classList.remove('active'));
}
function closeReader() { $('reader').hidden = true; document.querySelector('.shell').classList.remove('reading'); try { $('webview').stop(); } catch {} $('webview').src = 'about:blank'; readerItem = null; }
const wv = $('webview');
wv.addEventListener('did-start-loading', () => $('r-load').classList.add('on'));
wv.addEventListener('did-stop-loading', () => $('r-load').classList.remove('on'));
wv.addEventListener('did-fail-load', e => {
  if (!e.isMainFrame || e.errorCode === -3) return;
  $('r-fail')?.remove();
  const d = document.createElement('div'); d.className = 'rfail'; d.id = 'r-fail';
  d.innerHTML = '<p>This page could not open inside the app. Open it in Chrome instead.</p><button class="btn primary">Open in Chrome</button>';
  d.querySelector('button').addEventListener('click', () => window.radar.openChrome(safeUrl(e.validatedURL) || readerItem?.url || ''));
  $('reader').appendChild(d);
});
wv.addEventListener('did-start-navigation', e => { if (e.isMainFrame) $('r-fail')?.remove(); });
wv.addEventListener('page-title-updated', e => { if (!readerItem) $('r-title').textContent = e.title; });
wv.addEventListener('did-navigate', e => { try { $('r-host').textContent = new URL(e.url).hostname.replace(/^www\./, ''); } catch {} });
$('r-back').addEventListener('click', () => { if (wv.canGoBack()) wv.goBack(); });
$('r-fwd').addEventListener('click', () => { if (wv.canGoForward()) wv.goForward(); });
$('r-reload').addEventListener('click', () => wv.reload());
$('r-close').addEventListener('click', closeReader);
$('r-browser').addEventListener('click', () => { let u = ''; try { u = wv.getURL(); } catch {} window.radar.openChrome(safeUrl(u) && u !== 'about:blank' ? u : readerItem?.url || ''); });
$('r-save').addEventListener('click', e => { if (readerItem) openSave(readerItem, e.currentTarget); });

// ---------- LIBRARY ----------
const savedId = (kind, id) => library.items.find(x => x.kind === kind && x.id === id);
function snapshot(it) {
  const keep = ['id', 'kind', 'title', 'url', 'source', 'tier', 'published', 'snippet', 'journal', 'publisher', 'date', 'authors', 'abstract', 'doi', 'pdf', 'openAccess', 'citations', 'origin'];
  const o = {}; for (const k of keep) if (it[k] !== undefined) o[k] = it[k];
  return o;
}
async function saveLibrary() {
  library = await window.radar.setLibrary(library);
  renderLibCount();
  if (S.tab === 'library') renderLibrary();
}
function renderLibCount() { $('lib-count').textContent = library.items.length || ''; renderSideFolders(); }
function renderSideFolders() {
  const n = f => library.items.filter(i => (f === 'all' ? true : f === 'none' ? !i.folderId : i.folderId === f)).length;
  const btn = (id, name) => `<button data-folder="${esc(id)}" aria-current="${S.lib.folder === id}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 6V15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H10L8.5 5h-4a1 1 0 0 0-1 1Z"/></svg>${esc(name)}<span class="n">${n(id) || ''}</span></button>`;
  $('side-folders').innerHTML = btn('all', 'All saved') + btn('none', 'No folder') + library.folders.map(f => btn(f.id, f.name)).join('') +
    '<button class="add" data-act="new-folder"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 5v10M5 10h10"/></svg>New folder</button>';
}
async function newFolder() {
  const name = await askText('New folder name', '', 'Create');
  if (!name) return null;
  const f = { id: 'f' + Date.now().toString(36), name };
  library.folders.push(f); await saveLibrary();
  return f;
}
function renderLibrary() {
  const f = S.lib.folder;
  if (f !== 'all' && f !== 'none' && !library.folders.some(x => x.id === f)) S.lib.folder = 'all';
  const folder = library.folders.find(x => x.id === S.lib.folder);
  $('lib-title').textContent = folder ? folder.name : S.lib.folder === 'none' ? 'No folder' : 'All saved';
  $('lib-rename').hidden = $('lib-delete').hidden = !folder;
  let items = library.items.filter(i => (S.lib.folder === 'all' ? true : S.lib.folder === 'none' ? !i.folderId : i.folderId === S.lib.folder));
  $('lib-zotero-all').hidden = !items.length;
  $('lib-zotero-all').textContent = folder ? 'Send this folder to Zotero' : 'Send these to Zotero';
  items = items.filter(i => matchesFilter(`${i.title} ${i.snippet || ''} ${i.abstract || ''} ${i.source || ''} ${i.journal || ''}`));
  items.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  renderSideFolders();
  if (!items.length) {
    $('lib-list').innerHTML = `<p class="empty">${library.items.length ? 'Nothing here yet.' : 'Nothing saved yet. Press Save on any story or paper and it will appear here.'}</p>`; masonry($('lib-list'));
    return;
  }
  const opts = cur => `<option value="">No folder</option>` + library.folders.map(x => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('lib-list').innerHTML = items.map(it => {
    const k = reg(it.kind, it); masonry($('lib-list'));
    const move = `<label class="sel lib-move">Folder <select data-move="${esc(k)}">${opts(it.folderId)}</select></label>`;
    const zot = `<button class="btn" data-zot="${esc(k)}">Zotero</button><button class="btn danger" data-remove="${esc(k)}">Remove</button>`;
    if (it.kind === 'paper') return paperHtml(it, zot + move, true);
    return `<article class="item">
      <a class="t" data-read="${esc(k)}">${hl(it.title)}</a>
      <div class="meta"><span class="src">${esc(it.source)}</span><span>${esc(fmtDate(it.published))}</span><span>News</span></div>
      ${it.snippet ? `<p class="snip">${hl(it.snippet.slice(0, 280))}</p>` : ''}
      <div class="acts"><button class="btn" data-read="${esc(k)}">Read</button>${zot}${move}</div>
    </article>`;
  }).join('');
}
$('side-folders').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'new-folder') { const f = await newFolder(); if (f) { S.lib.folder = f.id; renderLibrary(); } return; }
  S.lib.folder = b.dataset.folder; renderLibrary();
});
$('lib-rename').addEventListener('click', async () => {
  const f = library.folders.find(x => x.id === S.lib.folder); if (!f) return;
  const name = await askText('Rename folder', f.name, 'Rename'); if (!name) return;
  f.name = name; await saveLibrary();
});
$('lib-delete').addEventListener('click', async () => {
  const f = library.folders.find(x => x.id === S.lib.folder); if (!f) return;
  const n = library.items.filter(i => i.folderId === f.id).length;
  const ok = await askText(`Delete the folder “${f.name}”? Its ${n} item${n === 1 ? '' : 's'} stay in your library under No folder. Type DELETE to confirm.`, '', 'Delete');
  if (ok !== 'DELETE') return;
  library.items.forEach(i => { if (i.folderId === f.id) i.folderId = null; });
  library.folders = library.folders.filter(x => x.id !== f.id);
  S.lib.folder = 'all'; await saveLibrary();
});
$('lib-zotero-all').addEventListener('click', e => {
  const items = library.items.filter(i => (S.lib.folder === 'all' ? true : S.lib.folder === 'none' ? !i.folderId : i.folderId === S.lib.folder));
  openSave({ many: items, title: `${items.length} item${items.length === 1 ? '' : 's'}` }, e.currentTarget, true);
});
$('lib-list').addEventListener('change', async e => {
  const s = e.target.closest('[data-move]'); if (!s) return;
  const it = register.get(s.dataset.move); const x = it && savedId(it.kind, it.id); if (!x) return;
  x.folderId = s.value || null; await saveLibrary(); toast('Moved');
});

// ---------- SAVE POPOVER ----------
let popItem = null; let popZotOnly = false;
async function openSave(it, anchor, zotOnly = false) {
  popItem = it; popZotOnly = zotOnly;
  const pop = $('pop');
  $('pop-title').textContent = it.title;
  const existing = !it.many && savedId(it.kind, it.id);
  $('pop-folder').innerHTML = `<option value="">No folder</option>` + library.folders.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('') + '<option value="__new">New folder…</option>';
  $('pop-folder').value = existing ? (existing.folderId || '') : (library.folders.some(f => f.id === S.lib.folder) ? S.lib.folder : '');
  $('pop-lib').textContent = existing ? 'Update folder' : 'Save to Library';
  $('pop-lib-note').textContent = existing ? 'Already saved' : '';
  $('pop-lib-note').className = 'note';
  for (const el of [$('pop-folder').parentElement, $('pop-lib').parentElement, pop.querySelector('hr')]) el.hidden = zotOnly;
  $('pop-z-note').textContent = ''; $('pop-z-note').className = 'note';
  pop.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left)) + 'px';
  pop.style.top = (r.bottom + h + 10 < window.innerHeight ? r.bottom + 6 : Math.max(10, r.top - h - 6)) + 'px';
  loadZoteroTargets();
}
function closePop() { $('pop').hidden = true; popItem = null; }
async function loadZoteroTargets() {
  const sel = $('pop-zfolder'); const btn = $('pop-zot');
  sel.innerHTML = '<option>Looking for Zotero…</option>'; sel.disabled = true; btn.disabled = true;
  try {
    const z = await window.radar.zoteroCollections();
    sel.innerHTML = z.targets.map(t => `<option value="${esc(t.id)}">${'\u2003'.repeat(t.level)}${esc(t.name)}</option>`).join('');
    const want = settings.zoteroTarget && z.targets.some(t => t.id === settings.zoteroTarget) ? settings.zoteroTarget : z.selected;
    sel.value = want; sel.disabled = false; btn.disabled = false;
  } catch (e) {
    sel.innerHTML = '<option>Zotero is not open</option>';
    $('pop-z-note').textContent = 'Open the Zotero app, then press Save again.'; $('pop-z-note').className = 'note err';
  }
}
$('pop-folder').addEventListener('change', async e => {
  if (e.target.value !== '__new') return;
  const f = await newFolder();
  $('pop-folder').innerHTML = `<option value="">No folder</option>` + library.folders.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('') + '<option value="__new">New folder…</option>';
  $('pop-folder').value = f ? f.id : '';
});
$('pop-lib').addEventListener('click', async () => {
  if (!popItem || popItem.many) return;
  const folderId = $('pop-folder').value || null;
  const ex = savedId(popItem.kind, popItem.id);
  if (ex) ex.folderId = folderId;
  else library.items.unshift({ ...snapshot(popItem), folderId, savedAt: new Date().toISOString() });
  await saveLibrary();
  const f = library.folders.find(x => x.id === folderId);
  toast(f ? `Saved to ${f.name}` : 'Saved to Library');
  closePop(); rerender();
});
$('pop-zot').addEventListener('click', async () => {
  if (!popItem) return;
  const target = $('pop-zfolder').value;
  const list = popItem.many || [popItem];
  $('pop-zot').disabled = true; $('pop-z-note').className = 'note'; $('pop-z-note').textContent = 'Saving…';
  let ok = 0; let err = '';
  for (const it of list) {
    try { await window.radar.zoteroSave(snapshot(it), target); ok++; } catch (e) { err = e.message; }
  }
  $('pop-zot').disabled = false;
  if (target !== settings.zoteroTarget) settings = await window.radar.setSettings({ zoteroTarget: target });
  if (ok === list.length) { toast(`Saved ${ok > 1 ? ok + ' items ' : ''}to Zotero: ${$('pop-zfolder').selectedOptions[0].textContent.trim()}`); closePop(); }
  else { $('pop-z-note').textContent = err.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); $('pop-z-note').className = 'note err'; }
});
document.addEventListener('mousedown', e => { if (!$('pop').hidden && !e.target.closest('#pop') && !e.target.closest('[data-save],[data-zot],#r-save,#lib-zotero-all') && !e.target.closest('dialog')) closePop(); });

function rerender() { if (S.tab === 'news') renderNews(); else if (S.tab === 'research') renderResearch(S.res.loading); else renderLibrary(); }

// ---------- shared clicks ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-read],[data-save],[data-copy],[data-cite],[data-open],[data-full],[data-zot],[data-remove],[data-act]');
  if (!t) return;
  const d = t.dataset;
  if (d.read) { const it = register.get(d.read); if (it) { openReader(it); t.closest('.item')?.classList.add('active'); } }
  else if (d.save) { const it = register.get(d.save); if (it) openSave(it, t); }
  else if (d.zot) { const it = register.get(d.zot); if (it) openSave(it, t, true); }
  else if (d.copy) { await window.radar.copy(d.copy); toast('Link copied'); }
  else if (d.cite) { const it = register.get(d.cite); if (it) { await window.radar.copy(citation(it)); toast('Citation copied'); } }
  else if (d.open) window.radar.open(d.open);
  else if (d.full) { const it = register.get(d.full); const p = t.parentElement.querySelector('[data-abs]'); if (it && p) { p.innerHTML = hl(it.abstract); t.remove(); } }
  else if (d.remove) {
    const it = register.get(d.remove); if (!it) return;
    library.items = library.items.filter(x => !(x.kind === it.kind && x.id === it.id));
    await saveLibrary(); toast('Removed from Library');
  }
  else if (d.act === 'retry-news') loadNews();
  else if (d.act === 'retry-res') loadResearch();
  else if (d.act === 'scholar-verify') openReader({ url: S.res.captcha || scholarUrl(), title: 'Google Scholar' });
});
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

// ---------- search ----------
let ft;
$('q').addEventListener('input', () => {
  clearTimeout(ft);
  ft = setTimeout(() => {
    filterText = $('q').value.trim();
    if (S.tab === 'news' && !$('q').value.trim() && S.news.query) { S.news.query = ''; loadNews(); return; }
    if (S.tab === 'research' && !$('q').value.trim() && S.res.query) { S.res.query = ''; loadResearch(); return; }
    rerender();
  }, 150);
});
$('search-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('q').value.trim();
  filterText = '';
  if (S.tab === 'news') { S.news.query = q; loadNews(); }
  else if (S.tab === 'research') { S.res.query = q; loadResearch(); }
});
$('refresh').addEventListener('click', async () => {
  await window.radar.refreshAll();
  if (S.tab === 'news') loadNews(); else if (S.tab === 'research') loadResearch();
});

// ---------- settings ----------
let draftJournals = [];
function renderJournalList() {
  $('s-journals').innerHTML = draftJournals.map((j, i) => `<div class="jrow"><span>${esc(j.name)} <small>${esc(j.publisher || '')} · ${esc(j.issn[0])}</small></span><button type="button" class="btn" data-jdel="${i}">Remove</button></div>`).join('');
}
$('open-settings').addEventListener('click', () => {
  const f = $('settings-form');
  f.querySelectorAll('[name=appearance]').forEach(r => { r.checked = r.value === (settings.appearance || 'system'); });
  $('s-email').value = settings.email || ''; $('s-s2Key').value = settings.s2Key || '';
  draftJournals = (settings.journals && settings.journals.length ? settings.journals : defaults.journals).map(j => ({ ...j }));
  renderJournalList(); $('s-jresults').innerHTML = '';
  $('settings').showModal();
});
$('s-journals').addEventListener('click', e => { const b = e.target.closest('[data-jdel]'); if (!b) return; draftJournals.splice(Number(b.dataset.jdel), 1); renderJournalList(); });
$('s-jreset').addEventListener('click', () => { draftJournals = defaults.journals.map(j => ({ ...j })); renderJournalList(); });
let found = [];
async function findJ() {
  const q = $('s-jfind').value.trim(); if (!q) return;
  $('s-jresults').innerHTML = '<p class="note">Searching…</p>';
  try { found = await window.radar.findJournal(q); } catch (e) { $('s-jresults').innerHTML = `<p class="note err">${esc(e.message)}</p>`; return; }
  $('s-jresults').innerHTML = found.length ? found.map((j, i) => `<div class="jrow"><span>${esc(j.name)} <small>${esc(j.publisher)} · ${esc(j.issn[0])}</small></span><button type="button" class="btn" data-jadd="${i}">Add</button></div>`).join('') : '<p class="note">No journal found with that name.</p>';
}
$('s-jfind-btn').addEventListener('click', findJ);
$('s-jfind').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); findJ(); } });
$('s-jresults').addEventListener('click', e => {
  const b = e.target.closest('[data-jadd]'); if (!b) return;
  const j = found[Number(b.dataset.jadd)];
  if (!draftJournals.some(x => x.issn[0] === j.issn[0])) draftJournals.push({ name: j.name, issn: j.issn, publisher: j.publisher });
  b.textContent = 'Added'; b.disabled = true; renderJournalList();
});
$('settings').addEventListener('close', async () => {
  if ($('settings').returnValue !== 'save') return;
  const appearance = $('settings-form').querySelector('[name=appearance]:checked')?.value || 'system';
  const same = JSON.stringify(draftJournals.map(j => j.issn[0])) === JSON.stringify(defaults.journals.map(j => j.issn[0]));
  const before = resKey();
  settings = await window.radar.setSettings({ appearance, email: $('s-email').value.trim(), s2Key: $('s-s2Key').value.trim(), journals: same ? null : draftJournals });
  toast('Settings saved');
  if (resKey() !== before && S.tab === 'research') loadResearch();
});

// ---------- keys ----------
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('pop').hidden) { closePop(); return; } if (!$('reader').hidden && !document.querySelector('dialog[open]')) closeReader(); return; }
  if (!(e.metaKey || e.ctrlKey)) return;
  if (e.key === 'r') { e.preventDefault(); $('refresh').click(); }
  else if (e.key === 'f') { e.preventDefault(); $('q').focus(); $('q').select(); }
  else if (['1', '2', '3'].includes(e.key)) { e.preventDefault(); setTab(['news', 'research', 'library'][Number(e.key) - 1]); }
});

// ---------- start ----------
(async () => {
  [defaults, settings, library] = await Promise.all([window.radar.defaults(), window.radar.getSettings(), window.radar.getLibrary()]);
  renderLibCount(); renderMode();
  setTab(['news', 'research', 'library'].includes(S.tab) ? S.tab : 'news');
})();
}

// Masonry: cards keep their own height, and each goes to the next column in turn,
// so the newest stay at the top and there are no gaps between cards.
function masonry(el) {
  if (!el) return;
  el.querySelectorAll(':scope > .mgrid').forEach(g => {
    const cols = [...g.children]; const items = [];
    const max = Math.max(0, ...cols.map(c => c.children.length));
    for (let i = 0; i < max; i++) for (const c of cols) if (c.children[i]) items.push(c.children[i]);
    g.replaceWith(...items);
  });
  const w = el.clientWidth;
  const n = w >= 1150 ? 3 : w >= 640 ? 2 : 1;
  el.dataset.cols = n;
  if (n === 1) return;
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const g = document.createElement('div'); g.className = 'mgrid'; g.style.setProperty('--cols', n);
    const cols = Array.from({ length: n }, () => { const c = document.createElement('div'); c.className = 'mcol'; g.appendChild(c); return c; });
    run[0].before(g); run.forEach((it, i) => cols[i % n].appendChild(it)); run = [];
  };
  [...el.children].forEach(ch => { if (ch.classList.contains('item')) run.push(ch); else flush(); });
  flush();
}
for (const id of ['news-list', 'res-list', 'lib-list']) {
  const el = document.getElementById(id);
  if (!el) continue;
  new ResizeObserver(() => { const w = el.clientWidth; const n = w >= 1150 ? 3 : w >= 640 ? 2 : 1; if (String(n) !== el.dataset.cols) masonry(el); }).observe(el);
}
