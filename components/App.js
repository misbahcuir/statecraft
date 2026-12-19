'use client';
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import journalsData from '../data/journals.json';
import { TOPICS } from '../lib/topics';

export const APP_NAME = 'Statecraft';
const RANGES = [[1, 'Today'], [3, 'Last 3 days'], [7, 'Last week'], [30, 'Last month'], [90, 'Last 3 months'], [182, 'Last 6 months'], [365, 'Last year']];
const NEWS_RANGES = [[1, 'Today'], [3, 'Last 3 days'], [7, 'Last week'], [30, 'Last month']];
const QUARTILES = ['Q1', 'Q2', 'Q3', 'Q4'];
const BATCH_ISSNS = 110; // ISSNs per request (the API takes up to 120)
const LIB_KEY = 'statecraft-library-v1';
const UI_KEY = 'statecraft-ui-v3';
const ALL_Q = ['Q1', 'Q2', 'Q3', 'Q4'];
const Brand = ({ className = '' }) => <div className={`brand ${className}`} aria-label="the statecraft"><span className="word"><u>the</u>state<b>craft</b><i>.</i></span></div>;

const isoDay = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fmtDate = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function timeAgo(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `${Math.max(m, 1)} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : fmtDate(iso);
}
const topicIndex = new Map(TOPICS.map(t => [t.id, t]));
const textOf = it => `${it.title} ${it.abstract || it.snippet || ''}`;
const authorsShort = a => !a?.length ? '' : a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.join(', ');

function citation(p) {
  const a = p.authors || [];
  const au = a.length > 2 ? `${a[0]} et al.` : a.join(' & ');
  return `${au ? au + ' ' : ''}(${(p.date || '').slice(0, 4)}). ${p.title}. ${p.journal}.${p.doi ? ` https://doi.org/${p.doi}` : ''}`;
}
function bibtex(items) {
  return items.map((p, i) => {
    const key = ((p.authors?.[0] || 'item').split(' ').pop() + (p.date || '').slice(0, 4) + i).replace(/[^A-Za-z0-9]/g, '');
    const f = [['title', p.title], ['author', (p.authors || []).join(' and ')], [p.kind === 'news' ? 'howpublished' : 'journal', p.journal || p.source], ['year', (p.date || p.published || '').slice(0, 4)], ['doi', p.doi], ['url', p.url]].filter(([, v]) => v);
    return `@${p.kind === 'news' ? 'misc' : 'article'}{${key},\n${f.map(([k, v]) => `  ${k} = {${String(v).replace(/[{}]/g, '')}}`).join(',\n')}\n}`;
  }).join('\n\n');
}
function ris(items) {
  return items.map(p => [p.kind === 'news' ? 'TY  - NEWS' : 'TY  - JOUR', `TI  - ${p.title}`, ...(p.authors || []).map(a => `AU  - ${a}`), `T2  - ${p.journal || p.source || ''}`, `PY  - ${(p.date || p.published || '').slice(0, 4)}`, p.doi ? `DO  - ${p.doi}` : '', `UR  - ${p.url}`, p.abstract ? `AB  - ${p.abstract}` : '', 'ER  - '].filter(Boolean).join('\n')).join('\n\n');
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function useStored(key, initial) {
  const [v, setV] = useState(initial);
  const loaded = useRef(false);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setV(JSON.parse(s)); } catch {} loaded.current = true; }, [key]);
  useEffect(() => { if (loaded.current) try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV];
}

export default function App() {
  const [ui, setUi] = useStored(UI_KEY, { tab: 'research', days: 7, newsDays: 7, quartiles: ALL_Q, sort: 'newest' });
  const [library, setLibrary] = useStored(LIB_KEY, { folders: [], items: [] });
  const tab = ui.tab;
  const set = patch => setUi(u => ({ ...u, ...patch }));

  // filters that are not remembered between visits
  const [topics, setTopics] = useState(new Set());
  const [journal, setJournal] = useState('');
  const [oaOnly, setOaOnly] = useState(false);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [libOpen, setLibOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [savePop, setSavePop] = useState(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const flash = useCallback(m => { setToast(m); clearTimeout(flash.t); flash.t = setTimeout(() => setToast(''), 2400); }, []);

  // ---------- research loading ----------
  const [papers, setPapers] = useState([]);
  const [progress, setProgress] = useState({ done: 0, total: 0, errors: 0, loading: false });
  const run = useRef(0);
  const selectedJournals = useMemo(() => journalsData.filter(j => ui.quartiles.includes(j.q)), [ui.quartiles]);

  useEffect(() => {
    if (tab !== 'research') return;
    const id = ++run.current;
    const to = isoDay(Date.now()); const from = isoDay(Date.now() - (ui.days - 1) * 86400e3);
    const batches = [];
    let cur = [], n = 0;
    for (const j of selectedJournals) { if (n + j.issn.length > BATCH_ISSNS && cur.length) { batches.push(cur); cur = []; n = 0; } cur.push(j); n += j.issn.length; }
    if (cur.length) batches.push(cur);
    setPapers([]); setJournal('');
    setProgress({ done: 0, total: batches.length, errors: 0, loading: true });
    let next = 0; const seen = new Set();
    const worker = async () => {
      while (next < batches.length) {
        const b = batches[next++];
        const issns = b.flatMap(j => j.issn).join(',');
        let ok = true; let items = [];
        try {
          const r = await fetch(`/api/papers?${new URLSearchParams({ issns, from, to, ...(query ? { q: query } : {}) })}`);
          const d = await r.json(); items = d.items || []; ok = r.ok;
        } catch { ok = false; }
        if (id !== run.current) return;
        const fresh = items.filter(p => !seen.has(p.id) && seen.add(p.id)).map(p => ({ ...p, kind: 'paper', topics: TOPICS.filter(t => t.re.test(textOf(p))).map(t => t.id) }));
        setPapers(prev => prev.concat(fresh));
        setProgress(p => ({ ...p, done: p.done + 1, errors: p.errors + (ok ? 0 : 1) }));
      }
    };
    Promise.all([worker(), worker(), worker(), worker()]).then(() => { if (id === run.current) setProgress(p => ({ ...p, loading: false })); });
  }, [tab, ui.days, selectedJournals, query]);

  // ---------- news loading ----------
  const [news, setNews] = useState(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const newsRun = useRef(0);
  useEffect(() => {
    if (tab !== 'news') return;
    const id = ++newsRun.current;
    setNewsLoading(true); setNews(null);
    fetch(`/api/news?${new URLSearchParams({ days: ui.newsDays, ...(query ? { q: query } : {}) })}`)
      .then(r => r.json()).then(d => { if (id === newsRun.current) setNews({ ...d, items: (d.items || []).map(n => ({ ...n, kind: 'news', topics: TOPICS.filter(t => t.re.test(textOf(n))).map(t => t.id) })) }); })
      .catch(() => { if (id === newsRun.current) setNews({ items: [], topPicks: [], errors: ['Could not reach the news service'] }); })
      .finally(() => { if (id === newsRun.current) setNewsLoading(false); });
  }, [tab, ui.newsDays, query]);

  // ---------- filtering ----------
  const base = tab === 'research' ? papers : (news?.items || []);
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const afterText = useMemo(() => base.filter(it => {
    if (tab === 'research' && oaOnly && !it.oa) return false;
    if (words.length) { const s = `${textOf(it)} ${it.journal || it.source || ''} ${(it.authors || []).join(' ')}`.toLowerCase(); if (!words.every(w => s.includes(w))) return false; }
    return true;
  }), [base, oaOnly, filter, tab]); // eslint-disable-line
  const afterTopics = useMemo(() => afterText.filter(it => [...topics].every(t => it.topics.includes(t))), [afterText, topics]);
  const topicCounts = useMemo(() => { const c = {}; for (const it of afterTopics) for (const t of it.topics) c[t] = (c[t] || 0) + 1; return c; }, [afterTopics]);
  const journalCounts = useMemo(() => { const c = new Map(); for (const it of afterTopics) if (it.journal) c.set(it.journal, (c.get(it.journal) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); }, [afterTopics]);
  const visible = useMemo(() => {
    let v = afterTopics;
    if (tab === 'research' && journal) v = v.filter(p => p.journal === journal);
    const sorted = [...v];
    if (tab === 'research') sorted.sort(ui.sort === 'cited' ? (a, b) => b.citations - a.citations : (a, b) => b.date.localeCompare(a.date) || a.rank - b.rank);
    return sorted;
  }, [afterTopics, journal, ui.sort, tab]);
  const [shown, setShown] = useState(60);
  useEffect(() => setShown(60), [tab, ui.days, ui.quartiles, topics, journal, filter, oaOnly, query, ui.sort]);
  const sentinel = useRef(null);
  useEffect(() => {
    const el = sentinel.current; if (!el) return;
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting) setShown(s => s + 60); }, { rootMargin: '600px' });
    io.observe(el); return () => io.disconnect();
  });

  const toggleTopic = id => setTopics(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearFilters = () => { setTopics(new Set()); setJournal(''); setOaOnly(false); setFilter(''); };

  // ---------- library ----------
  const savedKey = it => `${it.kind}:${it.id}`;
  const savedSet = useMemo(() => new Set(library.items.map(savedKey)), [library]);
  function saveTo(it, folderId) {
    setLibrary(lib => {
      const items = lib.items.filter(x => savedKey(x) !== savedKey(it));
      const keep = ['id', 'kind', 'title', 'url', 'doi', 'journal', 'q', 'date', 'authors', 'abstract', 'citations', 'oa', 'source', 'published', 'snippet', 'image', 'topics'];
      const snap = Object.fromEntries(keep.filter(k => it[k] !== undefined).map(k => [k, it[k]]));
      return { ...lib, items: [{ ...snap, folderId: folderId || null, savedAt: new Date().toISOString() }, ...items] };
    });
    const f = library.folders.find(x => x.id === folderId);
    flash(f ? `Saved to ${f.name}` : 'Saved to your Library');
  }
  function unsave(it) { setLibrary(lib => ({ ...lib, items: lib.items.filter(x => savedKey(x) !== savedKey(it)) })); flash('Removed from your Library'); }
  function addFolder(name) { const f = { id: 'f' + Date.now().toString(36), name }; setLibrary(lib => ({ ...lib, folders: [...lib.folders, f] })); return f; }

  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); flash(msg); } catch { flash('Could not copy'); } };

  // keyboard
  useEffect(() => {
    const k = e => {
      if (e.key === 'Escape') { setSavePop(null); setLibOpen(false); setSideOpen(false); }
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName)) { e.preventDefault(); document.getElementById('filter')?.focus(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const rangeList = tab === 'research' ? RANGES : NEWS_RANGES;
  const days = tab === 'research' ? ui.days : ui.newsDays;
  const loading = tab === 'research' ? progress.loading : newsLoading;
  const pct = progress.total ? Math.round((100 * progress.done) / progress.total) : 0;
  const jCount = new Set(papers.map(p => p.journal)).size;

  return (
    <div className="shell">
      <Backdrop />
      <aside className={`side ${sideOpen ? 'open' : ''}`}>
        <Brand />
        <nav className="tabs" aria-label="Sections">
          <button aria-current={tab === 'research' ? 'page' : undefined} onClick={() => { set({ tab: 'research' }); setSideOpen(false); }}><Icon d="M4 5.5C6 4.5 8 4.5 10 6c2-1.5 4-1.5 6-.5V15c-2-1-4-1-6 .5-2-1.5-4-1.5-6-.5V5.5ZM10 6v9.5" />Journal research</button>
          <button aria-current={tab === 'news' ? 'page' : undefined} onClick={() => { set({ tab: 'news' }); setSideOpen(false); }}><Icon d="M4 4h10v12H5a1 1 0 0 1-1-1V4Zm10 3h2v8a1 1 0 0 1-1 1h-1M7 7h4M7 10h4M7 13h2" />World news</button>
        </nav>

        <div className="filters">
          <label className="fl">Published
            <select value={days} onChange={e => set(tab === 'research' ? { days: Number(e.target.value) } : { newsDays: Number(e.target.value) })}>
              {rangeList.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>

          {tab === 'research' && <>
            <div className="fl">Journal rank (SCImago 2025)
              <div className="quart">
                {QUARTILES.map(q => {
                  const on = ui.quartiles.includes(q);
                  const n = journalsData.filter(j => j.q === q).length;
                  return <button key={q} aria-pressed={on} title={`${n} journals`} onClick={() => set({ quartiles: on ? (ui.quartiles.length > 1 ? ui.quartiles.filter(x => x !== q) : ui.quartiles) : [...ui.quartiles, q].sort() })}>{q}</button>;
                })}
              </div>
              <span className="hint">{selectedJournals.length} journals in Political Science & International Relations</span>
            </div>
            <label className="fl">Journal
              <select value={journal} onChange={e => setJournal(e.target.value)}>
                <option value="">All journals ({journalCounts.length})</option>
                {journalCounts.map(([j, n]) => <option key={j} value={j}>{j} ({n})</option>)}
              </select>
            </label>
            <label className="fl">Order
              <select value={ui.sort} onChange={e => set({ sort: e.target.value })}>
                <option value="newest">Newest first</option>
                <option value="cited">Most cited first</option>
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={oaOnly} onChange={e => setOaOnly(e.target.checked)} /> Free to read only</label>
          </>}

          <div className="fh"><span>Topics</span>{(topics.size > 0 || journal || oaOnly || filter) && <button className="link" onClick={clearFilters}>Clear all</button>}</div>
          <div className="topics">
            {TOPICS.map(t => {
              const n = topicCounts[t.id] || 0; const on = topics.has(t.id);
              return <button key={t.id} aria-pressed={on} disabled={!on && !n && !loading} onClick={() => toggleTopic(t.id)}><span>{t.label}</span><span className="n">{n || ''}</span></button>;
            })}
          </div>
        </div>
        <p className="foot">Data: Crossref and publishers, journal ranks from SCImago. News: Google News, Bing News and outlet feeds.</p>
      </aside>

      <main className="main">
        <header className="top">
          <Brand className="mbrand" />
          <button className="icon menu" aria-label="Filters" onClick={() => setSideOpen(o => !o)}><Icon d="M3.5 6h13M3.5 10h13M3.5 14h13" /></button>
          <form className={`search ${searchOpen || query ? 'open' : ''}`} onSubmit={e => { e.preventDefault(); setQuery(filter.trim()); setFilter(''); if (filter.trim()) set({ quartiles: ALL_Q }); e.currentTarget.querySelector('input')?.blur(); }}>
            <Icon d="M8.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm3.6 8.6 4.4 4.4" />
            <input id="filter" value={filter} onChange={e => setFilter(e.target.value)} placeholder={query ? `Searching “${query}”. Type to filter, Enter for a new search` : 'Filter, or press Enter to search all journals'} aria-label="Search" />
            {query && <button type="button" className="chipx" onClick={() => setQuery('')} title="Clear search">{query} ✕</button>}
          </form>
          <div className="tools">
          <button className="icon searchbtn" aria-label="Search" aria-expanded={searchOpen} onClick={() => { setSearchOpen(o => !o); setTimeout(() => document.getElementById('filter')?.focus(), 50); }}><Icon d="M8.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm3.6 8.6 4.4 4.4" /></button>
          <a className="supbtn" href="https://www.supportkori.com/misbu" target="_blank" rel="noopener noreferrer" title="Support Statecraft"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9.5a5.5 5.5 0 0 1 9.6-3.7.6.6 0 0 0 .8 0A5.5 5.5 0 0 1 22 9.5c0 2.3-1.5 4-3 5.5l-5.5 5.3a2 2 0 0 1-3 0L5 15c-1.5-1.5-3-3.2-3-5.5" /></svg><span>Support</span></a>
          <button className="libbtn" onClick={() => setLibOpen(true)}><Icon d="M6 3.5h8v13l-4-3-4 3v-13Z" /><span className="lbl">Library</span>{library.items.length ? <span className="count">{library.items.length}</span> : null}</button>
          </div>
        </header>

        <section className="content" key={tab}>
          <div className="scope">
            <button onClick={() => setSideOpen(true)} title="Change the period">
              <Icon d="M4 6h12v10H4zM4 9h12M7 4v3M13 4v3" />
              <span><b>{(rangeList.find(r => r[0] === days) || [0, `Last ${days} days`])[1]}</b> {spanLabel(days)}</span>
            </button>
            {tab === 'research' && <button onClick={() => setSideOpen(true)} title="Change journal ranks">
              <Icon d="M5 15V9M10 15V5M15 15v-4" />
              <span><b>{ui.quartiles.length === 4 ? 'Q1, Q2, Q3, Q4' : ui.quartiles.join(', ')}</b> {selectedJournals.length} journals</span>
            </button>}
          </div>
          <div className="status" aria-live="polite">
            {tab === 'research' ? <>
              {loading && <span className="prog"><span className="track"><span className="fill" style={{ width: `${pct}%` }} /></span>Reading {selectedJournals.length} journals… {pct}%</span>}
              <span>{visible.length.toLocaleString()} articles{papers.length !== visible.length ? ` of ${papers.length.toLocaleString()}` : ''} from {jCount} journals{query ? `, matching “${query}”` : ''}.</span>
              {progress.errors > 0 && !loading && <span className="err">Some journals did not answer. Refresh to try again.</span>}
            </> : <>
              {!loading && news && <span>{visible.length} stories{news.items.length !== visible.length ? ` of ${news.items.length}` : ''}{query ? `, matching “${query}”` : ''}.</span>}
            </>}
          </div>

          {tab === 'research' && !loading && topics.size === 0 && !journal && !filter && papers.length > 0 && <Spotlight papers={papers} onTopic={toggleTopic} onJournal={setJournal} />}
          {tab === 'news' && !newsLoading && news?.topPicks?.length > 0 && topics.size === 0 && !filter && <Lead picks={news.topPicks.slice(0, 6)} />}

          <Masonry>
            {[...visible.slice(0, shown).map((it, i) => it.kind === 'paper'
              ? <Paper key={it.id} p={it} i={i} saved={savedSet.has(savedKey(it))} onSave={e => setSavePop({ it, rect: e.currentTarget.getBoundingClientRect() })} onUnsave={() => unsave(it)} onCite={() => copy(citation(it), 'Citation copied')} onTopic={toggleTopic} activeTopics={topics} />
              : <Story key={it.id} n={it} i={i} saved={savedSet.has(savedKey(it))} onSave={e => setSavePop({ it, rect: e.currentTarget.getBoundingClientRect() })} onUnsave={() => unsave(it)} />), ...((loading && visible.length < 6 && Array.from({ length: 6 }, (_, i) => <Skeleton key={'s' + i} />)) || [])]}
          </Masonry>
          {!loading && !visible.length && <div className="empty">
            {base.length ? <>Nothing matches these filters. <button className="link" onClick={clearFilters}>Clear filters</button></> : tab === 'research' ? 'No articles in this period yet. Journals publish in batches, so try a longer period or turn on more journal ranks.' : 'No stories found. Try a longer period.'}
          </div>}
          <div ref={sentinel} />
        </section>
        <Footer onTab={t => { set({ tab: t }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} onLibrary={() => setLibOpen(true)} />
      </main>

      {sideOpen && <div className="scrim sheet-scrim" onClick={() => setSideOpen(false)} />}
      <nav className="bottombar" aria-label="App">
        <button aria-current={tab === 'news' && !sideOpen ? 'page' : undefined} onClick={() => { set({ tab: 'news' }); setSideOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon d="M4 4h10v12H5a1 1 0 0 1-1-1V4Zm10 3h2v8a1 1 0 0 1-1 1h-1M7 7h4M7 10h4M7 13h2" /><span>News</span></button>
        <button className="bb-main" aria-current={tab === 'research' && !sideOpen ? 'page' : undefined} onClick={() => { set({ tab: 'research' }); setSideOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon d="M4 5.5C6 4.5 8 4.5 10 6c2-1.5 4-1.5 6-.5V15c-2-1-4-1-6 .5-2-1.5-4-1.5-6-.5V5.5ZM10 6v9.5" /><span>Research</span></button>
        <button aria-current={sideOpen ? 'page' : undefined} onClick={() => setSideOpen(o => !o)}><Icon d="M3.5 6h13M6 10h8M8.5 14h3" /><span>Filters{topics.size ? ` · ${topics.size}` : ''}</span></button>
      </nav>

      {savePop && <SavePop pop={savePop} library={library} onClose={() => setSavePop(null)} onSave={f => { saveTo(savePop.it, f); setSavePop(null); }} onNewFolder={addFolder} />}
      {libOpen && <Library library={library} setLibrary={setLibrary} onClose={() => setLibOpen(false)} onCopy={copy} flash={flash} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Paper({ p, i, saved, onSave, onUnsave, onCite, onTopic, activeTopics }) {
  const [open, setOpen] = useState(false);
  const long = p.abstract && p.abstract.length > 240;
  return (
    <article className="card" style={{ '--d': `${Math.min(i, 12) * 30}ms` }}>
      <div className="meta head"><span className="j">{p.journal}</span>{p.q && <span className={`q ${p.q}`}>{p.q}</span>}<span>{fmtDate(p.date)}</span></div>
      <a className="t" href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a>
      {p.authors?.length > 0 && <div className="meta">{authorsShort(p.authors)}</div>}
      {p.abstract ? <p className="abs">{open || !long ? p.abstract : p.abstract.slice(0, 240).replace(/\s+\S*$/, '') + '…'}{long && <button className="link" onClick={() => setOpen(o => !o)}>{open ? ' Show less' : ' Read abstract'}</button>}</p> : <p className="abs none">The journal has not shared an abstract yet. Open the article to read it.</p>}
      {p.topics.length > 0 && <div className="tags">{p.topics.slice(0, 4).map(t => <button key={t} aria-pressed={activeTopics.has(t)} onClick={() => onTopic(t)}>{topicIndex.get(t)?.label}</button>)}</div>}
      <div className="acts">
        <a className="btn" href={p.url} target="_blank" rel="noopener noreferrer">Open article</a>
        {saved ? <button className="btn on" onClick={onUnsave}>Saved ✓</button> : <button className="btn" onClick={onSave}>Save</button>}
        <button className="btn" onClick={onCite}>Copy citation</button>
        {p.citations > 0 && <span className="cites">{p.citations} citations</span>}
        {p.oa && <span className="cites">Free to read</span>}
      </div>
    </article>
  );
}

function Story({ n, i, saved, onSave, onUnsave }) {
  const [img, setImg] = useState(n.image);
  return (
    <article className={`card story ${img ? 'has-img' : ''}`} style={{ '--d': `${Math.min(i, 12) * 30}ms` }}>
      {img && <img className="thumb" src={img} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImg('')} />}
      <div className="meta head"><span className="j">{n.source}</span><span>{timeAgo(n.published)}</span></div>
      <a className="t" href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
      {n.snippet && <p className="abs">{n.snippet.length > 200 ? n.snippet.slice(0, 200).replace(/\s+\S*$/, '') + '…' : n.snippet}</p>}
      <div className="acts">
        <a className="btn" href={n.url} target="_blank" rel="noopener noreferrer">Read story</a>
        {saved ? <button className="btn on" onClick={onUnsave}>Saved ✓</button> : <button className="btn" onClick={onSave}>Save</button>}
        {n.coverage?.length > 1 && <span className="cites">Also in {n.coverage.filter(c => c !== n.source).slice(0, 3).join(', ')}</span>}
      </div>
    </article>
  );
}

function Lead({ picks }) {
  const [first, ...rest] = picks;
  return (
    <div className="lead">
      <a className="first" href={first.url} target="_blank" rel="noopener noreferrer">
        {first.image && <img src={first.image} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = 'none'; }} />}
        <span className="cov">Top story · {first.coverage.length} outlets</span>
        <h2>{first.title}</h2>
        <span className="cov">{first.coverage.slice(0, 5).join(', ')}</span>
      </a>
      <ol>{rest.map(p => <li key={p.id}><a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a><span>{p.source} · {p.coverage.length} outlet{p.coverage.length > 1 ? 's' : ''}</span></li>)}</ol>
    </div>
  );
}

// What the journals are publishing about: topic shares and the busiest journals in this period.
function Spotlight({ papers, onTopic, onJournal }) {
  const counts = {}; for (const p of papers) for (const t of p.topics) counts[t] = (counts[t] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = top[0]?.[1] || 1;
  const js = {}; for (const p of papers) js[p.journal] = (js[p.journal] || 0) + 1;
  const topJ = Object.entries(js).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <div className="spot">
      <div>
        <h3>What researchers are writing about</h3>
        <ul className="bars">{top.map(([t, n]) => <li key={t}><button onClick={() => onTopic(t)}><span className="lbl">{topicIndex.get(t)?.label}</span><span className="bar"><span style={{ width: `${(100 * n) / max}%` }} /></span><span className="n">{n}</span></button></li>)}</ul>
      </div>
      <div>
        <h3>Most active journals</h3>
        <ol className="jl">{topJ.map(([j, n]) => <li key={j}><button onClick={() => onJournal(j)}>{j}</button><span>{n}</span></li>)}</ol>
      </div>
    </div>
  );
}

function SavePop({ pop, library, onClose, onSave, onNewFolder }) {
  const [folder, setFolder] = useState('');
  const [name, setName] = useState('');
  const style = { left: Math.min(pop.rect.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 300), top: pop.rect.bottom + 8 };
  if (typeof window !== 'undefined' && style.top + 240 > window.innerHeight) style.top = pop.rect.top - 248;
  return (
    <>
      <div className="scrim clear" onClick={onClose} />
      <div className="pop" style={style} role="dialog" aria-label="Save">
        <p className="pop-t">{pop.it.title}</p>
        <label className="fl">Folder
          <select value={folder} onChange={e => setFolder(e.target.value)}>
            <option value="">No folder</option>
            {library.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            <option value="__new">New folder…</option>
          </select>
        </label>
        {folder === '__new' && <input autoFocus placeholder="Folder name" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && name.trim()) { const f = onNewFolder(name.trim()); onSave(f.id); } }} />}
        <button className="btn primary" disabled={folder === '__new' && !name.trim()} onClick={() => { if (folder === '__new') { const f = onNewFolder(name.trim()); onSave(f.id); } else onSave(folder); }}>Save to Library</button>
        <p className="hint">Saved in this browser only.</p>
      </div>
    </>
  );
}

function Library({ library, setLibrary, onClose, onCopy, flash }) {
  const [folder, setFolder] = useState('all');
  const items = library.items.filter(i => folder === 'all' || (folder === 'none' ? !i.folderId : i.folderId === folder));
  const f = library.folders.find(x => x.id === folder);
  const [renaming, setRenaming] = useState(null);
  const move = (it, fid) => setLibrary(lib => ({ ...lib, items: lib.items.map(x => (x.kind === it.kind && x.id === it.id ? { ...x, folderId: fid || null } : x)) }));
  const remove = it => setLibrary(lib => ({ ...lib, items: lib.items.filter(x => !(x.kind === it.kind && x.id === it.id)) }));
  const addFolder = () => { const id = 'f' + Date.now().toString(36); setLibrary(lib => ({ ...lib, folders: [...lib.folders, { id, name: 'New folder' }] })); setFolder(id); setRenaming('New folder'); };
  const delFolder = () => { setLibrary(lib => ({ folders: lib.folders.filter(x => x.id !== folder), items: lib.items.map(x => (x.folderId === folder ? { ...x, folderId: null } : x)) })); setFolder('all'); flash('Folder deleted. Its items moved to No folder.'); };
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" aria-label="Library">
        <div className="dhead"><h2>Library</h2><button className="icon" aria-label="Close" onClick={onClose}><Icon d="m5 5 10 10M15 5 5 15" /></button></div>
        <div className="folders">
          {[['all', 'All saved'], ['none', 'No folder'], ...library.folders.map(x => [x.id, x.name])].map(([id, nm]) => <button key={id} aria-pressed={folder === id} onClick={() => { setFolder(id); setRenaming(null); }}>{nm}<span className="n">{library.items.filter(i => id === 'all' || (id === 'none' ? !i.folderId : i.folderId === id)).length}</span></button>)}
          <button className="add" onClick={addFolder}>+ New folder</button>
        </div>
        {f && <div className="frow">
          {renaming !== null ? <input autoFocus value={renaming} onChange={e => setRenaming(e.target.value)} onBlur={() => { setLibrary(lib => ({ ...lib, folders: lib.folders.map(x => (x.id === folder ? { ...x, name: renaming.trim() || x.name } : x)) })); setRenaming(null); }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /> : <strong>{f.name}</strong>}
          <button className="link" onClick={() => setRenaming(f.name)}>Rename</button>
          <button className="link danger" onClick={delFolder}>Delete folder</button>
        </div>}
        <div className="exports">
          <button className="btn" disabled={!items.length} onClick={() => download('statecraft-library.bib', bibtex(items))}>Export BibTeX</button>
          <button className="btn" disabled={!items.length} onClick={() => download('statecraft-library.ris', ris(items))}>Export RIS (Zotero, Mendeley)</button>
          <button className="btn" disabled={!items.length} onClick={() => onCopy(items.map(citation).join('\n\n'), 'Citations copied')}>Copy citations</button>
        </div>
        <div className="dlist">
          {!items.length && <p className="empty">Nothing here yet. Press Save on any article or story.</p>}
          {items.map(it => (
            <div className="ditem" key={it.kind + it.id}>
              <a href={it.url} target="_blank" rel="noopener noreferrer">{it.title}</a>
              <span className="meta">{it.journal || it.source} · {fmtDate(it.date || it.published)}</span>
              <div className="acts">
                <select value={it.folderId || ''} onChange={e => move(it, e.target.value)} aria-label="Folder">
                  <option value="">No folder</option>
                  {library.folders.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <button className="link danger" onClick={() => remove(it)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

const Skeleton = () => <div className="card sk-card"><span className="sk" style={{ width: '40%' }} /><span className="sk h" style={{ width: '85%' }} /><span className="sk" style={{ width: '60%' }} /><span className="sk" style={{ width: '92%' }} /></div>;
const Icon = ({ d }) => <svg viewBox="0 0 20 20" aria-hidden="true"><path d={d} /></svg>;
// Faint IR motifs behind everything: globe, scales, dove, flag, handshake.
const Backdrop = () => (
  <div className="backdrop" aria-hidden="true">
    <svg viewBox="0 0 40 40" className="m m1"><circle cx="20" cy="20" r="15" /><path d="M5 20h30M20 5c5 4 7 9 7 15s-2 11-7 15M20 5c-5 4-7 9-7 15s2 11 7 15" /></svg>
    <svg viewBox="0 0 40 40" className="m m2"><path d="M20 6v28M10 34h20M8 12h24M8 12l-5 11h10Zm24 0-5 11h10Z" /></svg>
    <svg viewBox="0 0 40 40" className="m m3"><path d="M6 24c6 0 10-3 13-8 2 4 6 6 11 6-3 5-8 8-14 8-4 0-7-2-10-6Zm13-8c1-5 4-8 9-9-1 4-3 7-6 9" /></svg>
    <svg viewBox="0 0 40 40" className="m m4"><path d="M10 35V6M10 7c6-3 10 3 18 0v13c-8 3-12-3-18 0" /></svg>
    <svg viewBox="0 0 40 40" className="m m5"><circle cx="20" cy="20" r="15" /><path d="M5 20h30M20 5c5 4 7 9 7 15s-2 11-7 15M20 5c-5 4-7 9-7 15s2 11 7 15" /></svg>
    <svg viewBox="0 0 40 40" className="m m6"><path d="M20 6v28M10 34h20M8 12h24M8 12l-5 11h10Zm24 0-5 11h10Z" /></svg>
  </div>
);

const IN_PATH = 'M4.98 3.5C4.98 4.88 3.86 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.22 8h4.56v14H.22V8zm7.4 0h4.37v1.92h.06c.61-1.15 2.1-2.37 4.32-2.37 4.62 0 5.47 3.04 5.47 7v8.45h-4.55v-7.5c0-1.79-.03-4.09-2.49-4.09-2.5 0-2.88 1.95-2.88 3.96V22H7.62V8z';

function Footer({ onTab, onLibrary }) {
  return (
    <footer className="foot">
      <div className="foot-main">
        <div className="foot-about">
          <Brand />
          <p>New research from the SCImago 2025 Political Science and International Relations journals, Q1 to Q4, with world news alongside. Free, with no sign-up.</p>
        </div>
        <a className="dev" href="https://linkedin.com/in/misbahrumman" target="_blank" rel="noopener noreferrer">
          <div className="dev-row">
            <img src="/misbah.jpg" alt="Photo of Misbah, the developer of Statecraft" width="48" height="48" />
            <div><span className="dev-k">Developed by</span><strong>Misbah</strong></div>
            <span className="li"><svg viewBox="0 0 22 22" aria-hidden="true"><path d={IN_PATH} fill="currentColor" stroke="none" /></svg>LinkedIn</span>
          </div>
          <p>Postgraduate student and Research Assistant at the Department of International Relations, University of Chittagong.</p>
        </a>
        <div className="foot-links">
          <nav aria-label="Explore"><h2>Explore</h2><ul>
            <li><button onClick={() => onTab('research')}>Journal research</button></li>
            <li><button onClick={() => onTab('news')}>World news</button></li>
            <li><button onClick={onLibrary}>My library</button></li>
          </ul></nav>
          <nav aria-label="Sources"><h2>Sources</h2><ul>
            <li><a href="https://www.scimagojr.com/journalrank.php?category=3320" target="_blank" rel="noopener noreferrer">SCImago journal ranks</a></li>
            <li><a href="https://www.crossref.org/" target="_blank" rel="noopener noreferrer">Crossref</a></li>
            <li><a href="https://news.google.com/" target="_blank" rel="noopener noreferrer">Google News</a></li>
          </ul></nav>
        </div>
      </div>
      <div className="foot-base">
        <p>© {new Date().getFullYear()} the statecraft · Article data from Crossref. Rankings from SCImago 2025.</p>
        <a className="support" href="https://www.supportkori.com/misbu" target="_blank" rel="noopener noreferrer">Made with <svg viewBox="0 0 24 24" className="heart" aria-hidden="true"><path d="M2 9.5a5.5 5.5 0 0 1 9.6-3.7.6.6 0 0 0 .8 0A5.5 5.5 0 0 1 22 9.5c0 2.3-1.5 4-3 5.5l-5.5 5.3a2 2 0 0 1-3 0L5 15c-1.5-1.5-3-3.2-3-5.5" /></svg> · <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" /></svg> Support</a>
      </div>
    </footer>
  );
}

// Masonry: cards keep their own height; each goes to the next column in turn, so reading order stays left to right.
function Masonry({ children, min = 420, gap = 16 }) {
  const ref = useRef(null);
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setCols(Math.max(1, Math.floor((e.contentRect.width + gap) / (min + gap)))));
    ro.observe(el); return () => ro.disconnect();
  }, [min, gap]);
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  const columns = Array.from({ length: cols }, () => []);
  items.forEach((c, i) => columns[i % cols].push(c));
  return <div className="list" ref={ref} style={{ '--cols': cols }}>{columns.map((c, i) => <div className="col" key={i}>{c}</div>)}</div>;
}

function spanLabel(days) {
  const f = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const to = new Date(); const from = new Date(Date.now() - (days - 1) * 864e5);
  return days === 1 ? f(to) : `${f(from)} to ${f(to)}`;
}
