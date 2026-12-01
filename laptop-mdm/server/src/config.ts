/** .env ni ishga tushishda tekshiradi — xato bo'lsa server ishga tushmaydi va sababini aytadi */
export function validateEnv(env: Record<string, unknown>) {
  const errors: string[] = [];
  const str = (k: string) => (typeof env[k] === 'string' ? (env[k] as string).trim() : '');

  if (!str('ADMIN_USERNAME')) errors.push('ADMIN_USERNAME kiritilmagan');
  if (!str('ADMIN_PASSWORD_HASH').startsWith('scrypt$')) {
    errors.push('ADMIN_PASSWORD_HASH yo\'q yoki noto\'g\'ri. `npm run hash-password -- Parol` bilan yarating');
  }
  if (str('JWT_SECRET').length < 32) errors.push('JWT_SECRET kamida 32 belgi bo\'lsin');
  if (str('ENROLL_KEY').length < 16) errors.push('ENROLL_KEY kamida 16 belgi bo\'lsin');

  if (errors.length) {
    throw new Error('Sozlamalarda xato (.env):\n - ' + errors.join('\n - '));
  }
  return env;
}
