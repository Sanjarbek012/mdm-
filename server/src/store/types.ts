/** To'lov qabul qilish yozuvi (qisman to'lovlar ham shu yerda) */
export interface PaymentRecord {
  at: string;
  amount: number;
  /** Kim qabul qildi (do'kon egasi yoki sotuvchi logini) */
  by: string;
}

/** Bitta oylik to'lov */
export interface Installment {
  id: string;
  /** To'lov sanasi "YYYY-MM-DD" */
  dueDate: string;
  amount: number;
  /** Shu oy uchun jami to'langan summa (qisman to'lovlar yig'indisi) */
  paidAmount: number;
  payments: PaymentRecord[];
  /** To'liq to'langan vaqt (paidAmount >= amount bo'lganda) */
  paidAt: string | null;
  /**
   * Shu to'lov uchun avtomatik bloklangan vaqt.
   * Admin qo'lda ochsa, shu to'lov uchun qayta bloklanmaydi (imtiyoz berilgan deb hisoblanadi).
   */
  autoLockedAt: string | null;
}

export type LockReason = 'manual' | 'payment';

/** Do'kon xodimi (sotuvchi): to'lov qabul qiladi, lekin bloklash/o'chirish/sozlamalarga ruxsati yo'q */
export interface Staff {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

/** Do'kon — o'z login/paroli, o'z noutbuklari. Do'konlar bir-birining ma'lumotini ko'rmaydi */
export interface Shop {
  id: string;
  name: string;
  /** Do'kon egasi logini */
  username: string;
  /** scrypt$salt$hash */
  passwordHash: string;
  /** Agent o'rnatishda ishlatiladigan kalit — noutbuk shu do'konga tushadi */
  enrollKey: string;
  active: boolean;
  createdAt: string;

  // --- Sozlamalar (do'kon egasi o'zgartiradi) ---
  /** Bloklash ekranida: "Ochish uchun: +998 ..." */
  contactPhone: string;
  /** Bloklash ekranida: to'lov usuli (Click, Payme, karta...) */
  paymentInfo: string;
  /** To'lov kunidan keyin necha kun kutib bloklash */
  graceDays: number;
  /** To'lov kunidan necha kun oldin noutbukda eslatma chiqarish (0 — chiqarmaslik) */
  reminderDays: number;

  // --- Telegram ---
  telegramChatId: string | null;
  /** Botga ulash havolasidagi kod */
  telegramLinkCode: string;

  staff: Staff[];
}

export interface Device {
  id: string;
  shopId: string;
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
  /** Panelda "Agentni o'chirish" bosilgan — agent keyingi ulanishda o'zini olib tashlaydi */
  uninstallRequested: boolean;
  /** Agent o'chirilganini tasdiqlagan vaqt */
  uninstalledAt: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  lastIp: string | null;
}

export interface DeviceEvent {
  at: string;
  shopId: string;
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
    | 'schedule_edited'
    | 'customer_updated'
    | 'paid'
    | 'unpaid'
    | 'uninstall_requested'
    | 'uninstalled';
  details?: string;
  /** Kim bajardi (login). Avtomatik amallarda bo'sh */
  by?: string;
  /** To'lov hodisalarida summa — hisobotlar uchun */
  amount?: number;
}

export interface DbShape {
  shops: Shop[];
  devices: Device[];
  events: DeviceEvent[];
}

/** Panelga yuboriladigan ko'rinish — maxfiy maydonlarsiz */
export type PublicDevice = Omit<Device, 'tokenHash' | 'offlineSecret' | 'shopId'> & { online: boolean };
