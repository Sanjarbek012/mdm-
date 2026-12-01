import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

export interface LatestInfo {
  /** Agent versiyasi, masalan "1.2.0" */
  version: string;
  /** Yangilash arxivi (win-unpacked papkasining zip'i) */
  file: string;
  sha256: string;
  /** Bir bosishda o'rnatiladigan .exe (ixtiyoriy) */
  installer?: string;
}

/**
 * Agent yangilanishlari: server/updates/latest.json + fayllar.
 * `npm run publish-agent -- <zip> [installer.exe]` buyrug'i bilan to'ldiriladi.
 */
@Injectable()
export class UpdatesService {
  readonly dir: string;

  constructor(config: ConfigService) {
    this.dir = resolve(config.get<string>('UPDATES_DIR') || 'updates');
  }

  latest(): LatestInfo | null {
    const file = join(this.dir, 'latest.json');
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as LatestInfo;
    } catch {
      return null;
    }
  }

  installerPath(): string | null {
    const l = this.latest();
    if (!l?.installer) return null;
    const p = join(this.dir, l.installer);
    return existsSync(p) ? p : null;
  }
}

/** "1.10.0" > "1.9.3" */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
