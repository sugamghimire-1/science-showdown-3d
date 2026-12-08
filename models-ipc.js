// Character model files for the game (see src/js/02e_models.js): lists and reads <fighterKey>.glb
// from game/models (shipped) and from a "models" folder next to the exe (drop-in, no rebuild).
const { ipcMain } = require('electron');
const path = require('path'), fs = require('fs');
module.exports = function registerModelIpc(appDir) {
  const MODEL_DIRS = () => [path.join(appDir, 'game', 'models'), path.join(path.dirname(process.execPath), 'models')];
  const modelFile = {};
  ipcMain.handle('models-list', () => {
    for (const k in modelFile) delete modelFile[k];
    for (const d of MODEL_DIRS()) { let names = []; try { names = fs.readdirSync(d); } catch (e) { continue; }
      for (const n of names) { const mm = /^([a-z0-9_-]+).glb$/i.exec(n); if (mm) modelFile[mm[1].toLowerCase()] = path.join(d, n); } } // later folders win
    return Object.keys(modelFile);
  });
  ipcMain.handle('models-read', (e, key) => { const f = modelFile[String(key).toLowerCase()]; if (!f) return null; try { return fs.readFileSync(f); } catch (err) { return null; } });
};
