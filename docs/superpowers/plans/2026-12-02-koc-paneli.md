# Koç Paneli + Öğrenci "Koçum" Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Bu oturumdaki yürütme yöntemi:** Native (aynı oturumda, kullanıcı ara onay istemedi), sonunda bütün dal için inceleme.

**Goal:** Koçun öğrenci/paket/ödeme/program/şablon/gizli not yönetimini yaptığı web paneli ile öğrencinin mevcut Healthi APK'sında koçun programını uyguladığı "Koçum" bölümünü, ortak bir Express + PostgreSQL API üzerinde kurmak.

**Architecture:** `server/src/coach/` modülü (saf domain → servis → whitelist DTO → Express router), Drizzle ORM ile Postgres (prod) / PGlite (dev/test). Kimlik Firebase ID token, rol Postgres'te. `coach-panel/` ayrı Vite uygulaması; öğrenci tarafı `src/coach/`.

**Tech Stack:** Node 22, Express 4, Drizzle ORM 0.45, PGlite 0.6 / pg 8, zod 4, firebase-admin 12, Vitest, supertest; React 19, Vite 8, Tailwind 4, TanStack Query 5, React Router 7; Playwright (E2E).

**Spec:** `docs/superpowers/specs/2026-12-02-koc-paneli-design.md` · ADR: `docs/adr/001-koc-modulu-mimarisi.md`

## Global Constraints

- Para tamsayı kuruş; tarih `YYYY-MM-DD`, "bugün" `Europe/Istanbul` takvim günü.
- Paket kapsamı `[start, start + duration − 1]`; `remainingDays = max(0, end − today + 1)`; `expiring` eşiği 5 gün.
- Yenileme başlangıcı `max(prevEnd + 1, today)`; paket aralıkları çakışamaz.
- Süperset: 2–4 ardışık satır, eşit set; grup harfleri gün içinde A, B, C…
- Başka koçun/öğrencinin kaynağı → 404.
- Öğrenciye giden her yanıt `dto/student.ts` üzerinden; `coach_notes` öğrenci kodundan import edilmez.
- `AUTH_MODE=dev` + `NODE_ENV=production` → başlangıçta hata.
- Tüm kullanıcı metinleri Türkçe, ikinci tekil şahıs, kısa.
- Mevcut `/api/ai/*`, `/api/tokens/*`, `/api/notifications/*` davranışı değişmez; mevcut APK testleri geçmeye devam eder.

## Review Focus

1. **Türkçe büyük/küçük harf:** "İncline", "ISINMA", "Dumbell" ↔ "dumbbell" aynı hareket anahtarına düşmeli → `names.test.ts` içinde `exerciseKey('İncline Dumbell Press') === exerciseKey('incline dumbbell press')`.
2. **Boş / sadece boşluklu defter metni ve 3 MB üstü görsel:** taslak boş ama hata yok; görsel 413/422 ile Türkçe mesaj → `notebookParser.test.ts` `parses empty text`, `importRoutes.test.ts` `rejects oversized image`.
3. **Programı düzenlerken devam eden oturum:** satır id'leri korunmalı, set kayıtları kaybolmamalı → `programs.test.ts` `upsert keeps item ids and set logs`.
4. **Gün sınırı (UTC 21:00–24:00):** İstanbul'da ertesi gün başlamış olmalı → `dates.test.ts` `todayInIstanbul uses UTC+3`.
5. **Davet kodu tekrar kullanımı / süresi dolmuş kod / zaten bağlı öğrenci:** 404/410/409 → `studentRoutes.test.ts` link senaryoları.

---

### Task 1: Domain — tarih, paket, davet kodu, ad normalizasyonu

**Files:** Create `server/src/coach/domain/{dates,packages,inviteCode,names}.ts` + aynı adlı `*.test.ts`

**Interfaces — Produces:**
- `type IsoDate = string`; `todayInIstanbul(now?: Date): IsoDate`; `addDays(d: IsoDate, n: number): IsoDate`; `diffDays(a: IsoDate, b: IsoDate): number` (a − b); `isIsoDate(s: string): boolean`; `parseTrDate(s: string): IsoDate | null` (`27.10.2026`, `02/11/2026`)
- `packageEndDate(start, durationDays): IsoDate`; `computePackageState(p: {startDate, durationDays, priceKurus, paidKurus}, today, warnDays = 5): PackageState` → `{endDate, remainingDays, status: 'upcoming'|'active'|'expiring'|'expired', paymentStatus: 'paid'|'partial'|'unpaid', balanceKurus}`; `renewalStartDate(prevEnd: IsoDate | null, today): IsoDate`; `rangesOverlap(a: {start,end}, b): boolean`
- `generateInviteCode(random?: () => number): string` (8 karakter, `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`); `normalizeInviteCode(s): string`
- `exerciseKey(name: string): string`

- [ ] Test: `computePackageState({startDate:'2026-10-27',durationDays:30,priceKurus:120000,paidKurus:120000}, '2026-10-27')` → `{endDate:'2026-11-25', remainingDays:30, status:'active', paymentStatus:'paid', balanceKurus:0}`; today `2026-11-21` → `expiring` (5); `2026-11-25` → 1; `2026-11-26` → 0 `expired`; `2026-10-26` → `upcoming`; paid 60000 → `partial`, balance 60000.
- [ ] Test: `renewalStartDate('2026-11-25','2026-11-20') === '2026-11-26'`; `renewalStartDate('2026-11-25','2026-12-05') === '2026-12-05'`; `renewalStartDate(null,'2026-12-02') === '2026-12-02'`.
- [ ] Test: `todayInIstanbul(new Date('2026-12-01T21:30:00Z')) === '2026-12-02'`; `parseTrDate('27.10.2026') === '2026-10-27'`; `parseTrDate('31.02.2026') === null`.
- [ ] Test: invite code length 8, alphabet only; `normalizeInviteCode(' ab-cd 2345 ') === 'ABCD2345'`.
- [ ] Test: `exerciseKey` equalities from Review Focus #1; `'Tripseps Push down'` ≡ `'triceps pushdown'`; `'Barbel Bench press'` ≡ `'barbell bench press'`.
- [ ] Run `cd server && npx vitest run src/coach/domain` → FAIL, implement, → PASS. Commit.

### Task 2: Domain — süperset, sıradaki gün, overload

**Files:** Create `server/src/coach/domain/{superset,schedule,overload,badges}.ts` + tests

**Interfaces — Produces:**
- `BADGES = ['heavy','cardio','form','assisted','slow','warmup','nutrition'] as const`; `type Badge`; `BADGE_LABELS: Record<Badge,string>`
- `normalizeSupersets<T extends {sets: number|null; supersetGroup: string|null}>(items: T[]): {items: T[]; errors: string[]}`
- `resolveNextDay(days: {id: string; position: number; dayType: 'training'|'rest'}[], last: {dayId: string|null; performedOn: IsoDate} | null, today: IsoDate, inProgressDayId?: string | null): {state: 'train'|'rest'|'done'|'empty'; dayId: string|null; upcomingDayId: string|null}`
- `parseRepRange(reps: string|null): {min: number; max: number} | null` (`'12-10'` → {10,12}; `'max'`, `'40 sn'` → null); `overloadHint(plannedSets: number|null, reps: string|null, last: {reps: number|null; completed: boolean}[]): 'increase'|'repeat'|null`

- [ ] Tests: süperset ardışık değil → hata "Süperset hareketleri art arda olmalı"; tek satırlı grup → hata; set farkı → hata "Süpersetteki hareketlerin set sayısı aynı olmalı"; `['x','x',null,'y','y']` → `['A','A',null,'B','B']`.
- [ ] Tests (6 günlük split, 4. gün rest): son yok → gün 1 `train`; son gün 3 dün → `rest` (gün 4), upcoming gün 5; son gün 3 üç gün önce → `train` gün 5; son gün 6 → gün 1 (wrap); son bugün → `done`; in-progress gün 2 → `train` gün 2; boş program → `empty`.
- [ ] Tests: `overloadHint(3,'8-10',[{reps:10,completed:true}×3]) === 'increase'`; bir set 8 → `'repeat'`; boş geçmiş → `null`.

### Task 3: Domain — defter ayrıştırıcı

**Files:** Create `server/src/coach/domain/notebookParser.ts`, `notebookParser.test.ts`, `__fixtures__/notebook-pages.ts` (gerçek sayfaların transkripsiyonu, öğrenci adları anonimleştirilmiş)

**Interfaces — Produces:** `parseNotebook(text: string): NotebookDraft` with
`NotebookDraft = {meta:{studentName?: string; date?: IsoDate; paidKurus?: number}; title: string; kind: 'full_body'|'split'; programNotes: string[]; coachNoteSuggestions: string[]; days: DraftDay[]; warnings: {line: number; text: string; reason: string}[]}`;
`DraftDay = {title: string; focus: string|null; dayType: 'training'|'rest'; notes: string|null; badges: Badge[]; items: DraftItem[]}`;
`DraftItem = {exerciseName: string; alternativeName: string|null; sets: number|null; reps: string|null; notes: string|null; supersetGroup: string|null; badges: Badge[]}`

- [ ] Tests, spec §7.8 tablosundaki her satır için bir test; fixtures: full body sayfası (7 hareket + süperset + plank `40 sn`), split sayfası (gün 1–2, `(halat)`, kardiyo rozeti), split devamı (gün 3–5, gün 4 rest + `nutrition`), gün 6 (çok satırlı süperset + serbest paragraf → `coachNoteSuggestions`), başlık (`27.10.2026`, `1200TL Ödendi` → `paidKurus: 120000`), ditto `"`.
- [ ] Test: hiçbir boş olmayan satır kaybolmaz: `linesAccountedFor(draft) === nonEmptyLines(text)` (her satır ya bir yapıya ya meta'ya ya uyarıya bağlı; `draft.warnings` dahil).

### Task 4: DB şeması, migration, istemci

**Files:** Create `server/src/coach/db/{schema,client,migrate}.ts`, `server/drizzle.config.ts`, `server/drizzle/*.sql` (drizzle-kit generate); Modify `server/package.json` (deps + `db:generate`)

**Interfaces — Produces:** `schema` (spec §6 tabloları, Drizzle adları camelCase); `type Db = PgDatabase<any, typeof schema>`; `createDb(opts: {databaseUrl?: string; pgliteDir?: string}): Promise<DbHandle>` → `{db: Db; driver: 'pg'|'pglite'; close(): Promise<void>}`; `migrateDb(handle: DbHandle): Promise<void>`; test yardımcı: `createTestDb(): Promise<DbHandle>` (in-memory PGlite + migrate) ve `resetDb(db)`.

- [ ] Test `db/schema.test.ts`: migrate sonrası tablolar var; aynı öğrenciye ikinci `active` program eklemek unique ihlali; şablon + student_id CHECK ihlali.

### Task 5: Auth + HTTP iskeleti

**Files:** Create `server/src/coach/auth/{verifier,middleware}.ts`, `server/src/coach/http/{errors,validation,rateLimit,router}.ts`, `server/src/coach/index.ts`, `server/src/coach/contract.ts`; Modify `server/src/index.ts` (modülü bağla), `server/.env.example`

**Interfaces — Produces:** `interface TokenVerifier {verify(token: string): Promise<{uid: string; email: string|null; name: string|null}>}`; `createFirebaseVerifier(projectId)`, `createDevVerifier()`, `resolveVerifier(env)` (dev+production → throw); `class HttpError(status, code, message)`; `createCoachModule(deps: {db: Db; verifier: TokenVerifier; ai?: VisionTranscriber; now?: () => Date; coachSignupCode?: string}): express.Router`

- [ ] Tests (`http/auth.test.ts`): token yok → 401; geçersiz → 401; `GET /api/me` ilk çağrıda users satırı oluşturur, `role: null`; `POST /api/coach/register` yanlış kod → 403, doğru → role coach; öğrenci rolüyle `/api/coach/students` → 403; `resolveVerifier({AUTH_MODE:'dev', NODE_ENV:'production'})` throw.

### Task 6: Koç servisleri — öğrenci, paket, ödeme, notlar

**Files:** Create `server/src/coach/services/{students,packages,notes}.ts`, `server/src/coach/http/coachRoutes.ts` (ilgili kısımlar), tests `http/coachStudents.test.ts`

**Interfaces — Produces (contract.ts tipleri):** `StudentSummary`, `StudentDetail`, `PackageView` (`PackageState` + `paidKurus`, `payments[]`), `CoachNote`, `CoachDashboard {alerts: Alert[]; counts; recentSessions}`. Uç noktalar spec §5.1 ve aşağıdaki listeye göre:
`GET/POST /coach/students`, `GET/PATCH /coach/students/:id`, `POST /coach/students/:id/archive`, `POST /coach/students/:id/invite`, `GET/POST /coach/students/:id/packages`, `PATCH/DELETE /coach/packages/:id`, `POST /coach/packages/:id/payments`, `DELETE /coach/payments/:id`, `GET/POST /coach/students/:id/notes`, `PATCH/DELETE /coach/notes/:id`, `GET /coach/dashboard`.

- [ ] Tests: öğrenci oluştururken ilk paket+ödeme (1200 TL) tek işlemde; koç B, koç A'nın öğrencisine 404; çakışan paket 409 "Bu tarihlerde zaten bir paket var"; yenileme varsayılan başlangıcı; dashboard uyarı sıralaması (expired → expiring → unpaid).

### Task 7: Program, şablon, blok, içe aktarma servisleri

**Files:** Create `server/src/coach/services/{programs,library,importer}.ts`, routes, tests `http/programs.test.ts`, `http/import.test.ts`

**Interfaces — Produces:** `ProgramInput {title; kind; notes; days: DayInput[]}` (`DayInput.items: ItemInput[]`, opsiyonel `id`'ler); `ProgramDetail`; `saveProgram(db, coachId, programId|null, input, target: {studentId}|{template:true})`; `activateProgram`; `copyProgram(db, coachId, sourceId, target)`; blok CRUD; `VisionTranscriber {transcribe(imageDataUrl): Promise<string>}`.
Uç noktalar: `GET/POST /coach/programs`, `GET/PUT/DELETE /coach/programs/:id`, `POST /coach/programs/:id/activate`, `POST /coach/programs/:id/copy`, `GET/POST /coach/blocks`, `PUT/DELETE /coach/blocks/:id`, `POST /coach/import/parse`, `POST /coach/import/transcribe`, `GET /coach/exercise-names`, `GET /coach/students/:id/progress`.

- [ ] Tests: upsert satır id'lerini korur (Review Focus #3); süperset hatası 422; şablon uygulandıktan sonra şablon değişince öğrenci kopyası değişmez; aktive edince önceki aktif program `archived`; `/import/parse` gerçek fixture'dan 6 gün döner; AI yokken `/import/transcribe` 503 `ai_not_configured`; >6 MB görsel 413.

### Task 8: Öğrenci servisleri + izolasyon testi

**Files:** Create `server/src/coach/services/sessions.ts`, `server/src/coach/dto/student.ts`, `server/src/coach/http/studentRoutes.ts`, tests `http/studentRoutes.test.ts`, `http/privacy.test.ts`

**Interfaces — Produces:** `StudentHome {coachName; studentName; package: {remainingDays; status; endDate}|null; program: StudentProgram|null; today: {state; day: StudentDay|null; upcomingDay: {id; title}|null}; inProgressSessionId}`; `StudentDay {id; title; focus; dayType; notes; badges; items: StudentItem[]}`; `StudentItem {id; exerciseName; alternativeName; sets; reps; notes; supersetGroup; badges; last: {performedOn; sets: {setNumber; weightKg; reps}[]}|null; hint}`; `SessionView`.
Uç noktalar: `POST /student/link`, `GET /student/home`, `GET /student/days/:dayId`, `POST /student/sessions`, `PUT /student/sessions/:id/sets`, `POST /student/sessions/:id/complete`, `GET /student/sessions`.

- [ ] Tests: link kodu yanlış 404, süresi dolmuş 410, zaten bağlı 409, başarılı → home 200; oturum başlat → set kaydet → bitir → ertesi gün sıradaki gün; ikinci oturumda `last` önceki ağırlıkları gösterir ve `hint`; başka öğrencinin oturumuna set yazma 404.
- [ ] Privacy test: `"GIZLI-NOT-7f3a"` içeren koç notu + program notları; tüm öğrenci uç noktalarının yanıtında bu metin yok; ayrıca `dto/student.ts` ve `services/sessions.ts` kaynak kodunda `coachNotes` / `services/notes` geçmiyor.

### Task 9: Koç paneli (coach-panel/)

**Files:** Create `coach-panel/{package.json,vite.config.ts,tsconfig.json,index.html,.env.example,vercel.json}`, `coach-panel/src/{main.tsx,App.tsx,index.css}`, `src/lib/{api.ts,auth.ts,format.ts,format.test.ts,queries.ts}`, `src/components/ui/*`, `src/features/{dashboard,students,packages,programs,library,import,notes,progress,auth}/*`

**Interfaces — Consumes:** `contract.ts` tipleri (`import type ... from '@contract'`), Task 6–8 uç noktaları.

- [ ] `format.test.ts`: `formatTRY(120000) === '1.200 ₺'`; `formatDateTr('2026-10-27') === '27 Eki 2026'`; `remainingLabel(1) === 'Son gün'`, `(0) === 'Süresi doldu'`.
- [ ] Ekranlar spec §8; program editörü: Enter yeni satır, süperset bağla, rozetler, blok ekle, kaydet hatalarını satır bazında gösterir.
- [ ] `npm run typecheck && npm run build && npm test` geçer.

### Task 10: Öğrenci "Koçum" (APK)

**Files:** Create `src/coach/{api.ts,useCoachHome.ts,CoachHome.tsx,CoachLink.tsx,CoachWorkout.tsx,components/*}`, `src/coach/format.test.ts`; Modify `src/App.tsx` (rotalar `/coach`, `/coach/day/:dayId`), `src/presentation/components/BottomNav.tsx` (Koçum sekmesi), `tsconfig.app.json`/`vite.config.ts` (`@contract` alias)

- [ ] Akış: kod gir → bağlan → günün kartı → antrenman ekranı (set satırı kg/tekrar/✓, geçen sefer çipi, rozet, süperset çerçevesi, alternatif seçimi) → bitir.
- [ ] Ağ hatasında set girişi kaybolmaz (yerel kuyruk değil; bekleyen istekte buton durumu + yeniden dene mesajı).
- [ ] Kök `npm run typecheck && npm run lint && npm test && npm run build` geçer.

### Task 11: Doğrulama

- [ ] `cd server && npm test && npm run build`; `cd coach-panel && npm test && npm run build`; kök `npm test && npm run build`.
- [ ] Playwright E2E (dev auth, PGlite): koç kaydı → öğrenci + paket → defter metninden program → aktive et → davet kodu → öğrenci bağlanır → set kaydeder → koç gelişim özetinde görür; ekran görüntüleri.
- [ ] Bütün dal kod incelemesi; bulguları düzelt; rapor (`docs/koc-paneli-dogrulama-raporu.md`).
