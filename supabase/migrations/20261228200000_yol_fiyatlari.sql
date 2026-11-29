-- #737 Parça 1 (UX önerileri kanvası `Yol_v15_Karsilastir` · `Yol_v15_Taslak`, not `nYol15`): "Nasıl gidelim?" için sunucu
-- tarafı. Veri silme yok. Uygulama ekranı Parça 2'de.
--
-- KK16 · BO "Yol fiyatları": genel ayarlar (`yol_ayarlari`, tek satır) ve şehir çifti kayıtları (`yol_ciftleri`). Fiyatlar Ece'nin
--   BO'da elle tuttuğu değerlerdir; v1 hiçbir dış fiyat servisine gitmez. Çift yönsüzdür: şehir adından türetilen anahtarlar
--   (`yol_sehir_anahtari`) her zaman a < b sırasıyla yazılır, tekillik kısıtı İstanbul–Eskişehir ile Eskişehir–İstanbul'u aynı
--   kayıt sayar. Herkes (oturumlu) okur; yalnız admin yazar.
-- KK3 · yol mesafesi önbelleği (`yol_mesafeleri`): route-legs'in `yol` işlemi şehir çifti (iki şehrin Google place_id'si, yönsüz)
--   başına Routes'a (DRIVE) bir kez gider; yalnız metre ve saniye saklanır (PRD §7: Google'dan başka alan yok). 30 günden eski
--   satır yeniden sorulur (walk_cache ile aynı kural). İstemciye kapalı; yalnız service_role (Edge Function) okur ve yazar.
-- KK8 · oylar (`yol_oylari`): seyahat × üye başına tek oy; oyu taşımak upsert. Üye okur; üye yalnız kendi oyunu yazar ve siler.

-- ---------------------------------------------------------------- şehir anahtarı

-- "İstanbul" → "istanbul", "Eskişehir" → "eskisehir", "Afyon Karahisar" → "afyon-karahisar". Türkçe harfler `lower`dan önce
-- çevrilir (veritabanı yereli C olabilir; `lower('İ')` orada değişmez).
create function public.yol_sehir_anahtari(ad text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select nullif(btrim(regexp_replace(lower(translate(coalesce(ad, ''), 'ÇĞİIÖŞÜÂÎÛçğıöşüâîû', 'cgiiosuaiucgiosuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), '');
$$;
grant execute on function public.yol_sehir_anahtari(text) to anon, authenticated;

-- ---------------------------------------------------------------- genel ayarlar (tek satır)

create table public.yol_ayarlari (
  id boolean primary key default true check (id),
  -- Benzin fiyatı, ₺/L (kuruş).
  benzin_kurus integer not null check (benzin_kurus between 100 and 100000),
  -- Varsayılan tüketim, L/100 km.
  tuketim_l_100km numeric(4, 1) not null check (tuketim_l_100km between 1 and 30),
  guncellendi date not null default current_date
);

-- ---------------------------------------------------------------- şehir çifti kayıtları

-- Bilet fiyatları kişi başı ve TEK YÖN (kuruş); gidiş-dönüşü uygulama ikiyle çarpar (KK4). Süre kapıdan kapıya, dakika, tek yön.
-- Köprü/otoyol otomobil, tek yön. Bir ulaşım türünün alanları birlikte dolu ya da birlikte boştur; boşsa o kart çıkmaz (KK6).
create table public.yol_ciftleri (
  id uuid primary key default gen_random_uuid(),
  -- Sıra (a < b) bayt sırasıyla (collate "C"): veritabanının yerel sıralaması uygulamanınkinden farklı olabilir.
  sehir_a text collate "C" not null check (sehir_a ~ '^[a-z0-9-]{2,60}$'),
  sehir_b text collate "C" not null check (sehir_b ~ '^[a-z0-9-]{2,60}$'),
  ad_a text not null check (char_length(btrim(ad_a)) between 1 and 60),
  ad_b text not null check (char_length(btrim(ad_b)) between 1 and 60),
  kopru_otoyol_kurus integer check (kopru_otoyol_kurus between 0 and 10000000),
  tren_min_kurus integer check (tren_min_kurus between 0 and 10000000),
  tren_max_kurus integer check (tren_max_kurus between 0 and 10000000),
  tren_dakika smallint check (tren_dakika between 1 and 2880),
  tren_alt text check (char_length(tren_alt) between 1 and 80),
  otobus_min_kurus integer check (otobus_min_kurus between 0 and 10000000),
  otobus_max_kurus integer check (otobus_max_kurus between 0 and 10000000),
  otobus_dakika smallint check (otobus_dakika between 1 and 2880),
  otobus_alt text check (char_length(otobus_alt) between 1 and 80),
  ucak_min_kurus integer check (ucak_min_kurus between 0 and 10000000),
  ucak_max_kurus integer check (ucak_max_kurus between 0 and 10000000),
  ucak_dakika smallint check (ucak_dakika between 1 and 2880),
  ucak_alt text check (char_length(ucak_alt) between 1 and 80),
  guncellendi date not null default current_date,
  constraint yol_ciftleri_sira check (sehir_a < sehir_b),
  constraint yol_ciftleri_tekil unique (sehir_a, sehir_b),
  constraint yol_ciftleri_tren check (
    (tren_min_kurus is null) = (tren_max_kurus is null) and (tren_min_kurus is null) = (tren_dakika is null)
    and (tren_min_kurus is null or tren_min_kurus <= tren_max_kurus) and (tren_alt is null or tren_min_kurus is not null)),
  constraint yol_ciftleri_otobus check (
    (otobus_min_kurus is null) = (otobus_max_kurus is null) and (otobus_min_kurus is null) = (otobus_dakika is null)
    and (otobus_min_kurus is null or otobus_min_kurus <= otobus_max_kurus) and (otobus_alt is null or otobus_min_kurus is not null)),
  constraint yol_ciftleri_ucak check (
    (ucak_min_kurus is null) = (ucak_max_kurus is null) and (ucak_min_kurus is null) = (ucak_dakika is null)
    and (ucak_min_kurus is null or ucak_min_kurus <= ucak_max_kurus) and (ucak_alt is null or ucak_min_kurus is not null))
);

-- Anahtarlar addan türetilir ve sıralanır (çift yönsüz); aynı şehir iki uçta olamaz. Fiyat ya da süre değişip tarih elle
-- değiştirilmediyse güncelleme tarihi bugün olur.
create function public.yol_ciftleri_duzenle() returns trigger
language plpgsql set search_path = ''
as $$
declare
  ad text;
  anahtar text;
begin
  new.ad_a := btrim(new.ad_a);
  new.ad_b := btrim(new.ad_b);
  new.sehir_a := public.yol_sehir_anahtari(new.ad_a);
  new.sehir_b := public.yol_sehir_anahtari(new.ad_b);
  if new.sehir_a = new.sehir_b then
    raise exception 'çiftin iki ucu aynı şehir olamaz' using errcode = '23514';
  end if;
  if new.sehir_a collate "C" > new.sehir_b collate "C" then
    ad := new.ad_a;
    anahtar := new.sehir_a;
    new.ad_a := new.ad_b;
    new.sehir_a := new.sehir_b;
    new.ad_b := ad;
    new.sehir_b := anahtar;
  end if;
  if tg_op = 'UPDATE' and new.guncellendi = old.guncellendi
     and (to_jsonb(new) - 'guncellendi') is distinct from (to_jsonb(old) - 'guncellendi') then
    new.guncellendi := current_date;
  end if;
  return new;
end;
$$;
revoke execute on function public.yol_ciftleri_duzenle() from public, anon, authenticated;
create trigger yol_ciftleri_duzenle before insert or update on public.yol_ciftleri
  for each row execute function public.yol_ciftleri_duzenle();

create function public.yol_ayarlari_tarih() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.guncellendi = old.guncellendi
     and (new.benzin_kurus, new.tuketim_l_100km) is distinct from (old.benzin_kurus, old.tuketim_l_100km) then
    new.guncellendi := current_date;
  end if;
  return new;
end;
$$;
revoke execute on function public.yol_ayarlari_tarih() from public, anon, authenticated;
create trigger yol_ayarlari_tarih before update on public.yol_ayarlari
  for each row execute function public.yol_ayarlari_tarih();

alter table public.yol_ayarlari enable row level security;
alter table public.yol_ciftleri enable row level security;

create policy yol_ayarlari_oku on public.yol_ayarlari for select to authenticated using (true);
create policy yol_ciftleri_oku on public.yol_ciftleri for select to authenticated using (true);
create policy yol_ayarlari_admin on public.yol_ayarlari for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy yol_ciftleri_admin on public.yol_ciftleri for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.yol_ayarlari, public.yol_ciftleri from anon;

-- Başlangıç değerleri (Kasım 2026, BO'dan düzeltilir): İstanbul'dan Bursa, Eskişehir, Sapanca, İzmir, Ankara. Tahmini; dış
-- kaynaktan çekilmedi. Bilet kişi başı tek yön, süre kapıdan kapıya.
insert into public.yol_ayarlari (benzin_kurus, tuketim_l_100km, guncellendi) values (5500, 7.0, '2026-11-29');

insert into public.yol_ciftleri (ad_a, ad_b, kopru_otoyol_kurus,
  tren_min_kurus, tren_max_kurus, tren_dakika, tren_alt,
  otobus_min_kurus, otobus_max_kurus, otobus_dakika, otobus_alt,
  ucak_min_kurus, ucak_max_kurus, ucak_dakika, ucak_alt, guncellendi) values
  ('İstanbul', 'Bursa', 130000,
   null, null, null, null,
   45000, 65000, 210, null,
   null, null, null, null, '2026-11-29'),
  ('İstanbul', 'Eskişehir', 45000,
   50000, 60000, 205, 'Söğütlüçeşme → Eskişehir, standart bilet',
   55000, 65000, 290, null,
   null, null, null, null, '2026-11-29'),
  ('İstanbul', 'Sapanca', 30000,
   null, null, null, null,
   30000, 40000, 150, null,
   null, null, null, null, '2026-11-29'),
  ('İstanbul', 'İzmir', 190000,
   null, null, null, null,
   80000, 110000, 450, null,
   150000, 300000, 240, 'İstanbul ya da Sabiha Gökçen → Adnan Menderes', '2026-11-29'),
  ('İstanbul', 'Ankara', 70000,
   70000, 90000, 300, 'Söğütlüçeşme → Ankara Garı, standart bilet',
   70000, 90000, 390, null,
   130000, 250000, 210, 'Sabiha Gökçen ya da İstanbul → Esenboğa', '2026-11-29');

-- ---------------------------------------------------------------- KK3: yol mesafesi önbelleği

-- Anahtar: iki şehrin Google place_id'si (süresiz saklanabilir), sıralı (yer_a < yer_b). metre/saniye boşsa Google'da yol çıkmadı
-- (30 gün yeniden sorulmaz).
create table public.yol_mesafeleri (
  -- collate "C": Edge Function JS `<` ile (kod birimi = ASCII bayt sırası) sıralar; yerel sıralamada büyük/küçük harf ve `_`
  -- farklı dizilir, CHECK ve anahtar uyuşmazdı.
  yer_a text collate "C" not null check (yer_a ~ '^[A-Za-z0-9_-]{10,255}$'),
  yer_b text collate "C" not null check (yer_b ~ '^[A-Za-z0-9_-]{10,255}$'),
  metre integer check (metre > 0),
  saniye integer check (saniye > 0),
  fetched_at timestamptz not null default now(),
  primary key (yer_a, yer_b),
  constraint yol_mesafeleri_sira check (yer_a < yer_b),
  constraint yol_mesafeleri_birlikte check ((metre is null) = (saniye is null))
);
alter table public.yol_mesafeleri enable row level security;
revoke all on public.yol_mesafeleri from anon, authenticated;
-- Politika yok: yalnız service_role (route-legs) okur ve yazar.

-- ---------------------------------------------------------------- KK8: oylar

-- Kişi sütunu auth.users'a bağlı değildir (oylama_oylari gibi); oy sayısında şimdiki üyeler sayılır (uygulama).
create table public.yol_oylari (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null,
  secenek text not null check (secenek in ('araba', 'tren', 'otobus', 'ucak')),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

alter table public.yol_oylari enable row level security;
create policy yol_oylari_select on public.yol_oylari for select to authenticated using (public.is_member(trip_id));
create policy yol_oylari_insert on public.yol_oylari for insert to authenticated
  with check (public.is_member(trip_id) and user_id = auth.uid());
-- Oyu taşımak PostgREST upsert'iyle gelir (on conflict (trip_id, user_id) do update).
create policy yol_oylari_update on public.yol_oylari for update to authenticated
  using (public.is_member(trip_id) and user_id = auth.uid()) with check (public.is_member(trip_id) and user_id = auth.uid());
create policy yol_oylari_delete on public.yol_oylari for delete to authenticated using (user_id = auth.uid());
revoke all on public.yol_oylari from anon;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.yol_oylari;
  end if;
end;
$$;
