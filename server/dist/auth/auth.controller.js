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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const throttler_1 = require("@nestjs/throttler");
const dto_1 = require("../devices/dto");
const shops_service_1 = require("../shops/shops.service");
let AuthController = class AuthController {
    jwt;
    shops;
    constructor(jwt, shops) {
        this.jwt = jwt;
        this.shops = shops;
    }
    async login(body) {
        const result = this.shops.authenticate(body.username.trim(), body.password);
        if (!result)
            throw new common_1.UnauthorizedException("Login yoki parol noto'g'ri");
        if (result.role === 'disabled')
            throw new common_1.ForbiddenException('Hisob faolsizlantirilgan. Administratorga murojaat qiling.');
        if (result.role === 'superadmin') {
            const payload = { role: 'superadmin' };
            return { token: await this.jwt.signAsync(payload), role: 'superadmin', name: 'Bosh admin', isOwner: false };
        }
        const payload = { role: 'shop', shopId: result.shop.id, staffId: result.staff?.id };
        return {
            token: await this.jwt.signAsync(payload),
            role: 'shop',
            name: result.shop.name,
            isOwner: !result.staff,
            staffName: result.staff?.name ?? null,
        };
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)('login'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(throttler_1.ThrottlerGuard),
    (0, throttler_1.Throttle)({ default: { limit: 5, ttl: 60_000 } }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.LoginDto]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        shops_service_1.ShopsService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map