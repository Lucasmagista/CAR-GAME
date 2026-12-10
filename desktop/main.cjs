const { app, BrowserWindow, net, protocol } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let initializing = true;

protocol.registerSchemesAsPrivileged([{
  scheme: 'dustline',
  privileges: { standard: true, secure: true, supportFetchAPI: true }
}]);

const gameRoot = () => app.isPackaged
  ? path.join(process.resourcesPath, 'game')
  : path.join(__dirname, '..', 'web', 'dist');

function registerGameProtocol() {
  protocol.handle('dustline', request => {
    const url = new URL(request.url);
    if (url.host !== 'game' || !['GET', 'HEAD'].includes(request.method))
      return new Response('Not found', { status: 404 });
    const root = gameRoot();
    let requested;
    try { requested = decodeURIComponent(url.pathname); }
    catch { return new Response('Bad path', { status: 400 }); }
    const file = path.resolve(root, '.' + requested);
    const relative = path.relative(root, file);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative))
      return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// Read the previous file:// save before opening the new standard origin.
async function readLegacySave() {
  const old = new BrowserWindow({ show: false, webPreferences: {
    nodeIntegration: false, contextIsolation: true, sandbox: true
  } });
  try {
    await old.loadFile(path.join(gameRoot(), 'index.html'));
    return await old.webContents.executeJavaScript(`(() => {
      const out = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key === 'dustline.save.v1' || key === 'dustline.save.backup.v1' || key.startsWith('dustline.ghost.'))
            out[key] = localStorage.getItem(key);
        }
      } catch (_) {}
      return out;
    })()`);
  } catch (error) {
    console.warn('Previous save could not be read:', error);
    return {};
  } finally {
    if (!old.isDestroyed()) old.destroy();
  }
}

async function createWindow(legacySave = {}) {
  const win = new BrowserWindow({
    show: false, width: 1280, height: 800, minWidth: 800, minHeight: 560,
    backgroundColor: '#11131a', autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  await win.loadURL('dustline://game/index.html');
  if (Object.keys(legacySave).length) {
    const imported = await win.webContents.executeJavaScript(`(() => {
      try {
        if (localStorage.getItem('dustline.save.v1')) return false;
        const saved = ${JSON.stringify(legacySave)};
        for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
        return true;
      } catch (_) { return false; }
    })()`);
    if (imported) await new Promise(resolve => {
      win.webContents.once('did-finish-load', resolve);
      win.reload();
    });
  }
  win.show();
  return win;
}

app.whenReady().then(async () => {
  registerGameProtocol();
  const legacySave = await readLegacySave();
  await createWindow(legacySave);
  initializing = false;
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow().catch(console.error);
  });
}).catch(error => { initializing = false; console.error(error); app.quit(); });

app.on('window-all-closed', () => { if (!initializing && process.platform !== 'darwin') app.quit(); });
