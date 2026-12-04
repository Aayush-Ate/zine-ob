const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_CHANNELS = new Set([
  'vault:list-vaults', 'vault:list-notes', 'vault:create', 'vault:rename',
  'vault:delete', 'vault:add-existing', 'vault:import-files', 'note:create',
  'note:save', 'note:delete', 'export-pdf', 'print',
]);

contextBridge.exposeInMainWorld('electron', {
  invoke: (channel, ...args) => {
    if (typeof channel !== 'string' || !ALLOWED_CHANNELS.has(channel)) {
      return Promise.reject(new Error('Blocked IPC channel'));
    }
    return ipcRenderer.invoke(channel, ...args);
  },
});
