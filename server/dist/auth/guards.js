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
exports.AgentGuard = exports.OwnerGuard = exports.ShopGuard = exports.SuperAdminGuard = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const devices_service_1 = require("../devices/devices.service");
const shops_service_1 = require("../shops/shops.service");
function bearer(req) {
    const h = req.headers.authorization;
    if (!h || !h.startsWith('Bearer '))
        return null;
    return h.slice(7).trim() || null;
}
async function readToken(jwt, req) {
    const token = bearer(req);
    if (!token)
        throw new common_1.UnauthorizedException();
    try {
        return await jwt.verifyAsync(token);
    }
    catch {
        throw new common_1.UnauthorizedException();
    }
}
let SuperAdminGuard = class SuperAdminGuard {
    jwt;
    constructor(jwt) {
        this.jwt = jwt;
    }
    async canActivate(ctx) {
        const payload = await readToken(this.jwt, ctx.switchToHttp().getRequest());
        if (payload.role !== 'superadmin')
            throw new common_1.ForbiddenException();
        return true;
    }
};
exports.SuperAdminGuard = SuperAdminGuard;
exports.SuperAdminGuard = SuperAdminGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService])
], SuperAdminGuard);
let ShopGuard = class ShopGuard {
    jwt;
    shops;
    constructor(jwt, shops) {
        this.jwt = jwt;
        this.shops = shops;
    }
    async canActivate(ctx) {
        const req = ctx.switchToHttp().getRequest();
        const payload = await readToken(this.jwt, req);
        if (payload.role !== 'shop' || !payload.shopId)
            throw new common_1.ForbiddenException();
        if (!this.shops.isActive(payload.shopId, payload.staffId))
            throw new common_1.UnauthorizedException('Hisob faol emas');
        req.shopId = payload.shopId;
        req.staffId = payload.staffId;
        req.isOwner = !payload.staffId;
        req.actor = this.shops.actorName(payload.shopId, payload.staffId);
        return true;
    }
};
exports.ShopGuard = ShopGuard;
exports.ShopGuard = ShopGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        shops_service_1.ShopsService])
], ShopGuard);
let OwnerGuard = class OwnerGuard {
    canActivate(ctx) {
        const req = ctx.switchToHttp().getRequest();
        if (!req.isOwner)
            throw new common_1.ForbiddenException("Bu amal faqat do'kon egasiga ruxsat etilgan");
        return true;
    }
};
exports.OwnerGuard = OwnerGuard;
exports.OwnerGuard = OwnerGuard = __decorate([
    (0, common_1.Injectable)()
], OwnerGuard);
let AgentGuard = class AgentGuard {
    devices;
    constructor(devices) {
        this.devices = devices;
    }
    canActivate(ctx) {
        const req = ctx.switchToHttp().getRequest();
        const token = bearer(req);
        const device = token ? this.devices.findByToken(token) : undefined;
        if (!device)
            throw new common_1.UnauthorizedException();
        req.device = device;
        return true;
    }
};
exports.AgentGuard = AgentGuard;
exports.AgentGuard = AgentGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [devices_service_1.DevicesService])
], AgentGuard);
//# sourceMappingURL=guards.js.map