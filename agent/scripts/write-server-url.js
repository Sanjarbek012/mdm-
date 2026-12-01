// Bir bosishli o'rnatuvchiga server manzilini yozadi.
// Foydalanish (Windows):  set MDM_SERVER_URL=https://mdm.sizningsayt.uz && npm run build:installer
const fs = require('fs');
const path = require('path');
const url = (process.env.MDM_SERVER_URL || '').trim().replace(/\/+$/, '');
if (!/^https?:\/\//.test(url)) {
  console.error("MDM_SERVER_URL berilmagan. Masalan:\n  set MDM_SERVER_URL=https://mdm.sizningsayt.uz\n  npm run build:installer");
  process.exit(1);
}
fs.writeFileSync(path.join(__dirname, '..', 'build', 'server.json'), JSON.stringify({ serverUrl: url }, null, 2));
console.log('Server manzili yozildi:', url);
