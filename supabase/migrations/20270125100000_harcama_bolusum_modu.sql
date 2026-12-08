-- #1199 (kanvas 25f-B): harcamanın bölüşüm modu ve pay modunda kişi başı pay sayısı saklanır. "Paya göre" bölünen harcama
-- yeniden açılınca yine "Paya göre" ve "{n} pay" görünür; düzenle açılınca pay sayıları dolu gelir.
--   - harcamalar.bolusum_modu: 'esit' · 'tutar' · 'pay'. Eski harcamalarda boş kalır; boşsa uygulama payların dağılımından çıkarır
--     (bolusumOzeti: eşitse Eşit, değilse Tutar).
--   - harcama_paylari.pay_sayisi: yalnız pay modunda dolu (kişinin ağırlığı, ≥ 1). pay_kurus bugünkü kuralla hesaplanır (uygulamada
--     paylariHesapla('pay'): ağırlığa göre, kalan kuruş ödeyene) ve toplam kısıtı aynen geçerlidir.
--   - Yazım yalnız harcama_kaydet'le (yeni imza: son argüman p_bolusum_modu, payda isteğe bağlı "pay_sayisi"). Eski 11 argümanlı
--     imza (yayın sırasında eski uygulama sürümleri) kalır ve modu boş yazar: o sürümle düzenlenen harcama eski çıkarıma döner.
--   - Okuma: var olan RLS (harcamalar_select, harcama_paylari_select: yalnız gezinin üyeleri). Yazma: harcamayı düzenleyebilen
--     (ekleyen ya da sahip) — harcama_kaydet ve harcamalar_update; paylara doğrudan yazım yetkisi yok.
--   - Geri al: düzenlemede `bolusum_modu` alanı ve payların `pay_sayisi`'ı da eski haline döner; silinen harcama ikisiyle birlikte
--     geri gelir (jsonb_populate_record bütün satırı yazar).
-- Veri silme yok: iki boş sütun eklenir, var olan satırlara dokunulmaz.

alter table public.harcamalar add column bolusum_modu text check (bolusum_modu in ('esit', 'tutar', 'pay'));
alter table public.harcama_paylari add column pay_sayisi integer check (pay_sayisi > 0);

-- ---------------------------------------------------------------- harcama_kaydet

-- Gövde 20261105000000_harcamalar.sql ile aynı; ekler: p_bolusum_modu (boş ya da esit/tutar/pay) ve pay modunda her dolu payda
-- "pay_sayisi" (≥ 1 tamsayı, zorunlu). Pay modu dışında pay_sayisi boş yazılır. Değişmeyen pay (tutar ve pay sayısı) yeniden
-- yazılmaz.
create or replace function public.harcama_kaydet(
  p_trip_id uuid,
  p_id uuid,
  p_aciklama text,
  p_tutar_kurus bigint,
  p_para_birimi text,
  p_tl_kurus bigint,
  p_kategori text,
  p_odeyen uuid,
  p_stop_id uuid,
  p_fis_yolu text,
  p_paylar jsonb,
  p_bolusum_modu text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  kimlik uuid := p_id;
  kisi record;
  eski public.harcamalar;
begin
  if auth.uid() is null or not public.is_member(p_trip_id) then
    raise exception 'seyahat bulunamadı' using errcode = '42501';
  end if;
  if kimlik is not null then
    select * into eski from public.harcamalar where id = kimlik and trip_id = p_trip_id;
    if eski.id is null or not public.harcamayi_duzenler(kimlik) then
      raise exception 'harcamayı yalnız ekleyen ya da sahip düzenler' using errcode = '42501';
    end if;
  end if;
  if (kimlik is null or p_odeyen is distinct from eski.odeyen_id) and not public.seyahat_uyesi_mi(p_trip_id, p_odeyen) then
    raise exception 'ödeyen seyahatte değil' using errcode = '22023';
  end if;
  if p_stop_id is not null and (kimlik is null or p_stop_id is distinct from eski.stop_id)
     and not exists (select 1 from public.stops s where s.id = p_stop_id and s.trip_id = p_trip_id) then
    raise exception 'durak bu seyahatte değil' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_paylar) = 'array' then p_paylar else '[]'::jsonb end) e
    where (e ->> 'pay_kurus')::bigint > 0
      and not public.seyahat_uyesi_mi(p_trip_id, (e ->> 'user_id')::uuid)
      and not exists (select 1 from public.harcama_paylari p where p.harcama_id = kimlik and p.user_id = (e ->> 'user_id')::uuid)
  ) then
    raise exception 'pay sahibi seyahatte değil' using errcode = '22023';
  end if;
  if jsonb_typeof(p_paylar) is distinct from 'array'
     or not exists (select 1 from jsonb_array_elements(p_paylar) e where (e ->> 'pay_kurus')::bigint > 0) then
    raise exception 'harcama en az bir kişiye bölünür' using errcode = '22023';
  end if;
  if p_bolusum_modu is not null and p_bolusum_modu not in ('esit', 'tutar', 'pay') then
    raise exception 'bölüşüm modu geçersiz' using errcode = '22023';
  end if;
  -- Pay modunda her dolu payın pay sayısı ≥ 1 tamsayı.
  if p_bolusum_modu = 'pay' and exists (
    select 1 from jsonb_array_elements(p_paylar) e
    where (e ->> 'pay_kurus')::bigint > 0
      and case when jsonb_typeof(e -> 'pay_sayisi') = 'number' and (e ->> 'pay_sayisi') ~ '^[0-9]{1,6}$'
            then (e ->> 'pay_sayisi')::integer < 1 else true end
  ) then
    raise exception 'pay modunda her kişinin pay sayısı olmalı' using errcode = '22023';
  end if;

  if kimlik is null then
    insert into public.harcamalar (trip_id, aciklama, tutar_kurus, para_birimi, tl_kurus, kategori, odeyen_id, stop_id, fis_yolu, olusturan,
                                   bolusum_modu)
    values (p_trip_id, trim(coalesce(p_aciklama, '')), p_tutar_kurus, coalesce(p_para_birimi, 'TRY'), p_tl_kurus,
            coalesce(p_kategori, 'diger'), p_odeyen, p_stop_id, p_fis_yolu, auth.uid(), p_bolusum_modu)
    returning id into kimlik;
  else
    update public.harcamalar
    set aciklama = trim(coalesce(p_aciklama, '')), tutar_kurus = p_tutar_kurus, para_birimi = coalesce(p_para_birimi, 'TRY'),
        tl_kurus = p_tl_kurus, kategori = coalesce(p_kategori, 'diger'), odeyen_id = p_odeyen, stop_id = p_stop_id,
        fis_yolu = p_fis_yolu, bolusum_modu = p_bolusum_modu, updated_at = now()
    where id = kimlik and trip_id = p_trip_id;
  end if;

  delete from public.harcama_paylari p
  where p.harcama_id = kimlik
    and not exists (
      select 1 from jsonb_array_elements(p_paylar) e where (e ->> 'user_id')::uuid = p.user_id and (e ->> 'pay_kurus')::bigint > 0
    );
  for kisi in
    select (e ->> 'user_id')::uuid as uid, (e ->> 'pay_kurus')::bigint as pay,
           case when p_bolusum_modu = 'pay' then (e ->> 'pay_sayisi')::integer end as adet
    from jsonb_array_elements(p_paylar) e
    where (e ->> 'pay_kurus')::bigint > 0
  loop
    insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus, pay_sayisi)
    values (kimlik, p_trip_id, kisi.uid, kisi.pay, kisi.adet)
    on conflict (harcama_id, user_id) do update set pay_kurus = excluded.pay_kurus, pay_sayisi = excluded.pay_sayisi
      where (public.harcama_paylari.pay_kurus, public.harcama_paylari.pay_sayisi) is distinct from (excluded.pay_kurus, excluded.pay_sayisi);
  end loop;

  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam immediate;
  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam deferred;
  return kimlik;
end;
$$;

revoke all on function public.harcama_kaydet(uuid, uuid, text, bigint, text, bigint, text, uuid, uuid, text, jsonb, text) from public, anon;
grant execute on function public.harcama_kaydet(uuid, uuid, text, bigint, text, bigint, text, uuid, uuid, text, jsonb, text) to authenticated;

-- Eski imza (yayın penceresinde eski uygulama sürümü çağırır): modu boş yazar, pay sayıları boşalır (eski çıkarım).
create or replace function public.harcama_kaydet(
  p_trip_id uuid,
  p_id uuid,
  p_aciklama text,
  p_tutar_kurus bigint,
  p_para_birimi text,
  p_tl_kurus bigint,
  p_kategori text,
  p_odeyen uuid,
  p_stop_id uuid,
  p_fis_yolu text,
  p_paylar jsonb
)
returns uuid
language sql security definer set search_path = ''
as $$
  select public.harcama_kaydet(p_trip_id, p_id, p_aciklama, p_tutar_kurus, p_para_birimi, p_tl_kurus, p_kategori, p_odeyen,
                               p_stop_id, p_fis_yolu, p_paylar, null::text);
$$;

revoke all on function public.harcama_kaydet(uuid, uuid, text, bigint, text, bigint, text, uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.harcama_kaydet(uuid, uuid, text, bigint, text, bigint, text, uuid, uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------- Geri al

-- Gövde 20261228210000_harcama_taslagi.sql ile aynı; harcama düzenlemesinde iki ek: geri alınabilir alanlara `bolusum_modu`
-- girer; payın tutarı değiştiyse pay sayısı da eski haline döner.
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
      -- #1199: bölüşüm modu ve paylardaki pay sayısı kayıtta varsa birlikte gelir; eski kayıtta yoksa boş (çıkarım).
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
          and x.field = any (array['aciklama', 'tutar_kurus', 'para_birimi', 'tl_kurus', 'kategori', 'odeyen_id', 'stop_id', 'fis_yolu',
                                   'bolusum_modu']);
      if eski ? 'stop_id' and eski ->> 'stop_id' is not null
         and not exists (select 1 from public.stops s where s.id = (eski ->> 'stop_id')::uuid) then
        eski := jsonb_set(eski, '{stop_id}', 'null'::jsonb);
      end if;
      execute format('update public.harcamalar t set %s updated_at = now() from (select jsonb_populate_record(null::public.harcamalar, $1) as r) y where t.id = $2 and t.trip_id = $3',
                     coalesce(setler || ',', ''))
        using coalesce(eski, '{}'::jsonb), h, d.trip_id;
      -- Aynı işlemdeki pay değişiklikleri sondan başa geri alınır (tutar ve #1199 pay sayısı).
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
          update public.harcama_paylari set pay_kurus = (r.old ->> 'pay_kurus')::bigint, pay_sayisi = (r.old ->> 'pay_sayisi')::integer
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
