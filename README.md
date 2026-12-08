# Km Başı — Akaryakıt Fişi Tarama ve Tüketim Analizi (PWA)

Türkiye'deki akaryakıt fişlerini telefon kamerasıyla tarayıp **Gemini 2.5 Flash** ile okuyan, yakıt tüketimini (`L/100 km`) ve kilometre başı maliyetini (`₺/km`) hesaplayan mobil öncelikli tam yığın **Next.js** uygulaması.

## Özellikler

- **E-postasız Kişisel Erişim Kodu:** SHA-256 özetli erişim kodları, `/?code=...` tek tıkla giriş bağlantısı, 1 yıllık `HttpOnly` JWT oturum çerezi, kaba kuvvet koruması (1500 ms gecikme) ve katı `user_id` izolasyonu.
- **Kamera + İstemci Sıkıştırma + Gemini 2.5 Flash OCR:** HTML5 `<canvas>` ile 1280px / JPEG 0.78 (< 1 MB) sıkıştırma, kesin JSON şemalı Türkiye akaryakıt fişi okuma, %2 matematik sapma ve mükerrer kayıt uyarıları.
- **Vercel Blob Depolama & Güvenli Proxy:** Fiş görselleri yalnızca kaydetme anında `addRandomSuffix: true` ile yüklenir, `/api/receipt/[id]` üzerinden oturum kontrollü sunulur ve kayıt silindiğinde Blob'dan temizlenir.
- **Tüketim Motoru (`lib/fuelStats.ts`):** Odometre sıralı tam depo ve birikimli kısmi dolum hesabı, geçmişe dönük kayıt desteği ve kronolojik odometre doğrulaması.
- **Mobil Öncelikli PWA:** Standalone manifest, iOS meta etiketleri, açık/koyu tema, Recharts grafikleri, istasyon karşılaştırması, Excel uyumlu UTF-8 BOM CSV dışa aktarımı ve JSON yedekleme.

## Ortam Değişkenleri

`.env.example` dosyasını `.env.local` olarak kopyalayıp değerleri doldurun:

| Değişken | Açıklama |
| --- | --- |
| `DATABASE_URL` | Neon PostgreSQL bağlantı adresi |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob erişim tokenı |
| `GEMINI_API_KEY` | Google AI Studio API anahtarı (yalnızca sunucuda) |
| `SESSION_SECRET` | En az 32 karakterli JWT imzalama anahtarı (`openssl rand -hex 32`) |
| `ADMIN_KEY` | `/admin` davet yönetim sayfası anahtarı (`openssl rand -hex 24`) |

## Kurulum ve Yayınlama (Vercel + Neon + Blob)

1. **Veritabanı şemasını uygulayın:** Neon SQL Editor veya `psql "$DATABASE_URL" -f db/schema.sql` ile `db/schema.sql` dosyasını çalıştırın.
2. **Vercel'e bağlayın:** GitHub deposunu Vercel'de içe aktarın.
3. **Storage ekleyin:** Vercel proje panelinde **Storage** sekmesinden **Neon** (Postgres) ve **Blob** ekleyin (`DATABASE_URL` ve `BLOB_READ_WRITE_TOKEN` otomatik tanımlanır).
4. **Kalan ortam değişkenlerini girin:** **Settings → Environment Variables** altından `GEMINI_API_KEY`, `SESSION_SECRET` ve `ADMIN_KEY` değerlerini kaydedip yeniden deploy edin.
5. **İlk erişim kodunu oluşturun:** `https://<domain>/admin` adresine gidip `ADMIN_KEY` ile oturum açın, adınızı girerek ilk davet bağlantısını üretin ve tek tıkla giriş yapın.

## Yerel Geliştirme

```bash
npm install
npm test
npm run dev
```
