// Collects AI politics / policy news from Google News searches and direct outlet RSS feeds,
// removes duplicates, groups the same story across outlets and ranks the day's top picks.
import { XMLParser } from 'fast-xml-parser';
import { OUTLETS, FEEDS, newsQueries } from './sources.js';
import { enrich } from './images.js';
const NEWS_THEMES = [];
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
async function getText(url) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } catch (e) { if (e.name === 'AbortError') throw new Error('timed out'); throw e; } finally { clearTimeout(t); }
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text' });

const AI_RE = /\b(AI|A\.I\.|artificial intelligence|machine learning|chatbots?|ChatGPT|OpenAI|Anthropic|Claude|DeepMind|Gemini|LLMs?|deepfakes?|generative|algorithm\w*|Nvidia|semiconductor\w*|chips?|DeepSeek|Copilot|Grok|xAI|Mistral|superintelligence|AGI|data cent(er|re)s?)\b/;
const POLICY_RE = /\b(polic\w*|govern\w*|regulat\w*|law\w*|legislat\w*|bill|ban\w*|geopolit\w*|diplomac\w*|diplomat\w*|summit|treat\w*|cooperat\w*|sanction\w*|export\w*|tariff\w*|security|military|defen[cs]e|war|election\w*|democra\w*|rights|ethic\w*|safety|court|lawsuit|sue\w*|congress|senate|parliament|minister\w*|president|government\w*|state\w*|nation\w*|china|russia|eu|un|g7|g20|oecd|unesco|nato|white house|trump|xi|sovereign\w*|race|rival\w*|oversight|guardrail\w*|copyright|privacy|union\w*|workers?|jobs?)\b/i;

const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been it its this that these those after over into about amid says said say new will can could would should may might than more most how why what who when where which not but has have had his her their our your you we they he she them i vs via up out off just also'.split(' '));

const text = v => (v == null ? '' : typeof v === 'object' ? (v['#text'] ?? '') : String(v));
const stripHtml = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

function outletFor(name, url) {
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const n = (name || '').toLowerCase();
  return OUTLETS.find(o => [o.domain, ...(o.alt || [])].some(d => host.endsWith(d))) ||
    OUTLETS.find(o => n && (o.name.toLowerCase() === n || n.startsWith(o.name.toLowerCase()) || o.name.toLowerCase().startsWith(n)));
}

// How good a link is: the outlet's own site > another real site > a Google News link (it still
// leads to the outlet) > a copy on a re-publishing portal such as MSN or Yahoo.
const PORTALS = /(^|\.)(msn\.com|yahoo\.com|aol\.com|newsbreak\.com|flipboard\.com|smartnews\.com|ground\.news)$/;
function linkRank(url, source) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return -1; }
  if (/news\.google\.com$/.test(host)) return 1;
  if (PORTALS.test(host)) return 0;
  const o = outletFor(source, '');
  if (o && [o.domain, ...(o.alt || [])].some(d => host.endsWith(d))) return 3;
  return 2;
}

function tokens(title) {
  const words = title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
  return [...new Set(words.map(w => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)))];
}

function themesFor(s) {
  return NEWS_THEMES.filter(t => t.re.test(s) || (t.re2 && t.re2.test(s))).map(t => t.id);
}

async function googleNews(query, days) {
  const when = days <= 1 ? '1d' : `${Math.ceil(days)}d`;
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(`${query} when:${when}`) + '&hl=en-US&gl=US&ceid=US:en';
  const xml = await getText(url);
  const items = [].concat(parser.parse(xml)?.rss?.channel?.item || []);
  return items.map(it => {
    const source = text(it.source) || '';
    let title = stripHtml(text(it.title));
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    return {
      title,
      url: text(it.link),
      source,
      sourceUrl: it.source?.['@url'] || '',
      published: new Date(text(it.pubDate)).toISOString(),
      snippet: '',
      via: 'Google News'
    };
  });
}

// Picture from an RSS item: media:content, media:thumbnail, enclosure, or an <img> in the description.
function feedImage(it) {
  const pick = v => [].concat(v || []).map(x => x && x['@url']).filter(u => /^https:\/\//.test(u || ''));
  const media = pick(it['media:content']).concat(pick(it['media:group']?.['media:content']));
  const thumbs = pick(it['media:thumbnail']);
  const enc = [].concat(it.enclosure || []).filter(e => /^image\//.test(e?.['@type'] || '')).map(e => e['@url']);
  const img = /<img[^>]+src=["'](https:[^"']+)["']/i.exec(text(it.description) || text(it['content:encoded']) || '')?.[1];
  // The biggest media:content is usually last on the Guardian; thumbnails are small.
  return media[media.length - 1] || enc[0] || thumbs[thumbs.length - 1] || img || '';
}

// Bing News RSS: direct article links and a picture for most stories.
async function bingNews(query, days) {
  const interval = days <= 1 ? '7' : days <= 7 ? '8' : '9';
  const q = query.replace(/\bwhen:\S+/g, '');
  const url = 'https://www.bing.com/news/search?format=rss&count=50&q=' + encodeURIComponent(q) + '&qft=' + encodeURIComponent(`interval="${interval}"`) + '&setlang=en-us&cc=us';
  const xml = await getText(url);
  const items = [].concat(parser.parse(xml)?.rss?.channel?.item || []);
  return items.map(it => {
    let link = text(it.link);
    try { const u = new URL(link); if (u.hostname.endsWith('bing.com') && u.searchParams.get('url')) link = u.searchParams.get('url'); } catch {}
    let image = text(it['News:Image']);
    if (image) image = image.replace(/^http:/, 'https:') + '&w=640&h=360&c=14';
    const source = text(it['News:Source']).replace(/ on MSN$/, '');
    return { title: stripHtml(text(it.title)), url: link, source, sourceUrl: link, published: new Date(text(it.pubDate)).toISOString(), snippet: stripHtml(text(it.description)).slice(0, 400), image, via: 'Bing' };
  });
}

// Runs async jobs a few at a time, with a short pause, so news sites don't see a burst.
async function limited(jobs, n, gap = 250) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); await new Promise(r => setTimeout(r, gap)); }
  }));
  return out;
}

async function feed(f) {
  const xml = await getText(f.url);
  const doc = parser.parse(xml);
  const items = [].concat(doc?.rss?.channel?.item || doc?.['rdf:RDF']?.item || doc?.feed?.entry || []);
  return items.map(it => {
    const link = typeof it.link === 'object' ? (it.link['@href'] || text(it.link)) : text(it.link);
    const date = text(it.pubDate) || text(it['dc:date']) || text(it.updated) || text(it.published);
    return {
      title: stripHtml(text(it.title)),
      url: link,
      source: f.source,
      sourceUrl: '',
      published: date ? new Date(date).toISOString() : null,
      snippet: stripHtml(text(it.description) || text(it.summary)).slice(0, 400),
      image: feedImage(it),
      via: 'RSS',
      aiOnly: !!f.aiOnly
    };
  });
}

const IR_RE = /\b(foreign|diplomac\w*|diplomat\w*|geopolit\w*|war|wars|military|sanction\w*|summit|treat\w*|ceasefire|conflict\w*|nato|un|united nations|security council|minister\w*|president|election\w*|border|tariff\w*|trade|talks|relations|allies|alliance|embassy|refugee\w*|nuclear|troops|missile\w*|invasion|peace|government|eu|g7|g20|brics|asean)\b/i;
function isRelevant(it, mode) {
  if (mode === 'ir') return !it.aiOnly && IR_RE.test(`${it.title} ${it.snippet}`);
  const s = `${it.title} ${it.snippet}`;
  if (it.aiOnly) return POLICY_RE.test(s);
  return AI_RE.test(s) && (it.via === 'Google News' || it.via === 'Bing' || POLICY_RE.test(s));
}

// Groups articles that report the same story, using title word overlap.
function cluster(items) {
  const clusters = [];
  for (const it of items) {
    let best = null, bestScore = 0;
    for (const c of clusters) {
      const inter = it._tok.filter(w => c.tok.has(w)).length;
      const score = inter / Math.min(it._tok.length || 1, c.tok.size || 1);
      if (inter >= 3 && score > bestScore) { best = c; bestScore = score; }
    }
    if (best && bestScore >= 0.45) { best.items.push(it); it._tok.forEach(w => best.tok.add(w)); }
    else clusters.push({ items: [it], tok: new Set(it._tok) });
  }
  return clusters;
}

async function fetchNews({ days = 1, query = '', mode = 'ir' } = {}) {
  const errors = [];
  const queries = query ? (mode === 'ir' ? [`${query}`] : [`${query}`, `${query} (AI OR "artificial intelligence")`]) : newsQueries(mode);
  // Google News is asked gently (two at a time) and skipped for the rest of the round if it says "too many requests".
  let googleBlocked = false;
  const gJobs = queries.map(q => async () => {
    if (googleBlocked) return [];
    try { return await googleNews(q, days); }
    catch (e) { if (/429|503/.test(e.message)) googleBlocked = true; errors.push(`Google News: ${e.message}`); return []; }
  });
  const bJobs = queries.map(q => async () => bingNews(q, days).catch(e => { errors.push(`Bing News: ${e.message}`); return []; }));
  const fJobs = (query ? [] : FEEDS.filter(f => mode !== 'ir' || !f.aiOnly)).map(f => async () => feed(f).catch(e => { errors.push(`${f.source} feed: ${e.message}`); return []; }));
  const all = (await Promise.all([limited(gJobs, 2, 400), limited(bJobs, 3, 200), limited(fJobs, 4, 0)])).flat(2);
  if (googleBlocked) errors.push('Google News asked the app to slow down; showing Bing News and outlet feeds for now.');
  const since = Date.now() - days * 86400e3;

  // Merge duplicates (same URL or same title) and keep the richer copy.
  const byKey = new Map();
  for (const it of all) {
    if (!it.title || !it.url || !it.published) continue;
    if (new Date(it.published).getTime() < since) continue;
    if (!query && !isRelevant(it, mode)) continue;
    const key = it.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 90);
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, it); continue; }
    const src = prev.via === 'Google News' ? prev.source : it.source;
    const best = linkRank(it.url, src) > linkRank(prev.url, src) ? it : prev;
    byKey.set(key, { ...prev, ...it, url: best.url, source: src, snippet: prev.snippet || it.snippet || '', image: prev.image || it.image || '' });
  }
  const items = [...byKey.values()].map(it => {
    const o = outletFor(it.source, it.sourceUrl || it.url);
    const s = `${it.title} ${it.snippet}`;
    return {
      id: Buffer.from(it.url).toString('base64url').slice(-40),
      title: it.title,
      url: it.url,
      source: o ? o.name : it.source,
      tier: o ? o.tier : 1,
      published: it.published,
      snippet: it.snippet,
      image: it.image || '',
      themes: themesFor(s),
      _tok: tokens(it.title)
    };
  });

  // Rank stories: covered by more outlets, by bigger outlets, more recent, more on-topic.
  const now = Date.now();
  const clusters = cluster(items.sort((a, b) => b.tier - a.tier));
  for (const c of clusters) {
    const outlets = new Set(c.items.map(i => i.source));
    const maxTier = Math.max(...c.items.map(i => i.tier));
    const newest = Math.max(...c.items.map(i => +new Date(i.published)));
    const themeCount = new Set(c.items.flatMap(i => i.themes)).size;
    const ageH = (now - newest) / 3600e3;
    c.score = outlets.size * 4 + maxTier * 2 + Math.min(themeCount, 4) + Math.max(0, 3 - ageH / (8 * Math.max(days, 1)));
    c.outlets = [...outlets];
    c.items.forEach(i => { i.score = c.score; i.coverage = c.outlets; i.clusterSize = c.items.length; });
  }
  clusters.sort((a, b) => b.score - a.score);
  // Google News gives only its own redirect link and no picture. For the newest of those, find the
  // real article link and read its og:image (results stay in the 30-minute cache).
  const share = () => { for (const c of clusters) { const img = c.items.find(i => i.image)?.image; if (img) c.items.forEach(i => { if (!i.image) i.image = img; }); } };
  share();
  // Prefer items that lead a top story, then the newest.
  const leads = new Set(clusters.slice(0, 12).flatMap(c => c.items.slice(0, 1)));
  const want = [...leads, ...items.filter(i => !leads.has(i))].filter(i => !i.image || /news\.google\.com/.test(i.url));
  await enrich(want, { max: 45, budgetMs: 18000, workers: 6 }).catch(() => {});
  share();
  const topPicks = clusters.slice(0, 8).map(c => {
    const lead = [...c.items].sort((a, b) => b.tier - a.tier || linkRank(b.url, b.source) - linkRank(a.url, a.source) || (b.snippet ? 1 : 0) - (a.snippet ? 1 : 0))[0];
    return { ...lead, coverage: c.outlets, related: c.items.filter(i => i !== lead).map(i => ({ title: i.title, url: i.url, source: i.source })) };
  });
  items.forEach(i => delete i._tok);
  topPicks.forEach(i => delete i._tok);
  items.sort((a, b) => new Date(b.published) - new Date(a.published));
  return { items, topPicks, errors: [...new Set(errors)], fetchedAt: new Date().toISOString() };
}

export { fetchNews };
