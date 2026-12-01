import { Body, Controller, ForbiddenException, HttpCode, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { LoginDto } from '../devices/dto';
import { ShopsService } from '../shops/shops.service';
import { TokenPayload } from './guards';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly jwt: JwtService,
    private readonly shops: ShopsService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // daqiqasiga 5 ta urinish
  async login(@Body() body: LoginDto) {
    const result = this.shops.authenticate(body.username.trim(), body.password);
    if (!result) throw new UnauthorizedException("Login yoki parol noto'g'ri");
    if (result.role === 'disabled') throw new ForbiddenException('Hisob faolsizlantirilgan. Administratorga murojaat qiling.');

    if (result.role === 'superadmin') {
      const payload: TokenPayload = { role: 'superadmin' };
      return { token: await this.jwt.signAsync(payload), role: 'superadmin', name: 'Bosh admin', isOwner: false };
    }
    const payload: TokenPayload = { role: 'shop', shopId: result.shop.id, staffId: result.staff?.id };
    return {
      token: await this.jwt.signAsync(payload),
      role: 'shop',
      name: result.shop.name,
      isOwner: !result.staff,
      staffName: result.staff?.name ?? null,
    };
  }
}
