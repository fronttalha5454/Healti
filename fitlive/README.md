# FitLive

Antrenör + öğrenci fitness takibi. Üç parça, hepsi bu depoda:

| Parça | Nerede | Kim kullanır |
|---|---|---|
| **FitLive Android uygulaması** (`com.fitlive.app`) | `fitlive/` | Öğrenciler: günün antrenmanı, geçen seferki ağırlıklar, set işaretleme |
| **FitLive web sitesi** | `coach-panel/` | Antrenör: öğrenciler, paket/ödeme, program, defterden aktarım, gizli notlar. Girişte APK indirme düğmesi |
| **API** | `server/src/coach/` | İkisi de bunu kullanır (PostgreSQL + Firebase girişi) |

Logo: `fitlive/assets/logo.svg` (lacivert zemin, nane yeşili F, kırmızı "canlı" noktası).
Ikonlar yeniden üretmek için: `npm run assets` (bu klasörde; `assets-gen/` içindeki PNG'leri kullanır; kaynak çizim `assets/*.svg`).

## ~50 kullanıcı için en basit canlıya alma

Hepsi ücretsiz katmanlara sığar. Sırayla:

1. **Veritabanı:** [Neon](https://neon.tech) ücretsiz Postgres aç, bağlantı adresini kopyala.
2. **API (Render):** `render.yaml` ile servisi kur (ya da mevcut `healthi-api`). Ortam değişkenleri:
   `DATABASE_URL` (Neon adresi), `FIREBASE_PROJECT_ID`, `COACH_SIGNUP_CODE` (uzun, tahmin edilemez),
   `CORS_ORIGINS` (web sitesinin adresi), `NODE_ENV=production`.
   Not: Render ücretsiz katmanı bir süre kullanılmayınca uyur; ilk istek ~30-60 sn sürebilir.
3. **Firebase:** Authentication → e-posta/şifre açık olsun. Authorized domains'e web sitesinin alan adını ekle.
4. **Web sitesi (Vercel):** yeni proje, kök dizin `coach-panel`. Ortam değişkenleri: `VITE_API_URL` (Render adresi),
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
5. **Uygulamanın API adresi:** `fitlive/.env.production` içindeki `VITE_API_URL`'i gerçek Render adresiyle değiştir.
6. **İmza anahtarı (bir kez):** `bash fitlive/scripts/make-keystore.sh` → çıkan 4 değeri GitHub'da
   Settings → Secrets and variables → Actions'a ekle (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Anahtar dosyasını sakla: kaybolursa kullanıcılar uygulamayı
   silip yeniden kurmak zorunda kalır. Secret yoksa APK yine derlenir ama her seferinde farklı imzalanır.
7. **APK:** `master`'a birleşince "FitLive APK" iş akışı APK'yı derler ve Releases'e `FitLive vN` olarak koyar.
   Depo özelse kullanıcılar Releases'e giremez: APK'yı indirip `coach-panel/public/FitLive.apk` olarak koy ya da
   başka bir yere yükleyip `VITE_APK_URL` ile adresi ver; web sitesindeki "FitLive APK indir" düğmesi oraya gider.
8. **Kullanım:** antrenör siteye girer → "Koç hesabı oluştur" (kayıt kodu: `COACH_SIGNUP_CODE`) → öğrenci ekler →
   program yazar/aktarır → öğrencinin sayfasındaki **Uygulama** sekmesinde e-posta + şifre belirleyip hesabı açar →
   bilgileri öğrenciye iletir. Öğrenci APK'yı kurar ve yalnızca giriş yapar (uygulamada kayıt ekranı yok).
   Firebase'de Authentication → Sign-in method → E-posta/Şifre açık olmalı.

## Yerelde çalıştırma

```bash
cd server && npm ci && npm run dev:coach        # API: http://localhost:3001 (Firebase'siz, koç kodu KOC-DEMO)
cd coach-panel && npm ci && VITE_AUTH_MODE=dev VITE_API_URL=http://localhost:3001 npx vite
cd fitlive && npm ci && VITE_AUTH_MODE=dev VITE_API_URL=http://localhost:3001 npx vite
```

APK'yı elle derlemek için (Android SDK gerekir): `cd fitlive && npm run sync && cd android && ./gradlew assembleDebug`.
