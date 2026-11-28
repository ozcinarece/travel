-- #663 (#658 incelemesi): 30 gün kuralının üç açığı daha (PRD §7). Google'a yeni istek yok.
--
-- Bu dosya YALNIZ TANIM: var olan satırlara dokunmaz. Var olan taslakların temizliği ve gece işine bağlama 20261220100000'de;
-- bekçi (`scripts/veri-silen.mjs`) o dosyayı durdurur. Bekçi bekleyen dosyalardan biri eşleşince hiçbirini uygulamadığı için bu
-- dosya da 20261220100000 ile (ve önceki bekleyenlerle, #644) birlikte, Ece onayıyla elle (`workflow_dispatch`) gider.
--
-- KK1: `bilinen_temizle` damgası 30 günü geçmiş öğenin `lat`/`lng`'sini boşaltır; öğe (place_id anahtarı), kategorisi ve eski
--   damgası kalır (tablolardaki gece boşaltmasıyla aynı: damga boşaltmayla silinmez, yenilenmez). Kayıtta (`rehber_taslak_kaydet`)
--   ve yayında (`rehber_yayinla`) aynı kural.
-- KK2: gece adımı `bilinen_koordinat_bosalt()` (`sehir_rehberi_taslak`; KK1 kuralı) ve gece kaydına `bilinen` sayısı. Adım bir
--   BEFORE INSERT tetikleyicisiyle bağlanır (`gece_temizligi_bilinen`, içerik adımıyla aynı düzen, 20261218000000 §5); tetikleyici
--   20261220100000'de kurulur.
-- KK3: `geziden_seyahat_ac` gezi durağının damgasını yalnız istemciden almaz: istemci damgası (yoksa now()), now() ve aynı Google
--   kimlikli gezi durağının damgasının (`gezi_duraklari`, google_30g; gece temizliğindeki gibi damgasızda gezinin `created_at`'i)
--   en küçüğü. Durak, istemcinin gönderdiği gezide (`p_seyahat.gezi_id`) aranır; gezi_id gelmezse (eski istemci, geçersiz değer)
--   aynı Google kimlikli bütün (görünen) gezi duraklarında: başka gezideki eski damga koordinatı boşaltabilir ama hiçbir zaman
--   tazeletmez (güvenli taraf). 30 günü geçtiyse mekan koordinatsız yazılır (şehirdeki #642 KK3 kuralı).

-- ---------------------------------------------------------------- KK1 (20261219000000 sürümü + 30 gün)
create or replace function public.bilinen_temizle(p_bilinen jsonb, p_varsayilan timestamptz) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.key, case
      when o.konumlu and d.damga > now() - interval '30 days' then o.oge || jsonb_build_object('google_fetched_at', d.damga)
      else o.oge || jsonb_build_object('lat', null, 'lng', null, 'google_fetched_at', d.damga)
    end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p_bilinen) = 'object' then p_bilinen else '{}'::jsonb end) e
  cross join lateral (
    select jsonb_build_object('kategori', e.value -> 'kategori', 'lat', e.value -> 'lat', 'lng', e.value -> 'lng') as oge,
           jsonb_typeof(e.value -> 'lat') = 'number' and jsonb_typeof(e.value -> 'lng') = 'number' as konumlu
  ) o
  cross join lateral (
    -- least() null'ı atlar: damgasız ve varsayılansız öğe burada null kalmalı (now() olmamalı). Varsayılan yalnız koordinatlı
    -- öğeye; koordinatsız öğe yalnız kendi damgasını taşır (boşalmış öğe eski damgasıyla kalır: ikinci geçiş aynı sonucu verir,
    -- yayında açılan konumsuz yer de eski damgayı alır, now() değil).
    select case when v.damga is not null then least(v.damga, now()) end as damga
    from (select case when o.konumlu then coalesce(public.damga_oku(e.value ->> 'google_fetched_at'), p_varsayilan)
                      else public.damga_oku(e.value ->> 'google_fetched_at') end as damga) v
  ) d
  where jsonb_typeof(e.value) = 'object';
$$;
revoke execute on function public.bilinen_temizle(jsonb, timestamptz) from public, anon;
grant execute on function public.bilinen_temizle(jsonb, timestamptz) to authenticated;

-- ---------------------------------------------------------------- KK2: gece adımı
-- `bilinen`'de KK1 kuralıyla boşalacak öğe sayısı: koordinatlı (lat ve lng sayı) ve damgası 30 günü geçmiş ya da damgasız
-- (geçersiz damga damgasız sayılır). Gece adımı ve ilk boşaltmanın son kontrolü (20261220100000) kullanır.
create function public.bilinen_suresi_gecen_sayi(p_bilinen jsonb) returns integer
language sql stable set search_path = ''
as $$
  select count(*)::integer
  from jsonb_each(case when jsonb_typeof(p_bilinen) = 'object' then p_bilinen else '{}'::jsonb end) e
  where jsonb_typeof(e.value) = 'object'
    and jsonb_typeof(e.value -> 'lat') = 'number' and jsonb_typeof(e.value -> 'lng') = 'number'
    and coalesce(public.damga_oku(e.value ->> 'google_fetched_at') <= now() - interval '30 days', true);
$$;
revoke execute on function public.bilinen_suresi_gecen_sayi(jsonb) from public, anon, authenticated, service_role;

-- Taslaklardaki süresi geçmiş (ya da damgasız) koordinatları KK1 kuralıyla boşaltır; döner: boşaltılan öğe sayısı. Yalnız
-- boşalacak öğesi olan taslağa yazılır (gereksiz yazım yok). Taslağın
-- `updated_at`'i değişmez (editörde "Taslak değişiklik var" ve eşzamanlılık damgası oynamaz). Satır kilitlenip en son hâliyle
-- okunur: aynı anda kaydeden editörün yazdığı ezilmez. İkinci çalışma bir şey değiştirmez (0). Yalnız postgres çağırır (gece işi
-- security definer).
create function public.bilinen_koordinat_bosalt() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_sayi integer := 0;
begin
  for r in
    select t.sehir_id, t.bilinen from public.sehir_rehberi_taslak t
    where public.bilinen_suresi_gecen_sayi(t.bilinen) > 0
    for update
  loop
    update public.sehir_rehberi_taslak set bilinen = public.bilinen_temizle(r.bilinen, null) where sehir_id = r.sehir_id;
    v_sayi := v_sayi + public.bilinen_suresi_gecen_sayi(r.bilinen);
  end loop;
  return v_sayi;
end;
$$;
revoke execute on function public.bilinen_koordinat_bosalt() from public, anon, authenticated, service_role;

-- Gece kaydına `bilinen` sayısı (yalnız sayı). Boş: o gece `bilinen` adımı çalışmadı ya da düştü (öbür adımlar yine kalır).
alter table public.gece_temizligi_kayit add column bilinen integer check (bilinen >= 0);

create function public.gece_temizligi_bilinen() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Adım hata verirse yalnız kendi yazdıkları geri alınır (alt işlem); gece işinin öbür adımları (places, changes, içerik) kalır.
  -- Kayıtta `bilinen` boş olur; loga yalnız hata kodu.
  begin
    new.bilinen := public.bilinen_koordinat_bosalt();
  exception when others then
    raise warning 'gece_temizligi_bilinen başarısız: %', sqlstate;
    new.bilinen := null;
  end;
  return new;
end;
$$;
revoke execute on function public.gece_temizligi_bilinen() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- KK3 (20261219000000 sürümü + durak damgası)
create or replace function public.geziden_seyahat_ac(p_seyahat jsonb, p_gun_sayisi integer, p_mekanlar jsonb, p_duraklar jsonb)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_trip uuid;
  v_bas date;
  v_son date;
  v_damga timestamptz;
  v_konumlu boolean;
  v_gezi uuid;
begin
  if auth.uid() is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  if jsonb_typeof(p_seyahat) is distinct from 'object'
     or jsonb_typeof(coalesce(p_mekanlar, '[]')) <> 'array' or jsonb_typeof(coalesce(p_duraklar, '[]')) <> 'array' then
    raise exception 'geçersiz istek' using errcode = '22023';
  end if;
  if p_gun_sayisi is null or p_gun_sayisi < 1 or p_gun_sayisi > 30 then
    raise exception 'gün sayısı 1–30 olmalı' using errcode = '22023';
  end if;
  v_bas := nullif(p_seyahat ->> 'start_date', '')::date;
  v_son := nullif(p_seyahat ->> 'end_date', '')::date;
  if (v_bas is null) <> (v_son is null) or (v_bas is not null and v_son - v_bas + 1 <> p_gun_sayisi) then
    raise exception 'tarih aralığı gün sayısıyla uyuşmuyor' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_duraklar, '[]')) x
    where coalesce((x ->> 'gun')::integer, 0) not between 1 and p_gun_sayisi
  ) then
    raise exception 'durağın günü seyahatte yok' using errcode = '22023';
  end if;

  -- #663 KK3: durak damgasının önce aranacağı gezi; yoksa ya da geçersizse null (yalnız bütün geziler).
  if pg_input_is_valid(coalesce(p_seyahat ->> 'gezi_id', ''), 'uuid') then
    v_gezi := (p_seyahat ->> 'gezi_id')::uuid;
  end if;

  -- #642 KK3: least() null'ı atlar; eşleşen içerik şehri yoksa istemcinin damgası, o da yoksa now().
  v_damga := least(
    coalesce(public.damga_oku(p_seyahat ->> 'google_fetched_at'), now()),
    now(),
    (select min(s.google_fetched_at) from public.sehirler s
      where s.place_id = p_seyahat ->> 'city_place_id' and s.konum_kaynagi = 'google_30g'));
  v_konumlu := v_damga > now() - interval '30 days';

  insert into public.trips (owner_id, name, city_place_id, city_label, country_code, lat, lng, tz, google_fetched_at, start_date, end_date)
  values (
    auth.uid(),
    nullif(left(btrim(coalesce(p_seyahat ->> 'name', '')), 80), ''),
    p_seyahat ->> 'city_place_id',
    left(p_seyahat ->> 'city_label', 80),
    nullif(p_seyahat ->> 'country_code', ''),
    case when v_konumlu then (p_seyahat ->> 'lat')::double precision end,
    case when v_konumlu then (p_seyahat ->> 'lng')::double precision end,
    p_seyahat ->> 'tz',
    v_damga,
    v_bas,
    v_son
  )
  returning id into v_trip;

  -- Tarihli seyahatte tetikleyici bütün günleri kurar; tarihsizde tek gün kurar, kalanlar burada (tarihsiz) eklenir.
  if v_bas is null and p_gun_sayisi > 1 then
    insert into public.days (trip_id, index, date)
    select v_trip, g, null from generate_series(2, p_gun_sayisi) g;
  end if;

  -- #205 KK7 · #663 KK3: koordinatın tazelik damgası gezi durağından taşınır. İstemcinin damgası (yoksa now()), now() ve aynı
  -- Google kimlikli gezi durağının damgasının en küçüğü: elle çağrılan RPC koordinata yeniden 30 gün kazandıramaz. Seçilen gezide
  -- (`gezi_id`) eşleşen durak yoksa (gezi_id yok, geçersiz, var olmayan ya da başka bir gezinin) bütün gezilerin en küçük damgası:
  -- coalesce(min(seçilen gezi), min(bütün geziler)). Hiçbir gezide durak osm/elle ya da eşleşmiyorsa istemcinin damgası. Gelecek tarihli damga now()'a iner. 30 günü geçtiyse mekan koordinatsız yazılır
  -- (#318: listede kalır, haritada pin olmaz); damga kalır.
  insert into public.places (trip_id, place_id, primary_type, lat, lng, google_fetched_at, default_minutes, added_by)
  select v_trip, m ->> 'place_id', nullif(m ->> 'primary_type', ''),
         case when k.damga > now() - interval '30 days' then (m ->> 'lat')::double precision end,
         case when k.damga > now() - interval '30 days' then (m ->> 'lng')::double precision end,
         k.damga,
         least(480, greatest(15, coalesce((m ->> 'dk')::integer, 45))), auth.uid()
  from jsonb_array_elements(coalesce(p_mekanlar, '[]')) m
  cross join lateral (
    select least(
      coalesce(public.damga_oku(m ->> 'google_fetched_at'), now()),
      now(),
      coalesce(
        (select min(coalesce(d.google_fetched_at, g.created_at))
          from public.gezi_duraklari d
          join public.gezi_gunleri gg on gg.id = d.gezi_gun_id
          join public.geziler g on g.id = gg.gezi_id
          where d.place_id = m ->> 'place_id' and d.konum_kaynagi = 'google_30g' and g.id = v_gezi),
        (select min(coalesce(d.google_fetched_at, g.created_at))
          from public.gezi_duraklari d
          join public.gezi_gunleri gg on gg.id = d.gezi_gun_id
          join public.geziler g on g.id = gg.gezi_id
          where d.place_id = m ->> 'place_id' and d.konum_kaynagi = 'google_30g'))) as damga
  ) k
  on conflict (trip_id, place_id) do nothing;

  insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
  select v_trip, d.id, p.id, x ->> 'order_key', least(480, greatest(15, coalesce((x ->> 'dk')::integer, p.default_minutes)))
  from jsonb_array_elements(coalesce(p_duraklar, '[]')) x
  join public.days d on d.trip_id = v_trip and d.index = (x ->> 'gun')::integer
  join public.places p on p.trip_id = v_trip and p.place_id = x ->> 'place_id'
  on conflict (place_ref) do nothing;

  return v_trip;
end;
$$;
