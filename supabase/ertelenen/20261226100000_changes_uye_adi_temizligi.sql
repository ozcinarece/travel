-- #837 (#644 Ece kararı C): ERTELENDİ. Otomatik migration akışında çalışmaz; mağaza yayınından önce `supabase-ertelenen`
-- iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`). Aşağıdaki "supabase-migrate elle" notunun yerine geçer.
-- #383 eski satırların temizliği (Ece kararı A, 26 Kasım). Kural 20261226000000 ile aynı: `changes`'ta üyenin görünen adı
-- kalmaz.
-- - `members` ekleme/silme satırı (`field` boş): `old`/`new` jsonb'sinden `display_name` anahtarı çıkar. Satır kalır;
--   "katıldı / ayrıldı" satırları Sohbet'te ve "Son değişiklikler"de aynı görünür.
-- - `members` ad değişikliği satırı (`field = 'display_name'`): silinir. Bu satır yalnız adı taşır ve 20261226000000'dan sonra
--   yazılmaz. Uygulamadaki #160 süzgeci #383'te kalktı; adı boşaltılıp bırakılsaydı akışta "üyeliği değişti" diye görünürdü.
-- - Sahiplik devri (`field = 'ownership_transferred'`): `old`/`new` boşalır, satır kalır.
-- Yalnız adı hâlâ taşıyan satırlara dokunur: ikinci çalıştırma hiçbir satırı değiştirmez.
-- VERİ DEĞİŞTİRİR VE SİLER, geri alınamaz: bekçi (`scripts/veri-silen.mjs`) bu dosyayı durdurur (`scripts/veri-silen.test.mjs`).
-- Önce kuru çalıştırma: `scripts/changes-uye-adi-kuru.sql` (yalnız sayı döner).

update public.changes c
set old = c.old - 'display_name', new = c.new - 'display_name'
where c.entity = 'members' and c.field is null
  and (coalesce(c.old ? 'display_name', false) or coalesce(c.new ? 'display_name', false));

delete from public.changes c
where c.entity = 'members' and c.field = 'display_name';

update public.changes c
set old = null, new = null
where c.field = 'ownership_transferred'
  and (c.old is not null or c.new is not null);
