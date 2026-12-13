-- #1504 KK2a (Ürün kararı C): yayındaki ilin şehir kimliği, Google'a gitmeden.
--
-- Nereye listesinde yayındaki bir il (il listesi yayında) satırına dokununca sihirbaz şehir kimliğiyle doğrudan açılsın diye.
-- Kimlik `sehirler`'de (`place_id`, `tz`, `ulke_kodu`: 20261111000000_sehir_kimligi; konum ve damga: 20261114000000_konum_kaynagi)
-- ama şehir satırı taslakken RLS (`using (yayin)`) okutmaz ve istemci ilin adını Google'da çözer (Autocomplete + hafif yer).
--
-- `il_sehir_kimlikleri()`: yalnız YAYINDAKİ il listeleri (`il_listeleri.yayinda`) için, `il_slug = sehirler.slug` eşleşen şehrin
-- kimliği. Bütün yayındaki iller tek çağrıda (en çok 81 satır, birkaç KB): istemci Nereye ekranında bir kez önceden yükler,
-- dokunuşta istek yok.
-- - Dönen alanlar yalnız: `il_slug`, `place_id`, `tz`, `ulke_kodu`, `lat`, `lng`, `google_fetched_at`. Şehrin adı, özeti, kapağı,
--   rehber metni ve yayın durumu DÖNMEZ (taslak içerik bu yoldan okunamaz).
-- - `place_id` ya da `tz` boşsa satır yok (istemci bugünkü yoldan çözer). Eşleşen şehir yoksa satır yok.
-- - Konum: Google'dan gelen (`konum_kaynagi = 'google_30g'`) koordinat yalnız `google_fetched_at` 30 günden yeniyse döner, damgasıyla
--   (seyahat şehrin damgasıyla yazılır, `sihirbaz.sehirKonumu`; saat sıfırlanmaz). Aksi halde lat, lng ve damga boş. OSM ya da
--   elle işaretlenmiş konum Google verisi değildir (damgası yoktur), olduğu gibi döner (`icerikSehirSecimi` ile aynı).
-- - `security definer` (taslak şehir satırını RLS'siz okur; yalnız yukarıdaki alanları verir), `search_path = ''`, tam nitelikli
--   adlar. anon ve authenticated çalıştırır.
--
-- Yalnız okuma: veri silen ya da yazan ifade yok (`create function`, `revoke`, `grant`, `comment`). Yeni veri toplanmaz.

create function public.il_sehir_kimlikleri()
returns table (
  il_slug text,
  place_id text,
  tz text,
  ulke_kodu text,
  lat double precision,
  lng double precision,
  google_fetched_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select
    l.il_slug,
    s.place_id,
    s.tz,
    s.ulke_kodu,
    case when k.konum_var then s.lat end,
    case when k.konum_var then s.lng end,
    case when k.konum_var then s.google_fetched_at end
  from public.il_listeleri l
  join public.sehirler s on s.slug = l.il_slug
  cross join lateral (
    select s.lat is not null and s.lng is not null
      and (s.konum_kaynagi <> 'google_30g' or s.google_fetched_at > pg_catalog.now() - interval '30 days') as konum_var
  ) k
  where l.yayinda
    and s.place_id is not null
    and s.tz is not null
  order by l.il_slug;
$$;

revoke execute on function public.il_sehir_kimlikleri() from public;
grant execute on function public.il_sehir_kimlikleri() to anon, authenticated;

comment on function public.il_sehir_kimlikleri() is
  '#1504 KK2a: yayındaki il listelerinin şehir kimliği (place_id, tz, ulke_kodu; Google konumu yalnız 30 günden yeniyse, damgasıyla). '
  'Şehrin adı, özeti, kapağı ve rehberi dönmez; şehir taslakta olabilir.';
