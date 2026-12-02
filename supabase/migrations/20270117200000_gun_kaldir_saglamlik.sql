-- #1005 KK4 · KK5 (#905 / 20270115100000_gunu_kaldir.sql sonrası küçükler). Yalnız fonksiyon tanımı: migration sırasında hiçbir
-- satır silinmez ya da değişmez; Google'a istek yok. Yetki aynı: seyahatin her üyesi günleri düzenler (`days_all`: is_member);
-- tanımlayıcı yetkiyle çalışan her fonksiyon üyeliği kendisi denetler, search_path boş.
--
-- KK4 · Geri al sağlamlığı:
-- - `gunu_kaldir`: kayıt (`old`) kaldırmadan SONRAKİ bitişi de taşır (`bitis_sonra`). Gövde öncekiyle aynı, yalnız bu alan eklendi.
-- - `gun_kaldirmayi_geri_al`: geri gelen gün kayıttaki `trip_id` yerine kilitlenen gezinin kimliğiyle eklenir. Bitiş yalnız
--   kaldırmanın bıraktığı değer hâlâ yerindeyse eski haline döner; arada biri bitişi değiştirdiyse dokunulmaz. Bu alanı
--   taşımayan (migration öncesi, en çok 10 dk'lık) kayıtta eski davranış sürer.
-- - KK-ek1 · sırasız geri al (iki kaldırma, önce sonraki geri alınır): numara sona çekildiyse geri gelen günün tarihi numaradan
--   (`start_date + numara - 1`, `seyahat_tarihleri` kuralı) yazılır; bitiş en az son günün tarihi olur (yalnız ileri).
--
-- KK5 · Gün ekleme bitişi:
-- - `gun_ekle(p_seyahat)`: istemcinin `days` eklemesinin yerine. Tek işlemde son gün + 1 eklenir (tarihli gezide tarih
--   `start_date + numara - 1`; son günün bitiş otelinden başlar ve oraya döner, #56) ve bitiş yeni günün tarihine uzar (yalnız
--   ileri: gün sayısı tarih aralığından az olan eski gezide bitiş zaten sonra ise değişmez). Bitişin değişiklik satırı günün
--   ekleme satırına bağlanır (`grup`): akışta eskisi gibi tek "gün ekledi". Döner: {id, index, bitis} (`bitis` = eklemeden
--   ÖNCEKİ bitiş; Geri al'a verilir).
-- - `gun_eklemeyi_geri_al(p_gun, p_bitis)`: eklenen gün `gunu_kaldir` ile kaldırılır (tek kayıt), bitiş eklemeden önceki
--   değere (`p_bitis`) döner — yalnız eklemenin bıraktığı bitiş hâlâ yerindeyse; değilse (arada biri değiştirdiyse) bitişe
--   dokunulmaz. Böylece gün sayısı tarih aralığından az olan eski gezide Geri al bitişi öne çekmez. `p_bitis` istemciden
--   gelir; üye bitişi zaten değiştirebildiği (`trips_update`) için yetki genişlemez, yine de başlangıçtan önce olamaz.

create or replace function public.gunu_kaldir(p_gun uuid)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  g public.days;
  t public.trips;
  duraklar jsonb;
  baglar jsonb;
  son_tarih date;
  bitis_sonra date;
  k bigint;
begin
  select * into g from public.days where id = p_gun;
  if g.id is null or auth.uid() is null or not public.is_member(g.trip_id) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  -- Aynı seyahatte eşzamanlı kaldırma / geri alma sırayla çalışsın (gün numaraları kayar).
  select * into t from public.trips where id = g.trip_id for update;
  select * into g from public.days where id = p_gun;
  if g.id is null then
    raise exception 'gün yok' using errcode = 'P0002';
  end if;
  if (select count(*) from public.days d where d.trip_id = g.trip_id) <= 1 then
    raise exception 'tek gün kaldırılamaz' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.order_key), '[]'::jsonb) into duraklar
    from public.stops s where s.day_id = g.id and s.trip_id = g.trip_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'stop_id', h.stop_id)), '[]'::jsonb) into baglar
    from public.harcamalar h join public.stops s on s.id = h.stop_id
    where s.day_id = g.id and h.trip_id = g.trip_id and not h.taslak;

  delete from public.days where id = g.id;
  -- (trip_id, index) tekilliği ertelenmiş: kayma tek ifadede güvenli.
  update public.days set index = index - 1, date = date - 1 where trip_id = g.trip_id and index > g.index;

  select max(d.date) into son_tarih from public.days d where d.trip_id = g.trip_id;
  bitis_sonra := t.end_date;
  if t.end_date is not null and son_tarih is not null and son_tarih < t.end_date then
    update public.trips set end_date = son_tarih where id = t.id;
    bitis_sonra := son_tarih;
  end if;

  insert into public.changes (trip_id, user_id, entity, entity_id, old, new)
    values (g.trip_id, (select u.id from auth.users u where u.id = auth.uid()), 'gun_kaldir', g.id::text,
            jsonb_build_object('gun', to_jsonb(g), 'duraklar', duraklar, 'harcamalar', baglar, 'bitis', t.end_date,
                               'bitis_sonra', bitis_sonra),
            jsonb_build_object('index', g.index, 'durak', jsonb_array_length(duraklar)))
    returning id into k;
  update public.changes set grup = k
    where trip_id = g.trip_id and at = now() and id < k and grup is null and entity in ('days', 'stops', 'trips', 'harcamalar');
  return k;
end;
$$;
revoke all on function public.gunu_kaldir(uuid) from public, anon;
grant execute on function public.gunu_kaldir(uuid) to authenticated;

create or replace function public.gun_kaldirmayi_geri_al(p_kayit bigint)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  d public.changes;
  t public.trips;
  g public.days;
  n integer;
  k bigint;
begin
  select * into d from public.changes where id = p_kayit and entity = 'gun_kaldir';
  if d.id is null or auth.uid() is null or not public.is_member(d.trip_id) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  select * into t from public.trips where id = d.trip_id for update;
  if d.at < now() - interval '10 minutes'
     or exists (select 1 from public.changes x where x.trip_id = d.trip_id and x.entity = 'gun_kaldir_geri' and x.entity_id = d.id::text)
     or exists (select 1 from public.days x where x.id = d.entity_id::uuid) then
    raise exception 'geri alınamaz' using errcode = '22023';
  end if;

  g := jsonb_populate_record(null::public.days, d.old -> 'gun');
  -- Arada başka gün kaldırıldıysa boşluk kalmasın: en çok sona.
  select count(*) into n from public.days x where x.trip_id = d.trip_id;
  if g.index > n + 1 then
    g.index := n + 1;
  end if;
  -- #1005 KK-ek1: tarih numaradan (arada kayan numarayla birlikte); tarihsiz gezide boş kalır.
  if g.date is not null and t.start_date is not null then
    g.date := t.start_date + (g.index - 1);
  end if;
  -- Arada silinen otel boş döner (days_stay_guard).
  if g.start_stay_id is not null and not exists (select 1 from public.stays s where s.id = g.start_stay_id and s.trip_id = d.trip_id) then
    g.start_stay_id := null;
  end if;
  if g.end_stay_id is not null and not exists (select 1 from public.stays s where s.id = g.end_stay_id and s.trip_id = d.trip_id) then
    g.end_stay_id := null;
  end if;

  update public.days set index = index + 1, date = date + 1 where trip_id = d.trip_id and index >= g.index;
  -- #1005 KK4: gün, kilitlenen gezinin kimliğiyle eklenir (kayıttaki anlık görüntünün `trip_id`'si değil).
  insert into public.days (id, trip_id, index, date, start_time, end_time, order_manual, start_stay_id, end_stay_id)
    values (g.id, d.trip_id, g.index, g.date, g.start_time, g.end_time, coalesce(g.order_manual, false), g.start_stay_id, g.end_stay_id);

  -- Duraklar: arada silinen mekanın durağı ve başka güne konmuş mekan (place_ref tekil) geri gelmez; hesabı silinmiş kişinin
  -- varış / tamamlama izi boş döner.
  insert into public.stops (id, trip_id, day_id, place_ref, order_key, minutes, arrived_at, arrived_by, skipped, completed_at,
                            completed_by, auto_completed)
    select s.id, s.trip_id, s.day_id, s.place_ref, s.order_key, s.minutes, s.arrived_at,
           case when exists (select 1 from auth.users u where u.id = s.arrived_by) then s.arrived_by end,
           coalesce(s.skipped, false), s.completed_at,
           case when exists (select 1 from auth.users u where u.id = s.completed_by) then s.completed_by end,
           coalesce(s.auto_completed, false)
    from jsonb_populate_recordset(null::public.stops, d.old -> 'duraklar') s
    where s.day_id = g.id and s.trip_id = d.trip_id
      and exists (select 1 from public.places p where p.id = s.place_ref and p.trip_id = d.trip_id)
  on conflict do nothing;

  update public.harcamalar h set stop_id = (x ->> 'stop_id')::uuid
    from jsonb_array_elements(d.old -> 'harcamalar') x
    where h.id = (x ->> 'id')::uuid and h.trip_id = d.trip_id and h.stop_id is null and not h.taslak
      and exists (select 1 from public.stops s where s.id = (x ->> 'stop_id')::uuid and s.trip_id = d.trip_id);

  -- #1005 KK4: bitiş yalnız kaldırmanın bıraktığı değer hâlâ yerindeyse eski haline döner.
  update public.trips set end_date = (d.old ->> 'bitis')::date
    where id = d.trip_id and (d.old ->> 'bitis') is not null and end_date is distinct from (d.old ->> 'bitis')::date
      and start_date <= (d.old ->> 'bitis')::date
      and (not (d.old ? 'bitis_sonra') or end_date is not distinct from (d.old ->> 'bitis_sonra')::date);
  -- #1005 KK-ek1: sırasız geri alda eski bitiş son günden önce kalabilir (ya da KK4 koşulu tutmaz): bitiş en az son günün tarihi.
  -- Bu adım KK4'ün "arada değişen bitişe dokunma" kuralından önce gelir: her gün gezinin tarih aralığına sığmak zorunda olduğu
  -- için bitiş son günden önceyse (arada biri değiştirmiş olsa da) son güne çekilir; yalnız ileri, bitişi hiç kısaltmaz.
  update public.trips x set end_date = m.son
    from (select max(y.date) as son from public.days y where y.trip_id = d.trip_id) m
    where x.id = d.trip_id and x.end_date is not null and m.son is not null and x.end_date < m.son;

  insert into public.changes (trip_id, user_id, entity, entity_id, old, new)
    values (d.trip_id, (select u.id from auth.users u where u.id = auth.uid()), 'gun_kaldir_geri', d.id::text, null,
            jsonb_build_object('index', g.index))
    returning id into k;
  update public.changes set grup = k
    where trip_id = d.trip_id and at = now() and id < k and grup is null and entity in ('days', 'stops', 'trips', 'harcamalar');
  return g.id;
end;
$$;
revoke all on function public.gun_kaldirmayi_geri_al(bigint) from public, anon;
grant execute on function public.gun_kaldirmayi_geri_al(bigint) to authenticated;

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

create or replace function public.gun_eklemeyi_geri_al(p_gun uuid, p_bitis date)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  g public.days;
  t public.trips;
  hedef date;
  k bigint;
begin
  select * into g from public.days where id = p_gun;
  if g.id is null or auth.uid() is null or not public.is_member(g.trip_id) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  select * into t from public.trips where id = g.trip_id for update;
  select * into g from public.days where id = p_gun;
  if g.id is null then
    raise exception 'gün yok' using errcode = 'P0002';
  end if;
  -- Eklemenin bıraktığı bitiş (`gun_ekle`: yalnız ileri) hâlâ yerindeyse eklemeden önceki değer; değilse bugünkü bitiş kalır.
  hedef := t.end_date;
  if p_bitis is not null and t.end_date is not null and g.date is not null and t.end_date = greatest(p_bitis, g.date)
     and (t.start_date is null or p_bitis >= t.start_date) then
    hedef := p_bitis;
  end if;

  k := public.gunu_kaldir(p_gun);

  if hedef is not null and (select x.end_date from public.trips x where x.id = t.id) is distinct from hedef then
    update public.trips set end_date = hedef where id = t.id;
    update public.changes set grup = k
      where trip_id = t.id and at = now() and id > k and grup is null and entity = 'trips';
    -- Kaldırma kaydı bıraktığı bitişi doğru taşısın (KK4 koşulu).
    update public.changes set old = jsonb_set(old, '{bitis_sonra}', to_jsonb(hedef)) where id = k;
  end if;
  return k;
end;
$$;
revoke all on function public.gun_eklemeyi_geri_al(uuid, date) from public, anon;
grant execute on function public.gun_eklemeyi_geri_al(uuid, date) to authenticated;
