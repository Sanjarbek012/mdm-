"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var StoreService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const node_sqlite_1 = require("node:sqlite");
const path_1 = require("path");
const crypto_2 = require("../common/crypto");
const MEMORY_EVENTS_PER_SHOP = 500;
const VOLATILE_FLUSH_MS = 60_000;
const BACKUP_CHECK_MS = 60 * 60_000;
let StoreService = StoreService_1 = class StoreService {
    config;
    logger = new common_1.Logger(StoreService_1.name);
    dbFile;
    legacyJson;
    backupDir;
    backupKeep;
    db;
    backupTimer = null;
    flushTimer = null;
    persistedShops = new Map();
    persistedDevices = new Map();
    pendingEvents = [];
    listeners = [];
    data = { shops: [], devices: [], events: [] };
    constructor(config) {
        this.config = config;
        this.dbFile = (0, path_1.resolve)(config.get('DB_FILE') || 'data/mdm.sqlite');
        this.legacyJson = (0, path_1.resolve)(config.get('DATA_FILE') || 'data/db.json');
        this.backupDir = (0, path_1.resolve)(config.get('BACKUP_DIR') || 'data/backups');
        this.backupKeep = Math.max(1, Number(config.get('BACKUP_KEEP') ?? 14));
    }
    onModuleInit() {
        (0, fs_1.mkdirSync)((0, path_1.dirname)(this.dbFile), { recursive: true });
        this.db = new node_sqlite_1.DatabaseSync(this.dbFile);
        this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS shops   (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events  (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id TEXT NOT NULL,
        at TEXT NOT NULL,
        type TEXT NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS events_shop_at ON events(shop_id, at);
    `);
        this.load();
        if (this.data.shops.length === 0 && this.data.devices.length === 0 && (0, fs_1.existsSync)(this.legacyJson)) {
            this.importLegacyJson();
        }
        this.migrate();
        this.save();
        this.logger.log(`${this.data.shops.length} ta do'kon, ${this.data.devices.length} ta qurilma yuklandi (${this.dbFile})`);
        this.dailyBackup();
        this.backupTimer = setInterval(() => this.dailyBackup(), BACKUP_CHECK_MS);
        this.flushTimer = setInterval(() => this.save(), VOLATILE_FLUSH_MS);
    }
    onModuleDestroy() {
        if (this.backupTimer)
            clearInterval(this.backupTimer);
        if (this.flushTimer)
            clearInterval(this.flushTimer);
        this.save(true);
        this.db?.close();
    }
    load() {
        const shops = this.db.prepare('SELECT data FROM shops').all();
        const devices = this.db.prepare('SELECT data FROM devices').all();
        const events = this.db
            .prepare(`SELECT data FROM (
           SELECT data, id, ROW_NUMBER() OVER (PARTITION BY shop_id ORDER BY id DESC) AS rn FROM events
         ) WHERE rn <= ? ORDER BY id DESC`)
            .all(MEMORY_EVENTS_PER_SHOP);
        this.data.shops = shops.map((r) => JSON.parse(r.data));
        this.data.devices = devices.map((r) => JSON.parse(r.data));
        this.data.events = events.map((r) => JSON.parse(r.data));
        for (const s of this.data.shops)
            this.persistedShops.set(s.id, JSON.stringify(s));
        const loadedAt = Date.now();
        for (const d of this.data.devices)
            this.persistedDevices.set(d.id, { ...this.fingerprint(d), at: loadedAt });
    }
    importLegacyJson() {
        const parsed = JSON.parse((0, fs_1.readFileSync)(this.legacyJson, 'utf8').replace(/^﻿/, ''));
        this.data.shops = parsed.shops ?? [];
        this.data.devices = parsed.devices ?? [];
        this.migrate();
        const events = [...(parsed.events ?? [])].reverse();
        for (const e of events) {
            if (!e.shopId)
                e.shopId = this.data.devices.find((d) => d.id === e.deviceId)?.shopId ?? this.data.shops[0]?.id ?? '';
            this.pendingEvents.push(e);
        }
        this.data.events = [...(parsed.events ?? [])];
        this.save();
        (0, fs_1.renameSync)(this.legacyJson, this.legacyJson + '.imported');
        this.logger.warn(`Eski ${this.legacyJson} bazaga ko'chirildi (${this.data.devices.length} ta qurilma). Fayl .imported deb qayta nomlandi.`);
    }
    save(force = false) {
        if (!this.db)
            return Promise.resolve();
        const now = Date.now();
        const upsertShop = this.db.prepare('INSERT INTO shops (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data');
        const upsertDevice = this.db.prepare('INSERT INTO devices (id, shop_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET shop_id = excluded.shop_id, data = excluded.data');
        const insertEvent = this.db.prepare('INSERT INTO events (shop_id, at, type, data) VALUES (?, ?, ?, ?)');
        this.db.exec('BEGIN');
        try {
            const shopIds = new Set();
            for (const s of this.data.shops) {
                shopIds.add(s.id);
                const json = JSON.stringify(s);
                if (this.persistedShops.get(s.id) !== json) {
                    upsertShop.run(s.id, json);
                    this.persistedShops.set(s.id, json);
                }
            }
            for (const id of [...this.persistedShops.keys()]) {
                if (!shopIds.has(id)) {
                    this.db.prepare('DELETE FROM shops WHERE id = ?').run(id);
                    this.db.prepare('DELETE FROM events WHERE shop_id = ?').run(id);
                    this.persistedShops.delete(id);
                }
            }
            const deviceIds = new Set();
            for (const d of this.data.devices) {
                deviceIds.add(d.id);
                const fp = this.fingerprint(d);
                const prev = this.persistedDevices.get(d.id);
                const changedCore = !prev || prev.core !== fp.core;
                const changedVolatile = prev && prev.full !== fp.full && (force || now - prev.at >= VOLATILE_FLUSH_MS);
                if (changedCore || changedVolatile) {
                    upsertDevice.run(d.id, d.shopId, fp.full);
                    this.persistedDevices.set(d.id, { ...fp, at: now });
                }
            }
            for (const id of [...this.persistedDevices.keys()]) {
                if (!deviceIds.has(id)) {
                    this.db.prepare('DELETE FROM devices WHERE id = ?').run(id);
                    this.persistedDevices.delete(id);
                }
            }
            for (const e of this.pendingEvents)
                insertEvent.run(e.shopId, e.at, e.type, JSON.stringify(e));
            this.pendingEvents = [];
            this.db.exec('COMMIT');
        }
        catch (err) {
            this.db.exec('ROLLBACK');
            this.logger.error(`Bazaga yozishda xato: ${err.message}`);
            throw err;
        }
        return Promise.resolve();
    }
    fingerprint(d) {
        const full = JSON.stringify(d);
        const core = JSON.stringify({ ...d, lastSeenAt: null, lastIp: null });
        return { core, full, at: 0 };
    }
    onEvent(listener) {
        this.listeners.push(listener);
    }
    addEvent(event) {
        const e = { at: new Date().toISOString(), ...event };
        this.pendingEvents.push(e);
        for (const l of this.listeners) {
            try {
                l(e);
            }
            catch (err) {
                this.logger.error(`Hodisa tinglovchisida xato: ${err.message}`);
            }
        }
        this.data.events.unshift(e);
        const perShop = new Map();
        this.data.events = this.data.events.filter((x) => {
            const n = (perShop.get(x.shopId) ?? 0) + 1;
            perShop.set(x.shopId, n);
            return n <= MEMORY_EVENTS_PER_SHOP;
        });
    }
    queryEvents(shopId, fromIso, toIso, types) {
        const rows = this.db
            .prepare('SELECT data FROM events WHERE shop_id = ? AND at >= ? AND at < ? ORDER BY id ASC')
            .all(shopId, fromIso, toIso);
        const pending = this.pendingEvents.filter((e) => e.shopId === shopId && e.at >= fromIso && e.at < toIso);
        const all = [...rows.map((r) => JSON.parse(r.data)), ...pending];
        return types ? all.filter((e) => types.includes(e.type)) : all;
    }
    dailyBackup() {
        try {
            (0, fs_1.mkdirSync)(this.backupDir, { recursive: true });
            const today = new Date().toISOString().slice(0, 10);
            const file = (0, path_1.join)(this.backupDir, `mdm-${today}.sqlite`);
            if (!(0, fs_1.existsSync)(file)) {
                this.save(true);
                this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
                this.logger.log(`Zaxira nusxa olindi: ${file}`);
            }
            const old = (0, fs_1.readdirSync)(this.backupDir)
                .filter((f) => /^mdm-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
                .sort()
                .reverse()
                .slice(this.backupKeep);
            for (const f of old)
                (0, fs_1.rmSync)((0, path_1.join)(this.backupDir, f));
        }
        catch (err) {
            this.logger.error(`Zaxira nusxa olinmadi: ${err.message}`);
        }
    }
    backupNow() {
        (0, fs_1.mkdirSync)(this.backupDir, { recursive: true });
        const file = (0, path_1.join)(this.backupDir, `download-${Date.now()}.sqlite`);
        this.save(true);
        this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
        return file;
    }
    migrate() {
        const orphans = this.data.devices.filter((d) => !d.shopId);
        if (orphans.length) {
            const shop = this.newShop({
                name: "Asosiy do'kon",
                username: 'dokon1',
                passwordHash: '',
                enrollKey: this.config.get('ENROLL_KEY') || (0, crypto_2.randomHex)(16),
            });
            this.data.shops.push(shop);
            for (const d of orphans)
                d.shopId = shop.id;
            for (const e of this.data.events)
                if (!e.shopId)
                    e.shopId = shop.id;
            this.logger.warn(`${orphans.length} ta eski noutbuk "${shop.name}" (login: ${shop.username}) do'koniga o'tkazildi. ` +
                `Bosh admin panelida bu do'konga parol qo'ying.`);
        }
        this.data.shops = this.data.shops.map((s) => ({
            ...this.newShop(s),
            ...s,
            staff: s.staff ?? [],
            graceDays: s.graceDays ?? 0,
            reminderDays: s.reminderDays ?? 3,
            contactPhone: s.contactPhone ?? '',
            paymentInfo: s.paymentInfo ?? '',
            telegramChatId: s.telegramChatId ?? null,
            telegramLinkCode: s.telegramLinkCode || (0, crypto_2.randomHex)(8),
        }));
        this.data.devices = this.data.devices.map((d) => ({
            ...d,
            lockReason: d.lockReason ?? (d.locked ? 'manual' : null),
            customerName: d.customerName ?? '',
            customerPhone: d.customerPhone ?? '',
            uninstallRequested: d.uninstallRequested ?? false,
            uninstalledAt: d.uninstalledAt ?? null,
            installments: (d.installments ?? []).map((i) => ({
                ...i,
                paidAmount: i.paidAmount ?? (i.paidAt ? i.amount ?? 0 : 0),
                payments: i.payments ?? (i.paidAt ? [{ at: i.paidAt, amount: i.amount ?? 0, by: '' }] : []),
            })),
        }));
    }
    newShop(p) {
        return {
            id: p.id ?? (0, crypto_1.randomUUID)(),
            name: p.name,
            username: p.username,
            passwordHash: p.passwordHash,
            enrollKey: p.enrollKey,
            active: p.active ?? true,
            createdAt: p.createdAt ?? new Date().toISOString(),
            contactPhone: p.contactPhone ?? '',
            paymentInfo: p.paymentInfo ?? '',
            graceDays: p.graceDays ?? 0,
            reminderDays: p.reminderDays ?? 3,
            telegramChatId: p.telegramChatId ?? null,
            telegramLinkCode: p.telegramLinkCode ?? (0, crypto_2.randomHex)(8),
            staff: p.staff ?? [],
        };
    }
};
exports.StoreService = StoreService;
exports.StoreService = StoreService = StoreService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], StoreService);
//# sourceMappingURL=store.service.js.map