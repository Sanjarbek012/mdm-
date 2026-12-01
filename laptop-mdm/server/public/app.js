'use strict';

const $ = (sel) => document.querySelector(sel);
const TOKEN_KEY = 'mdm_token';
let devices = [];
let refreshTimer = null;

// ---------- API ----------
async function api(path, options = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const res = await fetch('/api' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401 && path !== '/auth/login') {
    logout();
    throw new Error('Sessiya tugadi, qaytadan kiring');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(msg || 'Xatolik: ' + res.status);
  }
  return data;
}

// ---------- Yordamchilar ----------
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) node.append(c);
  return node;
}

function timeAgo(iso) {
  if (!iso) return '—';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return `${s} soniya oldin`;
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  return new Date(iso).toLocaleString('uz-UZ');
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const fmtDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d}-${MONTHS[m - 1]} ${y}`; };
const fmtSum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function todayStr(offsetDays = 0) {
  const t = new Date(Date.now() + offsetDays * 86400000);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
/** To'lov holati: qarz bormi, keyingi to'lov qachon */
function payInfo(d) {
  const list = d.installments || [];
  const today = todayStr();
  const unpaid = list.filter((i) => !i.paidAt);
  const overdue = unpaid.filter((i) => i.dueDate <= today);
  return { list, unpaid, overdue, next: unpaid.find((i) => i.dueDate > today) };
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
}

function openDialog(dialog) {
  return new Promise((resolve) => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}

function confirmDialog(title, text) {
  const d = $('#confirm-dialog');
  d.querySelector('[data-title]').textContent = title;
  d.querySelector('[data-text]').textContent = text;
  return openDialog(d).then((v) => v === 'ok');
}

// ---------- Kirish / chiqish ----------
function showLogin() {
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
  clearInterval(refreshTimer);
}

function showApp() {
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  refresh();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(refresh, 5000);
}

function logout() {
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin();
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  $('#login-error').textContent = '';
  try {
    const { token } = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: form.username.value, password: form.password.value }),
    });
    sessionStorage.setItem(TOKEN_KEY, token);
    form.password.value = '';
    showApp();
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});

$('#logout').addEventListener('click', logout);

// ---------- Ro'yxat ----------
async function refresh() {
  try {
    const [list, events] = await Promise.all([api('/devices'), api('/events')]);
    devices = list;
    renderDevices();
    renderEvents(events);
  } catch (err) {
    if (sessionStorage.getItem(TOKEN_KEY)) toast(err.message);
  }
}

function renderDevices() {
  const tbody = $('#devices');
  tbody.replaceChildren();
  $('#empty').classList.toggle('hidden', devices.length > 0);

  const lockedCount = devices.filter((d) => d.locked).length;
  const onlineCount = devices.filter((d) => d.online).length;
  $('#summary').textContent = `Jami: ${devices.length} · Onlayn: ${onlineCount} · Bloklangan: ${lockedCount}`;

  for (const d of devices) {
    const actions = el('td', { class: 'actions-cell' }, [
      d.locked
        ? el('button', { class: 'small primary', text: 'Ochish', onclick: () => doUnlock(d) })
        : el('button', { class: 'small danger', text: 'Bloklash', onclick: () => doLock(d) }),
      d.locked ? el('button', { class: 'small', text: 'Oflayn kod', onclick: () => doOfflineCode(d) }) : null,
      el('button', { class: 'small', text: "To'lovlar", onclick: () => openPay(d) }),
      el('button', { class: 'small ghost', text: 'Nomi', title: "Nomini o'zgartirish", onclick: () => doRename(d) }),
      el('button', { class: 'small ghost', text: "O'chirish", onclick: () => doDelete(d) }),
    ]);

    tbody.append(
      el('tr', {}, [
        el('td', {}, [
          el('b', { text: d.name }),
          d.customerName || d.customerPhone
            ? el('div', { class: 'sub', text: [d.customerName, d.customerPhone].filter(Boolean).join(' · ') })
            : null,
        ]),
        el('td', {}, [el('div', { text: d.hostname }), el('div', { class: 'sub', text: d.username || '—' })]),
        el('td', {}, [
          el('span', { class: 'badge ' + (d.online ? 'online' : 'offline'), text: d.online ? 'Onlayn' : 'Oflayn' }),
        ]),
        el('td', {}, [
          el('span', {
            class: 'badge ' + (d.locked ? 'locked' : 'unlocked'),
            text: d.locked ? (d.lockReason === 'payment' ? "Bloklangan (to'lov)" : 'Bloklangan') : 'Ochiq',
          }),
          d.locked && !d.online ? el('div', { class: 'sub', text: 'Ulanganda bloklanadi' }) : null,
        ]),
        payCell(d),
        el('td', { class: 'sub', text: timeAgo(d.lastSeenAt) }),
        actions,
      ]),
    );
  }
}

function payCell(d) {
  const { list, overdue, next } = payInfo(d);
  if (!list.length) return el('td', { class: 'sub', text: '—' });
  if (overdue.length) {
    const sum = overdue.reduce((s, i) => s + i.amount, 0);
    return el('td', {}, [
      el('span', { class: 'badge overdue', text: `Qarz: ${fmtSum(sum)} so'm` }),
      el('div', { class: 'sub', text: `${fmtDate(overdue[0].dueDate)} dan beri` }),
    ]);
  }
  if (next) {
    const soon = next.dueDate <= todayStr(3);
    return el('td', {}, [
      el('span', { class: 'badge ' + (soon ? 'soon' : 'due'), text: `Keyingi: ${fmtDate(next.dueDate)}` }),
      el('div', { class: 'sub', text: `${fmtSum(next.amount)} so'm` }),
    ]);
  }
  return el('td', {}, [el('span', { class: 'badge paid', text: "To'liq to'langan" })]);
}

const EVENT_TEXT = {
  registered: "ulandi (ro'yxatdan o'tdi)",
  locked: 'bloklandi',
  unlocked: 'ochildi',
  unlocked_offline: 'oflayn kod bilan ochildi',
  offline_code: 'uchun oflayn kod olindi',
  renamed: 'nomi o\'zgartirildi',
  auto_locked: "avtomatik bloklandi",
  schedule_created: "uchun to'lov jadvali yaratildi",
  schedule_deleted: "to'lov jadvali o'chirildi",
  customer_updated: "mijoz ma'lumoti yangilandi",
  paid: "to'lov qabul qilindi",
  unpaid: "to'lov bekor qilindi",
  deleted: "ro'yxatdan o'chirildi",
};

function renderEvents(events) {
  const ul = $('#events');
  ul.replaceChildren(
    ...events.slice(0, 50).map((e) =>
      el('li', {}, [
        el('time', { text: new Date(e.at).toLocaleString('uz-UZ') }),
        el('b', { text: e.deviceName }),
        ' ' + (EVENT_TEXT[e.type] || e.type) + (e.details ? ` — ${e.details}` : ''),
      ]),
    ),
  );
}

// ---------- Amallar ----------
async function doLock(d) {
  const dialog = $('#lock-dialog');
  dialog.querySelector('[data-name]').textContent = d.name;
  dialog.querySelector('textarea').value = '';
  if ((await openDialog(dialog)) !== 'ok') return;
  try {
    await api(`/devices/${d.id}/lock`, {
      method: 'POST',
      body: JSON.stringify({ message: dialog.querySelector('textarea').value }),
    });
    toast(d.online ? `${d.name} bloklanmoqda…` : `${d.name} internetga ulanishi bilan bloklanadi`);
    refresh();
  } catch (err) {
    toast(err.message);
  }
}

async function doUnlock(d) {
  if (d.lockReason === 'payment') {
    const ok = await confirmDialog(
      `${d.name} to'lovsiz ochilsinmi?`,
      "Bu noutbuk to'lov qilinmagani uchun bloklangan. Qo'lda ochsangiz, shu oy uchun qayta bloklanmaydi (imtiyoz). " +
        "Agar mijoz to'lagan bo'lsa, buning o'rniga \"To'lovlar\" oynasida \"To'landi\" ni bosing.",
    );
    if (!ok) return;
  }
  try {
    await api(`/devices/${d.id}/unlock`, { method: 'POST' });
    toast(d.online ? `${d.name} ochilmoqda…` : `${d.name} ulanganda ochiladi. Shoshilinch bo'lsa — "Oflayn kod"`);
    refresh();
  } catch (err) {
    toast(err.message);
  }
}

function doOfflineCode(d) {
  const dialog = $('#offline-dialog');
  const input = dialog.querySelector('input');
  const result = $('#offline-result');
  dialog.querySelector('[data-name]').textContent = d.name;
  input.value = '';
  result.classList.add('hidden');
  $('#offline-error').textContent = '';

  const submit = $('#offline-submit');
  submit.onclick = async (e) => {
    e.preventDefault(); // oynani yopmaymiz — kod shu yerda ko'rinadi
    $('#offline-error').textContent = '';
    try {
      const { code } = await api(`/devices/${d.id}/offline-code`, {
        method: 'POST',
        body: JSON.stringify({ challenge: input.value }),
      });
      result.textContent = code.slice(0, 4) + ' ' + code.slice(4);
      result.classList.remove('hidden');
    } catch (err) {
      $('#offline-error').textContent = err.message;
    }
  };
  openDialog(dialog);
}

async function doRename(d) {
  const dialog = $('#rename-dialog');
  const input = dialog.querySelector('input');
  input.value = d.name;
  if ((await openDialog(dialog)) !== 'ok') return;
  try {
    await api(`/devices/${d.id}`, { method: 'PATCH', body: JSON.stringify({ name: input.value }) });
    refresh();
  } catch (err) {
    toast(err.message);
  }
}

async function doDelete(d) {
  const ok = await confirmDialog(
    `${d.name} ro'yxatdan o'chirilsinmi?`,
    "Avval agentni noutbukdan olib tashlang (uninstall.ps1). Aks holda noutbuk boshqaruvdan chiqib qoladi va qayta ulanmaydi.",
  );
  if (!ok) return;
  try {
    await api(`/devices/${d.id}`, { method: 'DELETE' });
    refresh();
  } catch (err) {
    toast(err.message);
  }
}

// ---------- Noutbuk qo'shish ----------
let enrollKey = '';
function buildCommand() {
  const contact = $('#add-contact').value.replace(/"/g, "'");
  return (
    'powershell -ExecutionPolicy Bypass -File .\\install.ps1 `\n' +
    `    -ServerUrl "${location.origin}" \`\n` +
    `    -EnrollKey "${enrollKey}" \`\n` +
    `    -Contact "${contact}"`
  );
}
$('#add-device').addEventListener('click', async () => {
  try {
    enrollKey = (await api('/settings')).enrollKey || '';
  } catch (err) {
    return toast(err.message);
  }
  $('#add-server').textContent = location.origin;
  $('#add-command').textContent = buildCommand();
  openDialog($('#add-dialog'));
});
$('#add-contact').addEventListener('input', () => ($('#add-command').textContent = buildCommand()));
$('#add-copy').addEventListener('click', async () => {
  const text = buildCommand();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // http:// manzilda clipboard ishlamasligi mumkin — matnni belgilab beramiz
    const range = document.createRange();
    range.selectNodeContents($('#add-command'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.execCommand('copy');
  }
  toast('Buyruq nusxalandi');
});

// ---------- To'lovlar ----------
let payDeviceId = null;

function openPay(d) {
  payDeviceId = d.id;
  $('#pay-customer').value = d.customerName || '';
  $('#pay-phone').value = d.customerPhone || '';
  $('#pay-start').value = '';
  $('#pay-amount').value = '';
  $('#pay-months').value = 12;
  $('#pay-error').textContent = '';
  renderPay(d);
  $('#pay-dialog').showModal();
}

function renderPay(d) {
  const dialog = $('#pay-dialog');
  dialog.querySelector('[data-name]').textContent = d.name;
  const { list, overdue } = payInfo(d);
  const has = list.length > 0;
  $('#pay-create').classList.toggle('hidden', has);
  $('#pay-list').classList.toggle('hidden', !has);
  if (!has) return;

  const total = list.reduce((s, i) => s + i.amount, 0);
  const paid = list.filter((i) => i.paidAt).reduce((s, i) => s + i.amount, 0);
  const debt = overdue.reduce((s, i) => s + i.amount, 0);
  $('#pay-summary').textContent =
    `Jami: ${fmtSum(total)} so'm · To'langan: ${fmtSum(paid)} · Qolgan: ${fmtSum(total - paid)}` +
    (debt ? ` · Muddati o'tgan qarz: ${fmtSum(debt)} so'm` : '');

  const today = todayStr();
  $('#pay-rows').replaceChildren(
    ...list.map((i, idx) => {
      const isOverdue = !i.paidAt && i.dueDate <= today;
      const status = i.paidAt
        ? el('span', { class: 'badge paid', text: `To'langan ${new Date(i.paidAt).toLocaleDateString('uz-UZ')}` })
        : isOverdue
          ? el('span', { class: 'badge overdue', text: "Muddati o'tgan" })
          : el('span', { class: 'badge due', text: 'Kutilmoqda' });
      const btn = i.paidAt
        ? el('button', { class: 'small ghost', text: 'Bekor qilish', onclick: () => setPaid(i, false) })
        : el('button', { class: 'small primary', text: "To'landi", onclick: () => setPaid(i, true) });
      return el('tr', { class: isOverdue ? 'overdue-row' : '' }, [
        el('td', { text: String(idx + 1) }),
        el('td', { text: fmtDate(i.dueDate) }),
        el('td', { text: fmtSum(i.amount) + " so'm" }),
        el('td', {}, [status]),
        el('td', {}, [btn]),
      ]);
    }),
  );
}

async function payAction(fn) {
  $('#pay-error').textContent = '';
  try {
    const updated = await fn();
    devices = devices.map((x) => (x.id === updated.id ? updated : x));
    renderPay(updated);
    renderDevices();
    return updated;
  } catch (err) {
    $('#pay-error').textContent = err.message;
  }
}

function setPaid(inst, paid) {
  return payAction(() =>
    api(`/devices/${payDeviceId}/installments/${inst.id}`, { method: 'PATCH', body: JSON.stringify({ paid }) }),
  ).then((u) => {
    if (u && paid && !u.locked) toast("To'lov qabul qilindi");
  });
}

$('#pay-customer-save').addEventListener('click', () =>
  payAction(() =>
    api(`/devices/${payDeviceId}/customer`, {
      method: 'PATCH',
      body: JSON.stringify({ customerName: $('#pay-customer').value, customerPhone: $('#pay-phone').value }),
    }),
  ).then((u) => u && toast('Saqlandi')),
);

$('#pay-create-btn').addEventListener('click', () => {
  const startDate = $('#pay-start').value;
  const months = Number($('#pay-months').value);
  const amount = Number($('#pay-amount').value);
  if (!startDate) return ($('#pay-error').textContent = "Birinchi to'lov sanasini tanlang");
  if (!(months >= 1 && months <= 60)) return ($('#pay-error').textContent = 'Oylar soni 1 dan 60 gacha');
  if (!(amount > 0)) return ($('#pay-error').textContent = 'Oylik summani kiriting');
  if (startDate <= todayStr() && !confirm("Birinchi to'lov sanasi bugun yoki o'tib ketgan — noutbuk darhol bloklanadi. Davom etamizmi?")) return;
  payAction(() =>
    api(`/devices/${payDeviceId}/schedule`, { method: 'PUT', body: JSON.stringify({ startDate, months, amount }) }),
  );
});

$('#pay-delete').addEventListener('click', async () => {
  $('#pay-dialog').close();
  const ok = await confirmDialog("To'lov jadvali o'chirilsinmi?", "To'lov sababli bloklangan bo'lsa, noutbuk ochiladi.");
  if (ok) await payAction(() => api(`/devices/${payDeviceId}/schedule`, { method: 'DELETE' }));
  const d = devices.find((x) => x.id === payDeviceId);
  if (d) openPay(d);
});

$('#pay-dialog').querySelector('[data-close]').addEventListener('click', () => $('#pay-dialog').close());

// ---------- Boshlash ----------
if (sessionStorage.getItem(TOKEN_KEY)) showApp();
else showLogin();
