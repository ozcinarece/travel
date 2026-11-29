-- #667 KK2: "Planın hazır" davetiye kartı linki açan kişide (web davet sayfası /r/{token}) ve Open Graph önizleme görselinde
-- (Edge Function `davetiye-gorsel`) de aynı görünür.
--
-- Kartın gün çubukları (dolgu = günün süresi / 8 sa) uygulamanın tempo hesabından gelir (yürüyüş ve araç bacakları, rota
-- önbelleği dahil); sunucuda yeniden hesaplanmaz. Uygulama, Plan sekmesi açıkken hesapladığı çubukların SAYILARINI
-- `davetiye_karti_yaz` ile buraya yazar (yalnız üyeler). Satırda ad, saat, konum yok: gün sırası, atlanmamış durak sayısı,
-- yarım saate yuvarlı süre, dolgu oranı ve "hepsi atlandı". Google verisi yok (PRD §7).
--
-- `davet_ozeti` üç alan kazanır (hepsi anon'a açık özetin parçası; mevcut alanlar aynen kalır):
--   - `kart`: bu satırın gün listesi (yoksa null);
--   - gün başına `etkin` (atlanmamış durak) ve `dakika` (atlanmamış durakların süre toplamı): kart satırı eski kalmışsa
--     (o günün etkin durak sayısı kartla tutmuyorsa) istemci o gün için bu yedeğe döner;
--   - `kapak_url` / `kapak_atif`: seyahatin şehrinin editör kapağı (Commons ya da kendi fotoğrafımız; `sehirler`, yayında
--     olan), uygulamanın `sehirEslestir` kuralıyla (adla, yoksa 25 km içinde). Şehrin konumu yanıtta yok.
--
-- Görsel önbelleği: `davetiye` kovası (özel). Yol `{trip_id}/{kart özeti}.png`; yalnız Edge Function (service_role) okur ve
-- yazar, istemci politikası yok.

create table public.davetiye_kartlari (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  gunler jsonb not null check (jsonb_typeof(gunler) = 'array' and jsonb_array_length(gunler) <= 60),
  updated_at timestamptz not null default now()
);
alter table public.davetiye_kartlari enable row level security;
-- Politika yok: istemci doğrudan okuyamaz ve yazamaz; yazma `davetiye_karti_yaz`, okuma `davet_ozeti` üzerinden.
revoke all on public.davetiye_kartlari from public, anon, authenticated;

-- Üye, kartın gün sayılarını yazar. Biçim bozuksa 22023; üye değilse 42501. Değişmediyse satıra dokunulmaz.
create function public.davetiye_karti_yaz(seyahat uuid, gunler jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  temiz jsonb;
begin
  if auth.uid() is null or not public.is_member(seyahat) then
    raise exception 'yalnız seyahatin üyesi' using errcode = '42501';
  end if;
  if gunler is null or jsonb_typeof(gunler) <> 'array' or jsonb_array_length(gunler) > 60 then
    raise exception 'gunler dizi olmalı (en çok 60)' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(gunler) g
     where jsonb_typeof(g) <> 'object'
        or jsonb_typeof(g -> 'index') is distinct from 'number'
        or jsonb_typeof(g -> 'durak') is distinct from 'number'
        or jsonb_typeof(g -> 'saat') is distinct from 'number'
        or jsonb_typeof(g -> 'oran') is distinct from 'number'
        or jsonb_typeof(g -> 'hepsi_atlandi') is distinct from 'boolean'
        or (g ->> 'index')::numeric not between 1 and 366 or (g ->> 'index')::numeric % 1 <> 0
        or (g ->> 'durak')::numeric not between 0 and 200 or (g ->> 'durak')::numeric % 1 <> 0
        or (g ->> 'saat')::numeric not between 0 and 24
        or (g ->> 'oran')::numeric not between 0 and 1
  ) then
    raise exception 'gün biçimi geçersiz' using errcode = '22023';
  end if;
  if (select count(distinct (g ->> 'index')::int) from jsonb_array_elements(gunler) g) <> jsonb_array_length(gunler) then
    raise exception 'gün sırası tekrar ediyor' using errcode = '22023';
  end if;
  -- Yalnız bilinen alanlar saklanır (fazla anahtar atılır).
  select coalesce(jsonb_agg(jsonb_build_object(
           'index', (g ->> 'index')::int,
           'durak', (g ->> 'durak')::int,
           'saat', round((g ->> 'saat')::numeric * 2) / 2,
           'oran', round((g ->> 'oran')::numeric, 3),
           'hepsi_atlandi', (g ->> 'hepsi_atlandi')::boolean) order by (g ->> 'index')::int), '[]'::jsonb)
    into temiz
    from jsonb_array_elements(gunler) g;
  insert into public.davetiye_kartlari as k (trip_id, gunler) values (seyahat, temiz)
  on conflict (trip_id) do update set gunler = excluded.gunler, updated_at = now()
    where k.gunler is distinct from excluded.gunler;
end;
$$;

-- Davet özeti (#137) + KK2 alanları. Mevcut alanlar ve yetkiler aynen.
create or replace function public.davet_ozeti(token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'trip_id', t.id,
    'name', t.name,
    'city_label', t.city_label,
    'start_date', t.start_date,
    'end_date', t.end_date,
    'member_count', (select count(*) from public.members m where m.trip_id = t.id),
    'place_count', (select count(*) from public.places p where p.trip_id = t.id),
    'day_count', (select count(*) from public.days d where d.trip_id = t.id),
    'inviter_name', (select m.display_name from public.members m where m.trip_id = t.id and m.role = 'owner'),
    'inviter_photo', (select p.photo_url from public.members m join public.profiles p on p.id = m.user_id
                      where m.trip_id = t.id and m.role = 'owner'),
    'uye', coalesce((select true from public.members m where m.trip_id = t.id and m.user_id = auth.uid()), false),
    'gunler', coalesce((
      select jsonb_agg(jsonb_build_object('index', d.index, 'date', d.date,
        'durak', (select count(*) from public.stops s where s.day_id = d.id),
        'etkin', (select count(*) from public.stops s where s.day_id = d.id and not s.skipped),
        'dakika', (select coalesce(sum(s.minutes), 0) from public.stops s where s.day_id = d.id and not s.skipped)) order by d.index)
      from public.days d where d.trip_id = t.id), '[]'::jsonb),
    'kart', (select k.gunler from public.davetiye_kartlari k where k.trip_id = t.id),
    'kapak_url', sh.kapak_url,
    'kapak_atif', sh.kapak_atif
  )
  from public.trips t
  left join lateral (
    -- Uygulamanın `sehirEslestir`'i: önce adla (küçük harf), yoksa konumu olan ilk şehir (ad sırasıyla) 25 km içinde.
    select s.kapak_url, s.kapak_atif
      from public.sehirler s
     where s.yayin
       and (lower(s.ad) = lower(trim(t.city_label))
            or (t.lat is not null and t.lng is not null and s.lat is not null and s.lng is not null
                and sqrt(power((s.lat - t.lat) * 111, 2) + power((s.lng - t.lng) * 111 * cos(radians(t.lat)), 2)) <= 25))
     order by (lower(s.ad) = lower(trim(t.city_label))) desc, s.ad
     limit 1
  ) sh on true
  where t.invite_token = token;
$$;

revoke execute on function public.davetiye_karti_yaz(uuid, jsonb), public.davet_ozeti(text) from public, anon;
grant execute on function public.davetiye_karti_yaz(uuid, jsonb) to authenticated;
grant execute on function public.davet_ozeti(text) to anon, authenticated;

-- Görsel önbelleği: özel kova, yalnız PNG, en çok 2 MB. Politika yok (yalnız service_role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('davetiye', 'davetiye', false, 2097152, array['image/png'])
on conflict (id) do nothing;
