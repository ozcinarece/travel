-- #837 (#644 Ece kararı C): ERTELENDİ. Otomatik migration akışında çalışmaz; mağaza yayınından önce `supabase-ertelenen`
-- iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`). Aşağıdaki "supabase-migrate elle" notunun yerine geçer.
-- #383 eski satırların temizliği (Ece kararı A, 26 Kasım). Kural 20261226000000 ile aynı: `changes`'ta üyenin görünen adı
-- kalmaz. Satır silinmez; Sohbet'teki ve "Son değişiklikler"deki satır sayısı değişmez.
-- - `members` ekleme/silme satırı (`field` boş): `old`/`new` jsonb'sinden `display_name` anahtarı çıkar.
-- - `members` ad değişikliği satırı (`field = 'display_name'`, akışta zaten süzülür): `old`/`new` boşalır.
-- - Sahiplik devri (`field = 'ownership_transferred'`): `old`/`new` boşalır.
-- Yalnız adı hâlâ taşıyan satırlara dokunur: ikinci çalıştırma hiçbir satırı değiştirmez.
-- VERİ DEĞİŞTİRİR, geri alınamaz: bekçi (`scripts/veri-silen.mjs`) bu dosyayı durdurur; Ece onayından sonra `supabase-migrate`
-- elle (workflow_dispatch) çalıştırılır. Önce kuru çalıştırma: `scripts/changes-uye-adi-kuru.sql` (yalnız sayı döner).

update public.changes c
set old = c.old - 'display_name', new = c.new - 'display_name'
where c.entity = 'members' and c.field is null
  and (coalesce(c.old ? 'display_name', false) or coalesce(c.new ? 'display_name', false));

update public.changes c
set old = null, new = null
where ((c.entity = 'members' and c.field = 'display_name') or c.field = 'ownership_transferred')
  and (c.old is not null or c.new is not null);
