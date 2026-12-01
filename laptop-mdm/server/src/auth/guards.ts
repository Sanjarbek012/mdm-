import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { DevicesService } from '../devices/devices.service';

function bearer(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

/** Veb-panel so'rovlari uchun: JWT token tekshiriladi */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const token = bearer(req);
    if (!token) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync<{ role?: string }>(token);
      if (payload.role !== 'admin') throw new Error('role');
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

/** Agent so'rovlari uchun: qurilma tokeni tekshiriladi, qurilma req.device ga qo'yiladi */
@Injectable()
export class AgentGuard implements CanActivate {
  constructor(private readonly devices: DevicesService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request & { device?: unknown }>();
    const token = bearer(req);
    const device = token ? this.devices.findByToken(token) : undefined;
    if (!device) throw new UnauthorizedException();
    req.device = device;
    return true;
  }
}
