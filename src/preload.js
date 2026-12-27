const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pawnterDesktop', {
  ...ipcRenderer.sendSync('boot'),
  save: json => ipcRenderer.send('save', String(json)),
  paint: (px, w, h, hx, hy) => ipcRenderer.send('paint', px, w, h, hx, hy),
  app: (name, on) => ipcRenderer.send('app', String(name), !!on),
  onDesk: f => ipcRenderer.on('desk', (_, d) => f(d)),
  drawn: () => ipcRenderer.send('drawn'),
  words: w => ipcRenderer.send('words', w),
  pref: (key, on) => ipcRenderer.send('pref', String(key), !!on),
  onSettings: f => ipcRenderer.on('settings', (_, json, hidden) => f(json, hidden)),
  onPointer: f => ipcRenderer.on('pointer', (_, ...a) => f(...a))
});
