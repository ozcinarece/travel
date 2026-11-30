-- #837 (#737 Ö2): `supabase/ertelenen/20261228220000_yol_mesafesi_temizligi.sql`'in kuru sayımı. Yalnız sayı döner; hiçbir
-- şey yazmaz. `silinecek`: 31 günü geçen (temizliğin sileceği) satır.
select count(*) filter (where fetched_at < now() - interval '31 days') as silinecek,
       count(*) as toplam
from public.yol_mesafeleri;
