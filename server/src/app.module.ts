import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AgentController, InstallerController } from './agent/agent.controller';
import { UpdatesService } from './agent/updates.service';
import { AuthController } from './auth/auth.controller';
import { AgentGuard, OwnerGuard, ShopGuard, SuperAdminGuard } from './auth/guards';
import { validateEnv } from './config';
import { DevicesController, EventsController } from './devices/devices.controller';
import { DevicesService } from './devices/devices.service';
import { ReportsController } from './reports/reports.controller';
import { ReportsService } from './reports/reports.service';
import { AdminController, MeController, ShopsController } from './shops/shops.controller';
import { ShopsService } from './shops/shops.service';
import { StoreModule } from './store/store.module';
import { TelegramService } from './telegram/telegram.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: 12 * 60 * 60 }, // 12 soat
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    StoreModule,
  ],
  controllers: [
    AuthController,
    DevicesController,
    EventsController,
    AgentController,
    InstallerController,
    ShopsController,
    AdminController,
    MeController,
    ReportsController,
  ],
  providers: [
    DevicesService,
    ShopsService,
    ReportsService,
    TelegramService,
    UpdatesService,
    ShopGuard,
    OwnerGuard,
    SuperAdminGuard,
    AgentGuard,
  ],
})
export class AppModule {}
