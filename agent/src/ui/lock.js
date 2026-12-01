'use strict';

const isPrimary = new URLSearchParams(location.search).get('primary') === '1';
const $ = (id) => document.getElementById(id);

async function render() {
  const info = await window.mdm.info();
  $('message').textContent = info.message || 'Bu noutbuk administrator tomonidan bloklandi.';
  $('contact').textContent = info.contact || '';
  $('payment').textContent = info.paymentInfo || '';
  $('payment').classList.toggle('hidden', !info.paymentInfo);
  $('host').textContent = (info.shopName ? `${info.shopName} · ` : '') + `Kompyuter: ${info.hostname}`;
  if (isPrimary) {
    $('unlock').classList.remove('hidden');
    $('challenge').textContent = info.challenge;
    $('code').focus();
  }
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter || document.querySelector('button');
  btn.disabled = true;
  $('error').textContent = '';
  try {
    const res = await window.mdm.unlock($('code').value);
    if (!res.ok) {
      $('error').textContent = res.error || "Kod noto'g'ri.";
      $('code').value = '';
      $('code').focus();
    }
  } finally {
    btn.disabled = false;
  }
});

// Faqat raqam va bo'sh joy
$('code').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/[^\d ]/g, '');
});

// Fokus doim kod maydonida tursin
document.addEventListener('click', () => isPrimary && $('code').focus());
document.addEventListener('contextmenu', (e) => e.preventDefault());

window.mdm.onUpdate(render);
render();
