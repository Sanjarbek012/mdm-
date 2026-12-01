import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, rename, writeFile } from 'fs/promises';
import { dirname, resolve } from 'path';
import { DbShape, DeviceEvent } from './types';

const MAX_EVENTS = 500;

/**
 * Oddiy JSON-fayl ombori. Bir necha o'nlab noutbuk uchun yetarli.
 * Ko'paysa, shu klassni PostgreSQL/SQLite bilan almashtirish kifoya.
 */
@Injectable()
export class StoreService implements OnModuleInit {
  private readonly logger = new Logger(StoreService.name);
  private readonly file: string;
  private writeChain: Promise<void> = Promise.resolve();
  data: DbShape = { devices: [], events: [] };

  constructor(config: ConfigService) {
    this.file = resolve(config.get<string>('DATA_FILE') ?? 'data/db.json');
  }

  async onModuleInit() {
    await mkdir(dirname(this.file), { recursive: true });
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DbShape>;
      // Eski versiyadagi yozuvlarga yangi maydonlarni qo'shib qo'yamiz
      const devices = (parsed.devices ?? []).map((d) => ({
        ...d,
        lockReason: d.lockReason ?? (d.locked ? ('manual' as const) : null),
        customerName: d.customerName ?? '',
        customerPhone: d.customerPhone ?? '',
        installments: d.installments ?? [],
      }));
      this.data = { devices, events: parsed.events ?? [] };
      this.logger.log(`${this.data.devices.length} ta qurilma yuklandi (${this.file})`);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') throw err;
      await this.save();
      this.logger.log(`Yangi ma'lumotlar fayli yaratildi: ${this.file}`);
    }
  }

  addEvent(event: Omit<DeviceEvent, 'at'>) {
    this.data.events.unshift({ at: new Date().toISOString(), ...event });
    if (this.data.events.length > MAX_EVENTS) this.data.events.length = MAX_EVENTS;
  }

  /** Faylga xavfsiz yozish: avval .tmp ga, keyin almashtirish. Yozuvlar navbat bilan bajariladi. */
  save(): Promise<void> {
    const snapshot = JSON.stringify(this.data, null, 2);
    this.writeChain = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        const tmp = `${this.file}.tmp`;
        await writeFile(tmp, snapshot, 'utf8');
        await rename(tmp, this.file);
      });
    return this.writeChain;
  }
}
