/*
  Agentning yangi versiyasini serverga joylash.

  1) Windows'da:  cd agent && npm run build && npm run pack-update
     → agent/dist/MdmAgent-<versiya>.zip  va  agent/dist/MdmAgent-Setup.exe
  2) Shu fayllarni serverga ko'chiring va:
       npm run publish-agent -- ../agent/dist/MdmAgent-1.2.0.zip ../agent/dist/MdmAgent-Setup.exe
     (installer ixtiyoriy)

  Noutbuklardagi yangilovchi 30 daqiqa ichida yangi versiyani o'zi o'rnatadi.
*/
const { createHash } = require('crypto');
const { copyFileSync, mkdirSync, readFileSync, writeFileSync } = require('fs');
const { basename, join, resolve } = require('path');

const [zipArg, installerArg] = process.argv.slice(2);
if (!zipArg) {
  console.error('Foydalanish: npm run publish-agent -- <MdmAgent-X.Y.Z.zip> [MdmAgent-Setup.exe]');
  process.exit(1);
}
const m = /MdmAgent-(\d+\.\d+\.\d+)\.zip$/i.exec(basename(zipArg));
if (!m) {
  console.error('Zip nomi MdmAgent-<versiya>.zip ko\'rinishida bo\'lsin, masalan MdmAgent-1.2.0.zip');
  process.exit(1);
}
const version = m[1];
const dir = resolve(process.env.UPDATES_DIR || 'updates');
mkdirSync(dir, { recursive: true });

const zipName = `MdmAgent-${version}.zip`;
copyFileSync(zipArg, join(dir, zipName));
const sha256 = createHash('sha256').update(readFileSync(join(dir, zipName))).digest('hex');

const latest = { version, file: zipName, sha256, publishedAt: new Date().toISOString() };
if (installerArg) {
  const name = `MdmAgent-Setup-${version}.exe`;
  copyFileSync(installerArg, join(dir, name));
  latest.installer = name;
}
writeFileSync(join(dir, 'latest.json'), JSON.stringify(latest, null, 2));
console.log(`Joylandi: v${version}`);
console.log(`  ${join(dir, zipName)}  sha256=${sha256}`);
if (latest.installer) console.log(`  ${join(dir, latest.installer)}`);
