'use strict';

// ======================= Umumiy =======================
const $ = (sel) => document.querySelector(sel);
const S = {
  get token() { return sessionStorage.getItem('mdm_token'); },
  get role() { return sessionStorage.getItem('mdm_role'); }, // 'superadmin' | 'shop'
  get isOwner() { return sessionStorage.getItem('mdm_owner') === '1'; },
  get name() { return sessionStorage.getItem('mdm_name') || ''; },
  get staffName() { return sessionStorage.getItem('mdm_staff') || ''; },
};
let devices = [];
let me = null; // /api/me
let refreshTimer = null;
let currentTab = 'devices';

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401 && path !== '/auth/login' && path !== '/me/password') {
    logout();
    throw new Error('Sessiya tugadi, qaytadan kiring');
  }
  if (res.status === 204) return null;
  if (options.raw) {
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Xatolik: ' + res.status);
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(msg || 'Xatolik: ' + res.status);
  }
  return data;
}

/** Bearer token bilan fayl yuklab olish */
async function download(path, fallbackName) {
  try {
    const res = await api(path, { raw: true });
    const cd = res.headers.get('Content-Disposition') || '';
    const name = (/filename="?([^"]+)"?/.exec(cd) || [])[1] || fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    toast(err.message);
  }
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const fmtDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d}-${MONTHS[m - 1]} ${y}`; };
const fmtSum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function todayStr(offsetDays = 0) {
  const t = new Date(Date.now() + offsetDays * 86400000);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
function timeAgo(iso) {
  if (!iso) return '—';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return `${Math.max(0, s)} soniya oldin`;
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  return new Date(iso).toLocaleString('uz-UZ');
}
const left = (i) => i.amount - i.paidAmount;

/** To'lov holati: qarz bormi, keyingi to'lov qachon */
function payInfo(d) {
  const list = d.installments || [];
  const today = todayStr();
  const unpaid = list.filter((i) => left(i) > 0);
  const overdue = unpaid.filter((i) => i.dueDate <= today);
  return { list, unpaid, overdue, next: unpaid.find((i) => i.dueDate > today) };
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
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

// ======================= Kirish / chiqish =======================
function showLogin() {
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
  clearInterval(refreshTimer);
}

async function showApp() {
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  const isAdmin = S.role === 'superadmin';
  document.body.className = `role-${S.role} ${S.isOwner ? 'is-owner' : 'is-staff'}`;
  $('#title').textContent = isAdmin ? "Do'konlar" : S.name;
  $('#whoami').textContent = isAdmin ? 'Bosh admin' : S.isOwner ? "Do'kon egasi" : `Sotuvchi: ${S.staffName}`;
  document.title = isAdmin ? "Do'konlar — bosh admin" : `${S.name} — noutbuklar`;
  if (!isAdmin) {
    try {
      me = await api('/me');
    } catch (err) {
      return toast(err.message);
    }
    switchTab('devices');
  }
  refresh();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(refresh, 5000);
}

function logout() {
  for (const k of ['mdm_token', 'mdm_role', 'mdm_owner', 'mdm_name', 'mdm_staff']) sessionStorage.removeItem(k);
  document.body.className = '';
  devices = [];
  me = null;
  showLogin();
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  $('#login-error').textContent = '';
  try {
    const r = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: form.username.value, password: form.password.value }),
    });
    sessionStorage.setItem('mdm_token', r.token);
    sessionStorage.setItem('mdm_role', r.role);
    sessionStorage.setItem('mdm_owner', r.isOwner ? '1' : '0');
    sessionStorage.setItem('mdm_name', r.name);
    sessionStorage.setItem('mdm_staff', r.staffName || '');
    form.password.value = '';
    showApp();
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});
$('#logout').addEventListener('click', logout);

function refresh() {
  if (S.role === 'superadmin') return refreshShops();
  if (currentTab === 'devices') return refreshDevices();
  if (currentTab === 'reports') return; // hisobot faqat oy o'zgarganda yangilanadi
}

// ======================= Tablar =======================
function switchTab(tab) {
  currentTab = tab;
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.tab === tab);
  for (const t of document.querySelectorAll('main.tab')) t.classList.toggle('hidden', t.id !== `tab-${tab}`);
  if (tab === 'devices') refreshDevices();
  if (tab === 'reports') loadReport();
  if (tab === 'settings') loadSettings();
}
for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => switchTab(b.dataset.tab));

// ======================= Noutbuklar =======================
async function refreshDevices() {
  try {
    const [list, events] = await Promise.all([api('/devices'), api('/events')]);
    devices = list;
    renderDevices();
    renderEvents(events);
    // To'lovlar oynasi ochiq bo'lsa — yangilaymiz (kiritilayotgan maydonlarga tegmasdan)
    if ($('#pay-dialog').open && payDeviceId) {
      const d = devices.find((x) => x.id === payDeviceId);
      if (d) renderPayRows(d);
    }
  } catch (err) {
    if (S.token) toast(err.message);
  }
}

$('#search').addEventListener('input', renderDevices);
$('#filter').addEventListener('change', renderDevices);

function matchesFilter(d) {
  const q = $('#search').value.trim().toLowerCase();
  if (q) {
    const hay = [d.name, d.hostname, d.username, d.customerName, d.customerPhone].join(' ').toLowerCase();
    const digits = q.replace(/\D/g, '');
    const phoneHit = digits.length >= 3 && (d.customerPhone || '').replace(/\D/g, '').includes(digits);
    if (!hay.includes(q) && !phoneHit) return false;
  }
  const { list, overdue, unpaid } = payInfo(d);
  switch ($('#filter').value) {
    case 'debt': return overdue.length > 0;
    case 'soon': return unpaid.some((i) => i.dueDate > todayStr() && i.dueDate <= todayStr(3));
    case 'locked': return d.locked;
    case 'offline': return !d.online;
    case 'noschedule': return list.length === 0;
    case 'paid': return list.length > 0 && unpaid.length === 0;
    default: return true;
  }
}

function renderDevices() {
  const tbody = $('#devices');
  const shown = devices.filter(matchesFilter);
  tbody.replaceChildren();
  $('#empty').classList.toggle('hidden', devices.length > 0);
  $('#nomatch').classList.toggle('hidden', !(devices.length > 0 && shown.length === 0));

  const debtors = devices.filter((d) => payInfo(d).overdue.length).length;
  $('#summary').textContent =
    `Jami: ${devices.length} · Onlayn: ${devices.filter((d) => d.online).length} · ` +
    `Bloklangan: ${devices.filter((d) => d.locked).length} · Qarzdor: ${debtors}`;

  for (const d of shown) {
    const owner = S.isOwner;
    const removed = d.uninstallRequested;
    const actions = el('td', { class: 'actions-cell' }, [
      owner && !removed
        ? d.locked
          ? el('button', { class: 'small primary', text: 'Ochish', onclick: () => doUnlock(d) })
          : el('button', { class: 'small danger', text: 'Bloklash', onclick: () => doLock(d) })
        : null,
      el('button', { class: 'small', text: "To'lovlar", onclick: () => openPay(d) }),
      owner ? moreMenu(d) : null,
    ]);

    const statusBadge = d.uninstalledAt
      ? el('span', { class: 'badge inactive', text: "Agent o'chirilgan" })
      : removed
        ? el('span', { class: 'badge soon', text: "O'chirilmoqda…" })
        : el('span', {
            class: 'badge ' + (d.locked ? 'locked' : 'unlocked'),
            text: d.locked ? (d.lockReason === 'payment' ? "Bloklangan (to'lov)" : 'Bloklangan') : 'Ochiq',
          });

    tbody.append(
      el('tr', {}, [
        el('td', {}, [
          el('b', { text: d.name }),
          d.customerName || d.customerPhone
            ? el('div', { class: 'sub', text: [d.customerName, d.customerPhone].filter(Boolean).join(' · ') })
            : null,
        ]),
        el('td', {}, [el('div', { text: d.hostname }), el('div', { class: 'sub', text: d.username || '—' })]),
        el('td', {}, [el('span', { class: 'badge ' + (d.online ? 'online' : 'offline'), text: d.online ? 'Onlayn' : 'Oflayn' })]),
        el('td', {}, [statusBadge, d.locked && !d.online ? el('div', { class: 'sub', text: 'Ulanganda bloklanadi' }) : null]),
        payCell(d),
        el('td', { class: 'sub', text: timeAgo(d.lastSeenAt) }),
        actions,
      ]),
    );
  }
}

/** "Yana" menyusi: kamroq ishlatiladigan amallar */
function moreMenu(d) {
  const item = (text, fn, cls = '') =>
    el('button', { class: 'menu-item ' + cls, text, onclick: (e) => { e.target.closest('details').open = false; fn(); } });
  return el('details', { class: 'menu' }, [
    el('summary', { class: 'small', text: 'Yana ▾' }),
    el('div', { class: 'menu-list' }, [
      d.locked ? item('Oflayn kod', () => doOfflineCode(d)) : null,
      item("Nomini o'zgartirish", () => doRename(d)),
      d.uninstallRequested
        ? d.uninstalledAt
          ? null
          : item("O'chirishni bekor qilish", () => doUninstall(d, true))
        : item("Agentni o'chirish (to'lov yopildi)", () => doUninstall(d, false)),
      item("Ro'yxatdan o'chirish", () => doDelete(d), 'danger-text'),
    ]),
  ]);
}
// Menyudan tashqariga bosilganda yopamiz
document.addEventListener('click', (e) => {
  for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false;
});

function payCell(d) {
  const { list, overdue, next } = payInfo(d);
  if (!list.length) return el('td', { class: 'sub', text: '—' });
  if (overdue.length) {
    const sum = overdue.reduce((s, i) => s + left(i), 0);
    return el('td', {}, [
      el('span', { class: 'badge overdue', text: `Qarz: ${fmtSum(sum)} so'm` }),
      el('div', { class: 'sub', text: `${fmtDate(overdue[0].dueDate)} dan beri` }),
    ]);
  }
  if (next) {
    const soon = next.dueDate <= todayStr(3);
    return el('td', {}, [
      el('span', { class: 'badge ' + (soon ? 'soon' : 'due'), text: `Keyingi: ${fmtDate(next.dueDate)}` }),
      el('div', { class: 'sub', text: `${fmtSum(left(next))} so'm` + (next.paidAmount ? ' (qisman to\'langan)' : '') }),
    ]);
  }
  return el('td', {}, [el('span', { class: 'badge paid', text: "To'liq to'langan" })]);
}

const EVENT_TEXT = {
  registered: "ulandi (ro'yxatdan o'tdi)",
  locked: 'bloklandi',
  auto_locked: 'avtomatik bloklandi',
  unlocked: 'ochildi',
  unlocked_offline: 'oflayn kod bilan ochildi',
  offline_code: 'uchun oflayn kod olindi',
  renamed: "nomi o'zgartirildi",
  deleted: "ro'yxatdan o'chirildi",
  schedule_created: "uchun to'lov jadvali yaratildi",
  schedule_deleted: "to'lov jadvali o'chirildi",
  schedule_edited: "to'lov jadvali o'zgartirildi",
  customer_updated: "mijoz ma'lumoti yangilandi",
  paid: "to'lov qabul qilindi",
  unpaid: "to'lov bekor qilindi",
  uninstall_requested: "agentni o'chirish buyrug'i berildi",
  uninstalled: "agenti noutbukdan olib tashlandi",
};

function renderEvents(events) {
  $('#events').replaceChildren(
    ...events.slice(0, 50).map((e) =>
      el('li', {}, [
        el('time', { text: new Date(e.at).toLocaleString('uz-UZ') }),
        el('b', { text: e.deviceName }),
        ' ' + (EVENT_TEXT[e.type] || e.type) + (e.details ? ` — ${e.details}` : ''),
        e.by ? el('span', { class: 'by', text: e.by }) : null,
      ]),
    ),
  );
}

// ---------- Noutbuk amallari ----------
async function doLock(d) {
  const dialog = $('#lock-dialog');
  dialog.querySelector('[data-name]').textContent = d.name;
  dialog.querySelector('textarea').value = '';
  if ((await openDialog(dialog)) !== 'ok') return;
  try {
    await api(`/devices/${d.id}/lock`, { method: 'POST', body: JSON.stringify({ message: dialog.querySelector('textarea').value }) });
    toast(d.online ? `${d.name} bloklanmoqda…` : `${d.name} internetga ulanishi bilan bloklanadi`);
    refreshDevices();
  } catch (err) {
    toast(err.message);
  }
}

async function doUnlock(d) {
  if (d.lockReason === 'payment') {
    const ok = await confirmDialog(
      `${d.name} to'lovsiz ochilsinmi?`,
      "Bu noutbuk to'lov qilinmagani uchun bloklangan. Qo'lda ochsangiz, shu oy uchun qayta bloklanmaydi (imtiyoz). " +
        "Agar mijoz to'lagan bo'lsa, buning o'rniga \"To'lovlar\" oynasida to'lovni qabul qiling.",
    );
    if (!ok) return;
  }
  try {
    await api(`/devices/${d.id}/unlock`, { method: 'POST' });
    toast(d.online ? `${d.name} ochilmoqda…` : `${d.name} ulanganda ochiladi. Shoshilinch bo'lsa — "Oflayn kod"`);
    refreshDevices();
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
  $('#offline-submit').onclick = async (e) => {
    e.preventDefault(); // oynani yopmaymiz — kod shu yerda ko'rinadi
    $('#offline-error').textContent = '';
    try {
      const { code } = await api(`/devices/${d.id}/offline-code`, { method: 'POST', body: JSON.stringify({ challenge: input.value }) });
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
    refreshDevices();
  } catch (err) {
    toast(err.message);
  }
}

async function doUninstall(d, cancel) {
  if (!cancel) {
    const ok = await confirmDialog(
      `${d.name}: agent o'chirilsinmi?`,
      "To'lov to'liq yopilgan bo'lsa. Noutbuk keyingi ulanishda ekranni ochadi va 10 daqiqa ichida agent o'zini olib tashlaydi. Shundan keyin bu noutbukni boshqarib bo'lmaydi.",
    );
    if (!ok) return;
  }
  try {
    await api(`/devices/${d.id}/uninstall`, { method: 'POST', body: JSON.stringify({ cancel }) });
    toast(cancel ? 'Bekor qilindi' : "Buyruq yuborildi — noutbuk ulanganda bajariladi");
    refreshDevices();
  } catch (err) {
    toast(err.message);
  }
}

async function doDelete(d) {
  const ok = await confirmDialog(
    `${d.name} ro'yxatdan o'chirilsinmi?`,
    d.uninstalledAt
      ? "Agent noutbukdan olib tashlangan. Yozuv va to'lov tarixi ro'yxatdan o'chadi (hisobotlardagi hodisalar saqlanadi)."
      : "Avval \"Agentni o'chirish\" ni bajaring. Aks holda noutbuk boshqaruvdan chiqib qoladi va agent ishlashda davom etadi.",
  );
  if (!ok) return;
  try {
    await api(`/devices/${d.id}`, { method: 'DELETE' });
    refreshDevices();
  } catch (err) {
    toast(err.message);
  }
}

// ======================= To'lovlar oynasi =======================
let payDeviceId = null;
let editingInstId = null;

function openPay(d) {
  payDeviceId = d.id;
  editingInstId = null;
  $('#pay-customer').value = d.customerName || '';
  $('#pay-phone').value = d.customerPhone || '';
  $('#pay-start').value = '';
  $('#pay-amount').value = '';
  $('#pay-months').value = 12;
  $('#pay-error').textContent = '';
  $('#pay-dialog').querySelector('[data-name]').textContent = d.name;
  renderPayRows(d, true);
  $('#pay-dialog').showModal();
}

function renderPayRows(d, resetReceive = false) {
  const { list, overdue, unpaid } = payInfo(d);
  const has = list.length > 0;
  $('#pay-create').classList.toggle('hidden', has || !S.isOwner);
  $('#pay-noschedule').classList.toggle('hidden', has || S.isOwner);
  $('#pay-list').classList.toggle('hidden', !has);
  $('#pay-receive').classList.toggle('hidden', unpaid.length === 0);
  if (!has) return;

  const total = list.reduce((s, i) => s + i.amount, 0);
  const paid = list.reduce((s, i) => s + i.paidAmount, 0);
  const debt = overdue.reduce((s, i) => s + left(i), 0);
  $('#pay-summary').textContent =
    `Jami: ${fmtSum(total)} so'm · To'langan: ${fmtSum(paid)} · Qolgan: ${fmtSum(total - paid)}` +
    (debt ? ` · Muddati o'tgan qarz: ${fmtSum(debt)} so'm` : '');

  // To'lov qabul qilish formasi
  const sel = $('#receive-inst');
  const prev = sel.value;
  sel.replaceChildren(...unpaid.map((i) => el('option', { value: i.id, text: `${fmtDate(i.dueDate)} — qoldiq ${fmtSum(left(i))}` })));
  if (!resetReceive && unpaid.some((i) => i.id === prev)) sel.value = prev;
  if (resetReceive || !$('#receive-amount').value) {
    const first = unpaid.find((i) => i.id === sel.value);
    $('#receive-amount').value = first ? left(first) : '';
  }

  const today = todayStr();
  $('#pay-rows').replaceChildren(
    ...list.map((i, idx) => {
      const isOverdue = left(i) > 0 && i.dueDate <= today;
      if (editingInstId === i.id) return editRow(i, idx);
      const status = left(i) <= 0
        ? el('span', { class: 'badge paid', text: `To'langan ${new Date(i.paidAt).toLocaleDateString('uz-UZ')}` })
        : isOverdue
          ? el('span', { class: 'badge overdue', text: "Muddati o'tgan" })
          : i.paidAmount > 0
            ? el('span', { class: 'badge soon', text: 'Qisman' })
            : el('span', { class: 'badge due', text: 'Kutilmoqda' });
      const history = i.payments.map((p) => `${new Date(p.at).toLocaleString('uz-UZ')}: ${fmtSum(p.amount)} so'm${p.by ? ' (' + p.by + ')' : ''}`).join('\n');
      return el('tr', { class: isOverdue ? 'overdue-row' : '' }, [
        el('td', { text: String(idx + 1) }),
        el('td', { text: fmtDate(i.dueDate) }),
        el('td', { text: fmtSum(i.amount) }),
        el('td', { text: i.paidAmount ? fmtSum(i.paidAmount) : '—', title: history || null }),
        el('td', {}, [status]),
        el('td', { class: 'row-actions' }, [
          left(i) > 0 ? el('button', { class: 'small primary', text: "To'landi", title: "Qoldiqni to'liq qabul qilish", onclick: () => payFull(i) }) : null,
          S.isOwner ? el('button', { class: 'small ghost', text: 'Tahrir', onclick: () => { editingInstId = i.id; renderPayRows(currentPayDevice()); } }) : null,
          S.isOwner && i.paidAmount > 0 ? el('button', { class: 'small ghost', text: 'Bekor', title: "Bu oy to'lovlarini bekor qilish", onclick: () => cancelPayment(i) }) : null,
          S.isOwner && i.paidAmount === 0 ? el('button', { class: 'small ghost danger-text', text: '✕', title: "Oyni o'chirish", onclick: () => deleteInst(i) }) : null,
        ]),
      ]);
    }),
  );
}

function editRow(i, idx) {
  const date = el('input', { type: 'date', value: i.dueDate, class: 'small-input' });
  const amount = el('input', { type: 'number', min: '0', step: '1000', value: String(i.amount), class: 'small-input' });
  return el('tr', { class: 'editing' }, [
    el('td', { text: String(idx + 1) }),
    el('td', {}, [date]),
    el('td', {}, [amount]),
    el('td', { text: i.paidAmount ? fmtSum(i.paidAmount) : '—' }),
    el('td', {}),
    el('td', { class: 'row-actions' }, [
      el('button', {
        class: 'small primary', text: 'Saqlash',
        onclick: () => payAction(() => api(`/devices/${payDeviceId}/installments/${i.id}`, {
          method: 'PATCH', body: JSON.stringify({ dueDate: date.value, amount: Number(amount.value) }),
        })).then((u) => { if (u) { editingInstId = null; renderPayRows(u); } }),
      }),
      el('button', { class: 'small ghost', text: 'Bekor', onclick: () => { editingInstId = null; renderPayRows(currentPayDevice()); } }),
    ]),
  ]);
}

const currentPayDevice = () => devices.find((x) => x.id === payDeviceId);

async function payAction(fn) {
  $('#pay-error').textContent = '';
  try {
    const updated = await fn();
    if (updated && updated.id) {
      devices = devices.map((x) => (x.id === updated.id ? updated : x));
      renderPayRows(updated, true);
      renderDevices();
    }
    return updated;
  } catch (err) {
    $('#pay-error').textContent = err.message;
  }
}

$('#receive-inst').addEventListener('change', () => {
  const i = currentPayDevice()?.installments.find((x) => x.id === $('#receive-inst').value);
  if (i) $('#receive-amount').value = left(i);
});

$('#receive-btn').addEventListener('click', async () => {
  const amount = Number($('#receive-amount').value);
  if (!(amount > 0)) return ($('#pay-error').textContent = 'Summani kiriting');
  const u = await payAction(() =>
    api(`/devices/${payDeviceId}/installments/${$('#receive-inst').value}/payments`, { method: 'POST', body: JSON.stringify({ amount }) }),
  );
  if (u) toast(`${fmtSum(amount)} so'm qabul qilindi` + (u.locked ? '' : ''));
});

function payFull(i) {
  return payAction(() => api(`/devices/${payDeviceId}/installments/${i.id}/pay-full`, { method: 'POST' })).then(
    (u) => u && toast(`${fmtSum(left(i))} so'm qabul qilindi`),
  );
}

async function cancelPayment(i) {
  $('#pay-dialog').close();
  const ok = await confirmDialog(
    `${fmtDate(i.dueDate)} to'lovi bekor qilinsinmi?`,
    `Bu oy uchun qabul qilingan ${fmtSum(i.paidAmount)} so'm bekor qilinadi. Muddati o'tgan bo'lsa, noutbuk yana bloklanadi.`,
  );
  if (ok) await payAction(() => api(`/devices/${payDeviceId}/installments/${i.id}/cancel`, { method: 'POST' }));
  const d = currentPayDevice();
  if (d) { $('#pay-dialog').showModal(); renderPayRows(d, true); }
}

function deleteInst(i) {
  return payAction(() => api(`/devices/${payDeviceId}/installments/${i.id}`, { method: 'DELETE' }));
}

$('#pay-add-month').addEventListener('click', () => {
  const d = currentPayDevice();
  const last = [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).pop();
  let dueDate = todayStr(30);
  if (last) {
    const [y, m, dd] = last.dueDate.split('-').map(Number);
    const t = new Date(Date.UTC(y, m, Math.min(dd, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())));
    dueDate = t.toISOString().slice(0, 10);
  }
  payAction(() => api(`/devices/${payDeviceId}/installments`, {
    method: 'POST', body: JSON.stringify({ dueDate, amount: last ? last.amount : 0 }),
  })).then((u) => {
    if (u) {
      const added = u.installments.find((x) => x.dueDate === dueDate && x.paidAmount === 0);
      editingInstId = added ? added.id : null;
      renderPayRows(u);
    }
  });
});

$('#pay-customer-save').addEventListener('click', () =>
  payAction(() => api(`/devices/${payDeviceId}/customer`, {
    method: 'PATCH',
    body: JSON.stringify({ customerName: $('#pay-customer').value, customerPhone: $('#pay-phone').value }),
  })).then((u) => u && toast('Saqlandi')),
);

$('#pay-create-btn').addEventListener('click', async () => {
  const startDate = $('#pay-start').value;
  const months = Number($('#pay-months').value);
  const amount = Number($('#pay-amount').value);
  if (!startDate) return ($('#pay-error').textContent = "Birinchi to'lov sanasini tanlang");
  if (!(months >= 1 && months <= 60)) return ($('#pay-error').textContent = 'Oylar soni 1 dan 60 gacha');
  if (!(amount > 0)) return ($('#pay-error').textContent = 'Oylik summani kiriting');
  if (startDate <= todayStr()) {
    $('#pay-dialog').close();
    const ok = await confirmDialog(
      "Birinchi to'lov sanasi o'tib ketgan",
      "Bugun yoki undan oldingi sana tanlandi — imtiyoz kunlari tugagan bo'lsa, noutbuk darhol bloklanadi. Davom etamizmi?",
    );
    $('#pay-dialog').showModal();
    if (!ok) return;
  }
  payAction(() => api(`/devices/${payDeviceId}/schedule`, { method: 'PUT', body: JSON.stringify({ startDate, months, amount }) }));
});

$('#pay-delete').addEventListener('click', async () => {
  $('#pay-dialog').close();
  const ok = await confirmDialog("To'lov jadvali o'chirilsinmi?", "To'lov sababli bloklangan bo'lsa, noutbuk ochiladi.");
  if (ok) await payAction(() => api(`/devices/${payDeviceId}/schedule`, { method: 'DELETE' }));
  const d = currentPayDevice();
  if (d) openPay(d);
});

$('#pay-dialog').querySelector('[data-close]').addEventListener('click', () => $('#pay-dialog').close());

// ======================= Noutbuk qo'shish =======================
function buildCommand() {
  const contact = ((me && me.settings.contactPhone) || '').replace(/"/g, "'");
  return (
    'powershell -ExecutionPolicy Bypass -File .\\install.ps1 `\n' +
    `    -ServerUrl "${location.origin}" \`\n` +
    `    -EnrollKey "${me ? me.enrollKey : ''}"` +
    (contact ? ` \`\n    -Contact "${contact}"` : '')
  );
}
$('#add-device').addEventListener('click', async () => {
  try {
    me = await api('/me');
    const inst = await api('/installer/info');
    $('#installer-available').classList.toggle('hidden', !inst.available);
    $('#installer-missing').classList.toggle('hidden', inst.available);
  } catch (err) {
    return toast(err.message);
  }
  $('#add-server').textContent = location.origin;
  $('#add-command').textContent = buildCommand();
  openDialog($('#add-dialog'));
});
$('#download-installer').addEventListener('click', () => download('/installer/download', 'MdmAgent-Setup.exe'));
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

// ======================= Hisobot =======================
$('#report-month').value = todayStr().slice(0, 7);
$('#report-month').addEventListener('change', loadReport);

async function loadReport() {
  const month = $('#report-month').value || todayStr().slice(0, 7);
  try {
    const r = await api(`/reports/summary?month=${month}`);
    const card = (title, value, sub, cls = '') =>
      el('div', { class: 'stat ' + cls }, [el('div', { class: 'stat-title', text: title }), el('div', { class: 'stat-value', text: value }), sub ? el('div', { class: 'sub', text: sub }) : null]);
    const pct = r.expected ? Math.round((r.expectedPaid / r.expected) * 100) : 0;
    $('#report-cards').replaceChildren(
      card("Shu oy tushum", `${fmtSum(r.collected)} so'm`, `${r.paymentsCount} ta to'lov`),
      card("Shu oy kutilgan", `${fmtSum(r.expected)} so'm`, `${pct}% yig'ildi (${fmtSum(r.expectedPaid)})`),
      card("Muddati o'tgan qarz", `${fmtSum(r.overdueTotal)} so'm`, `${r.debtors.length} ta qarzdor`, r.overdueTotal ? 'bad' : ''),
      card("Umumiy qoldiq", `${fmtSum(r.outstanding)} so'm`, `Noutbuklar: ${r.devices.total} · bloklangan: ${r.devices.locked} · to'liq to'lagan: ${r.devices.fullyPaid}`),
    );
    $('#debtors').replaceChildren(...r.debtors.map((x) => el('tr', {}, [
      el('td', {}, [el('b', { text: x.customerName || '—' }), el('div', { class: 'sub', text: x.customerPhone })]),
      el('td', { text: x.name }),
      el('td', { text: fmtSum(x.overdue) }),
      el('td', { text: x.sinceText }),
      el('td', {}, [el('span', { class: 'badge ' + (x.locked ? 'locked' : 'soon'), text: x.locked ? 'Bloklangan' : 'Ochiq' })]),
    ])));
    $('#debtors-empty').classList.toggle('hidden', r.debtors.length > 0);
    $('#upcoming').replaceChildren(...r.upcoming.map((x) => el('tr', {}, [
      el('td', { text: x.dueDateText }), el('td', { text: x.customerName || x.name }), el('td', { text: x.customerPhone }), el('td', { text: fmtSum(x.amount) }),
    ])));
    $('#upcoming-empty').classList.toggle('hidden', r.upcoming.length > 0);
    $('#by-staff').replaceChildren(...(r.collectedByStaff.length
      ? r.collectedByStaff.map((x) => el('tr', {}, [el('td', { text: x.by }), el('td', { text: fmtSum(x.amount) + " so'm" })]))
      : [el('tr', {}, [el('td', { class: 'sub', text: "Shu oyda to'lov yo'q", colspan: '2' })])]));
  } catch (err) {
    toast(err.message);
  }
}
$('#export-payments').addEventListener('click', () => download(`/reports/payments.csv?month=${$('#report-month').value}`, 'tolovlar.csv'));
$('#export-devices').addEventListener('click', () => download('/reports/devices.csv', 'noutbuklar.csv'));

// ======================= Sozlamalar (do'kon egasi) =======================
async function loadSettings() {
  try {
    me = await api('/me');
    const f = $('#settings-form');
    f.contactPhone.value = me.settings.contactPhone;
    f.paymentInfo.value = me.settings.paymentInfo;
    f.graceDays.value = me.settings.graceDays;
    f.reminderDays.value = me.settings.reminderDays;
    renderTelegram();
    renderStaff(await api('/me/staff'));
  } catch (err) {
    toast(err.message);
  }
}

$('#settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const s = await api('/me/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        contactPhone: f.contactPhone.value,
        paymentInfo: f.paymentInfo.value,
        graceDays: Number(f.graceDays.value || 0),
        reminderDays: Number(f.reminderDays.value || 0),
      }),
    });
    me.settings = s;
    toast('Saqlandi. Noutbuklarga keyingi ulanishda yetib boradi.');
  } catch (err) {
    toast(err.message);
  }
});

function renderTelegram() {
  const box = $('#telegram-box');
  const t = me.telegram;
  if (!me.telegramBot) {
    box.replaceChildren(el('p', { class: 'muted small', text: "Server administratori .env faylida TELEGRAM_BOT_TOKEN ni sozlamagan. Sozlangach, bu yerda ulash havolasi paydo bo'ladi." }));
    return;
  }
  const what = el('p', { class: 'muted small', text: "Noutbuk bloklanganda, to'lov qabul qilinganda (kim qabul qilgani bilan) va har kuni ertalab — bugungi va ertangi to'lovlar ro'yxati." });
  if (t.connected) {
    box.replaceChildren(
      el('p', {}, [el('span', { class: 'badge online', text: 'Ulangan' }), ` @${me.telegramBot}`]),
      what,
      el('button', { class: 'ghost', text: 'Uzish', onclick: async () => { await api('/me/telegram/disconnect', { method: 'POST' }); loadSettings(); } }),
    );
  } else {
    const link = `https://t.me/${me.telegramBot}?start=${t.linkCode}`;
    box.replaceChildren(
      el('p', {}, [el('span', { class: 'badge inactive', text: 'Ulanmagan' })]),
      what,
      el('a', { class: 'button primary', href: link, target: '_blank', rel: 'noopener', text: "Telegram'ni ulash" }),
      el('p', { class: 'muted small', text: "Havola botni ochadi — \"Start\" ni bosing. Keyin bu sahifani yangilang." }),
    );
  }
}

function renderStaff(list) {
  $('#staff-empty').classList.toggle('hidden', list.length > 0);
  $('#staff').replaceChildren(...list.map((s) => el('tr', {}, [
    el('td', { text: s.name }),
    el('td', {}, [el('code', { text: s.username })]),
    el('td', {}, [el('span', { class: 'badge ' + (s.active ? 'online' : 'inactive'), text: s.active ? 'Faol' : "O'chirilgan" })]),
    el('td', { class: 'sub', text: new Date(s.createdAt).toLocaleDateString('uz-UZ') }),
    el('td', { class: 'row-actions' }, [
      el('button', { class: 'small', text: 'Tahrirlash', onclick: () => openStaffDialog(s) }),
      el('button', { class: 'small ghost', text: s.active ? 'Faolsizlantirish' : 'Faollashtirish', onclick: async () => {
        try { renderStaff(await api(`/me/staff/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active: !s.active }) })); } catch (err) { toast(err.message); }
      } }),
      el('button', { class: 'small ghost danger-text', text: "O'chirish", onclick: async () => {
        if (!(await confirmDialog(`${s.name} o'chirilsinmi?`, "U endi kira olmaydi. Uning qabul qilgan to'lovlari tarixda qoladi."))) return;
        try { renderStaff(await api(`/me/staff/${s.id}`, { method: 'DELETE' })); } catch (err) { toast(err.message); }
      } }),
    ]),
  ])));
}

let editingStaff = null;
function openStaffDialog(s) {
  editingStaff = s || null;
  const f = $('#staff-form');
  f.querySelector('[data-title]').textContent = s ? `Tahrirlash: ${s.name}` : "Sotuvchi qo'shish";
  f.querySelector('[data-pass-label]').textContent = s ? "Yangi parol (bo'sh qoldirsangiz o'zgarmaydi)" : 'Parol (kamida 8 belgi)';
  f.querySelector('[data-username-row]').classList.toggle('hidden', !!s);
  f.staffName.value = s ? s.name : '';
  f.username.value = '';
  f.username.required = !s;
  f.password.value = '';
  f.password.required = !s;
  $('#staff-error').textContent = '';
  $('#staff-dialog').showModal();
}
$('#add-staff').addEventListener('click', () => openStaffDialog(null));
$('#staff-form').addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const f = e.target;
  try {
    let list;
    if (editingStaff) {
      const body = { name: f.staffName.value };
      if (f.password.value) body.password = f.password.value;
      list = await api(`/me/staff/${editingStaff.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    } else {
      list = await api('/me/staff', { method: 'POST', body: JSON.stringify({ name: f.staffName.value, username: f.username.value, password: f.password.value }) });
      toast(`Sotuvchi qo'shildi. Login: ${f.username.value}`);
    }
    $('#staff-dialog').close();
    renderStaff(list);
  } catch (err) {
    $('#staff-error').textContent = err.message;
  }
});

// ======================= Parol =======================
$('#change-password').addEventListener('click', () => {
  $('#password-form').reset();
  $('#password-error').textContent = '';
  $('#password-dialog').showModal();
});
$('#password-form').addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const f = e.target;
  try {
    await api('/me/password', { method: 'POST', body: JSON.stringify({ oldPassword: f.oldPassword.value, newPassword: f.newPassword.value }) });
    $('#password-dialog').close();
    toast("Parol o'zgartirildi");
  } catch (err) {
    $('#password-error').textContent = err.message;
  }
});

// ======================= Bosh admin: do'konlar =======================
let shops = [];
async function refreshShops() {
  try {
    shops = await api('/shops');
    renderShops();
  } catch (err) {
    if (S.token) toast(err.message);
  }
}

function renderShops() {
  $('#shops-empty').classList.toggle('hidden', shops.length > 0);
  const total = shops.reduce((s, x) => s + x.deviceCount, 0);
  $('#shops-summary').textContent = `Do'konlar: ${shops.length} · Jami noutbuk: ${total}`;
  $('#shops').replaceChildren(...shops.map((sh) => el('tr', {}, [
    el('td', {}, [el('b', { text: sh.name })]),
    el('td', {}, [el('code', { text: sh.username }), sh.hasPassword ? null : el('div', { class: 'sub', text: "Parol qo'yilmagan — kira olmaydi" })]),
    el('td', {}, [el('div', { text: `${sh.deviceCount} ta` }), el('div', { class: 'sub', text: `Onlayn: ${sh.onlineCount} · Bloklangan: ${sh.lockedCount}` })]),
    el('td', { text: String(sh.staffCount) }),
    el('td', {}, [el('span', { class: 'badge ' + (sh.active ? 'online' : 'inactive'), text: sh.active ? 'Faol' : "O'chirilgan" })]),
    el('td', { class: 'sub', text: new Date(sh.createdAt).toLocaleDateString('uz-UZ') }),
    el('td', { class: 'actions-cell' }, [
      el('button', { class: 'small', text: 'Tahrirlash', onclick: () => openShopDialog(sh) }),
      el('button', { class: 'small ' + (sh.active ? 'ghost' : 'primary'), text: sh.active ? 'Faolsizlantirish' : 'Faollashtirish', onclick: () => toggleShop(sh) }),
      el('button', { class: 'small ghost', text: "O'chirish", onclick: () => deleteShop(sh) }),
    ]),
  ])));
}

let editingShop = null;
function openShopDialog(sh) {
  editingShop = sh || null;
  const f = $('#shop-form');
  f.querySelector('[data-title]').textContent = sh ? `Tahrirlash: ${sh.name}` : "Do'kon qo'shish";
  f.querySelector('[data-pass-label]').textContent = sh ? "Yangi parol (bo'sh qoldirsangiz o'zgarmaydi)" : 'Parol (kamida 8 belgi)';
  f.shopName.value = sh ? sh.name : '';
  f.username.value = sh ? sh.username : '';
  f.password.value = '';
  f.password.required = !sh;
  $('#shop-error').textContent = '';
  $('#shop-dialog').showModal();
}
$('#add-shop').addEventListener('click', () => openShopDialog(null));
$('#shop-form').addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const f = e.target;
  const body = { name: f.shopName.value, username: f.username.value };
  if (f.password.value) body.password = f.password.value;
  try {
    if (editingShop) await api(`/shops/${editingShop.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    else await api('/shops', { method: 'POST', body: JSON.stringify(body) });
    $('#shop-dialog').close();
    toast(editingShop ? 'Saqlandi' : `Do'kon qo'shildi. Login: ${body.username}`);
    refreshShops();
  } catch (err) {
    $('#shop-error').textContent = err.message;
  }
});

async function toggleShop(sh) {
  if (sh.active && !(await confirmDialog(
    `"${sh.name}" faolsizlantirilsinmi?`,
    "Do'kon va uning sotuvchilari panelga kira olmaydi, yangi noutbuk qo'sha olmaydi. Ulangan noutbuklar hozirgi holatida qoladi (avtomatik bloklash ishlashda davom etadi).",
  ))) return;
  try {
    await api(`/shops/${sh.id}`, { method: 'PATCH', body: JSON.stringify({ active: !sh.active }) });
    refreshShops();
  } catch (err) {
    toast(err.message);
  }
}

async function deleteShop(sh) {
  if (!(await confirmDialog(`"${sh.name}" o'chirilsinmi?`, "Faqat noutbuki yo'q do'konni o'chirish mumkin."))) return;
  try {
    await api(`/shops/${sh.id}`, { method: 'DELETE' });
    refreshShops();
  } catch (err) {
    toast(err.message);
  }
}

$('#download-backup').addEventListener('click', () => download('/admin/backup', 'mdm-zaxira.sqlite'));

// ======================= Boshlash =======================
if (S.token && S.role) showApp();
else showLogin();
