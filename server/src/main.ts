import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { AppModule } from './app.module';

// node:sqlite Node.js 22.13+ da qo'shimcha flagsiz ishlaydi
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Node.js ${process.versions.node} eski. Kamida 22.13 (yoki 24 LTS) kerak: https://nodejs.org`);
  process.exit(1);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Server nginx/Caddy ortida ishlaganda haqiqiy IP manzilni olish uchun
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Ctrl+C yoki pm2 restart'da bazaga oxirgi o'zgarishlar yozib olinadi
  app.enableShutdownHooks();

  // Oddiy xavfsizlik sarlavhalari
  app.use((_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Veb-panel (public/ papkasi) — http://server:3000/
  app.useStaticAssets(join(__dirname, '..', 'public'));
  // Agent yangilanishlari — http://server:3000/updates/...
  const updatesDir = resolve(process.env.UPDATES_DIR || 'updates');
  mkdirSync(updatesDir, { recursive: true });
  app.useStaticAssets(updatesDir, { prefix: '/updates/' });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  new Logger('Bootstrap').log(`Server ishga tushdi: http://localhost:${port}`);
}

bootstrap();
