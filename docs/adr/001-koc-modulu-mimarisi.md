# ADR-001: Koç modülünü mevcut Express sunucusuna PostgreSQL + Firebase Auth ile eklemek

**Durum:** Kabul edildi · **Tarih:** 2026-12-02 · **Karar verenler:** Ürün sahibi (koç), geliştirici

## Bağlam
Healthi deposunda bir Capacitor APK (React 19, Vite) ve Render'da çalışan bir Express sunucusu
(Claude proxy, push token) var. Kullanıcılar Firebase Auth ile giriyor; profil Firestore/localStorage'da.
Yeni ihtiyaç: bir koçun web panelinden birden çok öğrenciyi, paket/ödemelerini, programlarını ve
gizli notlarını yönetmesi; öğrencinin APK'da koçun programını uygulaması. Veri ilişkisel
(koç → öğrenci → paket → ödeme; program → gün → satır; oturum → set) ve alan bazlı gizlilik (koç notu) içeriyor.

## Karar
- Kimlik: **Firebase Auth** (mevcut). Sunucu ID token'ı doğrular; rol `users.role` (Postgres).
- Veri: **PostgreSQL + Drizzle ORM**. Prod'da `DATABASE_URL` (Neon / Render Postgres / herhangi bir Postgres),
  geliştirme ve testte **PGlite** (WASM Postgres, aynı SQL lehçesi, kurulumsuz).
- API: mevcut Express uygulamasına `createCoachModule()` ile takılan router (`/api/me`, `/api/coach/*`, `/api/student/*`).
- İstemciler: `coach-panel/` (ayrı Vite uygulaması), öğrenci tarafı mevcut APK'nın `src/coach/` bölümü.
- Sözleşme: `server/src/coach/contract.ts` yalnız tip içerir; istemciler `import type` ile kullanır (tek kaynak).

## Değerlendirilen seçenekler

### A: Express + Postgres + Firebase Auth (seçildi)
| Boyut | Değerlendirme |
|---|---|
| Karmaşıklık | Orta |
| Maliyet | Ücretsiz katmanlarla (Neon/Render) başlar |
| Ölçek | Tek koç için fazlasıyla yeterli; çok koça yatay olarak genişler |
| Ekip aşinalığı | Yüksek (mevcut sunucu Express/TS) |
**Artılar:** tek giriş, SQL ile kolay raporlar, gizlilik sunucuda test edilebilir, mevcut AI proxy yeniden kullanılır.
**Eksiler:** yönetilecek bir veritabanı daha; Render ücretsiz katmanında soğuk başlatma.

### B: Firestore + Security Rules
**Artılar:** sunucusuz, mevcut Firebase projesi. **Eksiler:** alan bazlı gizlilik ve "en son set" sorguları
kurallarla kırılgan; emülatörsüz test zor; raporlar için denormalizasyon.

### C: Next.js + Better Auth + ayrı öğrenci APK
**Artılar:** temiz başlangıç, auth verisi kendi DB'nde. **Eksiler:** öğrencilere ikinci hesap ve ikinci APK;
mevcut çalışan altyapı çöpe gider; süre ~2×.

## Ödünleşim
A, mevcut kullanıcı tabanını ve dağıtımı korurken ilişkisel veri ve test edilebilir gizlilik sağlar.
B'nin kazandırdığı "sunucusuz" sadelik, gizli not izolasyonunun kanıtlanabilirliği kadar değerli değil.

## Sonuçlar
- Kolaylaşan: paket bitiş raporları, overload geçmişi, gizlilik testleri, yerel geliştirme (PGlite).
- Zorlaşan: prod için `DATABASE_URL` ve `FIREBASE_PROJECT_ID` yapılandırması şart; yoksa koç uç noktaları 503 döner (mevcut AI/push uç noktaları etkilenmez).
- Tekrar bakılacak: koç sayısı büyürse Postgres RLS ile ikinci savunma hattı; push ile paket hatırlatma.

## Aksiyonlar
1. [x] Şema ve migration (drizzle-kit)
2. [x] Auth middleware + rol
3. [ ] Prod Postgres sağlayıcısı seçimi ve `DATABASE_URL` (kullanıcı kararı)
4. [ ] Firebase projesinde koç için `COACH_SIGNUP_CODE` belirlenmesi (kullanıcı kararı)
