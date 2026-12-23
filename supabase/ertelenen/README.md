# Ertelenen veri silen adımlar (#837, #644 Ece kararı C)

Ece kararı (1 Aralık): "Şimdilik 30 gün öncesi kalsın, canlıdan önce sileriz." Google 30 gün kuralının temizlik adımları
otomatik migration akışından çıkarıldı. **Mağaza yayınından önce** bir kez, Ece onayıyla çalıştırılır.

`supabase-migrate` bu klasörü okumaz. Push tetikleyicisi de yalnız `supabase/migrations/**` ile çalışır. Şema kısmı
(tablo, sütun, fonksiyon tanımı) migration kuyruğunda kaldı. Burada yalnız şunlar var: veriyi değiştiren ilk çalıştırma ve
gece işine bağlama (gece cron'unun çağırdığı fonksiyona ya da `gece_temizligi_kayit` tetikleyicisine eklenen adım).

| Dosya | Ne yapar | Kuru sayım |
|---|---|---|
| `20261217100000_changes_koordinat_bosalt.sql` (#330, #636) | `changes` geçmişindeki 30 günü geçen koordinatı boşaltır. `gece_temizligi()`'ne `changes` adımını ekler. | `scripts/changes-koordinat-kuru.sql` |
| `20261218100000_icerik_koordinat_ilk_bosaltma.sql` (#205, #640) | İçerik koordinatı tetikleyicisini kurar ve gece işini bir kez çalıştırır. Bu çalıştırma places, changes ve içerik adımlarını kapsar. | `scripts/icerik-koordinat-kuru.sql` |
| `20261219100000_bilinen_temizligi.sql` (#642) | `sehir_rehberi_taslak.bilinen`'den adı atar, damgasız koordinatı boşaltır. | `scripts/bilinen-kuru.sql` |
| `20261220100000_bilinen_suresi_gecen_bosaltma.sql` (#663) | `bilinen` gece tetikleyicisini kurar, ilk boşaltmayı yapar ve sonucu denetler. | `scripts/bilinen-suresi-gecen-kuru.sql` |
| `20261226100000_changes_uye_adi_temizligi.sql` (#383) | `changes`'tan üyenin görünen adını atar. | `scripts/changes-uye-adi-kuru.sql` |
| `20261228220000_yol_mesafesi_temizligi.sql` (#737, #312) | `rota_onbellegi_temizle()` (gece cron'u) içine `yol_mesafeleri` silmesini ekler, `gezi_rota_onbellek` ve `walk_cache` eşiğini 31 günden 30 güne indirir ve bir kez çalıştırır. | `scripts/yol-mesafesi-kuru.sql` |
| `20270124110000_rota_yolu_temizligi.sql` (#1046) | `rota_yolu_temizle()`'yi gece cron'una bağlar ve bir kez çalıştırır: 30 günü geçen ya da yaşı bilinmeyen `walk_cache` yolunu (`polyline`, bayraksız `drive_*`) satırı silmeden boşaltır. | `scripts/rota-yolu-kuru.sql` |

`20261219100000` artık `bilinen_temizle`'nin 20261220000000 sürümüyle çalışır. Bu sürüm 30 günü geçen koordinatı da
boşaltır, yani bir sonraki dosyanın işini önden yapar. Sonuç, iki dosyanın eski sırayla çalışmasıyla aynıdır.

Dosyalar sırayla çalışır. Hepsi `supabase/migrations`'ın tamamından sonra gelir. `npm run db:test` de bu sırayla uygular,
RLS testleri ertelenenler uygulanmış hâli sınar.

## Çalıştırma (tek iş akışı)

Çalışan ya da bekleyen bir `supabase-migrate` koşusu yokken çalıştırın.

1. Önce `supabase-migrate` yeşil bitmiş olmalı. Betik canlıda eksik migration görürse uygulamaz.
2. **Kuru:** Actions → `supabase-ertelenen` → Run workflow (`main`, `uygula` işaretsiz). Hiçbir şey yazılmaz. Bekleyen
   dosyalar, bekçi sonucu ve kuru sayımlar (yalnız sayı) logda görünür. Sayılar #644'e yazılır, Ece onaylar.
3. **Uygula:** yalnız Ece'nin #644'teki yazılı onayından sonra: aynı iş akışı, `uygula` işaretli ve `onay` alanı dolu.
   Onay metni README'de değil, yalnız betikte (`scripts/supabase-ertelenen.mjs`, `ONAY_METNI`). Uygulanan her dosya `supabase_migrations.ertelenen`'e yazılır.
   Yeniden çalıştırmak güvenlidir. Sonda kuru sayımlar yeniden çalışır; `bosalacak` / `suresi_gecen` / `silinecek` 0
   olmalı. Ortamın onaylayıcısı Ece; ayar GitHub'da (`ertelenen-silme` ortamı).
4. Ardından `yonetim-yayin` ve `web-yayin` gerekmez: bu adımlar uygulama kodunu değiştirmez.

## Onay kapısı (#878 KK5, #875)

- Asıl kapı `ertelenen-silme` ortamının Ece onayıdır. Betikteki onay metni (`ONAY_METNI`) herkese açık repoda durur; tek başına koruma sayılmaz.
- Ortama onaylayıcı tanımlandığında kuru (yalnız sayım) çalıştırmalar da bu onayı bekler, çünkü iş akışı ortamı her koşuda ister.

## Kural

Bekçi (`scripts/veri-silen.mjs`) değişmedi. Bu klasördeki her dosya, bütün migration'lardan sonra değerlendirildiğinde veri
silen sayılır (`scripts/veri-silen.test.mjs`, `scripts/supabase-ertelenen.test.mjs`). Bu yüzden iş akışı onay metni olmadan
uygulamaz. Yeni bir veri silen migration yine `supabase/migrations`'a girer ve bekçide durur (§4, `ece-karari`).
