import { Body, Controller, ForbiddenException, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { AgentGuard } from '../auth/guards';
import { safeEqual } from '../common/crypto';
import { DevicesService } from '../devices/devices.service';
import { HeartbeatDto, RegisterDto } from '../devices/dto';
import { Device } from '../store/types';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly devices: DevicesService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() body: RegisterDto, @Req() req: Request) {
    const key = this.config.getOrThrow<string>('ENROLL_KEY');
    if (!safeEqual(body.enrollKey, key)) throw new ForbiddenException("Ro'yxatdan o'tish kaliti noto'g'ri");
    return this.devices.register(body, req.ip ?? null);
  }

  @Post('heartbeat')
  @HttpCode(200)
  @UseGuards(AgentGuard)
  heartbeat(@Body() body: HeartbeatDto, @Req() req: Request & { device: Device }) {
    return this.devices.heartbeat(req.device, body, req.ip ?? null);
  }
}
