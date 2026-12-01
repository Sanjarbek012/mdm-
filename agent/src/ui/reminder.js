'use strict';

async function render() {
  const r = await window.mdm.reminderInfo();
  if (!r) return;
  const urgent = r.daysLeft <= 1;
  document.querySelector('.box').classList.toggle('urgent', urgent);
  const due = r.daysLeft <= 0 ? 'bugun' : r.daysLeft === 1 ? 'ertaga' : `${r.daysLeft} kundan keyin`;
  document.getElementById('title').textContent = urgent ? "To'lov muddati yaqin!" : "To'lov eslatmasi";
  document.getElementById('text').textContent =
    `${r.dueDateText} — ${r.amountText} so'm to'lov.\n` +
    `To'lanmasa, noutbuk ${due} bloklanadi.`;
  const shop = r.shop || {};
  document.getElementById('pay').textContent = shop.paymentInfo || '';
  document.getElementById('contact').textContent = shop.contact || '';
}

document.getElementById('ok').addEventListener('click', () => window.mdm.closeReminder());
window.mdm.onUpdate(render);
render();
