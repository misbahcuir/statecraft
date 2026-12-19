// Test harness: runs the app with canned responses instead of the internet.
const fs = require('fs'); const path = require('path');
const F = n => path.join(__dirname, 'fixtures', n);
const now = Date.now();
const fill = s => s.replace(/NOW-(\d+)/g, (_, h) => new Date(now - h * 3600e3).toUTCString()).replace(/TODAY-(\d+)/g, (_, d) => new Date(now - d * 86400e3).toISOString().slice(0, 10)).replace(/TODAYT/g, new Date(now).toISOString().slice(0, 10) + 'T');
const TOPICS = ['Governing generative AI in the European Union: the AI Act and its limits', 'Algorithmic sovereignty and the Global South', 'Artificial intelligence and national security: US–China rivalry', 'AI diplomacy at the United Nations', 'Accountability for algorithmic decision-making in the public sector', 'Military AI and autonomous weapons: arms control prospects', 'ChatGPT, disinformation and democracy', 'Trust and transparency in AI regulation'];
function crossref(u) {
  const issn = /issn:([0-9X-]+)/.exec(decodeURIComponent(u))?.[1] || '0';
  const from = /from-pub-date:([0-9-]+)/.exec(decodeURIComponent(u))[1];
  const span = Math.max(1, (now - new Date(from)) / 86400e3);
  const n = 3 + (parseInt(issn.replace(/\D/g, '').slice(-2)) % 5) + Math.floor(span / 60);
  const items = Array.from({ length: n }, (_, i) => {
    const d = new Date(now - ((i * 37 + issn.length * 11) % Math.ceil(span)) * 86400e3);
    return { DOI: `10.1000/${issn}.${i}`, title: [TOPICS[(i + issn.length) % TOPICS.length] + (i > 7 ? ` (${i})` : '')], published: { 'date-parts': [[d.getFullYear(), d.getMonth() + 1, d.getDate()]] }, author: [{ given: 'Amina', family: 'Rahman' }, { given: 'Lukas', family: 'Weber' }], abstract: '<jats:p>This article examines how artificial intelligence governance is shaped by geopolitics, regulation and international cooperation, drawing on cases from China, the European Union and the Global South.</jats:p>', publisher: 'Springer', 'is-referenced-by-count': i * 3, license: i % 2 ? [{ URL: 'https://creativecommons.org/licenses/by/4.0/' }] : [] };
  });
  return JSON.stringify({ message: { items } });
}
global.fetch = async (url, opts = {}) => {
  const u = String(url); let body = null;
  if (u.includes('news.google.com')) body = fill(fs.readFileSync(F('gn.xml'), 'utf8'));
  else if (u.includes('theguardian.com/technology')) body = fill(fs.readFileSync(F('guardian.xml'), 'utf8'));
  else if (u.includes('api.crossref.org/works')) body = crossref(u);
  else if (u.includes('api.semanticscholar.org')) body = JSON.stringify({ data: [{ title: 'Artificial intelligence governance and democracy in South Asia', publicationDate: new Date(now - 5 * 86400e3).toISOString().slice(0, 10), venue: 'Policy & Internet', authors: [{ name: 'R. Hossain' }], abstract: 'AI policy in Bangladesh and India.', externalIds: { DOI: '10.1/s2' }, citationCount: 4, s2FieldsOfStudy: [{ category: 'Political Science' }] }] });
  else if (u.includes('bing.com/news')) body = `<?xml version="1.0"?><rss xmlns:News="x"><channel><item><title>G20 exposes global divide over AI regulation</title><link>http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fwww.reuters.com%2fg20-ai&amp;c=1</link><description>G20 leaders differed over AI regulation and China.</description><pubDate>${new Date(now - 3 * 3600e3).toUTCString()}</pubDate><News:Source>Reuters on MSN</News:Source><News:Image>http://img.test/th?id=1&amp;pid=News</News:Image></item></channel></rss>`;
  else if (/theguardian\.com\/x\d/.test(u)) body = '<html><head><meta property="og:image" content="https://img.test/p.png"></head></html>';
  else if (u.includes('127.0.0.1:23119/connector/getSelectedCollection')) body = JSON.stringify({ id: null, libraryID: 1, targets: [{ id: 'L1', name: 'My Library', level: 0 }, { id: 'C1', name: 'AI governance', level: 1 }, { id: 'C2', name: 'Thesis', level: 1 }] });
  else if (u.includes('127.0.0.1:23119/connector/')) { global.ZOT = (global.ZOT || []).concat([[u, opts.body]]); body = '{}'; }
  if (body == null) return { ok: false, status: 503, text: async () => '' };
  return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
};
const { app, BrowserWindow } = require('electron');
app.setPath('userData', '/tmp/radar-test');
if (process.env.SHOT) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  app.whenReady().then(() => setTimeout(async () => {
    const w = BrowserWindow.getAllWindows()[0];
    const js = s => w.webContents.executeJavaScript(s);
    const shot = async name => fs.writeFileSync(path.join(process.env.SHOT, name + '.png'), (await w.webContents.capturePage()).toPNG());
    const { protocol, net } = require('electron');
    const png = fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.png'));
    for (const ses of [require('electron').session.defaultSession]) ses.protocol.handle('https', req => req.url.startsWith('https://img.test/') ? new Response(png, { headers: { 'content-type': 'image/png' } }) : net.fetch(req, { bypassCustomProtocolHandlers: true }));
    for (const mode of ['light', 'dark']) {
      await js(`window.radar.setSettings({appearance:'${mode}'})`); await wait(400);
      await js(`document.querySelector('[data-tab=news]').click()`); await wait(1500); await shot(mode + '-news');
      await js(`document.querySelector('[data-tab=research]').click()`); await wait(60); await shot(mode + '-research-loading');
      await wait(2500); await shot(mode + '-research');
      if (mode === 'light') {
        console.log('YEAR', await js(`(async()=>{document.querySelector('#range [data-v="90"]').click(); await new Promise(r=>setTimeout(r,2500)); const a=document.getElementById('res-status').textContent; document.querySelector('#range [data-v="365"]').click(); await new Promise(r=>setTimeout(r,3000)); return a+' || '+document.getElementById('res-status').textContent})()`));
        await js(`document.querySelector('#res-list [data-save]').click()`); await wait(800); await shot('light-popover');
        await js(`document.getElementById('pop-zot').click()`); await wait(500);
        console.log('ZOT', JSON.stringify(global.ZOT || []).slice(0, 400));
        await js(`document.getElementById('pop-lib').click()`); await wait(300);
        await js(`document.querySelector('#news-list [data-save]') || document.querySelector('[data-tab=news]').click()`); await wait(800);
        await js(`document.querySelector('#news-list [data-save]').click()`); await wait(400); await js(`document.getElementById('pop-lib').click()`); await wait(400);
      }
      await js(`document.querySelector('[data-tab=library]').click()`); await wait(700); await shot(mode + '-library');
    }
    await js(`document.querySelector('[data-tab=news]').click()`); await wait(800); await js(`document.querySelector('#news-list [data-read]').click()`); await wait(2500); await shot('reader');
    w.setSize(1900, 1000); await js(`document.querySelector('[data-tab=news]').click()`); await wait(300); await js(`document.getElementById('r-close').click()`); await wait(1500); await shot('wide-news');
    await js(`document.querySelector('#mode [data-v=ir]').click()`); await wait(1500); await shot('ir-news');
    await js(`document.querySelector('[data-tab=research]').click()`); await wait(3500); await shot('ir-research');
    console.log('IR', await js(`document.getElementById('news-status').textContent + ' || ' + document.getElementById('res-status').textContent`));
    console.log('STATUS', await js(`document.getElementById('news-status').textContent + ' || ' + document.getElementById('res-status').textContent`));
    app.quit();
  }, 3000));
}
require('../src/main.js');
