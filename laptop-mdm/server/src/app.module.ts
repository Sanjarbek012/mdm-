import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AgentController } from './agent/agent.controller';
import { AuthController } from './auth/auth.controller';
import { AdminGuard, AgentGuard } from './auth/guards';
import { validateEnv } from './config';
import { DevicesController } from './devices/devices.controller';
import { DevicesService } from './devices/devices.service';
import { StoreModule } from './store/store.module';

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
  controllers: [AuthController, DevicesController, AgentController],
  providers: [DevicesService, AdminGuard, AgentGuard],
})
export class AppModule {}
