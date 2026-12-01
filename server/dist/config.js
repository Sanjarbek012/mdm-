"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnv = validateEnv;
function validateEnv(env) {
    const errors = [];
    const str = (k) => (typeof env[k] === 'string' ? env[k].trim() : '');
    if (!str('ADMIN_USERNAME'))
        errors.push('ADMIN_USERNAME kiritilmagan');
    if (!str('ADMIN_PASSWORD_HASH').startsWith('scrypt$')) {
        errors.push('ADMIN_PASSWORD_HASH yo\'q yoki noto\'g\'ri. `npm run hash-password -- Parol` bilan yarating');
    }
    if (str('JWT_SECRET').length < 32)
        errors.push('JWT_SECRET kamida 32 belgi bo\'lsin');
    if (errors.length) {
        throw new Error('Sozlamalarda xato (.env):\n - ' + errors.join('\n - '));
    }
    return env;
}
//# sourceMappingURL=config.js.map