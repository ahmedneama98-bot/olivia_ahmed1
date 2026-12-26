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
  service = require('./service/olivia-service').create(path.join(app.getPath('userData'), 'olivia-data'));
  ipcMain.handle('olivia:call', (e, method, token, payload) => service.handle(String(method), token, payload));
  // Optional LAN/mobile transport: set OLIVIA_LAN=1 (or create an empty "enable-lan" file in userData). Off by default.
  const fs = require('fs');
  if (process.env.OLIVIA_LAN === '1' || fs.existsSync(path.join(app.getPath('userData'), 'enable-lan'))) {
    require('./service/http').serve(service, { port: Number(process.env.OLIVIA_PORT) || 8787, host: process.env.OLIVIA_HOST || '0.0.0.0', origins: ['*'] }).catch(() => {});
  }
}
app.whenReady().then(() => { startService(); createWindow(); setupUpdates(); });
app.on('window-all-closed', () => app.quit());
