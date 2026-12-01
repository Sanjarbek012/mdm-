'use strict';
const path = require('path');

// Sinov uchun MDM_HOME o'zgaruvchisi bilan boshqa papka berish mumkin
const base =
  process.env.MDM_HOME || path.join(process.env.ProgramData || 'C:\\ProgramData', 'MdmAgent');
const dataDir = path.join(base, 'data');

module.exports = {
  base,
  dataDir,
  configFile: path.join(base, 'config.json'), // installer yozadi, foydalanuvchi faqat o'qiydi
  identityFile: path.join(dataDir, 'identity.json'), // serverdan olingan token va kalit
  stateFile: path.join(dataDir, 'state.json'), // bloklangan/ochiq holati
  logFile: path.join(dataDir, 'agent.log'),
  // Agent shu faylni yaratadi → update.ps1 (SYSTEM) agentni noutbukdan olib tashlaydi
  uninstallFlag: path.join(dataDir, 'uninstall-requested'),
};
