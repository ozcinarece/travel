-- #1137 (#1136 küçükleri). Veri silme yok; Google'a istek yok; yeni alan saklanmaz. #602 KK8'e göre bir performans, bir sıralama farkı:
--
-- KK1 · Tek çağrı. `gidilen_iller`de `coalesce(il_bul(...), il_etiketten(...))` alt sorgudan dışarı açılınca hem seçimde hem
--   `plaka is not null` süzgecinde ayrı hesaplanıyordu. İl artık `offset 0`'lı bir lateral alt sorguda bir kez hesaplanır;
--   koordinatı boş gezide `il_etiketten` satır başına bir kez çalışır (koordinat varsa hiç çalışmaz).
-- KK2 · Eşleme sırası uygulamayla aynı (`ilEslesmesi`, src/features/icerik/ilOnerileri.ts): önce herhangi bir parçadaki il adı,
--   sonra parça sırasıyla bölge/belde ya da ilçe (ilk eşleşen parça kazanır). Önceden bütün parçalarda bölge/belde, sonra ilçe
--   aranıyordu; "Bodrum, Kapadokya" Nevşehir sayılıyordu, artık ilk parçanın ili Muğla.
--   Bölge, belde ve belirsiz ad listeleri scripts/il-tablosu.mjs ile aynıdır; `scripts/il-tablosu.test.mjs` en son tanımı denetler.

create or replace function public.il_etiketten(p text) returns smallint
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
    -- 1. Herhangi bir parçadaki il adı (uygulamada `parcalar.find((p) => ILLER[p])`).
    (select i.plaka from parca, public.iller i where i.slug = parca.k order by parca.sira limit 1),
    -- 2. Parça sırasıyla bölge/belde ya da yayındaki listelerde tek ilde geçen ilçe (uygulamada `ILCE_ILI`).
    (select y.plaka from (
       select parca.sira, i.plaka
       from parca
       join sabit on sabit.k = parca.k
       join public.iller i on i.slug = sabit.il_slug
       union all
       select parca.sira, min(i.plaka)
       from parca
       join public.il_oneriler o on o.ilce is not null and o.gorunur and public.il_adi_sade(o.ilce) = parca.k
       join public.il_listeleri l on l.il_slug = o.il_slug and l.yayinda
       join public.iller i on i.slug = o.il_slug
       where parca.k not in (select k from belirsiz) and parca.k not in (select k from sabit)
       group by parca.sira
       having count(distinct i.plaka) = 1) y
     order by y.sira limit 1))
$$;
revoke all on function public.il_etiketten(text) from public, anon, authenticated;

create or replace view public.gidilen_iller as
  select distinct x.user_id, x.plaka
  from (
    -- Bitmiş seyahatin şehri: koordinattan; koordinat boşaldıysa şehir etiketinden (kendi verimizle). `offset 0` alt sorgunun
    -- dışarı açılmasını engeller; il bir kez hesaplanır (KK1).
    select m.user_id, e.plaka
    from public.members m
    join public.trips t on t.id = m.trip_id
    cross join lateral (
      select coalesce(public.il_bul(t.lat, t.lng), public.il_etiketten(t.city_label)) as plaka offset 0) e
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
