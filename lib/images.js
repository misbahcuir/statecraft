// Finds a story's featured picture (the og:image the article page declares) and, for
// Google News links, the real article link. Used only on the server; results sit in the
// 30-minute news cache, so each article page is read at most once per half hour.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

async function get(url, opts = {}, timeout = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...(opts.headers || {}) }, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    // Pictures are declared in <head>, so the first part of the page is enough.
    const reader = res.body.getReader(); let html = ''; const dec = new TextDecoder();
    while (html.length < 400000) {
      const { done, value } = await reader.read(); if (done) break;
      html += dec.decode(value, { stream: true });
      if (!opts.full && /<\/head>/i.test(html)) break;
    }
    try { reader.cancel(); } catch {}
    return { html, url: res.url };
  } finally { clearTimeout(t); }
}

export async function realUrl(url) {
  const m = /news\.google\.com\/(?:rss\/)?articles\/([^?/]+)/.exec(url);
  if (!m) return url;
  const id = m[1];
  const { html } = await get(`https://news.google.com/articles/${id}?hl=en-US&gl=US&ceid=US:en`, { full: true });
  const sig = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
  const ts = /data-n-a-ts="([^"]+)"/.exec(html)?.[1];
  if (!sig || !ts) return '';
  const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sig]);
  const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]));
  const { html: out } = await get('https://news.google.com/_/DotsSplashUi/data/batchexecute', { method: 'POST', body, full: true, headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' } });
  const chunk = out.split('\n\n')[1];
  if (!chunk) return '';
  const decoded = JSON.parse(JSON.parse(chunk)[0][2])[1];
  return /^https?:\/\//.test(decoded) ? decoded : '';
}

export function metaImage(html, base) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const want of ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    for (const t of tags) {
      const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(t)?.[1];
      if (!key || key.toLowerCase() !== want) continue;
      const c = /content\s*=\s*["']([^"']+)["']/i.exec(t)?.[1];
      if (c) { try { const u = new URL(c.replace(/&amp;/g, '&'), base).href; if (/^https:\/\//.test(u)) return u; } catch {} }
    }
  }
  return '';
}

// Fills in direct links and pictures for up to `max` items, newest first, within `budgetMs`.
// Stops asking Google as soon as it says "too many requests".
export async function enrich(items, { max = 40, budgetMs = 18000, workers = 5 } = {}) {
  const todo = items.filter(i => !i.image || /news\.google\.com/.test(i.url))
    .sort((a, b) => new Date(b.published) - new Date(a.published)).slice(0, max);
  const end = Date.now() + budgetMs;
  let googleOff = false, i = 0, found = 0, decoded = 0;
  async function one(it) {
    let url = it.url;
    if (/news\.google\.com/.test(url)) {
      if (googleOff) return;
      try { url = await realUrl(url); } catch (e) { if (/429|503/.test(e.message)) googleOff = true; return; }
      if (!url) return;
      it.url = url; decoded++;
    }
    if (it.image) return;
    try { const { html, url: final } = await get(url); const img = metaImage(html, final); if (img) { it.image = img; found++; } } catch {}
  }
  await Promise.all(Array.from({ length: workers }, async () => {
    while (i < todo.length && Date.now() < end) await one(todo[i++]);
  }));
  return { tried: Math.min(i, todo.length), decoded, found };
}
