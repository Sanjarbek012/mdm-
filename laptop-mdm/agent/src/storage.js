'use strict';
const fs = require('fs');
const path = require('path');
const paths = require('./paths');

function readJson(file, fallback) {
  try {
    // PowerShell 5 ba'zan fayl boshiga BOM qo'yadi — olib tashlaymiz
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    if (err.code !== 'ENOENT') log(`O'qishda xato ${file}: ${err.message}`);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

const MAX_LOG_BYTES = 1024 * 1024;

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    fs.mkdirSync(paths.dataDir, { recursive: true });
    try {
      if (fs.statSync(paths.logFile).size > MAX_LOG_BYTES) {
        fs.renameSync(paths.logFile, paths.logFile + '.old');
      }
    } catch {}
    fs.appendFileSync(paths.logFile, line);
  } catch {}
  if (!process.env.MDM_SILENT) process.stdout.write(line);
}

module.exports = { readJson, writeJson, log };
