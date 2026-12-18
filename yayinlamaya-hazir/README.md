# İngilizce Performans

Gerçek zamanlı çok oyunculu bilgi yarışması platformu.
React + TypeScript + Tailwind + Framer Motion · Node.js + Express + Socket.IO · PostgreSQL

## Kurulum
1. PostgreSQL'de bir veritabanı ve kullanıcı oluştur, `.env.example` dosyasını `.env` olarak kopyalayıp `DATABASE_URL` değerini düzenle.
2. `npm install`
3. Geliştirme: `npm run dev` (arayüz http://localhost:5173, API :3000)
4. Üretim: `npm run build && npm start` (http://localhost:3000). Şema ve örnek paketler açılışta otomatik yüklenir.
5. Testler: `npm test` (sunucu, `ip_test` veritabanı gerekir) ve çalışan sunucuya karşı `python3 e2e/run.py`, `python3 e2e/extra.py` (Playwright).

## Üretim notları
- `APP_ORIGIN` değerini sitenin https adresi yap; `TRUST_PROXY=1` (ters vekil arkasında).
- Odalar sunucu belleğinde tutulur: tek süreç olarak çalıştır. Birden çok sunucuya ölçeklemek için Redis adaptörü ve oda paylaşımı gerekir.
- Medya dosyaları veritabanında saklanır (200 MB/kullanıcı kotası); büyük ölçekte nesne depolamaya taşı.
- E-posta sistemi olmadığı için "şifremi unuttum" akışı yoktur.
