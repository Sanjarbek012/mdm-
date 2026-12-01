import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { offlineUnlockCode, parseChallenge, randomHex, sha256 } from '../common/crypto';
import { addMonths, dayStartMs, formatDateUz, formatSum, isValidDate } from '../common/dates';
import { StoreService } from '../store/store.service';
import { Device, Installment, LockReason, PublicDevice, Shop } from '../store/types';

export const DEFAULT_LOCK_MESSAGE = 'Bu noutbuk administrator tomonidan bloklandi.';
const DAY_MS = 86_400_000;

export interface HeartbeatInput {
  hostname?: string;
  username?: string;
  agentVersion?: string;
  offlineUnlockedVersion?: number | null;
  /** Agent o'zini o'chirishni boshladi (uninstall buyrug'idan keyin) */
  uninstalling?: boolean;
}

export interface ScheduleInput {
  startDate: string;
  months: number;
  amount: number;
}

/** Amalni kim bajardi (hodisalar tarixida ko'rinadi) */
export type Actor = string;

@Injectable()
export class DevicesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DevicesService.name);
  private readonly pollSeconds: number;
  private readonly tzOffset: string;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly store: StoreService,
    config: ConfigService,
  ) {
    this.pollSeconds = Math.max(5, Number(config.get('POLL_SECONDS') ?? 15));
    this.tzOffset = config.get<string>('TZ_OFFSET') || '+05:00';
  }

  // Har daqiqada to'lov muddatlarini tekshiramiz
  onModuleInit() {
    this.timer = setInterval(() => {
      this.checkAllSchedules().catch((e) => this.logger.error(e));
    }, 60_000);
    setTimeout(() => this.checkAllSchedules().catch((e) => this.logger.error(e)), 2_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ======================= Agent tomoni =======================

  async register(
    shopId: string,
    input: { hostname: string; username?: string; agentVersion?: string },
    ip: string | null,
  ) {
    const token = randomHex(32);
    const device: Device = {
      id: randomUUID(),
      shopId,
      name: input.hostname,
      hostname: input.hostname,
      username: input.username ?? '',
      agentVersion: input.agentVersion ?? '',
      tokenHash: sha256(token),
      offlineSecret: randomHex(32),
      locked: false,
      lockReason: null,
      lockVersion: 0,
      lockMessage: '',
      customerName: '',
      customerPhone: '',
      installments: [],
      uninstallRequested: false,
      uninstalledAt: null,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      lastIp: ip,
    };
    this.store.data.devices.push(device);
    this.event(device, 'registered', { details: ip ?? undefined });
    await this.store.save();
    // Token va offlineSecret faqat shu yerda, bir marta qaytariladi
    return { deviceId: device.id, token, offlineSecret: device.offlineSecret, pollSeconds: this.pollSeconds };
  }

  findByToken(token: string): Device | undefined {
    const hash = sha256(token);
    return this.store.data.devices.find((d) => d.tokenHash === hash);
  }

  async heartbeat(device: Device, input: HeartbeatInput, ip: string | null) {
    device.lastSeenAt = new Date().toISOString();
    device.lastIp = ip;
    if (input.hostname) device.hostname = input.hostname.slice(0, 100);
    if (input.username !== undefined) device.username = input.username.slice(0, 100);
    if (input.agentVersion) device.agentVersion = input.agentVersion.slice(0, 30);

    if (input.uninstalling && device.uninstallRequested && !device.uninstalledAt) {
      device.uninstalledAt = new Date().toISOString();
      this.event(device, 'uninstalled');
    }

    // Noutbuk oflayn kod bilan ochilgan bo'lsa, serverdagi holatni ham ochiq qilamiz
    const offlineV = input.offlineUnlockedVersion;
    if (device.locked && offlineV === device.lockVersion) {
      device.locked = false;
      device.lockReason = null;
      this.event(device, 'unlocked_offline');
    } else if (offlineV != null && offlineV > device.lockVersion) {
      // Agent internetsiz o'zi bloklangan (server bu versiyani hali bermagan) va oflayn kod bilan ochilgan.
      // Versiyani "band" qilamiz — aks holda keyingi bloklash shu raqamni olib, agent uni e'tiborsiz qoldiradi.
      device.lockVersion = offlineV;
      // Admin kod bergan — shu paytgacha kelgan to'lovlar uchun qayta bloklamaymiz (imtiyoz)
      const now = new Date().toISOString();
      for (const i of this.dueForLock(device)) if (!i.autoLockedAt) i.autoLockedAt = now;
      this.event(device, 'unlocked_offline');
    }

    // Javob berishdan oldin to'lov muddatini shu qurilma uchun tekshiramiz
    this.checkSchedule(device);
    await this.store.save();

    const shop = this.shopOf(device);
    return {
      locked: device.locked,
      lockVersion: device.lockVersion,
      message: device.locked ? device.lockMessage : '',
      pollSeconds: this.pollSeconds,
      // Internet uzilib qolsa ham agent shu vaqtda o'zi bloklanadi
      scheduledLock: device.uninstallRequested ? null : this.nextScheduledLock(device),
      // Bloklash ekrani uchun do'kon ma'lumoti
      shopInfo: {
        name: shop?.name ?? '',
        contact: shop?.contactPhone ?? '',
        paymentInfo: shop?.paymentInfo ?? '',
      },
      // To'lov yaqinlashganda noutbukda eslatma
      reminder: device.uninstallRequested ? null : this.reminder(device),
      command: device.uninstallRequested ? 'uninstall' : null,
    };
  }

  // ======================= Do'kon: asosiy amallar =======================

  list(shopId: string): PublicDevice[] {
    return this.store.data.devices.filter((d) => d.shopId === shopId).map((d) => this.toPublic(d));
  }

  events(shopId: string, limit = 100) {
    return this.store.data.events
      .filter((e) => e.shopId === shopId)
      .slice(0, limit)
      .map(({ shopId: _s, ...e }) => e);
  }

  async lock(shopId: string, id: string, message: string | undefined, by: Actor) {
    const d = this.get(shopId, id);
    this.applyLock(d, message?.trim() || DEFAULT_LOCK_MESSAGE, 'manual', by);
    await this.store.save();
    return this.toPublic(d);
  }

  async unlock(shopId: string, id: string, by: Actor) {
    const d = this.get(shopId, id);
    d.locked = false;
    d.lockReason = null;
    this.event(d, 'unlocked', { by });
    await this.store.save();
    return this.toPublic(d);
  }

  async rename(shopId: string, id: string, name: string, by: Actor) {
    const d = this.get(shopId, id);
    const old = d.name;
    d.name = name.trim().slice(0, 100) || d.hostname;
    this.event(d, 'renamed', { details: `${old} → ${d.name}`, by });
    await this.store.save();
    return this.toPublic(d);
  }

  async remove(shopId: string, id: string, by: Actor) {
    const d = this.get(shopId, id);
    this.store.data.devices = this.store.data.devices.filter((x) => x.id !== id);
    this.event(d, 'deleted', { by });
    await this.store.save();
  }

  async offlineCode(shopId: string, id: string, challenge: string, by: Actor) {
    const d = this.get(shopId, id);
    const parsed = parseChallenge(challenge);
    if (!parsed) {
      throw new BadRequestException("So'rov kodi noto'g'ri. Format: 3-123456");
    }
    const code = offlineUnlockCode(d.offlineSecret, parsed.lockVersion, parsed.digits);
    this.event(d, 'offline_code', { details: challenge.trim(), by });
    await this.store.save();
    return { code };
  }

  /** To'lov yopildi: agent keyingi ulanishda ekranni ochadi va o'zini noutbukdan olib tashlaydi */
  async requestUninstall(shopId: string, id: string, cancel: boolean, by: Actor) {
    const d = this.get(shopId, id);
    if (cancel) {
      if (d.uninstalledAt) throw new BadRequestException("Agent allaqachon o'chirilgan");
      d.uninstallRequested = false;
    } else {
      d.uninstallRequested = true;
      d.locked = false;
      d.lockReason = null;
      this.event(d, 'uninstall_requested', { by });
    }
    await this.store.save();
    return this.toPublic(d);
  }

  // ======================= Mijoz va to'lov jadvali =======================

  async updateCustomer(shopId: string, id: string, input: { customerName?: string; customerPhone?: string }, by: Actor) {
    const d = this.get(shopId, id);
    if (input.customerName !== undefined) d.customerName = input.customerName.trim().slice(0, 100);
    if (input.customerPhone !== undefined) d.customerPhone = input.customerPhone.trim().slice(0, 30);
    this.event(d, 'customer_updated', { details: d.customerName, by });
    await this.store.save();
    return this.toPublic(d);
  }

  /** Yangi to'lov jadvali: startDate dan boshlab har oy shu sanada */
  async createSchedule(shopId: string, id: string, input: ScheduleInput, by: Actor) {
    const d = this.get(shopId, id);
    if (!isValidDate(input.startDate)) throw new BadRequestException("Sana noto'g'ri");
    if (d.installments.some((i) => i.paidAmount > 0)) {
      throw new BadRequestException(
        "Bu jadvalda to'langan oylar bor. Oylarni alohida tahrirlang yoki yangi oy qo'shing.",
      );
    }
    d.installments = Array.from({ length: input.months }, (_, n) => this.newInstallment(addMonths(input.startDate, n), input.amount));
    this.event(d, 'schedule_created', {
      details: `${input.months} oy × ${formatSum(input.amount)} so'm, ${formatDateUz(input.startDate)} dan`,
      by,
    });
    this.checkSchedule(d);
    await this.store.save();
    return this.toPublic(d);
  }

  async deleteSchedule(shopId: string, id: string, by: Actor) {
    const d = this.get(shopId, id);
    d.installments = [];
    if (d.locked && d.lockReason === 'payment') {
      d.locked = false;
      d.lockReason = null;
      this.event(d, 'unlocked', { details: "jadval o'chirildi", by });
    }
    this.event(d, 'schedule_deleted', { by });
    await this.store.save();
    return this.toPublic(d);
  }

  async addInstallment(shopId: string, id: string, input: { dueDate: string; amount: number }, by: Actor) {
    const d = this.get(shopId, id);
    if (!isValidDate(input.dueDate)) throw new BadRequestException("Sana noto'g'ri");
    d.installments.push(this.newInstallment(input.dueDate, input.amount));
    this.event(d, 'schedule_edited', { details: `qo'shildi: ${formatDateUz(input.dueDate)}, ${formatSum(input.amount)} so'm`, by });
    this.checkSchedule(d);
    await this.store.save();
    return this.toPublic(d);
  }

  async updateInstallment(
    shopId: string,
    id: string,
    instId: string,
    input: { dueDate?: string; amount?: number },
    by: Actor,
  ) {
    const d = this.get(shopId, id);
    const inst = this.getInst(d, instId);
    const changes: string[] = [];
    if (input.dueDate !== undefined && input.dueDate !== inst.dueDate) {
      if (!isValidDate(input.dueDate)) throw new BadRequestException("Sana noto'g'ri");
      changes.push(`sana ${formatDateUz(inst.dueDate)} → ${formatDateUz(input.dueDate)}`);
      inst.dueDate = input.dueDate;
      inst.autoLockedAt = null;
    }
    if (input.amount !== undefined && input.amount !== inst.amount) {
      if (input.amount < inst.paidAmount) {
        throw new BadRequestException(`Summa to'langan summadan (${formatSum(inst.paidAmount)}) kam bo'lmasin`);
      }
      changes.push(`summa ${formatSum(inst.amount)} → ${formatSum(input.amount)}`);
      inst.amount = input.amount;
      inst.paidAt = inst.paidAmount >= inst.amount ? inst.paidAt ?? new Date().toISOString() : null;
    }
    if (changes.length) this.event(d, 'schedule_edited', { details: changes.join(', '), by });
    this.afterPaymentChange(d, by);
    await this.store.save();
    return this.toPublic(d);
  }

  async deleteInstallment(shopId: string, id: string, instId: string, by: Actor) {
    const d = this.get(shopId, id);
    const inst = this.getInst(d, instId);
    if (inst.paidAmount > 0) throw new BadRequestException("To'lov qabul qilingan oyni o'chirib bo'lmaydi");
    d.installments = d.installments.filter((i) => i.id !== instId);
    this.event(d, 'schedule_edited', { details: `o'chirildi: ${formatDateUz(inst.dueDate)}`, by });
    this.afterPaymentChange(d, by);
    await this.store.save();
    return this.toPublic(d);
  }

  /**
   * To'lov qabul qilish. Qisman bo'lishi mumkin.
   * Oyning qoldig'idan ko'p bo'lsa — ortig'i keyingi to'lanmagan oylarga o'tadi.
   */
  async recordPayment(shopId: string, id: string, instId: string, amount: number, by: Actor) {
    const d = this.get(shopId, id);
    const first = this.getInst(d, instId);
    if (!(amount > 0)) throw new BadRequestException("Summa 0 dan katta bo'lsin");
    const totalLeft = d.installments.reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
    if (amount > totalLeft) {
      throw new BadRequestException(`Summa umumiy qarzdan (${formatSum(totalLeft)} so'm) ko'p`);
    }

    const now = new Date().toISOString();
    const queue = [first, ...this.sorted(d).filter((i) => i.id !== first.id && i.paidAmount < i.amount)];
    let left = amount;
    const touched: string[] = [];
    for (const inst of queue) {
      if (left <= 0) break;
      const need = inst.amount - inst.paidAmount;
      if (need <= 0) continue;
      const pay = Math.min(need, left);
      inst.paidAmount += pay;
      inst.payments.push({ at: now, amount: pay, by });
      if (inst.paidAmount >= inst.amount) inst.paidAt = now;
      left -= pay;
      touched.push(`${formatDateUz(inst.dueDate)}: ${formatSum(pay)}`);
    }
    this.event(d, 'paid', { details: `${formatSum(amount)} so'm (${touched.join('; ')})`, by, amount });
    this.afterPaymentChange(d, by);
    await this.store.save();
    return this.toPublic(d);
  }

  /** Eski API: "To'landi" — qoldiqni to'liq to'lash; "Bekor qilish" — shu oy to'lovlarini o'chirish */
  async setPaid(shopId: string, id: string, instId: string, paid: boolean, by: Actor) {
    const d = this.get(shopId, id);
    const inst = this.getInst(d, instId);
    if (paid) {
      const rest = inst.amount - inst.paidAmount;
      if (rest <= 0) return this.toPublic(d);
      return this.recordPayment(shopId, id, instId, rest, by);
    }
    const cancelled = inst.paidAmount;
    inst.paidAmount = 0;
    inst.payments = [];
    inst.paidAt = null;
    inst.autoLockedAt = null; // muddati o'tgan bo'lsa, yana bloklanadi
    this.event(d, 'unpaid', { details: `${formatDateUz(inst.dueDate)}, ${formatSum(cancelled)} so'm bekor qilindi`, by, amount: -cancelled });
    this.checkSchedule(d);
    await this.store.save();
    return this.toPublic(d);
  }

  // ======================= Avtomatik bloklash =======================

  private async checkAllSchedules() {
    let changed = false;
    for (const d of this.store.data.devices) {
      if (this.checkSchedule(d)) changed = true;
    }
    if (changed) await this.store.save();
  }

  /** Qisman to'lov, tahrirlash va h.k.dan keyin: qarz qolmagan bo'lsa ochamiz, aks holda tekshiramiz */
  private afterPaymentChange(d: Device, by: Actor) {
    if (d.locked && d.lockReason === 'payment' && this.dueForLock(d).length === 0) {
      d.locked = false;
      d.lockReason = null;
      this.event(d, 'unlocked', { details: "to'lov qilindi", by });
    } else {
      this.checkSchedule(d);
    }
  }

  /**
   * Bloklash vaqti kelgan, to'lanmagan va hali shu sabab bilan bloklanmagan to'lov bo'lsa — bloklaydi.
   * Qaytaradi: o'zgarish bo'ldimi.
   */
  private checkSchedule(d: Device): boolean {
    if (d.locked || d.uninstallRequested) return false;
    const due = this.dueForLock(d).filter((i) => !i.autoLockedAt);
    if (due.length === 0) return false;

    const now = new Date().toISOString();
    for (const i of due) i.autoLockedAt = now;
    this.applyLock(d, this.paymentMessage(this.dueForLock(d)), 'payment', '');
    this.event(d, 'auto_locked', {
      details: `to'lov muddati o'tdi: ${due.map((i) => formatDateUz(i.dueDate)).join(', ')}`,
    });
    return true;
  }

  /** Bloklash vaqti: to'lov kuni 00:00 + imtiyoz kunlari */
  private lockTime(d: Device, i: Installment): number {
    const grace = this.shopOf(d)?.graceDays ?? 0;
    return dayStartMs(i.dueDate, this.tzOffset) + grace * DAY_MS;
  }

  /** Bloklash vaqti kelgan va to'liq to'lanmagan to'lovlar */
  private dueForLock(d: Device): Installment[] {
    const now = Date.now();
    return d.installments.filter((i) => i.paidAmount < i.amount && this.lockTime(d, i) <= now);
  }

  /** Agentga: internet bo'lmasa ham qachon o'zi bloklanishi kerak */
  private nextScheduledLock(d: Device) {
    if (d.locked) return null;
    const next = this.sorted(d).find((i) => i.paidAmount < i.amount && !i.autoLockedAt);
    if (!next) return null;
    const unpaidUpToNext = this.sorted(d).filter((i) => i.paidAmount < i.amount && i.dueDate <= next.dueDate);
    return {
      at: new Date(this.lockTime(d, next)).toISOString(),
      lockVersion: d.lockVersion + 1, // server ham aynan shu versiya bilan bloklaydi
      message: this.paymentMessage(unpaidUpToNext),
    };
  }

  /** Noutbukda chiqadigan eslatma: to'lov yaqin yoki muddati o'tgan, lekin hali bloklanmagan */
  private reminder(d: Device) {
    const shop = this.shopOf(d);
    const days = shop?.reminderDays ?? 3;
    if (days <= 0 || d.locked) return null;
    const now = Date.now();
    const next = this.sorted(d).find((i) => i.paidAmount < i.amount && !i.autoLockedAt);
    if (!next) return null;
    const dueStart = dayStartMs(next.dueDate, this.tzOffset);
    if (dueStart - now > days * DAY_MS) return null;
    const lockAt = this.lockTime(d, next);
    return {
      installmentId: next.id,
      dueDate: next.dueDate,
      dueDateText: formatDateUz(next.dueDate),
      amount: next.amount - next.paidAmount,
      amountText: formatSum(next.amount - next.paidAmount),
      lockAt: new Date(lockAt).toISOString(),
      daysLeft: Math.max(0, Math.ceil((lockAt - now) / DAY_MS)),
    };
  }

  private paymentMessage(items: Installment[]): string {
    const total = items.reduce((s, i) => s + (i.amount - i.paidAmount), 0);
    const dates = items.map((i) => formatDateUz(i.dueDate)).join(', ');
    return (
      `To'lov muddati o'tdi: ${dates}.\n` +
      `To'lanishi kerak: ${formatSum(total)} so'm.\n` +
      `To'lov qilinganidan so'ng noutbuk avtomatik ochiladi.`
    );
  }

  private applyLock(d: Device, message: string, reason: LockReason, by: Actor) {
    d.locked = true;
    d.lockReason = reason;
    d.lockVersion += 1;
    d.lockMessage = message.slice(0, 500);
    if (reason === 'manual') this.event(d, 'locked', { details: d.lockMessage, by });
  }

  // ======================= Yordamchilar =======================

  private event(d: Device, type: Parameters<StoreService['addEvent']>[0]['type'], extra: { details?: string; by?: string; amount?: number } = {}) {
    this.store.addEvent({ shopId: d.shopId, deviceId: d.id, deviceName: d.name, type, ...extra });
  }

  private newInstallment(dueDate: string, amount: number): Installment {
    return { id: randomUUID(), dueDate, amount, paidAmount: 0, payments: [], paidAt: null, autoLockedAt: null };
  }

  private sorted(d: Device): Installment[] {
    return [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  private shopOf(d: Device): Shop | undefined {
    return this.store.data.shops.find((s) => s.id === d.shopId);
  }

  /** Faqat shu do'konning qurilmasi — boshqa do'konniki "topilmadi" bo'ladi */
  private get(shopId: string, id: string): Device {
    const d = this.store.data.devices.find((x) => x.id === id && x.shopId === shopId);
    if (!d) throw new NotFoundException('Qurilma topilmadi');
    return d;
  }

  private getInst(d: Device, instId: string): Installment {
    const inst = d.installments.find((i) => i.id === instId);
    if (!inst) throw new NotFoundException("To'lov topilmadi");
    return inst;
  }

  private toPublic(d: Device): PublicDevice {
    const { tokenHash, offlineSecret, shopId, ...rest } = d;
    const online = !!d.lastSeenAt && Date.now() - Date.parse(d.lastSeenAt) < this.pollSeconds * 3 * 1000;
    return { ...rest, installments: this.sorted(d), online };
  }
}
