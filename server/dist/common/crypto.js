"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sha256 = sha256;
exports.randomHex = randomHex;
exports.safeEqual = safeEqual;
exports.offlineUnlockCode = offlineUnlockCode;
exports.parseChallenge = parseChallenge;
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
const crypto_1 = require("crypto");
function sha256(value) {
    return (0, crypto_1.createHash)('sha256').update(value).digest('hex');
}
function randomHex(bytes = 32) {
    return (0, crypto_1.randomBytes)(bytes).toString('hex');
}
function safeEqual(a, b) {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    return ab.length === bb.length && (0, crypto_1.timingSafeEqual)(ab, bb);
}
function offlineUnlockCode(secretHex, lockVersion, digits) {
    const mac = (0, crypto_1.createHmac)('sha256', Buffer.from(secretHex, 'hex'))
        .update(`unlock:${lockVersion}:${digits}`)
        .digest();
    return (mac.readUInt32BE(0) % 100_000_000).toString().padStart(8, '0');
}
function parseChallenge(challenge) {
    const m = /^\s*(\d{1,9})\s*-\s*(\d{6})\s*$/.exec(challenge);
    if (!m)
        return null;
    return { lockVersion: Number(m[1]), digits: m[2] };
}
function hashPassword(password) {
    const salt = (0, crypto_1.randomBytes)(16).toString('hex');
    return `scrypt$${salt}$${(0, crypto_1.scryptSync)(password, salt, 64).toString('hex')}`;
}
function verifyPassword(password, stored) {
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt')
        return false;
    const [, salt, hashHex] = parts;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = (0, crypto_1.scryptSync)(password, salt, expected.length);
    return actual.length === expected.length && (0, crypto_1.timingSafeEqual)(actual, expected);
}
//# sourceMappingURL=crypto.js.map