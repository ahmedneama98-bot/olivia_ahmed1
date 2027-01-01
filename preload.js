const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('OliviaIPC', { call: (method, token, payload) => ipcRenderer.invoke('olivia:call', method, token, payload) });
