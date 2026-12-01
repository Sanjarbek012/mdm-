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
var DevicesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DevicesService = exports.DEFAULT_LOCK_MESSAGE = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const crypto_2 = require("../common/crypto");
const dates_1 = require("../common/dates");
const store_service_1 = require("../store/store.service");
exports.DEFAULT_LOCK_MESSAGE = 'Bu noutbuk administrator tomonidan bloklandi.';
const DAY_MS = 86_400_000;
let DevicesService = DevicesService_1 = class DevicesService {
    store;
    logger = new common_1.Logger(DevicesService_1.name);
    pollSeconds;
    tzOffset;
    timer = null;
    constructor(store, config) {
        this.store = store;
        this.pollSeconds = Math.max(5, Number(config.get('POLL_SECONDS') ?? 15));
        this.tzOffset = config.get('TZ_OFFSET') || '+05:00';
    }
    onModuleInit() {
        this.timer = setInterval(() => {
            this.checkAllSchedules().catch((e) => this.logger.error(e));
        }, 60_000);
        setTimeout(() => this.checkAllSchedules().catch((e) => this.logger.error(e)), 2_000);
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    async register(shopId, input, ip) {
        const token = (0, crypto_2.randomHex)(32);
        const device = {
            id: (0, crypto_1.randomUUID)(),
            shopId,
            name: input.hostname,
            hostname: input.hostname,
            username: input.username ?? '',
            agentVersion: input.agentVersion ?? '',
            tokenHash: (0, crypto_2.sha256)(token),
            offlineSecret: (0, crypto_2.randomHex)(32),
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
        return { deviceId: device.id, token, offlineSecret: device.offlineSecret, pollSeconds: this.pollSeconds };
    }
    findByToken(token) {
        const hash = (0, crypto_2.sha256)(token);
        return this.store.data.devices.find((d) => d.tokenHash === hash);
    }
    async heartbeat(device, input, ip) {
        device.lastSeenAt = new Date().toISOString();
        device.lastIp = ip;
        if (input.hostname)
            device.hostname = input.hostname.slice(0, 100);
        if (input.username !== undefined)
            device.username = input.username.slice(0, 100);
        if (input.agentVersion)
            device.agentVersion = input.agentVersion.slice(0, 30);
        if (input.uninstalling && device.uninstallRequested && !device.uninstalledAt) {
            device.uninstalledAt = new Date().toISOString();
            this.event(device, 'uninstalled');
        }
        const offlineV = input.offlineUnlockedVersion;
        if (device.locked && offlineV === device.lockVersion) {
            device.locked = false;
            device.lockReason = null;
            this.event(device, 'unlocked_offline');
        }
        else if (offlineV != null && offlineV > device.lockVersion) {
            device.lockVersion = offlineV;
            const now = new Date().toISOString();
            for (const i of this.dueForLock(device))
                if (!i.autoLockedAt)
                    i.autoLockedAt = now;
            this.event(device, 'unlocked_offline');
        }
        this.checkSchedule(device);
        await this.store.save();
        const shop = this.shopOf(device);
        return {
            locked: device.locked,
            lockVersion: device.lockVersion,
            message: device.locked ? device.lockMessage : '',
            pollSeconds: this.pollSeconds,
            scheduledLock: device.uninstallRequested ? null : this.nextScheduledLock(device),
            shopInfo: {
                name: shop?.name ?? '',
                contact: shop?.contactPhone ?? '',
                paymentInfo: shop?.paymentInfo ?? '',
            },
            reminder: device.uninstallRequested ? null : this.reminder(device),
            command: device.uninstallRequested ? 'uninstall' : null,
        };
    }
    list(shopId) {
        return this.store.data.devices.filter((d) => d.shopId === shopId).map((d) => this.toPublic(d));
    }
    events(shopId, limit = 100) {
        return this.store.data.events
            .filter((e) => e.shopId === shopId)
            .slice(0, limit)
            .map(({ shopId: _s, ...e }) => e);
    }
    async lock(shopId, id, message, by) {
        const d = this.get(shopId, id);
        this.applyLock(d, message?.trim() || exports.DEFAULT_LOCK_MESSAGE, 'manual', by);
        await this.store.save();
        return this.toPublic(d);
    }
    async unlock(shopId, id, by) {
        const d = this.get(shopId, id);
        d.locked = false;
        d.lockReason = null;
        this.event(d, 'unlocked', { by });
        await this.store.save();
        return this.toPublic(d);
    }
    async rename(shopId, id, name, by) {
        const d = this.get(shopId, id);
        const old = d.name;
        d.name = name.trim().slice(0, 100) || d.hostname;
        this.event(d, 'renamed', { details: `${old} → ${d.name}`, by });
        await this.store.save();
        return this.toPublic(d);
    }
    async remove(shopId, id, by) {
        const d = this.get(shopId, id);
        this.store.data.devices = this.store.data.devices.filter((x) => x.id !== id);
        this.event(d, 'deleted', { by });
        await this.store.save();
    }
    async offlineCode(shopId, id, challenge, by) {
        const d = this.get(shopId, id);
        const parsed = (0, crypto_2.parseChallenge)(challenge);
        if (!parsed) {
            throw new common_1.BadRequestException("So'rov kodi noto'g'ri. Format: 3-123456");
        }
        const code = (0, crypto_2.offlineUnlockCode)(d.offlineSecret, parsed.lockVersion, parsed.digits);
        this.event(d, 'offline_code', { details: challenge.trim(), by });
        await this.store.save();
        return { code };
    }
    async requestUninstall(shopId, id, cancel, by) {
        const d = this.get(shopId, id);
        if (cancel) {
            if (d.uninstalledAt)
                throw new common_1.BadRequestException("Agent allaqachon o'chirilgan");
            d.uninstallRequested = false;
        }
        else {
            d.uninstallRequested = true;
            d.locked = false;
            d.lockReason = null;
            this.event(d, 'uninstall_requested', { by });
        }
        await this.store.save();
        return this.toPublic(d);
    }
    async updateCustomer(shopId, id, input, by) {
        const d = this.get(shopId, id);
        if (input.customerName !== undefined)
            d.customerName = input.customerName.trim().slice(0, 100);
        if (input.customerPhone !== undefined)
            d.customerPhone = input.customerPhone.trim().slice(0, 30);
        this.event(d, 'customer_updated', { details: d.customerName, by });
        await this.store.save();
        return this.toPublic(d);
    }
    async createSchedule(shopId, id, input, by) {
        const d = this.get(shopId, id);
        if (!(0, dates_1.isValidDate)(input.startDate))
            throw new common_1.BadRequestException("Sana noto'g'ri");
        if (d.installments.some((i) => i.paidAmount > 0)) {
            throw new common_1.BadRequestException("Bu jadvalda to'langan oylar bor. Oylarni alohida tahrirlang yoki yangi oy qo'shing.");
        }
        d.installments = Array.from({ length: input.months }, (_, n) => this.newInstallment((0, dates_1.addMonths)(input.startDate, n), input.amount));
        this.event(d, 'schedule_created', {
            details: `${input.months} oy × ${(0, dates_1.formatSum)(input.amount)} so'm, ${(0, dates_1.formatDateUz)(input.startDate)} dan`,
            by,
        });
        this.checkSchedule(d);
        await this.store.save();
        return this.toPublic(d);
    }
    async deleteSchedule(shopId, id, by) {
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
    async addInstallment(shopId, id, input, by) {
        const d = this.get(shopId, id);
        if (!(0, dates_1.isValidDate)(input.dueDate))
            throw new common_1.BadRequestException("Sana noto'g'ri");
        d.installments.push(this.newInstallment(input.dueDate, input.amount));
        this.event(d, 'schedule_edited', { details: `qo'shildi: ${(0, dates_1.formatDateUz)(input.dueDate)}, ${(0, dates_1.formatSum)(input.amount)} so'm`, by });
        this.checkSchedule(d);
        await this.store.save();
        return this.toPublic(d);
    }
    async updateInstallment(shopId, id, instId, input, by) {
        const d = this.get(shopId, id);
        const inst = this.getInst(d, instId);
        const changes = [];
        if (input.dueDate !== undefined && input.dueDate !== inst.dueDate) {
            if (!(0, dates_1.isValidDate)(input.dueDate))
                throw new common_1.BadRequestException("Sana noto'g'ri");
            changes.push(`sana ${(0, dates_1.formatDateUz)(inst.dueDate)} → ${(0, dates_1.formatDateUz)(input.dueDate)}`);
            inst.dueDate = input.dueDate;
            inst.autoLockedAt = null;
        }
        if (input.amount !== undefined && input.amount !== inst.amount) {
            if (input.amount < inst.paidAmount) {
                throw new common_1.BadRequestException(`Summa to'langan summadan (${(0, dates_1.formatSum)(inst.paidAmount)}) kam bo'lmasin`);
            }
            changes.push(`summa ${(0, dates_1.formatSum)(inst.amount)} → ${(0, dates_1.formatSum)(input.amount)}`);
            inst.amount = input.amount;
            inst.paidAt = inst.paidAmount >= inst.amount ? inst.paidAt ?? new Date().toISOString() : null;
        }
        if (changes.length)
            this.event(d, 'schedule_edited', { details: changes.join(', '), by });
        this.afterPaymentChange(d, by);
        await this.store.save();
        return this.toPublic(d);
    }
    async deleteInstallment(shopId, id, instId, by) {
        const d = this.get(shopId, id);
        const inst = this.getInst(d, instId);
        if (inst.paidAmount > 0)
            throw new common_1.BadRequestException("To'lov qabul qilingan oyni o'chirib bo'lmaydi");
        d.installments = d.installments.filter((i) => i.id !== instId);
        this.event(d, 'schedule_edited', { details: `o'chirildi: ${(0, dates_1.formatDateUz)(inst.dueDate)}`, by });
        this.afterPaymentChange(d, by);
        await this.store.save();
        return this.toPublic(d);
    }
    async recordPayment(shopId, id, instId, amount, by) {
        const d = this.get(shopId, id);
        const first = this.getInst(d, instId);
        if (!(amount > 0))
            throw new common_1.BadRequestException("Summa 0 dan katta bo'lsin");
        const totalLeft = d.installments.reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
        if (amount > totalLeft) {
            throw new common_1.BadRequestException(`Summa umumiy qarzdan (${(0, dates_1.formatSum)(totalLeft)} so'm) ko'p`);
        }
        const now = new Date().toISOString();
        const queue = [first, ...this.sorted(d).filter((i) => i.id !== first.id && i.paidAmount < i.amount)];
        let left = amount;
        const touched = [];
        for (const inst of queue) {
            if (left <= 0)
                break;
            const need = inst.amount - inst.paidAmount;
            if (need <= 0)
                continue;
            const pay = Math.min(need, left);
            inst.paidAmount += pay;
            inst.payments.push({ at: now, amount: pay, by });
            if (inst.paidAmount >= inst.amount)
                inst.paidAt = now;
            left -= pay;
            touched.push(`${(0, dates_1.formatDateUz)(inst.dueDate)}: ${(0, dates_1.formatSum)(pay)}`);
        }
        this.event(d, 'paid', { details: `${(0, dates_1.formatSum)(amount)} so'm (${touched.join('; ')})`, by, amount });
        this.afterPaymentChange(d, by);
        await this.store.save();
        return this.toPublic(d);
    }
    async setPaid(shopId, id, instId, paid, by) {
        const d = this.get(shopId, id);
        const inst = this.getInst(d, instId);
        if (paid) {
            const rest = inst.amount - inst.paidAmount;
            if (rest <= 0)
                return this.toPublic(d);
            return this.recordPayment(shopId, id, instId, rest, by);
        }
        const cancelled = inst.paidAmount;
        inst.paidAmount = 0;
        inst.payments = [];
        inst.paidAt = null;
        inst.autoLockedAt = null;
        this.event(d, 'unpaid', { details: `${(0, dates_1.formatDateUz)(inst.dueDate)}, ${(0, dates_1.formatSum)(cancelled)} so'm bekor qilindi`, by, amount: -cancelled });
        this.checkSchedule(d);
        await this.store.save();
        return this.toPublic(d);
    }
    async checkAllSchedules() {
        let changed = false;
        for (const d of this.store.data.devices) {
            if (this.checkSchedule(d))
                changed = true;
        }
        if (changed)
            await this.store.save();
    }
    afterPaymentChange(d, by) {
        if (d.locked && d.lockReason === 'payment' && this.dueForLock(d).length === 0) {
            d.locked = false;
            d.lockReason = null;
            this.event(d, 'unlocked', { details: "to'lov qilindi", by });
        }
        else {
            this.checkSchedule(d);
        }
    }
    checkSchedule(d) {
        if (d.locked || d.uninstallRequested)
            return false;
        const due = this.dueForLock(d).filter((i) => !i.autoLockedAt);
        if (due.length === 0)
            return false;
        const now = new Date().toISOString();
        for (const i of due)
            i.autoLockedAt = now;
        this.applyLock(d, this.paymentMessage(this.dueForLock(d)), 'payment', '');
        this.event(d, 'auto_locked', {
            details: `to'lov muddati o'tdi: ${due.map((i) => (0, dates_1.formatDateUz)(i.dueDate)).join(', ')}`,
        });
        return true;
    }
    lockTime(d, i) {
        const grace = this.shopOf(d)?.graceDays ?? 0;
        return (0, dates_1.dayStartMs)(i.dueDate, this.tzOffset) + grace * DAY_MS;
    }
    dueForLock(d) {
        const now = Date.now();
        return d.installments.filter((i) => i.paidAmount < i.amount && this.lockTime(d, i) <= now);
    }
    nextScheduledLock(d) {
        if (d.locked)
            return null;
        const next = this.sorted(d).find((i) => i.paidAmount < i.amount && !i.autoLockedAt);
        if (!next)
            return null;
        const unpaidUpToNext = this.sorted(d).filter((i) => i.paidAmount < i.amount && i.dueDate <= next.dueDate);
        return {
            at: new Date(this.lockTime(d, next)).toISOString(),
            lockVersion: d.lockVersion + 1,
            message: this.paymentMessage(unpaidUpToNext),
        };
    }
    reminder(d) {
        const shop = this.shopOf(d);
        const days = shop?.reminderDays ?? 3;
        if (days <= 0 || d.locked)
            return null;
        const now = Date.now();
        const next = this.sorted(d).find((i) => i.paidAmount < i.amount && !i.autoLockedAt);
        if (!next)
            return null;
        const dueStart = (0, dates_1.dayStartMs)(next.dueDate, this.tzOffset);
        if (dueStart - now > days * DAY_MS)
            return null;
        const lockAt = this.lockTime(d, next);
        return {
            installmentId: next.id,
            dueDate: next.dueDate,
            dueDateText: (0, dates_1.formatDateUz)(next.dueDate),
            amount: next.amount - next.paidAmount,
            amountText: (0, dates_1.formatSum)(next.amount - next.paidAmount),
            lockAt: new Date(lockAt).toISOString(),
            daysLeft: Math.max(0, Math.ceil((lockAt - now) / DAY_MS)),
        };
    }
    paymentMessage(items) {
        const total = items.reduce((s, i) => s + (i.amount - i.paidAmount), 0);
        const dates = items.map((i) => (0, dates_1.formatDateUz)(i.dueDate)).join(', ');
        return (`To'lov muddati o'tdi: ${dates}.\n` +
            `To'lanishi kerak: ${(0, dates_1.formatSum)(total)} so'm.\n` +
            `To'lov qilinganidan so'ng noutbuk avtomatik ochiladi.`);
    }
    applyLock(d, message, reason, by) {
        d.locked = true;
        d.lockReason = reason;
        d.lockVersion += 1;
        d.lockMessage = message.slice(0, 500);
        if (reason === 'manual')
            this.event(d, 'locked', { details: d.lockMessage, by });
    }
    event(d, type, extra = {}) {
        this.store.addEvent({ shopId: d.shopId, deviceId: d.id, deviceName: d.name, type, ...extra });
    }
    newInstallment(dueDate, amount) {
        return { id: (0, crypto_1.randomUUID)(), dueDate, amount, paidAmount: 0, payments: [], paidAt: null, autoLockedAt: null };
    }
    sorted(d) {
        return [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    }
    shopOf(d) {
        return this.store.data.shops.find((s) => s.id === d.shopId);
    }
    get(shopId, id) {
        const d = this.store.data.devices.find((x) => x.id === id && x.shopId === shopId);
        if (!d)
            throw new common_1.NotFoundException('Qurilma topilmadi');
        return d;
    }
    getInst(d, instId) {
        const inst = d.installments.find((i) => i.id === instId);
        if (!inst)
            throw new common_1.NotFoundException("To'lov topilmadi");
        return inst;
    }
    toPublic(d) {
        const { tokenHash, offlineSecret, shopId, ...rest } = d;
        const online = !!d.lastSeenAt && Date.now() - Date.parse(d.lastSeenAt) < this.pollSeconds * 3 * 1000;
        return { ...rest, installments: this.sorted(d), online };
    }
};
exports.DevicesService = DevicesService;
exports.DevicesService = DevicesService = DevicesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [store_service_1.StoreService,
        config_1.ConfigService])
], DevicesService);
//# sourceMappingURL=devices.service.js.map