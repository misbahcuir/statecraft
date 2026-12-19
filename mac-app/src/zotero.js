// Saves items into the Zotero desktop app through its local connector (the same way the
// Zotero browser extension does). Zotero must be open on this Mac. Nothing leaves the computer.
const BASE = 'http://127.0.0.1:23119/connector';
const HEADERS = { 'Content-Type': 'application/json', 'Zotero-Allowed-Request': '1', 'User-Agent': 'IGAICRadar/2.0' };

async function call(path, body, timeout = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(BASE + path, { method: 'POST', headers: HEADERS, body: JSON.stringify(body || {}), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`Zotero answered ${res.status}${text ? ': ' + text.slice(0, 120) : ''}`);
    return text ? JSON.parse(text) : {};
  } catch (e) {
    if (e.name === 'AbortError' || /ECONNREFUSED|fetch failed/.test(String(e.message) + String(e.cause))) {
      throw new Error('Zotero is not open. Open the Zotero app and try again.');
    }
    throw e;
  } finally { clearTimeout(t); }
}

// Libraries and folders (Zotero calls them collections), indented by level.
async function collections() {
  const r = await call('/getSelectedCollection', {});
  return { selected: r.id ? `C${r.id}` : `L${r.libraryID}`, targets: (r.targets || []).map(t => ({ id: t.id, name: t.name, level: t.level || 0 })) };
}

function splitName(full) {
  const parts = String(full).trim().split(/\s+/);
  if (parts.length < 2) return { lastName: full, firstName: '', creatorType: 'author' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1], creatorType: 'author' };
}

function toZotero(item) {
  const today = new Date().toISOString().slice(0, 10);
  if (item.kind === 'news') {
    return {
      itemType: 'newspaperArticle',
      title: item.title,
      publicationTitle: item.source,
      date: (item.published || '').slice(0, 10),
      url: item.url,
      abstractNote: item.snippet || '',
      accessDate: today,
      creators: [],
      tags: (item.tags || []).map(tag => ({ tag })),
      attachments: []
    };
  }
  return {
    itemType: 'journalArticle',
    title: item.title,
    publicationTitle: item.journal,
    date: item.date,
    DOI: item.doi || '',
    url: item.url,
    abstractNote: item.abstract || '',
    accessDate: today,
    creators: (item.authors || []).slice(0, 40).map(splitName),
    tags: (item.tags || []).map(tag => ({ tag })),
    attachments: []
  };
}

// target: "L1" for a library root or "C123" for a folder.
async function save(item, target) {
  const sessionID = 'igaic-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const zi = { ...toZotero(item), id: sessionID + '-1' };
  await call('/saveItems', { sessionID, uri: item.url, items: [zi] }, 20000);
  if (target) await call('/updateSession', { sessionID, target, tags: ['IGAIC Radar'] });
  return { ok: true };
}

module.exports = { collections, save };
