-- #984 (#979 incelemesi): yayındaki il listesinde konumu boş, OSM'siz ve place_id'li satırlar listeyi yeniden yüklemeden
-- (Ece'nin BO'daki sıra, gizleme ve "+ Yer ekle" düzenlemeleri silinmeden) Google konumu alsın.
--
-- `il_google_konum_isaretle(p_sehir_slug)` yalnız işaret koyar: yalnız YAYINDAKİ listelerde (`il_listeleri.yayinda`;
-- taslak liste yeniden yüklemeyle dolar), `osm is null`, `place_id is not null`, `lat is null`, `gorunur` olan satırın `konum_kaynagi`'sı 'google_30g' olur. Konumu `places-yenile` mevcut `il_bos` grubuyla getirir
-- (#974: kullanıcı satırlarından sonra, aylık 8.000 tavanı içinde, Essentials yalnız `location`); bu fonksiyon Google'a
-- gitmez. `PLACES_YENILE_ACIK` kapalıyken zamanlı tur atlanır, satır işaretli bekler. `google_fetched_at` boş kalır
-- (`il_oneriler_google_damga`: konumsuz satır damgasız olabilir); `places_koordinat_yenile` konumu yazarken damgalar.
-- Yayındaki listeye yazmayı engelleyen kısıt ya da tetikleyici yok (#401 yayın kuralı `icerik_il_taslak_yukle`'de: yalnız
-- yeniden yüklemeyi reddeder); `places_koordinat_yenile` liste yayında olsa da yazar.
-- Ad, `neden`, sıra, `gorunur`, place_id ve öbür alanlara dokunulmaz; satır silinmez. BO "son değişiklik" satırı değişmez
-- (`gezi.il_yukleme`). Yalnız service_role (ve sahip postgres) çağırır. Döner: işaretlenen satır sayısı. `p_sehir_slug`
-- (`il_listeleri.il_slug`) boşsa bütün yayındaki iller; verilip liste yoksa P0002, liste yayında değilse 55000.
-- İşaret kalıcıdır: satır her ay ~1 Essentials isteğiyle yenilenir (25 günde bir; 30 günde boşalırsa yeniden dolar).
--
-- Çalıştırma: migration `supabase-migrate`'le gittikten sonra tanı amaçlı `supabase-sql` iş akışı (workflow_dispatch,
-- postgres) bilinçli bir yazma için kullanılır: `select public.il_google_konum_isaretle('bolu')`. Logda yalnız sayı.
--
-- Veri silen ifade yok: yalnız `create function`, `revoke`, `grant`. Bu dosya fonksiyonu çağırmaz.

create function public.il_google_konum_isaretle(p_sehir_slug text default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_adet integer;
begin
  if p_sehir_slug is not null and not exists (select 1 from public.il_listeleri where il_slug = p_sehir_slug) then
    raise exception 'il listesi bulunamadı' using errcode = 'P0002';
  end if;
  if p_sehir_slug is not null and not exists (select 1 from public.il_listeleri where il_slug = p_sehir_slug and yayinda) then
    raise exception 'il listesi yayında değil; taslak liste yeniden yüklemeyle dolar' using errcode = '55000';
  end if;
  perform set_config('gezi.il_yukleme', 'evet', true);
  update public.il_oneriler o set konum_kaynagi = 'google_30g'
   where o.osm is null and o.place_id is not null and o.lat is null and o.gorunur
     and o.konum_kaynagi is distinct from 'google_30g'
     and (p_sehir_slug is null or o.il_slug = p_sehir_slug)
     and exists (select 1 from public.il_listeleri l where l.il_slug = o.il_slug and l.yayinda);
  get diagnostics v_adet = row_count;
  perform set_config('gezi.il_yukleme', '', true);
  return v_adet;
end;
$$;
revoke execute on function public.il_google_konum_isaretle(text) from public, anon, authenticated;
grant execute on function public.il_google_konum_isaretle(text) to service_role;
