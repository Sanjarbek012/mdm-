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
exports.ShopsService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const crypto_2 = require("../common/crypto");
const store_service_1 = require("../store/store.service");
let ShopsService = class ShopsService {
    store;
    config;
    constructor(store, config) {
        this.store = store;
        this.config = config;
    }
    authenticate(username, password) {
        const adminUser = this.config.getOrThrow('ADMIN_USERNAME');
        const adminHash = this.config.getOrThrow('ADMIN_PASSWORD_HASH');
        const lower = username.toLowerCase();
        if (lower === adminUser.toLowerCase()) {
            return (0, crypto_2.verifyPassword)(password, adminHash) ? { role: 'superadmin' } : null;
        }
        const owner = this.store.data.shops.find((s) => s.username.toLowerCase() === lower);
        if (owner) {
            if (!(0, crypto_2.verifyPassword)(password, owner.passwordHash))
                return null;
            return owner.active ? { role: 'shop', shop: owner, staff: null } : { role: 'disabled' };
        }
        for (const shop of this.store.data.shops) {
            const staff = shop.staff.find((x) => x.username.toLowerCase() === lower);
            if (!staff)
                continue;
            if (!(0, crypto_2.verifyPassword)(password, staff.passwordHash))
                return null;
            if (!shop.active || !staff.active)
                return { role: 'disabled' };
            return { role: 'shop', shop, staff };
        }
        (0, crypto_2.verifyPassword)(password, adminHash);
        return null;
    }
    isActive(shopId, staffId) {
        const shop = this.store.data.shops.find((s) => s.id === shopId && s.active);
        if (!shop)
            return false;
        if (!staffId)
            return true;
        return shop.staff.some((x) => x.id === staffId && x.active);
    }
    actorName(shopId, staffId) {
        const shop = this.get(shopId);
        if (!staffId)
            return shop.username;
        return shop.staff.find((x) => x.id === staffId)?.username ?? '?';
    }
    findShopByEnrollKey(key) {
        return this.store.data.shops.find((s) => s.active && (0, crypto_2.safeEqual)(s.enrollKey, key));
    }
    list() {
        return this.store.data.shops.map((s) => this.toPublic(s));
    }
    async create(input) {
        const username = input.username.trim();
        this.assertUsernameFree(username);
        const shop = this.store.newShop({
            name: input.name.trim(),
            username,
            passwordHash: (0, crypto_2.hashPassword)(input.password),
            enrollKey: (0, crypto_2.randomHex)(16),
        });
        this.store.data.shops.push(shop);
        await this.store.save();
        return this.toPublic(shop);
    }
    async update(id, input) {
        const shop = this.get(id);
        if (input.name !== undefined)
            shop.name = input.name.trim();
        if (input.username !== undefined && input.username.trim().toLowerCase() !== shop.username.toLowerCase()) {
            this.assertUsernameFree(input.username.trim());
            shop.username = input.username.trim();
        }
        if (input.password)
            shop.passwordHash = (0, crypto_2.hashPassword)(input.password);
        if (input.active !== undefined)
            shop.active = input.active;
        await this.store.save();
        return this.toPublic(shop);
    }
    async regenerateKey(id) {
        const shop = this.get(id);
        shop.enrollKey = (0, crypto_2.randomHex)(16);
        await this.store.save();
        return { enrollKey: shop.enrollKey };
    }
    async remove(id) {
        const shop = this.get(id);
        if (this.store.data.devices.some((d) => d.shopId === shop.id)) {
            throw new common_1.BadRequestException("Bu do'konda noutbuklar bor. Avval ularni o'chiring yoki do'konni faolsizlantiring.");
        }
        this.store.data.shops = this.store.data.shops.filter((s) => s.id !== id);
        this.store.data.events = this.store.data.events.filter((e) => e.shopId !== id);
        await this.store.save();
    }
    me(shopId, staffId) {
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
    settingsOf(s) {
        return {
            contactPhone: s.contactPhone,
            paymentInfo: s.paymentInfo,
            graceDays: s.graceDays,
            reminderDays: s.reminderDays,
        };
    }
    async updateSettings(shopId, input) {
        const s = this.get(shopId);
        if (input.contactPhone !== undefined)
            s.contactPhone = input.contactPhone.trim().slice(0, 100);
        if (input.paymentInfo !== undefined)
            s.paymentInfo = input.paymentInfo.trim().slice(0, 300);
        if (input.graceDays !== undefined)
            s.graceDays = Math.max(0, Math.min(30, Math.floor(input.graceDays)));
        if (input.reminderDays !== undefined)
            s.reminderDays = Math.max(0, Math.min(14, Math.floor(input.reminderDays)));
        await this.store.save();
        return this.settingsOf(s);
    }
    async changeOwnPassword(shopId, staffId, oldPassword, newPassword) {
        const s = this.get(shopId);
        const target = staffId ? s.staff.find((x) => x.id === staffId) : s;
        if (!target)
            throw new common_1.NotFoundException();
        if (!(0, crypto_2.verifyPassword)(oldPassword, target.passwordHash))
            throw new common_1.BadRequestException("Eski parol noto'g'ri");
        target.passwordHash = (0, crypto_2.hashPassword)(newPassword);
        await this.store.save();
    }
    listStaff(shopId) {
        return this.get(shopId).staff.map(({ passwordHash, ...x }) => x);
    }
    async addStaff(shopId, input) {
        const shop = this.get(shopId);
        const username = input.username.trim();
        this.assertUsernameFree(username);
        const staff = {
            id: (0, crypto_1.randomUUID)(),
            name: input.name.trim(),
            username,
            passwordHash: (0, crypto_2.hashPassword)(input.password),
            active: true,
            createdAt: new Date().toISOString(),
        };
        shop.staff.push(staff);
        await this.store.save();
        return this.listStaff(shopId);
    }
    async updateStaff(shopId, staffId, input) {
        const shop = this.get(shopId);
        const staff = shop.staff.find((x) => x.id === staffId);
        if (!staff)
            throw new common_1.NotFoundException('Sotuvchi topilmadi');
        if (input.name !== undefined)
            staff.name = input.name.trim();
        if (input.password)
            staff.passwordHash = (0, crypto_2.hashPassword)(input.password);
        if (input.active !== undefined)
            staff.active = input.active;
        await this.store.save();
        return this.listStaff(shopId);
    }
    async removeStaff(shopId, staffId) {
        const shop = this.get(shopId);
        shop.staff = shop.staff.filter((x) => x.id !== staffId);
        await this.store.save();
        return this.listStaff(shopId);
    }
    findByTelegramCode(code) {
        return this.store.data.shops.find((s) => s.telegramLinkCode === code);
    }
    async setTelegramChat(shopId, chatId) {
        const s = this.get(shopId);
        s.telegramChatId = chatId;
        if (!chatId)
            s.telegramLinkCode = (0, crypto_2.randomHex)(8);
        await this.store.save();
    }
    assertUsernameFree(username) {
        const adminUser = this.config.getOrThrow('ADMIN_USERNAME');
        const lower = username.toLowerCase();
        const taken = lower === adminUser.toLowerCase() ||
            this.store.data.shops.some((s) => s.username.toLowerCase() === lower || s.staff.some((x) => x.username.toLowerCase() === lower));
        if (taken)
            throw new common_1.ConflictException('Bu login band');
    }
    get(id) {
        const s = this.store.data.shops.find((x) => x.id === id);
        if (!s)
            throw new common_1.NotFoundException("Do'kon topilmadi");
        return s;
    }
    toPublic(s) {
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
};
exports.ShopsService = ShopsService;
exports.ShopsService = ShopsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [store_service_1.StoreService,
        config_1.ConfigService])
], ShopsService);
//# sourceMappingURL=shops.service.js.map