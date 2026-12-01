"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const throttler_1 = require("@nestjs/throttler");
const agent_controller_1 = require("./agent/agent.controller");
const updates_service_1 = require("./agent/updates.service");
const auth_controller_1 = require("./auth/auth.controller");
const guards_1 = require("./auth/guards");
const config_2 = require("./config");
const devices_controller_1 = require("./devices/devices.controller");
const devices_service_1 = require("./devices/devices.service");
const reports_controller_1 = require("./reports/reports.controller");
const reports_service_1 = require("./reports/reports.service");
const shops_controller_1 = require("./shops/shops.controller");
const shops_service_1 = require("./shops/shops.service");
const store_module_1 = require("./store/store.module");
const telegram_service_1 = require("./telegram/telegram.service");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true, validate: config_2.validateEnv }),
            jwt_1.JwtModule.registerAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    secret: config.getOrThrow('JWT_SECRET'),
                    signOptions: { expiresIn: 12 * 60 * 60 },
                }),
            }),
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
            store_module_1.StoreModule,
        ],
        controllers: [
            auth_controller_1.AuthController,
            devices_controller_1.DevicesController,
            devices_controller_1.EventsController,
            agent_controller_1.AgentController,
            agent_controller_1.InstallerController,
            shops_controller_1.ShopsController,
            shops_controller_1.AdminController,
            shops_controller_1.MeController,
            reports_controller_1.ReportsController,
        ],
        providers: [
            devices_service_1.DevicesService,
            shops_service_1.ShopsService,
            reports_service_1.ReportsService,
            telegram_service_1.TelegramService,
            updates_service_1.UpdatesService,
            guards_1.ShopGuard,
            guards_1.OwnerGuard,
            guards_1.SuperAdminGuard,
            guards_1.AgentGuard,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map