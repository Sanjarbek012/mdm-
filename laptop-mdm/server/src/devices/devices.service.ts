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
import { Device, Installment, LockReason, PublicDevice } from '../store/types';

export const DEFAULT_LOCK_MESSAGE = 'Bu noutbuk administrator tomonidan bloklandi.';

export interface HeartbeatInput {
  hostname?: string;
  username?: string;
  agentVersion?: string;
  offlineUnlockedVersion?: number | null;
}

export interface ScheduleInput {
  startDate: string;
  months: number;
  amount: number;
}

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

  async register(input: { hostname: string; username?: string; agentVersion?: string }, ip: string | null) {
    const token = randomHex(32);
    const device: Device = {
      id: randomUUID(),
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
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      lastIp: ip,
    };
    this.store.data.devices.push(device);
    this.store.addEvent({ deviceId: device.id, deviceName: device.name, type: 'registered', details: ip ?? undefined });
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

    // Noutbuk oflayn kod bilan ochilgan bo'lsa, serverdagi holatni ham ochiq qilamiz
    if (device.locked && input.offlineUnlockedVersion === device.lockVersion) {
      device.locked = false;
      device.lockReason = null;
      this.store.addEvent({ deviceId: device.id, deviceName: device.name, type: 'unlocked_offline' });
    }

    // Javob berishdan oldin to'lov muddatini shu qurilma uchun tekshiramiz
    this.checkSchedule(device);
    await this.store.save();

    return {
      locked: device.locked,
      lockVersion: device.lockVersion,
      message: device.locked ? device.lockMessage : '',
      pollSeconds: this.pollSeconds,
      // Internet uzilib qolsa ham agent shu vaqtda o'zi bloklanadi
      scheduledLock: this.nextScheduledLock(device),
    };
  }

  // ======================= Admin: asosiy amallar =======================

  list(): PublicDevice[] {
    return this.store.data.devices.map((d) => this.toPublic(d));
  }

  events(limit = 100) {
    return this.store.data.events.slice(0, limit);
  }

  async lock(id: string, message?: string) {
    const d = this.get(id);
    this.applyLock(d, message?.trim() || DEFAULT_LOCK_MESSAGE, 'manual');
    await this.store.save();
    return this.toPublic(d);
  }

  async unlock(id: string) {
    const d = this.get(id);
    d.locked = false;
    d.lockReason = null;
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'unlocked' });
    await this.store.save();
    return this.toPublic(d);
  }

  async rename(id: string, name: string) {
    const d = this.get(id);
    const old = d.name;
    d.name = name.trim().slice(0, 100) || d.hostname;
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'renamed', details: `${old} → ${d.name}` });
    await this.store.save();
    return this.toPublic(d);
  }

  async remove(id: string) {
    const d = this.get(id);
    this.store.data.devices = this.store.data.devices.filter((x) => x.id !== id);
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'deleted' });
    await this.store.save();
  }

  async offlineCode(id: string, challenge: string) {
    const d = this.get(id);
    const parsed = parseChallenge(challenge);
    if (!parsed) {
      throw new BadRequestException("So'rov kodi noto'g'ri. Format: 3-123456");
    }
    const code = offlineUnlockCode(d.offlineSecret, parsed.lockVersion, parsed.digits);
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'offline_code', details: challenge.trim() });
    await this.store.save();
    return { code };
  }

  // ======================= Admin: mijoz va to'lovlar =======================

  async updateCustomer(id: string, input: { customerName?: string; customerPhone?: string }) {
    const d = this.get(id);
    if (input.customerName !== undefined) d.customerName = input.customerName.trim().slice(0, 100);
    if (input.customerPhone !== undefined) d.customerPhone = input.customerPhone.trim().slice(0, 30);
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'customer_updated', details: d.customerName });
    await this.store.save();
    return this.toPublic(d);
  }

  /** Yangi to'lov jadvali: startDate dan boshlab har oy shu sanada */
  async createSchedule(id: string, input: ScheduleInput) {
    const d = this.get(id);
    if (!isValidDate(input.startDate)) throw new BadRequestException("Sana noto'g'ri");
    if (d.installments.some((i) => i.paidAt)) {
      throw new BadRequestException(
        "Bu jadvalda to'langan oylar bor. Avval eski jadvalni o'chiring yoki yangi oylarni alohida qo'shing.",
      );
    }
    d.installments = Array.from({ length: input.months }, (_, n) => ({
      id: randomUUID(),
      dueDate: addMonths(input.startDate, n),
      amount: input.amount,
      paidAt: null,
      autoLockedAt: null,
    }));
    this.store.addEvent({
      deviceId: d.id,
      deviceName: d.name,
      type: 'schedule_created',
      details: `${input.months} oy × ${formatSum(input.amount)} so'm, ${formatDateUz(input.startDate)} dan`,
    });
    this.checkSchedule(d);
    await this.store.save();
    return this.toPublic(d);
  }

  async deleteSchedule(id: string) {
    const d = this.get(id);
    d.installments = [];
    if (d.locked && d.lockReason === 'payment') {
      d.locked = false;
      d.lockReason = null;
      this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'unlocked', details: "jadval o'chirildi" });
    }
    this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'schedule_deleted' });
    await this.store.save();
    return this.toPublic(d);
  }

  /** To'landi / to'lanmadi belgisi */
  async setPaid(id: string, installmentId: string, paid: boolean) {
    const d = this.get(id);
    const inst = d.installments.find((i) => i.id === installmentId);
    if (!inst) throw new NotFoundException("To'lov topilmadi");

    if (paid) {
      inst.paidAt = new Date().toISOString();
      this.store.addEvent({
        deviceId: d.id,
        deviceName: d.name,
        type: 'paid',
        details: `${formatDateUz(inst.dueDate)}, ${formatSum(inst.amount)} so'm`,
      });
      // To'lov sababli bloklangan va boshqa qarz qolmagan bo'lsa — avtomatik ochamiz
      if (d.locked && d.lockReason === 'payment' && this.overdue(d).length === 0) {
        d.locked = false;
        d.lockReason = null;
        this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'unlocked', details: "to'lov qilindi" });
      }
    } else {
      inst.paidAt = null;
      inst.autoLockedAt = null; // muddati o'tgan bo'lsa, yana bloklanadi
      this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'unpaid', details: formatDateUz(inst.dueDate) });
      this.checkSchedule(d);
    }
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

  /**
   * Muddati o'tgan, to'lanmagan va hali shu sabab bilan bloklanmagan to'lov bo'lsa — bloklaydi.
   * Qaytaradi: o'zgarish bo'ldimi.
   */
  private checkSchedule(d: Device): boolean {
    if (d.locked) return false;
    const due = this.overdue(d).filter((i) => !i.autoLockedAt);
    if (due.length === 0) return false;

    const now = new Date().toISOString();
    for (const i of due) i.autoLockedAt = now;
    this.applyLock(d, this.paymentMessage(this.overdue(d)), 'payment');
    this.store.addEvent({
      deviceId: d.id,
      deviceName: d.name,
      type: 'auto_locked',
      details: `to'lov muddati o'tdi: ${due.map((i) => formatDateUz(i.dueDate)).join(', ')}`,
    });
    return true;
  }

  /** Agentga: internet bo'lmasa ham qachon o'zi bloklanishi kerak */
  private nextScheduledLock(d: Device) {
    if (d.locked) return null;
    const next = d.installments
      .filter((i) => !i.paidAt && !i.autoLockedAt)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    if (!next) return null;
    const unpaidUpToNext = d.installments.filter((i) => !i.paidAt && i.dueDate <= next.dueDate);
    return {
      at: new Date(dayStartMs(next.dueDate, this.tzOffset)).toISOString(),
      lockVersion: d.lockVersion + 1, // server ham aynan shu versiya bilan bloklaydi
      message: this.paymentMessage(unpaidUpToNext),
    };
  }

  /** Muddati o'tgan va to'lanmagan to'lovlar */
  private overdue(d: Device): Installment[] {
    const now = Date.now();
    return d.installments.filter((i) => !i.paidAt && dayStartMs(i.dueDate, this.tzOffset) <= now);
  }

  private paymentMessage(items: Installment[]): string {
    const total = items.reduce((s, i) => s + i.amount, 0);
    const dates = items.map((i) => formatDateUz(i.dueDate)).join(', ');
    return (
      `To'lov muddati o'tdi: ${dates}.\n` +
      `To'lanishi kerak: ${formatSum(total)} so'm.\n` +
      `To'lov qilinganidan so'ng noutbuk avtomatik ochiladi.`
    );
  }

  private applyLock(d: Device, message: string, reason: LockReason) {
    d.locked = true;
    d.lockReason = reason;
    d.lockVersion += 1;
    d.lockMessage = message.slice(0, 500);
    if (reason === 'manual') {
      this.store.addEvent({ deviceId: d.id, deviceName: d.name, type: 'locked', details: d.lockMessage });
    }
  }

  // ======================= Yordamchilar =======================

  private get(id: string): Device {
    const d = this.store.data.devices.find((x) => x.id === id);
    if (!d) throw new NotFoundException('Qurilma topilmadi');
    return d;
  }

  private toPublic(d: Device): PublicDevice {
    const { tokenHash, offlineSecret, ...rest } = d;
    const online = !!d.lastSeenAt && Date.now() - Date.parse(d.lastSeenAt) < this.pollSeconds * 3 * 1000;
    return { ...rest, installments: [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate)), online };
  }
}
