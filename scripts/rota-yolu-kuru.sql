-- #1046 KK2 (#837): `supabase/ertelenen/20270124110000_rota_yolu_temizligi.sql`'in kuru sayımı. Yalnız sayı döner; hiçbir
-- şey yazmaz. `bosalacak`: yolu (polyline) boşalacak satır; `arac_bosalacak`: bayraksız araba yolu boşalacak satır.
select count(*) filter (where polyline is not null
                          and (yol_fetched_at is null or yol_fetched_at < now() - interval '30 days')) as bosalacak,
       count(*) filter (where rota_yok_at is null
                          and (drive_seconds is not null or drive_meters is not null or drive_polyline is not null)
                          and (yol_fetched_at is null or yol_fetched_at < now() - interval '30 days')) as arac_bosalacak,
       count(*) as toplam
from public.walk_cache;
