-- #806 Çanta v20 küçükleri (PR #805 ve #812 incelemeleri): doldurma ekranı bayrağı, `ekleyen` kilidi, sayı sınırlarında kilit,
-- getirenin üyeliğinde satır kilidi. Yalnız yeni tablo, politika ve `create or replace function`; veri silen ya da var olan
-- satırı değiştiren ifade yok (scripts/veri-silen.mjs). Google ya da AI isteği yok.

-- ---------------------------------------------------------------- KK3: doldurma ekranı bir kez

-- "Listemden doldur" bir gezi ve kullanıcı için yalnız ilk açılışta kendiliğinden gelir. Satır varsa gelmiştir; sonra yalnız
-- ⋯ menüsünden açılır. Yalnız sahibi görür ve yazar; seyahat ya da hesap silinince zincirle gider.
create table public.canta_doldurma (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index canta_doldurma_user_idx on public.canta_doldurma (user_id);

alter table public.canta_doldurma enable row level security;

create policy canta_doldurma_select on public.canta_doldurma for select to authenticated
  using (user_id = auth.uid());
create policy canta_doldurma_insert on public.canta_doldurma for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(trip_id));

revoke all on public.canta_doldurma from anon;
revoke update, delete on public.canta_doldurma from authenticated;

comment on table public.canta_doldurma is
  'Çanta (#806 KK3): "Listemden doldur" bu gezide bu kullanıcıya kendiliğinden gösterildi. Yalnız sahibine görünür.';

-- ---------------------------------------------------------------- KK5: sayı sınırları eşzamanlı eklemede aşılmaz

-- Gövde 20270101000000 sürümüyle aynı; saymadan önce sayılan küme için işlem sonuna kadar süren danışma kilidi alınır. İki
-- işlem aynı anda eklerse ikincisi birincinin commit'ini bekler, sonra onun satırlarını da sayar (READ COMMITTED: her ifade
-- yeni anlık görüntü).
create or replace function public.canta_siniri()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if tg_table_name = 'esya_kategorileri' then
    perform pg_advisory_xact_lock(hashtextextended('canta_siniri:kategori:' || new.user_id::text, 0));
    select count(*) into n from public.esya_kategorileri where user_id = new.user_id;
    if n >= 50 then raise exception 'en çok 50 kategori' using errcode = '23514'; end if;
  elsif tg_table_name = 'esyalar' then
    perform pg_advisory_xact_lock(hashtextextended('canta_siniri:esya:' || new.user_id::text, 0));
    select count(*) into n from public.esyalar where user_id = new.user_id;
    if n >= 300 then raise exception 'en çok 300 eşya' using errcode = '23514'; end if;
  elsif new.kapsam = 'kisisel' then
    perform pg_advisory_xact_lock(hashtextextended('canta_siniri:kisisel:' || new.trip_id::text || ':' || new.sahip_id::text, 0));
    select count(*) into n from public.canta_maddeleri where trip_id = new.trip_id and sahip_id = new.sahip_id;
    if n >= 200 then raise exception 'çantada en çok 200 madde' using errcode = '23514'; end if;
  else
    perform pg_advisory_xact_lock(hashtextextended('canta_siniri:ortak:' || new.trip_id::text, 0));
    select count(*) into n from public.canta_maddeleri where trip_id = new.trip_id and kapsam = 'ortak';
    if n >= 200 then raise exception 'ortak listede en çok 200 madde' using errcode = '23514'; end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- KK4 ve KK+P2-7: madde koruması

-- Gövde 20270101000000 sürümüyle aynı, iki fark:
-- - KK4: `ekleyen` hiçbir üye tarafından boşaltılamaz. Boşalma yalnız hesap silinince yabancı anahtar zinciriyle olur; o anda
--   eski ekleyenin auth.users satırı artık görünmez (zincir güncellemesi silmeden sonra çalışır). Kullanıcı varken null'a
--   geçiş reddedilir.
-- - KK+P2-7: getirenin üyeliği `for key share` ile kilitlenerek okunur. Üye aynı anda ayrılıyorsa (members satırı siliniyor)
--   devir silmenin bitmesini bekler; silme commit olunca satır bulunmaz ve devir hata verir. Ters sırada ayrılma bekler ve
--   ardından canta_uye_cikti getireni boşaltır.
create or replace function public.canta_maddeleri_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.trip_id is distinct from old.trip_id or new.created_at is distinct from old.created_at
       or new.kapsam is distinct from old.kapsam or new.sahip_id is distinct from old.sahip_id
       or (new.ekleyen is distinct from old.ekleyen
           and (new.ekleyen is not null or exists (select 1 from auth.users u where u.id = old.ekleyen))) then
      raise exception 'değiştirilemez alan' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;
  if new.getiren_id is not null and (tg_op = 'INSERT' or new.getiren_id is distinct from old.getiren_id) then
    perform 1 from public.members m where m.trip_id = new.trip_id and m.user_id = new.getiren_id for key share of m;
    if not found then
      raise exception 'getiren gezinin üyesi değil' using errcode = '23514';
    end if;
  end if;
  if new.kapsam = 'ortak' and tg_op = 'UPDATE' and new.getiren_id is distinct from old.getiren_id then
    new.cantada := false;
  elsif new.kapsam = 'ortak'
     and (case when tg_op = 'INSERT' then new.cantada else new.cantada is distinct from old.cantada end)
     and new.getiren_id is distinct from auth.uid() then
    raise exception 'çantada işaretini yalnız getiren koyar' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.canta_siniri(), public.canta_maddeleri_guard() from public, anon;
