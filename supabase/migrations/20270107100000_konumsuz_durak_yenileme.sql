-- #329 KK6 (#318 takibi): koordinatı boşalmış satırlar da yenilenir.
-- #318 (20261127000000) yenileme listesine yalnız koordinatı dolu satırları alıyordu: 30. günde boşalan koordinat bir daha
-- istenmiyor, durak listede "haritada yok" kalıyordu. Artık:
-- 1. `place_id`'si dolu ve koordinatı boş satırlar (places, trips şehri ve oteli, stays) da listeye girer, ama sıranın SONUNDA:
--    önce koordinatı dolu ve yenileme yaşındaki satırlar (30 gün kuralı onlara bağlı), sonra boşlar.
-- 2. Aynı place_id 20 saatte bir kez denenir (mevcut `places_yenileme_deneme.son_deneme` kuralı, değişmedi).
-- 3. Google 404 dönen place_id bir daha denenmez: `places_yenileme_deneme.bulunamadi` damgası. 404'ten SONRA yeniden eklenen
--    satır (damgası 404'ten yeni) yine denenir. Mekân satırına da `places.konum_bulunamadi` yazılır; uygulama listede
--    "Konum bulunamadı" der (koordinatı boşsa ve damga 404'ten eskiyse).
-- 4. Başarılı yenileme boş satıra da yazar (koordinat + damga), 404 işaretlerini kaldırır.
-- Sayaç aynı (`places_yenileme_sayac`, aylık 8.000); Edge Function'daki tur sınırı aynı (250).
-- Saklanan yeni alanlar Google içeriği değildir (yalnız "Google bu kimliği bulamadı" anı); PRD §7 ile uyumlu.
-- 5. `konum_bulunamadi`yı yalnız iş yazar: üye güncellemede değiştiremez (places_guard), eklemede veremez (places_ekleme_guard).
-- Veri silen ifade yok: yalnız yeni sütun, görünüm, dizin, tetikleyici ve `create or replace` fonksiyon. Bu dosya hiçbir
-- fonksiyonu çağırmaz.

alter table public.places add column konum_bulunamadi timestamptz;
comment on column public.places.konum_bulunamadi is
  '#329 KK6: koordinat yenilemesinde Google bu place_id için 404 döndü (an). Koordinat boşken ve damga bundan eskiyken uygulama "Konum bulunamadı" der.';

alter table public.places_yenileme_deneme add column bulunamadi timestamptz;
comment on column public.places_yenileme_deneme.bulunamadi is
  '#329 KK6: Google 404 anı. Damgası bundan eski boş satır bir daha denenmez; başarılı yenileme temizler.';

create index places_bos_konum_idx on public.places (place_id) where lat is null;

-- Dört kaynağın place_id'si dolu, koordinatı boş satırları (yalnız fonksiyonlar kullanır). Damga: satırın son Google çekimi.
create view public.google_bos_koordinatlari with (security_invoker = true) as
  select place_id, google_fetched_at as damga from public.places where lat is null
  union all
  select city_place_id, google_fetched_at from public.trips where lat is null and city_place_id is not null
  union all
  select hotel_place_id, hotel_fetched_at from public.trips where hotel_lat is null and hotel_place_id is not null
  union all
  select place_id, google_fetched_at from public.stays where lat is null and place_id is not null;
revoke all on public.google_bos_koordinatlari from public, anon, authenticated;

-- Yenilenecek place_id'ler. Sıra: koordinatı dolu (yenileme yaşında) önce, boş olanlar sonra; her grupta hiç denenmemiş
-- önce, sonra en eski damga. Son 20 saatte denenen atlanır. 404 almış ve o andan beri yeniden eklenmemiş boş satır alınmaz.
-- Seçilenlerin son_deneme'si şimdi olur. p_adet 0–500. (İmza ve dönüş 20261127000000 ile aynı.)
create or replace function public.places_yenilenecekler(p_adet integer)
returns table (place_id text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_adet is null or p_adet not between 0 and 500 then
    raise exception 'p_adet 0–500' using errcode = '22023';
  end if;
  return query
    with dolu as (
      select k.place_id as pid, min(k.damga) as damga
      from public.google_koordinatlari k
      where k.damga is null or k.damga < public.places_yenileme_esigi()
      group by k.place_id
    ), bos as (
      select b.place_id as pid, min(b.damga) as damga
      from public.google_bos_koordinatlari b
      left join public.places_yenileme_deneme d on d.place_id = b.place_id
      where d.bulunamadi is null or (b.damga is not null and b.damga > d.bulunamadi)
      group by b.place_id
    ), aday as (
      select x.pid, x.damga, false as bos from dolu x
      union all
      select y.pid, y.damga, true from bos y where not exists (select 1 from dolu z where z.pid = y.pid)
    ), secilen as (
      select a.pid, row_number() over (order by a.bos, (d.son_deneme is not null), a.damga nulls first, a.pid) as sira
      from aday a
      left join public.places_yenileme_deneme d on d.place_id = a.pid
      where d.son_deneme is null or d.son_deneme < now() - interval '20 hours'
      order by sira
      limit p_adet
    ), isaret as (
      insert into public.places_yenileme_deneme as d (place_id, son_deneme)
      select s.pid, now() from secilen s
      on conflict (place_id) do update set son_deneme = excluded.son_deneme
    )
    select s.pid from secilen s order by s.sira;
end;
$$;
revoke execute on function public.places_yenilenecekler(integer) from public, anon, authenticated;
grant execute on function public.places_yenilenecekler(integer) to service_role;

-- Yeni koordinatı o place_id'nin yenileme yaşındaki ve koordinatı boş bütün satırlarına (dört kaynak) yazar, damgayı now()
-- yapar; yazılan satır sayısını döner. Taze satıra (kullanıcı bu arada yeniden ekledi) dokunulmaz. Başarı 404 işaretlerini
-- kaldırır. (İmza ve dönüş 20261127000000 ile aynı.)
create or replace function public.places_koordinat_yenile(p_place_id text, p_lat double precision, p_lng double precision)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_adet integer;
  v_toplam integer := 0;
begin
  if p_place_id is null or p_place_id = '' or char_length(p_place_id) > 300 then
    raise exception 'place_id geçersiz' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'koordinat geçersiz' using errcode = '22023';
  end if;
  perform set_config('tripmate.koordinat_yenileme', 'evet', true);
  update public.places set lat = p_lat, lng = p_lng, google_fetched_at = now(), konum_bulunamadi = null
  where place_id = p_place_id and (lat is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.trips set lat = p_lat, lng = p_lng, google_fetched_at = now()
  where city_place_id = p_place_id and (lat is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.trips set hotel_lat = p_lat, hotel_lng = p_lng, hotel_fetched_at = now()
  where hotel_place_id = p_place_id
    and (hotel_lat is null or hotel_fetched_at is null or hotel_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.stays set lat = p_lat, lng = p_lng, google_fetched_at = now()
  where place_id = p_place_id
    and (lat is null or google_fetched_at is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.places_yenileme_deneme set bulunamadi = null where place_id = p_place_id and bulunamadi is not null;
  perform set_config('tripmate.koordinat_yenileme', '', true);
  return v_toplam;
end;
$$;
revoke execute on function public.places_koordinat_yenile(text, double precision, double precision) from public, anon, authenticated;
grant execute on function public.places_koordinat_yenile(text, double precision, double precision) to service_role;

-- Google 404: place_id bir daha denenmez (`bulunamadi`) ve koordinatı boş mekân satırları "Konum bulunamadı" olur.
-- Koordinat boşaltması ayrı (`places_koordinat_bosalt(p_place_id)`, önce o çağrılır). İşaretlenen mekân satırı sayısını döner.
create function public.places_bulunamadi(p_place_id text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_adet integer;
begin
  if p_place_id is null or p_place_id = '' or char_length(p_place_id) > 300 then
    raise exception 'place_id geçersiz' using errcode = '22023';
  end if;
  insert into public.places_yenileme_deneme as d (place_id, son_deneme, bulunamadi) values (p_place_id, now(), now())
  on conflict (place_id) do update set bulunamadi = now();
  update public.places set konum_bulunamadi = now() where place_id = p_place_id and lat is null;
  get diagnostics v_adet = row_count;
  return v_adet;
end;
$$;
revoke execute on function public.places_bulunamadi(text) from public, anon, authenticated;
grant execute on function public.places_bulunamadi(text) to service_role;

-- log_change (20270101000000 sürümü) + tek ek: `konum_bulunamadi` sistem işaretidir, "Son değişiklikler"e düşmez.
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
      if alan not in ('google_fetched_at', 'hotel_fetched_at', 'lat', 'lng', 'hotel_lat', 'hotel_lng', 'canta_turleri', 'konum_bulunamadi')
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

-- `konum_bulunamadi` yalnız iş yazar (places_bulunamadi / places_koordinat_yenile, tanımlayıcı yetkiyle): üye güncellemede
-- değiştiremez (places_guard, init sürümü + bu kural), eklemede veremez (yeni tetikleyici değeri boşaltır).
create or replace function public.places_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.added_by is distinct from old.added_by then
      raise exception 'added_by değiştirilemez' using errcode = '42501';
    end if;
    if new.note is distinct from old.note
       and auth.uid() is distinct from old.added_by
       and not public.is_owner(old.trip_id) then
      raise exception 'notu yalnızca ekleyen ya da sahip düzenler' using errcode = '42501';
    end if;
    if new.konum_bulunamadi is distinct from old.konum_bulunamadi then
      raise exception 'konum_bulunamadi değiştirilemez' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create function public.places_ekleme_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.konum_bulunamadi := null;
  end if;
  return new;
end;
$$;

create trigger places_ekleme_guard
before insert on public.places
for each row execute function public.places_ekleme_guard();
