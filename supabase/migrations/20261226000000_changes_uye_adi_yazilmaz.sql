-- #383 (Ece kararı A, 26 Kasım; Sadelik yolu): değişiklik geçmişine (`changes`) üyenin görünen adı yazılmaz. Hesap silinince
-- ad, kalan üyelerin geçmişinde süresiz kalıyordu (KVKK md. 7). Hiçbir ekran bu adı `changes`'tan okumaz: akış adı güncel
-- üye listesinden alır, silinen kişi "Ayrılan üye" görünür.
-- 1. `log_change` (20261217000000 sürümü + bu kural): `members` satırında `display_name` alanı yazılmaz. Güncellemede ad
--    için alan satırı (`field = 'display_name'`) oluşmaz; ekleme ve silme satırında `old`/`new` jsonb'si adsız.
-- 2. Sahiplik devri kaydı (`ownership_transferred`): `old`/`new` boş. Kimin devrettiği `user_id`, seyahat `entity_id`'den
--    belli. Kullanıcının kendi silmesi (`prepare_account_deletion`, 20261002000000) ve admin silmesi (`yonetim_hesap_sil`,
--    20261021000000) aynı kurala geçer.
-- Eski satırlardaki adların temizliği 20261226100000'de (veri değiştirir; bekçi durdurur, Ece onayıyla elle çalışır). Bu
-- dosya yalnız tanım. Google'a istek yok.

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
      if alan not in ('google_fetched_at', 'hotel_fetched_at', 'lat', 'lng', 'hotel_lat', 'hotel_lng')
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

-- 20261002000000 sürümü; devir kaydında ad yok.
create or replace function public.prepare_account_deletion()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s record;
  varis uuid;
begin
  if auth.uid() is null then
    raise exception 'oturum gerekli' using errcode = '42501';
  end if;
  for s in select m.trip_id from public.members m where m.user_id = auth.uid() and m.role = 'owner' loop
    select m.user_id into varis from public.members m
    where m.trip_id = s.trip_id and m.user_id <> auth.uid()
    order by m.guest, m.joined_at
    limit 1;
    if varis is null then
      delete from public.trips where id = s.trip_id;
    else
      update public.members set role = 'owner' where trip_id = s.trip_id and user_id = varis;
      update public.trips set owner_id = varis where id = s.trip_id;
      insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new)
      values (s.trip_id, auth.uid(), 'trips', s.trip_id::text, 'ownership_transferred', null, null);
      -- Silinen hesap üyelikten çıkar; seyahatte tek sahip kalır.
      delete from public.members where trip_id = s.trip_id and user_id = auth.uid();
    end if;
  end loop;
end;
$$;

-- 20261021000000 sürümü; devir kaydında ad yok. Yetkiler `create or replace` ile korunur.
create or replace function public.yonetim_hesap_sil(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s record;
  varis uuid;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_id = auth.uid() then
    raise exception 'kendi hesabını Profil''den sil' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users u join public.admin_kullanicilar a on a.email = lower(u.email) where u.id = p_id) then
    raise exception 'önce adminliği kaldır' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_id) then
    raise exception 'kullanıcı yok' using errcode = 'P0002';
  end if;
  for s in select m.trip_id from public.members m where m.user_id = p_id and m.role = 'owner' loop
    select m.user_id into varis from public.members m
    where m.trip_id = s.trip_id and m.user_id <> p_id
    order by m.guest, m.joined_at
    limit 1;
    if varis is null then
      delete from public.trips where id = s.trip_id;
    else
      update public.members set role = 'owner' where trip_id = s.trip_id and user_id = varis;
      update public.trips set owner_id = varis where id = s.trip_id;
      insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new)
      values (s.trip_id, p_id, 'trips', s.trip_id::text, 'ownership_transferred', null, null);
      delete from public.members where trip_id = s.trip_id and user_id = p_id;
    end if;
  end loop;
  delete from auth.users where id = p_id;
end;
$$;
