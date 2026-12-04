-- #602 KK8 · KK9 (Profil v12 takibi). Veri silme yok; Google'a istek yok; yeni alan saklanmaz.
--
-- KK8 · Koordinatı boşalmış bitmiş seyahatin şehir etiketi (`trips.city_label`) bugüne kadar yalnız ilk parçası il adıyla
--   birebir eşleşirse sayılıyordu; "Kapadokya", "Bodrum" gibi etiketler haritadan düşüyordu. Artık `il_etiketten` ile,
--   uygulamadaki il listesi eşlemesinin (`ilEslesmesi`, src/features/icerik/ilOnerileri.ts; tablo scripts/il-tablosu.mjs)
--   sırasıyla (ilk eşleşen kazanır), etiketin virgülle ayrılmış her parçasına bakılır:
--     1. il adı ("Ortahisar, Nevşehir" → Nevşehir);
--     2. rehber bölgeleri ve beldeler (`BOLGELER`, `BELDELER`: Kapadokya, Göreme, Ölüdeniz…; il listelerinde ilçe olarak
--        geçmezler);
--     3. yayındaki il listelerinin görünür önerilerindeki (`il_oneriler`, kendi verimiz) ilçe adı → o listenin ili. "Merkez",
--        resmî listede birden çok ilde geçen adlar (`RESMI_BELIRSIZ`: Kemer, Ereğli, Ortahisar…) ve listelerimizde birden çok
--        ilde geçen adlar eşleşmez.
--   2. adımdaki ve belirsiz adların listesi scripts/il-tablosu.mjs ile aynıdır; `scripts/il-tablosu.test.mjs` denetler.
--   Yalnız okuma anında hesaplanır, hiçbir şey yazılmaz. Taslak liste ve gizli öneri eşlemeye girmez.
-- KK9 · `profil_rozetleri`nin `gezilen` CTE'si üç kez kullanıldığı için Postgres onu bir kez, bütün kullanıcılar için
--   hesaplıyordu (`profil_ozeti` yalnız bir kişiyi okusa da). `not materialized` ile her alt sorguya satır içi açılır;
--   `g.user_id = pr.id` koşulu `members` taramasına iner. Sonuç aynı.

-- Şehir etiketinden il (plaka) ya da null. Yalnız bu dosyadaki görünüm çağırır; istemciye açık değil.
create function public.il_etiketten(p text) returns smallint
language sql stable security definer set search_path = ''
as $$
  with parca as (
    select public.il_adi_sade(x.p) as k, x.sira
    from regexp_split_to_table(coalesce(p, ''), ',') with ordinality as x (p, sira)
  ),
  sabit (k, il_slug) as (values
    -- il-tablosu: BELDELER, BOLGELER
    ('goreme', 'nevsehir'), ('uchisar', 'nevsehir'), ('uzungol', 'trabzon'), ('ayder', 'rize'), ('oludeniz', 'mugla'),
    ('dalyan', 'mugla'), ('kapadokya', 'nevsehir'), ('safranbolu', 'karabuk'), ('amasra', 'bartin'), ('sapanca', 'sakarya')
  ),
  belirsiz (k) as (select unnest(array[
    -- il-tablosu: "merkez" + RESMI_BELIRSIZ
    'merkez',
    'aksu', 'akyaka', 'altinyayla', 'ayvacik', 'aydincik', 'bayat', 'bozkurt', 'edremit', 'eregli', 'golbasi', 'gonen', 'kale',
    'kemer', 'koprubasi', 'ortakoy', 'ortahisar', 'pazar', 'pinarbasi', 'saray', 'ulubey', 'yenice', 'yenipazar', 'yenisehir',
    'yesilyurt'
  ]))
  select coalesce(
    (select i.plaka from parca, public.iller i where i.slug = parca.k order by parca.sira limit 1),
    (select i.plaka from parca join sabit on sabit.k = parca.k join public.iller i on i.slug = sabit.il_slug
      order by parca.sira limit 1),
    (select y.plaka from (
       select parca.sira, min(i.plaka) as plaka
       from parca
       join public.il_oneriler o on o.ilce is not null and o.gorunur and public.il_adi_sade(o.ilce) = parca.k
       join public.il_listeleri l on l.il_slug = o.il_slug and l.yayinda
       join public.iller i on i.slug = o.il_slug
       where parca.k not in (select k from belirsiz)
       group by parca.sira
       having count(distinct i.plaka) = 1) y
     order by y.sira limit 1))
$$;
revoke all on function public.il_etiketten(text) from public, anon, authenticated;

create or replace view public.gidilen_iller as
  select distinct x.user_id, x.plaka
  from (
    -- Bitmiş seyahatin şehri: koordinattan; koordinat boşaldıysa şehir etiketinden (kendi verimizle).
    select m.user_id, coalesce(public.il_bul(t.lat, t.lng), public.il_etiketten(t.city_label)) as plaka
    from public.members m
    join public.trips t on t.id = m.trip_id
    where public.seyahat_bitti(t.end_date, t.tz) and (t.country_code is null or t.country_code = 'TR')
    union all
    -- Gezilen durak: koordinatı olan, atlanmamış durak.
    select m.user_id, public.il_bul(p.lat, p.lng)
    from public.members m
    join public.trips t on t.id = m.trip_id
    join public.stops s on s.trip_id = t.id and not s.skipped
    join public.places p on p.id = s.place_ref
    where public.seyahat_bitti(t.end_date, t.tz) and (t.country_code is null or t.country_code = 'TR') and p.lat is not null
  ) x
  where x.plaka is not null;
revoke all on public.gidilen_iller from public, anon, authenticated;

create or replace view public.profil_rozetleri as
  with gezilen as not materialized (
    select distinct m.user_id, p.place_id
    from public.members m
    join public.trips t on t.id = m.trip_id
    join public.stops s on s.trip_id = t.id and not s.skipped
    join public.places p on p.id = s.place_ref
    where public.seyahat_bitti(t.end_date, t.tz)
  )
  select pr.id as user_id,
    (select count(*) from gezilen g where g.user_id = pr.id and exists (
       select 1 from public.il_oneriler o where o.place_id = g.place_id and o.gorunur and o.kategori in ('yemek', 'tatli_kahve')))::integer as lezzet,
    (select count(*) from gezilen g where g.user_id = pr.id and exists (
       select 1 from public.il_oneriler o where o.place_id = g.place_id and o.gorunur and o.kategori = 'doga'))::integer as doga,
    (select count(*) from gezilen g where g.user_id = pr.id and exists (
       select 1 from public.il_oneriler o where o.place_id = g.place_id and o.gorunur and o.kategori in ('muze', 'tarih')))::integer as kultur,
    -- Aynı yol arkadaşı kümesiyle yapılan bitmiş gezi sayısının en büyüğü (tek başına gezi sayılmaz).
    (select coalesce(max(e.n), 0) from (
       select count(*) as n from (
         select t.id, array_agg(o.user_id order by o.user_id) as kume
         from public.members m
         join public.trips t on t.id = m.trip_id
         join public.members o on o.trip_id = t.id and o.user_id <> m.user_id
         where m.user_id = pr.id and public.seyahat_bitti(t.end_date, t.tz)
         group by t.id) k
       group by k.kume) e)::integer as ekip,
    (select count(*) from public.trips t where t.owner_id = pr.id
       and exists (select 1 from public.members o where o.trip_id = t.id and o.user_id <> pr.id))::integer as planci
  from public.profiles pr;
revoke all on public.profil_rozetleri from public, anon, authenticated;
