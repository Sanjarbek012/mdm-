// Foydalanish: npm run hash-password -- SizningParolingiz
const { scryptSync, randomBytes } = require('crypto');

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Parolni kiriting (kamida 8 belgi): npm run hash-password -- SizningParolingiz');
  process.exit(1);
}
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, salt, 64).toString('hex');
console.log(`ADMIN_PASSWORD_HASH=scrypt$${salt}$${hash}`);
