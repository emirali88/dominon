# DOMINION — Aşama 1

## Kurulum (Windows PowerShell)
    cd dominion
    npm install        # veya .\install.ps1  (Node 22.13+ gerekir; Visual Studio GEREKMEZ)
    npm start          # http://localhost:3000  (PORT, DB_FILE, WORLD_SEED env ile değişir)
    npm test           # kendi test sunucusunu başlatır (geçici veritabanı): hesaplar, krallıklar, fetih, inşaat, asker eğitimi, sohbet, kalıcılık

Veritabanı (Node'un yerleşik `node:sqlite` modülü, `data/dominion.db`; eski dosyalar aynen çalışır) ve dünya ilk açılışta otomatik oluşur; `migrations/` sürümlü şemadır.

## Çoklu oyuncu testi
İki ayrı tarayıcı (veya gizli pencere) aç → `/` → Kayıt ol → krallığı kur → sınırındaki boş bölgeyi "Fethet". Diğer pencerede değişiklik anında görünür.

## Mimari
- `server/worldgen.js`: tohumlu prosedürel dünya (Voronoi + gürültü). `server/index.js`: HTTP + WebSocket, sunucu-otoriter mantık. `server/db.js`: göçler.
- bcrypt şifreler, HttpOnly cookie oturum, girdi doğrulama, hız sınırı, kayıt/fetih işlemleri SQLite transaction içinde.
- `public/`: Canvas harita istemcisi (sadece gösterir, sahiplik kararı vermez).

## Aşama 2 (eklendi)
Bina inşaatı (10 bina türü, seviye, maliyet, süre, 3'lü kuyruk; üretim/depo/sur etkileri), asker eğitimi (4 birim, kuyruk, bakım gideri), garnizonlar, çevrimdışı ilerleme (kaynaklar ve kuyruklar sunucuda zamana göre hesaplanır), işlem denetim kaydı (`audit` tablosu). Göç: `migrations/002_buildings_units.sql`.

## Görsel yenileme
Yeni harita motoru (`public/maprender.js`): çoklu kıta/ada, derinlik renkli okyanus, kıyı parıltısı, nehirler, dağ/orman/çöl/kar çizimleri, kıta kenarlıkları, minimap, düzgün zoom/kaydırma, harita modları (siyasi, arazi, kaynak, askeri). SVG ikonlar, Cinzel + Alegreya Sans tipografi (Google Fonts, internet gerekir; yoksa Georgia/Segoe UI), yükleme ekranı, bayrak editörü (8 desen, 8 vektör arma), Krallık/Ordu/Sıralama panelleri.
Not: Yeni dünya üretimi yalnızca YENİ veritabanlarında geçerlidir; mevcut `data/dominion.db` kendi dünyasını korur. Yeni haritayı görmek için `data` klasörünü silin (hesaplar sıfırlanır).

## Faz 3 (eklendi)
- **Giriş ekranı yok:** ilk ziyarette otomatik hesap açılır (çerez, 1 yıl). Başka tarayıcıda devam için Ayarlar > Hesap > kurtarma kodu.
- **Ayarlar:** oyuncu adı, biyografi, profil resmi; krallık adı/kısaltma/söz, krallık resmi, bayrak (renk, desen, arma). Resimler tarayıcıda küçültülür, sunucuda doğrulanır (png/jpeg/webp, ≤ 60 KB).
- **Profil kartı:** haritada bir krallığın bayrağına veya sıralamada bir satıra tıkla.
- **Harita:** organik kıyılar ve sınırlar, yumuşak biyom geçişleri, evler, malikaneler (nüfusu yüksek bölgeler), kale (başkent), yollar, hareketli bulutlar. Göç: `migrations/004_profiles.sql`.

## Durum
Çalışan: kayıt/giriş, harita (zoom/pan/seçim), siyasi/arazi modu, krallık + bayrak editörü, sunucuda sahiplik, kaynak üretimi, komşu bölge fethi, gerçek zamanlı sohbet, yeniden bağlanma.
Henüz YOK: ordu hareketi/komutanlar, kömür-at-lüks mal, vergi/nüfus/halk memnuniyeti, diplomasi/ittifak/ticaret/özel mesaj (sonraki), 3D savaş (4), araştırma/olaylar/sıralama (5), ses, kaynak/askeri/diplomatik harita modları, deploy rehberi, yük testi.

## DOMINION — Living World update
- Four persistent AI-controlled kingdoms with distinct rulers and personalities.
- Royal message feed, bottom dialogue panel, diplomacy, alliance/trade proposals and war declarations.
- Server-side border combat and territory capture.
- Research tree from medieval engineering to industrial and modern technologies, with production effects.
- Royal council, adjustable taxation, news archive and classic parchment/wood strategy interface.
- Run commands from this `test/` directory: `npm install`, `npm test`, then `npm start`.
- Node.js 22.13 or newer is required. Existing world and player data are preserved; migration 005 is applied automatically.
