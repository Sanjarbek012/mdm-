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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const dates_1 = require("../common/dates");
const store_service_1 = require("../store/store.service");
const DAY_MS = 86_400_000;
let ReportsService = class ReportsService {
    store;
    tzOffset;
    constructor(store, config) {
        this.store = store;
        this.tzOffset = config.get('TZ_OFFSET') || '+05:00';
    }
    summary(shopId, month) {
        const { fromIso, toIso, monthStart, monthEnd } = this.monthRange(month);
        const devices = this.devices(shopId);
        const now = Date.now();
        const payEvents = this.store.queryEvents(shopId, fromIso, toIso, ['paid', 'unpaid']);
        const collected = payEvents.reduce((s, e) => s + (e.amount ?? 0), 0);
        const byStaff = new Map();
        for (const e of payEvents)
            byStaff.set(e.by || '—', (byStaff.get(e.by || '—') ?? 0) + (e.amount ?? 0));
        let expected = 0;
        let expectedPaid = 0;
        for (const d of devices) {
            for (const i of d.installments) {
                if (i.dueDate >= monthStart && i.dueDate < monthEnd) {
                    expected += i.amount;
                    expectedPaid += i.paidAmount;
                }
            }
        }
        let outstanding = 0;
        let overdueTotal = 0;
        const debtors = [];
        const upcoming = [];
        for (const d of devices) {
            let overdue = 0;
            let since = '';
            for (const i of [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
                const left = i.amount - i.paidAmount;
                if (left <= 0)
                    continue;
                outstanding += left;
                const due = (0, dates_1.dayStartMs)(i.dueDate, this.tzOffset);
                if (due <= now) {
                    overdue += left;
                    since = since || i.dueDate;
                }
                else if (due - now <= 7 * DAY_MS) {
                    upcoming.push({
                        deviceId: d.id, name: d.name, customerName: d.customerName, customerPhone: d.customerPhone,
                        dueDate: i.dueDate, dueDateText: (0, dates_1.formatDateUz)(i.dueDate), amount: left,
                    });
                }
            }
            if (overdue > 0) {
                overdueTotal += overdue;
                debtors.push({
                    deviceId: d.id, name: d.name, customerName: d.customerName, customerPhone: d.customerPhone,
                    overdue, since, sinceText: (0, dates_1.formatDateUz)(since), locked: d.locked,
                });
            }
        }
        debtors.sort((a, b) => b.overdue - a.overdue);
        upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        return {
            month,
            collected,
            collectedByStaff: [...byStaff.entries()].map(([by, amount]) => ({ by, amount })),
            paymentsCount: payEvents.filter((e) => e.type === 'paid').length,
            expected,
            expectedPaid,
            outstanding,
            overdueTotal,
            debtors,
            upcoming,
            devices: {
                total: devices.length,
                locked: devices.filter((d) => d.locked).length,
                withSchedule: devices.filter((d) => d.installments.length > 0).length,
                fullyPaid: devices.filter((d) => d.installments.length > 0 && d.installments.every((i) => i.paidAmount >= i.amount)).length,
            },
        };
    }
    paymentsCsv(shopId, month) {
        const { fromIso, toIso } = this.monthRange(month);
        const rows = this.store.queryEvents(shopId, fromIso, toIso, ['paid', 'unpaid']).map((e) => [
            this.localDateTime(e.at),
            e.deviceName,
            this.devices(shopId).find((d) => d.id === e.deviceId)?.customerName ?? '',
            e.type === 'paid' ? "To'lov" : 'Bekor qilindi',
            String(e.amount ?? 0),
            e.by ?? '',
            e.details ?? '',
        ]);
        return this.csv(['Sana', 'Noutbuk', 'Mijoz', 'Turi', "Summa (so'm)", 'Kim qabul qildi', 'Izoh'], rows);
    }
    devicesCsv(shopId) {
        const now = Date.now();
        const rows = this.devices(shopId).map((d) => {
            const total = d.installments.reduce((s, i) => s + i.amount, 0);
            const paid = d.installments.reduce((s, i) => s + i.paidAmount, 0);
            const overdue = d.installments
                .filter((i) => (0, dates_1.dayStartMs)(i.dueDate, this.tzOffset) <= now)
                .reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
            const next = [...d.installments]
                .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                .find((i) => i.paidAmount < i.amount && (0, dates_1.dayStartMs)(i.dueDate, this.tzOffset) > now);
            return [
                d.name, d.hostname, d.customerName, d.customerPhone,
                d.locked ? 'Bloklangan' : 'Ochiq',
                String(total), String(paid), String(total - paid), String(overdue),
                next ? next.dueDate : '',
                d.lastSeenAt ? this.localDateTime(d.lastSeenAt) : '',
            ];
        });
        return this.csv(['Noutbuk', 'Kompyuter', 'Mijoz', 'Telefon', 'Holat', 'Jami', "To'langan", 'Qolgan', "Muddati o'tgan", "Keyingi to'lov", 'Oxirgi aloqa'], rows);
    }
    devices(shopId) {
        return this.store.data.devices.filter((d) => d.shopId === shopId);
    }
    monthRange(month) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
            throw new common_1.BadRequestException('Oy YYYY-MM formatida bo\'lsin');
        const monthStart = `${month}-01`;
        const monthEnd = (0, dates_1.addMonths)(monthStart, 1);
        return {
            monthStart,
            monthEnd,
            fromIso: new Date((0, dates_1.dayStartMs)(monthStart, this.tzOffset)).toISOString(),
            toIso: new Date((0, dates_1.dayStartMs)(monthEnd, this.tzOffset)).toISOString(),
        };
    }
    localDateTime(iso) {
        const m = /^([+-])(\d{2}):(\d{2})$/.exec(this.tzOffset);
        const offsetMin = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 300;
        return new Date(Date.parse(iso) + offsetMin * 60_000).toISOString().slice(0, 16).replace('T', ' ');
    }
    csv(header, rows) {
        const esc = (v) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
        return '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n') + '\r\n';
    }
};
exports.ReportsService = ReportsService;
exports.ReportsService = ReportsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [store_service_1.StoreService,
        config_1.ConfigService])
], ReportsService);
//# sourceMappingURL=reports.service.js.map