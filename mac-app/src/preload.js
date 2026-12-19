const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('radar', {
  news: opts => ipcRenderer.invoke('news', opts),
  journal: opts => ipcRenderer.invoke('research:journal', opts),
  s2: opts => ipcRenderer.invoke('research:s2', opts),
  resolve: url => ipcRenderer.invoke('resolve', url),
  image: url => ipcRenderer.invoke('image', url),
  scholar: opts => ipcRenderer.invoke('research:scholar', opts),
  findJournal: name => ipcRenderer.invoke('journal:find', name),
  openChrome: url => ipcRenderer.invoke('open-chrome', url),
  open: url => ipcRenderer.invoke('open', url),
  copy: text => ipcRenderer.invoke('copy', text),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: s => ipcRenderer.invoke('settings:set', s),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  setLibrary: lib => ipcRenderer.invoke('library:set', lib),
  zoteroCollections: () => ipcRenderer.invoke('zotero:collections'),
  zoteroSave: (item, target) => ipcRenderer.invoke('zotero:save', item, target),
  defaults: () => ipcRenderer.invoke('defaults'),
  refreshAll: () => ipcRenderer.invoke('cache:clear')
});
