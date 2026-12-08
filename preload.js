const { contextBridge, ipcRenderer } = require('electron');
const arg = (name) => { const a = process.argv.find(s => s.startsWith('--' + name + '=')); return a ? +a.split('=')[1] || 0 : 0; };
contextBridge.exposeInMainWorld('ssApp', {
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
  fpsUnlocked: process.argv.includes('--ss-unlocked=1'), // started with the 60 FPS cap and v-sync off
  setFpsCap: (cap) => ipcRenderer.send('set-fps-cap', cap),
  listModels: () => ipcRenderer.invoke('models-list'), // fighter keys that have a GLB model
  readModel: (key) => ipcRenderer.invoke('models-read', key), // -> Uint8Array | null
  ramGB: arg('ss-ram'), cores: arg('ss-cores'), // for the first-run graphics level pick
});
