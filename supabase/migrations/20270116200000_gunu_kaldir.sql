-- #905 KK2 · KK3 · KK5 (UX önerileri kanvası `Plan_v31_GunKaldir`, not `nHata31`): Plan'da "Bu günü kaldır" ve 5 sn "Geri al".
-- Tek işlem, değişiklik geçmişinde TEK kayıt (#200 `gunlere_dagit` deseni: satır tetikleyicilerinin yazdıkları kayda `grup`
-- ile bağlanır; akış yalnız grupsuz satırları okur). Kayıtta üye adı yok, yalnız `user_id` (#711).
--
-- `gunu_kaldir(p_gun)`: gün silinir, durakları cascade ile kalkar (mekanlar listede kalır → Listem). Sonraki günler bir öne
-- kayar (gün numarası ve tarih). Bitiş tarihi kalan son günün tarihine çekilir (yalnız geri; gün eklemenin bitişi uzatmadığı
-- eski seyahatlerde bitiş uzamaz). Tek günlük gezide kaldırılamaz. Kayıt (`entity = 'gun_kaldir'`) geri almak için günün,
-- duraklarının, durağa bağlı harcamaların ve eski bitiş tarihinin anlık görüntüsünü taşır (Google verisi yok: duraklar yalnız
-- mekan kimliği taşır).
-- `gun_kaldirmayi_geri_al(p_kayit)`: günü aynı kimlik, numara ve tarihle geri koyar (sonrakiler bir geri kayar), durakları ve
-- harcama bağlarını geri yazar, bitiş tarihini eski haline getirir. Bir kez ve 10 dakika içinde (istemci 5 sn gösterir).
-- Sırasız geri al (iki kaldırma, önce ilki geri alınır): numara sona çekildiyse tarih numaradan (`start_date + numara - 1`,
-- `seyahat_tarihleri` kuralı) yazılır; bitiş en az son günün tarihi olur.
-- Geri alma da tek kayıttır (`gun_kaldir_geri`).
--
-- Yetki: mevcut kural — seyahatin her üyesi günleri düzenler (`days_all`: is_member). Tanımlayıcı yetkiyle çalışır (değişiklik
-- kaydı istemciden yazılamaz); üyelik burada denetlenir. Bu dosya yalnız tanım: migration sırasında hiçbir satır silinmez ya da
-- değişmez. Google'a istek yok.

create function public.gunu_kaldir(p_gun uuid)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  g public.days;
  t public.trips;
  duraklar jsonb;
  baglar jsonb;
  son_tarih date;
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
  if t.end_date is not null and son_tarih is not null and son_tarih < t.end_date then
    update public.trips set end_date = son_tarih where id = t.id;
  end if;

  insert into public.changes (trip_id, user_id, entity, entity_id, old, new)
    values (g.trip_id, (select u.id from auth.users u where u.id = auth.uid()), 'gun_kaldir', g.id::text,
            jsonb_build_object('gun', to_jsonb(g), 'duraklar', duraklar, 'harcamalar', baglar, 'bitis', t.end_date),
            jsonb_build_object('index', g.index, 'durak', jsonb_array_length(duraklar)))
    returning id into k;
  update public.changes set grup = k
    where trip_id = g.trip_id and at = now() and id < k and grup is null and entity in ('days', 'stops', 'trips', 'harcamalar');
  return k;
end;
$$;
revoke all on function public.gunu_kaldir(uuid) from public, anon;
grant execute on function public.gunu_kaldir(uuid) to authenticated;

create function public.gun_kaldirmayi_geri_al(p_kayit bigint)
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
  -- Tarih numaradan (arada kayan numarayla birlikte); tarihsiz gezide boş kalır.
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
  insert into public.days (id, trip_id, index, date, start_time, end_time, order_manual, start_stay_id, end_stay_id)
    values (g.id, g.trip_id, g.index, g.date, g.start_time, g.end_time, coalesce(g.order_manual, false), g.start_stay_id, g.end_stay_id);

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

  update public.trips set end_date = (d.old ->> 'bitis')::date
    where id = d.trip_id and (d.old ->> 'bitis') is not null and end_date is distinct from (d.old ->> 'bitis')::date
      and start_date <= (d.old ->> 'bitis')::date;
  -- Sırasız geri alda eski bitiş son günden önce kalabilir: bitiş en az son günün tarihi.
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
