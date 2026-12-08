-- #1046 KK3: walk_cache'te Google yolunun (polyline, drive_*) yaşı `yol_fetched_at`; route-matrix yazışı onu tazelemez, gece işi
-- (`rota_yolu_temizle`) 30 günü geçen yolu satırı silmeden boşaltır. rls_test.sql'den SONRA çalışır (run.sh): onun "Seyahatime
-- al" fikstürünü (seyahat 19201920-…-f1 ve kopyalanan A>B bacağı) kullanır. Her şey geri alınır.
begin;

create function pg_temp.hata_bekle(sorgu text, kod text) returns void
language plpgsql as $$
begin
  execute sorgu;
  raise exception 'HATA BEKLENİYORDU (%): %', kod, sorgu;
exception when others then
  if sqlstate = kod then return; end if;
  if sqlerrm like 'HATA BEKLENİYORDU%' then raise; end if;
  raise exception 'beklenen %, gelen % (%): %', kod, sqlstate, sqlerrm, sorgu;
end;
$$;
grant execute on function pg_temp.hata_bekle(text, text) to authenticated;

-- route-legs'in okuma süzgecinin (`onbellekSuzgeci`, gerçek yol kısmı) SQL karşılığı: yol ≤ 30 günse taze.
create function pg_temp.yol_taze(f text, t text) returns boolean
language sql as $$
  select exists (
    select 1 from public.walk_cache
    where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = f and to_key = t
      and polyline is not null and yol_fetched_at >= now() - interval '30 days'
  );
$$;

-- route-matrix'in upsert'i (PostgREST merge-duplicates: yalnız gönderilen sütunlar güncellenir).
create function pg_temp.matris_yaz(f text, t text, sn integer) returns void
language sql as $$
  insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, fetched_at)
  values ('19201920-0000-4000-8000-0000000000f1', f, t, sn, sn * 2, now())
  on conflict (trip_id, from_key, to_key) do update set
    seconds = excluded.seconds, meters = excluded.meters, fetched_at = excluded.fetched_at;
$$;
grant execute on function pg_temp.yol_taze(text, text), pg_temp.matris_yaz(text, text, integer) to service_role;

do $$
begin
  assert exists (select 1 from public.trips where id = '19201920-0000-4000-8000-0000000000f1'), 'ön koşul: rls_test fikstürü (seyahat f1)';
end $$;

-- Fikstür (superuser): Y1 31 günlük yol (yürüme + araba), Y2 2 günlük yol, Y3 #1046 öncesi satır (damgasız yol),
-- Y4 "rota yok" bayraklı satırın araba yolu (bayrakla yaşar, #1025), Y5 32 günlük yolu olan bayraklı satır.
insert into public.walk_cache
  (trip_id, from_key, to_key, seconds, meters, polyline, mode, drive_seconds, drive_meters, drive_polyline, fetched_at, yol_fetched_at, rota_yok_at)
values
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y1', 'ChIJ-yol-1046-Z1', 3000, 3500, 'eski-yurume', 'DRIVE', 600, 4000, 'eski-araba',
   now() - interval '31 days', now() - interval '31 days', null),
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y2', 'ChIJ-yol-1046-Z2', 300, 400, 'taze-yurume', 'WALK', 500, 3000, 'taze-araba',
   now() - interval '2 days', now() - interval '2 days', null),
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y3', 'ChIJ-yol-1046-Z3', 300, 400, 'damgasiz-yurume', 'WALK', 500, 3000, 'damgasiz-araba',
   now() - interval '1 day', null, null),
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y4', 'ChIJ-yol-1046-Z4', -1, -1, null, 'WALK', 700, 5000, 'bayrakli-araba',
   now() - interval '3 days', null, now() - interval '3 days'),
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y5', 'ChIJ-yol-1046-Z5', 300, 400, 'bayrakli-eski-yurume', 'WALK', null, null, null,
   now() - interval '32 days', now() - interval '32 days', now() - interval '1 day');

-- KK1 · KK3: 31 günlük yolu olan satıra matris yazınca süre ve fetched_at tazelenir, yol ve yaşı değişmez → route-legs onu eski
-- görür (yeniden sorar); taze yolun damgası da matrisle değişmez (route-legs onu yeniden sormaz).
set role service_role;
select pg_temp.matris_yaz('ChIJ-yol-1046-Y1', 'ChIJ-yol-1046-Z1', 2900);
select pg_temp.matris_yaz('ChIJ-yol-1046-Y2', 'ChIJ-yol-1046-Z2', 310);
do $$
declare
  m public.walk_cache;
begin
  select * into m from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y1';
  assert m.seconds = 2900 and m.fetched_at > now() - interval '1 minute', '#1046 KK1: matris kendi sütunlarını tazeler';
  assert m.yol_fetched_at < now() - interval '30 days', '#1046 KK1: matris yolun damgasını tazelemez';
  assert not pg_temp.yol_taze('ChIJ-yol-1046-Y1', 'ChIJ-yol-1046-Z1'), '#1046 KK3: 31 günlük yol matristen sonra taze görünmez';
  assert pg_temp.yol_taze('ChIJ-yol-1046-Y2', 'ChIJ-yol-1046-Z2'), '#1046 KK1: 2 günlük yol matristen sonra da taze (yeniden sorulmaz)';
  assert not pg_temp.yol_taze('ChIJ-yol-1046-Y3', 'ChIJ-yol-1046-Z3'), '#1046: damgasız (eski) yol taze sayılmaz';
end $$;
reset role;

-- KK2: yalnız postgres (gece işi) çalıştırır.
set role authenticated;
select pg_temp.hata_bekle($$select public.rota_yolu_temizle()$$, '42501');
reset role;

-- KK2 · KK3: gece işi sırası (ertelenen cron komutu, 20270124110000): 31 günlük silme, bayrak boşaltma, yol boşaltma.
select public.rota_onbellegi_temizle();
select public.rota_yok_temizle();
select public.rota_yolu_temizle();
do $$
declare
  s public.walk_cache;
begin
  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y1';
  assert found, '#1046 KK2: satır silinmez (matris süresi kalır)';
  assert s.polyline is null and s.drive_seconds is null and s.drive_meters is null and s.drive_polyline is null,
    '#1046 KK3: matristen sonra 31 günlük yol ve araba yolu boşalır';
  assert s.seconds = 2900 and s.meters = 5800 and s.fetched_at > now() - interval '1 minute', '#1046 KK2: matris süresi ve yaşı korunur';

  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y2';
  assert s.polyline = 'taze-yurume' and s.drive_polyline = 'taze-araba' and s.drive_seconds = 500, '#1046 KK2: 2 günlük yol kalır';

  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y3';
  assert found and s.polyline is null and s.drive_polyline is null and s.seconds = 300, '#1046 KK2: damgasız yol boşalır, süre kalır';

  -- #1025 ile çakışma yok: taze bayraklı satırın araba yolu yol temizliğinden etkilenmez (onu rota_yok_temizle yönetir).
  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y4';
  assert s.rota_yok_at is not null and s.drive_polyline = 'bayrakli-araba' and s.drive_seconds = 700, '#1046 KK2: bayraklı satırın araba yolu bayrakla yaşar';

  -- Bayraklı satırdaki eski yürüme yolu da boşalır (bayrak kalır). fetched_at 32 gün: aynı işte 31 günlük silme onu siler.
  assert not exists (select 1 from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y5'),
    '#1046: 31 günü geçen satır yine silinir';
end $$;

-- Bayraklı satırda fetched_at taze ama yol eski: yürüme yolu boşalır, bayrak kalır.
insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, polyline, fetched_at, yol_fetched_at, rota_yok_at) values
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-yol-1046-Y6', 'ChIJ-yol-1046-Z6', 300, 400, 'bayrakli-eski-yurume',
   now() - interval '1 day', now() - interval '35 days', now() - interval '1 day');
select public.rota_yolu_temizle();
do $$
declare
  s public.walk_cache;
begin
  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-yol-1046-Y6';
  assert s.polyline is null and s.rota_yok_at is not null and s.seconds = 300, '#1046 KK2: bayraklı satırın eski yürüme yolu boşalır';
end $$;

-- KK1: "Seyahatime al" kopyası (rls_test KK5) yolun damgasını kaynağın fetched_at'iyle yazar.
do $$
declare
  s public.walk_cache;
begin
  select * into s from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Axxx' and to_key = 'ChIJ-durak-Bxxx';
  assert found and s.polyline is not null, 'ön koşul: rls_test KK5 kopyası';
  assert s.yol_fetched_at = s.fetched_at, '#1046 KK1: kopyalanan yolun damgası kaynağın fetched_at''i';
end $$;

rollback;
