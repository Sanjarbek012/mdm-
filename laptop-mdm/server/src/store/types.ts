/** Bitta oylik to'lov */
export interface Installment {
  id: string;
  /** To'lov sanasi "YYYY-MM-DD". Shu kuni 00:00 da to'lanmagan bo'lsa — bloklanadi */
  dueDate: string;
  amount: number;
  paidAt: string | null;
  /**
   * Shu to'lov uchun avtomatik bloklangan vaqt.
   * Admin qo'lda ochsa, shu to'lov uchun qayta bloklanmaydi (imtiyoz berilgan deb hisoblanadi).
   */
  autoLockedAt: string | null;
}

export type LockReason = 'manual' | 'payment';

export interface Device {
  id: string;
  name: string;
  hostname: string;
  username: string;
  agentVersion: string;
  /** Agent tokenining sha256 xeshi (tokenning o'zi saqlanmaydi) */
  tokenHash: string;
  /** Oflayn ochish kodlari uchun maxfiy kalit (hex) */
  offlineSecret: string;
  locked: boolean;
  lockReason: LockReason | null;
  /** Har bir yangi bloklashda bittaga oshadi */
  lockVersion: number;
  lockMessage: string;
  customerName: string;
  customerPhone: string;
  installments: Installment[];
  createdAt: string;
  lastSeenAt: string | null;
  lastIp: string | null;
}

export interface DeviceEvent {
  at: string;
  deviceId: string;
  deviceName: string;
  type:
    | 'registered'
    | 'locked'
    | 'auto_locked'
    | 'unlocked'
    | 'unlocked_offline'
    | 'offline_code'
    | 'renamed'
    | 'deleted'
    | 'schedule_created'
    | 'schedule_deleted'
    | 'customer_updated'
    | 'paid'
    | 'unpaid';
  details?: string;
}

export interface DbShape {
  devices: Device[];
  events: DeviceEvent[];
}

/** Panelga yuboriladigan ko'rinish — maxfiy maydonlarsiz */
export type PublicDevice = Omit<Device, 'tokenHash' | 'offlineSecret'> & { online: boolean };
