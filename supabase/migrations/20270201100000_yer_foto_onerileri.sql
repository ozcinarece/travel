-- #1318 KK2: il önerilerinin (il_oneriler) fotoğraf adayları. Kapak önerisi hattının (#882) yere genişlemesi: içerik
-- hattının `yer-foto-oneri` adımı Wikimedia Commons'ta önerinin çevresinde (≤ 300 m) ve adıyla aday arar, lisansı uygun
-- olanları runner'da indirir, uzun kenarı ≤ 1200 px WebP yapar ve ÖZEL `kapak-aday` kovasına (`yer/<il>/<24 hex>.webp`)
-- koyar; burada bir satır tutulur. Ece BO › İl önerileri'nde onaylayınca dosya herkese açık `icerik` kovasına
-- (`kapak/oneri/<aynı yol>`) kopyalanır, adres ve atıf `il_oneriler.foto_url` / `foto_atif`'e yazılır. Uygulama yalnız
-- onaylı fotoğrafı (il_oneriler'in yayındaki satırında) görür; adaylar tablosu ve kova yalnız admin.
-- Google fotoğrafı hiç girmez (PRD §7): kaynak yalnız Commons (ileride Pexels); adresler kısıtla denetlenir.
-- Veri silen ifade yok (scripts/veri-silen.mjs). Yabancı anahtardaki `on delete cascade`: öneri satırı silinince adayları
-- da gider (yeni tablo, mevcut veriye dokunmaz). Not: `icerik_il_taslak_yukle` taslak listeyi silip yeniden yazar; taslak
-- bir ilin adayları ve onaylı fotoğrafı o yüklemede gider (yayındaki listeye o fonksiyon zaten dokunmaz).

-- Yalnız onaylanan adayın kopyası (icerik kovası, kapak/oneri/yer/…): Commons'a doğrudan bağlantı ya da başka dosya yazılamaz.
alter table public.il_oneriler add column foto_url text
  check (foto_url is null or (public.banner_gorsel_adresi_gecerli(foto_url)
    and foto_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/icerik/kapak/oneri/yer/[a-z0-9-]{2,60}/[0-9a-f]{24}\.webp$'));
alter table public.il_oneriler add column foto_atif jsonb
  check (foto_atif is null or (jsonb_typeof(foto_atif) = 'object'
    and char_length(btrim(foto_atif ->> 'yazar')) between 1 and 200
    and char_length(btrim(foto_atif ->> 'lisans')) between 1 and 60
    and (foto_atif ->> 'kaynak_url') ~ '^https://(commons\.wikimedia\.org/wiki/File:|www\.pexels\.com/)'));
-- Atıfsız fotoğraf olmaz (CC BY): ikisi birlikte dolu ya da birlikte boş.
alter table public.il_oneriler add constraint il_oneriler_foto_cift check ((foto_url is null) = (foto_atif is null));

comment on column public.il_oneriler.foto_url is
  '#1318: Ece''nin BO''da onayladığı lisanslı fotoğraf (icerik kovası, kapak/oneri/yer/…). Google fotoğrafı değil.';
comment on column public.il_oneriler.foto_atif is '#1318: {yazar, lisans, kaynak_url (Commons sayfası)}; uygulamada "Foto: Yazar · Lisans".';

create table public.yer_foto_onerileri (
  id uuid primary key default gen_random_uuid(),
  oneri_id uuid not null references public.il_oneriler (id) on delete cascade,
  -- Hattın sırası (1–3; kalite etiketi, sonra yeni ve büyük dosya): BO adayları bu sırayla gösterir.
  sira smallint not null check (sira between 1 and 3),
  -- `kapak-aday` kovasındaki dosya: yer/<il slug>/<24 hex>.webp
  yol text not null check (yol ~ '^yer/[a-z0-9-]{2,60}/[0-9a-f]{24}\.webp$'),
  kaynak text not null check (kaynak in ('commons', 'pexels')),
  kaynak_url text not null check (char_length(kaynak_url) <= 500 and (
    (kaynak = 'commons' and kaynak_url ~ '^https://upload\.wikimedia\.org/')
    or (kaynak = 'pexels' and kaynak_url ~ '^https://images\.pexels\.com/photos/'))),
  sayfa_url text not null check (char_length(sayfa_url) <= 500 and (
    (kaynak = 'commons' and sayfa_url ~ '^https://commons\.wikimedia\.org/wiki/File:')
    or (kaynak = 'pexels' and sayfa_url ~ '^https://www\.pexels\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?photo/'))),
  -- Yalnız ticari kullanıma açık lisanslar (kapakOneri.mjs beyaz listesi); NC/ND burada da reddedilir.
  lisans text not null check (
    (kaynak = 'commons' and lisans ~ '^(CC0|PD|CC BY(-SA)?( [1-4]\.[05])?)$')
    or (kaynak = 'pexels' and lisans = 'Pexels')),
  yazar text not null check (char_length(btrim(yazar)) between 1 and 200),
  atif text not null check (char_length(btrim(atif)) between 1 and 300),
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  created_at timestamptz not null default now(),
  karar_at timestamptz
);

comment on table public.yer_foto_onerileri is
  '#1318: il önerilerinin Commons fotoğraf adayları. Dosya özel kapak-aday kovasında; onaylanınca icerik kovasına kopyalanır. Yalnız admin.';

-- Aynı dosya aynı yere bir kez: yeniden arama kopya üretmez, reddedilen aday geri gelmez.
create unique index yer_foto_onerileri_dosya on public.yer_foto_onerileri (oneri_id, kaynak_url);
create index yer_foto_onerileri_bekleyen on public.yer_foto_onerileri (oneri_id) where durum = 'bekliyor';

alter table public.yer_foto_onerileri enable row level security;
revoke all on public.yer_foto_onerileri from anon;
create policy yer_foto_onerileri_admin on public.yer_foto_onerileri for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Karar anı kendiliğinden (kapak önerisiyle aynı fonksiyon).
create trigger yer_foto_onerisi_karar_damgasi before update on public.yer_foto_onerileri
  for each row execute function public.kapak_onerisi_karar_damgasi();

-- KK3 "Onayla": dosya istemcide önce `icerik/kapak/oneri/<aynı yol>`a kopyalanır; burada fotoğraf ve atıf öneri satırına
-- yazılır, aday `onaylandi`, aynı yerin bekleyen diğer adayları `reddedildi`. Adres projenin kendi alt alan adına sabit
-- (JWT `iss`, kapak_onerisi_onayla ile aynı kural, #891 KK5). security invoker: yazma admin RLS'iyle; ayrıca açık denetim.
create function public.yer_foto_onayla(p_id uuid, p_foto_url text) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  o public.yer_foto_onerileri;
  v_atif jsonb;
  v_proje text;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select * into o from public.yer_foto_onerileri y where y.id = p_id and y.durum = 'bekliyor' for update;
  if o.id is null then
    raise exception 'bekleyen aday bulunamadı' using errcode = 'P0002';
  end if;
  v_proje := substring((select auth.jwt()) ->> 'iss' from '^https://([a-z0-9]+)\.supabase\.co/auth/v1$');
  if v_proje is null or p_foto_url is null
     or p_foto_url <> 'https://' || v_proje || '.supabase.co/storage/v1/object/public/icerik/kapak/oneri/' || o.yol then
    raise exception 'fotoğraf adresi adayın dosyası değil' using errcode = '22023';
  end if;
  v_atif := jsonb_build_object('yazar', btrim(o.yazar), 'lisans', o.lisans, 'kaynak_url', o.sayfa_url);

  update public.il_oneriler i set foto_url = p_foto_url, foto_atif = v_atif where i.id = o.oneri_id;
  if not found then
    raise exception 'öneri bulunamadı' using errcode = 'P0002';
  end if;
  update public.yer_foto_onerileri y set durum = 'onaylandi' where y.id = o.id;
  update public.yer_foto_onerileri y set durum = 'reddedildi'
    where y.oneri_id = o.oneri_id and y.durum = 'bekliyor' and y.id <> o.id;
  return jsonb_build_object('foto_url', p_foto_url, 'foto_atif', v_atif);
end;
$$;
revoke execute on function public.yer_foto_onayla(uuid, text) from public, anon;
grant execute on function public.yer_foto_onayla(uuid, text) to authenticated;

-- Hattın okuması (KK1): ilin görünür önerileri ve fotoğraf durumu (gizli yer aday almaz). Fotoğrafı ya da bekleyen adayı olan yer yeni aday almaz;
-- `bilinen` (bekleyen, onaylanan ya da reddedilen dosyalar) yeniden önerilmez. Yönetim API'sinden (postgres) çağrılır.
create function public.icerik_yer_foto_durumu(p_il text) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'osm', o.osm,
      'ad', o.ad,
      'kategori', o.kategori,
      'fotolu', o.foto_url is not null,
      'bekleyen', (select count(*) from public.yer_foto_onerileri y where y.oneri_id = o.id and y.durum = 'bekliyor'),
      'bilinen', coalesce((select jsonb_agg(y.kaynak_url) from public.yer_foto_onerileri y where y.oneri_id = o.id), '[]'::jsonb)
    ) order by o.sira), '[]'::jsonb)
  from public.il_oneriler o
  where o.il_slug = p_il and o.gorunur
$$;
revoke execute on function public.icerik_yer_foto_durumu(text) from public, anon, authenticated, service_role;

-- Hattın yazması (KK1–KK2): dosyalar kovaya konduktan sonra. Girdi {il_slug, yerler: [{osm?, ad, oneriler: [{sira, yol,
-- kaynak, kaynak_url, sayfa_url, lisans, yazar, atif}]}]}. Yer önce OSM kimliğiyle, yoksa adla (büyük/küçük harf ve baş/son
-- boşluk farkı yok) eşlenir. Fotoğrafı ya da bekleyen adayı olan yer atlanır; yer başına en çok 3 aday; aynı dosya varsa
-- eklenmez. Döner {eklenen, var_olan, eslesmeyen, atlanan}.
create function public.icerik_yer_foto_onerisi_yaz(p_veri jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_il text := p_veri ->> 'il_slug';
  v_yer jsonb;
  v_oneri public.il_oneriler;
  a jsonb;
  v_n integer;
  v_eklenen integer := 0;
  v_var integer := 0;
  v_eslesmeyen integer := 0;
  v_atlanan integer := 0;
begin
  if v_il is null or jsonb_typeof(p_veri -> 'yerler') is distinct from 'array' then
    raise exception 'veri {il_slug, yerler[]} olmalı' using errcode = '22023';
  end if;
  for v_yer in select * from jsonb_array_elements(p_veri -> 'yerler') loop
    if jsonb_typeof(v_yer -> 'oneriler') is distinct from 'array' or jsonb_array_length(v_yer -> 'oneriler') not between 1 and 3 then
      raise exception 'yer başına 1–3 aday' using errcode = '22023';
    end if;
    v_oneri := null;
    if nullif(v_yer ->> 'osm', '') is not null then
      select * into v_oneri from public.il_oneriler o where o.il_slug = v_il and o.osm = v_yer ->> 'osm' order by o.sira limit 1;
    end if;
    if v_oneri.id is null then
      select * into v_oneri from public.il_oneriler o
        where o.il_slug = v_il and lower(btrim(o.ad)) = lower(btrim(v_yer ->> 'ad')) order by o.sira limit 1;
    end if;
    if v_oneri.id is null then
      v_eslesmeyen := v_eslesmeyen + 1;
      continue;
    end if;
    if v_oneri.foto_url is not null
       or exists (select 1 from public.yer_foto_onerileri y where y.oneri_id = v_oneri.id and y.durum = 'bekliyor') then
      v_atlanan := v_atlanan + 1;
      continue;
    end if;
    for a in select * from jsonb_array_elements(v_yer -> 'oneriler') loop
      insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
        values (v_oneri.id, (a ->> 'sira')::smallint, a ->> 'yol', a ->> 'kaynak', a ->> 'kaynak_url', a ->> 'sayfa_url',
          a ->> 'lisans', a ->> 'yazar', a ->> 'atif')
        on conflict do nothing;
      get diagnostics v_n = row_count;
      v_eklenen := v_eklenen + v_n;
      v_var := v_var + 1 - v_n;
    end loop;
  end loop;
  return jsonb_build_object('eklenen', v_eklenen, 'var_olan', v_var, 'eslesmeyen', v_eslesmeyen, 'atlanan', v_atlanan);
end;
$$;
revoke execute on function public.icerik_yer_foto_onerisi_yaz(jsonb) from public, anon, authenticated, service_role;
