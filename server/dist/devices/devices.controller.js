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
exports.EventsController = exports.DevicesController = void 0;
const common_1 = require("@nestjs/common");
const guards_1 = require("../auth/guards");
const devices_service_1 = require("./devices.service");
const dto_1 = require("./dto");
const Id = () => (0, common_1.Param)('id', common_1.ParseUUIDPipe);
const InstId = () => (0, common_1.Param)('instId', common_1.ParseUUIDPipe);
let DevicesController = class DevicesController {
    devices;
    constructor(devices) {
        this.devices = devices;
    }
    list(req) {
        return this.devices.list(req.shopId);
    }
    lock(req, id, body) {
        return this.devices.lock(req.shopId, id, body.message, req.actor);
    }
    unlock(req, id) {
        return this.devices.unlock(req.shopId, id, req.actor);
    }
    rename(req, id, body) {
        return this.devices.rename(req.shopId, id, body.name, req.actor);
    }
    offlineCode(req, id, body) {
        return this.devices.offlineCode(req.shopId, id, body.challenge, req.actor);
    }
    async remove(req, id) {
        await this.devices.remove(req.shopId, id, req.actor);
    }
    uninstall(req, id, body) {
        return this.devices.requestUninstall(req.shopId, id, !!body.cancel, req.actor);
    }
    createSchedule(req, id, body) {
        return this.devices.createSchedule(req.shopId, id, body, req.actor);
    }
    deleteSchedule(req, id) {
        return this.devices.deleteSchedule(req.shopId, id, req.actor);
    }
    addInstallment(req, id, body) {
        return this.devices.addInstallment(req.shopId, id, body, req.actor);
    }
    updateInstallment(req, id, instId, body) {
        return this.devices.updateInstallment(req.shopId, id, instId, body, req.actor);
    }
    deleteInstallment(req, id, instId) {
        return this.devices.deleteInstallment(req.shopId, id, instId, req.actor);
    }
    cancelPayment(req, id, instId) {
        return this.devices.setPaid(req.shopId, id, instId, false, req.actor);
    }
    customer(req, id, body) {
        return this.devices.updateCustomer(req.shopId, id, body, req.actor);
    }
    pay(req, id, instId, body) {
        return this.devices.recordPayment(req.shopId, id, instId, body.amount, req.actor);
    }
    payFull(req, id, instId) {
        return this.devices.setPaid(req.shopId, id, instId, true, req.actor);
    }
};
exports.DevicesController = DevicesController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(':id/lock'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.LockDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "lock", null);
__decorate([
    (0, common_1.Post)(':id/unlock'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "unlock", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.RenameDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "rename", null);
__decorate([
    (0, common_1.Post)(':id/offline-code'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.OfflineCodeDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "offlineCode", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.HttpCode)(204),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DevicesController.prototype, "remove", null);
__decorate([
    (0, common_1.Post)(':id/uninstall'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UninstallDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "uninstall", null);
__decorate([
    (0, common_1.Put)(':id/schedule'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.ScheduleDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "createSchedule", null);
__decorate([
    (0, common_1.Delete)(':id/schedule'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "deleteSchedule", null);
__decorate([
    (0, common_1.Post)(':id/installments'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.InstallmentDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "addInstallment", null);
__decorate([
    (0, common_1.Patch)(':id/installments/:instId'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, InstId()),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, dto_1.UpdateInstallmentDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "updateInstallment", null);
__decorate([
    (0, common_1.Delete)(':id/installments/:instId'),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, InstId()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "deleteInstallment", null);
__decorate([
    (0, common_1.Post)(':id/installments/:instId/cancel'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.OwnerGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, InstId()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "cancelPayment", null);
__decorate([
    (0, common_1.Patch)(':id/customer'),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.CustomerDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "customer", null);
__decorate([
    (0, common_1.Post)(':id/installments/:instId/payments'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, InstId()),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, dto_1.PaymentDto]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "pay", null);
__decorate([
    (0, common_1.Post)(':id/installments/:instId/pay-full'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, Id()),
    __param(2, InstId()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], DevicesController.prototype, "payFull", null);
exports.DevicesController = DevicesController = __decorate([
    (0, common_1.Controller)('devices'),
    (0, common_1.UseGuards)(guards_1.ShopGuard),
    __metadata("design:paramtypes", [devices_service_1.DevicesService])
], DevicesController);
let EventsController = class EventsController {
    devices;
    constructor(devices) {
        this.devices = devices;
    }
    events(req) {
        return this.devices.events(req.shopId, 100);
    }
};
exports.EventsController = EventsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], EventsController.prototype, "events", null);
exports.EventsController = EventsController = __decorate([
    (0, common_1.Controller)('events'),
    (0, common_1.UseGuards)(guards_1.ShopGuard),
    __metadata("design:paramtypes", [devices_service_1.DevicesService])
], EventsController);
//# sourceMappingURL=devices.controller.js.map