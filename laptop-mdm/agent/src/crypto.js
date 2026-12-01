'use strict';
const { createHmac, randomInt, timingSafeEqual } = require('crypto');

/**
 * Oflayn ochish kodi. Serverdagi `server/src/common/crypto.ts` bilan aynan bir xil.
 */
function offlineUnlockCode(secretHex, lockVersion, digits) {
  const mac = createHmac('sha256', Buffer.from(secretHex, 'hex'))
    .update(`unlock:${lockVersion}:${digits}`)
    .digest();
  return (mac.readUInt32BE(0) % 100000000).toString().padStart(8, '0');
}

function randomDigits(n = 6) {
  let s = '';
  for (let i = 0; i < n; i++) s += randomInt(0, 10);
  return s;
}

function verifyOfflineCode(secretHex, lockVersion, digits, entered) {
  const clean = String(entered || '').replace(/\D/g, '');
  if (clean.length !== 8) return false;
  const expected = offlineUnlockCode(secretHex, lockVersion, digits);
  return timingSafeEqual(Buffer.from(clean), Buffer.from(expected));
}

module.exports = { offlineUnlockCode, randomDigits, verifyOfflineCode };
