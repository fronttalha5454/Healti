/**
 * Koç modülü API sözleşmesi — YALNIZCA TİP.
 *
 * Sunucu, koç paneli (coach-panel/) ve öğrenci APK'sı (src/coach/) bu dosyayı
 * `import type` ile kullanır; çalışma zamanı kodu içermez, başka dosya import etmez.
 * Para: kuruş (integer). Tarih: 'YYYY-MM-DD' (İstanbul takvim günü).
 */

export type IsoDate = string;
export type Role = 'coach' | 'student';

export type Badge = 'heavy' | 'cardio' | 'form' | 'assisted' | 'slow' | 'warmup' | 'nutrition';
export type PackageStatus = 'upcoming' | 'active' | 'expiring' | 'expired';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'other';
export type ProgramKind = 'full_body' | 'split';
export type ProgramStatus = 'draft' | 'active' | 'archived';
export type ProgramSource = 'manual' | 'template' | 'import';
export type DayType = 'training' | 'rest';
export type NoteCategory = 'progress' | 'strategy' | 'weak_point' | 'general';
export type SessionStatus = 'in_progress' | 'completed';
export type OverloadHint = 'increase' | 'repeat';
export type NextDayState = 'train' | 'rest' | 'done' | 'empty';

export interface ApiError {
  error: string;
  message: string;
  details?: string[];
}

// ─── Kimlik ───

export interface MeResponse {
  user: { id: string; email: string | null; displayName: string | null; role: Role | null };
  /** Öğrenci hesabı bir koça bağlıysa. */
  student: { id: string; fullName: string; coachName: string } | null;
}

export interface CoachRegisterRequest {
  displayName: string;
  signupCode: string;
}

// ─── Paket / ödeme ───

export interface PaymentView {
  id: string;
  amountKurus: number;
  paidOn: IsoDate;
  method: PaymentMethod;
  note: string | null;
}

export interface PackageView {
  id: string;
  startDate: IsoDate;
  endDate: IsoDate;
  durationDays: number;
  priceKurus: number;
  paidKurus: number;
  balanceKurus: number;
  remainingDays: number;
  status: PackageStatus;
  paymentStatus: PaymentStatus;
  note: string | null;
  payments: PaymentView[];
}

export interface PackageInput {
  /** Boşsa yenileme kuralı: max(önceki bitiş + 1, bugün). */
  startDate?: IsoDate | null;
  durationDays?: number;
  priceKurus: number;
  note?: string | null;
  /** Paketle birlikte alınan ödeme (ör. 1200 TL peşin). */
  initialPaymentKurus?: number;
  method?: PaymentMethod;
}

export interface PackageUpdate {
  startDate?: IsoDate;
  durationDays?: number;
  priceKurus?: number;
  note?: string | null;
}

export interface PaymentInput {
  amountKurus: number;
  paidOn?: IsoDate;
  method?: PaymentMethod;
  note?: string | null;
}

// ─── Öğrenci (koç görünümü) ───

export interface StudentSummary {
  id: string;
  fullName: string;
  phone: string | null;
  goal: string | null;
  status: 'active' | 'archived';
  /** Öğrenci uygulamaya bağlandı mı? */
  linked: boolean;
  /** Bugünü kapsayan paket; yoksa en son paket. */
  currentPackage: PackageView | null;
  activeProgram: { id: string; title: string } | null;
  lastWorkoutOn: IsoDate | null;
  createdAt: string;
}

export interface StudentDetail extends StudentSummary {
  birthYear: number | null;
  invite: { code: string; expiresAt: string } | null;
  packages: PackageView[];
}

export interface StudentInput {
  fullName: string;
  phone?: string | null;
  birthYear?: number | null;
  goal?: string | null;
  firstPackage?: PackageInput | null;
}

export type StudentUpdate = Partial<Omit<StudentInput, 'firstPackage'>>;

export type AlertKind = 'expired' | 'expiring' | 'unpaid' | 'inactive' | 'no_package' | 'no_program';

export interface DashboardAlert {
  kind: AlertKind;
  studentId: string;
  studentName: string;
  message: string;
  remainingDays?: number;
  balanceKurus?: number;
  daysSince?: number;
}

export interface RecentSession {
  id: string;
  studentId: string;
  studentName: string;
  dayTitle: string;
  performedOn: IsoDate;
  status: SessionStatus;
  completedSets: number;
}

export interface CoachDashboard {
  today: IsoDate;
  counts: { activeStudents: number; expiring: number; expired: number; unpaid: number; workoutsThisWeek: number };
  alerts: DashboardAlert[];
  recentSessions: RecentSession[];
}

// ─── Program ───

export interface ItemInput {
  id?: string;
  exerciseName: string;
  alternativeName?: string | null;
  sets?: number | null;
  reps?: string | null;
  notes?: string | null;
  supersetGroup?: string | null;
  badges?: Badge[];
}

export interface DayInput {
  id?: string;
  title: string;
  focus?: string | null;
  dayType: DayType;
  notes?: string | null;
  badges?: Badge[];
  items: ItemInput[];
}

export interface ProgramInput {
  title: string;
  kind: ProgramKind;
  /** Öğrenciye görünen not. Gizli gözlem için koç notlarını kullan. */
  notes?: string | null;
  days: DayInput[];
}

export interface ProgramItem {
  id: string;
  position: number;
  exerciseName: string;
  alternativeName: string | null;
  sets: number | null;
  reps: string | null;
  notes: string | null;
  supersetGroup: string | null;
  badges: Badge[];
}

export interface ProgramDay {
  id: string;
  position: number;
  title: string;
  focus: string | null;
  dayType: DayType;
  notes: string | null;
  badges: Badge[];
  items: ProgramItem[];
}

export interface ProgramSummary {
  id: string;
  title: string;
  kind: ProgramKind;
  status: ProgramStatus;
  isTemplate: boolean;
  source: ProgramSource;
  studentId: string | null;
  studentName: string | null;
  dayCount: number;
  itemCount: number;
  updatedAt: string;
}

export interface ProgramDetail extends Omit<ProgramSummary, 'dayCount' | 'itemCount'> {
  notes: string | null;
  templateId: string | null;
  activatedAt: string | null;
  days: ProgramDay[];
}

export interface CreateProgramRequest {
  program: ProgramInput;
  /** Öğrenci programı için zorunlu; şablon için boş. */
  studentId?: string | null;
  isTemplate?: boolean;
  source?: 'manual' | 'import';
}

export interface CopyProgramRequest {
  /** Şablonu öğrenciye uygula / programı başka öğrenciye kopyala. */
  studentId?: string | null;
  /** Programı şablon olarak kaydet. */
  asTemplate?: boolean;
  title?: string | null;
}

// ─── Blok kütüphanesi ───

export type BlockItem = Omit<ItemInput, 'id'>;

export interface Block {
  id: string;
  title: string;
  description: string | null;
  items: BlockItem[];
  updatedAt: string;
}

export interface BlockInput {
  title: string;
  description?: string | null;
  items: BlockItem[];
}

// ─── Gizli koç notları ───

export interface CoachNote {
  id: string;
  studentId: string;
  body: string;
  category: NoteCategory;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CoachNoteInput {
  body: string;
  category?: NoteCategory;
  pinned?: boolean;
}

// ─── Defterden aktarım ───

export interface DraftItem {
  exerciseName: string;
  alternativeName: string | null;
  sets: number | null;
  reps: string | null;
  notes: string | null;
  supersetGroup: string | null;
  badges: Badge[];
}

export interface DraftDay {
  title: string;
  focus: string | null;
  dayType: DayType;
  notes: string | null;
  badges: Badge[];
  items: DraftItem[];
}

export interface NotebookMeta {
  studentName?: string;
  date?: IsoDate;
  priceKurus?: number;
  paidKurus?: number;
  rawHeader?: string;
}

export interface ParseWarning {
  line: number;
  text: string;
  reason: string;
}

export interface NotebookDraft {
  meta: NotebookMeta;
  title: string;
  kind: ProgramKind;
  /** Serbest metin: varsayılan olarak GİZLİ koç notu önerisi. */
  coachNoteSuggestions: string[];
  days: DraftDay[];
  warnings: ParseWarning[];
}

export interface ImportParseRequest {
  text: string;
}

export interface ImportResult {
  text: string;
  draft: NotebookDraft;
  /** Editöre doğrudan yüklenebilen program. */
  program: ProgramInput;
}

/** Defter taslağını tek işlemde kaydeder: öğrenci (yeni/mevcut) + paket + program + gizli notlar. */
export interface ImportCommitRequest {
  program: ProgramInput;
  target: { studentId: string } | { newStudentName: string } | { template: true };
  /** Sayfadaki ödeme (ör. 1200 TL Ödendi). Şablonda yok sayılır. */
  package?: PackageInput | null;
  /** Gizli koç notları. Şablonda yok sayılır. */
  privateNotes: string[];
}

export interface ImportCommitResponse {
  programId: string;
  studentId: string | null;
}

export interface ImportTranscribeRequest {
  /** data:image/jpeg;base64,... — sayfa sırasıyla, en fazla 4. */
  images: string[];
}

export interface AiStatus {
  transcription: boolean;
}

// ─── Gelişim (koç) ───

export interface SetLogView {
  itemId: string | null;
  exerciseName: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
}

export interface SessionView {
  id: string;
  dayId: string | null;
  dayTitle: string;
  performedOn: IsoDate;
  status: SessionStatus;
  startedAt: string;
  completedAt: string | null;
  studentNote: string | null;
  sets: SetLogView[];
}

export interface ExerciseTrend {
  key: string;
  exerciseName: string;
  points: { performedOn: IsoDate; topWeightKg: number | null; bestReps: number | null }[];
  firstWeightKg: number | null;
  lastWeightKg: number | null;
}

export interface StudentProgress {
  studentId: string;
  sessionsLast28Days: number;
  weeks: { weekStart: IsoDate; sessions: number }[];
  lastSessionOn: IsoDate | null;
  exercises: ExerciseTrend[];
  recentSessions: SessionView[];
}

// ─── Öğrenci uygulaması ───

/** Koçun panelden açtığı öğrenci hesabının Firebase ID token'ı. */
export interface LinkAccountRequest {
  idToken: string;
}

export interface LinkRequest {
  code: string;
}

export interface LastPerformance {
  performedOn: IsoDate;
  exerciseName: string;
  sets: { setNumber: number; weightKg: number | null; reps: number | null; completed: boolean }[];
}

export interface StudentItem {
  id: string;
  position: number;
  exerciseName: string;
  alternativeName: string | null;
  sets: number | null;
  reps: string | null;
  notes: string | null;
  supersetGroup: string | null;
  badges: Badge[];
  last: LastPerformance | null;
  hint: OverloadHint | null;
}

export interface StudentDay {
  id: string;
  position: number;
  title: string;
  focus: string | null;
  dayType: DayType;
  notes: string | null;
  badges: Badge[];
  items: StudentItem[];
}

export interface StudentHome {
  studentName: string;
  coachName: string;
  today: IsoDate;
  package: { remainingDays: number; status: PackageStatus; endDate: IsoDate } | null;
  program: {
    id: string;
    title: string;
    kind: ProgramKind;
    notes: string | null;
    days: { id: string; position: number; title: string; focus: string | null; dayType: DayType; itemCount: number }[];
  } | null;
  next: { state: NextDayState; dayId: string | null; upcomingDayId: string | null };
  inProgressSessionId: string | null;
  recentSessions: { id: string; dayTitle: string; performedOn: IsoDate; status: SessionStatus }[];
}

export interface StudentDayResponse {
  day: StudentDay;
  /** Bugün bu gün için açılmış oturum (varsa). */
  session: SessionView | null;
}

export interface StartSessionRequest {
  dayId: string;
}

export interface LogSetRequest {
  itemId: string;
  setNumber: number;
  weightKg?: number | null;
  reps?: number | null;
  completed: boolean;
  /** Öğrenci alternatif hareketi yaptıysa. */
  useAlternative?: boolean;
}

export interface CompleteSessionRequest {
  studentNote?: string | null;
}
