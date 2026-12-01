import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addMonths, dayStartMs, formatDateUz } from '../common/dates';
import { StoreService } from '../store/store.service';
import { Device } from '../store/types';

const DAY_MS = 86_400_000;

@Injectable()
export class ReportsService {
  private readonly tzOffset: string;

  constructor(
    private readonly store: StoreService,
    config: ConfigService,
  ) {
    this.tzOffset = config.get<string>('TZ_OFFSET') || '+05:00';
  }

  /** Oylik hisobot: tushum, kutilgan to'lovlar, qarzdorlar, yaqin to'lovlar */
  summary(shopId: string, month: string) {
    const { fromIso, toIso, monthStart, monthEnd } = this.monthRange(month);
    const devices = this.devices(shopId);
    const now = Date.now();

    // Tushum — hodisalar tarixidan (bazada cheksiz saqlanadi)
    const payEvents = this.store.queryEvents(shopId, fromIso, toIso, ['paid', 'unpaid']);
    const collected = payEvents.reduce((s, e) => s + (e.amount ?? 0), 0);
    const byStaff = new Map<string, number>();
    for (const e of payEvents) byStaff.set(e.by || '—', (byStaff.get(e.by || '—') ?? 0) + (e.amount ?? 0));

    // Shu oyda to'lanishi kerak bo'lganlar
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

    // Umumiy qoldiq va qarzdorlar
    let outstanding = 0;
    let overdueTotal = 0;
    const debtors: {
      deviceId: string; name: string; customerName: string; customerPhone: string;
      overdue: number; since: string; sinceText: string; locked: boolean;
    }[] = [];
    const upcoming: { deviceId: string; name: string; customerName: string; customerPhone: string; dueDate: string; dueDateText: string; amount: number }[] = [];

    for (const d of devices) {
      let overdue = 0;
      let since = '';
      for (const i of [...d.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
        const left = i.amount - i.paidAmount;
        if (left <= 0) continue;
        outstanding += left;
        const due = dayStartMs(i.dueDate, this.tzOffset);
        if (due <= now) {
          overdue += left;
          since = since || i.dueDate;
        } else if (due - now <= 7 * DAY_MS) {
          upcoming.push({
            deviceId: d.id, name: d.name, customerName: d.customerName, customerPhone: d.customerPhone,
            dueDate: i.dueDate, dueDateText: formatDateUz(i.dueDate), amount: left,
          });
        }
      }
      if (overdue > 0) {
        overdueTotal += overdue;
        debtors.push({
          deviceId: d.id, name: d.name, customerName: d.customerName, customerPhone: d.customerPhone,
          overdue, since, sinceText: formatDateUz(since), locked: d.locked,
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

  /** Oy bo'yicha qabul qilingan to'lovlar (Excel uchun) */
  paymentsCsv(shopId: string, month: string): string {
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

  /** Barcha noutbuklar va ularning to'lov holati (Excel uchun) */
  devicesCsv(shopId: string): string {
    const now = Date.now();
    const rows = this.devices(shopId).map((d) => {
      const total = d.installments.reduce((s, i) => s + i.amount, 0);
      const paid = d.installments.reduce((s, i) => s + i.paidAmount, 0);
      const overdue = d.installments
        .filter((i) => dayStartMs(i.dueDate, this.tzOffset) <= now)
        .reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
      const next = [...d.installments]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .find((i) => i.paidAmount < i.amount && dayStartMs(i.dueDate, this.tzOffset) > now);
      return [
        d.name, d.hostname, d.customerName, d.customerPhone,
        d.locked ? 'Bloklangan' : 'Ochiq',
        String(total), String(paid), String(total - paid), String(overdue),
        next ? next.dueDate : '',
        d.lastSeenAt ? this.localDateTime(d.lastSeenAt) : '',
      ];
    });
    return this.csv(
      ['Noutbuk', 'Kompyuter', 'Mijoz', 'Telefon', 'Holat', 'Jami', "To'langan", 'Qolgan', "Muddati o'tgan", "Keyingi to'lov", 'Oxirgi aloqa'],
      rows,
    );
  }

  // ---------- Yordamchilar ----------

  private devices(shopId: string): Device[] {
    return this.store.data.devices.filter((d) => d.shopId === shopId);
  }

  private monthRange(month: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Oy YYYY-MM formatida bo\'lsin');
    const monthStart = `${month}-01`;
    const monthEnd = addMonths(monthStart, 1);
    return {
      monthStart,
      monthEnd,
      fromIso: new Date(dayStartMs(monthStart, this.tzOffset)).toISOString(),
      toIso: new Date(dayStartMs(monthEnd, this.tzOffset)).toISOString(),
    };
  }

  /** ISO vaqtni mahalliy "YYYY-MM-DD HH:MM" ko'rinishga */
  private localDateTime(iso: string): string {
    const m = /^([+-])(\d{2}):(\d{2})$/.exec(this.tzOffset);
    const offsetMin = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 300;
    return new Date(Date.parse(iso) + offsetMin * 60_000).toISOString().slice(0, 16).replace('T', ' ');
  }

  /** Excel (rus/o'zbek sozlamalari) uchun: ";" ajratgich, UTF-8 BOM */
  private csv(header: string[], rows: string[][]): string {
    const esc = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n') + '\r\n';
  }
}
