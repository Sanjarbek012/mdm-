import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join, resolve } from 'path';
import { randomHex } from '../common/crypto';
import { DbShape, Device, DeviceEvent, Installment, Shop } from './types';

/** Xotirada har bir do'kon uchun shuncha oxirgi hodisa turadi (bazada — hammasi) */
const MEMORY_EVENTS_PER_SHOP = 500;
/** lastSeenAt/lastIp kabi tez-tez o'zgaradigan maydonlar bazaga shu oraliqda yoziladi */
const VOLATILE_FLUSH_MS = 60_000;
const BACKUP_CHECK_MS = 60 * 60_000;

/**
 * SQLite ombori (Node.js ichidagi `node:sqlite`, alohida o'rnatish shart emas).
 *
 * Ma'lumot xotirada ishlanadi (tez), har bir o'zgargan do'kon/qurilma esa bazaga
 * alohida qator sifatida yoziladi — butun baza har safar qayta yozilmaydi.
 * Hodisalar tarixi bazada cheksiz saqlanadi (hisobotlar uchun).
 */
@Injectable()
export class StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StoreService.name);
  private readonly dbFile: string;
  private readonly legacyJson: string;
  private readonly backupDir: string;
  private readonly backupKeep: number;
  private db: DatabaseSync;
  private backupTimer: NodeJS.Timeout | null = null;
  private flushTimer: NodeJS.Timeout | null = null;

  /** Bazadagi oxirgi holat: qaysi qator o'zgarganini bilish uchun */
  private persistedShops = new Map<string, string>();
  private persistedDevices = new Map<string, { core: string; full: string; at: number }>();
  private pendingEvents: DeviceEvent[] = [];
  private listeners: ((e: DeviceEvent) => void)[] = [];

  data: DbShape = { shops: [], devices: [], events: [] };

  constructor(private readonly config: ConfigService) {
    this.dbFile = resolve(config.get<string>('DB_FILE') || 'data/mdm.sqlite');
    this.legacyJson = resolve(config.get<string>('DATA_FILE') || 'data/db.json');
    this.backupDir = resolve(config.get<string>('BACKUP_DIR') || 'data/backups');
    this.backupKeep = Math.max(1, Number(config.get('BACKUP_KEEP') ?? 14));
  }

  onModuleInit() {
    mkdirSync(dirname(this.dbFile), { recursive: true });
    this.db = new DatabaseSync(this.dbFile);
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
    if (this.data.shops.length === 0 && this.data.devices.length === 0 && existsSync(this.legacyJson)) {
      this.importLegacyJson();
    }
    this.migrate();
    this.save();
    this.logger.log(
      `${this.data.shops.length} ta do'kon, ${this.data.devices.length} ta qurilma yuklandi (${this.dbFile})`,
    );

    this.dailyBackup();
    this.backupTimer = setInterval(() => this.dailyBackup(), BACKUP_CHECK_MS);
    // Faqat lastSeenAt o'zgargan qurilmalar ham vaqti-vaqti bilan yozilib tursin
    this.flushTimer = setInterval(() => this.save(), VOLATILE_FLUSH_MS);
  }

  onModuleDestroy() {
    if (this.backupTimer) clearInterval(this.backupTimer);
    if (this.flushTimer) clearInterval(this.flushTimer);
    this.save(true);
    this.db?.close();
  }

  // ======================= O'qish / yozish =======================

  private load() {
    const shops = this.db.prepare('SELECT data FROM shops').all() as { data: string }[];
    const devices = this.db.prepare('SELECT data FROM devices').all() as { data: string }[];
    const events = this.db
      .prepare(
        `SELECT data FROM (
           SELECT data, id, ROW_NUMBER() OVER (PARTITION BY shop_id ORDER BY id DESC) AS rn FROM events
         ) WHERE rn <= ? ORDER BY id DESC`,
      )
      .all(MEMORY_EVENTS_PER_SHOP) as { data: string }[];

    this.data.shops = shops.map((r) => JSON.parse(r.data));
    this.data.devices = devices.map((r) => JSON.parse(r.data));
    this.data.events = events.map((r) => JSON.parse(r.data));
    for (const s of this.data.shops) this.persistedShops.set(s.id, JSON.stringify(s));
    const loadedAt = Date.now();
    for (const d of this.data.devices) this.persistedDevices.set(d.id, { ...this.fingerprint(d), at: loadedAt });
  }

  /** Eski versiyadagi db.json faylini bazaga ko'chiradi (bir marta) */
  private importLegacyJson() {
    const parsed = JSON.parse(readFileSync(this.legacyJson, 'utf8').replace(/^﻿/, '')) as Partial<DbShape>;
    this.data.shops = parsed.shops ?? [];
    this.data.devices = parsed.devices ?? [];
    this.migrate();
    // Hodisalar eskisidan yangisiga qarab yoziladi
    const events = [...(parsed.events ?? [])].reverse();
    for (const e of events) {
      if (!e.shopId) e.shopId = this.data.devices.find((d) => d.id === e.deviceId)?.shopId ?? this.data.shops[0]?.id ?? '';
      this.pendingEvents.push(e);
    }
    this.data.events = [...(parsed.events ?? [])];
    this.save();
    renameSync(this.legacyJson, this.legacyJson + '.imported');
    this.logger.warn(
      `Eski ${this.legacyJson} bazaga ko'chirildi (${this.data.devices.length} ta qurilma). Fayl .imported deb qayta nomlandi.`,
    );
  }

  /**
   * O'zgarganlarni bazaga yozadi. Faqat o'zgargan qatorlar yoziladi.
   * Hamma joyda `await store.save()` ishlatilgani uchun Promise qaytaradi.
   */
  save(force = false): Promise<void> {
    if (!this.db) return Promise.resolve();
    const now = Date.now();
    const upsertShop = this.db.prepare(
      'INSERT INTO shops (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
    );
    const upsertDevice = this.db.prepare(
      'INSERT INTO devices (id, shop_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET shop_id = excluded.shop_id, data = excluded.data',
    );
    const insertEvent = this.db.prepare('INSERT INTO events (shop_id, at, type, data) VALUES (?, ?, ?, ?)');

    this.db.exec('BEGIN');
    try {
      // Do'konlar
      const shopIds = new Set<string>();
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

      // Qurilmalar: asosiy ma'lumot o'zgarsa — darhol; faqat lastSeenAt o'zgarsa — daqiqada bir marta
      const deviceIds = new Set<string>();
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

      // Yangi hodisalar
      for (const e of this.pendingEvents) insertEvent.run(e.shopId, e.at, e.type, JSON.stringify(e));
      this.pendingEvents = [];

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      this.logger.error(`Bazaga yozishda xato: ${(err as Error).message}`);
      throw err;
    }
    return Promise.resolve();
  }

  private fingerprint(d: Device) {
    const full = JSON.stringify(d);
    const core = JSON.stringify({ ...d, lastSeenAt: null, lastIp: null });
    return { core, full, at: 0 };
  }

  /** Yangi hodisalarga obuna (masalan, Telegram xabarnomasi) */
  onEvent(listener: (e: DeviceEvent) => void) {
    this.listeners.push(listener);
  }

  addEvent(event: Omit<DeviceEvent, 'at'>) {
    const e: DeviceEvent = { at: new Date().toISOString(), ...event };
    this.pendingEvents.push(e);
    for (const l of this.listeners) {
      try {
        l(e);
      } catch (err) {
        this.logger.error(`Hodisa tinglovchisida xato: ${(err as Error).message}`);
      }
    }
    this.data.events.unshift(e);
    // Xotirada har do'kon uchun oxirgi 500 tasi
    const perShop = new Map<string, number>();
    this.data.events = this.data.events.filter((x) => {
      const n = (perShop.get(x.shopId) ?? 0) + 1;
      perShop.set(x.shopId, n);
      return n <= MEMORY_EVENTS_PER_SHOP;
    });
  }

  /** Hisobotlar uchun: bazadagi to'liq hodisalar (sana oralig'ida) */
  queryEvents(shopId: string, fromIso: string, toIso: string, types?: string[]): DeviceEvent[] {
    const rows = this.db
      .prepare('SELECT data FROM events WHERE shop_id = ? AND at >= ? AND at < ? ORDER BY id ASC')
      .all(shopId, fromIso, toIso) as { data: string }[];
    // Hali yozilmagan (shu so'rov ichida qo'shilgan) hodisalarni ham hisobga olamiz
    const pending = this.pendingEvents.filter((e) => e.shopId === shopId && e.at >= fromIso && e.at < toIso);
    const all = [...rows.map((r) => JSON.parse(r.data) as DeviceEvent), ...pending];
    return types ? all.filter((e) => types.includes(e.type)) : all;
  }

  // ======================= Zaxira nusxa =======================

  /** Kuniga bir marta: data/backups/mdm-YYYY-MM-DD.sqlite, oxirgi BACKUP_KEEP tasi saqlanadi */
  dailyBackup() {
    try {
      mkdirSync(this.backupDir, { recursive: true });
      const today = new Date().toISOString().slice(0, 10);
      const file = join(this.backupDir, `mdm-${today}.sqlite`);
      if (!existsSync(file)) {
        this.save(true);
        this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
        this.logger.log(`Zaxira nusxa olindi: ${file}`);
      }
      const old = readdirSync(this.backupDir)
        .filter((f: string) => /^mdm-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
        .sort()
        .reverse()
        .slice(this.backupKeep);
      for (const f of old) rmSync(join(this.backupDir, f));
    } catch (err) {
      this.logger.error(`Zaxira nusxa olinmadi: ${(err as Error).message}`);
    }
  }

  /** Bosh admin "Zaxira yuklab olish" bosganda — hozirgi holatning nusxasi */
  backupNow(): string {
    mkdirSync(this.backupDir, { recursive: true });
    const file = join(this.backupDir, `download-${Date.now()}.sqlite`);
    this.save(true);
    this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    return file;
  }

  // ======================= Eski ma'lumotni yangi tuzilishga keltirish =======================

  private migrate() {
    // Do'konlar paydo bo'lishidan oldingi noutbuklar → "Asosiy do'kon" ga
    const orphans = this.data.devices.filter((d) => !d.shopId);
    if (orphans.length) {
      const shop = this.newShop({
        name: "Asosiy do'kon",
        username: 'dokon1',
        passwordHash: '', // bosh admin panelda parol qo'ymaguncha kirib bo'lmaydi
        enrollKey: this.config.get<string>('ENROLL_KEY') || randomHex(16),
      });
      this.data.shops.push(shop);
      for (const d of orphans) d.shopId = shop.id;
      for (const e of this.data.events) if (!e.shopId) e.shopId = shop.id;
      this.logger.warn(
        `${orphans.length} ta eski noutbuk "${shop.name}" (login: ${shop.username}) do'koniga o'tkazildi. ` +
          `Bosh admin panelida bu do'konga parol qo'ying.`,
      );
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
      telegramLinkCode: s.telegramLinkCode || randomHex(8),
    }));

    this.data.devices = this.data.devices.map((d) => ({
      ...d,
      lockReason: d.lockReason ?? (d.locked ? ('manual' as const) : null),
      customerName: d.customerName ?? '',
      customerPhone: d.customerPhone ?? '',
      uninstallRequested: d.uninstallRequested ?? false,
      uninstalledAt: d.uninstalledAt ?? null,
      installments: (d.installments ?? []).map((i: Partial<Installment>) => ({
        ...(i as Installment),
        // Eski versiyada faqat paidAt bor edi
        paidAmount: i.paidAmount ?? (i.paidAt ? i.amount ?? 0 : 0),
        payments: i.payments ?? (i.paidAt ? [{ at: i.paidAt, amount: i.amount ?? 0, by: '' }] : []),
      })),
    }));
  }

  /** Yangi do'kon uchun standart qiymatlar */
  newShop(p: Partial<Shop> & Pick<Shop, 'name' | 'username' | 'passwordHash' | 'enrollKey'>): Shop {
    return {
      id: p.id ?? randomUUID(),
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
      telegramLinkCode: p.telegramLinkCode ?? randomHex(8),
      staff: p.staff ?? [],
    };
  }
}
