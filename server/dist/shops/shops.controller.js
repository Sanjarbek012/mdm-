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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MeController = exports.AdminController = exports.ShopsController = void 0;
const common_1 = require("@nestjs/common");
const fs_1 = require("fs");
const guards_1 = require("../auth/guards");
const dto_1 = require("../devices/dto");
const store_service_1 = require("../store/store.service");
const telegram_service_1 = require("../telegram/telegram.service");
const shops_service_1 = require("./shops.service");
let ShopsController = class ShopsController {
    shops;
    constructor(shops) {
        this.shops = shops;
    }
    list() {
        return this.shops.list();
    }
    create(body) {
        return this.shops.create(body);
    }
    update(id, body) {
        return this.shops.update(id, body);
    }
    regenerateKey(id) {
        return this.shops.regenerateKey(id);
    }
    async remove(id) {
        await this.shops.remove(id);
    }
};
exports.ShopsController = ShopsController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ShopsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.CreateShopDto]),
    __metadata("design:returntype", void 0)
], ShopsController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, dto_1.UpdateShopDto]),
    __metadata("design:returntype", void 0)
], ShopsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/regenerate-key'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ShopsController.prototype, "regenerateKey", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ShopsController.prototype, "remove", null);
exports.ShopsController = ShopsController = __decorate([
    (0, common_1.Controller)('shops'),
    (0, common_1.UseGuards)(guards_1.SuperAdminGuard),
    __metadata("design:paramtypes", [shops_service_1.ShopsService])
], ShopsController);
let AdminController = class AdminController {
    store;
    constructor(store) {
        this.store = store;
    }
    backup(res) {
        const file = this.store.backupNow();
        const name = `mdm-zaxira-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sqlite`;
        res.download(file, name, () => (0, fs_1.rmSync)(file, { force: true }));
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Get)('backup'),
    __param(0, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "backup", null);
exports.AdminController = AdminController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, common_1.UseGuards)(guards_1.SuperAdminGuard),
    __metadata("design:paramtypes", [store_service_1.StoreService])
], AdminController);
let MeController = class MeController {
    shops;
    telegram;
    constructor(shops, telegram) {
        this.shops = shops;
        this.telegram = telegram;
    }
    me(req) {
        return { ...this.shops.me(req.shopId, req.staffId), telegramBot: this.telegram.botUsername() };
    }
    async changePassword(req, body) {
        await this.shops.changeOwnPassword(req.shopId, req.staffId, body.oldPassword, body.newPassword);
    }
    settings(req, body) {
        return this.shops.updateSettings(req.shopId, body);
    }
    staff(req) {
        return this.shops.listStaff(req.shopId);
    }
    addStaff(req, body) {
        return this.shops.addStaff(req.shopId, body);
    }
    updateStaff(req, staffId, body) {
        return this.shops.updateStaff(req.shopId, staffId, body);
    }
    removeStaff(req, staffId) {
        return this.shops.removeStaff(req.shopId, staffId);
    }
    async disconnectTelegram(req) {
        await this.shops.setTelegramChat(req.shopId, null);
    }
};
exports.MeController = MeController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "me", null);
__decorate([
    (0, common_1.Post)('password'),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ChangePasswordDto]),
    __metadata("design:returntype", Promise)
], MeController.prototype, "changePassword", null);
__decorate([
    (0, common_1.Patch)('settings'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.SettingsDto]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "settings", null);
__decorate([
    (0, common_1.Get)('staff'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "staff", null);
__decorate([
    (0, common_1.Post)('staff'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.StaffDto]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "addStaff", null);
__decorate([
    (0, common_1.Patch)('staff/:staffId'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('staffId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateStaffDto]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "updateStaff", null);
__decorate([
    (0, common_1.Delete)('staff/:staffId'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('staffId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "removeStaff", null);
__decorate([
    (0, common_1.Post)('telegram/disconnect'),
    (0, common_1.HttpCode)(204),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], MeController.prototype, "disconnectTelegram", null);
exports.MeController = MeController = __decorate([
    (0, common_1.Controller)('me'),
    (0, common_1.UseGuards)(guards_1.ShopGuard),
    __metadata("design:paramtypes", [shops_service_1.ShopsService,
        telegram_service_1.TelegramService])
], MeController);
//# sourceMappingURL=shops.controller.js.map