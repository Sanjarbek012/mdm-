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
var TelegramService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelegramService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const dates_1 = require("../common/dates");
const shops_service_1 = require("../shops/shops.service");
const store_service_1 = require("../store/store.service");
const DAY_MS = 86_400_000;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let TelegramService = TelegramService_1 = class TelegramService {
    store;
    shops;
    logger = new common_1.Logger(TelegramService_1.name);
    token;
    tzOffset;
    summaryHour;
    username = null;
    offset = 0;
    stopped = false;
    summaryTimer = null;
    lastSummaryDay = '';
    fetchFn = (...a) => fetch(...a);
    constructor(config, store, shops) {
        this.store = store;
        this.shops = shops;
        this.token = (config.get('TELEGRAM_BOT_TOKEN') || '').trim();
        this.tzOffset = config.get('TZ_OFFSET') || '+05:00';
        this.summaryHour = Number(config.get('TELEGRAM_SUMMARY_HOUR') ?? 9);
    }
    get enabled() {
        return !!this.token;
    }
    botUsername() {
        return this.username;
    }
    async onModuleInit() {
        if (!this.enabled)
            return;
        this.store.onEvent((e) => this.onEvent(e));
        try {
            const me = await this.api('getMe', {});
            this.username = me?.username ?? null;
            this.logger.log(`Telegram bot ulandi: @${this.username}`);
        }
        catch (err) {
            this.logger.error(`Telegram bot ishlamadi: ${err.message}`);
        }
        void this.pollLoop();
        this.summaryTimer = setInterval(() => this.maybeSendDailySummary().catch(() => undefined), 60_000);
    }
    onModuleDestroy() {
        this.stopped = true;
        if (this.summaryTimer)
            clearInterval(this.summaryTimer);
    }
    async pollLoop() {
        while (!this.stopped) {
            try {
                const updates = await this.api('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message'] });
                for (const u of updates ?? []) {
                    this.offset = u.update_id + 1;
                    await this.handleMessage(u.message);
                }
            }
            catch {
                await new Promise((r) => setTimeout(r, 5000));
            }
        }
    }
    async handleMessage(msg) {
        if (!msg?.chat || !msg.text)
            return;
        const chatId = String(msg.chat.id);
        const m = /^\/start(?:\s+(\S+))?/.exec(msg.text.trim());
        if (!m)
            return;
        const shop = m[1] ? this.shops.findByTelegramCode(m[1]) : undefined;
        if (!shop) {
            await this.send(chatId, "Ulash uchun do'kon panelidagi <b>Sozlamalar → Telegram'ni ulash</b> havolasini bosing.");
            return;
        }
        await this.shops.setTelegramChat(shop.id, chatId);
        await this.send(chatId, `✅ <b>${esc(shop.name)}</b> do'koni ulandi.\nNoutbuk bloklanganda, to'lov qabul qilinganda va har kuni ertalab qisqa hisobot shu yerga keladi.`);
    }
    onEvent(e) {
        const shop = this.store.data.shops.find((s) => s.id === e.shopId);
        if (!shop?.telegramChatId)
            return;
        const name = `<b>${esc(e.deviceName)}</b>`;
        const d = this.store.data.devices.find((x) => x.id === e.deviceId);
        const who = d?.customerName ? ` (${esc(d.customerName)}${d.customerPhone ? ', ' + esc(d.customerPhone) : ''})` : '';
        let text = null;
        switch (e.type) {
            case 'auto_locked':
                text = `🔒 ${name}${who} avtomatik bloklandi — ${esc(e.details ?? '')}`;
                break;
            case 'paid':
                text = `💰 ${name}${who}: ${esc(e.details ?? '')}${e.by ? ` — qabul qildi: ${esc(e.by)}` : ''}`;
                break;
            case 'unpaid':
                text = `↩️ ${name}: to'lov bekor qilindi — ${esc(e.details ?? '')}${e.by ? ` (${esc(e.by)})` : ''}`;
                break;
            case 'registered':
                text = `🆕 Yangi noutbuk ulandi: ${name}`;
                break;
            case 'unlocked_offline':
                text = `🔑 ${name} oflayn kod bilan ochildi`;
                break;
            case 'uninstalled':
                text = `🧹 ${name}: agent noutbukdan olib tashlandi`;
                break;
        }
        if (text)
            void this.send(shop.telegramChatId, text);
    }
    async maybeSendDailySummary(now = Date.now()) {
        const local = new Date(now + this.offsetMinutes() * 60_000);
        const today = local.toISOString().slice(0, 10);
        if (local.getUTCHours() < this.summaryHour || this.lastSummaryDay === today)
            return;
        this.lastSummaryDay = today;
        for (const shop of this.store.data.shops) {
            if (!shop.telegramChatId || !shop.active)
                continue;
            const text = this.dailySummaryText(shop.id, now);
            if (text)
                await this.send(shop.telegramChatId, text);
        }
    }
    dailySummaryText(shopId, now = Date.now()) {
        const devices = this.store.data.devices.filter((d) => d.shopId === shopId);
        const today = [];
        const tomorrow = [];
        let debtors = 0;
        let debt = 0;
        let locked = 0;
        for (const d of devices) {
            if (d.locked)
                locked++;
            let overdue = 0;
            for (const i of d.installments) {
                const left = i.amount - i.paidAmount;
                if (left <= 0)
                    continue;
                const start = (0, dates_1.dayStartMs)(i.dueDate, this.tzOffset);
                const line = `• ${esc(d.customerName || d.name)}${d.customerPhone ? ' ' + esc(d.customerPhone) : ''} — ${(0, dates_1.formatSum)(left)} so'm`;
                if (start <= now && now < start + DAY_MS)
                    today.push(line);
                else if (start > now && start <= now + DAY_MS)
                    tomorrow.push(line);
                if (start <= now)
                    overdue += left;
            }
            if (overdue > 0) {
                debtors++;
                debt += overdue;
            }
        }
        if (!today.length && !tomorrow.length && !debtors)
            return null;
        const local = new Date(now + this.offsetMinutes() * 60_000).toISOString().slice(0, 10);
        const parts = [`📋 <b>${(0, dates_1.formatDateUz)(local)}</b> — kunlik hisobot`];
        if (today.length)
            parts.push(`\n<b>Bugun to'lov kuni (${today.length}):</b>\n${today.join('\n')}`);
        if (tomorrow.length)
            parts.push(`\n<b>Ertaga (${tomorrow.length}):</b>\n${tomorrow.join('\n')}`);
        parts.push(`\nQarzdorlar: <b>${debtors}</b>, jami <b>${(0, dates_1.formatSum)(debt)} so'm</b>. Bloklangan: ${locked}.`);
        return parts.join('\n');
    }
    async send(chatId, text) {
        try {
            await this.api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true });
        }
        catch (err) {
            this.logger.warn(`Telegram xabar yuborilmadi: ${err.message}`);
        }
    }
    async api(method, body) {
        const res = await this.fetchFn(`https://api.telegram.org/bot${this.token}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(35_000),
        });
        const data = (await res.json());
        if (!data.ok)
            throw new Error(data.description || `HTTP ${res.status}`);
        return data.result;
    }
    offsetMinutes() {
        const m = /^([+-])(\d{2}):(\d{2})$/.exec(this.tzOffset);
        return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 300;
    }
};
exports.TelegramService = TelegramService;
exports.TelegramService = TelegramService = TelegramService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        store_service_1.StoreService,
        shops_service_1.ShopsService])
], TelegramService);
//# sourceMappingURL=telegram.service.js.map