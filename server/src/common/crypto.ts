import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomHex(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Oflayn ochish kodi. Agentdagi `agent/src/crypto.js` bilan aynan bir xil bo'lishi shart.
 * Bloklash oynasida "so'rov kodi" ko'rinadi: `<lockVersion>-<6 raqam>`.
 * Admin uni panelga kiritadi va 8 xonali ochish kodini oladi.
 */
export function offlineUnlockCode(secretHex: string, lockVersion: number, digits: string): string {
  const mac = createHmac('sha256', Buffer.from(secretHex, 'hex'))
    .update(`unlock:${lockVersion}:${digits}`)
    .digest();
  return (mac.readUInt32BE(0) % 100_000_000).toString().padStart(8, '0');
}

export function parseChallenge(challenge: string): { lockVersion: number; digits: string } | null {
  const m = /^\s*(\d{1,9})\s*-\s*(\d{6})\s*$/.exec(challenge);
  if (!m) return null;
  return { lockVersion: Number(m[1]), digits: m[2] };
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}

/** Format: scrypt$<salt>$<hash>  (scripts/hash-password.js yaratadi) */
export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
