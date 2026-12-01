// Yangilanish arxivini tayyorlaydi: dist/win-unpacked → dist/MdmAgent-<versiya>.zip
// Avval: npm run build. Keyin bu fayl (va xohlasangiz MdmAgent-Setup.exe) serverda `npm run publish-agent` bilan joylanadi.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const version = require('../package.json').version;
const src = path.join(__dirname, '..', 'dist', 'win-unpacked');
const out = path.join(__dirname, '..', 'dist', `MdmAgent-${version}.zip`);
if (!fs.existsSync(path.join(src, 'MdmAgent.exe'))) {
  console.error('dist/win-unpacked/MdmAgent.exe topilmadi. Avval: npm run build');
  process.exit(1);
}
if (fs.existsSync(out)) fs.rmSync(out);
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${src}\\*' -DestinationPath '${out}'`], { stdio: 'inherit' });
console.log('Tayyor:', out);
console.log("Endi uni serverga ko'chiring va server papkasida: npm run publish-agent -- <zip yo'li>");
