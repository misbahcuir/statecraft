// Google Scholar has no API. We open the results page in a hidden window (sharing the
// reader's cookies, so a "not a robot" check solved in the reader carries over) and read the results.
const { BrowserWindow } = require('electron');

const EXTRACT = `(() => {
  const captcha = !!document.querySelector('#gs_captcha_ccl, #captcha-form, form[action*="sorry"]') || /sorry\\/index|ipv4\\.google/.test(location.href);
  const items = [...document.querySelectorAll('.gs_r.gs_or.gs_scl')].map(r => {
    const a = r.querySelector('.gs_rt a');
    const t = r.querySelector('.gs_rt');
    const pdf = r.querySelector('.gs_or_ggsm a');
    const cited = [...r.querySelectorAll('.gs_fl a')].find(x => /Cited by/.test(x.textContent));
    const age = r.querySelector('.gs_age');
    return {
      title: (t ? t.textContent : '').replace(/^\\[[A-Z]+\\]\\s*/, '').trim(),
      url: a ? a.href : '',
      byline: (r.querySelector('.gs_a') || {}).textContent || '',
      snippet: ((r.querySelector('.gs_rs') || {}).textContent || '').replace(/^\\s*\\d+ days? ago\\s*[-—–]\\s*/, '').trim(),
      age: age ? age.textContent : '',
      pdf: pdf ? pdf.href : '',
      cited: cited ? parseInt(cited.textContent.replace(/\\D/g, ''), 10) || 0 : 0
    };
  });
  return { captcha, items, url: location.href };
})()`;

function loadHidden(url) {
  return new Promise((resolve, reject) => {
    const w = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { partition: 'persist:reader', sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true } });
    const done = (fn, v) => { clearTimeout(timer); fn(v); setImmediate(() => { if (!w.isDestroyed()) w.destroy(); }); };
    const timer = setTimeout(() => done(reject, new Error('Google Scholar timed out')), 25000);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.once('did-finish-load', async () => {
      try { done(resolve, await w.webContents.executeJavaScript(EXTRACT)); } catch (e) { done(reject, e); }
    });
    w.webContents.once('did-fail-load', (_e, code, desc) => { if (code !== -3) done(reject, new Error('Google Scholar did not load: ' + desc)); });
    w.loadURL(url);
  });
}

function parseByline(b) {
  // "A Rahman, L Weber - AI & Society, 2026 - Springer"
  const parts = b.replace(/\u00a0/g, ' ').split(' - ');
  const authors = (parts[0] || '').split(',').map(s => s.replace('…', '').trim()).filter(Boolean);
  const mid = parts[1] || '';
  const year = (mid.match(/\b(19|20)\d{2}\b/) || [''])[0];
  const venue = mid.replace(/,?\s*\b(19|20)\d{2}\b/, '').replace(/…/g, '').trim();
  return { authors, year, venue: venue || (parts[2] || '').trim() };
}

const DEFAULT_Q = '"artificial intelligence" (governance OR policy OR regulation OR geopolitics OR diplomacy)';

async function scholar({ query = '', days = 30, mode = 'ai' }) {
  const today = new Date();
  const from = new Date(Date.now() - (days - 1) * 86400e3);
  const out = []; const seen = new Set();
  const sortByDate = days <= 365;
  for (const start of [0, 10, 20]) {
    const p = new URLSearchParams({ q: query || (mode === 'ir' ? '"international relations" OR "foreign policy" OR geopolitics OR diplomacy' : DEFAULT_Q), hl: 'en', as_ylo: String(from.getFullYear()) });
    if (sortByDate) p.set('scisbd', '1');
    if (start) p.set('start', String(start));
    const url = 'https://scholar.google.com/scholar?' + p.toString();
    const r = await loadHidden(url);
    if (r.captcha) {
      if (out.length) break;
      return { captcha: true, url, items: [] };
    }
    let older = false;
    for (const it of r.items) {
      if (!it.title || seen.has(it.title.toLowerCase())) continue;
      seen.add(it.title.toLowerCase());
      const b = parseByline(it.byline);
      let date = '';
      const m = /(\d+)\s+days?\s+ago/.exec(it.age || '');
      if (m) date = new Date(today - Number(m[1]) * 86400e3).toISOString().slice(0, 10);
      else if (b.year) date = `${b.year}-01-01`;
      if (m && new Date(date) < from) { older = true; continue; }
      out.push({
        id: ('gs-' + it.title.toLowerCase().replace(/[^a-z0-9]/g, '')).slice(0, 60),
        title: it.title, url: it.url, doi: '',
        journal: b.venue || 'Google Scholar', publisher: '', core: false,
        date, dateApprox: !m, authors: b.authors, abstract: it.snippet,
        citations: it.cited, pdf: it.pdf, openAccess: !!it.pdf, origin: 'Google Scholar'
      });
    }
    if (older || r.items.length < 10) break;
    await new Promise(res => setTimeout(res, 1200 + Math.random() * 800));
  }
  return { captcha: false, items: out };
}

module.exports = { scholar, loadHidden, parseByline };
