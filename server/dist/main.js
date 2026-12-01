"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const fs_1 = require("fs");
const path_1 = require("path");
const app_module_1 = require("./app.module");
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
    console.error(`Node.js ${process.versions.node} eski. Kamida 22.13 (yoki 24 LTS) kerak: https://nodejs.org`);
    process.exit(1);
}
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.set('trust proxy', 1);
    app.disable('x-powered-by');
    app.enableShutdownHooks();
    app.use((_req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'no-referrer');
        next();
    });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new common_1.ValidationPipe({ whitelist: true, transform: true }));
    app.useStaticAssets((0, path_1.join)(__dirname, '..', 'public'));
    const updatesDir = (0, path_1.resolve)(process.env.UPDATES_DIR || 'updates');
    (0, fs_1.mkdirSync)(updatesDir, { recursive: true });
    app.useStaticAssets(updatesDir, { prefix: '/updates/' });
    const port = Number(process.env.PORT ?? 3000);
    await app.listen(port);
    new common_1.Logger('Bootstrap').log(`Server ishga tushdi: http://localhost:${port}`);
}
bootstrap();
//# sourceMappingURL=main.js.map