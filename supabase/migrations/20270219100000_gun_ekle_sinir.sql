-- #1018 KK5 · KK6 (#1016 / #1017 incelemesi küçükleri). Yalnız fonksiyon tanımı (`create or replace function`): migration sırasında
-- hiçbir satır eklenmez, değişmez ya da silinmez; Google'a istek yok. Yetki aynı (her üye günleri düzenler; fonksiyon üyeliği
-- kendisi denetler, search_path boş). Gövde 20270117200000_gun_kaldir_saglamlik.sql'dekiyle aynı; yalnız işaretli satırlar yeni.
--
-- KK5 · `gun_ekle` sınırı: gezi 60 günü geçecekse (yeni gün 61. olacaksa) 22023 ile reddeder; ileti `seyahat_tarihleri`
--   (20261104000000) ile aynı: 'seyahat en çok 60 gün'. İstemci sihirbazın mevcut sınır metnini gösterir.
-- KK6 · `gun_eklemeyi_geri_al` son gün: #1005 KK5 (20270117200000) ile zaten karşılanıyor, fonksiyon değişmedi. Bitiş yalnız
--   "eklemenin bıraktığı bitiş" (= greatest(p_bitis, eklenen günün tarihi)) yerindeyse eski haline döner; arada sonrasına gün
--   eklendiyse bitiş uzamıştır ve Geri al ona dokunmaz. rls_test.sql'de #1018 KK6 testi.
create or replace function public.gun_ekle(p_seyahat uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  t public.trips;
  son public.days;
  n integer;
  tarih date;
  otel uuid;
  yeni uuid;
  satir bigint;
begin
  if p_seyahat is null or auth.uid() is null or not public.is_member(p_seyahat) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  -- Aynı seyahatte eşzamanlı ekleme / kaldırma sırayla çalışsın.
  select * into t from public.trips where id = p_seyahat for update;
  if t.id is null then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  select * into son from public.days x where x.trip_id = t.id order by x.index desc limit 1;
  n := coalesce(son.index, 0) + 1;
  -- #1018 KK5: en çok 60 gün (seyahat_tarihleri ile aynı sınır ve ileti).
  if n > 60 then
    raise exception 'seyahat en çok 60 gün' using errcode = '22023';
  end if;
  tarih := case when t.start_date is not null then t.start_date + (n - 1) end;
  -- #56: yeni gün son günün bitiş otelinden başlar ve oraya döner.
  otel := son.end_stay_id;

  insert into public.days (trip_id, index, date, start_stay_id, end_stay_id)
    values (t.id, n, tarih, otel, otel)
    returning id into yeni;
  if t.end_date is not null and tarih is not null and tarih > t.end_date then
    update public.trips set end_date = tarih where id = t.id;
    select max(c.id) into satir from public.changes c
      where c.trip_id = t.id and c.at = now() and c.entity = 'days' and c.entity_id = yeni::text and c.grup is null;
    update public.changes set grup = satir
      where trip_id = t.id and at = now() and id > satir and grup is null and entity = 'trips';
  end if;
  return jsonb_build_object('id', yeni, 'index', n, 'bitis', t.end_date);
end;
$$;
revoke all on function public.gun_ekle(uuid) from public, anon;
grant execute on function public.gun_ekle(uuid) to authenticated;
