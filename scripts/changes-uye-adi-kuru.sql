-- #383 kuru çalıştırma: `changes` üye adı temizliğinden (20261226100000) önce. Hiçbir şey değiştirmez, yalnız sayı döner (ad,
-- içerik yok); masaya bu sayılar yazılır. Kural 20261226100000 ile aynı.
-- Çalıştırma: node scripts/supabase-sql.mjs "$(cat scripts/changes-uye-adi-kuru.sql)"
-- Sütunlar:
-- - `uyelik_ekleme_silme`: `old`/`new`'da `display_name` taşıyan `members` ekleme/silme satırı (anahtar çıkar);
-- - `ad_degisikligi`: değeri dolu `members.display_name` alan satırı (old/new boşalır);
-- - `sahiplik_devri`: değeri dolu `ownership_transferred` satırı (old/new boşalır);
-- - `tum_satirlar`: temizlikten sonra aynı kalmalı, çünkü satır silinmez.
select count(*) filter (where c.entity = 'members' and c.field is null
         and (coalesce(c.old ? 'display_name', false) or coalesce(c.new ? 'display_name', false))) as uyelik_ekleme_silme,
       count(*) filter (where c.entity = 'members' and c.field = 'display_name'
         and (c.old is not null or c.new is not null)) as ad_degisikligi,
       count(*) filter (where c.field = 'ownership_transferred'
         and (c.old is not null or c.new is not null)) as sahiplik_devri,
       count(*) as tum_satirlar
from public.changes c;
