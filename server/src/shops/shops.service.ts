import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { hashPassword, randomHex, safeEqual, verifyPassword } from '../common/crypto';
import { StoreService } from '../store/store.service';
import { Shop, Staff } from '../store/types';

export interface PublicShop {
  id: string;
  name: string;
  username: string;
  active: boolean;
  hasPassword: boolean;
  createdAt: string;
  deviceCount: number;
  lockedCount: number;
  onlineCount: number;
  staffCount: number;
}

export interface ShopSettingsInput {
  contactPhone?: string;
  paymentInfo?: string;
  graceDays?: number;
  reminderDays?: number;
}

/** Kim kirdi: do'kon egasi yoki sotuvchi */
export type AuthResult =
  | { role: 'superadmin' }
  | { role: 'shop'; shop: Shop; staff: Staff | null }
  | { role: 'disabled' }
  | null;

@Injectable()
export class ShopsService {
  constructor(
    private readonly store: StoreService,
    private readonly config: ConfigService,
  ) {}

  // ---------- Kirish ----------

  authenticate(username: string, password: string): AuthResult {
    const adminUser = this.config.getOrThrow<string>('ADMIN_USERNAME');
    const adminHash = this.config.getOrThrow<string>('ADMIN_PASSWORD_HASH');
    const lower = username.toLowerCase();

    if (lower === adminUser.toLowerCase()) {
      return verifyPassword(password, adminHash) ? { role: 'superadmin' } : null;
    }

    // Do'kon egasi
    const owner = this.store.data.shops.find((s) => s.username.toLowerCase() === lower);
    if (owner) {
      if (!verifyPassword(password, owner.passwordHash)) return null;
      return owner.active ? { role: 'shop', shop: owner, staff: null } : { role: 'disabled' };
    }

    // Sotuvchi
    for (const shop of this.store.data.shops) {
      const staff = shop.staff.find((x) => x.username.toLowerCase() === lower);
      if (!staff) continue;
      if (!verifyPassword(password, staff.passwordHash)) return null;
      if (!shop.active || !staff.active) return { role: 'disabled' };
      return { role: 'shop', shop, staff };
    }

    verifyPassword(password, adminHash); // vaqt bo'yicha farqni yashirish
    return null;
  }

  /** Token hali yaroqlimi: do'kon (va sotuvchi) faolmi */
  isActive(shopId: string, staffId?: string): boolean {
    const shop = this.store.data.shops.find((s) => s.id === shopId && s.active);
    if (!shop) return false;
    if (!staffId) return true;
    return shop.staff.some((x) => x.id === staffId && x.active);
  }

  actorName(shopId: string, staffId?: string): string {
    const shop = this.get(shopId);
    if (!staffId) return shop.username;
    return shop.staff.find((x) => x.id === staffId)?.username ?? '?';
  }

  /** Agent ro'yxatdan o'tishda: kalit qaysi do'konniki */
  findShopByEnrollKey(key: string): Shop | undefined {
    return this.store.data.shops.find((s) => s.active && safeEqual(s.enrollKey, key));
  }

  // ---------- Bosh admin ----------

  list(): PublicShop[] {
    return this.store.data.shops.map((s) => this.toPublic(s));
  }

  async create(input: { name: string; username: string; password: string }) {
    const username = input.username.trim();
    this.assertUsernameFree(username);
    const shop = this.store.newShop({
      name: input.name.trim(),
      username,
      passwordHash: hashPassword(input.password),
      enrollKey: randomHex(16),
    });
    this.store.data.shops.push(shop);
    await this.store.save();
    return this.toPublic(shop);
  }

  async update(id: string, input: { name?: string; username?: string; password?: string; active?: boolean }) {
    const shop = this.get(id);
    if (input.name !== undefined) shop.name = input.name.trim();
    if (input.username !== undefined && input.username.trim().toLowerCase() !== shop.username.toLowerCase()) {
      this.assertUsernameFree(input.username.trim());
      shop.username = input.username.trim();
    }
    if (input.password) shop.passwordHash = hashPassword(input.password);
    if (input.active !== undefined) shop.active = input.active;
    await this.store.save();
    return this.toPublic(shop);
  }

  /** Yangi kalit: eski kalit bilan yangi noutbuk qo'shib bo'lmaydi (ulangan noutbuklarga ta'sir qilmaydi) */
  async regenerateKey(id: string) {
    const shop = this.get(id);
    shop.enrollKey = randomHex(16);
    await this.store.save();
    return { enrollKey: shop.enrollKey };
  }

  async remove(id: string) {
    const shop = this.get(id);
    if (this.store.data.devices.some((d) => d.shopId === shop.id)) {
      throw new BadRequestException("Bu do'konda noutbuklar bor. Avval ularni o'chiring yoki do'konni faolsizlantiring.");
    }
    this.store.data.shops = this.store.data.shops.filter((s) => s.id !== id);
    this.store.data.events = this.store.data.events.filter((e) => e.shopId !== id);
    await this.store.save();
  }

  // ---------- Do'konning o'zi uchun ----------

  me(shopId: string, staffId?: string) {
    const s = this.get(shopId);
    const staff = staffId ? s.staff.find((x) => x.id === staffId) : null;
    return {
      name: s.name,
      username: staff ? staff.username : s.username,
      isOwner: !staff,
      staffName: staff?.name ?? null,
      enrollKey: s.enrollKey,
      settings: this.settingsOf(s),
      telegram: { connected: !!s.telegramChatId, linkCode: s.telegramLinkCode },
    };
  }

  settingsOf(s: Shop) {
    return {
      contactPhone: s.contactPhone,
      paymentInfo: s.paymentInfo,
      graceDays: s.graceDays,
      reminderDays: s.reminderDays,
    };
  }

  async updateSettings(shopId: string, input: ShopSettingsInput) {
    const s = this.get(shopId);
    if (input.contactPhone !== undefined) s.contactPhone = input.contactPhone.trim().slice(0, 100);
    if (input.paymentInfo !== undefined) s.paymentInfo = input.paymentInfo.trim().slice(0, 300);
    if (input.graceDays !== undefined) s.graceDays = Math.max(0, Math.min(30, Math.floor(input.graceDays)));
    if (input.reminderDays !== undefined) s.reminderDays = Math.max(0, Math.min(14, Math.floor(input.reminderDays)));
    await this.store.save();
    return this.settingsOf(s);
  }

  async changeOwnPassword(shopId: string, staffId: string | undefined, oldPassword: string, newPassword: string) {
    const s = this.get(shopId);
    const target = staffId ? s.staff.find((x) => x.id === staffId) : s;
    if (!target) throw new NotFoundException();
    if (!verifyPassword(oldPassword, target.passwordHash)) throw new BadRequestException("Eski parol noto'g'ri");
    target.passwordHash = hashPassword(newPassword);
    await this.store.save();
  }

  // ---------- Sotuvchilar (do'kon egasi boshqaradi) ----------

  listStaff(shopId: string) {
    return this.get(shopId).staff.map(({ passwordHash, ...x }) => x);
  }

  async addStaff(shopId: string, input: { name: string; username: string; password: string }) {
    const shop = this.get(shopId);
    const username = input.username.trim();
    this.assertUsernameFree(username);
    const staff: Staff = {
      id: randomUUID(),
      name: input.name.trim(),
      username,
      passwordHash: hashPassword(input.password),
      active: true,
      createdAt: new Date().toISOString(),
    };
    shop.staff.push(staff);
    await this.store.save();
    return this.listStaff(shopId);
  }

  async updateStaff(shopId: string, staffId: string, input: { name?: string; password?: string; active?: boolean }) {
    const shop = this.get(shopId);
    const staff = shop.staff.find((x) => x.id === staffId);
    if (!staff) throw new NotFoundException('Sotuvchi topilmadi');
    if (input.name !== undefined) staff.name = input.name.trim();
    if (input.password) staff.passwordHash = hashPassword(input.password);
    if (input.active !== undefined) staff.active = input.active;
    await this.store.save();
    return this.listStaff(shopId);
  }

  async removeStaff(shopId: string, staffId: string) {
    const shop = this.get(shopId);
    shop.staff = shop.staff.filter((x) => x.id !== staffId);
    await this.store.save();
    return this.listStaff(shopId);
  }

  // ---------- Telegram ----------

  findByTelegramCode(code: string): Shop | undefined {
    return this.store.data.shops.find((s) => s.telegramLinkCode === code);
  }

  async setTelegramChat(shopId: string, chatId: string | null) {
    const s = this.get(shopId);
    s.telegramChatId = chatId;
    if (!chatId) s.telegramLinkCode = randomHex(8); // eski havola endi ishlamaydi
    await this.store.save();
  }

  // ---------- Yordamchilar ----------

  private assertUsernameFree(username: string) {
    const adminUser = this.config.getOrThrow<string>('ADMIN_USERNAME');
    const lower = username.toLowerCase();
    const taken =
      lower === adminUser.toLowerCase() ||
      this.store.data.shops.some(
        (s) => s.username.toLowerCase() === lower || s.staff.some((x) => x.username.toLowerCase() === lower),
      );
    if (taken) throw new ConflictException('Bu login band');
  }

  get(id: string): Shop {
    const s = this.store.data.shops.find((x) => x.id === id);
    if (!s) throw new NotFoundException("Do'kon topilmadi");
    return s;
  }

  private toPublic(s: Shop): PublicShop {
    const devices = this.store.data.devices.filter((d) => d.shopId === s.id);
    const pollMs = Math.max(5, Number(this.config.get('POLL_SECONDS') ?? 15)) * 3000;
    return {
      id: s.id,
      name: s.name,
      username: s.username,
      active: s.active,
      hasPassword: !!s.passwordHash,
      createdAt: s.createdAt,
      deviceCount: devices.length,
      lockedCount: devices.filter((d) => d.locked).length,
      onlineCount: devices.filter((d) => d.lastSeenAt && Date.now() - Date.parse(d.lastSeenAt) < pollMs).length,
      staffCount: s.staff.length,
    };
  }
}
