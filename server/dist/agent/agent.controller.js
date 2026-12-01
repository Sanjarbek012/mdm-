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
exports.InstallerController = exports.AgentController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const guards_1 = require("../auth/guards");
const devices_service_1 = require("../devices/devices.service");
const dto_1 = require("../devices/dto");
const shops_service_1 = require("../shops/shops.service");
const updates_service_1 = require("./updates.service");
let AgentController = class AgentController {
    devices;
    shops;
    updates;
    constructor(devices, shops, updates) {
        this.devices = devices;
        this.shops = shops;
        this.updates = updates;
    }
    register(body, req) {
        const shop = this.shops.findShopByEnrollKey(body.enrollKey);
        if (!shop)
            throw new common_1.ForbiddenException("Ro'yxatdan o'tish kaliti noto'g'ri yoki do'kon faol emas");
        return this.devices.register(shop.id, body, req.ip ?? null);
    }
    heartbeat(body, req) {
        return this.devices.heartbeat(req.device, body, req.ip ?? null);
    }
    update(req) {
        const latest = this.updates.latest();
        const current = req.device.agentVersion || '0.0.0';
        if (!latest || !(0, updates_service_1.isNewer)(latest.version, current))
            return { update: false, version: current };
        return { update: true, version: latest.version, url: `/updates/${latest.file}`, sha256: latest.sha256 };
    }
};
exports.AgentController = AgentController;
__decorate([
    (0, common_1.Post)('register'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(throttler_1.ThrottlerGuard),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60_000 } }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.RegisterDto, Object]),
    __metadata("design:returntype", void 0)
], AgentController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('heartbeat'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(guards_1.AgentGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.HeartbeatDto, Object]),
    __metadata("design:returntype", void 0)
], AgentController.prototype, "heartbeat", null);
__decorate([
    (0, common_1.Get)('update'),
    (0, common_1.UseGuards)(guards_1.AgentGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AgentController.prototype, "update", null);
exports.AgentController = AgentController = __decorate([
    (0, common_1.Controller)('agent'),
    __metadata("design:paramtypes", [devices_service_1.DevicesService,
        shops_service_1.ShopsService,
        updates_service_1.UpdatesService])
], AgentController);
let InstallerController = class InstallerController {
    updates;
    shops;
    constructor(updates, shops) {
        this.updates = updates;
        this.shops = shops;
    }
    info() {
        const l = this.updates.latest();
        return { available: !!this.updates.installerPath(), version: l?.version ?? null };
    }
    download(req, res) {
        const path = this.updates.installerPath();
        if (!path)
            throw new common_1.NotFoundException("O'rnatuvchi hali yuklanmagan (npm run publish-agent)");
        const key = this.shops.me(req.shopId).enrollKey;
        res.download(path, `MdmAgent-Setup_${key}.exe`);
    }
};
exports.InstallerController = InstallerController;
__decorate([
    (0, common_1.Get)('info'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], InstallerController.prototype, "info", null);
__decorate([
    (0, common_1.Get)('download'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], InstallerController.prototype, "download", null);
exports.InstallerController = InstallerController = __decorate([
    (0, common_1.Controller)('installer'),
    (0, common_1.UseGuards)(guards_1.ShopGuard),
    __metadata("design:paramtypes", [updates_service_1.UpdatesService,
        shops_service_1.ShopsService])
], InstallerController);
//# sourceMappingURL=agent.controller.js.map