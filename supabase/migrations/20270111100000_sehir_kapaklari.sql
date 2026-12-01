-- #895 KK3: şehrin BO kapağı, şehir rehberi taslaktayken de gezi kartlarında yedek kapak olur ("Bolu'ya resim girdim,
-- Bolu gezilerinde o resim gelsin"). `sehirler` RLS'i (`sehirler_select`: `using (yayin)`) kalır; rehber içeriği taslakta
-- kalır. Bu fonksiyon yalnız kapak alanlarını açar: id, ad, slug, konum (eşleştirme için), kapak_url ve atfın izinli
-- alanları (`yazar`, `lisans`, `kaynak_url`; `kapak_atfi_gecerli`). Özet, rehber metni, place_id, tz, yayın durumu dönmez.
-- Yalnız kapağı ve atfı olan şehirler. Google verisi yok (kapaklar BO/Commons). Veri silmez; yeni tablo yok.

create or replace function public.sehir_kapaklari()
returns table (id uuid, ad text, slug text, lat double precision, lng double precision, kapak_url text, kapak_atif jsonb)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.ad, s.slug, s.lat, s.lng, s.kapak_url,
    jsonb_strip_nulls(jsonb_build_object(
      'yazar', s.kapak_atif -> 'yazar',
      'lisans', s.kapak_atif -> 'lisans',
      'kaynak_url', s.kapak_atif -> 'kaynak_url'
    ))
  from public.sehirler s
  -- Atıfsız kapak dönmez (KK4, lisans): taslak şehirde lisansı girilmemiş bir fotoğraf atıfsız yayılmasın.
  where s.kapak_url is not null and btrim(s.kapak_url) <> '' and s.kapak_atif is not null
  order by s.ad;
$$;

revoke execute on function public.sehir_kapaklari() from public;
grant execute on function public.sehir_kapaklari() to anon, authenticated;

comment on function public.sehir_kapaklari() is
  '#895: kapağı olan bütün şehirlerin (taslak dahil) yalnız kapak alanları; gezi kartlarında yedek kapak için.';
