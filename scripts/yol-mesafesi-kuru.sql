-- #837 (#737 Ö2): `supabase/ertelenen/20261228220000_yol_mesafesi_temizligi.sql`'in kuru sayımı. Yalnız sayı döner; hiçbir
-- şey yazmaz. `silinecek`: 30 günü geçen (temizliğin sileceği) satır.
-- #312 KK6: aynı dosya rota önbelleği ve walk_cache eşiğini 30 güne indirir; `rota_silinecek` / `walk_silinecek` 30 günü geçen
-- (ilk çalıştırmada silinecek) satır.
select count(*) filter (where fetched_at < now() - interval '30 days') as silinecek,
       count(*) as toplam,
       (select count(*) from public.gezi_rota_onbellek where fetched_at < now() - interval '30 days') as rota_silinecek,
       (select count(*) from public.walk_cache where fetched_at < now() - interval '30 days') as walk_silinecek
from public.yol_mesafeleri;
