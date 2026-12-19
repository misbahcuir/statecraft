const { app, BrowserWindow, ipcMain, shell, clipboard, nativeTheme, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { fetchNews } = require('./news');
const { journalPapers, semanticScholar, findJournal } = require('./research');
const zotero = require('./zotero');
const { scholar } = require('./scholar');
const { imageFor, resolve } = require('./images');
const { JOURNALS, IR_LIST, NEWS_THEMES, RESEARCH_PRESETS, OUTLETS } = require('./sources');
const { clearCache } = require('./http');

const file = name => path.join(app.getPath('userData'), name);
const DEFAULT_SETTINGS = { email: '', s2Key: '', journals: null, appearance: 'system', zoteroTarget: '' };

function readJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return fallback; }
}
function writeJson(name, data) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  const tmp = file(name + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file(name));
}
const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...readJson('settings.json', {}) });

// Library: folders and saved items. Version 1 kept saved items inside settings; move them over once.
function loadLibrary() {
  let lib = readJson('library.json', null);
  if (!lib) {
    lib = { folders: [], items: [] };
    const old = readJson('settings.json', {}).saved;
    if (old) {
      for (const n of old.news || []) lib.items.push({ ...n, kind: 'news', folderId: null, savedAt: n.savedAt || new Date().toISOString() });
      for (const p of old.research || []) lib.items.push({ ...p, kind: 'paper', folderId: null, savedAt: p.savedAt || new Date().toISOString() });
    }
    writeJson('library.json', lib);
  }
  return lib;
}

function applyAppearance(a) { nativeTheme.themeSource = ['light', 'dark'].includes(a) ? a : 'system'; }

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    titleBarStyle: 'hiddenInset',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d1514' : '#fbfcfc',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
  // The built-in reader: keep it locked down, and open its pop-ups inside the reader.
  win.webContents.on('will-attach-webview', (_e, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    if (!/^https?:\/\//.test(params.src || 'about:blank') && params.src !== 'about:blank') params.src = 'about:blank';
  });
}

app.on('web-contents-created', (_e, contents) => {
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) contents.loadURL(url); return { action: 'deny' }; });
    contents.on('will-navigate', (e, url) => { if (!/^https?:\/\//.test(url)) e.preventDefault(); });
  }
});

ipcMain.handle('news', (_e, opts) => fetchNews(opts));
ipcMain.handle('research:journal', (_e, opts) => journalPapers({ ...opts, settings: loadSettings() }));
ipcMain.handle('research:s2', (_e, opts) => semanticScholar({ ...opts, settings: loadSettings() }));
ipcMain.handle('image', (_e, url) => imageFor(url));
ipcMain.handle('resolve', (_e, url) => resolve(url));
ipcMain.handle('research:scholar', (_e, opts) => scholar(opts));
ipcMain.handle('journal:find', (_e, name) => findJournal(name));
ipcMain.handle('open', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
// Open in Google Chrome if it is installed, otherwise in the default browser.
ipcMain.handle('open-chrome', (_e, url) => {
  if (!/^https?:\/\//.test(url)) return false;
  return new Promise(res => {
    require('child_process').execFile('open', ['-a', 'Google Chrome', url], err => { if (err) shell.openExternal(url); res(!err); });
  });
});
ipcMain.handle('copy', (_e, text) => clipboard.writeText(String(text)));
ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:set', (_e, s) => {
  const next = { ...loadSettings(), ...s };
  delete next.saved;
  writeJson('settings.json', next);
  applyAppearance(next.appearance);
  return next;
});
ipcMain.handle('library:get', () => loadLibrary());
ipcMain.handle('library:set', (_e, lib) => { writeJson('library.json', { folders: lib.folders || [], items: lib.items || [] }); return loadLibrary(); });
ipcMain.handle('zotero:collections', () => zotero.collections());
ipcMain.handle('zotero:save', (_e, item, target) => zotero.save(item, target));
ipcMain.handle('defaults', () => ({ journals: JOURNALS, irJournals: IR_LIST, themes: NEWS_THEMES.map(t => ({ id: t.id, label: t.label })), presets: RESEARCH_PRESETS, outlets: OUTLETS }));
ipcMain.handle('cache:clear', () => clearCache());

app.setName('IGAIC Radar');
app.whenReady().then(() => {
  applyAppearance(loadSettings().appearance);
  const reader = session.fromPartition('persist:reader');
  reader.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  // Look like plain Chrome to websites (some sites block apps that announce themselves as Electron).
  reader.setUserAgent(app.userAgentFallback.replace(/\s(IGAIC Radar|igaic-radar)\/\S+/i, '').replace(/\sElectron\/\S+/, ''));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
