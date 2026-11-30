-- #816 KK1 · KK2: `hazir_onizleme` (20270101200000_hazir_onizleme.sql) çağıranın yetkisiyle çalışır (`security invoker`).
-- Okuduğu tablolar (geziler, sehirler, gezi_gunleri, gezi_duraklari) anon'a ve girişliye RLS ile zaten yalnız yayındaki
-- satırları açar; taslak, yayın anı gelmemiş ya da şehri kapalı gezi artık RLS'te de süzülür. `gezi_yayinda` kontrolü ikinci
-- katman olarak kalır. Atıf (`kapak_atif`) jsonb'nin tamamı yerine yalnız `yazar`, `lisans`, `kaynak_url` döner (sütunun
-- izinli alanları; `kapak_atfi_gecerli`). Dönüş tipi ve imza aynı: `create or replace`; yetkiler ve yorum korunur.
-- Veri silmez; yeni tablo yok.

create or replace function public.hazir_onizleme(p_slug text) returns jsonb
language plpgsql stable security invoker set search_path = ''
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
  if s.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'baslik', g.baslik,
    'sehir', s.ad,
    'gun_sayisi', (select count(*) from public.gezi_gunleri d where d.gezi_id = g.id),
    'durak_sayisi', (select count(*) from public.gezi_duraklari k join public.gezi_gunleri d on d.id = k.gezi_gun_id where d.gezi_id = g.id),
    'kapak_url', s.kapak_url,
    'kapak_atif', case when s.kapak_atif is null then null else jsonb_build_object(
      'yazar', s.kapak_atif -> 'yazar',
      'lisans', s.kapak_atif -> 'lisans',
      'kaynak_url', s.kapak_atif -> 'kaynak_url'
    ) end,
    'amac', g.amaclar[1]
  );
end;
$$;

comment on function public.hazir_onizleme(text) is
  'Hazır gezi linki önizlemesi (#808, #816): yayındaki gezinin başlığı, sayıları, şehir kapağı, atfı (yazar/lisans/kaynak_url) ve ilk amacı; security invoker (RLS) + gezi_yayinda, sayaçsız, yazmaz.';
