// Finds a story's featured picture: the og:image / twitter:image the article page itself declares.
// Google News links are first turned into the real article link.
const cache = new Map();
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

async function get(url, opts = {}, timeout = 12000) {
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
      if (/<\/head>/i.test(html) && !opts.full) break;
    }
    try { reader.cancel(); } catch {}
    return { html, url: res.url };
  } finally { clearTimeout(t); }
}

async function realUrl(url) {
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
  const arr = JSON.parse(chunk);
  const decoded = JSON.parse(arr[0][2])[1];
  return /^https?:\/\//.test(decoded) ? decoded : '';
}

function metaImage(html, base) {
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

// Google limits how often its news links may be opened, so pictures are never looked up for
// Google News links (they come from Bing or the outlet feed instead); a link is only decoded when you open it.
const blockedUntil = { t: 0 };
async function resolve(url) {
  if (!/news\.google\.com/.test(url || '')) return url;
  if (cache.has('r:' + url)) return cache.get('r:' + url);
  if (Date.now() < blockedUntil.t) return url;
  const p = realUrl(url).then(u => u || url).catch(e => { if (/429/.test(e.message)) blockedUntil.t = Date.now() + 15 * 60e3; return url; });
  cache.set('r:' + url, p);
  return p;
}

async function imageFor(url) {
  if (!/^https?:\/\//.test(url || '') || /news\.google\.com/.test(url)) return { image: '', url: '' };
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    try {
      const real = await realUrl(url);
      if (!real) return { image: '', url: '' };
      const { html, url: finalUrl } = await get(real);
      return { image: metaImage(html, finalUrl), url: finalUrl };
    } catch { return { image: '', url: '' }; }
  })();
  cache.set(url, p);
  return p;
}

module.exports = { imageFor, metaImage, resolve };
