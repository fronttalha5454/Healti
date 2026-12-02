# Koç Paneli + Öğrenci Uygulaması — Tasarım

**Tarih:** 2026-12-02 · **Durum:** Kabul edildi (kullanıcı ara onay istemedi; kararlar aşağıda "bizim kararımız" olarak işaretli)

## 1. Amaç ve neden

Bir fitness koçu (PT) öğrencilerini spiralli bir deftere yazıyor: sayfa başında öğrenci adı, tarih ve
"1200TL Ödendi"; altında gün gün hareketler ("Leg press = 4x8-10"), notlar ("Barfiks yardımlı olabilir",
"Kardiyo unutma", "ağır gir") ve sayfa sonunda koçun kendine yazdığı gözlemler ("Son 5 aylık sürede…
bazı bölgelerde baskın ve gelişmesi gereken yerleri çalışmalıyız"). Sorunlar:

- Ödeme ve 30 günlük paket takibi antrenman sayfalarının arasına sıkışıyor; kimin süresi bitti görülmüyor.
- Aynı programı her öğrenciye elle tekrar yazıyor.
- Öğrenci geçen hafta hangi ağırlıkla çalıştığını bilmiyor (progressive overload kayboluyor).
- Koçun gizli gözlemleri ile öğrenciye verilen talimatlar aynı kâğıtta.

**Başarı:** Koç bir öğrencinin programını defterdeki hızda (ya da fotoğraftan) dijitale geçirir, paketi
biten öğrenciyi ilk ekranda görür; öğrenci telefonunda günün antrenmanını, geçen seferki ağırlığı ve
koçun uyarılarını görür, setlerini işaretler. Koçun gizli notları öğrenciye **hiçbir koşulda** ulaşmaz.

## 2. Hedefler / Hedef dışı / Anti-hedefler

**Hedefler**
1. Öğrenci kartı + paket (30 gün varsayılan) + ödeme kaydı; kalan gün, vade ve yenileme uyarıları.
2. Program hiyerarşisi: Program → Gün (antrenman / dinlenme) → Hareket satırı. Full Body (tek gün) ve split (N gün).
3. Hareket satırı: ad + alternatif ("veya") + set × tekrar (aralık, "max", "40 sn") + not + süperset grubu + uyarı rozetleri.
4. Şablon programlar ve hareket blokları (kütüphane); öğrenciye bağımsız kopya olarak uygulanır.
5. Defter fotoğrafı/metninden düzenlenebilir taslak program (OCR → deterministik ayrıştırıcı → editör).
6. Gizli koç notları (sadece koç).
7. Web panel (koç) + mevcut Healthi APK içinde "Koçum" bölümü (öğrenci).

**Hedef dışı (bu sürüm)**: online ödeme tahsilatı, koç–öğrenci mesajlaşma, beslenme planı yazımı,
çoklu koç/salon yönetimi (ekip), push bildirimi ile paket hatırlatma (altyapı var, sonraki adım).

**Anti-hedefler** (teknik olarak çalışsa bile başarısızlık sayılır)
- Gizli koç notunun öğrenci API yanıtında, logunda ya da APK önbelleğinde görünmesi.
- Ayrıştırıcının anlamadığı satırı **sessizce** atması (her satır ya yapıya ya da uyarı listesine girer).
- Koçun programı düzenlemesinin öğrencinin geçmiş set kayıtlarını silmesi.
- Mevcut Healthi kullanıcılarının (koçu olmayanların) deneyiminin bozulması.

## 3. Kısıtlar

- Mevcut depo: Vite + React 19 + Capacitor 8 APK (`src/`), Express sunucu (`server/`, Render), Firebase Auth.
- Dil/yerel: Türkçe arayüz, `Europe/Istanbul` (UTC+3, yaz saati yok), para TL.
- Bu oturumda gerçek Postgres/Firebase projesi yok → yerelde ve testte gömülü Postgres (PGlite) ile **gerçek** SQL çalışır.

## 4. Yaklaşımlar (ADR-001 özeti, detay: `docs/adr/001-koc-modulu-mimarisi.md`)

| | A: Mevcut sunucuya koç modülü + Postgres (seçilen) | B: Sadece Firestore + güvenlik kuralları | C: Ayrı yeni ürün (Next.js + Better Auth + yeni APK) |
|---|---|---|---|
| Gizli not izolasyonu | Sunucuda whitelist DTO + test | Kurallarla mümkün ama alan bazlı gizlilik zor, emülatörsüz test zor | İyi |
| İlişkisel sorgular (paket bitenler, son set referansı) | Doğal (SQL) | Zor/denormalizasyon | Doğal |
| Öğrenci girişi | Mevcut Firebase hesabı → tek giriş | Aynı | İkinci hesap, ikinci APK |
| OCR/AI | Mevcut Claude proxy'si yeniden kullanılır | Ayrı fonksiyon gerekir | Yeniden yazılır |
| Maliyet/karmaşıklık | Orta | Düşük başlangıç, yüksek bakım | Yüksek |

**Karar (bizim):** A. Firebase Auth kimlik kaynağı olarak kalır; rol ve tüm koç verisi Postgres'te.
B'yi eledik çünkü "sadece koç görür" alanı ve "son seferki ağırlık" sorgusu kurallarla kırılgan;
C'yi eledik çünkü öğrencilerin zaten kullandığı APK ve hesap çöpe gider.

## 5. Mimari

```
┌────────────────────┐   Firebase ID token   ┌──────────────────────────────────────────┐
│ coach-panel/ (web) │ ────────────────────▶ │ server/ (Express)                         │
│ Vite+React+Query   │   /api/coach/*        │  /api/ai/*  (mevcut)  /api/tokens (mevcut) │
└────────────────────┘                       │  /api/me, /api/coach/*, /api/student/*     │
┌────────────────────┐   Firebase ID token   │   ├─ auth: verifyIdToken → users(role)     │
│ src/ (Healthi APK) │ ────────────────────▶ │   ├─ domain/ (saf fonksiyonlar, %100 test) │
│ "Koçum" bölümü     │   /api/student/*      │   ├─ services/ (iş kuralları, transaction) │
└────────────────────┘                       │   ├─ dto/ (whitelist eşleyiciler)          │
        ▲  Firebase Auth (e-posta/şifre)     │   └─ db/ Drizzle ─▶ PostgreSQL (prod)      │
        └─────────────── aynı proje ─────────│                   └▶ PGlite (dev/test)     │
                                             │  Claude (opsiyonel) ◀─ defter fotoğrafı    │
                                             └──────────────────────────────────────────┘
```

### 5.1 Roller ve yetki matrisi

| Kaynak | Koç (sahibi) | Başka koç | Öğrenci (bağlı) | Başka öğrenci |
|---|---|---|---|---|
| Öğrenci kartı | CRUD | 404 | Yalnız adı + kalan gün | 404 |
| Paket / ödeme | CRUD | 404 | Kalan gün + durum (tutar **yok**) | 404 |
| Program / gün / satır | CRUD | 404 | Aktif program, okuma | 404 |
| Şablon / blok | CRUD | 404 | — | — |
| **Koç notu** | CRUD | 404 | **asla** | **asla** |
| Antrenman oturumu / set | Okuma | 404 | CRUD (kendi) | 404 |

- Başkasının kaynağı için **404** döner (403 değil): kaynak varlığı sızdırılmaz.
- Koç rolü: `POST /api/coach/register` + sunucudaki `COACH_SIGNUP_CODE`. Öğrenci rolü: koçun ürettiği
  8 haneli davet kodu ile `POST /api/student/link`.
- Bir kullanıcı hem koç hem öğrenci olamaz (rol tekil; karışık senaryo hedef dışı).

### 5.2 Kimlik doğrulama

- İstemciler Firebase ID token'ı `Authorization: Bearer` ile gönderir; sunucu `firebase-admin`
  `verifyIdToken` ile doğrular (sadece `FIREBASE_PROJECT_ID` gerekir, servis hesabı şart değil).
- `AUTH_MODE=dev` yalnızca `NODE_ENV !== 'production'` iken açılabilir; token `dev:<uid>:<email>` biçimindedir.
  Prod'da açılmaya çalışılırsa sunucu başlarken hata fırlatır. (Yerel demo ve E2E için.)
- Doğrulayıcı arayüz olarak enjekte edilir → testlerde sahte doğrulayıcı.

### 5.3 Klasör yapısı

```
server/src/coach/
  domain/        dates.ts packages.ts superset.ts notebookParser.ts schedule.ts overload.ts inviteCode.ts names.ts
  db/            schema.ts client.ts migrate.ts   (+ server/drizzle/*.sql)
  auth/          verifier.ts middleware.ts
  services/      students.ts packages.ts programs.ts library.ts notes.ts sessions.ts importer.ts progress.ts
  dto/           student.ts (öğrenciye giden her şey burada whitelist edilir)
  http/          router.ts coachRoutes.ts studentRoutes.ts validation.ts errors.ts rateLimit.ts
  contract.ts    API tip sözleşmesi (istemciler `import type` ile kullanır)
  index.ts       createCoachModule({ db, verifier, ai }) → express.Router
coach-panel/     ayrı Vite uygulaması (Vercel'e ayrı proje olarak)
src/coach/       APK içindeki öğrenci bölümü (api.ts, sayfalar, bileşenler)
```

## 6. Veritabanı şeması (PostgreSQL, Drizzle)

Para **kuruş** (integer), tarihler `date` ('YYYY-MM-DD', İstanbul takvim günü), zaman damgaları `timestamptz`.

| Tablo | Alanlar (özet) | Kısıt / indeks |
|---|---|---|
| `users` | id uuid PK, firebase_uid UNIQUE, email, display_name, role enum(coach, student) NULL, created_at | |
| `students` | id, coach_id→users, full_name, phone, birth_year, goal, status enum(active, archived), user_id→users NULL, invite_code NULL, invite_expires_at, created_at, updated_at | UNIQUE(user_id) WHERE status='active'; UNIQUE(invite_code); idx(coach_id) |
| `packages` | id, student_id→students CASCADE, coach_id, start_date, duration_days (1–365, vars. 30), price_kurus ≥0, note, created_at | idx(student_id,start_date); çakışma servis katmanında engellenir |
| `payments` | id, package_id→packages CASCADE, coach_id, amount_kurus >0, paid_on date, method enum(cash, transfer, card, other), note | |
| `programs` | id, coach_id, student_id NULL (şablonda NULL), is_template bool, title, kind enum(full_body, split), status enum(draft, active, archived), notes (öğrenci görür), source enum(manual, template, import), template_id NULL, activated_at, created_at, updated_at | UNIQUE(student_id) WHERE status='active'; CHECK(is_template ⇒ student_id IS NULL) |
| `program_days` | id, program_id CASCADE, position, title, focus, day_type enum(training, rest), notes, badges text[] | UNIQUE(program_id, position) |
| `program_items` | id, day_id CASCADE, position, exercise_name, alternative_name, sets 1–20 NULL, reps text, notes, superset_group text NULL, badges text[] | UNIQUE(day_id, position) |
| `blocks` | id, coach_id, title, description, items jsonb (satır taslakları) | |
| `coach_notes` | id, coach_id, student_id CASCADE, body, category enum(progress, strategy, weak_point, general), pinned, created_at, updated_at | idx(student_id) — **öğrenci servisleri bu tabloyu import etmez** |
| `workout_sessions` | id, student_id CASCADE, program_id SET NULL, day_id SET NULL, day_title (anlık görüntü), performed_on date, status enum(in_progress, completed), started_at, completed_at, student_note | UNIQUE(student_id, day_id, performed_on) |
| `set_logs` | id, session_id CASCADE, item_id SET NULL, exercise_name (anlık görüntü), exercise_key (normalize ad), set_number, weight_kg numeric(6,2) NULL, reps int NULL, completed bool, logged_at | UNIQUE(session_id, item_id, set_number); idx(exercise_key) |

**Neden anlık görüntü (snapshot)?** Koç programı değiştirdiğinde satır silinse bile set kaydı
(`exercise_name`, `exercise_key`) yaşamaya devam eder; "geçen sefer" referansı programdan bağımsız,
normalize hareket adıyla bulunur. Böylece yeni programa geçen öğrencinin overload geçmişi kaybolmaz.

## 7. İş kuralları

### 7.1 Paket (30 gün)
- Kapsam `[start, start + duration − 1]` (iki uç dahil). 27.10 başlayan 30 günlük paket 25.11'de biter.
- `kalanGün = max(0, bitiş − bugün + 1)` → ilk gün 30, son gün 1, ertesi gün 0.
- Durum: `upcoming` (bugün < başlangıç) · `active` · `expiring` (1 ≤ kalan ≤ 5) · `expired` (kalan = 0).
- Ödeme durumu: `paid` (ödenen ≥ fiyat) · `partial` · `unpaid`; fiyat 0 ise `paid`.
- Yenileme başlangıcı = `max(öncekiBitiş + 1, bugün)` (erken yenilemede gün kaybolmaz, geç yenilemede boşluk faturalanmaz). Koç değiştirebilir.
- Aynı öğrencide paket aralıkları çakışamaz.
- Uyarılar (koç ana sayfası): süresi doldu → bitiyor → bakiye eksik; sonra son antrenman tarihine göre "uzun süredir gelmedi" (14+ gün).

### 7.2 Süperset
- Aynı gün içinde `superset_group` değeri aynı olan satırlar bir süpersettir.
- Grup 2–4 satır olmalı, satırlar **ardışık** olmalı, set sayıları **eşit** olmalı (değilse 422 + Türkçe hata).
- Kaydederken grup harfleri gün içinde A, B, C… olarak normalize edilir.

### 7.3 Alternatif hareket
- `"Goblet squat veya Barbel Squat"` → ad = Goblet squat, alternatif = Barbel Squat. Öğrenci hangisini
  yaptığını seçebilir; set kaydı yapılan hareketin adıyla snapshot'lanır.

### 7.4 Rozetler (öğrenciye görünür uyarılar)
`heavy` Ağır gir · `cardio` Kardiyo unutma · `form` Tekniğe dikkat · `assisted` Yardımlı olabilir ·
`slow` Yavaş tempo · `warmup` Isınmayı atlama · `nutrition` Beslenmeye dikkat. Satır ve gün düzeyinde.

### 7.5 Sıradaki gün (öğrenci)
Defterdeki gibi döngü: son **tamamlanan** günün ardından gelen gün.
- Bugün tamamlanmış oturum varsa → `done` (yarın: sıradaki).
- Sıradaki gün dinlenme ise: son antrenman dün ise bugün `rest`; daha eskiyse dinlenme yapılmış sayılır ve sonraki antrenman günü gelir.
- Devam eden (`in_progress`) oturum varsa o gün açılır. Öğrenci her zaman başka bir günü elle seçebilir.

### 7.6 Progressive overload referansı
- Her satır için: öğrencinin, bu oturumdan önceki en son **tamamlanmış** oturumunda aynı `exercise_key`'e ait setler.
- İpucu: son seferde planlanan tüm setler tamamlandı ve her set tekrar aralığının üst sınırına ulaştıysa `increase` ("Ağırlığı biraz artırabilirsin"), aksi halde `repeat`.

### 7.7 Gizli not izolasyonu (savunma katmanları)
1. `coach_notes` yalnızca `services/notes.ts` içinde sorgulanır; öğrenci servisleri bu modülü import etmez (testte statik kontrol).
2. Öğrenciye giden her yanıt `dto/student.ts` whitelist eşleyicilerinden geçer (satır yayılması `...row` yasak).
3. Entegrasyon testi: benzersiz işaretli koç notu oluşturulur, tüm öğrenci uç noktaları çağrılır, yanıt gövdelerinde işaret aranır.
4. Defter içe aktarımında sınıflandırılamayan serbest metin **varsayılan olarak gizli koç notu** önerilir (yanlışlıkla öğrenciye gösterilmez).

### 7.8 Defterden aktarım
İki aşama: (1) Görüntü → satır satır metin (Claude vision, `ANTHROPIC_API_KEY` varsa; yoksa koç metni
yapıştırır), (2) metin → deterministik `parseNotebook` → taslak. Gerçek defter örneklerinden çıkan dilbilgisi:

| Desen | Örnek | Sonuç |
|---|---|---|
| Gün başlığı | `3. gün Karın-Bacak`, `Göğüs-Önkol - 1.gün`, `2 Sırt-Arka kol`, `6. gün` | yeni gün, odak metni |
| Dinlenme | `4. gün` + `Off Beslenmeye proteine dikkat` | `rest`, not, `nutrition` rozeti |
| Hareket | `Leg press = 4x8-10`, `Plank 3 x 40 Saniye`, `Pec deck = 3x12 -` | ad, set, tekrar |
| Alternatif | `Goblet squat veya Barbel Squat 3x12` | ad + alternatif |
| Parantez satırı | `(Barfiks yardımlı olabilir)` | önceki satıra not + `assisted` |
| Parantez içi | `Tripseps Push down (halat) 3x12-15` | ad + not "halat" |
| Süperset (tek satır) | `* Biceps Curl + Tripseps Push down 3x12` | 2 satır, aynı grup, aynı set |
| Süperset (çok satır) | `Süperset` / `Z biceps curl + Triceps Push down` / `3x12` | aynı |
| Ditto | `incline dumbell " = 3x8-10` (üstte `… Press`) | `"` → önceki adın son kelimesi + uyarı |
| Satır içi uyarı | `Barbell Bench Press = 4x6-8 ağır gir` | `heavy` rozeti |
| Uyarı satırı | `* Kardiyo yaptır`, `Kardio unutma` | gün rozeti `cardio` |
| Başlık bilgisi | `Ali Ö. $ 27.10.2026 1200TL Ödendi` | öğrenci adı, tarih, ödeme önerisi |
| Serbest paragraf | `Son 5 aylık sürede … çalışmalıyız` | gizli koç notu önerisi |
| Tanınmayan | — | uyarı listesi + satır numarası |

## 8. Arayüzler

**Koç paneli** (masaüstü öncelikli, "dijital defter" estetiği): Bugün (uyarılar + son antrenmanlar),
Öğrenciler (tablo, durum filtresi), Öğrenci detayı (Özet · Paket & Ödeme · Program · Gelişim · Gizli Notlar · Uygulama bağlantısı),
Program editörü (klavye hızlı: Enter yeni satır, ↑/↓ sıralama, süperset bağla, rozet çipleri, blok ekle),
Kütüphane (şablonlar + bloklar), Defterden Aktar (fotoğraf/metin → önizleme + uyarılar → editör).

**Öğrenci (APK, mevcut koyu tema)**: Koça bağlan (kod) → Koçum ana kartı (günün antrenmanı / dinlenme / tamamlandı,
paket kalan gün) → Antrenman ekranı (satır kartları, set satırları: kg + tekrar + ✓, "Geçen sefer: 60 kg × 10"
çipi, rozetler, süperset çerçevesi, alternatif seçimi) → Bitir.

## 9. Builder'a bırakılanlar (bizim kararlarımız, değiştirilebilir)
- "Bitiyor" eşiği 5 gün; "uzun süredir gelmedi" 14 gün.
- Davet kodu 8 karakter (karışmayan alfabe), 7 gün geçerli.
- Öğrenci paket tutarını görmez, yalnız kalan günü görür.
