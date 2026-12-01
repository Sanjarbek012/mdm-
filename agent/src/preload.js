'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mdm', {
  info: () => ipcRenderer.invoke('lock:info'),
  unlock: (code) => ipcRenderer.invoke('lock:unlock', String(code)),
  onUpdate: (cb) => ipcRenderer.on('lock:update', () => cb()),
  // To'lov eslatmasi oynasi
  reminderInfo: () => ipcRenderer.invoke('reminder:info'),
  closeReminder: () => ipcRenderer.invoke('reminder:close'),
});
