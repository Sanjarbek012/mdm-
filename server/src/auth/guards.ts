import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { DevicesService } from '../devices/devices.service';
import { ShopsService } from '../shops/shops.service';

export interface TokenPayload {
  role: 'superadmin' | 'shop';
  shopId?: string;
  /** Sotuvchi bo'lsa — uning ID si; do'kon egasi uchun yo'q */
  staffId?: string;
}

/** ShopGuard dan keyin so'rovda bo'ladigan maydonlar */
export interface ShopRequest {
  shopId: string;
  staffId?: string;
  isOwner: boolean;
  /** Hodisalar tarixida ko'rinadigan login */
  actor: string;
}

function bearer(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

async function readToken(jwt: JwtService, req: Request): Promise<TokenPayload> {
  const token = bearer(req);
  if (!token) throw new UnauthorizedException();
  try {
    return await jwt.verifyAsync<TokenPayload>(token);
  } catch {
    throw new UnauthorizedException();
  }
}

/** Bosh admin: faqat do'konlarni boshqaradi */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const payload = await readToken(this.jwt, ctx.switchToHttp().getRequest<Request>());
    if (payload.role !== 'superadmin') throw new ForbiddenException();
    return true;
  }
}

/** Do'kon (egasi yoki sotuvchi): faqat o'z noutbuklari */
@Injectable()
export class ShopGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly shops: ShopsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & Partial<ShopRequest>>();
    const payload = await readToken(this.jwt, req);
    if (payload.role !== 'shop' || !payload.shopId) throw new ForbiddenException();
    // Do'kon yoki sotuvchi faolsizlantirilgan bo'lsa — darhol chiqarib yuboramiz
    if (!this.shops.isActive(payload.shopId, payload.staffId)) throw new UnauthorizedException('Hisob faol emas');
    req.shopId = payload.shopId;
    req.staffId = payload.staffId;
    req.isOwner = !payload.staffId;
    req.actor = this.shops.actorName(payload.shopId, payload.staffId);
    return true;
  }
}

/** Faqat do'kon egasi. ShopGuard dan keyin qo'yiladi */
@Injectable()
export class OwnerGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Partial<ShopRequest>>();
    if (!req.isOwner) throw new ForbiddenException("Bu amal faqat do'kon egasiga ruxsat etilgan");
    return true;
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
