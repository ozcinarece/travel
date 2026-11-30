-- #808 KK4: hazır gezi linkinin (`/r/h/{slug}`) önizleme (Open Graph) özeti. Cloudflare worker yalnız önizleme botlarının
-- isteğinde anon olarak çağırır (scripts/web-paylasim-og.mjs `hazirCevabi`); insan ziyaretçide çağrı yok.
--
-- `paylasim_onizleme`'nin (20261227000000_paylasim_onizleme_amac.sql) hazır gezi karşılığı: anon, stable (yazmaz, sayaç
-- yok), yalnız yayındaki gezi (`gezi_yayinda`: gezi ve şehri yayında, yayın anı gelmiş). Yayında olmayan, bilinmeyen ya da
-- biçim dışı slug → null (worker sabit etiketlerle döner; taslak gezinin başlığı sızmaz).
-- Dönen alanlar yalnız önizlemenin ihtiyacı ve hepsi anon'a zaten açık içerik tablolarından: gezinin başlığı, şehrin adı,
-- gün ve durak sayısı, şehrin editör kapağı ve atfı (`davet_ozeti` / `paylasim_onizleme` ile aynı sütunlar) ve gezinin
-- ilk amacı (#715 kuralı). Durak adı, konum, place_id ya da başka Google verisi dönmez. Veri silmez; yeni tablo yok.

create function public.hazir_onizleme(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.geziler;
  s public.sehirler;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9-]{2,80}$' then
    return null;
  end if;
  select * into g from public.geziler x where x.slug = p_slug;
  if g.id is null or not public.gezi_yayinda(g.id) then
    return null;
  end if;
  select * into s from public.sehirler y where y.id = g.sehir_id;
  return jsonb_build_object(
    'baslik', g.baslik,
    'sehir', s.ad,
    'gun_sayisi', (select count(*) from public.gezi_gunleri d where d.gezi_id = g.id),
    'durak_sayisi', (select count(*) from public.gezi_duraklari k join public.gezi_gunleri d on d.id = k.gezi_gun_id where d.gezi_id = g.id),
    'kapak_url', s.kapak_url,
    'kapak_atif', s.kapak_atif,
    'amac', g.amaclar[1]
  );
end;
$$;

revoke all on function public.hazir_onizleme(text) from public, anon, authenticated;
grant execute on function public.hazir_onizleme(text) to anon, authenticated;
comment on function public.hazir_onizleme(text) is
  'Hazır gezi linki önizlemesi (#808): yayındaki gezinin başlığı, sayıları, şehir kapağı ve ilk amacı; sayaçsız, yazmaz.';
