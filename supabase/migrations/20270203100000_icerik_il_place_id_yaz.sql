-- #1442 KK3d-3: yayındaki il listesinde şüpheli `place_id`'nin dar yazımla düzeltilmesi.
--
-- BO › İl önerileri `place_id` ve `osm`'yi değiştirmez; yayındaki listeyi yeniden yüklemek (`icerik_il_taslak_yukle`) BO'daki
-- düzenlemeleri silerdi ve yasak (#1442 KK3a). `icerik_il_place_id_yaz(p_slug, p_degisim)` içerik hattının `il-kimlik`
-- işleminin (`kuru=false`) çağrısıdır: il dosyasındaki `place_id` yayındaki satıra yazılır.
--
-- - Yalnız YAYINDAKİ liste (yoksa P0002, taslaksa 55000: taslak liste `il` ile yeniden yüklenir).
-- - Girdi: `[{osm, eski, yeni}]` (1–50 öğe, OSM kimliği tekrarsız, başka anahtar yok). Satır OSM kimliğiyle ve ŞU ANKİ
--   `place_id`'si `eski`'ye eşit olarak bulunur; tam bir satıra uymayan öğe bütün çağrıyı geri alır (P0002, iletide yalnız OSM
--   kimliği). `yeni` null ya da place_id biçimi.
-- - Yalnız `place_id` yazılır. `ad`, `kategori`, `amaclar`, `neden`, `gorunur`, `sira`, `osm`, konum, `konum_kaynagi`,
--   `google_fetched_at` ve `primary_type` değişmez. OSM'li satırın konumu OSM'dendir (Google damgası yoktur); Google konumlu
--   satır (`google_30g`, OSM'siz) bu yolla değiştirilmez, konumu eski kimliğe ait kalırdı.
-- - Sistem yazımıdır: BO'nun "son değişiklik" satırı değişmez (`gezi.il_yukleme`).
-- - Yalnız `postgres` (içerik hattı, Yönetim API'si) çağırır; public, anon, authenticated ve service_role çalıştıramaz.
-- Döner: `{slug, yazilan}`.
--
-- Veri silen ifade yok: yalnız `create function`, `revoke`. Bu dosya fonksiyonu çağırmaz.

create function public.icerik_il_place_id_yaz(p_slug text, p_degisim jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_liste public.il_listeleri;
  d jsonb;
  v_n integer;
  v_yazilan integer := 0;
begin
  if p_slug is null or jsonb_typeof(p_degisim) is distinct from 'array' or jsonb_array_length(p_degisim) not between 1 and 50 then
    raise exception 'slug ve 1–50 öğelik değişiklik listesi gerekli' using errcode = '22023';
  end if;
  select * into v_liste from public.il_listeleri where il_slug = p_slug for update;
  if not found then
    raise exception 'il listesi bulunamadı' using errcode = 'P0002';
  end if;
  if not v_liste.yayinda then
    raise exception 'il listesi yayında değil (%); taslak liste il ile yeniden yüklenir', p_slug using errcode = '55000';
  end if;
  for d in select x from jsonb_array_elements(p_degisim) x loop
    if jsonb_typeof(d) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(d) k where k not in ('osm', 'eski', 'yeni'))
       or not (d ? 'osm' and d ? 'eski' and d ? 'yeni')
       or jsonb_typeof(d -> 'osm') is distinct from 'string'
       or (d ->> 'osm') !~ '^(node|way|relation)/[0-9]{1,19}$'
       or jsonb_typeof(d -> 'eski') not in ('string', 'null')
       or jsonb_typeof(d -> 'yeni') not in ('string', 'null')
       or (d ->> 'yeni') !~ '^[A-Za-z0-9_-]{10,255}$' then
      raise exception 'değişiklik: yalnız osm, eski ve yeni (yeni null ya da place_id)' using errcode = '22023';
    end if;
  end loop;
  if (select count(distinct x ->> 'osm') from jsonb_array_elements(p_degisim) x) <> jsonb_array_length(p_degisim) then
    raise exception 'değişiklik: OSM kimliği tekrarsız olmalı' using errcode = '22023';
  end if;
  perform set_config('gezi.il_yukleme', 'evet', true);
  for d in select x from jsonb_array_elements(p_degisim) x loop
    update public.il_oneriler o set place_id = d ->> 'yeni'
     where o.il_slug = p_slug and o.osm = d ->> 'osm' and o.place_id is not distinct from d ->> 'eski'
       and o.konum_kaynagi is distinct from 'google_30g';
    get diagnostics v_n = row_count;
    if v_n <> 1 then
      raise exception 'satır eşleşmedi (%): OSM kimliği ve eski place_id yayındaki listede tek satıra uymalı', d ->> 'osm' using errcode = 'P0002';
    end if;
    v_yazilan := v_yazilan + 1;
  end loop;
  perform set_config('gezi.il_yukleme', '', true);
  return jsonb_build_object('slug', p_slug, 'yazilan', v_yazilan);
end;
$$;
revoke execute on function public.icerik_il_place_id_yaz(text, jsonb) from public, anon, authenticated, service_role;
