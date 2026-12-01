import { Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AgentGuard, ShopGuard, ShopRequest } from '../auth/guards';
import { DevicesService } from '../devices/devices.service';
import { HeartbeatDto, RegisterDto } from '../devices/dto';
import { ShopsService } from '../shops/shops.service';
import { Device } from '../store/types';
import { isNewer, UpdatesService } from './updates.service';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly devices: DevicesService,
    private readonly shops: ShopsService,
    private readonly updates: UpdatesService,
  ) {}

  @Post('register')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() body: RegisterDto, @Req() req: Request) {
    // Kalit qaysi do'konniki bo'lsa, noutbuk o'sha do'konga tushadi
    const shop = this.shops.findShopByEnrollKey(body.enrollKey);
    if (!shop) throw new ForbiddenException("Ro'yxatdan o'tish kaliti noto'g'ri yoki do'kon faol emas");
    return this.devices.register(shop.id, body, req.ip ?? null);
  }

  @Post('heartbeat')
  @HttpCode(200)
  @UseGuards(AgentGuard)
  heartbeat(@Body() body: HeartbeatDto, @Req() req: Request & { device: Device }) {
    return this.devices.heartbeat(req.device, body, req.ip ?? null);
  }

  /**
   * Yangilovchi (update.ps1, SYSTEM huquqi bilan) so'raydi: yangi versiya bormi.
   * Javob: { update: false } yoki { update: true, version, url, sha256 }
   */
  @Get('update')
  @UseGuards(AgentGuard)
  update(@Req() req: Request & { device: Device }) {
    const latest = this.updates.latest();
    const current = req.device.agentVersion || '0.0.0';
    if (!latest || !isNewer(latest.version, current)) return { update: false, version: current };
    return { update: true, version: latest.version, url: `/updates/${latest.file}`, sha256: latest.sha256 };
  }
}

/** Do'kon paneli: bir bosishda o'rnatiladigan .exe (fayl nomida do'kon kaliti bo'ladi) */
@Controller('installer')
@UseGuards(ShopGuard)
export class InstallerController {
  constructor(
    private readonly updates: UpdatesService,
    private readonly shops: ShopsService,
  ) {}

  @Get('info')
  info() {
    const l = this.updates.latest();
    return { available: !!this.updates.installerPath(), version: l?.version ?? null };
  }

  @Get('download')
  download(@Req() req: ShopRequest, @Res() res: Response) {
    const path = this.updates.installerPath();
    if (!path) throw new NotFoundException("O'rnatuvchi hali yuklanmagan (npm run publish-agent)");
    const key = this.shops.me(req.shopId).enrollKey;
    // O'rnatuvchi o'z fayl nomidan kalitni o'qiydi
    res.download(path, `MdmAgent-Setup_${key}.exe`);
  }
}
