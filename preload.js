const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ssApp', {
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
  fpsUnlocked: process.argv.includes('--ss-unlocked=1'), // started with the 60 FPS cap and v-sync off
  setFpsCap: (cap) => ipcRenderer.send('set-fps-cap', cap),
});
