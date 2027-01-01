const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    title: 'Olivia - Integrated Pharmacy Management System',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  Menu.setApplicationMenu(null);
  win.on('page-title-updated', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.maximize());
}

// Optional auto-update (off by default): enable with env OLIVIA_UPDATES=1 or an empty file "enable-updates" in the userData folder.
function setupUpdates() {
  try {
    const fs = require('fs');
    const on = process.env.OLIVIA_UPDATES === '1' || fs.existsSync(path.join(app.getPath('userData'), 'enable-updates'));
    if (!on || !app.isPackaged) return;
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('error', () => {});
    autoUpdater.checkForUpdates().catch(() => {});
  } catch (e) {}
}

// The data service owns the database (userData/olivia-data/olivia-vault.json); the renderer only holds a permission-filtered snapshot.
let service = null;
function startService() {
  const fs = require('fs'); let lanSrv = null; const PORT = Number(process.env.OLIVIA_PORT) || 8787;
  /* LAN transport for the mobile app: toggled by an admin from the app (settings.lan) or by OLIVIA_LAN=1 / an "enable-lan" file. Off by default. */
  const lan = {
    port: PORT, active: () => !!lanSrv,
    apply: async on => {
      if (!on) { if (lanSrv) { const s = lanSrv; lanSrv = null; await new Promise(r => { s.close(() => r()); if (s.closeAllConnections) s.closeAllConnections(); }); } return; }
      if (lanSrv) return;
      lanSrv = await require('./service/http').serve(service, { port: PORT, host: process.env.OLIVIA_HOST || '0.0.0.0', origins: ['*'] });
    }
  };
  service = require('./service/olivia-service').create(path.join(app.getPath('userData'), 'olivia-data'), { lan });
  ipcMain.handle('olivia:call', (e, method, token, payload) => service.handle(String(method), token, payload));
  setTimeout(() => service.tick(), 5000); setInterval(() => service.tick(), 3600 * 1000);
  if (process.env.OLIVIA_LAN === '1' || fs.existsSync(path.join(app.getPath('userData'), 'enable-lan')) || service.lanCfg().enabled) lan.apply(true).catch(() => { });
}
app.whenReady().then(() => { startService(); createWindow(); setupUpdates(); });
app.on('window-all-closed', () => app.quit());
