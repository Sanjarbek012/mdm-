'use strict';
const path = require('path');
const { BrowserWindow, screen } = require('electron');

/**
 * Har bir monitorda butun ekranni yopadigan oyna.
 * Asosiy monitorda kod kiritish joyi bor, qolganlarida faqat xabar.
 */
class LockScreen {
  constructor() {
    this.windows = [];
    this.active = false;
    this.allowClose = false;
    this.focusTimer = null;
    this.rebuildTimer = null;
    this.onDisplaysChanged = () => {
      clearTimeout(this.rebuildTimer);
      this.rebuildTimer = setTimeout(() => {
        if (this.active) this.rebuild();
      }, 500);
    };
  }

  show() {
    if (this.active) {
      this.update();
      return;
    }
    this.active = true;
    this.allowClose = false;
    this.rebuild();
    screen.on('display-added', this.onDisplaysChanged);
    screen.on('display-removed', this.onDisplaysChanged);
    screen.on('display-metrics-changed', this.onDisplaysChanged);
    // Foydalanuvchi boshqa oynaga o'tsa, bloklash oynasini qaytadan oldinga chiqaramiz
    this.focusTimer = setInterval(() => this.keepOnTop(), 700);
  }

  hide() {
    if (!this.active) return;
    this.active = false;
    clearInterval(this.focusTimer);
    screen.removeListener('display-added', this.onDisplaysChanged);
    screen.removeListener('display-removed', this.onDisplaysChanged);
    screen.removeListener('display-metrics-changed', this.onDisplaysChanged);
    this.destroyAll();
  }

  update() {
    for (const w of this.windows) {
      if (!w.isDestroyed()) w.webContents.send('lock:update');
    }
  }

  /** Windows o'chayotganda yopilishga ruxsat beramiz, aks holda kompyuter o'chmay qoladi */
  permitShutdown() {
    this.allowClose = true;
  }

  rebuild() {
    this.destroyAll();
    const primaryId = screen.getPrimaryDisplay().id;
    for (const display of screen.getAllDisplays()) {
      this.windows.push(this.createWindow(display, display.id === primaryId));
    }
  }

  destroyAll() {
    for (const w of this.windows) {
      if (!w.isDestroyed()) w.destroy();
    }
    this.windows = [];
  }

  keepOnTop() {
    if (!this.active) return;
    const primary = this.windows.find((w) => !w.isDestroyed() && w.__primary);
    for (const w of this.windows) {
      if (w.isDestroyed()) continue;
      if (w.isMinimized()) w.restore();
      if (!w.isVisible()) w.show();
      w.setAlwaysOnTop(true, 'screen-saver');
      w.moveTop();
    }
    if (primary && !primary.isFocused()) primary.focus();
  }

  createWindow(display, isPrimary) {
    const { x, y, width, height } = display.bounds;
    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
      show: false,
      frame: false,
      kiosk: true,
      fullscreen: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      backgroundColor: '#0f172a',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: false,
        spellcheck: false,
      },
    });
    win.__primary = isPrimary;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setMenu(null);

    win.on('close', (e) => {
      if (this.active && !this.allowClose) e.preventDefault();
    });
    win.on('session-end', () => this.permitShutdown());
    win.on('minimize', () => win.restore());

    const wc = win.webContents;
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('before-input-event', (e, input) => {
      const key = (input.key || '').toLowerCase();
      const blocked =
        (input.alt && key === 'f4') ||
        ['f5', 'f11', 'f12'].includes(key) ||
        (input.control && ['r', 'w', 'q', 'n', 't', 'p'].includes(key)) ||
        (input.control && input.shift && key === 'i');
      if (blocked) e.preventDefault();
    });
    // Sahifa qandaydir sabab bilan "qulab tushsa" — qayta yuklaymiz
    wc.on('render-process-gone', () => {
      if (this.active && !win.isDestroyed()) win.reload();
    });

    win.loadFile(path.join(__dirname, 'ui', 'lock.html'), {
      query: { primary: isPrimary ? '1' : '0' },
    });
    win.once('ready-to-show', () => {
      win.show();
      if (isPrimary) win.focus();
    });
    return win;
  }
}

module.exports = { LockScreen };
