-- #995 Test kullanıcısı: her gün gerçek web uygulamasını kullanan test hesabı (iş akışı `test-kullanicisi`).
--
-- KK4 · izolasyon:
-- 1. `profiles.test_hesabi` (varsayılan false). Yalnız sunucu (service_role / postgres) değiştirir; istemci rolleri
--    (anon, authenticated) kendi satırında bile true yapamaz, true olanı da geri alamaz (tetikleyici, 42501).
-- 2. Metrik ve büyüme sayımları test hesaplarını saymaz: sayımlar olay / seyahat / paylaşım tablolarını doğrudan değil,
--    test hesaplarını süzen `sayim_*` görünümlerinden okur. Bu, kullanıcıya görünen iki sayımı da kapsar: gezinin "N kişi aldı"
--    sayısı (gezi_alinma_sayisi) ve BO ana sayfa "en çok alınan" seçimi (ana_sayfa_en_cok_alinan) test hesaplarının
--    alımlarını saymaz. Diğer ürün davranışı (ör. profil kapağı, davet amacı) ham tabloyu okumaya devam eder; test hesabı
--    uygulamayı gerçek kullanıcı gibi görür. Yeniden tanımlanan sayımlar (gövdeler önceki son
--    tanımlarla aynı, yalnız kaynak tablo adı değişti): yonetim_genel_temel (20261031, 20261101'de yeniden adlandırıldı),
--    yonetim_paylasim_hunisi (20261223), yonetim_olcum_hunisi (20261231200000), gezi_alinma_sayisi (20261028),
--    ana_sayfa_en_cok_alinan (20261019). Bu fonksiyonları yeniden tanımlayan migration `sayim_*` görünümlerini korumalı.
-- 3. `test_gezilerini_temizle()`: koşu başında (ve sonunda) test hesabının kendi oturumuyla çağrılır. Yalnız
--    `test_hesabi = true` olan çağıranın SAHİBİ olduğu seyahatleri siler; security invoker olduğu için RLS'in zaten izin
--    verdiğinin (sahip kendi seyahatini silebilir, trips_delete) ötesine geçemez. Test olmayan hesapta hiçbir şey yapmaz.
-- Veri silen ifade yok: silme yalnız fonksiyon gövdesinde ve bu dosyada çağrılmıyor (scripts/veri-silen.mjs).

alter table public.profiles add column if not exists test_hesabi boolean not null default false;
comment on column public.profiles.test_hesabi is
  '#995: test kullanıcısı hesabı (iş akışı test-kullanicisi). Metrik ve büyüme sayımlarına girmez; yalnız sunucu değiştirir.';
create index if not exists profiles_test_hesabi_idx on public.profiles (id) where test_hesabi;

-- ---------------------------------------------------------------- yalnız sunucu değiştirir

create or replace function public.test_hesabi_korunur() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if ((tg_op = 'INSERT' and new.test_hesabi) or (tg_op = 'UPDATE' and new.test_hesabi is distinct from old.test_hesabi))
     and current_user in ('anon', 'authenticated') then
    raise exception 'test_hesabi yalnız sunucu tarafından değiştirilir' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.test_hesabi_korunur() from public, anon, authenticated;

create trigger profiles_test_hesabi_korunur
before insert or update on public.profiles
for each row execute function public.test_hesabi_korunur();

-- ---------------------------------------------------------------- sayım görünümleri (test hesapları hariç)

-- security_invoker: görünüm, okuyanın yetkisiyle çalışır. Sayım fonksiyonları security definer (sahip postgres) olduğu için
-- bütün satırları görür; istemci rollerine görünüm hiç açılmaz.
create view public.sayim_olaylari with (security_invoker = true) as
  select o.id, o.user_id, o.tur, o.hedef_id, o.meta, o.created_at
  from public.olaylar o
  where not exists (select 1 from public.profiles p where p.id = o.user_id and p.test_hesabi);

create view public.sayim_seyahatleri with (security_invoker = true) as
  select t.id, t.owner_id, t.created_at
  from public.trips t
  where not exists (select 1 from public.profiles p where p.id = t.owner_id and p.test_hesabi);

create view public.sayim_paylasimlari with (security_invoker = true) as
  select g.id, g.trip_id, g.olusturan, g.acilma_sayisi, g.created_at
  from public.gezi_paylasim g
  where not exists (select 1 from public.profiles p where p.id = g.olusturan and p.test_hesabi);

revoke all on public.sayim_olaylari, public.sayim_seyahatleri, public.sayim_paylasimlari from public, anon, authenticated;
comment on view public.sayim_olaylari is '#995: metrik sayımları için olaylar, test hesapları hariç.';
comment on view public.sayim_seyahatleri is '#995: metrik sayımları için seyahatler, test hesaplarının seyahatleri hariç.';
comment on view public.sayim_paylasimlari is '#995: metrik sayımları için paylaşım linkleri, test hesaplarının linkleri hariç.';

-- ---------------------------------------------------------------- sayımlar (gövdeler aynı, kaynak sayım görünümleri)

create or replace function public.yonetim_genel_temel(p_gun integer default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Istanbul';
  v_bugun date := (now() at time zone v_tz)::date;
  -- Dönem: Bugün = Türkiye günü başından şimdiye; 7 / 30 gün = son N gün. Önceki dönem aynı uzunlukta bir dönem önce:
  -- Bugün için dün aynı saate kadar (sabah, dünün tamamıyla kıyaslanmasın).
  v_kayma interval := make_interval(days => p_gun);
  v_bas timestamptz := case when p_gun = 1 then v_bugun::timestamp at time zone v_tz else now() - make_interval(days => p_gun) end;
  v_onceki_bas timestamptz := v_bas - v_kayma;
  v_onceki_son timestamptz := now() - v_kayma;
  v_hafta date := date_trunc('week', now() at time zone v_tz)::date;
  v_hafta_bas timestamptz := v_hafta::timestamp at time zone v_tz;
  sonuc jsonb;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_gun not in (1, 7, 30) then
    raise exception 'dönem 1, 7 ya da 30 gün' using errcode = '22023';
  end if;

  with
  -- Kullanıcının ilk planı (her kullanıcı bir kez); süre sihirbaz ekranından planın yazılmasına (meta.sure_sn).
  -- meta istemciden gelir: yalnız sayı ve 0–3600 sn okunur (bozuk değer özeti düşürmez, saatlerce açık kalan sihirbaz kırpılır).
  ilk_plan as (
    select distinct on (o.user_id) o.user_id, o.created_at,
      case when jsonb_typeof(o.meta -> 'sure_sn') = 'number' then (o.meta ->> 'sure_sn')::numeric end as sure
    from public.sayim_olaylari o where o.tur = 'plan_kuruldu'
    order by o.user_id, o.created_at
  ),
  donem_ilk as (select sure from ilk_plan where created_at > v_bas and sure between 0 and 3600),
  kurulan as (select t.id from public.sayim_seyahatleri t where t.created_at > v_bas),
  paylasilan as (
    select distinct o.hedef_id from public.sayim_olaylari o
    where o.tur = 'davet_paylasildi' and o.hedef_id in (select id from kurulan)
  ),
  katilan as (
    select distinct o.hedef_id from public.sayim_olaylari o
    where o.tur = 'davet_katildi' and o.hedef_id in (select hedef_id from paylasilan)
  ),
  alinan as (
    select o.hedef_id, count(distinct o.user_id) as sayi
    from public.sayim_olaylari o where o.tur = 'gezi_alindi' and o.created_at > v_bas and o.hedef_id is not null
    group by o.hedef_id
  ),
  gunler as (select (v_hafta + i)::date as gun from generate_series(0, 6) i),
  -- Bu haftanın olayları tek taramada günlere göre.
  hafta_olay as (
    select (o.created_at at time zone v_tz)::date as gun,
      count(*) filter (where o.tur = 'plan_kuruldu') as plan,
      count(*) filter (where o.tur = 'davet_katildi') as katilim
    from public.sayim_olaylari o
    where o.tur in ('plan_kuruldu', 'davet_katildi') and o.created_at >= v_hafta_bas
    group by 1
  ),
  sayac as (
    select
      case
        when s.fonksiyon in ('places-full', 'places-light', 'places-nearby', 'places-autocomplete', 'resolve-link') then 'mekan'
        when s.fonksiyon = 'places-photo' then 'foto'
        when s.fonksiyon in ('route-legs', 'route-matrix') then 'rota'
        when s.fonksiyon = 'places-reviews' then 'yorum'
      end as kalem,
      s.google
    from public.api_sayac s where s.gun = v_bugun
  ),
  -- Uygulamada görünen bölümler (#156 `gizli` sütunu; o migration'dan önce de çalışsın diye satırdan okunur).
  gorunen as (
    select r.id, r.sehir_id, r.yazi_md from public.sehir_rehberi r where not coalesce((to_jsonb(r) ->> 'gizli')::boolean, false)
  ),
  sehir_bolum as (
    select r.sehir_id, count(*) as bolum,
      count(*) filter (where nullif(btrim(regexp_replace(coalesce(r.yazi_md, ''), '^#\s+[^\n]*\n*', ''), E' \t\r\n'), '') is null) as bos
    from gorunen r group by r.sehir_id
  ),
  sehir_mekan as (
    select r.sehir_id, count(distinct m.place_id) as mekan
    from gorunen r join public.icerik_mekanlari m on m.sahip_tur = 'rehber' and m.sahip_id = r.id
    group by r.sehir_id
  )
  select jsonb_build_object(
    'donem', p_gun,
    'ilk_plan', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari where tur = 'plan_kuruldu'),
      'n', (select count(*) from donem_ilk),
      'medyan_sn', (select percentile_cont(0.5) within group (order by sure) from donem_ilk)),
    'davet', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari where tur = 'davet_paylasildi'),
      'kurulan', (select count(*) from kurulan),
      'paylasilan', (select count(*) from paylasilan),
      'katilan', (select count(*) from katilan),
      'katilim_olay_var', exists (select 1 from public.sayim_olaylari where tur = 'davet_katildi')),
    'plan', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari where tur = 'plan_kuruldu'),
      'sayi', (select count(*) from public.sayim_olaylari where tur = 'plan_kuruldu' and created_at > v_bas),
      'onceki', (select count(*) from public.sayim_olaylari where tur = 'plan_kuruldu' and created_at > v_onceki_bas and created_at <= v_onceki_son)),
    'gezi', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari where tur = 'gezi_alindi'),
      'sayi', (select coalesce(sum(sayi), 0) from alinan),
      'en_cok', (select g.baslik from alinan a join public.geziler g on g.id = a.hedef_id order by a.sayi desc, g.baslik limit 1)),
    'hafta', (select jsonb_agg(jsonb_build_object('gun', g.gun, 'plan', coalesce(h.plan, 0), 'katilim', coalesce(h.katilim, 0)) order by g.gun)
      from gunler g left join hafta_olay h on h.gun = g.gun),
    'hafta_olay_var', exists (select 1 from public.sayim_olaylari where tur in ('plan_kuruldu', 'davet_katildi')),
    'google', jsonb_build_object(
      'mekan', (select coalesce(sum(google), 0) from sayac where kalem = 'mekan'),
      'foto', (select coalesce(sum(google), 0) from sayac where kalem = 'foto'),
      'rota', (select coalesce(sum(google), 0) from sayac where kalem = 'rota'),
      'yorum', (select coalesce(sum(google), 0) from sayac where kalem = 'yorum'),
      'butce', (select (deger #>> '{}')::numeric from public.yonetim_ayarlari where anahtar = 'google_gunluk_butce'),
      'fiyat', (select deger from public.yonetim_ayarlari where anahtar = 'google_birim_fiyat'),
      'yorum_sinir', (select (deger #>> '{}')::integer from public.yonetim_ayarlari where anahtar = 'yorum_gunluk_sinir')),
    'en_cok_alinan', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'baslik', e.baslik, 'kapak_url', e.kapak_url, 'sayi', e.sayi) order by e.sayi desc, e.baslik), '[]'::jsonb)
      from (select g.id, g.baslik, g.kapak_url, a.sayi from alinan a join public.geziler g on g.id = a.hedef_id order by a.sayi desc, g.baslik limit 3) e),
    'icerik', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'ad', s.ad,
        'kapak', s.kapak_url is not null, 'genis_kapak', s.genis_kapak_url is not null,
        'bolum', coalesce(b.bolum, 0), 'bos_bolum', coalesce(b.bos, 0), 'mekan', coalesce(m.mekan, 0),
        'gezi', (select count(*) from public.geziler g where g.sehir_id = s.id and public.gezi_yayinda(g.id))
      ) order by s.ad), '[]'::jsonb)
      from public.sehirler s left join sehir_bolum b on b.sehir_id = s.id left join sehir_mekan m on m.sehir_id = s.id
      where s.yayin)
  ) into sonuc;
  return sonuc;
end;
$$;

create or replace function public.yonetim_paylasim_hunisi(p_gun integer default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Istanbul';
  v_bugun date := (now() at time zone v_tz)::date;
  v_kayma interval := make_interval(days => p_gun);
  v_bas timestamptz := case when p_gun = 1 then v_bugun::timestamp at time zone v_tz else now() - make_interval(days => p_gun) end;
  v_onceki_bas timestamptz := v_bas - v_kayma;
  v_onceki_son timestamptz := now() - v_kayma;
  sonuc jsonb;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_gun not in (1, 7, 30) then
    raise exception 'dönem 1, 7 ya da 30 gün' using errcode = '22023';
  end if;

  with
  donem_link as (select g.id, g.acilma_sayisi from public.sayim_paylasimlari g where g.created_at > v_bas),
  onceki_link as (select g.id from public.sayim_paylasimlari g where g.created_at > v_onceki_bas and g.created_at <= v_onceki_son)
  select jsonb_build_object(
    'donem', p_gun,
    'olay_var', exists (select 1 from public.sayim_paylasimlari),
    'link', (select count(*) from donem_link),
    'tekrar', (select count(*) from public.sayim_olaylari o
      where o.tur = 'paylasim_olustu' and o.created_at > v_bas and o.meta -> 'tekrar' = 'true'::jsonb),
    'acilis', (select coalesce(sum(acilma_sayisi), 0) from donem_link),
    'alinan', (select count(*) from public.sayim_olaylari o
      where o.tur = 'paylasimdan_alindi' and o.hedef_id in (select id from donem_link)),
    'alinan_onceki', (select count(*) from public.sayim_olaylari o
      where o.tur = 'paylasimdan_alindi' and o.hedef_id in (select id from onceki_link))
  ) into sonuc;
  return sonuc;
end;
$$;

create or replace function public.yonetim_olcum_hunisi(p_gun integer default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Istanbul';
  v_bugun date := (now() at time zone v_tz)::date;
  v_bas timestamptz := case when p_gun = 1 then v_bugun::timestamp at time zone v_tz else now() - make_interval(days => p_gun) end;
  sonuc jsonb;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_gun not in (1, 7, 30) then
    raise exception 'dönem 1, 7 ya da 30 gün' using errcode = '22023';
  end if;

  with
  ilk_plan as (
    select distinct on (o.user_id) o.created_at,
      case when jsonb_typeof(o.meta -> 'ilk_acilistan_sn') = 'number' then (o.meta ->> 'ilk_acilistan_sn')::numeric end as sn
    from public.sayim_olaylari o where o.tur = 'plan_kuruldu'
    order by o.user_id, o.created_at
  ),
  donem_ilk as (select sn from ilk_plan where created_at > v_bas and sn >= 0),
  yol as (select o.tur from public.sayim_olaylari o where o.tur in ('yol_acildi', 'yol_oy', 'yol_taslak') and o.created_at > v_bas)
  select jsonb_build_object(
    'donem', p_gun,
    'ilk_acilis', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari o where o.tur = 'plan_kuruldu' and o.meta ? 'ilk_acilistan_sn'),
      'n', (select count(*) from donem_ilk),
      'medyan_sn', (select round(percentile_cont(0.5) within group (order by sn))::integer from donem_ilk),
      'alti', (select count(*) from donem_ilk where sn < 180)),
    'yol', jsonb_build_object(
      'olay_var', exists (select 1 from public.sayim_olaylari o where o.tur in ('yol_acildi', 'yol_oy', 'yol_taslak')),
      'acildi', (select count(*) from yol where tur = 'yol_acildi'),
      'oy', (select count(*) from yol where tur = 'yol_oy'),
      'taslak', (select count(*) from yol where tur = 'yol_taslak'))
  ) into sonuc;
  return sonuc;
end;
$$;

create or replace function public.gezi_alinma_sayisi(p_gezi uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(distinct o.user_id)::integer
  from public.sayim_olaylari o
  where o.tur = 'gezi_alindi' and o.hedef_id = p_gezi
    and public.gezi_yayinda(p_gezi);
$$;

create or replace function public.ana_sayfa_en_cok_alinan(p_gun integer default 30) returns uuid
language sql stable security definer set search_path = ''
as $$
  select g.id
  from public.geziler g
  join public.sehirler s on s.id = g.sehir_id
  left join public.sayim_olaylari o on o.hedef_id = g.id and o.tur = 'gezi_alindi' and o.created_at > now() - make_interval(days => p_gun)
  where g.yayin and s.yayin and (g.yayin_at is null or g.yayin_at <= now())
  group by g.id, g.sira, g.created_at
  order by count(o.id) desc, g.sira asc nulls last, g.created_at desc
  limit 1;
$$;

-- ---------------------------------------------------------------- koşu başı temizliği

create or replace function public.test_gezilerini_temizle() returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  v_sayi integer := 0;
begin
  if auth.uid() is null
     or not exists (select 1 from public.profiles p where p.id = auth.uid() and p.test_hesabi) then
    return 0;
  end if;
  delete from public.trips t where t.owner_id = auth.uid() and public.is_owner(t.id);
  get diagnostics v_sayi = row_count;
  return v_sayi;
end;
$$;
revoke all on function public.test_gezilerini_temizle() from public, anon;
grant execute on function public.test_gezilerini_temizle() to authenticated;
comment on function public.test_gezilerini_temizle() is
  '#995: test hesabı (profiles.test_hesabi) kendi sahibi olduğu seyahatleri siler; başka hesapta 0 döner, hiçbir şey silmez.';
