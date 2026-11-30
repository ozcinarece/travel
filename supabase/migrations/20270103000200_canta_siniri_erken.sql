-- #822 KK5: `canta_siniri` yetkisiz eklemede kilit almadan ve saymadan döner; reddi RLS verir (42501).
--
-- Sınır tetikleyicisi (before insert) RLS'in `with check` denetiminden önce çalışır. Önceki sürümde yetkisiz bir ekleme de
-- başkasının anahtarıyla danışma kilidi alıp sayıyordu: liste doluysa 42501 yerine 23514 dönüyor, başkasının kilidinde
-- bekleyebiliyordu. Şimdi ekleme politikasının koşulu tutmuyorsa satır olduğu gibi döner ve RLS reddeder:
-- - eşya ve kategori: `user_id = auth.uid()` (esyalar_sahip, esya_kategorileri_sahip);
-- - madde: `is_member(trip_id) and ekleyen = auth.uid() and (kapsam = 'ortak' or sahip_id = auth.uid())`
--   (canta_maddeleri_insert).
-- Oturumsuz eklemede (auth.uid() boş: RLS'i aşan sunucu rolü) erken dönüş yok, sınır eskisi gibi uygulanır. Yetkili eklemede
-- gövde 20270103000000 sürümüyle aynı. Veri silmez; yalnız `create or replace function`.

create or replace function public.canta_siniri()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if auth.uid() is null then
    null;  -- Oturumsuz (sunucu, RLS dışı) ekleme: sınır eskisi gibi uygulanır.
  elsif tg_table_name in ('esya_kategorileri', 'esyalar') then
    if new.user_id is distinct from auth.uid() then
      return new;
    end if;
  elsif not public.is_member(new.trip_id)
     or new.ekleyen is distinct from auth.uid()
     or (new.kapsam = 'kisisel' and new.sahip_id is distinct from auth.uid()) then
    return new;
  end if;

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

revoke execute on function public.canta_siniri() from public, anon;
