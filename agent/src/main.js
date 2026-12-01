'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const { app, ipcMain, Menu, nativeImage, powerMonitor, Tray } = require('electron');
const paths = require('./paths');
const { readJson, writeJson, log } = require('./storage');
const { createApi } = require('./api');
const { randomDigits, verifyOfflineCode } = require('./crypto');
const { LockScreen } = require('./lockscreen');
const { ReminderWindow } = require('./reminder');

const AGENT_VERSION = require('../package.json').version;
const MAX_FAILED = 5; // shuncha noto'g'ri koddan keyin…
const BLOCK_MINUTES = 5; // …shuncha daqiqa kutish kerak

let config;
let api;
let identity; // { deviceId, token, offlineSecret }
let state; // { locked, lockVersion, message, challengeDigits, offlineUnlockedVersion, failedAttempts, blockedUntil }
let lockScreen;
let reminderWindow;
let tray;
let pollMs = 15000;
let pollTimer = null;
let polling = false;
let lastContact = null;

// ---------- Holat ----------
function defaultState() {
  return {
    locked: false,
    lockVersion: 0,
    message: '',
    challengeDigits: '',
    offlineUnlockedVersion: null,
    failedAttempts: 0,
    blockedUntil: 0,
    // Serverdan: to'lov muddati kelganda internet bo'lmasa ham o'zi bloklanadi
    scheduledLock: null, // { at, lockVersion, message }
    // Do'kon ma'lumoti: bloklash ekranidagi telefon va to'lov usuli (oflayn ham ko'rinsin)
    shopInfo: null, // { name, contact, paymentInfo }
    // Eslatma bugun ko'rsatildimi: { [installmentId]: 'YYYY-MM-DD' }
    remindersShown: {},
    // Do'kon "agentni o'chirish" buyrug'ini berdi
    uninstalling: false,
  };
}

function saveState() {
  writeJson(paths.stateFile, state);
}

function lock(lockVersion, message) {
  state.locked = true;
  state.lockVersion = lockVersion;
  state.message = message || '';
  state.challengeDigits = randomDigits(6);
  state.failedAttempts = 0;
  state.blockedUntil = 0;
  saveState();
  log(`BLOKLANDI (versiya ${lockVersion})`);
  lockScreen.show();
  updateTray();
}

function unlock(reason) {
  state.locked = false;
  state.failedAttempts = 0;
  state.blockedUntil = 0;
  saveState();
  log(`OCHILDI (${reason})`);
  lockScreen.hide();
  updateTray();
}

/** Internet yo'q bo'lsa ham to'lov muddati kelganini tekshiradi */
function checkScheduledLock() {
  const s = state.scheduledLock;
  if (state.locked || !s || state.uninstalling) return;
  if (Date.now() < Date.parse(s.at)) return;
  if (state.offlineUnlockedVersion === s.lockVersion) return;
  // Server bilan aloqa bor bo'lsa, qarorni server qiladi (soat noto'g'ri bo'lsa ham xato bloklanmaydi)
  if (lastContact && Date.now() - lastContact.getTime() < 2 * 60 * 1000) return;
  state.scheduledLock = null;
  log("To'lov muddati keldi — oflayn bloklash");
  lock(s.lockVersion, s.message);
}

function applyServerState(resp) {
  // Do'kon agentni o'chirishni buyurdi: ekranni ochamiz, SYSTEM yangilovchi fayllarni olib tashlaydi
  if (resp.command === 'uninstall') {
    startUninstall();
    return;
  }

  const sched = resp.scheduledLock || null;
  const shopInfo = resp.shopInfo || null;
  if (
    JSON.stringify(sched) !== JSON.stringify(state.scheduledLock) ||
    JSON.stringify(shopInfo) !== JSON.stringify(state.shopInfo)
  ) {
    const infoChanged = JSON.stringify(shopInfo) !== JSON.stringify(state.shopInfo);
    state.scheduledLock = sched;
    state.shopInfo = shopInfo;
    saveState();
    if (infoChanged && state.locked) lockScreen.update();
  }

  maybeShowReminder(resp.reminder);

  if (resp.locked) {
    // Shu bloklash allaqachon oflayn kod bilan ochilgan — server keyingi so'rovda tozalaydi
    if (state.offlineUnlockedVersion === resp.lockVersion) return;
    if (!state.locked || state.lockVersion !== resp.lockVersion) {
      lock(resp.lockVersion, resp.message);
    } else if (state.message !== resp.message) {
      state.message = resp.message;
      saveState();
      lockScreen.update();
    }
  } else if (state.locked) {
    unlock('server buyrug\'i');
  }
}

/** To'lov yaqinlashganda — kuniga bir marta kichik eslatma oynasi */
function maybeShowReminder(reminder) {
  if (!reminder || state.locked) return;
  const today = new Date().toISOString().slice(0, 10);
  if (state.remindersShown[reminder.installmentId] === today) return;
  state.remindersShown = { [reminder.installmentId]: today }; // eskilarini tozalaymiz
  saveState();
  log(`Eslatma: ${reminder.dueDateText}, ${reminder.amountText} so'm`);
  reminderWindow.show({ ...reminder, shop: state.shopInfo });
}

/** Masofadan o'chirish: ekranni ochamiz va flag qoldiramiz — update.ps1 (SYSTEM) qolganini qiladi */
function startUninstall() {
  if (!state.uninstalling) {
    log("Do'kon agentni o'chirishni buyurdi");
    state.uninstalling = true;
    state.scheduledLock = null;
    saveState();
  }
  if (state.locked) unlock("o'chirish buyrug'i");
  reminderWindow.hide();
  try {
    fs.writeFileSync(paths.uninstallFlag, new Date().toISOString());
  } catch (err) {
    log(`Flag yozilmadi: ${err.message}`);
  }
  updateTray();
}

// ---------- Server bilan aloqa ----------
async function enroll() {
  if (!config.enrollKey) throw new Error('config.json da enrollKey yo\'q');
  const resp = await api.register({
    enrollKey: config.enrollKey,
    hostname: os.hostname().slice(0, 100),
    username: safeUsername(),
    agentVersion: AGENT_VERSION,
  });
  identity = { deviceId: resp.deviceId, token: resp.token, offlineSecret: resp.offlineSecret };
  writeJson(paths.identityFile, identity);
  log(`Serverda ro'yxatdan o'tdi: ${identity.deviceId}`);
  if (resp.pollSeconds) pollMs = clampPoll(resp.pollSeconds);
}

async function poll() {
  if (polling) return;
  polling = true;
  clearTimeout(pollTimer);
  try {
    if (!identity) await enroll();
    const resp = await api.heartbeat(identity.token, {
      hostname: os.hostname().slice(0, 100),
      username: safeUsername(),
      agentVersion: AGENT_VERSION,
      offlineUnlockedVersion: state.offlineUnlockedVersion,
      uninstalling: state.uninstalling || undefined,
    });
    lastContact = new Date();
    if (resp.pollSeconds) pollMs = clampPoll(resp.pollSeconds);
    applyServerState(resp);
    updateTray();
  } catch (err) {
    if (err.status === 401) {
      log('Server qurilmani tanimadi (panelda o\'chirilgan bo\'lishi mumkin). Agentni qayta o\'rnating.');
    } else {
      log(`Server bilan aloqa yo'q: ${err.message}`);
    }
  } finally {
    polling = false;
    pollTimer = setTimeout(poll, pollMs);
  }
}

function clampPoll(seconds) {
  return Math.min(300, Math.max(5, Number(seconds) || 15)) * 1000;
}

function safeUsername() {
  try {
    return os.userInfo().username.slice(0, 100);
  } catch {
    return '';
  }
}

// ---------- Bloklash oynasi bilan aloqa ----------
function registerIpc() {
  ipcMain.handle('lock:info', () => ({
    locked: state.locked,
    message: state.message,
    contact: (state.shopInfo && state.shopInfo.contact) || config.contact || '',
    paymentInfo: (state.shopInfo && state.shopInfo.paymentInfo) || '',
    shopName: (state.shopInfo && state.shopInfo.name) || '',
    hostname: os.hostname(),
    challenge: `${state.lockVersion}-${state.challengeDigits}`,
    blockedUntil: state.blockedUntil,
  }));

  ipcMain.handle('reminder:info', () => reminderWindow.data);
  ipcMain.handle('reminder:close', () => reminderWindow.hide());

  ipcMain.handle('lock:unlock', (_e, code) => {
    if (!state.locked) return { ok: true };
    const now = Date.now();
    if (state.blockedUntil > now) {
      const min = Math.ceil((state.blockedUntil - now) / 60000);
      return { ok: false, error: `Juda ko'p noto'g'ri urinish. ${min} daqiqadan keyin qayta urining.` };
    }
    if (!identity) return { ok: false, error: 'Qurilma hali serverga ulanmagan.' };

    const ok = verifyOfflineCode(identity.offlineSecret, state.lockVersion, state.challengeDigits, code);
    if (ok) {
      state.offlineUnlockedVersion = state.lockVersion;
      unlock('oflayn kod');
      poll(); // internet bo'lsa, serverga darhol xabar beramiz
      return { ok: true };
    }

    state.failedAttempts += 1;
    if (state.failedAttempts >= MAX_FAILED) {
      state.failedAttempts = 0;
      state.blockedUntil = now + BLOCK_MINUTES * 60000;
    }
    saveState();
    log('Noto\'g\'ri oflayn kod kiritildi');
    return { ok: false, error: "Kod noto'g'ri." };
  });
}

// ---------- Tray (pastki o'ng burchakdagi belgi) ----------
function updateTray() {
  if (!tray) return;
  const status = state.uninstalling ? "O'chirilmoqda" : state.locked ? 'Bloklangan' : 'Ochiq';
  const contact = lastContact ? lastContact.toLocaleTimeString() : 'hali yo\'q';
  tray.setToolTip(`MdmAgent — bu noutbuk masofadan boshqariladi\nHolat: ${status}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Bu noutbuk masofadan boshqariladi', enabled: false },
      { label: `Holat: ${status}`, enabled: false },
      { label: `Server: ${config.serverUrl}`, enabled: false },
      { label: `Oxirgi aloqa: ${contact}`, enabled: false },
      { type: 'separator' },
      { label: 'Hozir tekshirish', click: () => poll() },
    ]),
  );
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png'));
  tray = new Tray(icon);
  updateTray();
}

// ---------- Ishga tushish ----------
function start() {
  config = readJson(paths.configFile, null);
  if (!config || !config.serverUrl) {
    log(`config.json topilmadi yoki serverUrl yo'q: ${paths.configFile}`);
    app.exit(1);
    return;
  }
  if (!/^https:\/\//i.test(config.serverUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(config.serverUrl)) {
    log('OGOHLANTIRISH: server HTTPS emas. Haqiqiy ishlatishda albatta HTTPS qo\'ying.');
  }

  api = createApi(config.serverUrl);
  identity = readJson(paths.identityFile, null);
  state = { ...defaultState(), ...readJson(paths.stateFile, {}) };
  lockScreen = new LockScreen();
  reminderWindow = new ReminderWindow();

  registerIpc();
  createTray();

  // Qayta yoqilganda ham bloklangan holat saqlanadi — internetni kutmasdan darhol bloklaymiz
  if (state.uninstalling) startUninstall();
  else if (state.locked) lockScreen.show();
  checkScheduledLock();
  setInterval(checkScheduledLock, 30000);

  powerMonitor.on('resume', () => poll());
  powerMonitor.on('unlock-screen', () => poll());

  log(`Agent ishga tushdi v${AGENT_VERSION}, server: ${config.serverUrl}`);
  poll();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('uz.local.mdmagent');
  app.whenReady().then(start);

  // Oynalar yopilsa ham agent ishlashda davom etadi
  app.on('window-all-closed', () => {});

  // Bloklangan paytda dasturni yopib bo'lmaydi (Windows o'chayotgan holatdan tashqari)
  app.on('before-quit', (e) => {
    if (state && state.locked && lockScreen && !lockScreen.allowClose) e.preventDefault();
  });
}
