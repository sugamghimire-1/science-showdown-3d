// Electron shell for Science Showdown: opens the game in its own fullscreen window.
const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
// real RAM / core count for the game's first-run graphics pick (the browser's navigator.deviceMemory stops at 8 GB)
const HW_ARGS = ['--ss-ram=' + Math.round(os.totalmem() / 2 ** 30), '--ss-cores=' + ((os.cpus() || []).length || 4)];
// FPS limits above 60 need Chromium's frame cap and v-sync switched off, which only works at startup: the game saves the choice here
const DISPLAY = () => path.join(app.getPath('userData'), 'display.json');
let fpsCap = 60; try { fpsCap = JSON.parse(fs.readFileSync(DISPLAY(), 'utf8')).fpsCap; } catch (e) { }
const unlocked = fpsCap === 0 || fpsCap > 60;
if (unlocked) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
require('./models-ipc.js')(__dirname); // character models: game/models/<fighterKey>.glb
ipcMain.on('set-fps-cap', (e, cap) => { try { fs.writeFileSync(DISPLAY(), JSON.stringify({ fpsCap: cap })); } catch (err) { } });

let win;
function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1600, height: 900, fullscreen: true, backgroundColor: '#000000', title: 'Science Showdown',
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: ['--ss-unlocked=' + (unlocked ? 1 : 0), ...HW_ARGS], spellcheck: false },
  });
  win.loadFile(path.join(__dirname, 'game', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // keep everything inside the app: block navigation and pop-up windows
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}
ipcMain.on('toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with Intel + NVIDIA/AMD: render on the real graphics card, not the iGPU
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // let the intro's sound play right away
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
