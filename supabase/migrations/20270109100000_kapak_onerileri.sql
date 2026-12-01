-- #882 KK2: kapak fotoğrafı önerileri. Rehber plan dosyasına lisanslı öneri yazar (`kapak_onerileri`, KK1); içerik hattı
-- (`yukle` ya da `kapak-oneri`) runner'da indirir, uzun kenarı ≤ 1600 px WebP yapar ve ÖZEL `kapak-aday` kovasına koyar;
-- burada bir satır tutulur. Ece BO'da onaylayınca dosya herkese açık `icerik` kovasına kopyalanır ve gezinin ya da şehrin
-- kapağı olur (atıf `kapak_atif`'e yazılır). Adaylar uygulamaya görünmez: tablo ve kova yalnız admin; uygulama rolleri okuyamaz.
-- Google fotoğrafı hiç girmez (PRD §7): kaynak yalnız Wikimedia Commons ya da Pexels; adresler kısıtla denetlenir.
-- Veri silen ifade yok (scripts/veri-silen.mjs). Yabancı anahtardaki `on delete cascade`: gezi ya da şehir silinince
-- önerisi de gider (bekçi bunu veri silme saymaz; yeni tablo, mevcut veriye dokunmaz). supabase-migrate dosyayı ve
-- schema_migrations kaydını tek istekte (tek işlem) uygular: bir ifade düşerse hiçbiri kalmaz.

create table public.kapak_onerileri (
  id uuid primary key default gen_random_uuid(),
  gezi_id uuid references public.geziler (id) on delete cascade,
  sehir_id uuid references public.sehirler (id) on delete cascade,
  -- Plandaki sıra (1–3): BO önerileri bu sırayla gösterir.
  sira smallint not null check (sira between 1 and 3),
  -- `kapak-aday` kovasındaki dosya: <gezi|sehir>/<slug>/<24 hex>.webp
  yol text not null check (yol ~ '^(gezi|sehir)/[a-z0-9-]{2,80}/[0-9a-f]{24}\.webp$'),
  kaynak text not null check (kaynak in ('commons', 'pexels')),
  -- Dosyanın kendisi ve sayfası; yalnız Commons ve Pexels adresleri (Google adresi kısıta takılır).
  kaynak_url text not null check (char_length(kaynak_url) <= 500 and (
    (kaynak = 'commons' and kaynak_url ~ '^https://upload\.wikimedia\.org/')
    or (kaynak = 'pexels' and kaynak_url ~ '^https://images\.pexels\.com/photos/'))),
  sayfa_url text not null check (char_length(sayfa_url) <= 500 and (
    (kaynak = 'commons' and sayfa_url ~ '^https://commons\.wikimedia\.org/wiki/File:')
    or (kaynak = 'pexels' and sayfa_url ~ '^https://www\.pexels\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?photo/'))),
  -- Yalnız ticari kullanıma açık lisanslar (KK1); NC/ND burada da reddedilir.
  lisans text not null check (
    (kaynak = 'commons' and lisans ~ '^(CC0|PD|CC BY(-SA)?( [1-4]\.[05])?)$')
    or (kaynak = 'pexels' and lisans = 'Pexels')),
  yazar text not null check (char_length(btrim(yazar)) between 1 and 200),
  atif text not null check (char_length(btrim(atif)) between 1 and 300),
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  created_at timestamptz not null default now(),
  karar_at timestamptz,
  check (num_nonnulls(gezi_id, sehir_id) = 1)
);

comment on table public.kapak_onerileri is
  '#882: Rehber''in lisanslı kapak önerileri (Commons / Pexels). Dosya özel kapak-aday kovasında; onaylanınca icerik kovasına kopyalanır. Yalnız admin.';

-- Aynı dosya aynı hedefe bir kez: yeniden yükleme kopya üretmez, reddedilen öneri geri gelmez.
create unique index kapak_onerileri_gezi_dosya on public.kapak_onerileri (gezi_id, kaynak_url) where gezi_id is not null;
create unique index kapak_onerileri_sehir_dosya on public.kapak_onerileri (sehir_id, kaynak_url) where sehir_id is not null;
create index kapak_onerileri_bekleyen on public.kapak_onerileri (durum) where durum = 'bekliyor';

alter table public.kapak_onerileri enable row level security;
revoke all on public.kapak_onerileri from anon;
create policy kapak_onerileri_admin on public.kapak_onerileri for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Karar anı kendiliğinden: durum değişince damga.
create function public.kapak_onerisi_karar_damgasi() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.durum is distinct from old.durum then
    new.karar_at := case when new.durum = 'bekliyor' then null else now() end;
  end if;
  return new;
end;
$$;
create trigger kapak_onerisi_karar_damgasi before update on public.kapak_onerileri
  for each row execute function public.kapak_onerisi_karar_damgasi();

-- Özel aday kovası: herkese açık okuma YOK. Hat service_role ile yazar; admin BO'da imzalı adresle görür ve onaylarken
-- `icerik` kovasına kopyalar (kopyalama kaynağı okuma ister). Yazma, değiştirme, silme politikası yok (yalnız service_role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kapak-aday', 'kapak-aday', false, 5242880, array['image/webp'])
on conflict (id) do nothing;
create policy kapak_aday_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'kapak-aday' and (select public.is_admin()));

-- KK3 "Onayla": öneri kapak olur (dosya istemcide önce `icerik/kapak/oneri/<aynı ad>`a kopyalanır), atıf kaydedilir,
-- öneri `onaylandi`; aynı hedefin bekleyen diğer önerileri `reddedildi` (hedef "Kapak bekleyenler"den düşer).
-- security invoker: yazma admin RLS'iyle; ayrıca açık denetim. Kapak adresi önerinin dosya adından türemeli.
create function public.kapak_onerisi_onayla(p_id uuid, p_kapak_url text) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  o public.kapak_onerileri;
  v_atif jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select * into o from public.kapak_onerileri k where k.id = p_id and k.durum = 'bekliyor' for update;
  if o.id is null then
    raise exception 'bekleyen öneri bulunamadı' using errcode = 'P0002';
  end if;
  -- Adres tam olarak https://<proje>.supabase.co/storage/v1/object/public/icerik/kapak/oneri/<önerinin yolu> olmalı: başka
  -- sunucu, başka kova ya da başka dosya kapak yapılamaz (proje adı SQL'de bilinmez; Supabase alan adına sabitlenir).
  if p_kapak_url is null or p_kapak_url !~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/icerik/kapak/oneri/'
     or substr(p_kapak_url, strpos(p_kapak_url, '/icerik/kapak/oneri/') + char_length('/icerik/kapak/oneri/')) <> o.yol then
    raise exception 'kapak adresi önerinin dosyası değil' using errcode = '22023';
  end if;
  v_atif := jsonb_build_object('yazar', btrim(o.yazar), 'lisans', o.lisans, 'kaynak_url', o.sayfa_url);

  if o.gezi_id is not null then
    update public.geziler g set kapak_url = p_kapak_url, kapak_atif = v_atif where g.id = o.gezi_id;
  else
    update public.sehirler s set kapak_url = p_kapak_url, kapak_atif = v_atif where s.id = o.sehir_id;
  end if;
  if not found then
    raise exception 'hedef bulunamadı' using errcode = 'P0002';
  end if;

  update public.kapak_onerileri k set durum = 'onaylandi' where k.id = o.id;
  update public.kapak_onerileri k set durum = 'reddedildi'
    where k.durum = 'bekliyor' and k.id <> o.id
      and (k.gezi_id = o.gezi_id or k.sehir_id = o.sehir_id);
  return jsonb_build_object('kapak_url', p_kapak_url, 'kapak_atif', v_atif);
end;
$$;
revoke execute on function public.kapak_onerisi_onayla(uuid, text) from public, anon;
grant execute on function public.kapak_onerisi_onayla(uuid, text) to authenticated;

-- KK2: içerik hattı önerileri yazar (dosya kovaya konduktan sonra). Hedef slug'la; aynı dosya varsa atlanır (durumu ne
-- olursa olsun: reddedilen geri gelmez). Döner {eklenen, var_olan}. Yönetim API'sinden (postgres) çağrılır.
create function public.icerik_kapak_onerisi_yaz(p_veri jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_gezi uuid;
  v_sehir uuid;
  v_eklenen integer := 0;
  v_toplam integer := 0;
  v_n integer;
  o jsonb;
begin
  if jsonb_typeof(p_veri) is distinct from 'object' or jsonb_typeof(p_veri -> 'oneriler') is distinct from 'array' then
    raise exception 'veri {hedef, slug, oneriler[]} olmalı' using errcode = '22023';
  end if;
  if p_veri ->> 'hedef' = 'gezi' then
    select g.id into v_gezi from public.geziler g where g.slug = p_veri ->> 'slug';
    if v_gezi is null then raise exception 'gezi bulunamadı: %', p_veri ->> 'slug' using errcode = 'P0002'; end if;
  elsif p_veri ->> 'hedef' = 'sehir' then
    select s.id into v_sehir from public.sehirler s where s.slug = p_veri ->> 'slug';
    if v_sehir is null then raise exception 'şehir bulunamadı: %', p_veri ->> 'slug' using errcode = 'P0002'; end if;
  else
    raise exception 'hedef gezi ya da sehir olmalı' using errcode = '22023';
  end if;
  if jsonb_array_length(p_veri -> 'oneriler') > 3 then
    raise exception 'en çok 3 öneri' using errcode = '22023';
  end if;

  for o in select * from jsonb_array_elements(p_veri -> 'oneriler') loop
    v_toplam := v_toplam + 1;
    insert into public.kapak_onerileri (gezi_id, sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
      values (v_gezi, v_sehir, (o ->> 'sira')::smallint, o ->> 'yol', o ->> 'kaynak', o ->> 'kaynak_url', o ->> 'sayfa_url',
        o ->> 'lisans', o ->> 'yazar', o ->> 'atif')
      on conflict do nothing;
    get diagnostics v_n = row_count;
    v_eklenen := v_eklenen + v_n;
  end loop;
  return jsonb_build_object('eklenen', v_eklenen, 'var_olan', v_toplam - v_eklenen);
end;
$$;
revoke execute on function public.icerik_kapak_onerisi_yaz(jsonb) from public, anon, authenticated, service_role;
