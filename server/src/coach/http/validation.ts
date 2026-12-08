/**
 * Request validation (zod). Messages are shown to coaches/students as-is, so
 * they are short Turkish sentences.
 */
import { z } from 'zod';
import { BADGES } from '../domain/badges.js';
import { isIsoDate } from '../domain/dates.js';

const trimmed = (max: number, label: string) =>
  z
    .string({ error: `${label} metin olmalı.` })
    .trim()
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

const required = (max: number, label: string) => trimmed(max, label).min(1, `${label} boş olamaz.`);
const optionalText = (max: number, label: string) =>
  trimmed(max, label)
    .nullish()
    .transform((v) => (v ? v : null));

const isoDate = z.string().refine(isIsoDate, 'Tarih YYYY-AA-GG biçiminde olmalı.');
const kurus = (label: string) =>
  z.number({ error: `${label} sayı olmalı.` }).int(`${label} kuruş cinsinden tam sayı olmalı.`).min(0, `${label} negatif olamaz.`).max(100_000_000, `${label} çok büyük.`);
const uuid = z.uuid('Geçersiz kimlik.');
const badgeList = z.array(z.enum(BADGES, 'Tanınmayan uyarı rozeti.')).max(BADGES.length).default([]);
const paymentMethod = z.enum(['cash', 'transfer', 'card', 'other']).default('cash');

export const coachRegisterSchema = z.object({
  displayName: required(80, 'Ad'),
  signupCode: z.string().max(200),
});

export const packageInputSchema = z.object({
  startDate: isoDate.nullish(),
  durationDays: z.number().int().min(1, 'Paket en az 1 gün olmalı.').max(365, 'Paket en fazla 365 gün olabilir.').default(30),
  priceKurus: kurus('Paket ücreti'),
  note: optionalText(500, 'Not'),
  initialPaymentKurus: kurus('Ödeme').default(0),
  method: paymentMethod,
});

export const packageUpdateSchema = z.object({
  startDate: isoDate.optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  priceKurus: kurus('Paket ücreti').optional(),
  note: optionalText(500, 'Not').optional(),
});

export const paymentInputSchema = z.object({
  amountKurus: kurus('Ödeme').min(1, 'Ödeme tutarı 0 olamaz.'),
  paidOn: isoDate.optional(),
  method: paymentMethod,
  note: optionalText(500, 'Not'),
});

const studentFields = {
  fullName: required(120, 'Ad soyad'),
  phone: optionalText(40, 'Telefon'),
  birthYear: z.number().int().min(1920, 'Doğum yılı geçersiz.').max(2025, 'Doğum yılı geçersiz.').nullish().transform((v) => v ?? null),
  goal: optionalText(300, 'Hedef'),
};

export const studentInputSchema = z.object({ ...studentFields, firstPackage: packageInputSchema.nullish() });
export const studentUpdateSchema = z.object({
  fullName: studentFields.fullName.optional(),
  phone: studentFields.phone.optional(),
  birthYear: studentFields.birthYear.optional(),
  goal: studentFields.goal.optional(),
});

export const itemInputSchema = z.object({
  id: uuid.optional(),
  exerciseName: required(120, 'Hareket adı'),
  alternativeName: optionalText(120, 'Alternatif hareket'),
  sets: z.number().int().min(1, 'Set en az 1 olmalı.').max(20, 'Set en fazla 20 olabilir.').nullish().transform((v) => v ?? null),
  reps: optionalText(30, 'Tekrar'),
  notes: optionalText(500, 'Not'),
  supersetGroup: optionalText(8, 'Süperset grubu'),
  badges: badgeList,
});

export const dayInputSchema = z.object({
  id: uuid.optional(),
  title: required(60, 'Gün adı'),
  focus: optionalText(120, 'Bölge'),
  dayType: z.enum(['training', 'rest']).default('training'),
  notes: optionalText(1000, 'Gün notu'),
  badges: badgeList,
  items: z.array(itemInputSchema).max(40, 'Bir günde en fazla 40 hareket olabilir.').default([]),
});

export const programInputSchema = z.object({
  title: required(120, 'Program adı'),
  kind: z.enum(['full_body', 'split']).default('split'),
  notes: optionalText(2000, 'Program notu'),
  days: z.array(dayInputSchema).min(1, 'Programda en az bir gün olmalı.').max(14, 'Program en fazla 14 gün olabilir.'),
});

export const createProgramSchema = z.object({
  program: programInputSchema,
  studentId: uuid.nullish(),
  isTemplate: z.boolean().default(false),
  source: z.enum(['manual', 'import']).default('manual'),
});

export const copyProgramSchema = z.object({
  studentId: uuid.nullish(),
  asTemplate: z.boolean().default(false),
  title: optionalText(120, 'Program adı'),
});

const blockItemSchema = itemInputSchema.omit({ id: true });
export const blockInputSchema = z.object({
  title: required(80, 'Blok adı'),
  description: optionalText(300, 'Açıklama'),
  items: z.array(blockItemSchema).min(1, 'Blokta en az bir hareket olmalı.').max(20, 'Blokta en fazla 20 hareket olabilir.'),
});
export const blockItemsSchema = z.array(blockItemSchema);

export const coachNoteInputSchema = z.object({
  body: required(5000, 'Not'),
  category: z.enum(['progress', 'strategy', 'weak_point', 'general']).default('general'),
  pinned: z.boolean().default(false),
});
export const coachNoteUpdateSchema = z.object({
  body: required(5000, 'Not').optional(),
  category: z.enum(['progress', 'strategy', 'weak_point', 'general']).optional(),
  pinned: z.boolean().optional(),
});

export const importParseSchema = z.object({ text: z.string().max(20_000, 'Metin çok uzun (en fazla 20.000 karakter).') });

/** ~4.5 MB binary per photo once base64 encoded. */
export const MAX_IMAGE_DATA_URL_LENGTH = 6_000_000;
export const importTranscribeSchema = z.object({
  images: z
    .array(
      z
        .string()
        .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Fotoğraf JPEG, PNG veya WEBP olmalı.')
        .max(MAX_IMAGE_DATA_URL_LENGTH, 'Fotoğraf çok büyük. Daha düşük çözünürlükte dene.'),
    )
    .min(1, 'En az bir fotoğraf seç.')
    .max(4, 'Tek seferde en fazla 4 sayfa yükleyebilirsin.'),
});

export const linkSchema = z.object({ code: z.string().max(40) });
export const startSessionSchema = z.object({ dayId: uuid });
export const logSetSchema = z.object({
  itemId: uuid,
  setNumber: z.number().int().min(1).max(20),
  weightKg: z.number().min(0, 'Ağırlık negatif olamaz.').max(1000, 'Ağırlık çok büyük.').nullish().transform((v) => (v == null ? null : Math.round(v * 100) / 100)),
  reps: z.number().int().min(0).max(1000).nullish().transform((v) => v ?? null),
  completed: z.boolean(),
  useAlternative: z.boolean().default(false),
});
export const completeSessionSchema = z.object({ studentNote: optionalText(1000, 'Not') });

export const idParam = uuid;

export const importCommitSchema = z.object({
  program: programInputSchema,
  target: z.union([
    z.object({ studentId: uuid }),
    z.object({ newStudentName: required(120, 'Öğrencinin adı') }),
    z.object({ template: z.literal(true) }),
  ]),
  package: packageInputSchema.nullish(),
  privateNotes: z.array(required(5000, 'Not')).max(20).default([]),
});

export const linkAccountSchema = z.object({ idToken: z.string().min(10).max(4000) });
