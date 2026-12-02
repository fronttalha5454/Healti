# Koç Paneli + Öğrenci "Koçum" — Doğrulama Raporu

**Tarih:** 2026-12-02 · **Dal:** `ccr-14286cb2-m14iar` · **PR:** #16

## Ne inşa edildi

| Parça | Yer | Ne yapar |
|---|---|---|
| Koç API'si | `server/src/coach/` | PostgreSQL (Drizzle) şeması, Firebase ID token doğrulama, koç ve öğrenci uç noktaları, defter ayrıştırıcı, Claude ile fotoğraf okuma |
| Koç web paneli | `coach-panel/` | Bugün panosu, öğrenciler, paket/ödeme, program editörü, şablon/blok kütüphanesi, defterden aktarım, gizli notlar, gelişim |
| Öğrenci "Koçum" | `src/coach/` (mevcut Healthi APK) | Davet koduyla bağlanma, günün antrenmanı, geçen seferki ağırlık + overload ipucu, set işaretleme, koç uyarı rozetleri |

Tasarım: `docs/superpowers/specs/2026-12-02-koc-paneli-design.md` · Mimari karar: `docs/adr/001-koc-modulu-mimarisi.md` · Plan: `docs/superpowers/plans/2026-12-02-koc-paneli.md`

## Doğrulanan adımlar (komut ve sonuç)

| Kontrol | Komut | Sonuç |
|---|---|---|
| Sunucu testleri (gerçek SQL, PGlite) | `cd server && npm ci && npm test` | 16 dosya, **144 test geçti** |
| Sunucu tip denetimi + derleme | `npm run typecheck && npm run build` | hatasız |
| Panel testleri | `cd coach-panel && npm ci && npm test` | **19 test geçti** |
| Panel tip denetimi + derleme | `npm run typecheck && npm run build` | 0 hata, derleme başarılı |
| APK testleri (mevcut + yeni) | `npm test` (kök) | 24 dosya, **456 test geçti** (önceden 450; yeni koç testleri eklendi, eskiler bozulmadı) |
| APK tip denetimi, lint, derleme | `npm run typecheck && npm run lint && npm run build` | 0 hata; `src/coach` için 0 lint uyarısı (diğer uyarılar önceden vardı) |
| Gerçek sunucu açılışı | `node dist/index.js` | migration'lar uygulandı, `/api/health` → `coach: "ready"` |
| Production koruması | `AUTH_MODE=dev NODE_ENV=production node dist/index.js` | sunucu **başlamadı** (çıkış kodu 1) |
| Yapılandırma eksikken | `NODE_ENV=production` (DB/Firebase yok) | koç uç noktaları 503, mevcut push uç noktaları çalışıyor |
| Uçtan uca (Playwright, sıfır DB) | koç: giriş → koç kaydı → 6 günlük defter metnini aktar → editörde satır ekle → aktif et → paket + ödeme → gizli not → davet kodu; öğrenci (Pixel 7): kodla bağlan → 1. gün → 4 set kaydet → not yazıp bitir; koç: Gelişim sekmesinde setler ve not | **geçti**, koç tarafında konsol hatası yok; öğrencide tek kayıt bağlanmadan önceki beklenen `403 not_linked` |

### Testlerin gerçekten hata yakaladığının kanıtı

- Mutasyon denemesi: öğrenci ana sayfa yanıtına koçun "hedef" alanını eklemek → gizlilik testi **kırmızı**; paket yenilemeyi "hep bugünden" yapmak → yenileme testi **kırmızı**. İkisi de geri alındı.
- Kod incelemesindeki her hata için önce testi yazıldı ve **kırmızı** görüldü (8 test), sonra düzeltildi.

## Gizli koç notu izolasyonu (ürünün anti-hedefi)

1. `coach_notes` yalnızca koç servislerinden okunur; öğrenci servisleri/DTO'ları bu modülü import etmez — test kaynak kodu statik olarak tarar.
2. Öğrenciye giden her yanıt alan alan whitelist eşleyicilerden geçer (`dto/student.ts`).
3. Test: benzersiz işaretli koç notu oluşturulur, tüm öğrenci uç noktaları çağrılır, yanıtların hiçbirinde not, koçun "hedef" bilgisi, `priceKurus`, `paidKurus` geçmez.
4. Defterden aktarımda hareket olmayan serbest yazı **varsayılan olarak gizli not** önerilir (ör. "Son 5 aylık sürede… çalışmalıyız").

## Kod incelemesi bulguları ve düzeltmeler

| # | Bulgu | Düzeltme | Kanıt |
|---|---|---|---|
| 1 | Veritabanı açılırken `/api/health` ve push uç noktaları da bekliyordu | Yalnızca `/me`, `/coach`, `/student` bekler; pg bağlantı zaman aşımı 10 sn | `bootstrap.test.ts` |
| 2 | Defterden aktarım çok adımlıydı; hata olursa yarım öğrenci/paket kalıyordu | Tek uç nokta `POST /coach/import/commit`, tek transaction | `import.test.ts` (geri alma testi) |
| 3 | Ödeme/yenileme formu "1250.5" ile doluyor, ayrıştırıcı reddediyordu | Türkçe ön doldurma ("1250,50"), noktalı ondalık da kabul | `format.test.ts` |
| 4 | Panoda "son 7 gün antrenman" 50 kayıtla sınırlıydı | Ayrı `count()` sorgusu | `coachStudents.test.ts` (60 antrenman) |
| 5 | Silinen günden başka güne taşınan hareket kayboluyordu | Ağaç yazma sırası: park et → yaz → taşı → en son sil | `programs.test.ts` |
| 6 | Öğrenci tamamlanmış seti düzeltip hemen geri alınca istekler yarışıyordu | Her set için kayıtlar sıraya alındı | kod incelemesi (DOM testi yok) |
| 7 | Aynı davet kodu iki hesapta aynı anda kullanılabiliyordu | Koşullu UPDATE; eşleşme yoksa 409 | sıralı senaryo testleri; gerçek eşzamanlılık testi yok |
| 8 | Program/ödeme silme hatası sessizdi | Hata bildirimi eklendi | — |
| 9 | HEIC doğrulamadan geçip yanıltıcı 502 veriyordu | Doğrulamada reddediliyor (422) | `import.test.ts` |

Ek olarak ayrıştırıcı, yanlış okunmuş 20'den fazla seti kabul etmiyor ve satırı uyarı listesine koyuyor.

## Doğrulanamayanlar / bilinen sınırlar

- **Android APK derlemesi bu ortamda yapılmadı** (Android SDK yok). Mevcut CI (`ci.yml`) PR'da APK'yı derliyor; yeni `coach-api-and-panel` işi sunucu ve paneli test edip derliyor.
- **Gerçek Firebase girişi denenmedi.** Uçtan uca testler `AUTH_MODE=dev` ile yapıldı. `firebase-admin` `verifyIdToken` gerçek proje kimliğiyle çağrılmadı.
- **Gerçek PostgreSQL sunucusuyla çalıştırılmadı.** Aynı migration'lar PGlite'ta (Postgres 17 WASM) uygulandı; `pg` sürücü yolu yalnızca derleniyor.
- **Claude ile fotoğraf okuma gerçek anahtarla denenmedi.** Sahte okuyucuyla test edildi; el yazısı okuma kalitesi kullanımda ölçülmeli. Okunan metin her zaman editörde koça gösterilir.
- Öğrenci tarafında çevrimdışı set kuyruğu yok: bağlantı yoksa set kaydedilmez, hata gösterilir, girilen değer korunur.
- Hız sınırı bellek içi (tek sunucu örneği için yeterli).
- Panelde kaydedilmemiş değişiklik uyarısı yalnızca sekme kapatılırken çıkar, panel içi gezinmede çıkmaz.
- Paket bitişi için push bildirimi yok (tasarımda hedef dışı).

## Açık karar noktaları (yalnızca sen karar verebilirsin)

1. **Prod veritabanı:** Neon (Vercel Marketplace) mı, Render Postgres mi? `DATABASE_URL` Render'daki API servisine girilmeli.
2. **Kimlik ve kayıt:** Render'a `FIREBASE_PROJECT_ID` (APK ile aynı proje) ve uzun bir `COACH_SIGNUP_CODE`. Panel için ayrı Vercel projesi (kök dizin `coach-panel`, `VITE_API_URL` + `VITE_FIREBASE_*`), panel adresi Render'da `CORS_ORIGINS`'e eklenmeli.
3. **Öğrenci paket ücretini görsün mü?** Şu an yalnızca kalan günü görüyor.
4. **Eşikler:** "Bitiyor" 5 gün, "gelmiyor" 14 gün kabul edildi.
5. **"Koçum" sekmesi** tüm Healthi kullanıcılarına görünüyor (bağlanma ekranı açılıyor). Yalnızca koçu olanlara mı gösterilsin?
6. Paylaştığın defter fotoğrafları gerçek öğrenci adları içerdiği için depoya eklenmedi; test verilerinde adlar değiştirildi.

## Yerelde çalıştırma

```bash
# 1) API (Firebase'siz, gömülü Postgres)
cd server && npm ci && npm run dev:coach          # http://localhost:3001, koç kayıt kodu: KOC-DEMO
# 2) Koç paneli
cd coach-panel && npm ci
VITE_AUTH_MODE=dev VITE_API_URL=http://localhost:3001 npx vite   # http://localhost:5180
# 3) Öğrenci uygulaması (web önizleme)
npm ci && VITE_COACH_AUTH_MODE=dev VITE_COACH_API_URL=http://localhost:3001 npx vite
```
