'use strict';
const path = require('path');
const { BrowserWindow, screen } = require('electron');

const WIDTH = 400;
const HEIGHT = 210;

/**
 * Ekranning pastki o'ng burchagida kichik eslatma: "2-dekabr kuni 500 000 so'm to'lov".
 * Ishga xalaqit bermaydi — foydalanuvchi "Tushundim" bilan yopadi.
 */
class ReminderWindow {
  constructor() {
    this.win = null;
    this.data = null;
  }

  show(data) {
    this.data = data;
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('lock:update');
      this.win.showInactive();
      return;
    }
    const { workArea } = screen.getPrimaryDisplay();
    this.win = new BrowserWindow({
      x: workArea.x + workArea.width - WIDTH - 16,
      y: workArea.y + workArea.height - HEIGHT - 16,
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: true,
      backgroundColor: '#ffffff',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: false,
      },
    });
    this.win.setMenu(null);
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.loadFile(path.join(__dirname, 'ui', 'reminder.html'));
    // Faol oynadan fokusni tortib olmaymiz
    this.win.once('ready-to-show', () => this.win && !this.win.isDestroyed() && this.win.showInactive());
    this.win.on('closed', () => (this.win = null));
  }

  hide() {
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}

module.exports = { ReminderWindow };
