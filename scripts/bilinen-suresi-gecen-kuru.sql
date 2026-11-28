-- #663 KK6 kuru sayım: `sehir_rehberi_taslak.bilinen` içinde 30 gün kuralıyla boşalacak koordinatlar. Hiçbir şey değiştirmez,
-- yalnız sayı döner (ad, place_id, koordinat yok); sayılar #217'ye yazılır. Boşaltmadan (20261220100000) önce ve sonra çalıştırılır;
-- sonra `suresi_gecen` ve `damgasiz` 0 olmalı.
-- Çalıştırma: node scripts/supabase-sql.mjs "$(cat scripts/bilinen-suresi-gecen-kuru.sql)"
-- Sütunlar:
-- - `taslak`: bilinen'i dolu taslak (şehir) sayısı; `oge`: bütün öğeler;
-- - `koordinatli`: lat ve lng'si sayı olan öğe;
-- - `suresi_gecen`: koordinatlı ve damgası 30 günü geçmiş öğe (boşalacak olan);
-- - `damgasiz`: koordinatlı ama geçerli damgası olmayan öğe (#642 temizliği, 20261219100000, çalıştıysa 0; çalışmadıysa bu dosya
--   da boşaltır);
-- - `etkilenen_taslak`: en az bir öğesi boşalacak taslak;
-- - `en_eski_gun`: koordinatlı öğelerin en eski damgasının yaşı (gün; tam sayı).
with oge as (
  select t.sehir_id, e.key,
    jsonb_typeof(e.value -> 'lat') = 'number' and jsonb_typeof(e.value -> 'lng') = 'number' as konumlu,
    public.damga_oku(e.value ->> 'google_fetched_at') as damga
  from public.sehir_rehberi_taslak t
  cross join lateral jsonb_each(case when jsonb_typeof(t.bilinen) = 'object' then t.bilinen else '{}'::jsonb end) e
)
select count(distinct sehir_id) as taslak,
       count(key) as oge,
       count(key) filter (where konumlu) as koordinatli,
       count(key) filter (where konumlu and damga <= now() - interval '30 days') as suresi_gecen,
       count(key) filter (where konumlu and damga is null) as damgasiz,
       count(distinct sehir_id) filter (where konumlu and (damga is null or damga <= now() - interval '30 days')) as etkilenen_taslak,
       floor(extract(epoch from now() - min(damga) filter (where konumlu)) / 86400)::integer as en_eski_gun
from oge;
