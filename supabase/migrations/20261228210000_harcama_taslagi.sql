-- #737 KK14–KK15 (kanvas `Yol_v15_Taslak`): taslak harcama. "Taslağı ekle" araba yolunu harcamalara taslak olarak ekler
-- (kategori `ulasim`, ödeyen = sürücü, arabadakilere eşit pay). Taslak bakiyelere ve hesaplaşmaya girmez (seyahat_net,
-- seyahat_hesabinda; uygulamada netBakiyeler). Kuralları:
--   - Taslak yalnız `harcama_taslak_ekle` ile açılır; istemci doğrudan `taslak = true` yazamaz, kesin harcamayı taslağa çeviremez.
--   - Kimse taslağı düzenleyemez (harcama_kaydet ve doğrudan güncelleme dahil). Yalnız sürücü (ödeyen) `harcama_kesinlestir` ile
--     gerçek tutarı yazar; paylar aynı kişilere yeniden eşit bölünür ve harcama kesinleşir.
--   - Taslağı yalnız sürücü ve ekleyen siler (seyahat sahibi de silemez; seyahat silinince taslak da gider).
--   - Kesinleştirme "Son değişiklikler"den geri alınamaz (degisikligi_geri_al).
-- Veri silme yok: var olan harcamalar `taslak = false` ile kalır.

alter table public.harcamalar add column taslak boolean not null default false;

-- ---------------------------------------------------------------- bakiyeler: taslak girmez

-- Gövdeler 20261117010000_bakiye_uyelik.sql ile aynı; yalnız taslak harcama ve payları dışarıda (yetkiler korunur).
create or replace function public.seyahat_net(t uuid, u uuid)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select case when public.is_member(t) then
    coalesce((select sum(h.tl_kurus) from public.harcamalar h where h.trip_id = t and h.odeyen_id = u and not h.taslak), 0)
    - coalesce((select sum(p.pay_kurus) from public.harcama_paylari p join public.harcamalar h on h.id = p.harcama_id
                where p.trip_id = t and p.user_id = u and not h.taslak), 0)
    + coalesce((select sum(o.tl_kurus) from public.odesmeler o where o.trip_id = t and o.kimden = u), 0)
    - coalesce((select sum(o.tl_kurus) from public.odesmeler o where o.trip_id = t and o.kime = u), 0)
  end;
$$;

create or replace function public.seyahat_hesabinda(t uuid, u uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_member(t) and (
    exists (select 1 from public.harcamalar h where h.trip_id = t and h.odeyen_id = u and not h.taslak)
    or exists (select 1 from public.harcama_paylari p join public.harcamalar h on h.id = p.harcama_id
               where p.trip_id = t and p.user_id = u and not h.taslak)
    or exists (select 1 from public.odesmeler o where o.trip_id = t and u in (o.kimden, o.kime)));
$$;

-- ---------------------------------------------------------------- koruma

-- İstemci (ve istemci adına çalışan tanımlayıcı yetkili fonksiyonlar: harcama_kaydet, degisikligi_geri_al) taslağı değiştiremez.
-- İzinli tek değişiklik: harcama_kesinlestir'in işlem içi işareti açıkken. Yabancı anahtarın boşalttığı durak / ekleyen bağı da
-- geçer (durak ya da hesap silinince). Oturumsuz çağrı (service_role, migration) denetlenmez.
create function public.harcamalar_taslak_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.taslak and current_user in ('authenticated', 'anon') then
      raise exception 'taslak yalnız harcama_taslak_ekle ile eklenir' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.taslak and auth.uid() is not null
       and auth.uid() is distinct from old.olusturan and auth.uid() is distinct from old.odeyen_id
       and exists (select 1 from public.trips t where t.id = old.trip_id) then
      raise exception 'taslağı yalnız sürücü ya da ekleyen siler' using errcode = '42501';
    end if;
    return old;
  end if;

  if auth.uid() is null then
    return new;
  end if;
  if not old.taslak then
    if new.taslak then
      raise exception 'harcama taslağa çevrilemez' using errcode = '42501';
    end if;
    return new;
  end if;
  if coalesce(current_setting('gezi.taslak_kesinlestir', true), '') = 'on' then
    return new;
  end if;
  if (to_jsonb(new) - array['stop_id', 'olusturan', 'updated_at']) = (to_jsonb(old) - array['stop_id', 'olusturan', 'updated_at'])
     and (new.stop_id is null or new.stop_id = old.stop_id)
     and (new.olusturan is null or new.olusturan = old.olusturan) then
    return new;
  end if;
  raise exception 'taslak düzenlenemez; yalnız sürücü kesinleştirir' using errcode = '42501';
end;
$$;
revoke execute on function public.harcamalar_taslak_guard() from public, anon, authenticated;

create trigger harcamalar_taslak_guard
before insert or update or delete on public.harcamalar
for each row execute function public.harcamalar_taslak_guard();

-- Sürücü (ödeyen) kendi payı olmasa da taslağı silebilir; sahip yalnız eski kuralla (ekleyen ya da sahip) gelir, tetikleyici
-- taslakta onu durdurur.
create policy harcamalar_taslak_delete on public.harcamalar for delete to authenticated
  using (taslak and odeyen_id = auth.uid() and public.is_member(trip_id));

-- ---------------------------------------------------------------- RPC'ler

-- Eşit bölüşüm: kişiler sıralanır, kalan kuruş ödeyene (bölüşümde yoksa ilk kişiye) — uygulamadaki paylariHesapla('esit') kuralı.
create function public.harcama_esit_paylar(p_tl_kurus bigint, p_kisiler uuid[], p_odeyen uuid)
returns table (user_id uuid, pay_kurus bigint)
language sql immutable set search_path = ''
as $$
  with k as (select array(select distinct x from unnest(p_kisiler) x where x is not null order by x) as liste),
  b as (
    select liste, cardinality(liste) as n,
           case when p_odeyen = any (liste) then p_odeyen else liste[1] end as sahip
    from k
  )
  select u, (p_tl_kurus / b.n) + case when u = b.sahip then p_tl_kurus - (p_tl_kurus / b.n) * b.n else 0 end
  from b, unnest(b.liste) u
  where b.n > 0;
$$;
revoke execute on function public.harcama_esit_paylar(bigint, uuid[], uuid) from public, anon;

-- KK14: taslak ekler. Çağıran üye; sürücü ve arabadakiler o an üye; tutar ₺ kuruş (TRY). Döner: harcama kimliği.
create function public.harcama_taslak_ekle(p_trip_id uuid, p_aciklama text, p_tl_kurus bigint, p_odeyen uuid, p_kisiler uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  kimlik uuid;
begin
  if auth.uid() is null or not public.is_member(p_trip_id) then
    raise exception 'seyahat bulunamadı' using errcode = '42501';
  end if;
  if p_tl_kurus is null or p_tl_kurus <= 0 then
    raise exception 'tutar sıfırdan büyük olmalı' using errcode = '22023';
  end if;
  if not public.seyahat_uyesi_mi(p_trip_id, p_odeyen) then
    raise exception 'sürücü seyahatte değil' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_kisiler), 0) = 0 then
    raise exception 'harcama en az bir kişiye bölünür' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_kisiler) x where x is null or not public.seyahat_uyesi_mi(p_trip_id, x)) then
    raise exception 'pay sahibi seyahatte değil' using errcode = '22023';
  end if;

  insert into public.harcamalar (trip_id, aciklama, tutar_kurus, para_birimi, tl_kurus, kategori, odeyen_id, olusturan, taslak)
  values (p_trip_id, left(trim(coalesce(p_aciklama, '')), 80), p_tl_kurus, 'TRY', p_tl_kurus, 'ulasim', p_odeyen, auth.uid(), true)
  returning id into kimlik;
  insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus)
  select kimlik, p_trip_id, e.user_id, e.pay_kurus from public.harcama_esit_paylar(p_tl_kurus, p_kisiler, p_odeyen) e where e.pay_kurus > 0;

  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam immediate;
  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam deferred;
  return kimlik;
end;
$$;
revoke execute on function public.harcama_taslak_ekle(uuid, text, bigint, uuid, uuid[]) from public, anon;
grant execute on function public.harcama_taslak_ekle(uuid, text, bigint, uuid, uuid[]) to authenticated;

-- KK15: yalnız sürücü (ödeyen) gerçek tutarı yazar; paylar aynı kişilere eşit bölünür, harcama kesinleşir (bakiyeye girer).
create function public.harcama_kesinlestir(p_id uuid, p_tl_kurus bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h public.harcamalar;
  kisiler uuid[];
begin
  select * into h from public.harcamalar where id = p_id;
  if h.id is null or auth.uid() is null or not public.is_member(h.trip_id) then
    raise exception 'harcama bulunamadı' using errcode = '42501';
  end if;
  if not h.taslak then
    raise exception 'harcama taslak değil' using errcode = '22023';
  end if;
  if auth.uid() is distinct from h.odeyen_id then
    raise exception 'taslağı yalnız sürücü kesinleştirir' using errcode = '42501';
  end if;
  if p_tl_kurus is null or p_tl_kurus <= 0 then
    raise exception 'tutar sıfırdan büyük olmalı' using errcode = '22023';
  end if;
  select array_agg(p.user_id) into kisiler from public.harcama_paylari p where p.harcama_id = p_id;

  perform set_config('gezi.taslak_kesinlestir', 'on', true);
  update public.harcamalar
  set tutar_kurus = p_tl_kurus, tl_kurus = p_tl_kurus, para_birimi = 'TRY', taslak = false, updated_at = now()
  where id = p_id;
  perform set_config('gezi.taslak_kesinlestir', 'off', true);

  insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus)
  select p_id, h.trip_id, e.user_id, e.pay_kurus from public.harcama_esit_paylar(p_tl_kurus, kisiler, h.odeyen_id) e
  on conflict (harcama_id, user_id) do update set pay_kurus = excluded.pay_kurus
    where public.harcama_paylari.pay_kurus <> excluded.pay_kurus;

  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam immediate;
  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam deferred;
end;
$$;
revoke execute on function public.harcama_kesinlestir(uuid, bigint) from public, anon;
grant execute on function public.harcama_kesinlestir(uuid, bigint) to authenticated;

-- ---------------------------------------------------------------- Geri al: kesinleştirme geri alınmaz

-- Gövde 20261113000000_gunlere_dagit.sql ile aynı; yalnız harcama dalının başında kesinleştirme kaydı (aynı işlemde `taslak`
-- alanı değişmiş) reddedilir. Taslağın eklenmesi ve silinmesi eskisi gibi geri alınır (silmeyi koruma tetikleyicisi sınırlar).
create or replace function public.degisikligi_geri_al(c bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  d public.changes;
  eski jsonb;
  setler text;
  sutunlar text;
  r record;
  izinli text[];
  ekleyen uuid;
  h uuid;
  hr public.harcamalar;
  satir jsonb;
  k bigint;
begin
  select * into d from public.changes where id = c;
  if d.id is null then
    raise exception 'değişiklik yok' using errcode = 'P0002';
  end if;
  if not public.is_member(d.trip_id) or public.is_anonymous() then
    raise exception 'yetki yok' using errcode = '42501';
  end if;

  -- #200 KK5: "Günlere dağıt" tek kayıttır; geri alınca o işlemin bütün değişiklikleri birlikte döner: eklenen duraklar silinir,
  -- kısalan süreler ve uzayan gün bitişleri eski haline gelir. Geri alma da tek kayıt olarak düşer (dagit_geri).
  if d.entity = 'dagit' then
    delete from public.stops s using public.changes x
      where x.grup = d.id and x.entity = 'stops' and x.field is null and x.old is null
        and s.id = x.entity_id::uuid and s.trip_id = d.trip_id;
    update public.stops s set minutes = (x.old #>> '{}')::integer
      from public.changes x
      where x.grup = d.id and x.entity = 'stops' and x.field = 'minutes' and x.old is not null
        and s.id = x.entity_id::uuid and s.trip_id = d.trip_id;
    update public.days g set end_time = (x.old #>> '{}')::time
      from public.changes x
      where x.grup = d.id and x.entity = 'days' and x.field = 'end_time'
        and g.id = x.entity_id::uuid and g.trip_id = d.trip_id;
    insert into public.changes (trip_id, user_id, entity, entity_id, old)
      values (d.trip_id, (select u.id from auth.users u where u.id = auth.uid()), 'dagit_geri', d.trip_id::text, d.new)
      returning id into k;
    update public.changes set grup = k
      where trip_id = d.trip_id and at = now() and id < k and grup is null and entity in ('stops', 'days');
    return;
  end if;
  if d.entity = 'dagit_geri' then
    raise exception 'geri alınamaz' using errcode = '22023';
  end if;

  if d.entity = 'harcamalar' then
    h := d.entity_id::uuid;
    -- #737 Ö1: taslağın kesinleştirilmesi geri alınmaz (tahmin kesin harcama olarak bakiyeye girmesin).
    if exists (select 1 from public.changes x where x.trip_id = d.trip_id and x.entity = 'harcamalar' and x.entity_id = d.entity_id
               and x.at = d.at and x.field = 'taslak') then
      raise exception 'kesinleştirme geri alınamaz' using errcode = '22023';
    end if;
    ekleyen := coalesce((select x.olusturan from public.harcamalar x where x.id = h), (coalesce(d.old, d.new) ->> 'olusturan')::uuid);
    if auth.uid() is distinct from ekleyen and not public.is_owner(d.trip_id) then
      raise exception 'harcamayı yalnız ekleyen ya da sahip değiştirir' using errcode = '42501';
    end if;
    if d.field is null and d.old is null then
      delete from public.harcamalar where id = h and trip_id = d.trip_id;
    elsif d.field is null then
      hr := jsonb_populate_record(null::public.harcamalar, d.old);
      if hr.stop_id is not null and not exists (select 1 from public.stops s where s.id = hr.stop_id) then
        hr.stop_id := null;
      end if;
      -- Ekleyenin hesabı silinmişse oluşturan boş; fiş dosyası harcama silinirken silindiği için bağ da boş.
      if hr.olusturan is not null and not exists (select 1 from auth.users u where u.id = hr.olusturan) then
        hr.olusturan := null;
      end if;
      hr.fis_yolu := null;
      -- #737: bu göçten önce silinen harcamanın kaydında `taslak` yok (null → NOT NULL'a takılır); eski harcama kesindir.
      hr.taslak := coalesce(hr.taslak, false);
      insert into public.harcamalar select hr.* on conflict do nothing;
      insert into public.harcama_paylari
        select (jsonb_populate_record(null::public.harcama_paylari, x.old)).*
        from public.changes x
        where x.trip_id = d.trip_id and x.at = d.at and x.entity = 'harcama_paylari' and x.entity_id = d.entity_id and x.new is null
      on conflict do nothing;
    else
      if not exists (select 1 from public.harcamalar x where x.id = h and x.trip_id = d.trip_id) then
        raise exception 'geri alınamaz' using errcode = '22023';
      end if;
      select jsonb_object_agg(x.field, x.old), string_agg(format('%I = (y.r).%I', x.field, x.field), ', ')
        into eski, setler
        from public.changes x
        where x.trip_id = d.trip_id and x.entity = 'harcamalar' and x.entity_id = d.entity_id and x.at = d.at
          and x.field = any (array['aciklama', 'tutar_kurus', 'para_birimi', 'tl_kurus', 'kategori', 'odeyen_id', 'stop_id', 'fis_yolu']);
      if eski ? 'stop_id' and eski ->> 'stop_id' is not null
         and not exists (select 1 from public.stops s where s.id = (eski ->> 'stop_id')::uuid) then
        eski := jsonb_set(eski, '{stop_id}', 'null'::jsonb);
      end if;
      execute format('update public.harcamalar t set %s updated_at = now() from (select jsonb_populate_record(null::public.harcamalar, $1) as r) y where t.id = $2 and t.trip_id = $3',
                     coalesce(setler || ',', ''))
        using coalesce(eski, '{}'::jsonb), h, d.trip_id;
      -- Aynı işlemdeki pay değişiklikleri sondan başa geri alınır.
      for r in
        select x.old, x.new from public.changes x
        where x.trip_id = d.trip_id and x.at = d.at and x.entity = 'harcama_paylari' and x.entity_id = d.entity_id
        order by x.id desc
      loop
        if r.old is null then
          delete from public.harcama_paylari where harcama_id = h and user_id = (r.new ->> 'user_id')::uuid;
        elsif r.new is null then
          insert into public.harcama_paylari select (jsonb_populate_record(null::public.harcama_paylari, r.old)).* on conflict do nothing;
        else
          update public.harcama_paylari set pay_kurus = (r.old ->> 'pay_kurus')::bigint
          where harcama_id = h and user_id = (r.old ->> 'user_id')::uuid;
        end if;
      end loop;
    end if;
    return;
  end if;

  if d.entity = 'odesmeler' then
    satir := coalesce(d.old, d.new);
    if auth.uid() is distinct from (satir ->> 'kimden')::uuid and auth.uid() is distinct from (satir ->> 'kime')::uuid then
      raise exception 'ödeşmeyi yalnız iki taraf değiştirir' using errcode = '42501';
    end if;
    if d.old is null then
      delete from public.odesmeler where id = d.entity_id::uuid and trip_id = d.trip_id;
    else
      insert into public.odesmeler
        select o.id, o.trip_id, o.kimden, o.kime, o.tl_kurus,
               case when exists (select 1 from auth.users u where u.id = o.olusturan) then o.olusturan end, o.created_at
        from jsonb_populate_record(null::public.odesmeler, d.old) o
      on conflict do nothing;
    end if;
    return;
  end if;

  if d.field is not null then
    -- Geri alınabilir alanlar (beyaz liste); varış / tamamlama / kimlik alanları geri alınmaz.
    izinli := case d.entity
      when 'places' then array['note', 'default_minutes']
      when 'stops' then array['day_id', 'order_key', 'minutes', 'skipped']
      when 'days' then array['start_time', 'end_time', 'order_manual', 'start_stay_id', 'end_stay_id']
    end;
    if izinli is null then
      raise exception 'geri alınamaz' using errcode = '22023';
    end if;
    select jsonb_object_agg(x.field, x.old), string_agg(format('%I = (y.r).%I', x.field, x.field), ', ')
      into eski, setler
      from public.changes x
      where x.trip_id = d.trip_id and x.entity = d.entity and x.entity_id = d.entity_id and x.at = d.at
        and x.field = any (izinli);
    if setler is null then
      raise exception 'geri alınamaz' using errcode = '22023';
    end if;
    -- PRD 3.8 KK3: notu yalnız ekleyen ya da sahip değiştirir; tanımlayıcı yetkiyle çalışıldığı için places_guard burada
    -- devreye girmez, aynı kural burada uygulanır.
    if d.entity = 'places' and eski ? 'note' then
      select p.added_by into ekleyen from public.places p where p.id = d.entity_id::uuid and p.trip_id = d.trip_id;
      if auth.uid() is distinct from ekleyen and not public.is_owner(d.trip_id) then
        raise exception 'notu yalnızca ekleyen ya da sahip düzenler' using errcode = '42501';
      end if;
    end if;
    execute format('update public.%I t set %s from (select jsonb_populate_record(null::public.%I, $1) as r) y where t.id = $2 and t.trip_id = $3',
                   d.entity, setler, d.entity)
      using eski, d.entity_id::uuid, d.trip_id;
  elsif d.old is null then
    if d.entity not in ('places', 'stops') then
      raise exception 'geri alınamaz' using errcode = '22023';
    end if;
    execute format('delete from public.%I where id = $1 and trip_id = $2', d.entity) using d.entity_id::uuid, d.trip_id;
  else
    if d.entity not in ('places', 'stops') then
      raise exception 'geri alınamaz' using errcode = '22023';
    end if;
    -- Önce mekanlar, sonra aynı işlemde silinen duraklar (mekan silinince durağı da gider). Yalnız kayıtta olan sütunlar
    -- yazılır; sonradan eklenen NOT NULL sütunlar (ör. stops.auto_completed) tablo varsayılanını alır.
    for r in
      select x.entity, x.old from public.changes x
      where x.trip_id = d.trip_id and x.at = d.at and x.field is null and x.new is null and x.entity in ('places', 'stops')
        and x.old ->> 'trip_id' = d.trip_id::text
      order by case x.entity when 'places' then 0 else 1 end, x.id
    loop
      select string_agg(format('%I', a.attname), ', ' order by a.attnum) into sutunlar
        from pg_catalog.pg_attribute a
        where a.attrelid = format('public.%I', r.entity)::regclass and a.attnum > 0 and not a.attisdropped and r.old ? a.attname;
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) on conflict do nothing',
                     r.entity, sutunlar, sutunlar, r.entity)
        using r.old;
    end loop;
  end if;
end;
$$;
revoke execute on function public.degisikligi_geri_al(bigint) from public, anon;
grant execute on function public.degisikligi_geri_al(bigint) to authenticated;
