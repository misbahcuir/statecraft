// Small fetch helpers with a timeout, a short in-memory cache and a plain user agent.
const cache = new Map();
const TTL = 10 * 60 * 1000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) IGAICRadar/1.0';

async function request(url, { headers = {}, timeout = 20000, noCache = false } = {}) {
  const hit = cache.get(url);
  if (!noCache && hit && Date.now() - hit.t < TTL) return hit.body;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    cache.set(url, { t: Date.now(), body });
    return body;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const getText = (url, opts) => request(url, opts);
const getJson = async (url, opts) => JSON.parse(await request(url, opts));
const clearCache = () => cache.clear();

module.exports = { getText, getJson, clearCache };
