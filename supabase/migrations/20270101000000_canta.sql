-- #800 Çanta v20 Parça 1 (UX önerileri kanvası r37, not `nCanta20`): profil eşya listesi, kullanıcı kategorileri, gezinin türü
-- ve gezi çantası maddeleri. Parça 2'nin (ortak liste, kim getirecek, başkasına ver) şeması da burada: madde kişisel (sahibi
-- var) ya da ortak (sahibi yok, getiren olabilir).
--
-- Görünürlük (Maliyet-Güvenlik, #755):
-- - Eşya listesi ve kullanıcının kategorileri yalnız sahibine görünür ve yazılır (seyahate bağlı değil).
-- - Kişisel çanta maddesi yalnız sahibine görünür; aynı gezinin üyeleri bile göremez.
-- - Ortak madde ve gezinin türü (trips.canta_turleri) üyelerce okunur ve yazılır.
-- Kişisel madde metni grubun geçmişine sızmasın diye canta_maddeleri'ne log_change bağlanmaz ve tablo Realtime yayınına girmez.
-- Hesap silinince eşya listesi, kategoriler ve kişisel maddeler auth.users'tan zincirle silinir.
-- Kategori ve etiket anahtarları sabit; adları uygulamada (tr.json). Google ya da AI isteği yok.
-- Veri silen ifade yok (yalnız yeni tablo, yeni sütun, politika ve fonksiyon).

-- ---------------------------------------------------------------- sözlükler

-- Gezi etiketleri ("Hangi gezilerde?" ve "Bu gezi ne tür?"): Şehir, Deniz tatili, Kamp, Kaplıca, Kış ve kayak, Doğa yürüyüşü,
-- Yurt dışı, Araba yolculuğu.
create function public.canta_etiketleri()
returns text[]
language sql immutable set search_path = ''
as $$
  select array['sehir', 'deniz', 'kamp', 'kaplica', 'kis', 'doga', 'yurtdisi', 'araba']::text[];
$$;

-- Öntanımlı kategoriler: Kişisel bakım, Kıyafet, Belgeler, Elektronik, Sağlık, Bebek, Çocuk, Plaj, Kamp ekipmanı, Yiyecek ve içecek.
create function public.canta_kategorileri()
returns text[]
language sql immutable set search_path = ''
as $$
  select array['kisisel_bakim', 'kiyafet', 'belgeler', 'elektronik', 'saglik', 'bebek', 'cocuk', 'plaj', 'kamp_ekipmani', 'yiyecek']::text[];
$$;

-- ---------------------------------------------------------------- tablolar

-- Kullanıcının eklediği kategoriler ("+ Yeni"). Kullanıcı başına en çok 50; ad büyük/küçük harf farkıyla tekrarlanmaz.
create table public.esya_kategorileri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ad text not null check (char_length(btrim(ad)) between 1 and 40 and ad = btrim(ad)),
  created_at timestamptz not null default clock_timestamp(),
  unique (id, user_id)
);

create unique index esya_kategorileri_ad_idx on public.esya_kategorileri (user_id, lower(ad));

-- Profil eşya listesi: ad, kategori (tek: öntanımlı anahtar ya da kullanıcının kategorisi), gezi etiketleri (boş = her gezi).
-- created_at satır başına (clock_timestamp): başlangıç listesi tek ifadede yazılsa da sırası korunur.
create table public.esyalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ad text not null check (char_length(btrim(ad)) between 1 and 60 and ad = btrim(ad)),
  kategori text check (kategori = any (public.canta_kategorileri())),
  kategori_id uuid,
  etiketler text[] not null default '{}' check (etiketler <@ public.canta_etiketleri() and cardinality(etiketler) <= 8),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  constraint tek_kategori check (num_nonnulls(kategori, kategori_id) = 1),
  -- Yalnız kendi kategorisi.
  foreign key (kategori_id, user_id) references public.esya_kategorileri (id, user_id),
  unique (id, user_id)
);

create index esyalar_user_idx on public.esyalar (user_id, created_at);
create index esyalar_kategori_idx on public.esyalar (kategori_id) where kategori_id is not null;

-- Başlangıç listesi bir kez yüklenir (esya_listesi_baslat): satır varsa yüklenmiştir. Doğrudan yazım yok.
create table public.esya_listesi_baslangic (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Gezinin türü: "Bu gezi ne tür?" seçimi; üyeler okur ve yazar (trips politikaları).
alter table public.trips
  add column canta_turleri text[] not null default '{}'
  check (canta_turleri <@ public.canta_etiketleri() and cardinality(canta_turleri) <= 8);

-- Gezi çantası maddesi. Kişisel: sahip_id dolu, getiren yok, kategori sahibinin. Ortak (Parça 2): sahip_id boş, kategori yalnız
-- öntanımlı ya da boş (başkasının özel kategori adı görünmez), getiren_id üye ya da boş ("Üstlenilmedi").
create table public.canta_maddeleri (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kapsam text not null default 'kisisel' check (kapsam in ('kisisel', 'ortak')),
  sahip_id uuid references auth.users (id) on delete cascade,
  ad text not null check (char_length(btrim(ad)) between 1 and 60 and ad = btrim(ad)),
  kategori text check (kategori = any (public.canta_kategorileri())),
  kategori_id uuid,
  cantada boolean not null default false,
  getiren_id uuid references auth.users (id) on delete set null,
  -- Profil listesinden geldiyse kaynağı ("çantada olan tekrar eklenmez"); eşya silinince boşalır.
  esya_id uuid,
  ekleyen uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  constraint kapsam_sahip check ((kapsam = 'kisisel') = (sahip_id is not null)),
  constraint kisisel_getirensiz check (kapsam = 'ortak' or getiren_id is null),
  constraint ortak_ozel_kategorisiz check (kapsam = 'kisisel' or kategori_id is null),
  constraint kisisel_kategorili check (kapsam = 'ortak' or num_nonnulls(kategori, kategori_id) = 1),
  constraint en_cok_bir_kategori check (num_nonnulls(kategori, kategori_id) <= 1),
  constraint ortak_kaynaksiz check (kapsam = 'kisisel' or esya_id is null),
  foreign key (kategori_id, sahip_id) references public.esya_kategorileri (id, user_id),
  foreign key (esya_id, sahip_id) references public.esyalar (id, user_id) on delete set null (esya_id)
);

create index canta_maddeleri_trip_idx on public.canta_maddeleri (trip_id, kapsam, created_at);
create index canta_maddeleri_sahip_idx on public.canta_maddeleri (sahip_id) where sahip_id is not null;
create index canta_maddeleri_kategori_idx on public.canta_maddeleri (kategori_id) where kategori_id is not null;
create index canta_maddeleri_esya_idx on public.canta_maddeleri (esya_id) where esya_id is not null;

-- ---------------------------------------------------------------- korumalar

-- Sayı sınırları: kullanıcı başına 50 kategori, 300 eşya; gezide kişi başına 200 kişisel, gezi başına 200 ortak madde.
-- Gezi sayımı başkalarının kişisel maddelerini de görmeli (RLS dışında): security definer.
create function public.canta_siniri()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if tg_table_name = 'esya_kategorileri' then
    select count(*) into n from public.esya_kategorileri where user_id = new.user_id;
    if n >= 50 then raise exception 'en çok 50 kategori' using errcode = '23514'; end if;
  elsif tg_table_name = 'esyalar' then
    select count(*) into n from public.esyalar where user_id = new.user_id;
    if n >= 300 then raise exception 'en çok 300 eşya' using errcode = '23514'; end if;
  elsif new.kapsam = 'kisisel' then
    select count(*) into n from public.canta_maddeleri where trip_id = new.trip_id and sahip_id = new.sahip_id;
    if n >= 200 then raise exception 'çantada en çok 200 madde' using errcode = '23514'; end if;
  else
    select count(*) into n from public.canta_maddeleri where trip_id = new.trip_id and kapsam = 'ortak';
    if n >= 200 then raise exception 'ortak listede en çok 200 madde' using errcode = '23514'; end if;
  end if;
  return new;
end;
$$;

create trigger esya_kategorileri_sinir before insert on public.esya_kategorileri for each row execute function public.canta_siniri();
create trigger esyalar_sinir before insert on public.esyalar for each row execute function public.canta_siniri();
create trigger canta_maddeleri_sinir before insert on public.canta_maddeleri for each row execute function public.canta_siniri();

create function public.esyalar_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger esyalar_guard before update on public.esyalar for each row execute function public.esyalar_guard();

-- Madde: seyahat, kapsam, sahip, ekleyen (hesap silinmedikçe) ve oluşma zamanı değişmez; getiren gezinin üyesi olmalı; ortak
-- maddede "çantada" işaretini yalnız getiren koyar ya da kaldırır, getiren değişince işaret kalkar (KK7, Parça 2).
create function public.canta_maddeleri_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Ekleyen yalnız hesabı silinince boşalır (yabancı anahtar). Kapsam ve sahip değişmez: kişisel ↔ ortak geçişi yeni satırla.
    if new.trip_id is distinct from old.trip_id or new.created_at is distinct from old.created_at
       or new.kapsam is distinct from old.kapsam or new.sahip_id is distinct from old.sahip_id
       or (new.ekleyen is distinct from old.ekleyen and new.ekleyen is not null) then
      raise exception 'değiştirilemez alan' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;
  if new.getiren_id is not null and (tg_op = 'INSERT' or new.getiren_id is distinct from old.getiren_id)
     and not exists (select 1 from public.members m where m.trip_id = new.trip_id and m.user_id = new.getiren_id) then
    raise exception 'getiren gezinin üyesi değil' using errcode = '23514';
  end if;
  if new.kapsam = 'ortak' and tg_op = 'UPDATE' and new.getiren_id is distinct from old.getiren_id then
    -- Getiren değişince (üstlenme, devir, bırakma ya da hesabın silinmesi) yeni getiren henüz çantasına koymamıştır.
    new.cantada := false;
  elsif new.kapsam = 'ortak'
     and (case when tg_op = 'INSERT' then new.cantada else new.cantada is distinct from old.cantada end)
     and new.getiren_id is distinct from auth.uid() then
    raise exception 'çantada işaretini yalnız getiren koyar' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger canta_maddeleri_guard before insert or update on public.canta_maddeleri
  for each row execute function public.canta_maddeleri_guard();

-- ---------------------------------------------------------------- RLS

alter table public.esya_kategorileri enable row level security;
alter table public.esyalar enable row level security;
alter table public.esya_listesi_baslangic enable row level security;
alter table public.canta_maddeleri enable row level security;

create policy esya_kategorileri_sahip on public.esya_kategorileri for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy esyalar_sahip on public.esyalar for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- esya_listesi_baslangic: politika yok (yalnız esya_listesi_baslat yazar).

create policy canta_maddeleri_select on public.canta_maddeleri for select to authenticated
  using (public.is_member(trip_id) and (kapsam = 'ortak' or sahip_id = auth.uid()));
create policy canta_maddeleri_insert on public.canta_maddeleri for insert to authenticated
  with check (public.is_member(trip_id) and ekleyen = auth.uid() and (kapsam = 'ortak' or sahip_id = auth.uid()));
create policy canta_maddeleri_update on public.canta_maddeleri for update to authenticated
  using (public.is_member(trip_id) and (kapsam = 'ortak' or sahip_id = auth.uid()))
  with check (public.is_member(trip_id) and (kapsam = 'ortak' or sahip_id = auth.uid()));
create policy canta_maddeleri_delete on public.canta_maddeleri for delete to authenticated
  using (public.is_member(trip_id) and (kapsam = 'ortak' or sahip_id = auth.uid()));

revoke all on public.esya_kategorileri, public.esyalar, public.esya_listesi_baslangic, public.canta_maddeleri from anon;
revoke all on public.esya_listesi_baslangic from authenticated;

-- ---------------------------------------------------------------- başlangıç listesi (KK2)

-- Eşya listesi ilk açılışta boşsa uygulama başlangıç listesini (adlar tr.json'dan) gönderir; bir kez yüklenir. İki cihaz aynı
-- anda çağırırsa ikincisi esya_listesi_baslangic'in birincil anahtarında bekler, sonra çakışır ve hiçbir şey eklemez.
-- Önceden eşyası olan kullanıcıya eklenmez. Dönen: eklenen eşya sayısı.
create function public.esya_listesi_baslat(p_esyalar jsonb)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  ben uuid := auth.uid();
  n integer := 0;
begin
  if ben is null then
    raise exception 'oturum gerekli' using errcode = '42501';
  end if;
  if jsonb_typeof(p_esyalar) is distinct from 'array' or jsonb_array_length(p_esyalar) > 50 then
    raise exception 'en çok 50 eşyalık dizi' using errcode = '22023';
  end if;
  insert into public.esya_listesi_baslangic (user_id) values (ben) on conflict (user_id) do nothing;
  if not found then
    return 0;
  end if;
  if exists (select 1 from public.esyalar e where e.user_id = ben) then
    return 0;
  end if;
  insert into public.esyalar (user_id, ad, kategori, etiketler)
  select ben, btrim(x.e ->> 'ad'), x.e ->> 'kategori',
         coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(x.e -> 'etiketler') = 'array' then x.e -> 'etiketler' else '[]'::jsonb end)), '{}')
  from jsonb_array_elements(p_esyalar) with ordinality as x(e, sira)
  order by x.sira;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.esya_listesi_baslat(jsonb) from public, anon;
grant execute on function public.esya_listesi_baslat(jsonb) to authenticated;
revoke execute on function public.canta_siniri(), public.canta_maddeleri_guard(), public.esyalar_guard() from public, anon;

-- ---------------------------------------------------------------- grup geçmişi

-- Gezinin türü (canta_turleri) "Son değişiklikler"e ve sohbete "seyahati değiştirdi" diye düşmesin: trips_log güncellemesinde
-- atlanan alanlara eklenir. Gövde 20261226000000 sürümüyle aynı; yalnız atlanan alan listesi uzadı.
create or replace function public.log_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  eski jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  yeni jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  satir jsonb := coalesce(yeni, eski);
  seyahat uuid := case when tg_table_name = 'trips' then (satir ->> 'id')::uuid else (satir ->> 'trip_id')::uuid end;
  varlik_id text := coalesce(satir ->> 'id', satir ->> 'user_id');
  kim uuid := (select u.id from auth.users u where u.id = auth.uid());
  alan text;
begin
  -- Seyahat silinirken alt satırların silinmesini kaydetmeye gerek yok.
  if tg_op = 'DELETE' and not exists (select 1 from public.trips where id = seyahat) then
    return old;
  end if;

  -- #383: üyenin görünen adı geçmişe girmez.
  if tg_table_name = 'members' then
    eski := eski - 'display_name';
    yeni := yeni - 'display_name';
  end if;

  if tg_op = 'UPDATE' then
    for alan in select jsonb_object_keys(yeni) loop
      if alan not in ('google_fetched_at', 'hotel_fetched_at', 'lat', 'lng', 'hotel_lat', 'hotel_lng', 'canta_turleri')
         and (eski -> alan) is distinct from (yeni -> alan) then
        insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new)
        values (seyahat, kim, tg_table_name, varlik_id, alan, eski -> alan, yeni -> alan);
      end if;
    end loop;
  else
    -- Koordinat damgasıyla birlikte kalır; gece işi 30 günde boşaltır (changes_koordinat_bosalt).
    insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new)
    values (seyahat, kim, tg_table_name, varlik_id, null, eski, yeni);
  end if;
  return coalesce(new, old);
end;
$$;

comment on table public.canta_maddeleri is
  'Gezi çantası (#800): kişisel madde yalnız sahibine, ortak madde üyelere görünür. log_change ve Realtime yok (kişisel metin grup geçmişine girmez).';
comment on function public.esya_listesi_baslat(jsonb) is
  'Eşya listesi başlangıcı (#800 KK2): kullanıcı başına bir kez; eşyası varsa ya da daha önce yüklendiyse 0 döner.';
