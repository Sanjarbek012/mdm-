import { Body, Controller, HttpCode, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { safeEqual, verifyPassword } from '../common/crypto';
import { LoginDto } from '../devices/dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // daqiqasiga 5 ta urinish
  async login(@Body() body: LoginDto) {
    const username = this.config.getOrThrow<string>('ADMIN_USERNAME');
    const hash = this.config.getOrThrow<string>('ADMIN_PASSWORD_HASH');
    const userOk = safeEqual(body.username, username);
    const passOk = verifyPassword(body.password, hash);
    if (!userOk || !passOk) throw new UnauthorizedException("Login yoki parol noto'g'ri");
    const token = await this.jwt.signAsync({ role: 'admin', sub: username });
    return { token };
  }
}
