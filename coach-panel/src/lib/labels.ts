import type { AlertKind, Badge, NoteCategory, PackageStatus, PaymentMethod, PaymentStatus } from '@contract';
import type { Tone } from '@/components/ui/StatusPill';

export const BADGE_LABELS: Record<Badge, string> = {
  heavy: 'Ağır gir',
  cardio: 'Kardiyo unutma',
  form: 'Tekniğe dikkat',
  assisted: 'Yardımlı olabilir',
  slow: 'Yavaş tempo',
  warmup: 'Isınmayı atlama',
  nutrition: 'Beslenmeye dikkat',
};
export const BADGES = Object.keys(BADGE_LABELS) as Badge[];

export const PACKAGE_STATUS: Record<PackageStatus, { label: string; tone: Tone }> = {
  upcoming: { label: 'Başlamadı', tone: 'ink' },
  active: { label: 'Aktif', tone: 'ok' },
  expiring: { label: 'Bitiyor', tone: 'warn' },
  expired: { label: 'Süresi doldu', tone: 'danger' },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  paid: { label: 'Ödendi', tone: 'ok' },
  partial: { label: 'Kısmi ödendi', tone: 'warn' },
  unpaid: { label: 'Ödenmedi', tone: 'danger' },
};

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: 'Nakit',
  transfer: 'Havale / EFT',
  card: 'Kart',
  other: 'Diğer',
};

export const NOTE_CATEGORIES: Record<NoteCategory, string> = {
  progress: 'Gelişim',
  strategy: 'Strateji',
  weak_point: 'Eksik bölge',
  general: 'Genel',
};

export const ALERT_ACTION: Record<AlertKind, { label: string; tab: string }> = {
  expired: { label: 'Paketi yenile', tab: 'paket' },
  expiring: { label: 'Paketi yenile', tab: 'paket' },
  unpaid: { label: 'Ödeme al', tab: 'paket' },
  no_package: { label: 'Paket ekle', tab: 'paket' },
  no_program: { label: 'Program yaz', tab: 'program' },
  inactive: { label: 'Gelişime bak', tab: 'gelisim' },
};

export const ALERT_TONE: Record<AlertKind, Tone> = {
  expired: 'danger',
  expiring: 'warn',
  unpaid: 'danger',
  no_package: 'neutral',
  no_program: 'ink',
  inactive: 'neutral',
};
