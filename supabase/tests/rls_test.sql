-- Şema, RLS ve RPC testleri. Her beklenti sağlanmazsa hata fırlatır (psql ON_ERROR_STOP).
-- Kişiler: A = sahip, B = hesaplı ikinci kullanıcı, G = misafir (anonim), X = dışarıdan biri.

\set A '''aaaaaaaa-0000-0000-0000-000000000001'''
\set B '''bbbbbbbb-0000-0000-0000-000000000002'''
\set G '''99999999-0000-0000-0000-000000000003'''
\set X '''eeeeeeee-0000-0000-0000-000000000004'''

insert into auth.users (id, is_anonymous) values
  (:A, false), (:B, false), (:G, true), (:X, false);

create function pg_temp.as_user(u uuid, anonim boolean default false) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'is_anonymous', anonim)::text, false);
$$;

-- Beklenen hata kodu gelmezse başarısız olur.
create function pg_temp.hata_bekle(sorgu text, kod text) returns void
language plpgsql as $$
begin
  execute sorgu;
  raise exception 'HATA BEKLENİYORDU (%): %', kod, sorgu;
exception when others then
  -- #1268: önce kendi "hata gelmedi" iletimiz (varsayılan kodu P0001); yoksa P0001 bekleyen sınama hiç düşmezdi.
  if sqlerrm like 'HATA BEKLENİYORDU%' then raise; end if;
  if sqlstate = kod then return; end if;
  raise exception 'beklenen %, gelen % (%): %', kod, sqlstate, sqlerrm, sorgu;
end;
$$;

grant execute on function pg_temp.as_user(uuid, boolean), pg_temp.hata_bekle(text, text) to anon, authenticated;

-- 1 ── A profil ve 4 günlük seyahat oluşturur
set role authenticated;
select pg_temp.as_user(:A);
insert into public.profiles (id, name, username) values (:A, 'Ece', 'ece');
-- 0.3 yönlendirme cevabı ve damgası kendi satırına yazılır
update public.profiles set next_trip_window = 'bu_ay', onboarding_done_at = now() where id = auth.uid();
do $$ begin assert (select next_trip_window from public.profiles where id = auth.uid()) = 'bu_ay', 'yönlendirme cevabı kaydedilir'; end $$;
-- İstemci gibi RETURNING ile: dönen satır SELECT politikasından geçmeli (tetikleyici henüz üye yazmadan).
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
values (:A, 'ChIJ-roma', 'Roma', 'IT', 41.9, 12.49, 'Europe/Rome', '2026-10-12', '2026-10-15')
returning id;
select pg_temp.hata_bekle($$update public.trips set country_code = 'ita'$$, '23514');

do $$
declare s record;
begin
  select * into s from public.trips;
  assert s.day_end = '20:00', 'gün bitişi varsayılanı 20:00';
  assert s.invite_token ~ '^[0-9A-Za-z]{8}$', 'token 8 karakter base62: ' || s.invite_token;
  assert (select count(*) from public.days where trip_id = s.id) = 4, '4 gün oluşmalı';
  assert (select max(date) from public.days where trip_id = s.id) = '2026-10-15', 'son gün tarihi';
  assert (select role from public.members where trip_id = s.id) = 'owner', 'A sahip';
  assert (select display_name from public.members where trip_id = s.id) = 'Ece', 'ad profilden';
end $$;

select pg_temp.hata_bekle(
  $$insert into public.profiles (id, name, username) values ('aaaaaaaa-0000-0000-0000-000000000001', 'x', 'Buyuk')$$,
  '23514');

reset role;
select id as trip from public.trips \gset
set role authenticated;

-- 2 ── X seyahati göremez; anon davet özetini görür
select pg_temp.as_user(:X);
do $$ begin assert (select count(*) from public.trips) = 0, 'X seyahati görmemeli'; end $$;
select pg_temp.hata_bekle(
  format($$insert into public.places (trip_id, place_id, lat, lng, added_by)
    values (%L, 'p', 0, 0, 'eeeeeeee-0000-0000-0000-000000000004')$$, :'trip'),
  '42501');

reset role;
select invite_token as token from public.trips \gset
select set_config('test.token', :'token', false);
set role anon;
select pg_temp.as_user(null);
do $$ begin assert (select count(*) from public.trips) = 0, 'anon tabloyu okuyamaz'; end $$;
select * from public.invite_preview(:'token');
do $$
begin
  assert (select member_count from public.invite_preview(current_setting('test.token'))) = 1, 'özet üye sayısı';
end $$;
select pg_temp.hata_bekle($$select public.join_trip('x', 'y')$$, '42501');

-- 3 ── G misafir olarak katılır, mekan ekler; seyahat ya da profil oluşturamaz
set role authenticated;
select pg_temp.as_user(:G, true);
select public.join_trip(:'token', ' Mert ');
do $$
begin
  assert (select guest from public.members where user_id = auth.uid()), 'misafir guest=true';
  assert (select display_name from public.members where user_id = auth.uid()) = 'Mert', 'ad kırpılır';
  assert (select count(*) from public.trips) = 1, 'G seyahati görür';
end $$;
insert into public.places (trip_id, place_id, primary_type, lat, lng, default_minutes, added_by, note)
select id, 'ChIJ-forum', 'tourist_attraction', 41.89, 12.48, 60, :G, 'bilet ortak' from public.trips;
select pg_temp.hata_bekle(
  $$insert into public.places (trip_id, place_id, lat, lng, added_by)
    select id, 'ChIJ-baska', 0, 0, 'aaaaaaaa-0000-0000-0000-000000000001' from public.trips$$,
  '42501');
select pg_temp.hata_bekle(
  $$insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz)
    values ('99999999-0000-0000-0000-000000000003', 'c', 'Paris', 0, 0, 'Europe/Paris')$$,
  '42501');
select pg_temp.hata_bekle(
  $$insert into public.profiles (id, name, username) values ('99999999-0000-0000-0000-000000000003', 'Mert', 'mert')$$,
  '42501');
select pg_temp.hata_bekle($$update public.trips set invite_token = 'abcdefgh'$$, '42501');
select pg_temp.hata_bekle($$select public.rotate_invite_token(id) from public.trips$$, '42501');

-- 4 ── A mekan ekler; G A'nın notunu değiştiremez, sahip G'ninkini değiştirebilir
select pg_temp.as_user(:A);
insert into public.places (trip_id, place_id, primary_type, lat, lng, default_minutes, added_by, note)
select id, 'ChIJ-kolezyum', 'tourist_attraction', 41.89, 12.49, 90, :A, 'erken git' from public.trips;
update public.places set note = 'sahip düzeltti' where place_id = 'ChIJ-forum';

select pg_temp.as_user(:G, true);
select pg_temp.hata_bekle($$update public.places set note = 'x' where place_id = 'ChIJ-kolezyum'$$, '42501');
select pg_temp.hata_bekle(
  $$update public.places set added_by = '99999999-0000-0000-0000-000000000003' where place_id = 'ChIJ-kolezyum'$$,
  '42501');
update public.places set default_minutes = 120 where place_id = 'ChIJ-kolezyum';
do $$
begin
  assert (select default_minutes from public.places where place_id = 'ChIJ-kolezyum') = 120,
    'üye başkasının mekanında süreyi değiştirebilir';
end $$;

-- 5 ── B katılır; duraklar aynı seyahatin günü ve mekanıyla sınırlı
select pg_temp.as_user(:B);
insert into public.profiles (id, name, username) values (:B, 'Deniz', 'deniz');
select public.join_trip(:'token', 'Deniz');
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select d.trip_id, d.id, p.id, 'a0', 90
from public.days d join public.places p on p.trip_id = d.trip_id
where d.index = 1 and p.place_id = 'ChIJ-kolezyum';
select pg_temp.hata_bekle(
  $$insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
    select d.trip_id, d.id, p.id, 'a1', 30
    from public.days d join public.places p on p.trip_id = d.trip_id
    where d.index = 2 and p.place_id = 'ChIJ-kolezyum'$$,
  '23505');
-- #140: süre 15'in katı olmak zorunda değil; 15–480 dışı reddedilir.
select pg_temp.hata_bekle(
  $$update public.stops set minutes = 10$$,
  '23514');
update public.stops set arrived_at = now(), arrived_by = auth.uid();
-- #43: Tamamlandı (üye yazar) ve otomatik tamamlanma bayrağı.
update public.stops set completed_at = now(), completed_by = auth.uid(), auto_completed = false;
update public.stops set completed_at = null, completed_by = null, auto_completed = true;
-- #45: puanlama — üye kendi puanını yazar; etiket listesi sınırlı; başkası adına yazamaz.
insert into public.stop_ratings (trip_id, place_ref, stars, tags, note)
select p.trip_id, p.id, 5, array['sakin', 'fotograf'], 'sabah erken git' from public.places p where p.place_id = 'ChIJ-kolezyum';
select pg_temp.hata_bekle(
  $$insert into public.stop_ratings (trip_id, place_ref, stars, tags)
    select p.trip_id, p.id, 4, array['uydurma'] from public.places p where p.place_id = 'ChIJ-kolezyum'$$,
  '23514');
select pg_temp.hata_bekle(
  $$insert into public.stop_ratings (trip_id, place_ref, user_id, stars)
    select p.trip_id, p.id, 'aaaaaaaa-0000-0000-0000-000000000001', 3 from public.places p where p.place_id = 'ChIJ-kolezyum'$$,
  '42501');
update public.stop_ratings set stars = 4 where user_id = auth.uid();
do $$ begin
  assert (select count(*) from public.stop_ratings) = 1, 'üye seyahatin puanını görür';
  assert to_regprocedure('public.mekan_ipuclari(text)') is null, '#47: ipucu RPC kaldırıldı';
end $$;
select pg_temp.hata_bekle(
  $$insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters)
    select id, 'hotel', 'x', 60, 80 from public.trips$$,
  '42501');

-- 6 ── Değişiklik akışı tetikleyiciyle dolar, istemci yazamaz
do $$
begin
  assert exists (select 1 from public.changes where entity = 'places' and field is null and user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
    'mekan ekleme kaydı';
  assert exists (select 1 from public.changes where entity = 'places' and field = 'default_minutes' and new = '120'),
    'alan bazlı güncelleme kaydı';
  assert exists (select 1 from public.changes where entity = 'stops' and field = 'arrived_at'
                 and user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'varış kaydı';
  assert exists (select 1 from public.changes where entity = 'stops' and field = 'completed_at'
                 and user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'Tamamlandı kaydı';
end $$;
select pg_temp.hata_bekle(
  $$insert into public.changes (trip_id, entity, entity_id) select id, 'x', 'y' from public.trips$$,
  '42501');

-- 7 ── Üyelik: misafir ayrılabilir, sahip kendini silemez, üye rolünü değiştiremez
select pg_temp.hata_bekle($$update public.members set role = 'owner' where user_id = auth.uid()$$, '42501');
select pg_temp.as_user(:A);
delete from public.members where user_id = :A;
do $$ begin assert (select count(*) from public.members) = 3, 'sahip kendini silememeli'; end $$;
select public.rotate_invite_token(id) from public.trips;

-- 8 ── Hesap silme: önce önizleme (A sahip → Deniz'e devir), sonra silme; auth kaydı gider, sahiplik B'ye geçer
do $$
declare o record;
begin
  select * into o from public.account_deletion_preview();
  assert o.outcome = 'transfer' and o.new_owner_name = 'Deniz',
    'önizleme Deniz''e devir olmalı, gelen: ' || coalesce(o.outcome, 'null') || '/' || coalesce(o.new_owner_name, 'null');
  assert (select count(*) from public.account_deletion_preview()) = 1, 'önizlemede tek seyahat';
end $$;
select pg_temp.as_user(:G, true);
do $$ begin assert (select count(*) from public.account_deletion_preview()) = 0, 'misafir sahip değil, önizleme boş'; end $$;
select pg_temp.as_user(:A);
select public.delete_account();
reset role;
do $$
begin
  assert not exists (select 1 from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'auth kaydı silinmeli';
  assert not exists (select 1 from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'profil silinmeli';
  assert (select added_by from public.places where place_id = 'ChIJ-kolezyum') is null, 'A''nın mekanı kalır, ekleyen boşalır';
  -- #383: devir kaydında ad yok (kim `user_id`, seyahat `entity_id`); `changes`'ın hiçbir satırında silinenin adı geçmez.
  assert exists (select 1 from public.changes where field = 'ownership_transferred' and old is null and new is null),
    '#383: sahiplik devri adsız kaydedilmeli';
  assert exists (select 1 from public.changes where entity = 'members' and entity_id = 'aaaaaaaa-0000-0000-0000-000000000001'
                 and field is null and old is not null and new is null), '#383: A''nın ayrılışı kayıtlı';
  assert not exists (select 1 from public.changes c
                     where position('"Ece"' in coalesce(c.old::text, '') || coalesce(c.new::text, '')) > 0),
    '#383: hesap silinince changes''ta ad kalmaz';
  assert not exists (select 1 from public.changes c where c.entity = 'members'
                     and (coalesce(c.old ? 'display_name', false) or coalesce(c.new ? 'display_name', false)
                          or c.field = 'display_name')), '#383: üyelik kaydında display_name yok';
  assert (select owner_id from public.trips) = 'bbbbbbbb-0000-0000-0000-000000000002', 'sahiplik B''ye geçmeli';
  assert (select role from public.members where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'owner', 'B sahip rolünde';
  assert (select count(*) from public.members where role = 'owner') = 1, 'tek sahip kalmalı';
  assert not exists (select 1 from public.members where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'A üyelikten çıkmalı';
  assert (select invite_token from public.trips) <> current_setting('test.token'), 'token yenilendi';
end $$;

-- 9 ── Seyahat silinince alt satırlar ve kayıtlar temizlenir
delete from public.trips;
do $$
begin
  assert (select count(*) from public.places) = 0 and (select count(*) from public.changes) = 0, 'cascade';
end $$;

-- 10 ── Avatar deposu: yalnızca kendi klasörüne yazılır, misafir yazamaz, herkes okur
set role authenticated;
select pg_temp.as_user(:A);
insert into storage.objects (bucket_id, name, owner)
values ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/avatar.jpg', :A);
select pg_temp.hata_bekle(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000002/avatar.jpg')$$,
  '42501');
select pg_temp.hata_bekle(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'avatar.jpg')$$,
  '42501');
update storage.objects set metadata = '{"v": 2}' where name like 'aaaaaaaa%';
select pg_temp.as_user(:G, true);
select pg_temp.hata_bekle(
  $$insert into storage.objects (bucket_id, name) values ('avatars', '99999999-0000-0000-0000-000000000003/avatar.jpg')$$,
  '42501');
-- delete/update politikaları satırı görünmez kılar, hata vermez: silme etkisiz kalmalı.
delete from storage.objects where name like 'aaaaaaaa%';
update storage.objects set metadata = '{"v": 3}' where name like 'aaaaaaaa%';
-- #229 KK2: kova listelenemez — misafir ve başka kullanıcı A'nın dosyasını görmez; A kendi klasörünü görür (upsert/remove).
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'avatars') = 0, '#229: misafir avatars listeleyemez'; end $$;
select pg_temp.as_user(:B);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'avatars') = 0, '#229: başka kullanıcı avatars listeleyemez'; end $$;
select pg_temp.as_user(:A);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'avatars') = 1, '#229: kullanıcı kendi avatarını görür'; end $$;
set role anon;
select pg_temp.as_user(null);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'avatars') = 0, '#229 KK2: anon avatars listeleyemez'; end $$;
reset role;
do $$
begin
  assert (select metadata from storage.objects where name like 'aaaaaaaa%') = '{"v": 2}', 'misafir başkasının avatarını değiştiremez';
  assert (select public from storage.buckets where id = 'avatars'), '#229 KK2: kova public kalır (genel adresle okuma)';
end $$;

-- 11 ── #56 gün bazlı otel (stays): üye ekler, günlere bağlar; başka seyahatin oteli bağlanamaz; başkası göremez;
-- otel silinince günler "otel yok" olur; günün oteli değişikliği akışa yazılır; eski hotel_* taşıması.
set role authenticated;
select pg_temp.as_user(:X);
insert into public.profiles (id, name, username) values (:X, 'Yabancı', 'yabanci');
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date)
values (:X, 'ChIJ-paris', 'Paris', 48.85, 2.35, 'Europe/Paris', '2026-11-01', '2026-11-03');
insert into public.stays (trip_id, place_id, lat, lng, label) select id, 'ChIJ-ibis', 48.86, 2.34, 'Ibis' from public.trips;
select pg_temp.hata_bekle(
  $$insert into public.stays (trip_id, lat, lng, created_by) select id, 0, 0, 'bbbbbbbb-0000-0000-0000-000000000002' from public.trips$$,
  '42501');
update public.days set start_stay_id = (select id from public.stays), end_stay_id = (select id from public.stays) where index >= 2;
do $$
begin
  assert (select count(*) from public.days where start_stay_id is not null) = 2, '2. gün ve sonrası otelli';
  assert (select start_stay_id from public.days where index = 1) is null, '1. gün otelsiz';
  assert exists (select 1 from public.changes where entity = 'days' and field = 'start_stay_id'), 'günün oteli akışa yazılır';
  assert exists (select 1 from public.changes where entity = 'stays' and field is null), 'otel ekleme akışa yazılır';
end $$;

-- Başkasının seyahati ve oteli: B göremez; X kendi gününe başka seyahatin otelini bağlayamaz.
reset role;
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'ChIJ-lyon', 'Lyon', 45.76, 4.83, 'Europe/Paris', '2026-12-01', '2026-12-01');
insert into public.stays (trip_id, lat, lng, label, created_by) select id, 45.76, 4.84, 'Lyon oteli', 'bbbbbbbb-0000-0000-0000-000000000002' from public.trips where city_label = 'Lyon';
select id as lstay from public.stays where label = 'Lyon oteli' \gset
set role authenticated;
select pg_temp.as_user(:X);
do $$ begin assert (select count(*) from public.stays) = 1, 'X yalnız kendi seyahatinin otelini görür'; end $$;
select pg_temp.hata_bekle(format($$update public.days set start_stay_id = %L where index = 1$$, :'lstay'), '23503');

-- Otel silinince günler otelsiz kalır.
delete from public.stays where place_id = 'ChIJ-ibis';
do $$ begin assert (select count(*) from public.days where start_stay_id is not null or end_stay_id is not null) = 0, 'otel silinince günler null'; end $$;
reset role;

-- Eski trips.hotel_* taşıması: oteli olan, stays'i olmayan seyahate bir otel; tüm günler ona bağlanır; ikinci çağrı etkisiz.
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, hotel_place_id, hotel_lat, hotel_lng, hotel_label)
values ('eeeeeeee-0000-0000-0000-000000000004', 'ChIJ-nice', 'Nice', 43.70, 7.26, 'Europe/Paris', '2026-12-10', '2026-12-12', 'ChIJ-eski', 43.69, 7.27, 'Eski otel');
do $$
declare nice uuid := (select id from public.trips where city_label = 'Nice');
begin
  assert public.stays_tasi_eski_oteller() = 1, 'yalnız Nice taşınır (Lyon''un oteli zaten var, Paris''in hotel_* boş)';
  -- #584 KK1: place_id'li eski otelin Google adı taşınmaz (trips_google_otel_adi_tutma, stays_google_adi_tutma).
  assert (select place_id = 'ChIJ-eski' and label is null from public.stays where trip_id = nice), 'Nice için eski otel, adsız';
  assert (select count(*) from public.days where trip_id = nice and start_stay_id = end_stay_id and start_stay_id is not null) = 3, 'tüm günler eski otelde';
  assert not exists (select 1 from public.changes where trip_id = nice and entity = 'days' and field = 'start_stay_id'), 'taşıma akışa yazılmaz';
  assert public.stays_tasi_eski_oteller() = 0, 'ikinci çağrı etkisiz';
end $$;
select pg_temp.hata_bekle($$set role authenticated; select public.stays_tasi_eski_oteller()$$, '42501');
reset role;

-- ---------------------------------------------------------------- #98: içerik tabloları ve seyahat adı
reset role;
-- Seed: Eskişehir yayınlı; yayınsız bir şehir ve yayınsız bir yer eklenir (okunmamalı).
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('22222222-2222-4222-8222-000000000002', 'Taslak Şehir', 'taslak', 40, 30, false);
insert into public.yerler (sehir_id, ad, lat, lng, yayin) values ('11111111-1111-4111-8111-000000000001', 'Taslak Yer', 39.7, 30.5, false);
insert into public.yerler (sehir_id, ad, lat, lng, yayin) values ('22222222-2222-4222-8222-000000000002', 'Gizli Şehrin Yeri', 40, 30, true);
set role authenticated;
select pg_temp.as_user(:B);
do $$
begin
  assert (select count(*) from public.sehirler) = 1, 'yalnız yayınlı şehir okunur';
  assert (select count(*) from public.yerler) = 8, 'yalnız yayınlı şehrin yayınlı yerleri okunur (8 seed)';
  assert (select count(*) from public.yerler where one_cikan_sira = 1 and ad = 'Odunpazarı Evleri') = 1, 'öne çıkan sırası seed';
end $$;
-- İstemci içerik yazamaz (politika yok → RLS reddeder).
select pg_temp.hata_bekle($$insert into public.sehirler (ad, slug, lat, lng, yayin) values ('X', 'x-sehir', 1, 1, true)$$, '42501');
-- UPDATE politikası yok: satır görünmez, güncelleme sessizce 0 satır etkiler.
update public.yerler set yayin = false;
reset role;
do $$ begin assert (select count(*) from public.yerler where yayin) = 9, 'istemci içerik güncelleyemez (8 seed + gizli şehrin yeri)'; end $$;
set role authenticated;
set role anon;
select pg_temp.as_user(:G, true);
do $$ begin assert (select count(*) from public.sehirler) = 1, 'anonim de yayınlı şehri okur'; end $$;
reset role;

-- Seyahat adı: üye yazar, 80 karakter sınırı, boşsa null (X'in Nice seyahati bu noktada hâlâ var).
set role authenticated;
select pg_temp.as_user(:X);
update public.trips set name = 'Nice Gezisi' where city_label = 'Nice';
do $$ begin assert (select name from public.trips where city_label = 'Nice') = 'Nice Gezisi', 'seyahat adı yazılır'; end $$;
select pg_temp.hata_bekle($$update public.trips set name = repeat('a', 81) where city_label = 'Nice'$$, '23514');
-- #1573 KK4: Kur cevapları (`kur_tercihleri`) üye tarafından yazılır ve aynı okunur; biçim dışı değer reddedilir.
update public.trips set kur_tercihleri = '{"il":"nice","ilgi_alanlari":["a"],"tempo":"sakin","molalar":["kahve"],"otel":["luks"],"us":"merkez"}'
  where city_label = 'Nice';
do $$ begin
  assert (select kur_tercihleri ->> 'tempo' from public.trips where city_label = 'Nice') = 'sakin', '#1573: tempo yazılır';
  assert (select kur_tercihleri -> 'molalar' from public.trips where city_label = 'Nice') = '["kahve"]'::jsonb, '#1573: molalar aynı okunur';
end $$;
select pg_temp.hata_bekle($$update public.trips set kur_tercihleri = '{"tempo":"hizli"}' where city_label = 'Nice'$$, '23514');
select pg_temp.hata_bekle($$update public.trips set kur_tercihleri = '["dengeli"]' where city_label = 'Nice'$$, '23514');
select pg_temp.hata_bekle($$update public.trips set kur_tercihleri = '{"molalar":"kahve"}' where city_label = 'Nice'$$, '23514');
reset role;
-- Üye olmayan yazamaz (trips_update; satır görünmez, 0 satır).
set role authenticated;
select pg_temp.as_user(:A);
update public.trips set kur_tercihleri = '{"tempo":"yogun"}' where city_label = 'Nice';
reset role;
do $$ begin assert (select kur_tercihleri ->> 'tempo' from public.trips where city_label = 'Nice') = 'sakin', '#1573: üye olmayan yazamaz'; end $$;

-- ---------------------------------------------------------------- #97: geziler, kaydedilenler, olaylar
reset role;
insert into public.geziler (sehir_id, baslik, slug, gun_sayisi, yayin) values ('11111111-1111-4111-8111-000000000001', 'Taslak gezi', 'taslak-gezi', 1, false);
set role authenticated;
select pg_temp.as_user(:B);
do $$
begin
  assert (select count(*) from public.geziler) = 1, 'yalnız yayınlı gezi okunur';
  assert (select count(*) from public.gezi_gunleri) = 2, 'yayınlı gezinin 2 günü';
  assert (select count(*) from public.gezi_duraklari) = 11, 'yayınlı gezinin 11 durağı';
  assert (select mekan_sayisi from public.geziler where slug = 'eskisehir-iki-gun') = 11, 'mekan sayısı seed';
end $$;
-- Kalp: yalnız kendi satırı; başkası adına yazılamaz, başkasınınki görünmez.
insert into public.kaydedilenler (user_id, tur, hedef_id) values (:B, 'gezi', '33333333-3333-4333-8333-000000000001');
select pg_temp.hata_bekle($$insert into public.kaydedilenler (user_id, tur, hedef_id) values ('aaaaaaaa-0000-0000-0000-000000000001', 'gezi', '33333333-3333-4333-8333-000000000001')$$, '42501');
select pg_temp.hata_bekle($$insert into public.kaydedilenler (user_id, tur, hedef_id) values ('bbbbbbbb-0000-0000-0000-000000000002', 'otel', '33333333-3333-4333-8333-000000000001')$$, '23514');
insert into public.olaylar (tur, hedef_id, meta) values ('gezi_goruntulendi', '33333333-3333-4333-8333-000000000001', '{"sayfa": 1}');
select pg_temp.as_user(:X);
do $$
begin
  assert (select count(*) from public.kaydedilenler) = 0, 'X başkasının kalbini görmez';
  assert (select count(*) from public.olaylar) = 0, 'X başkasının olayını görmez';
end $$;
select pg_temp.as_user(:B);
do $$ begin assert (select count(*) from public.kaydedilenler where tur = 'gezi') = 1, 'B kendi kalbini görür'; end $$;
delete from public.kaydedilenler where tur = 'gezi';
do $$ begin assert (select count(*) from public.kaydedilenler) = 0, 'kalp kaldırılır'; end $$;
reset role;

-- ---------------------------------------------------------------- #100: şehir rehberi
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('11111111-1111-4111-8111-000000000099', 'Gizli Şehir', 'gizli-sehir', 40, 30, false)
  on conflict (id) do nothing;
insert into public.sehir_rehberi (sehir_id, bolum, baslik, sira) values ('11111111-1111-4111-8111-000000000099', 'yemek', 'Gizli', 1);
set role authenticated;
select pg_temp.as_user(:B);
do $$
begin
  assert (select count(*) from public.sehir_rehberi) = 4, 'yalnız yayınlı şehrin rehberi okunur (4 bölüm)';
  assert (select ozet from public.sehirler where slug = 'eskisehir') like 'Anadolu%', 'şehir özeti seed';
end $$;
select pg_temp.hata_bekle($$insert into public.sehir_rehberi (sehir_id, bolum, baslik) values ('11111111-1111-4111-8111-000000000001', 'ipucu', 'x')$$, '42501');
set role anon;
do $$ begin assert (select count(*) from public.sehir_rehberi) = 4, 'anon da yayınlı rehberi okur'; end $$;
reset role;

-- ---------------------------------------------------------------- #101: bacak modları (üye yazar, üye olmayan göremez)
reset role;
set role authenticated;
select pg_temp.as_user(:B);
insert into public.bacak_modlari (trip_id, from_key, to_key, mod) select id, 'A', 'B', 'araba' from public.trips limit 1;
update public.bacak_modlari set mod = 'yurume' where from_key = 'A';
do $$ begin assert (select mod from public.bacak_modlari where from_key = 'A') = 'yurume', 'üye bacak modunu değiştirir'; end $$;
select pg_temp.hata_bekle($$insert into public.bacak_modlari (trip_id, from_key, to_key, mod) select id, 'A', 'C', 'toplu' from public.trips limit 1$$, '23514');
select pg_temp.as_user(:X);
do $$ begin assert (select count(*) from public.bacak_modlari) = 0, 'üye olmayan bacak modunu görmez'; end $$;
select pg_temp.hata_bekle($$insert into public.bacak_modlari (trip_id, from_key, to_key, mod) values ('33333333-3333-4333-8333-000000000001', 'A', 'B', 'araba')$$, '42501');
select pg_temp.as_user(:B);
delete from public.bacak_modlari where from_key = 'A';
do $$ begin assert (select count(*) from public.bacak_modlari) = 0, 'otomatiğe dönüş = satır silinir'; end $$;
reset role;

-- ---------------------------------------------------------------- #106: backoffice yöneticisi (is_admin) ve içerik yazma
-- E = Ece (seed admin, doğrulanmış Google hesabı). S = aynı e-postayla doğrulanmamış kayıt. M = JWT'de Ece'nin
-- e-postası ama auth kaydında başka e-posta (eski/sahte JWT). B = sıradan hesap.
-- #312 KK7: testler gerçek adres yerine örnek adresle çalışır; seed yöneticinin (20261016000000, tek satır) adresi testte
-- örnek adresle değiştirilir (repo herkese açık; eski migration'a dokunulmaz).
reset role;
update public.admin_kullanicilar set email = 'yonetici@example.com';
do $$ begin assert (select count(*) from public.admin_kullanicilar) = 1, '#312 KK7: seed tek yönetici'; end $$;
\set E '''eceeceec-0000-0000-0000-000000000005'''
\set S '''55555555-0000-0000-0000-000000000006'''
\set M '''66666666-0000-0000-0000-000000000007'''
insert into auth.users (id, email, email_confirmed_at) values
  (:E, 'Yonetici@Example.com', now()),
  (:S, 'yonetici@example.com', null),
  (:M, 'baska@ornek.com', now());
update auth.users set email = 'b@ornek.com', email_confirmed_at = now() where id = :B;

create function pg_temp.as_email(u uuid, eposta text) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'email', eposta)::text, false);
$$;
grant execute on function pg_temp.as_email(uuid, text) to anon, authenticated;

set role authenticated;
-- Yönetici değiller: doğrulanmamış aynı e-posta, JWT/kayıt uyuşmazlığı, sıradan hesap, misafir.
select pg_temp.as_email(:S, 'yonetici@example.com');
do $$ begin assert not public.is_admin(), 'doğrulanmamış e-posta admin olamaz'; end $$;
select pg_temp.as_email(:M, 'yonetici@example.com');
do $$ begin assert not public.is_admin(), 'JWT e-postası auth kaydıyla uyuşmazsa admin değil'; end $$;
select pg_temp.as_email(:B, 'b@ornek.com');
do $$
begin
  assert not public.is_admin(), 'sıradan hesap admin değil';
  assert (select count(*) from public.admin_kullanicilar) = 0, 'admin listesi admin olmayana görünmez';
  assert (select count(*) from public.sehirler) = 1, 'admin olmayan taslak şehri görmez';
end $$;
select pg_temp.hata_bekle($$insert into public.admin_kullanicilar (email) values ('b@ornek.com')$$, '42501');
select pg_temp.hata_bekle($$insert into public.geziler (sehir_id, baslik, slug) values ('11111111-1111-4111-8111-000000000001', 'x', 'x-gezi')$$, '42501');
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('icerik', 'geziler/x/kapak.jpg')$$, '42501');
select pg_temp.as_user(:G, true);
do $$ begin assert not public.is_admin(), 'misafir admin değil'; end $$;
set role anon;
do $$ begin assert not public.is_admin(), 'oturumsuz admin değil'; end $$;
select pg_temp.hata_bekle($$select count(*) from public.admin_kullanicilar$$, '42501');

-- Ece: e-posta büyük/küçük harf duyarsız; taslak dahil okur; tüm içerik tablolarına yazar.
set role authenticated;
select pg_temp.as_email(:E, 'YONETICI@example.com');
do $$
begin
  assert public.is_admin(), 'Ece admin';
  assert (select count(*) from public.admin_kullanicilar) = 1, 'admin listeyi görür';
  assert (select count(*) from public.sehirler where not yayin) = 2, 'admin taslak şehirleri görür';
  assert (select count(*) from public.yerler where not yayin) = 1, 'admin taslak yeri görür';
  assert (select count(*) from public.geziler where not yayin) = 1, 'admin taslak geziyi görür';
  assert (select count(*) from public.sehir_rehberi) = 5, 'admin yayınsız şehrin rehberini de görür';
end $$;
insert into public.sehirler (id, ad, slug, lat, lng) values ('77777777-7777-4777-8777-000000000001', 'Bursa', 'bursa', 40.19, 29.06);
insert into public.yerler (id, sehir_id, ad, lat, lng) values ('77777777-7777-4777-8777-000000000002', '77777777-7777-4777-8777-000000000001', 'Ulu Cami', 40.18, 29.06);
insert into public.geziler (id, sehir_id, baslik, slug) values ('77777777-7777-4777-8777-000000000003', '77777777-7777-4777-8777-000000000001', 'Bursa''da üç gün', 'bursa-uc-gun');
insert into public.gezi_gunleri (id, gezi_id, sira) values ('77777777-7777-4777-8777-000000000004', '77777777-7777-4777-8777-000000000003', 1);
insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng) values ('77777777-7777-4777-8777-000000000004', 1, 'Ulu Cami', 40.18, 29.06);
insert into public.sehir_rehberi (sehir_id, bolum, baslik) values ('77777777-7777-4777-8777-000000000001', 'yemek', 'İskender');
insert into storage.objects (bucket_id, name) values ('icerik', 'geziler/77777777-7777-4777-8777-000000000003/kapak.jpg');
-- Admin yalnız `icerik` kovasına yazar; avatars kuralı değişmez.
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('avatars', 'baskasi/a.jpg')$$, '42501');
update public.geziler set yayin = true where slug = 'bursa-uc-gun';
update public.sehirler set yayin = true where slug = 'bursa';
insert into public.admin_kullanicilar (email) values ('ikinci@ornek.com');
select pg_temp.hata_bekle($$insert into public.admin_kullanicilar (email) values ('Buyuk@Ornek.com')$$, '23514');
do $$ begin assert (select count(*) from public.admin_kullanicilar) = 2, 'admin yeni admin ekler'; end $$;

-- Yayınlanan içerik herkese görünür; taslak yer görünmez; admin olmayan silemez, admin siler.
select pg_temp.as_email(:B, 'b@ornek.com');
do $$
begin
  assert (select count(*) from public.geziler where slug = 'bursa-uc-gun') = 1, 'yayınlanan gezi herkese görünür';
  assert (select count(*) from public.yerler where ad = 'Ulu Cami') = 0, 'taslak yer görünmez';
end $$;
delete from public.geziler where slug = 'bursa-uc-gun';
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert (select count(*) from public.geziler where slug = 'bursa-uc-gun') = 1, 'admin olmayan gezi silemez'; end $$;
delete from public.sehirler where slug = 'bursa';
delete from public.admin_kullanicilar where email = 'ikinci@ornek.com';
do $$
begin
  assert (select count(*) from public.geziler where slug = 'bursa-uc-gun') = 0, 'admin şehri silince gezisi de gider (cascade)';
  assert (select count(*) from public.admin_kullanicilar) = 1, 'admin admin kaldırır';
end $$;
reset role;

-- ---------------------------------------------------------------- #107: gezi editörü (planlı yayın, sayılar, sıralama, fotoğraflar)
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.geziler (id, sehir_id, baslik, slug) values ('88888888-8888-4888-8888-000000000001', '11111111-1111-4111-8111-000000000001', 'Editör gezisi', 'editor-gezisi');
insert into public.gezi_gunleri (id, gezi_id, sira, baslik) values
  ('88888888-8888-4888-8888-0000000000d1', '88888888-8888-4888-8888-000000000001', 1, 'Bir'),
  ('88888888-8888-4888-8888-0000000000d2', '88888888-8888-4888-8888-000000000001', 2, 'İki');
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, lat, lng) values
  ('88888888-8888-4888-8888-0000000000a1', '88888888-8888-4888-8888-0000000000d1', 1, 'A', 39.7, 30.5),
  ('88888888-8888-4888-8888-0000000000a2', '88888888-8888-4888-8888-0000000000d1', 2, 'B', 39.7, 30.5),
  ('88888888-8888-4888-8888-0000000000a3', '88888888-8888-4888-8888-0000000000d1', 3, 'C', 39.7, 30.5);
do $$
begin
  assert (select gun_sayisi from public.geziler where slug = 'editor-gezisi') = 2, 'gün sayısı türetilir';
  assert (select mekan_sayisi from public.geziler where slug = 'editor-gezisi') = 3, 'mekan sayısı türetilir';
end $$;
-- Sürükle-sırala: tek çağrıda C, A, B (tekillik deyim sonunda denetlenir); günler ters çevrilir.
select public.gezi_duraklari_sirala('88888888-8888-4888-8888-0000000000d1', array['88888888-8888-4888-8888-0000000000a3', '88888888-8888-4888-8888-0000000000a1', '88888888-8888-4888-8888-0000000000a2']::uuid[]);
select public.gezi_gunleri_sirala('88888888-8888-4888-8888-000000000001', array['88888888-8888-4888-8888-0000000000d2', '88888888-8888-4888-8888-0000000000d1']::uuid[]);
do $$
begin
  assert (select string_agg(ad, '' order by sira) from public.gezi_duraklari where gezi_gun_id = '88888888-8888-4888-8888-0000000000d1') = 'CAB', 'duraklar sıralanır';
  assert (select sira from public.gezi_gunleri where baslik = 'İki') = 1, 'günler sıralanır';
end $$;
delete from public.gezi_duraklari where ad = 'B';
delete from public.gezi_gunleri where baslik = 'İki';
do $$
begin
  assert (select mekan_sayisi from public.geziler where slug = 'editor-gezisi') = 2, 'durak silinince sayı düşer';
  assert (select gun_sayisi from public.geziler where slug = 'editor-gezisi') = 1, 'gün silinince sayı düşer';
end $$;
-- Planlı yayın: zamanı gelmemiş gezi ve günleri uygulamada görünmez; zamanı geçince görünür.
update public.geziler set yayin = true, yayin_at = now() + interval '1 day' where slug = 'editor-gezisi';
insert into public.icerik_fotolari (yol, sahip_tur, sahip_id, altyazi) values ('geziler/88888888-8888-4888-8888-000000000001/kapak.jpg', 'gezi', '88888888-8888-4888-8888-000000000001', 'Kapak');
select pg_temp.hata_bekle($$insert into public.icerik_fotolari (yol, sahip_tur, sahip_id) values ('geziler/88888888-8888-4888-8888-000000000001/a.jpg', 'yer', '88888888-8888-4888-8888-000000000001')$$, '23514');
select pg_temp.as_email(:B, 'b@ornek.com');
do $$
begin
  assert (select count(*) from public.geziler where slug = 'editor-gezisi') = 0, 'planlı gezi görünmez';
  assert (select count(*) from public.gezi_gunleri where gezi_id = '88888888-8888-4888-8888-000000000001') = 0, 'planlı gezinin günü görünmez';
  assert (select count(*) from public.gezi_duraklari where gezi_gun_id = '88888888-8888-4888-8888-0000000000d1') = 0, 'planlı gezinin durağı görünmez';
  assert (select altyazi from public.icerik_fotolari where sahip_id = '88888888-8888-4888-8888-000000000001') = 'Kapak', 'fotoğraf altyazısı herkese okunur';
end $$;
-- Admin olmayan sıralayamaz (RLS: 0 satır), fotoğraf yazamaz.
select public.gezi_duraklari_sirala('88888888-8888-4888-8888-0000000000d1', array['88888888-8888-4888-8888-0000000000a1', '88888888-8888-4888-8888-0000000000a3']::uuid[]);
select pg_temp.hata_bekle($$insert into public.icerik_fotolari (yol, sahip_tur, sahip_id) values ('geziler/88888888-8888-4888-8888-000000000001/b.jpg', 'gezi', '88888888-8888-4888-8888-000000000001')$$, '42501');
reset role;
do $$ begin assert (select string_agg(ad, '' order by sira) from public.gezi_duraklari where gezi_gun_id = '88888888-8888-4888-8888-0000000000d1') = 'CA', 'admin olmayan sıralayamaz'; end $$;
update public.geziler set yayin_at = now() - interval '1 minute' where slug = 'editor-gezisi';
set role anon;
do $$
begin
  assert (select count(*) from public.geziler where slug = 'editor-gezisi') = 1, 'zamanı gelen gezi görünür';
  assert (select count(*) from public.gezi_duraklari where gezi_gun_id = '88888888-8888-4888-8888-0000000000d1') = 2, 'durakları görünür';
end $$;
reset role;

-- ---------------------------------------------------------------- #108: yer editörü (rehber kaydı, öne çıkan sırası, place_id)
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.yerler (id, sehir_id, ad, place_id, kategori, lat, lng) values
  ('99999999-9999-4999-8999-000000000001', '11111111-1111-4111-8111-000000000001', 'Editör Yeri', 'ChIJabcdefgh12345', 'park', 39.7, 30.5);
update public.yerler set rehber_md = '## Ne zaman gidilir' || chr(10) || chr(10) || 'Sabah sakin.', ses_url = null where id = '99999999-9999-4999-8999-000000000001';
-- Öne çıkan sırası şehir içinde tekil; 0 ve negatif olmaz; başka şehirde aynı sıra serbest.
select pg_temp.hata_bekle($$update public.yerler set one_cikan_sira = 1 where id = '99999999-9999-4999-8999-000000000001'$$, '23505');
select pg_temp.hata_bekle($$update public.yerler set one_cikan_sira = 0 where id = '99999999-9999-4999-8999-000000000001'$$, '23514');
update public.yerler set one_cikan_sira = 99 where id = '99999999-9999-4999-8999-000000000001';
-- Tek deyimde iki yerin sırası takas edilebilir (ertelenebilir kısıt).
update public.yerler set one_cikan_sira = case one_cikan_sira when 1 then 2 else 1 end
  where sehir_id = '11111111-1111-4111-8111-000000000001' and one_cikan_sira in (1, 2);
do $$ begin assert (select one_cikan_sira from public.yerler where ad = 'Odunpazarı Evleri') = 2, 'öne çıkan sırası takas edilir'; end $$;
-- place_id biçimi.
select pg_temp.hata_bekle($$update public.yerler set place_id = 'kisa' where id = '99999999-9999-4999-8999-000000000001'$$, '23514');
select pg_temp.hata_bekle($$update public.yerler set place_id = 'ChIJ abc def ghi' where id = '99999999-9999-4999-8999-000000000001'$$, '23514');
-- Taslak yerin rehberi görünmez; yayınlanınca herkes okur; admin olmayan yazamaz.
select pg_temp.as_email(:B, 'b@ornek.com');
do $$ begin assert (select count(*) from public.yerler where id = '99999999-9999-4999-8999-000000000001') = 0, 'taslak yerin rehberi görünmez'; end $$;
update public.yerler set rehber_md = 'sabote' where id = '99999999-9999-4999-8999-000000000001';
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.yerler set yayin = true where id = '99999999-9999-4999-8999-000000000001';
set role anon;
do $$
begin
  assert (select rehber_md from public.yerler where id = '99999999-9999-4999-8999-000000000001') like '## Ne zaman gidilir%', 'yayınlı yerin rehberi herkese okunur; admin olmayan yazamadı';
end $$;
reset role;

-- ---------------------------------------------------------------- #109: ana sayfa düzeni (taslak, yayın, görünen)
reset role;
-- Seed + ilk yayın: üç bölüm, mozaik kapalı (#132); taslak tablo anon'a kapalı, admin olmayana boş.
set role anon;
do $$
begin
  assert (select string_agg(tur, ',' order by sira) from public.ana_sayfa_gorunen) = 'tek_kart,serit', 'seed bölümleri sırayla görünür; mozaik yok (#132)';
  assert not exists (select 1 from public.ana_sayfa_gorunen where tur = 'mozaik'), '#132: anon ana_sayfa_gorunen''de mozaik görmez';
  assert (select count(*) from public.ana_sayfa_yayini) >= 1 and (select bolumler from public.ana_sayfa_yayini order by id desc limit 1) is not null, 'anon son yayını okur (izinli sütunlar)';
  assert (select icerik ->> 'gezi_id' from public.ana_sayfa_gorunen where tur = 'tek_kart') is not null, 'otomatik öne çıkan gezi çözülür';
end $$;
select pg_temp.hata_bekle($$select count(*) from public.ana_sayfa_bolumleri$$, '42501');
select pg_temp.hata_bekle($$select public.ana_sayfa_yayinla()$$, '42501');
-- #132 KK1: yayınlayanın e-postası sütun izniyle kapalı.
select pg_temp.hata_bekle($$select yayinlayan from public.ana_sayfa_yayini$$, '42501');
select pg_temp.hata_bekle($$select * from public.ana_sayfa_yayini$$, '42501');
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$select yayinlayan from public.ana_sayfa_yayini$$, '42501');
do $$ begin assert (select count(*) from public.ana_sayfa_bolumleri) = 0, 'admin olmayan taslağı görmez'; end $$;
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira) values ('serit', 'x', 9)$$, '42501');
select pg_temp.hata_bekle($$select public.ana_sayfa_yayinla()$$, '42501');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_yayini (bolumler) values ('[]')$$, '42501');
-- En çok alınan: B'nin aldığı editör gezisi öne çıkar.
insert into public.olaylar (tur, hedef_id) values ('gezi_alindi', '88888888-8888-4888-8888-000000000001'), ('gezi_alindi', '88888888-8888-4888-8888-000000000001');
do $$ begin assert public.ana_sayfa_en_cok_alinan() = '88888888-8888-4888-8888-000000000001', 'son 30 günde en çok alınan gezi'; end $$;

-- Admin: kapalı bölüm, gelecekte başlayan bölüm, şu an açık planlı bölüm; sıra çakışması; tek deyimde yer değiştirme.
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, acik) values ('serit', 'Kapalı', 4, false);
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, baslangic_at, bitis_at) values ('serit', 'Gelecek', 5, now() + interval '1 day', now() + interval '20 day');
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, baslangic_at, bitis_at, icerik) values ('sehir_seckisi', 'Şimdi', 6, now() - interval '1 hour', now() + interval '1 day', '{"sehir_idler": []}');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira) values ('serit', 'Çakışan', 1)$$, '23505');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, baslangic_at, bitis_at) values ('serit', 'Ters', 7, now(), now() - interval '1 day')$$, '23514');
update public.ana_sayfa_bolumleri set sira = case sira when 1 then 2 else 1 end where sira in (1, 2);
-- Yayınlanmadan uygulama eski düzeni görür.
set role anon;
do $$ begin assert (select string_agg(baslik, ',' order by sira) from public.ana_sayfa_gorunen) = 'Öne çıkan gezi,Önerilen geziler', 'yayın öncesi eski düzen'; end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert public.ana_sayfa_yayinla() is not null, 'admin yayınlar'; end $$;
set role anon;
do $$
begin
  assert (select string_agg(baslik, ',' order by sira) from public.ana_sayfa_gorunen) = 'Önerilen geziler,Öne çıkan gezi,Şimdi', 'yayından sonra: yeni sıra; kapalı (mozaik dahil) ve zamanı gelmemiş bölüm yok';
end $$;

-- #406 KK2 · KK3: banner ve raf bölümleri. Yazma yalnız admin (mevcut kural); içerik biçimi CHECK ile denetlenir.
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 20, '{}')$$, '42501');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 21, '{"raf_turu": "amac", "amac": "lezzet"}')$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values
  ('banner', 'Kapadokya''da balon sabahı', 20, '{"ust_yazi": "Bu kış", "kapak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg", "kapak_atif": {"yazar": "Tripmate", "lisans": "CC BY 4.0"}, "hedef": {"tur": "raf", "id": "66666666-6666-4666-8666-000000000001"}}'),
  ('raf', 'Lezzet için', 21, '{"raf_turu": "amac", "amac": "lezzet"}'),
  ('raf', 'Hafta sonu kaçamakları', 22, '{"raf_turu": "elle", "gezi_idler": ["33333333-3333-4333-8333-000000000001"]}'),
  ('raf', 'Bursa', 23, '{"raf_turu": "sehir", "sehir_id": "77777777-7777-4777-8777-000000000001"}'),
  -- BO'da yeni açılan boş banner (hedefsiz) taslakta durabilir.
  ('banner', 'Taslak banner', 24, '{}');
-- Biçim hataları: bilinmeyen alan, http görsel, görselsiz atıf, bozuk hedef, bilinmeyen amaç/raf türü, bozuk kimlik listesi.
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"baska": 1}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "http://ornek.com/k.jpg"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
-- #428 inceleme 4–6: atıfsız görsel; izinli olmayan görsel adresi (Google Places fotoğrafı, başka site); bilinmeyen hedef
-- anahtarı; nesne olmayan içerik (23514, 22023 değil).
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://places.googleapis.com/v1/places/x/photos/y/media?maxWidthPx=800", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://lh3.googleusercontent.com/p/abc", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://ornek.com/k.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://upload.wikimedia.org.ornek.com/k.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"hedef": {"tur": "gezi", "id": "66666666-6666-4666-8666-000000000001", "baska": 1}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '[]')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '"amac"')$$, '23514');
-- #428 2. inceleme 3: yol hilesi (`..`, kodlanmış `%2e`/`%2E`/`%2f`/`%5c`, ters bölü) reddedilir.
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/../avatars/u1/a.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/%2E%2e/avatars/u1/a.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/x%2Favatars%5Ca.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://upload.wikimedia.org/x\\y.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
-- #428 3. inceleme (isteğe bağlı): çift kodlanmış `%252e` de reddedilir.
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/%252e%252e/avatars/u1/a.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
-- #406 2/2 KK-ek1: izin listesi. Sekme ve satır sonuyla yol hilesi (`.<TAB>.`, `.<LF>.`), boşluk ve `?`/`#`/`@` reddedilir.
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, jsonb_build_object('kapak_url', 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/.' || chr(9) || './avatars/u1/a.jpg', 'kapak_atif', '{"yazar": "Tripmate"}'::jsonb))$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, jsonb_build_object('kapak_url', 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/.' || chr(10) || './avatars/u1/a.jpg', 'kapak_atif', '{"yazar": "Tripmate"}'::jsonb))$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/a b.jpg", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"kapak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/a.jpg?x=1", "kapak_atif": {"yazar": "Tripmate"}}')$$, '23514');
do $$
begin
  assert public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/ab/Bursa_Ulu_Cami.jpg'), '#406 KK-ek1: düz Commons adresi geçer';
  assert public.banner_gorsel_adresi_gecerli('https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/banner/kis-2026.jpg'), '#406 KK-ek1: kova adresi geçer';
end $$;
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, jsonb_build_object('kapak_url', 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/.' || chr(13) || './avatars/u1/a.jpg', 'kapak_atif', '{"yazar": "Tripmate"}'::jsonb))$$, '23514');
do $$
begin
  -- #438 inceleme 1 ve 7: parantez ve virgül geçer; `'`, unicode nokta, kodlanmış kontrol karakteri ve yerel viki reddedilir.
  assert public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/ab/Ulu_Cami_(Bursa),_2019.jpg'), '#438: parantez ve virgül geçer';
  assert public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/ab/G%C3%B6l.jpg'), '#438: %XX geçer';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/ab/Ece''s.jpg'), '#438: tek tırnak reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/' || chr(65294) || chr(65294) || '/avatars/a.jpg'), '#438: unicode nokta reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/ab/x' || chr(13) || '.jpg'), '#438: CR reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/%09/x.jpg'), '#438: %09 reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/%00/x.jpg'), '#438: %00 reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/%1f/x.jpg'), '#438: %1f reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/%7F/x.jpg'), '#438: %7F reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/commons/a/%2/x.jpg'), '#438: yarım %X reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/wikipedia/en/a/ab/Poster.jpg'), '#438: yerel viki (adil kullanım) reddedilir';
  assert not public.banner_gorsel_adresi_gecerli('https://upload.wikimedia.org/a.jpg'), '#438: commons öneki şart';
end $$;
-- Kendi Storage alanımızdaki görsel (atıflı) kabul edilir.
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values
  ('banner', 'Storage görselli', 25, '{"kapak_url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/banner/k.webp", "kapak_atif": {"yazar": "Tripmate"}}');
delete from public.ana_sayfa_bolumleri where sira = 25;
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"hedef": {"tur": "yer", "id": "66666666-6666-4666-8666-000000000001"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"hedef": {"tur": "gezi", "id": "bozuk"}}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('banner', 'x', 30, '{"ust_yazi": "   "}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '{}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '{"raf_turu": "amac", "amac": "alisveris"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '{"raf_turu": "rastgele"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '{"raf_turu": "elle", "gezi_idler": [1, 2]}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('raf', 'x', 30, '{"raf_turu": "sehir", "sehir_id": "Bursa"}')$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"raf_turu": "amac", "amac": 5}' where baslik = 'Lezzet için'$$, '23514');
-- Yayınlanmadan uygulama yeni bölümleri görmez; yayından sonra anon banner ve rafları içerikleriyle okur.
set role anon;
do $$ begin assert not exists (select 1 from public.ana_sayfa_gorunen where tur in ('banner', 'raf')), '#406: yayın öncesi banner/raf görünmez'; end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert public.ana_sayfa_yayinla() is not null, '#406: admin yayınlar'; end $$;
set role anon;
do $$
begin
  assert (select string_agg(baslik, ',' order by sira) from public.ana_sayfa_gorunen where tur in ('banner', 'raf'))
    = 'Kapadokya''da balon sabahı,Lezzet için,Hafta sonu kaçamakları,Bursa,Taslak banner', '#406: banner ve raflar sırayla görünür';
  assert (select icerik -> 'hedef' ->> 'tur' from public.ana_sayfa_gorunen where tur = 'banner' and sira = 20) = 'raf', '#406: banner hedefi okunur';
  assert (select icerik ->> 'amac' from public.ana_sayfa_gorunen where tur = 'raf' and sira = 21) = 'lezzet', '#406: amaç rafı okunur';
end $$;
-- Sonraki testler eski düzeni beklemesin: #406 bölümleri temizlenir, yayın yenilenir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
delete from public.ana_sayfa_bolumleri where sira between 20 and 24;
select public.ana_sayfa_yayinla();
reset role;

-- #586 KK1: karşılama görselleri (`karsilama`). Yazma yalnız admin (mevcut kural); tek satır; içerik CHECK ile denetlenir.
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('karsilama', 'x', 40, '{"kapaklar": []}')$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values
  ('karsilama', 'Karşılama görselleri', 40, '{"kapaklar": [
    {"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/1a2b3c4d-kis.webp", "kaynak": "kendi"},
    {"url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg", "atif": {"yazar": "Ali", "lisans": "CC BY 4.0"}, "kaynak": "telifsiz"}]}');
-- İkinci karşılama satırı olmaz.
select pg_temp.hata_bekle($$insert into public.ana_sayfa_bolumleri (tur, baslik, sira, icerik) values ('karsilama', 'x', 41, '{"kapaklar": []}')$$, '23505');
-- Biçim: fazladan anahtar, dizi olmayan kapaklar, Google adresi, yol hilesi, bozuk atıf, bilinmeyen kaynak, atıfsız Commons, aynı görsel iki kez, 9 görsel.
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [], "baska": 1}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": {"url": "x"}}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://lh3.googleusercontent.com/p/abc"}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/../avatars/u1/a.jpg"}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "atif": {"lisans": "CC0"}}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": "google"}]}' where tur = 'karsilama'$$, '23514');
-- #596: kaynak JSON null ya da metin olmayan bir değer olamaz (yoksa hiç yazılmaz).
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": null}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": 5}]}' where tur = 'karsilama'$$, '23514');
do $$ begin
  assert not public.ana_sayfa_icerik_gecerli('karsilama', '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": ["kendi"]}]}'), '#596: dizi kaynak reddedilir';
  assert public.ana_sayfa_icerik_gecerli('karsilama', '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": "izinli"}]}'), '#596: geçerli kaynak kabul edilir';
  assert public.ana_sayfa_icerik_gecerli('karsilama', '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp"}]}'), '#596: kaynaksız görsel kabul edilir';
end $$;
update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "kaynak": "izinli"}]}' where tur = 'karsilama';
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp", "baska": 1}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg"}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [{"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp"}, {"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/a.webp"}]}' where tur = 'karsilama'$$, '23514');
select pg_temp.hata_bekle($$update public.ana_sayfa_bolumleri set icerik = jsonb_build_object('kapaklar', (select jsonb_agg(jsonb_build_object('url', 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/' || n || '.webp')) from generate_series(1, 9) n)) where tur = 'karsilama'$$, '23514');
-- 8 görsel geçer.
update public.ana_sayfa_bolumleri set icerik = jsonb_build_object('kapaklar', (select jsonb_agg(jsonb_build_object('url', 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/' || n || '.webp') order by n) from generate_series(1, 8) n)) where tur = 'karsilama';
update public.ana_sayfa_bolumleri set icerik = '{"kapaklar": [
    {"url": "https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/1a2b3c4d-kis.webp", "kaynak": "kendi"},
    {"url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg", "atif": {"yazar": "Ali", "lisans": "CC BY 4.0"}, "kaynak": "telifsiz"}]}' where tur = 'karsilama';
-- Yayından önce uygulama görmez; yayından sonra anon karşılama görsellerini sırayla okur.
set role anon;
do $$ begin assert not exists (select 1 from public.ana_sayfa_gorunen where tur = 'karsilama'), '#586: yayın öncesi karşılama görünmez'; end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select public.ana_sayfa_yayinla();
set role anon;
do $$
begin
  assert (select jsonb_array_length(icerik -> 'kapaklar') from public.ana_sayfa_gorunen where tur = 'karsilama') = 2, '#586: anon karşılama görsellerini okur';
  assert (select icerik -> 'kapaklar' -> 1 -> 'atif' ->> 'yazar' from public.ana_sayfa_gorunen where tur = 'karsilama') = 'Ali', '#586: atıf okunur';
end $$;
-- Kapalı karşılama uygulamada görünmez.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.ana_sayfa_bolumleri set acik = false where tur = 'karsilama';
select public.ana_sayfa_yayinla();
set role anon;
do $$ begin assert not exists (select 1 from public.ana_sayfa_gorunen where tur = 'karsilama'), '#586: kapalı karşılama görünmez'; end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
delete from public.ana_sayfa_bolumleri where tur = 'karsilama';
select public.ana_sayfa_yayinla();
reset role;

-- ---------------------------------------------------------------- #110: genel bakış (sayaç, ayarlar, özet)
reset role;
-- Sayaç yalnız service_role ile artar; aynı gün aynı işlev birikir.
set role service_role;
select public.api_sayac_artir('places-nearby', 1, 1);
select public.api_sayac_artir('places-nearby', 2, 0);
select public.api_sayac_artir('places-full', 1, 1);
reset role;
do $$
begin
  assert (select cagri from public.api_sayac where fonksiyon = 'places-nearby') = 3, 'çağrılar birikir';
  assert (select google from public.api_sayac where fonksiyon = 'places-nearby') = 1, 'Google istekleri ayrı sayılır';
end $$;
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$select public.api_sayac_artir('places-full', 1, 1)$$, '42501');
select pg_temp.hata_bekle($$select public.yonetim_ozet(30)$$, '42501');
do $$
begin
  assert (select count(*) from public.api_sayac) = 0, 'admin olmayan sayacı görmez';
  assert (select count(*) from public.yonetim_ayarlari) = 0, 'admin olmayan ayarları görmez';
end $$;
-- Davet olayları uygulamadan yazılabilir (kendi adına).
insert into public.olaylar (tur, hedef_id) values ('davet_paylasildi', null);
reset role;
-- Linkle katılım: sahip olmayan bir üye (önceki bölümlerdeki üyeliklerden bağımsız).
insert into public.members (trip_id, user_id, display_name)
  select id, :X, 'Katılan' from public.trips order by created_at limit 1
  on conflict (trip_id, user_id) do update set role = 'member', joined_at = now();
select set_config('test.kullanici', (select count(*) from auth.users where not coalesce(is_anonymous, false))::text, false),
  set_config('test.seyahat', (select count(*) from public.trips)::text, false),
  set_config('test.katilim', (select count(*) from public.members where role <> 'owner')::text, false);
set role anon;
select pg_temp.hata_bekle($$select public.yonetim_ozet(30)$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.yonetim_ayarlari$$, '42501');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.yonetim_ozet(0)$$, '22023');
do $$
declare o jsonb := public.yonetim_ozet(30);
begin
  assert (o #>> '{kullanici,toplam}')::int = current_setting('test.kullanici')::int, 'kullanıcı: anonimler hariç';
  assert (o #>> '{seyahat,toplam}')::int = current_setting('test.seyahat')::int, 'seyahat toplamı';
  assert (o #>> '{gezi_alindi,toplam}')::int = 2, 'aralıktaki gezi alma (#109 testindeki 2 olay)';
  assert (o #>> '{gezi_alindi,mekan}')::int = 2, 'meta durak yok → yalnız mekan';
  assert (o #>> '{paylasim,paylasildi}')::int = 1, 'davet paylaşımı';
  assert (o #>> '{paylasim,olay_var}')::boolean, 'davet olayı var';
  assert jsonb_array_length(o -> 'en_cok_alinan') <= 4, 'tablo en çok 4 satır (kanvas)';
  assert (o #>> '{paylasim,katilim}')::int = current_setting('test.katilim')::int and current_setting('test.katilim')::int >= 1, 'linkle katılım (sahip hariç üye)';
  assert (o #>> '{google,ay}')::int = 2, 'bu ayki Google istekleri';
  assert (o #>> '{google,butce}')::int = 25000, 'bütçe ayarı';
  assert jsonb_array_length(o -> 'haftalik') = 12, '12 haftalık seri';
  assert (o -> 'en_cok_alinan' -> 0 ->> 'id') = '88888888-8888-4888-8888-000000000001', 'en çok alınan gezi ilk sırada';
  assert (o -> 'en_cok_alinan' -> 0 ->> 'alindi')::int = 2, 'alındı sayısı';
  assert (o #>> '{bugun,kesfet}')::int = 3 and (o #>> '{bugun,mekan_paneli}')::int = 1 and (o #>> '{bugun,yorum}')::int = 0, 'günün özeti çağrı sayıları';
end $$;
update public.yonetim_ayarlari set deger = '30000' where anahtar = 'google_aylik_butce';
do $$ begin assert (public.yonetim_ozet(7) #>> '{google,butce}')::int = 30000, 'admin bütçeyi değiştirir'; end $$;
reset role;

-- ---------------------------------------------------------------- #111: şehir editörü, mekan bağlama, kullanıcı yönetimi
reset role;
\set Z '''aaaaaaaa-1111-0000-0000-000000000011'''
\set K '''aaaaaaaa-1111-0000-0000-000000000012'''
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at) values
  (:Z, 'zeynep@ornek.com', now(), now() - interval '2 days'),
  (:K, 'kaan@ornek.com', now(), null);
insert into public.profiles (id, name, username) values (:Z, 'Zeynep', 'zeynep'), (:K, 'Kaan', 'kaan');
-- Z'nin iki seyahati: biri K ile ortak (K'ye devredilir), biri yalnız (silinir); Z, K'nin seyahatinde üye.
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('dddddddd-1111-4111-8111-000000000001', :Z, 'ChIJ-roma', 'Roma', 41.9, 12.5, 'Europe/Rome', '2026-12-01', '2026-12-02'),
  ('dddddddd-1111-4111-8111-000000000002', :Z, 'ChIJ-oslo', 'Oslo', 59.9, 10.7, 'Europe/Oslo', '2026-12-01', '2026-12-01'),
  ('dddddddd-1111-4111-8111-000000000003', :K, 'ChIJ-lyon', 'Lyon', 45.7, 4.8, 'Europe/Paris', '2026-12-01', '2026-12-01');
insert into public.members (trip_id, user_id, display_name) values
  ('dddddddd-1111-4111-8111-000000000001', :K, 'Kaan'),
  ('dddddddd-1111-4111-8111-000000000003', :Z, 'Zeynep');

-- Kullanıcı listesi ve hesap silme yalnız admin.
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$select * from public.yonetim_kullanicilar()$$, '42501');
select pg_temp.hata_bekle($$select public.yonetim_hesap_sil('aaaaaaaa-1111-0000-0000-000000000011')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_mekanlari_yaz('rehber', gen_random_uuid(), '[]')$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select * from public.yonetim_kullanicilar()$$, '42501');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare z record;
begin
  select * into z from public.yonetim_kullanicilar('zeyn');
  assert z.ad = 'Zeynep' and z.eposta = 'zeynep@ornek.com' and z.seyahat_sayisi = 3 and not z.admin and z.son_gorulme is not null, 'arama: ad, e-posta, seyahat sayısı, son görülme';
  assert (select count(*) from public.yonetim_kullanicilar('ornek.com')) >= 3, 'e-postayla arama';
  assert (select admin from public.yonetim_kullanicilar('yonetici') where id = 'eceeceec-0000-0000-0000-000000000005'), 'admin işareti';
  assert not exists (select 1 from public.yonetim_kullanicilar() where id = '99999999-0000-0000-0000-000000000003'), 'anonim hesap listede yok';
end $$;
-- Admin kendini ve başka admini silemez; son admin kaldırılamaz.
select pg_temp.hata_bekle($$select public.yonetim_hesap_sil('eceeceec-0000-0000-0000-000000000005')$$, '42501');
insert into public.admin_kullanicilar (email) values ('kaan@ornek.com');
select pg_temp.hata_bekle($$select public.yonetim_hesap_sil('aaaaaaaa-1111-0000-0000-000000000012')$$, '42501');
delete from public.admin_kullanicilar where email = 'kaan@ornek.com';
select pg_temp.hata_bekle($$delete from public.admin_kullanicilar$$, '23514');

-- KK4 hesap silme kaskadı: ortak seyahat K'ye devredilir, yalnız seyahat silinir, üyelikler temizlenir.
select public.yonetim_hesap_sil(:Z);
reset role;
do $$
begin
  assert not exists (select 1 from auth.users where id = 'aaaaaaaa-1111-0000-0000-000000000011'), 'auth kaydı silindi';
  assert not exists (select 1 from public.profiles where id = 'aaaaaaaa-1111-0000-0000-000000000011'), 'profil cascade';
  assert not exists (select 1 from public.members where user_id = 'aaaaaaaa-1111-0000-0000-000000000011'), 'tüm üyelikler temizlendi';
  assert (select owner_id from public.trips where id = 'dddddddd-1111-4111-8111-000000000001') = 'aaaaaaaa-1111-0000-0000-000000000012', 'ortak seyahat K''ye devredildi';
  assert (select role from public.members where trip_id = 'dddddddd-1111-4111-8111-000000000001' and user_id = 'aaaaaaaa-1111-0000-0000-000000000012') = 'owner', 'K sahip rolünde';
  assert not exists (select 1 from public.trips where id = 'dddddddd-1111-4111-8111-000000000002'), 'tek kişilik seyahat silindi';
  assert (select count(*) from public.members where trip_id = 'dddddddd-1111-4111-8111-000000000003') = 1, 'K''nin seyahatinden Z çıktı';
  assert exists (select 1 from public.changes where trip_id = 'dddddddd-1111-4111-8111-000000000001' and field = 'ownership_transferred'
                 and old is null and new is null), 'devir akışa yazıldı (#383: adsız)';
  assert not exists (select 1 from public.changes c
                     where position('Zeynep' in coalesce(c.old::text, '') || coalesce(c.new::text, '')) > 0),
    '#383: admin silmesinden sonra changes''ta ad kalmaz';
end $$;

-- KK4 şehir rehberi sorgusu: admin yayınsız şehrin rehberini düzenler; uygulama yalnız yayınlı şehri okur; sıra tek deyimde.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.sehir_rehberi set sira = case sira when 1 then 2 when 2 then 1 else sira end where sehir_id = '11111111-1111-4111-8111-000000000001';
select pg_temp.hata_bekle($$update public.sehir_rehberi set sira = 1 where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'ipucu'$$, '23505');
insert into public.sehir_rehberi (sehir_id, bolum, baslik, sira) values ('11111111-1111-4111-8111-000000000099', 'ulasim', 'Gizli ulaşım', 2);
update public.sehirler set genis_kapak_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/sehirler/x.webp' where slug = 'eskisehir';
-- Mekan bağlama: rehber bölümüne kart + satır; bilinmeyen place_id taslak yer olarak açılır, bilinen tekrar açılmaz.
do $$
declare
  r uuid := (select id from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'yemek');
  acilan integer;
begin
  acilan := public.icerik_mekanlari_yaz('rehber', r, '[
    {"place_id": "ChIJ-hayri-usta-0001", "bicim": "kart", "ad": "Hayri Usta Çibörek", "kategori": "restaurant", "lat": 39.76, "lng": 30.52},
    {"place_id": "ChIJ-met-helva-00002", "bicim": "satir", "ad": "Met Helvacısı", "kategori": "store", "lat": 39.77, "lng": 30.51},
    {"place_id": "ChIJ-hayri-usta-0001", "bicim": "satir", "ad": "Hayri Usta", "lat": 39.76, "lng": 30.52}
  ]');
  assert acilan = 2, 'iki yeni taslak yer';
  assert (select count(*) from public.icerik_mekanlari where sahip_id = r) = 3, 'üç bağlantı (sıra korunur)';
  assert (select bicim from public.icerik_mekanlari where sahip_id = r and sira = 1) = 'kart', 'ilk bağlantı kart';
  assert (select ad from public.yerler where place_id = 'ChIJ-hayri-usta-0001') = 'Hayri Usta Çibörek', 'ad editörün metni';
  assert not (select yayin from public.yerler where place_id = 'ChIJ-met-helva-00002'), 'açılan yer taslak';
  assert (select sehir_id from public.yerler where place_id = 'ChIJ-met-helva-00002') = '11111111-1111-4111-8111-000000000001', 'yer rehberin şehrinde';
  acilan := public.icerik_mekanlari_yaz('rehber', r, '[{"place_id": "ChIJ-met-helva-00002", "bicim": "kart", "ad": "Met", "lat": 39.77, "lng": 30.51}]');
  assert acilan = 0, 'var olan yer yeniden açılmaz';
  assert (select count(*) from public.icerik_mekanlari where sahip_id = r) = 1, 'liste tümüyle değişir';
end $$;
select pg_temp.hata_bekle($$select public.icerik_mekanlari_yaz('rehber', gen_random_uuid(), '[]')$$, '23503');
-- Şehir fotoğrafı satırı: yol şehrin klasöründe olmalı.
insert into public.icerik_fotolari (yol, sahip_tur, sahip_id, altyazi, kaynak, genislik, yukseklik)
  values ('sehirler/11111111-1111-4111-8111-000000000001/a.webp', 'sehir', '11111111-1111-4111-8111-000000000001', 'Odunpazarı', 'kendi', 2400, 1600);
select pg_temp.hata_bekle($$insert into public.icerik_fotolari (yol, sahip_tur, sahip_id) values ('yerler/11111111-1111-4111-8111-000000000001/b.webp', 'sehir', '11111111-1111-4111-8111-000000000001')$$, '23514');
set role anon;
do $$
begin
  assert (select count(*) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000099') = 0, 'yayınsız şehrin rehberi uygulamada yok';
  assert (select string_agg(bolum, ',' order by sira) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001') = 'yemek,ulasim,mahalle,ipucu', 'uygulama yeni sırayla okur';
  assert (select genis_kapak_url from public.sehirler where slug = 'eskisehir') like 'https://xwqeobelyeuzoxyuvauw.supabase.co/%/icerik/sehirler/x.webp', 'geniş kapak okunur';
  assert (select count(*) from public.icerik_mekanlari) = 1, 'mekan bağlantıları herkese açık';
  assert not exists (select 1 from public.yerler where place_id = 'ChIJ-met-helva-00002'), 'taslak yer uygulamada yok';
  -- #172 KK7: yayınlı içerikte geçen taslak yer ve yayınlı yer adıyla okunur; artık hiçbir yazıda geçmeyen taslak yer okunmaz.
  assert (select string_agg(place_id || '=' || ad || '/' || coalesce(kategori, '-'), ',' order by place_id collate "C")
          from public.icerik_mekan_bilgileri(array['ChIJ-met-helva-00002', 'ChIJ-hayri-usta-0001', 'ChIJabcdefgh12345', 'ChIJ-yok-0000000001']))
    = 'ChIJ-met-helva-00002=Met Helvacısı/store,ChIJabcdefgh12345=Editör Yeri/park', 'içerik mekan bilgileri: rehberdeki taslak yer + yayınlı yer';
end $$;
select pg_temp.hata_bekle($$insert into public.icerik_mekanlari (sahip_tur, sahip_id, place_id, bicim, sira) values ('rehber', gen_random_uuid(), 'ChIJ-xxxxxxxxxx', 'kart', 1)$$, '42501');
reset role;

-- #137 Davetle katılma: özet anon'a açık; katılım oturum ister; token geçersizse P0002; zaten üye yeniden yazılmaz;
-- web'den katılan ilk uygulama açılışında karşılanır, damga bir kez yazılır. Kendi seyahatiyle (önceki bölümlerden bağımsız).
reset role;
\set DV '''aaaaaaaa-2222-0000-0000-000000000022'''
\set WG '''aaaaaaaa-2222-0000-0000-000000000021'''
insert into auth.users (id, is_anonymous) values (:DV, false);
insert into auth.users (id, is_anonymous, raw_user_meta_data) values (:WG, false, '{"full_name": "Web Gezgini"}');
insert into public.profiles (id, name, username, photo_url) values (:DV, 'Davetçi', 'davetci', 'https://ornek/davetci.jpg');
set role authenticated;
select pg_temp.as_user(:DV);
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, name)
values (:DV, 'ChIJ-izmir', 'İzmir', 38.42, 27.14, 'Europe/Istanbul', '2027-05-01', '2027-05-04', 'İzmir Gezisi');
reset role;
select set_config('test.davet_token', (select invite_token from public.trips where city_place_id = 'ChIJ-izmir'), false);
set role anon;
select pg_temp.as_user(null);
do $$
declare o jsonb := public.davet_ozeti(current_setting('test.davet_token'));
begin
  assert (o ->> 'city_label') = 'İzmir' and (o ->> 'name') = 'İzmir Gezisi', 'anon özeti okur: ' || coalesce(o::text, 'null');
  assert jsonb_array_length(o -> 'gunler') = 4 and (o ->> 'day_count') = '4', 'gün listesi 4';
  assert (o ->> 'inviter_name') = 'Davetçi', 'davet eden sahip';
  assert (o ->> 'inviter_photo') = 'https://ornek/davetci.jpg', 'davet edenin fotoğrafı';
  assert (o ->> 'uye') = 'false', 'anon üye değil';
  assert public.davet_ozeti('yokyokyo') is null, 'bilinmeyen token null';
end $$;
select pg_temp.hata_bekle($$select public.davetle_katil(current_setting('test.davet_token'), 'web')$$, '42501');
set role authenticated;
select pg_temp.as_user(:WG);
select pg_temp.hata_bekle($$select public.davetle_katil('yokyokyo', 'web')$$, 'P0002');
select pg_temp.hata_bekle($$select public.davetle_katil(current_setting('test.davet_token'), 'sms')$$, '22023');
do $$
declare k jsonb; o jsonb;
begin
  k := public.davetle_katil(current_setting('test.davet_token'), 'web');
  assert (k ->> 'zaten_uye') = 'false', 'ilk katılım';
  assert (k ->> 'inviter_name') = 'Davetçi' and (k ->> 'day_count') = '4', 'katılım özeti';
  assert (select display_name from public.members where user_id = auth.uid()) = 'Web Gezgini', 'profil yoksa sağlayıcı adı';
  assert (select joined_via from public.members where user_id = auth.uid()) = 'web', 'kanal web';
  assert (select landed_at from public.members where user_id = auth.uid()) is null, 'web katılımı henüz karşılanmadı';
  k := public.davetle_katil(current_setting('test.davet_token'), 'app');
  assert (k ->> 'zaten_uye') = 'true', 'ikinci çağrı zaten üye';
  assert (select count(*) from public.members where user_id = auth.uid()) = 1, 'üyelik bir kez yazılır';
  assert (select count(*) from public.trips) = 1, 'katılan seyahati görür';
  o := public.davet_ozeti(current_setting('test.davet_token'));
  assert (o ->> 'uye') = 'true' and (o ->> 'member_count') = '2', 'özet üyeyi bilir';
  assert (public.davet_karsilama() ->> 'city_label') = 'İzmir', 'uygulama ilk açılışta karşılar';
  perform public.davet_karsilandi((public.davet_karsilama() ->> 'trip_id')::uuid);
  assert public.davet_karsilama() is null, 'damga sonrası karşılama yok';
  assert (select landed_at from public.members where user_id = auth.uid()) is not null, 'landed_at yazıldı';
  insert into public.olaylar (tur, hedef_id, meta) values ('davet_katildi', (k ->> 'trip_id')::uuid, '{"kanal": "web"}');
  -- KK5: profil adı değişince arkadaşların gördüğü ad (üyelik) da değişir.
  insert into public.profiles (id, name, username) values (auth.uid(), 'Webci', 'webci');
  assert (select display_name from public.members where user_id = auth.uid()) = 'Webci', 'profil oluşunca üyelik adı';
  update public.profiles set name = 'Web Gezgini Ece' where id = auth.uid();
  assert (select display_name from public.members where user_id = auth.uid()) = 'Web Gezgini Ece', 'profil adı üyeliğe yazılır';
  -- Üye kendisi ayrılır (RLS: role = member).
  delete from public.members where user_id = auth.uid();
  assert (select count(*) from public.trips) = 0, 'ayrılan seyahati görmez';
end $$;
-- #667 KK2: davetiye kartı. Kartın gün sayılarını yalnız üye yazar (biçim denetimli); özet `kart`, gün başına `etkin` ve
-- `dakika`, şehrin editör kapağını (adla eşleşen yayınlı şehir) döner. Tablo istemciye kapalı; görsel kovası özel.
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif)
values ('66766766-0000-4000-8000-000000000001', 'İzmir', 'izmir-667', 38.42, 27.14, true, 'https://upload.wikimedia.org/wikipedia/commons/izmir.jpg', '{"yazar": "Y", "lisans": "CC BY-SA 4.0"}');
select set_config('test.davet_trip', (select id::text from public.trips where city_place_id = 'ChIJ-izmir'), false);
set role anon;
select pg_temp.as_user(null);
do $$
declare o jsonb := public.davet_ozeti(current_setting('test.davet_token'));
begin
  assert o -> 'kart' = 'null'::jsonb, 'kart yazılmadan null';
  assert (o ->> 'kapak_url') = 'https://upload.wikimedia.org/wikipedia/commons/izmir.jpg' and (o -> 'kapak_atif' ->> 'yazar') = 'Y', 'şehrin kapağı ve atfı: ' || o::text;
  assert (o -> 'gunler' -> 0 ->> 'etkin') = '0' and (o -> 'gunler' -> 0 ->> 'dakika') = '0', 'gün yedeği: etkin ve dakika';
  assert o -> 'lat' is null and o -> 'lng' is null, 'özet konum taşımaz';
end $$;
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[]')$$, '42501');
select pg_temp.hata_bekle($$select * from public.davetiye_kartlari$$, '42501');
set role authenticated;
-- Üye olmayan (ayrılan) yazamaz; tabloyu kimse doğrudan okuyamaz.
select pg_temp.as_user(:WG);
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[]')$$, '42501');
select pg_temp.hata_bekle($$select * from public.davetiye_kartlari$$, '42501');
select pg_temp.as_user(:DV);
select pg_temp.hata_bekle($$select * from public.davetiye_kartlari$$, '42501');
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '{"index": 1}')$$, '22023');
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[{"index": 1, "durak": 2, "saat": 3, "oran": 1.5, "hepsi_atlandi": false}]')$$, '22023');
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[{"index": 1, "durak": 2, "saat": 3, "oran": 0.4}]')$$, '22023');
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[{"index": 0, "durak": 2, "saat": 3, "oran": 0.4, "hepsi_atlandi": false}]')$$, '22023');
select pg_temp.hata_bekle($$select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid, '[{"index": 1, "durak": 2, "saat": 3, "oran": 0.4, "hepsi_atlandi": false}, {"index": 1, "durak": 1, "saat": 1, "oran": 0.1, "hepsi_atlandi": false}]')$$, '22023');
select public.davetiye_karti_yaz(current_setting('test.davet_trip')::uuid,
  '[{"index": 2, "durak": 0, "saat": 0, "oran": 0, "hepsi_atlandi": false}, {"index": 1, "durak": 4, "saat": 5.2, "oran": 0.62549, "hepsi_atlandi": false, "ad": "Kordon"}]');
set role anon;
select pg_temp.as_user(null);
do $$
declare k jsonb := public.davet_ozeti(current_setting('test.davet_token')) -> 'kart';
begin
  assert jsonb_array_length(k) = 2 and (k -> 0 ->> 'index') = '1', 'kart gün sırasıyla: ' || k::text;
  assert (k -> 0 ->> 'saat')::numeric = 5 and (k -> 0 ->> 'oran')::numeric = 0.625 and (k -> 0 ->> 'durak') = '4', 'sayılar yuvarlanır';
  assert not (k -> 0 ? 'ad'), 'bilinmeyen alan (ad) saklanmaz';
end $$;
reset role;
do $$
begin
  assert (select public from storage.buckets where id = 'davetiye') = false, 'görsel kovası özel';
  assert not exists (select 1 from pg_policies where schemaname = 'storage' and coalesce(qual, '') || coalesce(with_check, '') like '%davetiye%'),
    'kovada istemci politikası yok';
end $$;
-- KK8: link yenilenince eski token geçersiz — özet null, katılım P0002.
select pg_temp.as_user(:DV);
select set_config('test.eski_token', current_setting('test.davet_token'), false);
select public.rotate_invite_token((select id from public.trips where city_place_id = 'ChIJ-izmir'));
select pg_temp.as_user(:WG);
do $$ begin assert public.davet_ozeti(current_setting('test.eski_token')) is null, 'eski token özeti yok'; end $$;
select pg_temp.hata_bekle($$select public.davetle_katil(current_setting('test.eski_token'), 'app')$$, 'P0002');
-- Oturumsuz (anon rolü) yalnız özeti okur.
set role anon;
select pg_temp.hata_bekle($$select public.davet_karsilama()$$, '42501');
select pg_temp.hata_bekle($$select public.davet_karsilandi(gen_random_uuid())$$, '42501');
set role authenticated;
select pg_temp.as_user(:WG);
select pg_temp.hata_bekle($$insert into public.olaylar (tur) values ('davet_bilinmeyen')$$, '23514');
-- #139 sihirbaz olayları.
insert into public.olaylar (tur, meta) values ('sihirbaz_bitti', null), ('plan_kuruldu', '{"mekan": 5, "gun": 2, "sure_sn": 140}');
-- #361 KK8 ana sayfa v5 olayları; bilinmeyen tür yine reddedilir.
insert into public.olaylar (tur, hedef_id, meta) values ('ana_kart_acildi', null, '{"amac": "hepsi"}'), ('ana_ara', null, '{"sonuc": "gezi"}'), ('planlamaya_devam', null, null);
select pg_temp.hata_bekle($$insert into public.olaylar (tur) values ('ana_bilinmeyen')$$, '23514');
-- #753 KK3: ana sayfa kutusu Kur'u açtı.
insert into public.olaylar (tur) values ('ana_kur_ac');
-- #396 KK7 Plan hazır davet olayı (kendi adına, seyahat kimliğiyle).
insert into public.olaylar (tur, hedef_id) values ('plan_hazir_davet', '88888888-8888-4888-8888-000000000001');
-- #405 KK6 alt menü sekme olayı (meta: sekme).
insert into public.olaylar (tur, meta) values ('sekme_acildi', '{"sekme": "seyahatlerim"}');
-- #406 KK6 raflı ana sayfa olayları (kendi adına).
insert into public.olaylar (tur, hedef_id, meta) values ('banner_acildi', '66666666-6666-4666-8666-000000000001', '{"hedef": "raf"}'), ('raf_kart_acildi', '33333333-3333-4333-8333-000000000001', '{"raf": "66666666-6666-4666-8666-000000000001", "raf_turu": "elle"}'),
  ('raf_kart_acildi', '33333333-3333-4333-8333-000000000001', '{"raf": "amac:lezzet", "raf_turu": "amac"}');
reset role;

-- #138 Otomatik profil: ad/foto sağlayıcıdan, kullanıcı adı addan (alınmışsa sayı), Apple gizli ad → Gezgin; misafir alamaz; bir kez.
reset role;
\set P1 '''aaaaaaaa-3333-0000-0000-000000000031'''
\set P2 '''aaaaaaaa-3333-0000-0000-000000000032'''
\set P3 '''aaaaaaaa-3333-0000-0000-000000000033'''
\set P4 '''aaaaaaaa-3333-0000-0000-000000000034'''
insert into auth.users (id, is_anonymous, raw_user_meta_data) values
  (:P1, false, '{"full_name": "Zehra Özçınar", "picture": "https://ornek/z.jpg"}'),
  (:P2, false, '{"name": "Zehra  Özçınar"}'),
  (:P3, false, null),
  (:P4, true, null);
do $$
begin
  assert public.kullanici_adi_taban('İlkay Çağrı Şen') = 'ilkay.cagri.sen', 'Türkçe sadeleşir';
  assert public.kullanici_adi_taban('Al') = 'gezgin', 'kısa ad → gezgin';
  assert public.kullanici_adi_taban('!!') = 'gezgin', 'harfsiz → gezgin';
  assert length(public.kullanici_adi_taban('Çok Uzun Bir Ad Soyad Daha Uzun')) <= 20, 'en çok 20';
end $$;
set role authenticated;
select pg_temp.as_user(:P1);
do $$
declare p public.profiles;
begin
  p := public.profil_hazirla();
  assert p.name = 'Zehra Özçınar' and p.username = 'zehra.ozcinar', 'ad ve kullanıcı adı: ' || p.username;
  assert p.photo_url = 'https://ornek/z.jpg' and p.map_visibility = 'friends', 'foto ve varsayılan gizlilik';
  assert p.onboarding_done_at is not null, 'karşılama damgası';
  assert (public.profil_hazirla()).username = 'zehra.ozcinar', 'ikinci çağrı aynı profili döndürür';
end $$;
select pg_temp.as_user(:P2);
do $$ begin assert (public.profil_hazirla()).username ~ '^zehra\.ozcinar[0-9]{4}$', 'alınmış → rastgele 4 haneli ek'; end $$;
select pg_temp.as_user(:P3);
do $$
declare p public.profiles := public.profil_hazirla();
begin
  assert p.name = 'Gezgin' and p.username = 'gezgin', 'ad yok → Gezgin: ' || p.username;
  -- Apple adı sonradan gelir: kendiliğinden oluşan Gezgin profili ad ve kullanıcı adıyla düzelir.
  p := public.profil_hazirla('Ayşe Kaya');
  assert p.name = 'Ayşe Kaya' and p.username = 'ayse.kaya', 'Apple adı profili düzeltir: ' || p.username;
  p := public.profil_hazirla('Başka Ad');
  assert p.name = 'Ayşe Kaya', 'gerçek adı olan profil değişmez';
end $$;
-- Tavan yok: "gezgin" ve sayılı ekleri dolu olsa da yeni profil oluşur.
reset role;
insert into auth.users (id, is_anonymous) select ('aaaaaaaa-3333-0000-0000-' || lpad(g::text, 12, '0'))::uuid, false from generate_series(100, 140) g;
insert into public.profiles (id, name, username) select ('aaaaaaaa-3333-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'Gezgin', case when g = 100 then 'gezgin' else 'gezgin' || g end from generate_series(100, 139) g;
set role authenticated;
select pg_temp.as_user('aaaaaaaa-3333-0000-0000-000000000140');
do $$
declare p public.profiles := public.profil_hazirla();
begin
  assert p.username ~ '^gezgin[0-9]{4}$', 'dolu tabanda rastgele ek: ' || p.username;
end $$;
select pg_temp.as_user(:P4, true);
select pg_temp.hata_bekle($$select public.profil_hazirla()$$, '42501');
reset role;


-- #140 Program: kalış süresi 15'in katı olmak zorunda değil; biten seyahatin varışları ve "vardı" kayıtları temizlenir
-- (yalnız üye; gelecek seyahat dokunulmaz). Kendi seyahatleriyle.
\set VT '''aaaaaaaa-2222-0000-0000-000000000031'''
\set YB '''aaaaaaaa-2222-0000-0000-000000000032'''
insert into auth.users (id, is_anonymous) values (:VT, false), (:YB, false);
set role authenticated;
select pg_temp.as_user(:VT);
do $$
declare bitti uuid; gelecek uuid; g uuid; p uuid;
begin
  insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, name)
  values (auth.uid(), 'ChIJ-varis-1', 'Bursa', 40.18, 29.06, 'Europe/Istanbul', current_date - 10, current_date - 8, 'Biten') returning id into bitti;
  insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, name)
  values (auth.uid(), 'ChIJ-varis-2', 'Bursa', 40.18, 29.06, 'Europe/Istanbul', current_date + 5, current_date + 7, 'Gelecek') returning id into gelecek;
  select id into g from public.days where trip_id = bitti and index = 1;
  insert into public.places (trip_id, place_id, lat, lng, added_by) values (bitti, 'ChIJ-varis-yer1', 40.18, 29.06, auth.uid()) returning id into p;
  insert into public.stops (trip_id, day_id, place_ref, order_key, minutes, arrived_at, arrived_by) values (bitti, g, p, 'a0', 85, now() - interval '9 days', auth.uid());
  select id into g from public.days where trip_id = gelecek and index = 1;
  insert into public.places (trip_id, place_id, lat, lng, added_by) values (gelecek, 'ChIJ-varis-yer2', 40.18, 29.06, auth.uid()) returning id into p;
  insert into public.stops (trip_id, day_id, place_ref, order_key, minutes, arrived_at, arrived_by) values (gelecek, g, p, 'a0', 45, now(), auth.uid());
  perform set_config('test.varis_bitti', bitti::text, false);
  perform set_config('test.varis_gelecek', gelecek::text, false);
  assert (select minutes from public.stops where trip_id = bitti) = 85, 'kalış 85 dk yazılır (15 katı değil)';
end $$;
select pg_temp.hata_bekle($$update public.stops set minutes = 10 where trip_id = current_setting('test.varis_bitti')::uuid$$, '23514');
select pg_temp.as_user(:YB);
select pg_temp.hata_bekle($$select public.gecmis_varislari_temizle(current_setting('test.varis_bitti')::uuid)$$, '42501');
select pg_temp.as_user(:VT);
do $$
begin
  assert public.gecmis_varislari_temizle(current_setting('test.varis_bitti')::uuid) = 1, 'biten seyahatte bir varış silinir';
  assert (select arrived_at from public.stops where trip_id = current_setting('test.varis_bitti')::uuid) is null, 'varış anı silindi';
  assert (select arrived_by from public.stops where trip_id = current_setting('test.varis_bitti')::uuid) is null, 'varan silindi';
  assert not exists (select 1 from public.changes where trip_id = current_setting('test.varis_bitti')::uuid and field in ('arrived_at', 'arrived_by')), '"vardı" kayıtları silindi';
  assert public.gecmis_varislari_temizle(current_setting('test.varis_gelecek')::uuid) = 0, 'gelecek seyahat dokunulmaz';
  assert (select arrived_at from public.stops where trip_id = current_setting('test.varis_gelecek')::uuid) is not null, 'gelecek varış durur';
end $$;
-- Parametresiz çağrı yalnız zamanlayıcıya (oturumsuz): oturumlu kullanıcı tüm seyahatleri taratamaz.
select pg_temp.hata_bekle($$select public.gecmis_varislari_temizle()$$, '42501');
-- trips.tz yalnız geçerli IANA adı; geçersiz değer yazılamaz.
select pg_temp.hata_bekle($$update public.trips set tz = 'Mars/Olympus' where id = current_setting('test.varis_gelecek')::uuid$$, '22023');
reset role;
select pg_temp.as_user(null);
do $$ begin assert public.gecmis_varislari_temizle() >= 0, 'oturumsuz (cron) çağrı çalışır'; end $$;
-- #160 KK2: geçersiz `tz`'li bir satır (doğrulama tetikleyicisinden önce yazılmış olabilir) temizliği düşürmez.
alter table public.trips disable trigger trips_tz_dogrula;
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, name)
values (:VT, 'ChIJ-varis-3', 'Bursa', 40.18, 29.06, 'Mars/Olympus', current_date - 10, current_date - 8, 'Bozuk dilim');
alter table public.trips enable trigger trips_tz_dogrula;
do $$ begin assert public.gecmis_varislari_temizle() >= 0, 'geçersiz tz satırı varken temizlik hata vermeden çalışır'; end $$;
delete from public.trips where city_place_id = 'ChIJ-varis-3';
do $$ begin
  assert (select prosecdef from pg_proc where oid = 'public.gecmis_varislari_temizle(uuid)'::regprocedure), 'temizlik security definer kalır';
  assert not has_function_privilege('anon', 'public.gecmis_varislari_temizle(uuid)', 'execute'), 'anon temizliği çağıramaz';
end $$;


-- #141 oylar (tekil, yalnız üye, yalnız kendi adına) ve değişiklik geri alma (taşıma, mekan silme + bağlı durak, ekleme).
\set OA '''aaaaaaaa-2222-0000-0000-000000000041'''
\set OB '''aaaaaaaa-2222-0000-0000-000000000042'''
\set OC '''aaaaaaaa-2222-0000-0000-000000000043'''
insert into auth.users (id, is_anonymous) values (:OA, false), (:OB, false), (:OC, false);
insert into public.profiles (id, name, username) values (:OB, 'Oycu', 'oycu');
set role authenticated;
select pg_temp.as_user(:OA);
do $$
declare s uuid; g1 uuid; g2 uuid; p uuid; st uuid;
begin
  insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date, name)
  values (auth.uid(), 'ChIJ-oy', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul', '2027-06-01', '2027-06-03', 'Oy Gezisi') returning id into s;
  select id into g1 from public.days where trip_id = s and index = 1;
  select id into g2 from public.days where trip_id = s and index = 2;
  insert into public.places (trip_id, place_id, lat, lng, added_by) values (s, 'ChIJ-oy-yer1', 39.77, 30.52, auth.uid()) returning id into p;
  insert into public.stops (trip_id, day_id, place_ref, order_key, minutes) values (s, g1, p, 'a0', 60) returning id into st;
  perform set_config('test.oy_s', s::text, false);
  perform set_config('test.oy_g1', g1::text, false);
  perform set_config('test.oy_g2', g2::text, false);
  perform set_config('test.oy_p', p::text, false);
  perform set_config('test.oy_st', st::text, false);
end $$;
reset role;
select set_config('test.oy_token', (select invite_token from public.trips where id = current_setting('test.oy_s')::uuid), false);
set role authenticated;
select pg_temp.as_user(:OB);
select public.davetle_katil(current_setting('test.oy_token'), 'app');
insert into public.oylar (seyahat_id, mekan) values (current_setting('test.oy_s')::uuid, current_setting('test.oy_p')::uuid);
select pg_temp.hata_bekle($$insert into public.oylar (seyahat_id, mekan) values (current_setting('test.oy_s')::uuid, current_setting('test.oy_p')::uuid)$$, '23505');
select pg_temp.hata_bekle($$insert into public.oylar (seyahat_id, mekan, kullanici) values (current_setting('test.oy_s')::uuid, current_setting('test.oy_p')::uuid, 'aaaaaaaa-2222-0000-0000-000000000041')$$, '42501');
-- Taşıma: gün + sıra birlikte eski haline.
update public.stops set day_id = current_setting('test.oy_g2')::uuid, order_key = 'b0' where id = current_setting('test.oy_st')::uuid;
do $$
declare cid bigint;
begin
  select id into cid from public.changes where entity = 'stops' and entity_id = current_setting('test.oy_st') and field = 'day_id' order by id desc limit 1;
  assert cid is not null, 'taşıma kaydı var';
  perform set_config('test.oy_cid', cid::text, false);
  perform public.degisikligi_geri_al(cid);
  assert (select day_id from public.stops where id = current_setting('test.oy_st')::uuid) = current_setting('test.oy_g1')::uuid, 'gün geri döndü';
  assert (select order_key from public.stops where id = current_setting('test.oy_st')::uuid) = 'a0', 'sıra geri döndü';
end $$;
-- Mekan silme (durağı ve oyu da gider) → geri al: mekan ve durak geri gelir (oy gelmez).
delete from public.places where id = current_setting('test.oy_p')::uuid;
do $$
declare cid bigint;
begin
  assert (select count(*) from public.oylar where seyahat_id = current_setting('test.oy_s')::uuid) = 0, 'oy mekanla gitti';
  select id into cid from public.changes where entity = 'places' and entity_id = current_setting('test.oy_p') and new is null order by id desc limit 1;
  perform public.degisikligi_geri_al(cid);
  assert exists (select 1 from public.places where id = current_setting('test.oy_p')::uuid), 'mekan geri geldi';
  assert (select day_id from public.stops where id = current_setting('test.oy_st')::uuid) = current_setting('test.oy_g1')::uuid, 'durağı da geri geldi';
end $$;
-- Ekleme → geri al = sil.
insert into public.places (trip_id, place_id, lat, lng, added_by) values (current_setting('test.oy_s')::uuid, 'ChIJ-oy-yer2', 39.78, 30.51, auth.uid());
do $$
declare cid bigint;
begin
  select id into cid from public.changes where entity = 'places' and old is null and new ->> 'place_id' = 'ChIJ-oy-yer2' order by id desc limit 1;
  perform public.degisikligi_geri_al(cid);
  assert not exists (select 1 from public.places where place_id = 'ChIJ-oy-yer2'), 'eklenen silindi';
end $$;
select pg_temp.hata_bekle($$select public.degisikligi_geri_al(-1)$$, 'P0002');
-- Beyaz liste: varış alanı geri alınmaz.
update public.stops set arrived_at = now() where id = current_setting('test.oy_st')::uuid;
select set_config('test.oy_varis_cid', (select id from public.changes where entity = 'stops' and entity_id = current_setting('test.oy_st') and field = 'arrived_at' order by id desc limit 1)::text, false);
select pg_temp.hata_bekle($$select public.degisikligi_geri_al(current_setting('test.oy_varis_cid')::bigint)$$, '22023');
-- Not kuralı (PRD 3.8 KK3): ekleyen / sahip olmayan üye notu geri alarak da değiştiremez.
select pg_temp.as_user(:OA);
update public.places set note = 'Sabah erken git' where id = current_setting('test.oy_p')::uuid;
select pg_temp.as_user(:OB);
select set_config('test.oy_not_cid', (select id from public.changes where entity = 'places' and entity_id = current_setting('test.oy_p') and field = 'note' order by id desc limit 1)::text, false);
select pg_temp.hata_bekle($$select public.degisikligi_geri_al(current_setting('test.oy_not_cid')::bigint)$$, '42501');
-- Eski kayıtta olmayan NOT NULL sütun (auto_completed) geri yüklemede tablo varsayılanını alır.
delete from public.places where id = current_setting('test.oy_p')::uuid;
reset role;
update public.changes set old = old - 'auto_completed'
where entity = 'stops' and entity_id = current_setting('test.oy_st') and new is null
  and id = (select max(id) from public.changes where entity = 'stops' and entity_id = current_setting('test.oy_st') and new is null);
set role authenticated;
select pg_temp.as_user(:OB);
do $$
declare cid bigint;
begin
  select id into cid from public.changes where entity = 'places' and entity_id = current_setting('test.oy_p') and new is null order by id desc limit 1;
  perform public.degisikligi_geri_al(cid);
  assert (select auto_completed from public.stops where id = current_setting('test.oy_st')::uuid) = false, 'eksik sütun varsayılanla';
end $$;
select pg_temp.as_user(:OC);
select pg_temp.hata_bekle($$select public.degisikligi_geri_al(current_setting('test.oy_cid')::bigint)$$, '42501');
do $$
begin
  assert (select count(*) from public.oylar) = 0, 'üye olmayan oyları görmez';
end $$;
select pg_temp.hata_bekle($$insert into public.oylar (seyahat_id, mekan) values (current_setting('test.oy_s')::uuid, current_setting('test.oy_p')::uuid)$$, '42501');
reset role;


-- #142 KK3: yorum kotası — sınır panel ayarından, kullanım api_sayac'tan; yalnız yönetici okur, service_role işlevi doğrudan.
reset role;
select public.api_sayac_artir('places-reviews', 5, 4);
do $$
declare k jsonb := public.yorum_kotasi();
begin
  assert (k ->> 'kullanilan')::int = 4, 'bugünkü Google yorum isteği: ' || k::text;
  assert (k ->> 'sinir')::int = 300, 'varsayılan sınır 300';
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert (public.yonetim_yorum_kotasi() ->> 'kullanilan')::int = 4, 'yönetici kotayı okur'; end $$;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$select public.yonetim_yorum_kotasi()$$, '42501');
select pg_temp.hata_bekle($$select public.yorum_kotasi()$$, '42501');
reset role;

-- ---------------------------------------------------------------- #143: gezi alınma sayısı
reset role;
insert into public.olaylar (user_id, tur, hedef_id, meta) values
  ('eeeeeeee-0000-0000-0000-000000000004', 'gezi_alindi', '33333333-3333-4333-8333-000000000001', '{"secenek": "tum"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'gezi_alindi', '33333333-3333-4333-8333-000000000001', '{"secenek": "gunler"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'gezi_alindi', '33333333-3333-4333-8333-000000000001', '{"secenek": "gunler"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'gezi_goruntulendi', '33333333-3333-4333-8333-000000000001', null),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'gezi_alindi', (select id from public.geziler where slug = 'taslak-gezi'), null);
set role authenticated;
select pg_temp.as_user(:G);
do $$
begin
  assert public.gezi_alinma_sayisi('33333333-3333-4333-8333-000000000001') = 2, 'alınma sayısı kişi başına bir (aynı kişinin iki alımı bir; olaylar kapalı kalır)';
  assert (select count(*) from public.olaylar where tur = 'gezi_alindi') = 0, 'G olay satırlarını görmez';
  assert public.gezi_alinma_sayisi((select gen_random_uuid())) = 0, 'olmayan gezi 0';
end $$;
reset role;
do $$
begin
  assert (select public.gezi_alinma_sayisi(id) from public.geziler where slug = 'taslak-gezi') = 0, 'yayında olmayan gezi 0';
end $$;
set role anon;
do $$ begin assert public.gezi_alinma_sayisi('33333333-3333-4333-8333-000000000001') >= 2, 'anon da okur (paylaşılan gezi linki)'; end $$;
reset role;

-- ---------------------------------------------------------------- #144: seyahat durumları, profil sayıları, Tekrar kur
set role authenticated;
select pg_temp.as_user(:X);
create temp table onceki_144 as select public.profil_sayilari() as sayilar;
reset role; -- #263: kimlik istemciden seçilemez; sabit kimlikli kurulum superuser ile
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('14400000-0000-4000-8000-000000000001', :X, 'ChIJ-esk', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul', '2026-03-10', '2026-03-12'),
  ('14400000-0000-4000-8000-000000000002', :X, 'ChIJ-esk', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul', '2099-01-01', '2099-01-02'),
  ('14400000-0000-4000-8000-000000000003', :X, 'ChIJ-bur', 'Bursa', 40.18, 29.06, 'Europe/Istanbul', null, null);
set role authenticated;
insert into public.places (id, trip_id, place_id, lat, lng, default_minutes, added_by) values
  ('14400000-0000-4000-8000-0000000000a1', '14400000-0000-4000-8000-000000000001', 'p1', 39.77, 30.52, 60, :X),
  ('14400000-0000-4000-8000-0000000000a2', '14400000-0000-4000-8000-000000000001', 'p2', 39.77, 30.52, 45, :X),
  ('14400000-0000-4000-8000-0000000000a3', '14400000-0000-4000-8000-000000000001', 'p3', 39.77, 30.52, 50, :X),
  ('14400000-0000-4000-8000-0000000000a4', '14400000-0000-4000-8000-000000000001', 'p4', 39.77, 30.52, 45, :X),
  ('14400000-0000-4000-8000-0000000000a7', '14400000-0000-4000-8000-000000000001', 'p7', 39.77, 30.52, 45, :X),
  ('14400000-0000-4000-8000-0000000000b1', '14400000-0000-4000-8000-000000000002', 'p1', 39.77, 30.52, 45, :X),
  ('14400000-0000-4000-8000-0000000000b5', '14400000-0000-4000-8000-000000000002', 'p5', 39.77, 30.52, 45, :X),
  ('14400000-0000-4000-8000-0000000000c6', '14400000-0000-4000-8000-000000000003', 'p6', 40.18, 29.06, 45, :X);
update public.days set start_time = '10:30', order_manual = true where trip_id = '14400000-0000-4000-8000-000000000001' and index = 1;
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes, skipped)
select '14400000-0000-4000-8000-000000000001', d.id, v.ref::uuid, v.k, v.dk, v.atla
from (values (1, '14400000-0000-4000-8000-0000000000a1', 'a', 60, false), (1, '14400000-0000-4000-8000-0000000000a2', 'b', 45, true),
             (2, '14400000-0000-4000-8000-0000000000a3', 'a', 50, false), (3, '14400000-0000-4000-8000-0000000000a7', 'a', 45, false)) v(gun, ref, k, dk, atla)
join public.days d on d.trip_id = '14400000-0000-4000-8000-000000000001' and d.index = v.gun;
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select '14400000-0000-4000-8000-000000000002', d.id, '14400000-0000-4000-8000-0000000000b1', 'a', 45 from public.days d where d.trip_id = '14400000-0000-4000-8000-000000000002' and d.index = 1;
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select '14400000-0000-4000-8000-000000000003', d.id, '14400000-0000-4000-8000-0000000000c6', 'a', 45 from public.days d where d.trip_id = '14400000-0000-4000-8000-000000000003';
do $$
declare r record; o jsonb; j jsonb;
begin
  select * into r from public.seyahat_durumlari() where trip_id = '14400000-0000-4000-8000-000000000001';
  assert (r.gun, r.planli_gun, r.atanmamis, r.gezilen) = (3, 3, 1, 3), format('bitmiş seyahat durumu: %s', r);
  select * into r from public.seyahat_durumlari() where trip_id = '14400000-0000-4000-8000-000000000002';
  assert (r.gun, r.planli_gun, r.atanmamis, r.gezilen) = (2, 1, 1, 0), format('yaklaşan: gezilen sayılmaz: %s', r);
  select * into r from public.seyahat_durumlari() where trip_id = '14400000-0000-4000-8000-000000000003';
  assert (r.gun, r.planli_gun, r.atanmamis, r.gezilen) = (1, 1, 0, 0), format('tarihsiz sayılmaz: %s', r);
  select sayilar into o from onceki_144;
  j := public.profil_sayilari();
  assert (j->>'seyahat')::int = (o->>'seyahat')::int + 3, 'profil: üç yeni seyahat';
  -- p1, p3, p7 (p2 atlandı; p5 atanmamış ve seyahat yaklaşan; p6 tarihsiz); şehir yalnız Eskişehir.
  assert (j->>'gezilen')::int = (o->>'gezilen')::int + 3, 'profil: mekan gezildi kuralı';
  assert (j->>'sehir')::int = (o->>'sehir')::int + 1, 'profil: şehir aynı mantıkla';
end $$;
-- Tekrar kur: yeni tarihli (2 günlük) seyahate aynı plan.
reset role; -- #263: kimlik istemciden seçilemez; sabit kimlikli kurulum superuser ile
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('14400000-0000-4000-8000-000000000004', :X, 'ChIJ-esk', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul', '2099-06-01', '2099-06-02');
set role authenticated;
do $$
begin
  assert public.seyahati_kopyala('14400000-0000-4000-8000-000000000001', '14400000-0000-4000-8000-000000000004') = 3, 'gün 1–2 durakları kopyalanır (3. günün karşılığı yok)';
  assert (select count(*) from public.places where trip_id = '14400000-0000-4000-8000-000000000004') = 5, 'tüm mekanlar listeye';
  assert (select count(*) from public.stops where trip_id = '14400000-0000-4000-8000-000000000004' and skipped) = 0, 'atlama kopyalanmaz';
  assert (select minutes from public.stops s join public.places p on p.id = s.place_ref where p.trip_id = '14400000-0000-4000-8000-000000000004' and p.place_id = 'p3') = 50, 'süre korunur';
  assert (select google_fetched_at from public.places where trip_id = '14400000-0000-4000-8000-000000000004' and place_id = 'p1')
       = (select google_fetched_at from public.places where trip_id = '14400000-0000-4000-8000-000000000001' and place_id = 'p1'), 'tazelik damgası korunur';
  assert not exists (select 1 from public.stops s join public.places p on p.id = s.place_ref where p.trip_id = '14400000-0000-4000-8000-000000000004' and p.place_id in ('p4', 'p7')), 'atanmamış ve karşılıksız gün listede kalır';
  assert (select start_time = '10:30' and order_manual from public.days where trip_id = '14400000-0000-4000-8000-000000000004' and index = 1), 'gün ayarı kopyalanır';
  assert public.seyahati_kopyala('14400000-0000-4000-8000-000000000001', '14400000-0000-4000-8000-000000000004') = 0, 'ikinci kez: hiçbir şey çoğalmaz';
end $$;
select pg_temp.hata_bekle($$select public.seyahati_kopyala(gen_random_uuid(), '14400000-0000-4000-8000-000000000004')$$, '42501');
select pg_temp.as_user(:B);
do $$
begin
  assert not exists (select 1 from public.seyahat_durumlari() where trip_id::text like '14400000-%'), 'başkasının seyahati görünmez';
end $$;
select pg_temp.hata_bekle($$select public.seyahati_kopyala('14400000-0000-4000-8000-000000000001', '14400000-0000-4000-8000-000000000004')$$, '42501');
reset role;


-- #157 Genel bakış (BO-0): olay yoksa "veri bekleniyor" (olay_var false); ilk plan medyanı (kişi başı ilk plan), davet oranı,
-- kurulan plan, alınan gezi (kişi başı), bu hafta, Google kalemleri, içerik sağlığı. Ölçülen olaylar baştan temizlenir.
reset role;
delete from public.olaylar where tur in ('plan_kuruldu', 'davet_paylasildi', 'davet_katildi', 'gezi_alindi', 'sihirbaz_bitti');
delete from public.api_sayac where gun = (now() at time zone 'Europe/Istanbul')::date;
\set U1 '''15700000-0000-4000-8000-000000000001'''
\set U2 '''15700000-0000-4000-8000-000000000002'''
\set U3 '''15700000-0000-4000-8000-000000000003'''
\set U4 '''15700000-0000-4000-8000-000000000004'''
\set U5 '''15700000-0000-4000-8000-000000000005'''
insert into auth.users (id, is_anonymous) values (:U1, false), (:U2, false), (:U3, false), (:U4, false), (:U5, false);
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare o jsonb := public.yonetim_genel(7);
begin
  assert not (o #>> '{ilk_plan,olay_var}')::boolean and not (o #>> '{plan,olay_var}')::boolean, 'plan olayı yok → veri bekleniyor';
  assert not (o #>> '{davet,olay_var}')::boolean and not (o #>> '{gezi,olay_var}')::boolean, 'davet / gezi olayı yok';
  assert not (o #>> '{davet,katilim_olay_var}')::boolean, 'katılım olayı yok';
  assert not (o ->> 'hafta_olay_var')::boolean, 'grafik verisi yok';
  assert o #> '{ilk_plan,medyan_sn}' = 'null'::jsonb, 'medyan yok (sıfır değil)';
end $$;
reset role;
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('15700000-0000-4000-8000-0000000000a1', :U1, 'ChIJ-esk', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul'),
  ('15700000-0000-4000-8000-0000000000a2', :U1, 'ChIJ-esk', 'Eskişehir', 39.77, 30.52, 'Europe/Istanbul');
insert into public.olaylar (user_id, tur, hedef_id, meta, created_at) values
  (:U1, 'plan_kuruldu', '15700000-0000-4000-8000-0000000000a1', '{"sure_sn": 100}', now() - interval '2 days'),
  (:U1, 'plan_kuruldu', '15700000-0000-4000-8000-0000000000a2', '{"sure_sn": 900}', now() - interval '1 hour'),
  (:U2, 'plan_kuruldu', null, '{"sure_sn": 200}', now() - interval '3 days'),
  (:U3, 'plan_kuruldu', null, '{"sure_sn": 50}', now() - interval '20 days'),
  -- meta istemciden: bozuk ve aşırı değer özeti düşürmez, medyana girmez.
  (:U4, 'plan_kuruldu', null, '{"sure_sn": "x"}', now() - interval '2 hours'),
  (:U5, 'plan_kuruldu', null, '{"sure_sn": 99999}', now() - interval '1 day 1 minute'),
  (:U5, 'plan_kuruldu', null, '{"sure_sn": 30}', now() - interval '2 hours'),
  (:U1, 'davet_paylasildi', '15700000-0000-4000-8000-0000000000a1', null, now() - interval '1 day'),
  (:U2, 'davet_katildi', '15700000-0000-4000-8000-0000000000a1', '{"kanal": "app"}', now() - interval '20 hours'),
  (:U1, 'gezi_alindi', (select id from public.geziler order by baslik limit 1), null, now() - interval '1 day'),
  (:U1, 'gezi_alindi', (select id from public.geziler order by baslik limit 1), null, now() - interval '1 day'),
  (:U2, 'gezi_alindi', (select id from public.geziler order by baslik limit 1), null, now() - interval '1 day'),
  (:U1, 'gezi_alindi', (select id from public.geziler order by baslik offset 1 limit 1), null, now() - interval '1 day');
insert into public.api_sayac (fonksiyon, cagri, google) values ('places-full', 12, 10), ('places-light', 5, 2), ('places-photo', 4, 4), ('route-matrix', 2, 2), ('places-reviews', 3, 3), ('sentry-ozet', 9, 0);
create temp table beklenen_157 as select
  (select count(*) from public.trips where created_at > now() - interval '7 days') as kurulan,
  (select count(*) from public.olaylar where tur = 'plan_kuruldu' and created_at >= (date_trunc('week', now() at time zone 'Europe/Istanbul')) at time zone 'Europe/Istanbul') as hafta_plan,
  (select baslik from public.geziler order by baslik limit 1) as en_cok,
  (select count(*) from public.olaylar where tur = 'plan_kuruldu'
     and created_at > ((now() at time zone 'Europe/Istanbul')::date::timestamp at time zone 'Europe/Istanbul') - interval '1 day'
     and created_at <= now() - interval '1 day') as dun_ayni_saat,
  (select count(*) filter (where not coalesce((to_jsonb(r) ->> 'gizli')::boolean, false)) from public.sehir_rehberi r join public.sehirler s on s.id = r.sehir_id where s.slug = 'eskisehir') as esk_bolum;
grant select on beklenen_157 to authenticated;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o jsonb := public.yonetim_genel(7);
  b beklenen_157;
  esk jsonb;
begin
  select * into b from beklenen_157;
  assert (o #>> '{ilk_plan,olay_var}')::boolean, 'plan olayı var';
  assert (o #>> '{ilk_plan,n}')::int = 2 and (o #>> '{ilk_plan,medyan_sn}')::numeric = 150, format('ilk plan medyanı (kişi başı ilk plan, 7 gün): %s', o -> 'ilk_plan');
  assert (o #>> '{plan,sayi}')::int = 6 and (o #>> '{plan,onceki}')::int = 0, format('kurulan plan: %s', o -> 'plan');
  assert (public.yonetim_genel(1) #>> '{plan,onceki}')::int = b.dun_ayni_saat, 'Bugün: dünün aynı saatine kadar kıyaslanır';
  assert (o #>> '{davet,katilim_olay_var}')::boolean, 'katılım olayı var';
  assert (o #>> '{davet,kurulan}')::int = b.kurulan and (o #>> '{davet,paylasilan}')::int = 1 and (o #>> '{davet,katilan}')::int = 1, format('davet: %s', o -> 'davet');
  assert (o #>> '{gezi,sayi}')::int = 3, 'alınan gezi kişi başı (aynı kişi iki kez = 1)';
  assert o #>> '{gezi,en_cok}' = b.en_cok, 'en çok alınan';
  assert jsonb_array_length(o -> 'en_cok_alinan') = 2 and (o #>> '{en_cok_alinan,0,sayi}')::int = 2, 'en çok alınanlar sıralı';
  assert jsonb_array_length(o -> 'hafta') = 7, 'hafta 7 gün';
  assert (select sum((g ->> 'plan')::int) from jsonb_array_elements(o -> 'hafta') g) = b.hafta_plan, 'hafta: bu haftanın planları';
  assert (o #>> '{google,mekan}')::int = 12 and (o #>> '{google,foto}')::int = 4 and (o #>> '{google,rota}')::int = 2 and (o #>> '{google,yorum}')::int = 3, format('Google kalemleri: %s', o -> 'google');
  assert (o #>> '{google,butce}')::numeric = 10 and (o #>> '{google,fiyat,foto}')::numeric = 7 and (o #>> '{google,yorum_sinir}')::int = 300, 'bütçe, fiyat, yorum sınırı';
  select e into esk from jsonb_array_elements(o -> 'icerik') e where e ->> 'ad' = 'Eskişehir';
  assert esk is not null and (esk ->> 'bolum')::int = b.esk_bolum and esk ? 'genis_kapak' and esk ? 'bos_bolum' and esk ? 'gezi', format('içerik sağlığı: %s', esk);
  assert not exists (select 1 from jsonb_array_elements(o -> 'icerik') e where e ->> 'ad' = 'Gizli'), 'yalnız yayındaki şehirler';
  assert (public.yonetim_genel(30) #>> '{ilk_plan,n}')::int = 3 and (public.yonetim_genel(30) #>> '{plan,sayi}')::int = 7, '30 gün';
end $$;
select pg_temp.hata_bekle($$select public.yonetim_genel(14)$$, '22023');
select pg_temp.as_user(:B);
select pg_temp.hata_bekle($$select public.yonetim_genel(7)$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select public.yonetim_genel(7)$$, '42501');
reset role;


-- #156 Rehber editörü: serbest bölüm, gizli, taslak + Yayınla, Geçmiş (son 20). Eskişehir'in 4 bölümüyle (yukarıdan).
reset role;
create temp table rehber_156 as
  select (select id from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'yemek') as yemek,
         (select id from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'ulasim') as ulasim,
         '15600000-0000-4000-8000-000000000001'::uuid as aksam;
grant select on rehber_156 to authenticated, anon;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  r rehber_156;
  v_bolumler jsonb;
  v_zaman timestamptz;
  v_eski timestamptz;
  v_bursa timestamptz;
  v_bos timestamptz;
begin
  select * into r from rehber_156;
  -- Ulaşım silinir; Ne yenir yeniden adlandırılır; serbest adlı yeni bölüm gizli eklenir. Mahalleler / İpuçları kalır.
  v_bolumler := jsonb_build_array(
    jsonb_build_object('id', r.yemek, 'baslik', 'Ne yenir', 'ozet', 'Çibörek, met helvası', 'gizli', false, 'bolum', 'yemek',
      'govde', E'Tatlı için [Met Helvacısı](mekan:ChIJ-met-helva-00002) ve [şuradaki dükkân](mekan:ChIJ-yeni-dukkan-0004) uğrayın.\n\n::mekan[ChIJ-cam-sanat-0003]\n\n> Kutu kutu alın.'),
    jsonb_build_object('id', (select id from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'mahalle'), 'baslik', 'Mahalleler', 'gizli', false, 'bolum', 'mahalle', 'govde', 'Odunpazarı.'),
    jsonb_build_object('id', r.aksam, 'baslik', 'Akşam ne yapılır', 'gizli', true, 'govde', ''),
    jsonb_build_object('id', (select id from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001' and bolum = 'ipucu'), 'baslik', 'İpuçları', 'gizli', false, 'bolum', 'ipucu', 'govde', '')
  );
  -- İlk kayıt: taslak yok, `p_onceki` null. Başka bir ilk kayıt (eski sekme, taslağı görmeden) 40001.
  v_zaman := public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', v_bolumler,
    '{"ChIJ-cam-sanat-0003": {"ad": "Cam Sanatları Evi", "kategori": "museum", "lat": 39.76, "lng": 30.52},
      "ChIJ-yeni-dukkan-0004": {"ad": "Yeni Dükkân (Google)", "kategori": "store", "lat": 39.77, "lng": 30.51}}');
  assert v_zaman is not null, 'taslak kaydedildi';
  -- #642 KK2: Google'dan gelen ad saklanmaz (eski istemci gönderse de); damgasız gelen koordinat kayıt anının damgasını alır.
  assert (select not (bilinen -> 'ChIJ-cam-sanat-0003' ? 'ad') and not (bilinen -> 'ChIJ-yeni-dukkan-0004' ? 'ad')
      and (bilinen -> 'ChIJ-cam-sanat-0003' ->> 'lat')::float = 39.76 and bilinen -> 'ChIJ-cam-sanat-0003' ->> 'kategori' = 'museum'
      and (bilinen -> 'ChIJ-cam-sanat-0003' ->> 'google_fetched_at')::timestamptz > now() - interval '1 minute'
    from public.sehir_rehberi_taslak where sehir_id = '11111111-1111-4111-8111-000000000001'), '#642 KK2: bilinen adsız ve damgalı';
  assert (select count(*) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001') = 0, 'ilk kayıtta sürüm yok (önceki hâl yok)';
  begin
    perform public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', '[]');
    raise exception 'ikinci ilk kayıt 40001 vermeliydi';
  exception when serialization_failure then null;
  end;
  -- Eşzamanlı kayıt: eski damgayla yazan sekme yeni taslağın üstüne yazamaz.
  v_eski := v_zaman;
  v_zaman := public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', v_bolumler, '{}', 'kayit', v_zaman);
  assert v_zaman > v_eski, 'her kayıt damgayı ilerletir';
  begin
    perform public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', '[]', '{}', 'kayit', v_eski);
    raise exception 'eski damgalı kayıt 40001 vermeliydi';
  exception when serialization_failure then null;
  end;
  assert (select jsonb_array_length(bolumler) from public.sehir_rehberi_taslak where sehir_id = '11111111-1111-4111-8111-000000000001') = 4, 'eski sekme taslağı boşaltamadı';
  -- Sürüm güncellemeden ÖNCEKİ hâli tutar; 2 dk içinde ikinci sürüm yok.
  assert (select count(*) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001') = 1, 'ikinci kayıtta sürüm';
  v_zaman := public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', v_bolumler - 3, '{}', 'kayit', v_zaman);
  assert (select count(*) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001') = 1, '2 dk içinde yeni sürüm yok';
  v_zaman := public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', v_bolumler, '{}', 'silme', v_zaman);
  assert (select jsonb_array_length(bolumler) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001' and neden = 'silme') = 3,
    'silme sürümü silmeden önceki hâl';
  assert (select bilinen ? 'ChIJ-cam-sanat-0003' from public.sehir_rehberi_taslak where sehir_id = '11111111-1111-4111-8111-000000000001'), 'bilinen mekanlar birleşir';
  -- Taslak canlıyı değiştirmez.
  assert (select baslik from public.sehir_rehberi where id = r.ulasim) is not null, 'yayından önce Ulaşım canlıda';
  -- Eski damgayla yayın (editör taslağın değiştiğini görmemiş) 40001; canlı değişmez.
  begin
    perform public.rehber_yayinla('11111111-1111-4111-8111-000000000001', v_eski);
    raise exception 'eski taslağın yayını 40001 vermeliydi';
  exception when serialization_failure then null;
  end;
  begin
    perform public.rehber_yayinla('11111111-1111-4111-8111-000000000001', null);
    raise exception 'damgasız yayın 40001 vermeliydi';
  exception when serialization_failure then null;
  end;
  assert exists (select 1 from public.sehir_rehberi where id = r.ulasim), 'reddedilen yayın canlıya dokunmaz';
  -- #664 KK1 · KK5: yeni yerin adı yalnız bağlantı metninden; `p_adlar` (Google adı) verilse de okunmaz. Kart metin taşımaz:
  -- adsız kart mekanı yer açmaz, sayılır (KK3). Bilinen öğesiyle yalnız place_id eşleşir.
  assert public.rehber_yayinla('11111111-1111-4111-8111-000000000001', v_zaman,
    '{"ChIJ-cam-sanat-0003": "Cam Sanatları Evi", "ChIJ-yeni-dukkan-0004": "Yeni Dükkân (Google)"}') = 1, 'yayın: yalnız adlı satır mekanı taslak yer açar';
  assert (select count(*) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001') = 4, 'canlı = taslak (4 bölüm; admin gizliyi de görür)';
  assert not exists (select 1 from public.sehir_rehberi where id = r.ulasim), 'taslakta olmayan bölüm silinir';
  assert (select string_agg(baslik, ',' order by sira) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001') = 'Ne yenir,Mahalleler,Akşam ne yapılır,İpuçları', 'sıra taslaktan';
  assert (select bolum is null and gizli and yazi_md = '# Akşam ne yapılır' from public.sehir_rehberi where id = r.aksam), 'serbest bölüm: türsüz, gizli, yalnız başlık';
  assert (select yazi_md like E'# Ne yenir\n\nTatlı için%' from public.sehir_rehberi where id = r.yemek), 'yazı: # başlık + gövde';
  assert (select string_agg(place_id || ':' || bicim, ',' order by sira) from public.icerik_mekanlari where sahip_id = r.yemek)
    = 'ChIJ-met-helva-00002:satir,ChIJ-yeni-dukkan-0004:satir,ChIJ-cam-sanat-0003:kart', 'mekanlar yazı sırasıyla';
  assert not exists (select 1 from public.yerler where place_id = 'ChIJ-cam-sanat-0003'), '#664 KK1: adsız kart mekanı Google adıyla yer açmaz';
  assert (select ad from public.yerler where place_id = 'ChIJ-yeni-dukkan-0004') = 'şuradaki dükkân', '#664 KK5: Google adı verilse de yerler.ad bağlantı metni';
  assert public.rehber_adsiz_mekan_sayisi('11111111-1111-4111-8111-000000000001') = 1, '#664 KK3 · KK5: adsız kart mekanı sayılır';
  -- #642 KK2 · KK5: taze damga yere taşınır, koordinat kalır.
  assert (select lat = 39.77 and google_fetched_at between now() - interval '1 minute' and now()
    from public.yerler where place_id = 'ChIJ-yeni-dukkan-0004'), '#642 KK5: taze damgalı bilinen öğesinden açılan yer damgasını ve koordinatını korur';
  assert (select yayinlandi_at >= updated_at from public.sehir_rehberi_taslak where sehir_id = '11111111-1111-4111-8111-000000000001'), 'taslak yayınlandı damgası';
  assert (select count(*) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001' and neden = 'yayin') = 1, 'yayın sürümü';
  -- Başka şehrin bölüm kimliğiyle yayın reddedilir (Taslak Şehir'in taslağında Eskişehir'in Ne yenir'i).
  v_bursa := public.rehber_taslak_kaydet('22222222-2222-4222-8222-000000000002',
    jsonb_build_array(jsonb_build_object('id', r.yemek, 'baslik', 'Kaçak', 'gizli', false, 'govde', '')));
  begin
    perform public.rehber_yayinla('22222222-2222-4222-8222-000000000002', v_bursa);
    raise exception 'başka şehrin bölümü 42501 vermeliydi';
  exception when insufficient_privilege then null;
  end;
  assert (select sehir_id = '11111111-1111-4111-8111-000000000001' and baslik = 'Ne yenir' from public.sehir_rehberi where id = r.yemek), 'Eskişehir bölümü değişmedi';
  -- Boş taslak (bütün bölümler silinmiş) yayınlanabilir: canlı boşalır. Eski damgalı olmadıkça kasıtlıdır.
  v_bos := public.rehber_taslak_kaydet('22222222-2222-4222-8222-000000000002', '[]', '{}', 'silme', v_bursa);
  assert public.rehber_yayinla('22222222-2222-4222-8222-000000000002', v_bos) = 0, 'boş taslak yayını';
  assert not exists (select 1 from public.sehir_rehberi where sehir_id = '22222222-2222-4222-8222-000000000002'), 'boş taslak: canlı bölüm yok';
  -- Geçmiş en çok 20 sürüm tutar.
  for i in 1..25 loop
    v_zaman := public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', v_bolumler, '{}', 'silme', v_zaman);
  end loop;
  assert (select count(*) from public.sehir_rehberi_surum where sehir_id = '11111111-1111-4111-8111-000000000001') = 20, 'son 20 sürüm';
end $$;
select pg_temp.hata_bekle($$select public.rehber_yayinla('11111111-1111-4111-8111-000000000099', now())$$, 'P0002');
set role anon;
do $$
begin
  assert (select count(*) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001') = 3, 'gizli bölüm uygulamada yok';
  assert not exists (select 1 from public.sehir_rehberi where id = (select aksam from rehber_156)), 'gizli bölüm okunmaz';
  assert (select count(*) from public.sehir_rehberi_taslak) = 0, 'taslak herkese kapalı';
end $$;
select pg_temp.hata_bekle($$select public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', '[]')$$, '42501');
set role authenticated;
select pg_temp.as_user(:B);
do $$
begin
  assert (select count(*) from public.sehir_rehberi where sehir_id = '11111111-1111-4111-8111-000000000001') = 3, 'gizli bölüm sıradan kullanıcıya da yok';
  assert (select count(*) from public.sehir_rehberi_taslak) = 0, 'taslak admin olmayana görünmez';
  assert (select count(*) from public.sehir_rehberi_surum) = 0, 'geçmiş admin olmayana görünmez';
end $$;
select pg_temp.hata_bekle($$select public.rehber_taslak_kaydet('11111111-1111-4111-8111-000000000001', '[]')$$, '42501');
select pg_temp.hata_bekle($$select public.rehber_yayinla('11111111-1111-4111-8111-000000000001', now())$$, '42501');
-- #664 KK3: adsız mekan sayısı yalnız admine.
select pg_temp.hata_bekle($$select public.rehber_adsiz_mekan_sayisi('11111111-1111-4111-8111-000000000001')$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select public.rehber_adsiz_mekan_sayisi('11111111-1111-4111-8111-000000000001')$$, '42501');
reset role;

-- #642 KK2 · KK5: `bilinen` öğesi damgasıyla saklanır ve yayında damga `yerler`'e taşınır. 30 günü geçen ya da damgasız koordinat
-- yazılmaz (yer koordinatsız açılır); taze damga korunur (now() olmaz); gelecek tarihli damga now()'a iner. Eski biçimdeki öğedeki
-- Google adı kullanılmaz (yalnız place_id ile eşleşir; ad seçimden ya da bağlantı metninden). KK4: temizlik kuralı.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  v timestamptz := (select updated_at from public.sehir_rehberi_taslak where sehir_id = '22222222-2222-4222-8222-000000000002');
begin
  v := public.rehber_taslak_kaydet('22222222-2222-4222-8222-000000000002',
    jsonb_build_array(jsonb_build_object('id', '64200000-0000-4000-8000-000000000001', 'baslik', 'Damga', 'gizli', false, 'govde',
      E'[Eski Kart](mekan:ChIJ-642-eski-000001)\n\n[Taze Yer](mekan:ChIJ-642-taze-000002)\n\n[Gelecek Kart](mekan:ChIJ-642-gelecek-03)\n\n[Eski Biçim](mekan:ChIJ-642-eski-bicim4)\n\n::mekan[ChIJ-664-adsiz-kart1]')),
    jsonb_build_object(
      'ChIJ-642-eski-000001', jsonb_build_object('kategori', 'museum', 'lat', 40.1, 'lng', 30.1, 'google_fetched_at', now() - interval '31 days'),
      'ChIJ-642-taze-000002', jsonb_build_object('ad', 'Google Taze', 'kategori', 'park', 'lat', 40.2, 'lng', 30.2, 'google_fetched_at', now() - interval '5 days'),
      'ChIJ-642-gelecek-03', jsonb_build_object('kategori', 'cafe', 'lat', 40.3, 'lng', 30.3, 'google_fetched_at', now() + interval '10 days'),
      'ChIJ-664-adsiz-kart1', jsonb_build_object('kategori', 'cafe', 'lat', 40.5, 'lng', 30.5, 'google_fetched_at', now() - interval '1 day')),
    'kayit', v);
  assert (select (bilinen -> 'ChIJ-642-gelecek-03' ->> 'google_fetched_at')::timestamptz <= now() and not (bilinen -> 'ChIJ-642-taze-000002' ? 'ad')
    from public.sehir_rehberi_taslak where sehir_id = '22222222-2222-4222-8222-000000000002'), '#642 KK2: gelecek damga now()''a iner, ad saklanmaz';
  perform set_config('test.t642', v::text, false);
end $$;
reset role;
-- Temizlikten (20261219100000) önceki biçimde bir öğe: Google adı ve damgasız koordinat (updated_at değişmez).
update public.sehir_rehberi_taslak
  set bilinen = bilinen || '{"ChIJ-642-eski-bicim4": {"ad": "Google Adı", "kategori": "store", "lat": 40.4, "lng": 30.4}}'
  where sehir_id = '22222222-2222-4222-8222-000000000002';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
begin
  -- #664 KK1 · KK5: eski ve gelecek damgalı mekanlar adlı bağlantıyla geçer (yer açar); adsız kart (`p_adlar`'da Google adı
  -- olsa da) yer açmaz, sayılır.
  assert public.rehber_yayinla('22222222-2222-4222-8222-000000000002', current_setting('test.t642')::timestamptz,
    '{"ChIJ-642-eski-000001": "Eski Kart", "ChIJ-642-gelecek-03": "Gelecek Kart", "ChIJ-664-adsiz-kart1": "Google Kart"}') = 4, '#642: dört yer açılır';
  assert not exists (select 1 from public.yerler where place_id = 'ChIJ-664-adsiz-kart1'), '#664 KK1: adsız kart Google adıyla yer açmaz';
  assert public.rehber_adsiz_mekan_sayisi('22222222-2222-4222-8222-000000000002') = 1, '#664 KK3: adsız kart sayılır';
  assert (select lat is null and lng is null and google_fetched_at < now() - interval '30 days' and ad = 'Eski Kart'
    from public.yerler where place_id = 'ChIJ-642-eski-000001'), '#642 KK5: eski damgalı bilinen öğesinden yayınlanan yer koordinatsız açılır';
  assert (select lat = 40.2 and ad = 'Taze Yer'
      and google_fetched_at between now() - interval '5 days 1 minute' and now() - interval '4 days 23 hours'
    from public.yerler where place_id = 'ChIJ-642-taze-000002'), '#642 KK5: taze damgalı öğe damgasını korur';
  assert (select lat = 40.3 and google_fetched_at <= now() and ad = 'Gelecek Kart' from public.yerler where place_id = 'ChIJ-642-gelecek-03'), '#642 KK2: gelecek damga now()';
  assert (select lat is null and ad = 'Eski Biçim' from public.yerler where place_id = 'ChIJ-642-eski-bicim4'),
    '#642 KK2: damgasız koordinat yazılmaz; eski öğedeki Google adı kullanılmaz';
  -- KK4: temizlik kuralı — ad atılır, damgasız koordinat boşalır, damgalı öğe aynı kalır; ikinci geçiş bir şey değiştirmez.
  assert public.bilinen_temizle('{"a": {"ad": "G", "kategori": "park", "lat": 1, "lng": 2}}', null)
    = '{"a": {"kategori": "park", "lat": null, "lng": null, "google_fetched_at": null}}', '#642 KK4: eski öğe temizlenir';
  -- Geçersiz damga metni işlemi düşürmez: damgasız sayılır (varsayılan ya da koordinat boş).
  assert public.bilinen_temizle('{"a": {"kategori": "park", "lat": 1, "lng": 2, "google_fetched_at": "bozuk"}}', null)
    = '{"a": {"kategori": "park", "lat": null, "lng": null, "google_fetched_at": null}}', '#642: geçersiz damga damgasız sayılır';
  assert (select bilinen = public.bilinen_temizle(bilinen, null) from public.sehir_rehberi_taslak where sehir_id = '11111111-1111-4111-8111-000000000001'),
    '#642 KK4: yeni biçimdeki taslağa temizlik dokunmaz';
end $$;
reset role;
delete from public.yerler where place_id like 'ChIJ-642-%' or place_id like 'ChIJ-664-%';

-- ---------------------------------------------------------------- İçerik hattı (docs/07): taslak yükle / sil, şehirler, kontrol, bütçe
-- Yalnız postgres (Yönetim API) çalıştırır; yayin=false zorlanır; yayındaki geziye dokunulmaz; slug çakışması reddedilir;
-- p_yeniden ve sil yalnız taslakta; hata olursa hiçbir şey yazılmaz.
create function pg_temp.icerik_ornek(p_slug text, p_sehir jsonb default '{"slug": "eskisehir"}') returns jsonb
language sql as $$
  select jsonb_build_object(
    'sehir', p_sehir,
    'gezi', jsonb_build_object('slug', p_slug, 'baslik', 'Eskişehir''de bir hafta sonu', 'ozet', 'Yürüyerek, rahat tempoda',
      'yazar_ad', 'Tripmate ekibi',
      'yazi_md', E'Giriş paragrafı, [Kurşunlu](mekan:ChIJ-kursunlu-01) ile başlar.\n\n## 1. gün · Odunpazarı\n\nMetin.\n::mekan[ChIJ-modern-muze-1]\n\n## 2. gün · Porsuk\n\n[Kent Park](mekan:ChIJ-kent-park-01) akşamüstü.'),
    'gunler', jsonb_build_array(
      jsonb_build_object('baslik', 'Odunpazarı', 'duraklar', jsonb_build_array(
        jsonb_build_object('place_id', 'ChIJ-kursunlu-01', 'ad', 'Kurşunlu Külliyesi', 'kategori', 'mosque', 'sure_dk', 30, 'lat', 39.7627, 'lng', 30.5261),
        jsonb_build_object('place_id', 'ChIJ-modern-muze-1', 'ad', 'Odunpazarı Modern Müze', 'kategori', 'museum', 'sure_dk', 75, 'lat', 39.7646, 'lng', 30.5236))),
      jsonb_build_object('baslik', 'Porsuk', 'duraklar', jsonb_build_array(
        jsonb_build_object('place_id', 'ChIJ-kent-park-01', 'ad', 'Kent Park', 'kategori', 'park', 'sure_dk', 45, 'lat', 39.7757, 'lng', 30.5004),
        jsonb_build_object('place_id', 'ChIJ-adalar-0001', 'ad', 'Adalar', 'kategori', null, 'sure_dk', 45, 'lat', 39.7772, 'lng', 30.5185)))));
$$;
grant execute on function pg_temp.icerik_ornek(text, jsonb) to anon, authenticated, service_role;

-- Yetki: anon, authenticated (admin dahil) ve service_role çalıştıramaz.
set role anon;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-anon'))$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('eskisehir-iki-gun')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_sehirler()$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_kontrol('eskisehir-iki-gun')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_google_butcesi(1)$$, '42501');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-admin'))$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-admin'), true)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('eskisehir-iki-gun')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_google_butcesi(1)$$, '42501');
select pg_temp.hata_bekle($$select public.yonetim_genel_temel(7)$$, '42501');
select pg_temp.as_user(:B);
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-b'))$$, '42501');
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-servis'))$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('eskisehir-iki-gun')$$, '42501');
reset role;
do $$ begin assert not exists (select 1 from public.geziler where slug like 'hat-%'), 'yetkisiz çağrı hiçbir şey yazmaz'; end $$;

-- Yükle (postgres): taslak, günler, duraklar, yazıdaki mekanlar.
do $$
declare
  r jsonb := public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-eskisehir'));
  g record;
begin
  select * into g from public.geziler where slug = 'hat-eskisehir';
  assert not g.yayin and g.yayin_at is null, 'yüklenen gezi taslak';
  assert g.sehir_id = '11111111-1111-4111-8111-000000000001' and g.yazar_ad = 'Tripmate ekibi', 'şehir slug''la bulunur';
  assert (r ->> 'gezi_id')::uuid = g.id and (r ->> 'gun_sayisi')::int = 2 and (r ->> 'mekan_sayisi')::int = 4 and r ->> 'slug' = 'hat-eskisehir', format('dönüş: %s', r);
  assert r ? 'updated_at' and (r ->> 'yazidaki_mekan')::int = 3 and not (r ->> 'yeni_sehir')::boolean, format('dönüş: %s', r);
  assert (select array_agg(d.sure_dk order by gg.sira, d.sira) from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id where gg.gezi_id = g.id) = '{30,75,45,45}', 'sıra ve süreler';
  assert (select baslik from public.gezi_gunleri where gezi_id = g.id and sira = 2) = 'Porsuk', 'gün başlığı';
  assert (select array_agg(m.place_id || ':' || m.bicim order by m.sira) from public.icerik_mekanlari m where m.sahip_tur = 'gezi' and m.sahip_id = g.id)
    = '{ChIJ-kursunlu-01:satir,ChIJ-modern-muze-1:kart,ChIJ-kent-park-01:satir}', 'yazıdaki mekanlar yazı sırasıyla';
  assert not exists (select 1 from public.yerler where place_id = 'ChIJ-adalar-0001'), 'taslak yer satırı açılmaz';
  assert (public.icerik_gezi_kontrol('hat-eskisehir') ->> 'durum') = 'taslak' and (public.icerik_gezi_kontrol('hat-eskisehir') ->> 'place_id_eksik')::int = 0, 'kontrol';
  assert (select count(*) from jsonb_array_elements(public.icerik_sehirler()) s, jsonb_array_elements(s -> 'geziler') z
    where s ->> 'slug' = 'eskisehir' and z ->> 'slug' = 'hat-eskisehir' and z ->> 'durum' = 'taslak') = 1, 'şehirler listesi taslağı gösterir';
end $$;

-- Slug çakışması, yayın girdisi ve tablo kısıtları reddedilir; hata olursa hiçbir şey yazılmaz.
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-eskisehir'))$$, '23505');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('eskisehir-iki-gun'))$$, '23505');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-yayin'), '{gezi,yayin}', 'true'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-yayin'), '{gezi,yayin_at}', '"2026-11-01T00:00:00Z"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('Hat-Buyuk'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-sure'), '{gunler,1,duraklar,0,sure_dk}', '10'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-sure'), '{gunler,1,duraklar,0,sure_dk}', '45.5'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-bos'), '{gunler,1,duraklar}', '[]'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-pid'), '{gunler,0,duraklar,0,place_id}', '"kısa"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-konum') #- '{gunler,1,duraklar,1,lat}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-ad'), '{gunler,0,duraklar,0,ad}', to_jsonb(repeat('a', 121))))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-gun'), '{gunler}', (select jsonb_agg(pg_temp.icerik_ornek('x') #> '{gunler,0}') from generate_series(1, 31))))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-sehir', '{"slug": "yok-boyle-sehir"}'))$$, 'P0002');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-sehir', '{"yeni": {"ad": "Eskişehir", "slug": "eskisehir", "lat": 39.77, "lng": 30.52}}'))$$, '23505');
do $$ begin assert not exists (select 1 from public.geziler where slug in ('hat-yayin', 'hat-sure', 'hat-bos', 'hat-pid', 'hat-konum', 'hat-ad', 'hat-gun', 'hat-sehir')), 'reddedilen yükleme iz bırakmaz'; end $$;

-- Kuru çalıştırma (hat: işlem hata ile biter, hiçbir şey kalmaz).
do $$
begin
  begin
    perform public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-kuru'));
    raise exception 'KURU_TAMAM' using errcode = 'P0001';
  exception when sqlstate 'P0001' then null;
  end;
  assert not exists (select 1 from public.geziler where slug = 'hat-kuru'), 'kuru çalıştırma yazmaz';
end $$;

-- Yeni şehir yalnız `yeni` ile ve taslak açılır.
do $$
declare r jsonb := public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-bursa', '{"yeni": {"ad": "Bursa", "slug": "bursa-hat", "lat": 40.19, "lng": 29.06}}'));
begin
  assert (r ->> 'yeni_sehir')::boolean and not (select yayin from public.sehirler where slug = 'bursa-hat'), 'yeni şehir taslak';
  assert (select s.slug from public.geziler g join public.sehirler s on s.id = g.sehir_id where g.slug = 'hat-bursa') = 'bursa-hat', 'gezi yeni şehre bağlı';
end $$;

-- #205 KK2: osm_id'li durak ve yeni yer satırı `osm` kaynağıyla yazılır (damga yok); osm_id'siz durak google_30g + damga.
do $$
declare
  v jsonb := jsonb_set(jsonb_set(pg_temp.icerik_ornek('hat-osm'), '{gunler,0,duraklar,0}',
    '{"place_id": "ChIJ-osm-deneme-1", "ad": "OSM durağı", "kategori": "museum", "sure_dk": 45, "lat": 39.7628, "lng": 30.5262, "osm_id": "way/123456", "rehber_md": "Rehber."}'),
    '{gunler,0,duraklar,1,osm_id}', 'null');
  g uuid;
begin
  perform public.icerik_gezi_taslak_yukle(v);
  g := (select id from public.geziler where slug = 'hat-osm');
  assert (select konum_kaynagi = 'osm' and osm_id = 'way/123456' and google_fetched_at is null
    from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id where gg.gezi_id = g and gg.sira = 1 and d.sira = 1), 'KK2: osm durağı';
  assert (select konum_kaynagi = 'google_30g' and osm_id is null and google_fetched_at is not null
    from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id where gg.gezi_id = g and gg.sira = 1 and d.sira = 2), 'KK2: osm_id null → google_30g';
  assert (select konum_kaynagi = 'osm' and osm_id = 'way/123456' and google_fetched_at is null and not yayin
    from public.yerler where place_id = 'ChIJ-osm-deneme-1'), 'KK2: yeni yer satırı osm';
  assert (select (public.konum_kaynagi_kontrol() -> 'gezi_duraklari' ->> 'osm')::int) >= 1, 'KK6: kontrol osm sayar';
end $$;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-osm-bozuk'), '{gunler,0,duraklar,0,osm_id}', '"node/abc"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-osm-bozuk'), '{gunler,0,duraklar,0,osm_id}', '123'))$$, '22023');
do $$ begin assert not exists (select 1 from public.geziler where slug = 'hat-osm-bozuk'), 'KK2: bozuk osm_id iz bırakmaz'; end $$;

-- #311 KK1: durağın `gelis`'i ("yuru" | "arac") yazılır; yoksa ya da null ise boş; başka değer reddedilir, iz bırakmaz.
do $$
declare g uuid; r jsonb;
begin
  r := public.icerik_gezi_taslak_yukle(jsonb_set(jsonb_set(jsonb_set(pg_temp.icerik_ornek('hat-gelis'),
    '{gunler,0,duraklar,1,gelis}', '"arac"'), '{gunler,1,duraklar,1,gelis}', '"yuru"'), '{gunler,1,duraklar,0,gelis}', 'null'));
  assert (r ->> 'gelis_yazilan')::int = 2, format('A2: gelis_yazilan döner: %s', r);
  g := (select id from public.geziler where slug = 'hat-gelis');
  assert (select array_agg(coalesce(d.gelis, '-') order by gg.sira, d.sira) from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id where gg.gezi_id = g)
    = '{-,arac,-,yuru}', 'KK1: gelis yazılır';
end $$;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-gelis-bozuk'), '{gunler,0,duraklar,1,gelis}', '"taksi"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-gelis-bozuk'), '{gunler,0,duraklar,1,gelis}', 'true'))$$, '22023');
select pg_temp.hata_bekle($$insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, gelis) select id, 99, 'x', 39.7, 30.5, 'otobus' from public.gezi_gunleri limit 1$$, '23514');
do $$ begin assert not exists (select 1 from public.geziler where slug = 'hat-gelis-bozuk'), 'KK1: bozuk gelis iz bırakmaz'; end $$;

-- #1550 KK2: kimliksiz (yalnız OSM'li) durak. 1. gün 2. durak place_id null, 2. gün 2. durakta place_id hiç yok; ikisi de
-- osm_id'li. Durak place_id null ile yazılır; yer satırı (rehber, amaç) açılmaz; yazıdaki mekanlar aynı kalır.
create function pg_temp.kimliksiz(p_slug text) returns jsonb
language sql as $$
  select jsonb_set(jsonb_set(pg_temp.icerik_ornek(p_slug), '{gunler,0,duraklar,1}',
    '{"place_id": null, "ad": "Kimliksiz durak", "kategori": "museum", "sure_dk": 60, "lat": 39.7646, "lng": 30.5236, "osm_id": "way/155001", "rehber_md": "Rehber.", "amaclar": ["doga"]}'),
    '{gunler,1,duraklar,1}', '{"ad": "Anahtarsız durak", "sure_dk": 45, "lat": 39.7772, "lng": 30.5185, "osm_id": "node/155002"}');
$$;
grant execute on function pg_temp.kimliksiz(text) to anon, authenticated, service_role;
-- Yetki değişmez: kimliksiz durakla da anon, admin, sıradan kullanıcı ve service_role yükleyemez.
set role anon;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz'))$$, '42501');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz'))$$, '42501');
select pg_temp.as_user(:B);
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz'))$$, '42501');
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz'))$$, '42501');
reset role;
do $$ begin assert not exists (select 1 from public.geziler where slug = 'hat-kimliksiz'), '#1550 KK2: yetkisiz kimliksiz yükleme iz bırakmaz'; end $$;
-- Kabul (postgres).
do $$
declare
  n bigint := (select count(*) from public.yerler);
  r jsonb := public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz'));
  g uuid := (select id from public.geziler where slug = 'hat-kimliksiz');
begin
  assert (r ->> 'mekan_sayisi')::int = 4 and (r ->> 'yer_acilan')::int = 0 and (r ->> 'rehber_yazilan')::int = 0
    and (r ->> 'amac_yazilan')::int = 0 and r -> 'rehber_atlanan' = '[]' and r -> 'amac_atlanan' = '[]', format('#1550 KK1: dönüş: %s', r);
  assert (select array_agg(coalesce(d.place_id, '-') || ':' || d.konum_kaynagi || ':' || coalesce(d.osm_id, '-') order by gg.sira, d.sira)
    from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id where gg.gezi_id = g)
    = '{ChIJ-kursunlu-01:google_30g:-,-:osm:way/155001,ChIJ-kent-park-01:google_30g:-,-:osm:node/155002}', '#1550 KK1: kimliksiz durak place_id null, osm';
  assert (select count(*) from public.yerler) = n and not exists (select 1 from public.yerler where osm_id in ('way/155001', 'node/155002')),
    '#1550 KK1: kimliksiz durağa yer satırı açılmaz';
  assert (select count(*) from public.icerik_mekanlari where sahip_tur = 'gezi' and sahip_id = g) = 3, '#1550 KK1: yazıdaki mekanlar aynı';
end $$;
-- Kimliksiz + OSM'siz (null, boş, bozuk ya da hiç yok) ve bozuk kimlik (osm_id olsa da) reddedilir; iz bırakmaz.
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.kimliksiz('hat-kimliksiz-red'), '{gunler,0,duraklar,1,osm_id}', 'null'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.kimliksiz('hat-kimliksiz-red'), '{gunler,0,duraklar,1,osm_id}', '""'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.kimliksiz('hat-kimliksiz-red'), '{gunler,0,duraklar,1,osm_id}', '"way/x"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.kimliksiz('hat-kimliksiz-red') #- '{gunler,1,duraklar,1,osm_id}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.kimliksiz('hat-kimliksiz-red'), '{gunler,0,duraklar,1,place_id}', '"ChIJ bozuk!"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.kimliksiz('hat-kimliksiz-red'), '{gunler,0,duraklar,1,place_id}', '""'))$$, '22023');
do $$ begin assert not exists (select 1 from public.geziler where slug = 'hat-kimliksiz-red'), '#1550 KK2: reddedilen kimliksiz yükleme iz bırakmaz'; end $$;

-- p_yeniden: taslağı yeniden yazar (kimlik, kapak ve sıra kalır; yayın tarihi sıfırlanır).
update public.geziler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/kapak.webp', sira = 7, yayin_at = now() + interval '3 days' where slug = 'hat-eskisehir';
do $$
declare
  v_id uuid := (select id from public.geziler where slug = 'hat-eskisehir');
  r jsonb := public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.icerik_ornek('hat-eskisehir'), '{gunler}', (pg_temp.icerik_ornek('x') -> 'gunler') - 1), true);
  g record;
begin
  select * into g from public.geziler where slug = 'hat-eskisehir';
  assert g.id = v_id and (r ->> 'yeniden')::boolean and (r ->> 'gun_sayisi')::int = 1 and (r ->> 'mekan_sayisi')::int = 2, format('yeniden: %s', r);
  assert not g.yayin and g.yayin_at is null and g.kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/kapak.webp' and g.sira = 7, 'taslak kalır, kapak ve sıra korunur';
  assert (select count(*) from public.gezi_gunleri where gezi_id = v_id) = 1, 'eski günler silindi';
end $$;

-- Yayındaki gezi: ne yeniden yazılır ne silinir (planlı yayın da yayindir).
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('eskisehir-iki-gun'), true)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('eskisehir-iki-gun')$$, '42501');
update public.geziler set yayin = true, yayin_at = now() + interval '1 day' where slug = 'hat-bursa';
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-bursa', '{"slug": "bursa-hat"}'), true)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('hat-bursa')$$, '42501');
do $$
begin
  assert (select gun_sayisi from public.geziler where slug = 'eskisehir-iki-gun') = 2 and (select yayin from public.geziler where slug = 'eskisehir-iki-gun'), 'yayındaki gezi değişmedi';
  assert (select mekan_sayisi from public.geziler where slug = 'hat-bursa') = 4, 'planlı gezi değişmedi';
end $$;

-- Sil: yalnız taslak; fotoğraflı taslak silinmez; yoksa P0002.
insert into public.icerik_fotolari (yol, sahip_tur, sahip_id) select 'geziler/' || id || '/a.webp', 'gezi', id from public.geziler where slug = 'hat-eskisehir';
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('hat-eskisehir')$$, '42501');
delete from public.icerik_fotolari where sahip_tur = 'gezi' and yol like '%/a.webp';
do $$
declare v_id uuid := (select id from public.geziler where slug = 'hat-eskisehir');
begin
  assert (public.icerik_gezi_taslak_sil('hat-eskisehir') ->> 'gezi_id')::uuid = v_id, 'taslak silindi';
  assert not exists (select 1 from public.geziler where id = v_id) and not exists (select 1 from public.gezi_gunleri where gezi_id = v_id), 'günler cascade';
  assert not exists (select 1 from public.icerik_mekanlari where sahip_tur = 'gezi' and sahip_id = v_id), 'yazıdaki mekanlar silindi';
end $$;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_sil('hat-eskisehir')$$, 'P0002');
delete from public.geziler where slug = 'hat-bursa';
delete from public.sehirler where slug = 'bursa-hat';

-- Bütçe (icerik-google) ve Genel bakış: içerik istekleri Mekan kalemine, karışık birim fiyatla.
delete from public.api_sayac where gun = (now() at time zone 'Europe/Istanbul')::date;
-- icerik-kimlik (Text Search IDs Only, ücretsiz): sayılır ama maliyet kalemine girmez.
insert into public.api_sayac (fonksiyon, cagri, google) values ('places-full', 20, 20), ('icerik-google', 3, 100), ('icerik-kimlik', 0, 500);
set role service_role;
do $$
begin
  -- icerik fiyatı 20 $/1000 (20261102): 20 × 17 + 100 × 20 = 2,34 $.
  assert (public.icerik_google_butcesi(0) ->> 'harcanan')::numeric = 2.34, format('harcanan: %s', public.icerik_google_butcesi(0));
  assert (public.icerik_google_butcesi(300) ->> 'yeterli')::boolean, '2,34 + 6 ≤ 10';
  assert not (public.icerik_google_butcesi(400) ->> 'yeterli')::boolean, '2,34 + 8 > 10';
end $$;
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare o jsonb := public.yonetim_genel(1);
begin
  assert (o #>> '{google,mekan}')::int = 120, format('mekan + içerik: %s', o -> 'google');
  assert (o #>> '{google,fiyat,mekan}')::numeric = 19.5, format('karışık fiyat (20×17 + 100×20) / 120: %s', o -> 'google');
  assert (o #>> '{google,fiyat,foto}')::numeric = 7, 'diğer fiyatlar aynı';
end $$;
reset role;
delete from public.api_sayac where gun = (now() at time zone 'Europe/Istanbul')::date;

-- İçerik hattı 2: mekan rehberleri. Yer satırı yoksa taslak açılır; taslak ve rehberi boşsa yazılır; yayındaki ya da
-- rehberi dolu satıra dokunulmaz (rehber_atlanan).
insert into public.yerler (sehir_id, place_id, ad, kategori, lat, lng, yayin, rehber_md) values
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-yayin-yer-1', 'Yayındaki yer', 'museum', 39.76, 30.52, true, 'Canlı rehber.'),
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-taslak-yer1', 'Taslak yer', 'museum', 39.76, 30.52, false, null),
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-dolu-yer-01', 'Dolu taslak', 'park', 39.76, 30.52, false, 'Ece''nin rehberi.');
create function pg_temp.rehberli(p_slug text) returns jsonb
language sql as $$
  select jsonb_set(pg_temp.icerik_ornek(p_slug), '{gunler,0,duraklar}', jsonb_build_array(
    jsonb_build_object('place_id', 'ChIJ-yeni-yer-001', 'ad', 'Yeni yer', 'kategori', 'museum', 'sure_dk', 60, 'lat', 39.7646, 'lng', 30.5236, 'rehber_md', E'Yeni rehber.\n\n> İpucu.'),
    jsonb_build_object('place_id', 'ChIJ-yayin-yer-1', 'ad', 'Yayındaki yer', 'kategori', 'museum', 'sure_dk', 60, 'lat', 39.76, 'lng', 30.52, 'rehber_md', 'Benim rehberim.'),
    jsonb_build_object('place_id', 'ChIJ-taslak-yer1', 'ad', 'Taslak yer', 'kategori', 'museum', 'sure_dk', 60, 'lat', 39.76, 'lng', 30.52, 'rehber_md', 'Taslağa rehber.'),
    jsonb_build_object('place_id', 'ChIJ-dolu-yer-01', 'ad', 'Dolu taslak', 'kategori', 'park', 'sure_dk', 45, 'lat', 39.76, 'lng', 30.52, 'rehber_md', 'Üzerine yazma.'),
    jsonb_build_object('place_id', 'ChIJ-rehbersiz-01', 'ad', 'Rehbersiz', 'kategori', 'cafe', 'sure_dk', 30, 'lat', 39.76, 'lng', 30.52)));
$$;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.rehberli('hat-rehber-uzun'), '{gunler,0,duraklar,0,rehber_md}', to_jsonb(repeat('a', 8001))))$$, '22023');
do $$
declare r jsonb := public.icerik_gezi_taslak_yukle(pg_temp.rehberli('hat-rehber'));
declare k jsonb;
begin
  assert (r ->> 'yer_acilan')::int = 1 and (r ->> 'rehber_yazilan')::int = 2, format('rehber: %s', r);
  assert r -> 'rehber_atlanan' @> '["ChIJ-yayin-yer-1", "ChIJ-dolu-yer-01"]' and jsonb_array_length(r -> 'rehber_atlanan') = 2, format('atlanan: %s', r);
  assert (select not yayin and rehber_md like 'Yeni rehber.%' and kategori = 'museum' and sehir_id = '11111111-1111-4111-8111-000000000001'
    from public.yerler where place_id = 'ChIJ-yeni-yer-001'), 'yeni yer taslak açıldı';
  assert (select rehber_md from public.yerler where place_id = 'ChIJ-yayin-yer-1') = 'Canlı rehber.', 'yayındaki yerin rehberine dokunulmaz';
  assert (select rehber_md from public.yerler where place_id = 'ChIJ-taslak-yer1') = 'Taslağa rehber.', 'boş taslağa yazılır';
  assert (select rehber_md from public.yerler where place_id = 'ChIJ-dolu-yer-01') = 'Ece''nin rehberi.', 'dolu taslağa dokunulmaz';
  assert not exists (select 1 from public.yerler where place_id = 'ChIJ-rehbersiz-01'), 'rehbersiz durak için yer açılmaz';
  k := public.icerik_gezi_kontrol('hat-rehber');
  -- yer_yok: rehbersiz durak + 2. günün iki durağı.
  assert (k ->> 'yer_yok')::int = 3 and (k ->> 'rehber_dolu')::int = 4 and (k ->> 'rehber_yayinda')::int = 1, format('kontrol: %s', k);
end $$;
select public.icerik_gezi_taslak_sil('hat-rehber');
delete from public.yerler where place_id in ('ChIJ-yeni-yer-001', 'ChIJ-yayin-yer-1', 'ChIJ-taslak-yer1', 'ChIJ-dolu-yer-01');

-- #300 KK4: veri migration'ı (20261128000000) place_id'siz Eskişehir tohum yerlerini adla etiketledi; taze kurulumda
-- yükleme satırı yok, gezi tohumu (eskisehir-iki-gun) listede değil. Aşağıdaki KK1 testleri boş amaçtan başlar.
do $$
begin
  assert (select amaclar from public.yerler where ad = 'Porsuk Çayı Adalar' and place_id is null) = '{yavas,gece}', '#300 KK4: Porsuk Adalar';
  assert (select amaclar from public.yerler where ad = 'Odunpazarı Evleri' and place_id is null) = '{kultur_tarih,yavas}', '#300 KK4: Odunpazarı Evleri';
  assert (select amaclar from public.yerler where ad = 'Sazova Parkı') = '{}', '#300 KK4: listede olmayan yer boş kalır';
  assert (select amaclar from public.geziler where slug = 'eskisehir-iki-gun') = '{}', '#300 KK4: listede olmayan gezi boş kalır';
end $$;
update public.yerler set amaclar = '{}' where amaclar <> '{}';

-- #300 KK1–KK2: amaç etiketleri. Değerler yalnız sabit 6'lıdan, tekrarsız (check); okuma kuralı aynı (yayındaki satır);
-- yükleme gezi.amaclar'ı geziye, durak amaclar'ını yer satırına yazar (yalnız taslak ve amacı boş satır).
select pg_temp.hata_bekle($$update public.geziler set amaclar = '{plaj}' where slug = 'eskisehir-iki-gun'$$, '23514');
select pg_temp.hata_bekle($$update public.geziler set amaclar = '{lezzet,lezzet}' where slug = 'eskisehir-iki-gun'$$, '23514');
select pg_temp.hata_bekle($$update public.yerler set amaclar = '{Lezzet}' where ad = 'Taslak Yer'$$, '23514');
update public.geziler set amaclar = '{kultur_tarih,yavas}' where slug = 'eskisehir-iki-gun';
update public.yerler set amaclar = '{cocuklu}' where ad = 'Odunpazarı Evleri';
update public.yerler set amaclar = '{gece}' where ad = 'Taslak Yer';
set role anon;
do $$
begin
  assert (select amaclar from public.geziler where slug = 'eskisehir-iki-gun') = '{kultur_tarih,yavas}', '#300 KK1: yayındaki gezinin amaçları herkese açık';
  assert (select count(*) from public.geziler where amaclar @> '{yavas}') = 1, '#300 KK1: amaçla süzülür';
  assert (select count(*) from public.yerler where amaclar @> '{cocuklu}') = 1, '#300 KK1: yayındaki yerin amacı okunur';
  assert not exists (select 1 from public.yerler where amaclar @> '{gece}'), '#300 KK1: taslak yerin amacı görünmez (mevcut kural)';
end $$;
reset role;
update public.geziler set amaclar = '{}' where slug = 'eskisehir-iki-gun';
update public.yerler set amaclar = '{}' where ad in ('Odunpazarı Evleri', 'Taslak Yer');

insert into public.yerler (sehir_id, place_id, ad, kategori, lat, lng, yayin, amaclar) values
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-amac-yayin-1', 'Yayındaki yer', 'museum', 39.76, 30.52, true, '{}'),
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-amac-bos-001', 'Amaçsız taslak', 'cafe', 39.76, 30.52, false, '{}'),
  ('11111111-1111-4111-8111-000000000001', 'ChIJ-amac-dolu-01', 'Amaçlı taslak', 'park', 39.76, 30.52, false, '{doga}');
create function pg_temp.amacli(p_slug text) returns jsonb
language sql as $$
  select jsonb_set(jsonb_set(pg_temp.icerik_ornek(p_slug), '{gezi,amaclar}', '["lezzet", "kultur_tarih"]'), '{gunler,0,duraklar}', jsonb_build_array(
    jsonb_build_object('place_id', 'ChIJ-amac-yeni-01', 'ad', 'Yeni yer', 'kategori', 'restaurant', 'sure_dk', 60, 'lat', 39.76, 'lng', 30.52, 'rehber_md', 'Rehber.', 'amaclar', jsonb_build_array('lezzet')),
    jsonb_build_object('place_id', 'ChIJ-amac-yayin-1', 'ad', 'Yayındaki yer', 'kategori', 'museum', 'sure_dk', 60, 'lat', 39.76, 'lng', 30.52, 'amaclar', jsonb_build_array('kultur_tarih')),
    jsonb_build_object('place_id', 'ChIJ-amac-bos-001', 'ad', 'Amaçsız taslak', 'kategori', 'cafe', 'sure_dk', 30, 'lat', 39.76, 'lng', 30.52, 'amaclar', jsonb_build_array('yavas', 'lezzet')),
    jsonb_build_object('place_id', 'ChIJ-amac-dolu-01', 'ad', 'Amaçlı taslak', 'kategori', 'park', 'sure_dk', 45, 'lat', 39.76, 'lng', 30.52, 'amaclar', jsonb_build_array('gece')),
    jsonb_build_object('place_id', 'ChIJ-amac-yok-001', 'ad', 'Yer satırı yok', 'kategori', 'park', 'sure_dk', 45, 'lat', 39.76, 'lng', 30.52, 'amaclar', jsonb_build_array('doga')),
    jsonb_build_object('place_id', 'ChIJ-amacsiz-0001', 'ad', 'Amaç verilmedi', 'kategori', 'park', 'sure_dk', 45, 'lat', 39.76, 'lng', 30.52, 'amaclar', null)));
$$;
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.amacli('hat-amac-bozuk'), '{gezi,amaclar}', '["plaj"]'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.amacli('hat-amac-bozuk'), '{gezi,amaclar}', '["doga", "doga"]'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.amacli('hat-amac-bozuk'), '{gezi,amaclar}', '"lezzet"'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.amacli('hat-amac-bozuk'), '{gunler,0,duraklar,0,amaclar}', '["gece", 1]'))$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_gezi_taslak_yukle(jsonb_set(pg_temp.amacli('hat-amac-bozuk'), '{gunler,0,duraklar,2,amaclar}', '["cocuk"]'))$$, '22023');
do $$ begin assert not exists (select 1 from public.geziler where slug = 'hat-amac-bozuk') and not exists (select 1 from public.yerler where place_id = 'ChIJ-amac-yeni-01'), '#300 KK2: bozuk amaç iz bırakmaz'; end $$;
do $$
declare r jsonb := public.icerik_gezi_taslak_yukle(pg_temp.amacli('hat-amac'));
begin
  assert (select amaclar from public.geziler where slug = 'hat-amac') = '{lezzet,kultur_tarih}' and r -> 'amaclar' = '["lezzet", "kultur_tarih"]', format('#300 KK2 gezi: %s', r);
  assert (select amaclar from public.yerler where place_id = 'ChIJ-amac-yeni-01') = '{lezzet}', '#300 KK2: yeni yer satırı amaçla açılır';
  assert (select amaclar from public.yerler where place_id = 'ChIJ-amac-bos-001') = '{yavas,lezzet}', '#300 KK2: amaçsız taslağa yazılır';
  assert (select amaclar from public.yerler where place_id = 'ChIJ-amac-yayin-1') = '{}', '#300 KK2: yayındaki yere dokunulmaz';
  assert (select amaclar from public.yerler where place_id = 'ChIJ-amac-dolu-01') = '{doga}', '#300 KK2: amacı dolu taslağa dokunulmaz';
  assert not exists (select 1 from public.yerler where place_id in ('ChIJ-amac-yok-001', 'ChIJ-amacsiz-0001')), '#300 KK2: amaç yüzünden yer satırı açılmaz';
  assert (r ->> 'amac_yazilan')::int = 2 and r -> 'amac_atlanan' @> '["ChIJ-amac-yayin-1", "ChIJ-amac-dolu-01", "ChIJ-amac-yok-001"]'
    and jsonb_array_length(r -> 'amac_atlanan') = 3, format('#300 KK2 sayılar: %s', r);
  -- Yeniden yükleme: plan dosyası kaynaktır; amaçsız yüklenirse gezinin amaçları boşalır.
  r := public.icerik_gezi_taslak_yukle(pg_temp.icerik_ornek('hat-amac'), true);
  assert (select amaclar from public.geziler where slug = 'hat-amac') = '{}' and r -> 'amaclar' = '[]', format('#300 KK2 yeniden: %s', r);
end $$;
select public.icerik_gezi_taslak_sil('hat-amac');
delete from public.yerler where place_id like 'ChIJ-amac-%';

-- #174 KK8 Seyahat silme: yalnız sahip siler (trips_delete = is_owner). Üye ve dışarıdan birinin silmesi RLS ile süzülür
-- (hata yok, 0 satır); sahip silince bağlı satırlar (günler, mekanlar, duraklar, üyeler, değişiklikler, oylar, puanlar) kalmaz.
reset role;
\set SS '''aaaaaaaa-1740-0000-0000-000000000001'''
\set SU '''aaaaaaaa-1740-0000-0000-000000000002'''
\set SN '''aaaaaaaa-1740-0000-0000-000000000003'''
insert into auth.users (id, is_anonymous) values (:SS, false), (:SU, false), (:SN, false);
insert into public.profiles (id, name, username) values (:SS, 'Sahip', 'sahip174'), (:SU, 'Uye', 'uye174'), (:SN, 'Disari', 'disari174');
set role authenticated;
select pg_temp.as_user(:SS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:SS, 'ChIJ-silinecek', 'Silinecek', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-11-02', '2026-11-03');
reset role;
select id as sil_trip, invite_token as sil_token from public.trips where owner_id = :SS \gset
select set_config('test.sil_trip', :'sil_trip', false);
select set_config('test.sil_token', :'sil_token', false);
set role authenticated;
select pg_temp.as_user(:SU);
select public.join_trip(:'sil_token', 'Uye');
select pg_temp.as_user(:SS);
insert into public.places (trip_id, place_id, primary_type, lat, lng, default_minutes, added_by)
  values (:'sil_trip', 'ChIJ-silinecek-yer1', 'museum', 39.77, 30.52, 60, :SS);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
  select d.trip_id, d.id, p.id, 'a0', 60 from public.days d join public.places p on p.trip_id = d.trip_id
  where d.trip_id = :'sil_trip' and d.index = 1;
select pg_temp.as_user(:SU);
insert into public.oylar (seyahat_id, mekan) select trip_id, id from public.places where trip_id = :'sil_trip';
insert into public.stop_ratings (trip_id, place_ref, stars) select trip_id, id, 5 from public.places where trip_id = :'sil_trip';
do $$
declare n integer;
begin
  delete from public.trips where id = current_setting('test.sil_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, 'üye seyahati silemez';
  assert exists (select 1 from public.trips where id = current_setting('test.sil_trip')::uuid), 'üye için seyahat yerinde';
end $$;
select pg_temp.as_user(:SN);
do $$
declare n integer;
begin
  delete from public.trips where id = current_setting('test.sil_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, 'dışarıdan biri seyahati silemez';
end $$;
reset role;
do $$
declare t uuid := current_setting('test.sil_trip')::uuid;
begin
  assert exists (select 1 from public.trips where id = t), 'yetkisiz silmelerden sonra seyahat duruyor';
  assert (select count(*) from public.members where trip_id = t) = 2, 'sahip + üye';
  assert exists (select 1 from public.days where trip_id = t) and exists (select 1 from public.stops where trip_id = t)
    and exists (select 1 from public.changes where trip_id = t) and exists (select 1 from public.oylar where seyahat_id = t)
    and exists (select 1 from public.stop_ratings where trip_id = t), 'bağlı satırlar silmeden önce var';
end $$;
set role authenticated;
select pg_temp.as_user(:SS);
do $$
declare n integer;
begin
  delete from public.trips where id = current_setting('test.sil_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 1, 'sahip seyahati siler';
end $$;
reset role;
do $$
declare t uuid := current_setting('test.sil_trip')::uuid;
begin
  assert not exists (select 1 from public.trips where id = t), 'seyahat silindi';
  assert not exists (select 1 from public.days where trip_id = t), 'günler kalmaz';
  assert not exists (select 1 from public.places where trip_id = t), 'mekanlar kalmaz';
  assert not exists (select 1 from public.stops where trip_id = t), 'duraklar kalmaz';
  assert not exists (select 1 from public.members where trip_id = t), 'üyelikler kalmaz';
  assert not exists (select 1 from public.changes where trip_id = t), 'değişiklikler kalmaz';
  assert not exists (select 1 from public.oylar where seyahat_id = t), 'oylar kalmaz';
  assert not exists (select 1 from public.stop_ratings where trip_id = t), 'puanlar kalmaz';
  assert not exists (select 1 from public.stays where trip_id = t), 'konaklamalar kalmaz';
  assert exists (select 1 from auth.users where id = 'aaaaaaaa-1740-0000-0000-000000000002'), 'üyenin hesabı durur';
end $$;
-- KK6: silinmiş seyahatin davet linki özet döndürmez (uygulama "Bu seyahat artık yok" gösterir), katılım P0002.
set role anon;
do $$ begin assert public.davet_ozeti(current_setting('test.sil_token', true)) is null, 'silinmiş seyahatin daveti özetsiz'; end $$;
reset role;

-- #181 KK4 Tarihleri değiştir: üye çağırır, günler kayar; uzayınca sona gün eklenir (son günün oteliyle), kısalınca sondaki
-- günler ve durakları kalkar (mekan listede kalır). Dışarıdan biri çağıramaz; ters aralık reddedilir.
reset role;
\set TS '''aaaaaaaa-1810-0000-0000-000000000001'''
\set TU '''aaaaaaaa-1810-0000-0000-000000000002'''
\set TN '''aaaaaaaa-1810-0000-0000-000000000003'''
insert into auth.users (id, is_anonymous) values (:TS, false), (:TU, false), (:TN, false);
insert into public.profiles (id, name, username) values (:TS, 'Sahip', 'sahip181'), (:TU, 'Uye', 'uye181'), (:TN, 'Disari', 'disari181');
set role authenticated;
select pg_temp.as_user(:TS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:TS, 'ChIJ-tarih181', 'Tarihli', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-11-10', '2026-11-12');
reset role;
select id as tarih_trip, invite_token as tarih_token from public.trips where owner_id = :TS \gset
select set_config('test.tarih_trip', :'tarih_trip', false);
set role authenticated;
select pg_temp.as_user(:TU);
select public.join_trip(:'tarih_token', 'Uye');
select pg_temp.as_user(:TS);
insert into public.stays (trip_id, place_id, lat, lng, label, created_by) values (:'tarih_trip', 'ChIJ-otel181', 39.77, 30.52, 'Otel', :TS);
update public.days set start_stay_id = (select id from public.stays where trip_id = :'tarih_trip'), end_stay_id = (select id from public.stays where trip_id = :'tarih_trip')
  where trip_id = :'tarih_trip' and index = 3;
insert into public.places (trip_id, place_id, primary_type, lat, lng, added_by) values (:'tarih_trip', 'ChIJ-son-gun-181', 'museum', 39.77, 30.52, :TS);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
  select d.trip_id, d.id, p.id, 'a0', 45 from public.days d join public.places p on p.trip_id = d.trip_id
  where d.trip_id = :'tarih_trip' and d.index = 3;
-- Dışarıdan biri ve ters aralık.
select pg_temp.as_user(:TN);
select pg_temp.hata_bekle(format('select public.seyahat_tarihlerini_degistir(%L, %L, %L)', current_setting('test.tarih_trip'), '2026-11-11', '2026-11-13'), '42501');
select pg_temp.as_user(:TU);
select pg_temp.hata_bekle(format('select public.seyahat_tarihlerini_degistir(%L, %L, %L)', current_setting('test.tarih_trip'), '2026-11-13', '2026-11-11'), '22023');
-- Üye uzatır ve kaydırır: 3 gün → 5 gün, bir gün ileri.
do $$
declare t uuid := current_setting('test.tarih_trip')::uuid;
begin
  assert public.seyahat_tarihlerini_degistir(t, '2026-11-11', '2026-11-15') = 5, 'yeni gün sayısı';
  assert (select start_date from public.trips where id = t) = '2026-11-11' and (select end_date from public.trips where id = t) = '2026-11-15', 'seyahat tarihleri';
  assert (select count(*) from public.days where trip_id = t) = 5, '5 gün';
  assert not exists (select 1 from public.days where trip_id = t and date <> '2026-11-11'::date + (index - 1)), 'günler sırayla tarihlendi';
  assert (select count(*) from public.days d join public.stays s on s.id = d.start_stay_id and s.id = d.end_stay_id where d.trip_id = t and d.index in (4, 5)) = 2,
    'yeni günler son günün oteliyle';
  assert (select count(*) from public.stops where trip_id = t) = 1, 'durak yerinde';
end $$;
-- Kısaltır: 5 gün → 2 gün; 3. gündeki durak kalkar, mekan listede kalır.
do $$
declare t uuid := current_setting('test.tarih_trip')::uuid;
begin
  assert public.seyahat_tarihlerini_degistir(t, '2026-11-11', '2026-11-12') = 2, 'kısalan gün sayısı';
  assert (select count(*) from public.days where trip_id = t) = 2, '2 gün';
  assert not exists (select 1 from public.stops where trip_id = t), 'silinen günün durağı kalktı';
  assert exists (select 1 from public.places where trip_id = t and place_id = 'ChIJ-son-gun-181'), 'mekan listede kalır';
end $$;
reset role;

-- #183 Harcamalar: üye okur/ekler; ekleyen ya da sahip düzenler/siler; paylar toplamı = harcama (₺) ve yalnız harcama_kaydet'le
-- yazılır; doğrudan güncelleme akışa düşer; ödeşmeyi iki taraf işaretler/siler (ayrılan üyeyle de; açık borcu aşmadan); IBAN
-- yalnız borçlu karşı tarafa görünür; fiş kovası yalnız üyelere (silme: yükleyen ya da sahip); Geri al (ekleme · silme · düzenleme).
reset role;
\set HS '''aaaaaaaa-1830-0000-0000-000000000001'''
\set HU '''aaaaaaaa-1830-0000-0000-000000000002'''
\set HV '''aaaaaaaa-1830-0000-0000-000000000003'''
\set HN '''aaaaaaaa-1830-0000-0000-000000000004'''
insert into auth.users (id, is_anonymous) values (:HS, false), (:HU, false), (:HV, false), (:HN, false);
insert into public.profiles (id, name, username) values (:HS, 'Ece', 'ece183'), (:HU, 'Ayse', 'ayse183'), (:HV, 'Mert', 'mert183'), (:HN, 'Disari', 'disari183');
set role authenticated;
select pg_temp.as_user(:HS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:HS, 'ChIJ-harcama183', 'Harcamali', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-11-20', '2026-11-22');
reset role;
select id as h_trip, invite_token as h_token from public.trips where owner_id = :HS \gset
select set_config('test.h_trip', :'h_trip', false);
set role authenticated;
select pg_temp.as_user(:HU);
select public.join_trip(:'h_token', 'Ayşe');
select pg_temp.as_user(:HV);
select public.join_trip(:'h_token', 'Mert');
select pg_temp.as_user(:HS);
insert into public.places (trip_id, place_id, primary_type, lat, lng, added_by) values (:'h_trip', 'ChIJ-cibörek-183', 'restaurant', 39.77, 30.52, :HS);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
  select d.trip_id, d.id, p.id, 'a0', 60 from public.days d join public.places p on p.trip_id = d.trip_id
  where d.trip_id = :'h_trip' and d.index = 1;
reset role;
select id as h_stop from public.stops where trip_id = :'h_trip' \gset
select set_config('test.h_stop', :'h_stop', false);
select set_config('test.diger_stop', (select id::text from public.stops where trip_id <> :'h_trip' limit 1), false);
do $$ begin assert current_setting('test.diger_stop') <> '', 'başka seyahatte durak var'; end $$;
set role authenticated;

-- Ayşe 100 ₺'yi üçe böler (yuvarlama farkı ödeyene) ve durağa bağlar.
select pg_temp.as_user(:HU);
select public.harcama_kaydet(:'h_trip', null, '  Çibörek öğle yemeği ', 10000, 'TRY', 10000, 'yemek', :HU, :'h_stop', null,
  jsonb_build_array(jsonb_build_object('user_id', :HU, 'pay_kurus', 3334), jsonb_build_object('user_id', :HS, 'pay_kurus', 3333),
                    jsonb_build_object('user_id', :HV, 'pay_kurus', 3333))) as h1 \gset
select set_config('test.h1', :'h1', false);
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert (select aciklama from public.harcamalar where id = h) = 'Çibörek öğle yemeği', 'açıklama kırpılır';
  assert (select olusturan from public.harcamalar where id = h) = auth.uid(), 'oluşturan çağıran';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = h) = 10000, 'paylar toplamı';
  assert exists (select 1 from public.changes where entity = 'harcamalar' and entity_id = h::text and old is null), 'ekleme akışa düştü';
end $$;
-- Toplam tutmayan paylar, üye olmayan ödeyen / pay sahibi, başka seyahatin durağı, boş bölüşüm reddedilir.
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000002", "pay_kurus": 9000}]'), '23514');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000004',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000002", "pay_kurus": 10000}]'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000004", "pay_kurus": 10000}]'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, %L, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000002',
  current_setting('test.diger_stop'),
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000002", "pay_kurus": 10000}]'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000002', '[]'), '22023');
-- TRY'de ₺ karşılığı tutara eşit olmalı; dövizde kurla çevrilmiş tutar.
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 12000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000002", "pay_kurus": 12000}]'), '23514');
select public.harcama_kaydet(:'h_trip', null, 'Müze', 2000, 'EUR', 72000, 'bilet', :HU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :HU, 'pay_kurus', 36000), jsonb_build_object('user_id', :HV, 'pay_kurus', 36000))) as h2 \gset
select set_config('test.h2', :'h2', false);

-- Dışarıdan biri göremez ve yazamaz.
select pg_temp.as_user(:HN);
do $$
begin
  assert (select count(*) from public.harcamalar where trip_id = current_setting('test.h_trip')::uuid) = 0, 'üye olmayan harcamayı göremez';
  assert (select count(*) from public.harcama_paylari where trip_id = current_setting('test.h_trip')::uuid) = 0, 'üye olmayan payı göremez';
end $$;
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000004',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000004", "pay_kurus": 10000}]'), '42501');
select pg_temp.hata_bekle(format('insert into public.harcamalar (trip_id, tutar_kurus, tl_kurus, odeyen_id) values (%L, 100, 100, %L)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000004'), '42501');

-- Mert (üye, ekleyen değil, sahip değil) Ayşe'nin harcamasını silemez, düzenleyemez, payına dokunamaz.
select pg_temp.as_user(:HV);
delete from public.harcamalar where id = :'h1';
select pg_temp.hata_bekle(format('update public.harcama_paylari set pay_kurus = 0 where harcama_id = %L', current_setting('test.h1')), '42501');
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert exists (select 1 from public.harcamalar where id = h), 'üye başkasının harcamasını silemez';
  assert (select pay_kurus from public.harcama_paylari where harcama_id = h and user_id = auth.uid()) = 3333, 'üye başkasının payını değiştiremez';
end $$;
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, %L, %L, 10000, %L, 10000, %L, %L, null, null, %L)',
  current_setting('test.h_trip'), current_setting('test.h1'), 'x', 'TRY', 'yemek', 'aaaaaaaa-1830-0000-0000-000000000003',
  '[{"user_id": "aaaaaaaa-1830-0000-0000-000000000003", "pay_kurus": 10000}]'), '42501');
select pg_temp.hata_bekle(format('delete from public.harcama_paylari where harcama_id = %L; insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus) values (%L, %L, %L, 0)',
  current_setting('test.h1'), current_setting('test.h1'), current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000001'), '42501');
-- Geri al da aynı kural: Mert, Ayşe'nin eklemesini geri alamaz.
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select id from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.h1') and old is null)), '42501');

-- Ekleyen bile payları doğrudan yazamaz (toplamı koruyarak kişiler arasında kaydırma da yok): yalnız harcama_kaydet.
select pg_temp.as_user(:HU);
select pg_temp.hata_bekle(format('update public.harcama_paylari set pay_kurus = pay_kurus where harcama_id = %L', current_setting('test.h1')), '42501');
select pg_temp.hata_bekle(format('delete from public.harcama_paylari where harcama_id = %L', current_setting('test.h1')), '42501');
-- Doğrudan güncelleme (PATCH) akışa düşer: updated_at ilerler, değişen alan kaydedilir; fiş başka klasörden olamaz.
update public.harcamalar set kategori = 'bilet' where id = :'h1';
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert exists (select 1 from public.changes where entity = 'harcamalar' and entity_id = h::text and field = 'kategori' and new = '"bilet"'), 'doğrudan güncelleme akışa düştü';
end $$;
select pg_temp.hata_bekle(format('update public.harcamalar set fis_yolu = %L where id = %L', 'baska/fis.jpg', current_setting('test.h1')), '23514');

-- Sahip düzenler: 120 ₺, Mert hariç ikiye; değişmeyen pay yeniden yazılmaz, Mert'in payı silinir.
select pg_temp.as_user(:HS);
select public.harcama_kaydet(:'h_trip', :'h1', 'Çibörek', 12000, 'TRY', 12000, 'yemek', :HU, :'h_stop', null,
  jsonb_build_array(jsonb_build_object('user_id', :HU, 'pay_kurus', 6000), jsonb_build_object('user_id', :HS, 'pay_kurus', 6000),
                    jsonb_build_object('user_id', :HV, 'pay_kurus', 0)));
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert (select tl_kurus from public.harcamalar where id = h) = 12000, 'sahip düzenledi';
  assert (select count(*) from public.harcama_paylari where harcama_id = h) = 2, 'sıfır pay yazılmaz, eski pay silinir';
  assert (select olusturan from public.harcamalar where id = h) = 'aaaaaaaa-1830-0000-0000-000000000002', 'oluşturan değişmez';
end $$;
-- Sahip düzenlemesini geri alır: tutar, açıklama ve üç pay eski haline döner.
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.h1') and field = 'tl_kurus'));
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert (select tl_kurus from public.harcamalar where id = h) = 10000, 'tutar geri döndü';
  assert (select aciklama from public.harcamalar where id = h) = 'Çibörek öğle yemeği', 'açıklama geri döndü';
  assert (select count(*) from public.harcama_paylari where harcama_id = h) = 3, 'üç pay geri döndü';
  assert (select pay_kurus from public.harcama_paylari where harcama_id = h and user_id = 'aaaaaaaa-1830-0000-0000-000000000002') = 3334, 'yuvarlama payı geri döndü';
end $$;

-- Ekleyen siler; silme geri alınınca harcama payları ile geri gelir; ekleme geri alınınca harcama kalkar.
select pg_temp.as_user(:HU);
delete from public.harcamalar where id = :'h1';
do $$ begin assert not exists (select 1 from public.harcamalar where id = current_setting('test.h1')::uuid), 'ekleyen siler'; end $$;
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.h1') and new is null and field is null));
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert (select stop_id from public.harcamalar where id = h) = current_setting('test.h_stop')::uuid, 'silme geri alındı (durak bağıyla)';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = h) = 10000, 'paylar geri geldi';
end $$;
select public.degisikligi_geri_al((select id from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.h2') and old is null));
do $$ begin assert not exists (select 1 from public.harcamalar where id = current_setting('test.h2')::uuid), 'ekleme geri alındı'; end $$;
-- Durak silinince bağ boşalır, harcama kalır; bu boşalma akışa düşmez.
select pg_temp.as_user(:HS);
delete from public.stops where id = :'h_stop';
do $$
declare h uuid := current_setting('test.h1')::uuid;
begin
  assert (select stop_id from public.harcamalar where id = h) is null, 'durak silinince bağ boşaldı';
  assert not exists (select 1 from public.changes where entity = 'harcamalar' and entity_id = h::text and field = 'stop_id'), 'FK boşalması akışa düşmez';
end $$;

-- Ödeşme: iki taraftan biri işaretler/siler; üçüncü kişi işaretleyemez/silemez; kendine ödeşme, dışarıdan taraf ve açık borcu
-- aşan tutar yok.
select pg_temp.as_user(:HV);
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 1)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000003', 'aaaaaaaa-1830-0000-0000-000000000003'), '23514');
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 1)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000003', 'aaaaaaaa-1830-0000-0000-000000000004'), '22023');
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 3334)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000003', 'aaaaaaaa-1830-0000-0000-000000000002'), '22023');
insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (:'h_trip', :HV, :HU, 3333);
select pg_temp.as_user(:HS);
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 1)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000003', 'aaaaaaaa-1830-0000-0000-000000000002'), '42501');
delete from public.odesmeler where trip_id = :'h_trip';
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select id from public.changes where entity = 'odesmeler' and trip_id = current_setting('test.h_trip')::uuid and old is null)), '42501');
select pg_temp.hata_bekle($$update public.odesmeler set tl_kurus = 1$$, '42501');
do $$ begin assert (select count(*) from public.odesmeler where trip_id = current_setting('test.h_trip')::uuid) = 1, 'üçüncü kişi silemez'; end $$;
select pg_temp.as_user(:HU);
delete from public.odesmeler where trip_id = :'h_trip';
do $$ begin assert not exists (select 1 from public.odesmeler where trip_id = current_setting('test.h_trip')::uuid), 'alan kişi siler'; end $$;
select public.degisikligi_geri_al((select id from public.changes where entity = 'odesmeler' and trip_id = current_setting('test.h_trip')::uuid and new is null));
do $$ begin assert (select tl_kurus from public.odesmeler where trip_id = current_setting('test.h_trip')::uuid) = 3333, 'ödeşme silmesi geri alındı'; end $$;

-- IBAN: sahibi yazar; yalnız ona borcu olan seyahat arkadaşı görür (Ece −33,33; Mert ödeşti, 0); dışarıdan biri göremez,
-- değiştiremez; biçim denetlenir.
insert into public.odeme_bilgileri (iban) values ('TR330006100519786457841326');
select pg_temp.hata_bekle($$insert into public.odeme_bilgileri (iban) values ('TR33 0006') on conflict (user_id) do update set iban = excluded.iban$$, '23514');
select pg_temp.as_user(:HS);
do $$ begin assert (select iban from public.odeme_bilgileri where user_id = 'aaaaaaaa-1830-0000-0000-000000000002') = 'TR330006100519786457841326', 'borçlu karşı taraf IBAN görür'; end $$;
select pg_temp.as_user(:HV);
do $$ begin assert not exists (select 1 from public.odeme_bilgileri where user_id = 'aaaaaaaa-1830-0000-0000-000000000002'), 'borcu olmayan arkadaş IBAN göremez'; end $$;
select pg_temp.as_user(:HN);
update public.odeme_bilgileri set iban = 'TR000000000000000000000000';
do $$ begin assert not exists (select 1 from public.odeme_bilgileri where user_id = 'aaaaaaaa-1830-0000-0000-000000000002'), 'dışarıdan biri IBAN göremez'; end $$;
select pg_temp.hata_bekle($$insert into public.odeme_bilgileri (user_id, iban) values ('aaaaaaaa-1830-0000-0000-000000000002', 'TR000000000000000000000000')$$, '42501');

-- Fiş kovası: üye yükler ve görür; dışarıdan biri göremez, yükleyemez; klasörü seyahat olmayan yol reddedilir; silme yalnız
-- yükleyen ya da seyahatin sahibi.
select pg_temp.as_user(:HU);
select format('insert into storage.objects (bucket_id, name, owner_id) values (%L, %L, %L)', 'fisler', current_setting('test.h_trip') || '/fis1.jpg', 'aaaaaaaa-1830-0000-0000-000000000002') as fis_ekle \gset
:fis_ekle;
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('fisler', 'baska/fis.jpg')$$, '42501');
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('fisler', 'fis.jpg')$$, '42501');
select pg_temp.as_user(:HV);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'fisler') = 1, 'üye fişi görür'; end $$;
select pg_temp.as_user(:HN);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'fisler') = 0, 'dışarıdan biri fişi göremez'; end $$;
select pg_temp.hata_bekle(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'fisler', current_setting('test.h_trip') || '/fis2.jpg'), '42501');
select pg_temp.as_user(:HV);
delete from storage.objects where bucket_id = 'fisler';
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'fisler') = 1, 'yüklemeyen üye fişi silemez'; end $$;
select pg_temp.as_user(:HU);
delete from storage.objects where bucket_id = 'fisler';
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'fisler') = 0, 'yükleyen fişi siler'; end $$;

-- Ayrılan üyeyle kalan borç kapanır: Mert 30 ₺ borçluyken seyahatten ayrılır, Ayşe "Ödendi işaretle"; fazlası reddedilir.
select pg_temp.as_user(:HU);
select public.harcama_kaydet(:'h_trip', null, 'Taksi', 6000, 'TRY', 6000, 'ulasim', :HU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :HU, 'pay_kurus', 3000), jsonb_build_object('user_id', :HV, 'pay_kurus', 3000)));
select pg_temp.as_user(:HV);
delete from public.members where trip_id = :'h_trip' and user_id = auth.uid();
select pg_temp.as_user(:HU);
insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (:'h_trip', :HV, :HU, 3000);
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 1)',
  current_setting('test.h_trip'), 'aaaaaaaa-1830-0000-0000-000000000003', 'aaaaaaaa-1830-0000-0000-000000000002'), '22023');
do $$ begin assert public.seyahat_net(current_setting('test.h_trip')::uuid, 'aaaaaaaa-1830-0000-0000-000000000003') = 0, 'ayrılan üyenin borcu kapandı'; end $$;

-- #247: seyahat_net / seyahat_hesabinda yalnız üyeye. Üye olmayan kayıtlı kullanıcı ve misafir (anonim) seyahat kimliğini bilse de
-- bakiye (null) ya da "hesapta" (false) alamaz; üye doğru değeri alır (tablolardan doğrudan hesaplanan değerle aynı).
reset role;
\set HM '''aaaaaaaa-1830-0000-0000-000000000005'''
insert into auth.users (id, is_anonymous) values (:HM, true);
select (coalesce((select sum(tl_kurus) from public.harcamalar where trip_id = :'h_trip' and odeyen_id = :HU), 0)
      - coalesce((select sum(pay_kurus) from public.harcama_paylari where trip_id = :'h_trip' and user_id = :HU), 0)
      + coalesce((select sum(tl_kurus) from public.odesmeler where trip_id = :'h_trip' and kimden = :HU), 0)
      - coalesce((select sum(tl_kurus) from public.odesmeler where trip_id = :'h_trip' and kime = :HU), 0))::text as hu_net \gset
select set_config('test.hu_net', :'hu_net', false);
do $$ begin assert current_setting('test.hu_net')::bigint <> 0, 'ön koşul: Ayşe''nin bakiyesi sıfır değil'; end $$;
set role authenticated;
select pg_temp.as_user(:HN);
do $$
declare t uuid := current_setting('test.h_trip')::uuid;
begin
  assert not public.is_member(t), 'ön koşul: HN üye değil';
  assert public.seyahat_net(t, 'aaaaaaaa-1830-0000-0000-000000000002') is null, '#247: üye olmayan kayıtlı kullanıcı bakiye alamaz';
  assert not public.seyahat_hesabinda(t, 'aaaaaaaa-1830-0000-0000-000000000002'), '#247: üye olmayan kayıtlı kullanıcı true alamaz';
end $$;
select pg_temp.as_user(:HM, true);
do $$
declare t uuid := current_setting('test.h_trip')::uuid;
begin
  assert public.is_anonymous() and not public.is_member(t), 'ön koşul: HM üye olmayan misafir';
  assert public.seyahat_net(t, 'aaaaaaaa-1830-0000-0000-000000000002') is null, '#247: misafir bakiye alamaz';
  assert not public.seyahat_hesabinda(t, 'aaaaaaaa-1830-0000-0000-000000000002'), '#247: misafir true alamaz';
end $$;
select pg_temp.as_user(:HU);
do $$
declare t uuid := current_setting('test.h_trip')::uuid;
begin
  assert public.seyahat_net(t, 'aaaaaaaa-1830-0000-0000-000000000002') = current_setting('test.hu_net')::bigint, '#247: üye doğru bakiyeyi alır';
  assert public.seyahat_hesabinda(t, 'aaaaaaaa-1830-0000-0000-000000000002'), '#247: üye hesapta olanı görür';
  assert public.seyahat_hesabinda(t, 'aaaaaaaa-1830-0000-0000-000000000003'), '#247: ayrılan üye hâlâ hesapta';
  assert not public.seyahat_hesabinda(t, 'aaaaaaaa-1830-0000-0000-000000000004'), '#247: hesapta olmayan false';
end $$;

-- Seyahat silinince harcama, pay ve ödeşmeler gider (ertelenmiş toplam denetimi engel olmaz).
select pg_temp.as_user(:HS);
delete from public.trips where id = :'h_trip';
reset role;
do $$
begin
  assert not exists (select 1 from public.harcamalar where trip_id = current_setting('test.h_trip')::uuid), 'harcamalar gitti';
  assert not exists (select 1 from public.harcama_paylari where trip_id = current_setting('test.h_trip')::uuid), 'paylar gitti';
  assert not exists (select 1 from public.odesmeler where trip_id = current_setting('test.h_trip')::uuid), 'ödeşmeler gitti';
end $$;

-- #184 Sohbet: yalnız üyeler okur/yazar; kişi yalnız kendi mesajını (yumuşak) siler, içerik temizlenir; oylama 2–4 seçenek, oy
-- tekil ve değiştirilebilir, kapanınca oy yok, başka oylamanın seçeneği reddedilir; okunmamış sayısı; fotoğraf kovası.
-- Saatler sunucunun (created_at / silindi_at / son_okunan_at istemciden yazılamaz); oylama ve okuma yalnız RPC'yle yazılır.
reset role;
\set SS '''aaaaaaaa-1840-0000-0000-000000000001'''
\set SU '''aaaaaaaa-1840-0000-0000-000000000002'''
\set SN '''aaaaaaaa-1840-0000-0000-000000000003'''
insert into auth.users (id, is_anonymous) values (:SS, false), (:SU, false), (:SN, false);
insert into public.profiles (id, name, username) values (:SS, 'Ece', 'ece184'), (:SU, 'Ayse', 'ayse184'), (:SN, 'Disari', 'disari184');
set role authenticated;
select pg_temp.as_user(:SS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:SS, 'ChIJ-sohbet184', 'Sohbetli', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-11-25', '2026-11-26');
reset role;
select id as s_trip, invite_token as s_token from public.trips where owner_id = :SS \gset
select set_config('test.s_trip', :'s_trip', false);
set role authenticated;
select pg_temp.as_user(:SU);
select public.join_trip(:'s_token', 'Ayşe');

-- Ece yazar; Ayşe okur ve okunmamış 1 görür; okuyunca 0. İstemcinin yazdığı ileri tarih ve silindi_at yok sayılır (yoksa
-- 2100 tarihli mesaj rozeti kalıcı 1 yapardı).
select pg_temp.as_user(:SS);
insert into public.mesajlar (trip_id, tur, metin, created_at, silindi_at) values (:'s_trip', 'metin', 'Cuma akşamı Odunpazarı''nda kalalım', '2100-01-01', now());
do $$
declare m public.mesajlar;
begin
  select * into m from public.mesajlar where trip_id = current_setting('test.s_trip')::uuid;
  assert m.created_at <= now() and m.silindi_at is null and m.metin <> '', 'mesaj saati sunucunun, silinmiş doğmaz';
end $$;
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, metin) values (%L, %L, %L)', current_setting('test.s_trip'), 'metin', '   '), '23514');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur) values (%L, %L)', current_setting('test.s_trip'), 'mekan'), '23514');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, user_id, tur, metin) values (%L, null, %L, %L)', current_setting('test.s_trip'), 'metin', 'sistem gibi'), '42501');
select pg_temp.as_user(:SU);
do $$
declare t uuid := current_setting('test.s_trip')::uuid;
begin
  assert (select count(*) from public.mesajlar where trip_id = t) = 1, 'üye mesajı okur';
  assert public.sohbet_okunmamis(t) = 1, 'okunmamış 1';
  perform public.sohbet_okundu(t);
  assert public.sohbet_okunmamis(t) = 0, 'okuyunca 0';
  assert (select son_okunan_at from public.mesaj_okuma where trip_id = t and user_id = auth.uid()) <= now(), 'okuma anı sunucu saati';
end $$;
-- Okuma anı doğrudan yazılamaz (sahte "okundu" yok); yalnız sohbet_okundu.
select pg_temp.hata_bekle(format('insert into public.mesaj_okuma (trip_id, son_okunan_at) values (%L, %L)', current_setting('test.s_trip'), '2100-01-01'), '42501');
select pg_temp.hata_bekle(format('update public.mesaj_okuma set son_okunan_at = %L where trip_id = %L', '2100-01-01', current_setting('test.s_trip')), '42501');
select pg_temp.hata_bekle(format('delete from public.mesaj_okuma where trip_id = %L', current_setting('test.s_trip')), '42501');
-- Ayşe, Ece'nin mesajını silemez ve içeriğini değiştiremez.
update public.mesajlar set silindi_at = now() where trip_id = :'s_trip';
select pg_temp.hata_bekle(format('update public.mesajlar set metin = %L where trip_id = %L', 'değişti', current_setting('test.s_trip')), '42501');
do $$ begin assert (select silindi_at from public.mesajlar where trip_id = current_setting('test.s_trip')::uuid) is null, 'başkasının mesajı silinmez'; end $$;

-- Dışarıdan biri okuyamaz, yazamaz, okunmamışı sıfır.
select pg_temp.as_user(:SN);
do $$
begin
  assert (select count(*) from public.mesajlar where trip_id = current_setting('test.s_trip')::uuid) = 0, 'üye olmayan okuyamaz';
  assert public.sohbet_okunmamis(current_setting('test.s_trip')::uuid) = 0, 'üye olmayana sayı yok';
end $$;
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, metin) values (%L, %L, %L)', current_setting('test.s_trip'), 'metin', 'selam'), '42501');
select pg_temp.hata_bekle(format('select public.oylama_olustur(%L, %L, %L, null)', current_setting('test.s_trip'), 'Ne yiyelim?', '[{"metin":"Çibörek"},{"metin":"Balık"}]'), '42501');
select pg_temp.hata_bekle(format('select public.sohbet_okundu(%L)', current_setting('test.s_trip')), '42501');

-- Ece kendi mesajını siler: içerik temizlenir, silme anı sunucunun, geri alınamaz.
select pg_temp.as_user(:SS);
update public.mesajlar set silindi_at = '2000-01-01' where trip_id = :'s_trip';
do $$
declare m public.mesajlar;
begin
  select * into m from public.mesajlar where trip_id = current_setting('test.s_trip')::uuid;
  assert m.silindi_at is not null and m.metin = '', 'yumuşak silme içeriği temizler';
  assert m.silindi_at > now() - interval '1 minute', 'silme anı sunucu saati';
end $$;
select pg_temp.hata_bekle(format('update public.mesajlar set silindi_at = null where trip_id = %L', current_setting('test.s_trip')), '42501');

-- place_id Google biçiminde; fotoğraf yolu bu seyahatin klasöründe.
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, place_id) values (%L, %L, %L)', current_setting('test.s_trip'), 'mekan', 'ChIJ-cibörek'), '23514');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, place_id) values (%L, %L, %L)', current_setting('test.s_trip'), 'mekan', 'kisa'), '23514');
insert into public.mesajlar (trip_id, tur, place_id) values (:'s_trip', 'mekan', 'ChIJ-ciborek-hb1');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, foto_yolu) values (%L, %L, %L)', current_setting('test.s_trip'), 'foto', 'baska/foto.jpg'), '23514');

-- Oylama: 2–4 seçenek, kapanış ileride; mesaj da yazılır. Tablolara doğrudan yazım yok (seçeneksiz oylama, sonradan seçenek).
select pg_temp.hata_bekle(format('select public.oylama_olustur(%L, %L, %L, null)', current_setting('test.s_trip'), 'Tek?', '[{"metin":"Yalnız"}]'), '22023');
select pg_temp.hata_bekle(format('select public.oylama_olustur(%L, %L, %L, now() - interval ''1 hour'')', current_setting('test.s_trip'), 'Geçmiş?', '[{"metin":"A"},{"metin":"B"}]'), '22023');
select pg_temp.hata_bekle(format('select public.oylama_olustur(%L, %L, %L, null)', current_setting('test.s_trip'), 'Biçim?', '[{"metin":"A","place_id":"ChIJ-cibörek"},{"metin":"B"}]'), '23514');
select pg_temp.hata_bekle(format('insert into public.oylamalar (trip_id, soru) values (%L, %L)', current_setting('test.s_trip'), 'Seçeneksiz?'), '42501');
-- #248 KK2/KK4: mekan seçeneğinde metin boş olabilir (Google adı yazılmaz, ekranda canlı gelir); mekansız seçenekte boş metin reddedilir.
select pg_temp.hata_bekle(format('select public.oylama_olustur(%L, %L, %L, null)', current_setting('test.s_trip'), 'Boş?', '[{"metin":""},{"metin":"B"}]'), '23514');
select public.oylama_olustur(:'s_trip', 'Nereye?', '[{"metin":"","place_id":"ChIJ-ciborek-hb1"},{"metin":"Balık"}]'::jsonb, null) as s_bos_mesaj \gset
select set_config('test.s_bos_mesaj', :'s_bos_mesaj', false);
do $$
begin
  assert (select s.metin from public.oylama_secenekleri s join public.mesajlar m on m.oylama_id = s.oylama_id
          where m.id = current_setting('test.s_bos_mesaj')::uuid and s.sira = 1) is not distinct from '', 'mekan seçeneği boş metinle kabul';
end $$;
select public.oylama_olustur(:'s_trip', 'Çibörek mi, balık mı?', '[{"metin":"Çibörek · Hacı Baba","place_id":"ChIJ-ciborek-hb1"},{"metin":"Balık"}]'::jsonb, now() + interval '1 day', 'Cumartesi akşamı için:') as s_mesaj \gset
reset role;
select oylama_id as s_oylama from public.mesajlar where id = :'s_mesaj' \gset
select id as s_ciborek from public.oylama_secenekleri where oylama_id = :'s_oylama' and sira = 1 \gset
select id as s_balik from public.oylama_secenekleri where oylama_id = :'s_oylama' and sira = 2 \gset
select set_config('test.s_oylama', :'s_oylama', false), set_config('test.s_balik', :'s_balik', false);
set role authenticated;
select pg_temp.as_user(:SS);
do $$
begin
  assert (select count(*) from public.oylama_secenekleri where oylama_id = current_setting('test.s_oylama')::uuid) = 2, 'iki seçenek';
  assert (select olusturan from public.oylamalar where id = current_setting('test.s_oylama')::uuid) = auth.uid(), 'oylamayı açan';
  assert (select user_id from public.mesajlar where oylama_id = current_setting('test.s_oylama')::uuid) = auth.uid(), 'oylama mesajı açanın';
end $$;
select pg_temp.hata_bekle(format('insert into public.oylama_secenekleri (oylama_id, sira, metin) values (%L, 3, %L)', current_setting('test.s_oylama'), 'Sonradan'), '42501');

-- Oy tekil: ikinci oy aynı satırı günceller (oy değişir), çift satır olmaz; başkası adına oy yok.
insert into public.oylama_oylari (oylama_id, trip_id, secenek_id) values (:'s_oylama', :'s_trip', :'s_ciborek');
select pg_temp.hata_bekle(format('insert into public.oylama_oylari (oylama_id, trip_id, secenek_id) values (%L, %L, %L)',
  current_setting('test.s_oylama'), current_setting('test.s_trip'), current_setting('test.s_balik')), '23505');
-- Uygulamadaki gibi PostgREST upsert'i (tüm sütunlar SET'te).
insert into public.oylama_oylari (oylama_id, trip_id, secenek_id, user_id) values (:'s_oylama', :'s_trip', :'s_balik', :SS)
  on conflict (oylama_id, user_id) do update set oylama_id = excluded.oylama_id, trip_id = excluded.trip_id, secenek_id = excluded.secenek_id, user_id = excluded.user_id;
do $$
begin
  assert (select count(*) from public.oylama_oylari where oylama_id = current_setting('test.s_oylama')::uuid) = 1, 'kişi başına tek oy';
  assert (select secenek_id from public.oylama_oylari where oylama_id = current_setting('test.s_oylama')::uuid) = current_setting('test.s_balik')::uuid, 'oy değişti';
end $$;
select pg_temp.hata_bekle(format('insert into public.oylama_oylari (oylama_id, trip_id, secenek_id, user_id) values (%L, %L, %L, %L)',
  current_setting('test.s_oylama'), current_setting('test.s_trip'), current_setting('test.s_balik'), 'aaaaaaaa-1840-0000-0000-000000000002'), '42501');
select pg_temp.hata_bekle(format('delete from public.oylama_oylari where oylama_id = %L', current_setting('test.s_oylama')), '42501');
-- Başka oylamanın seçeneği reddedilir.
select public.oylama_olustur(:'s_trip', 'Kapanmış', '[{"metin":"A"},{"metin":"B"}]'::jsonb, now() + interval '1 hour') as s_mesaj2 \gset
reset role;
select oylama_id as s_oylama2 from public.mesajlar where id = :'s_mesaj2' \gset
select set_config('test.s_oylama2', :'s_oylama2', false);
set role authenticated;
select pg_temp.as_user(:SU);
select pg_temp.hata_bekle(format('insert into public.oylama_oylari (oylama_id, trip_id, secenek_id) values (%L, %L, %L)',
  current_setting('test.s_oylama2'), current_setting('test.s_trip'), current_setting('test.s_balik')), '23503');
-- Kapanışı geçmişe çek (oylama düzenlenemez; test için yönetici): kapanmış oylamaya oy yok.
reset role;
update public.oylamalar set kapanis_at = now() - interval '1 minute' where id = :'s_oylama2';
set role authenticated;
select pg_temp.as_user(:SU);
select pg_temp.hata_bekle(format('insert into public.oylama_oylari (oylama_id, trip_id, secenek_id) values (%L, %L, (select id from public.oylama_secenekleri where oylama_id = %L limit 1))',
  current_setting('test.s_oylama2'), current_setting('test.s_trip'), current_setting('test.s_oylama2')), '22023');
select pg_temp.hata_bekle(format('update public.oylamalar set soru = %L', 'değişti'), '42501');
-- Dışarıdan biri oy veremez, oyları göremez.
select pg_temp.as_user(:SN);
select pg_temp.hata_bekle(format('insert into public.oylama_oylari (oylama_id, trip_id, secenek_id) values (%L, %L, %L)',
  current_setting('test.s_oylama'), current_setting('test.s_trip'), current_setting('test.s_balik')), '22023');
do $$ begin assert (select count(*) from public.oylama_oylari where trip_id = current_setting('test.s_trip')::uuid) = 0, 'üye olmayan oyları göremez'; end $$;

-- Fotoğraf kovası: üye yükler; dışarıdan biri göremez, yükleyemez; mesaj silinince dosyayı yükleyen (ya da sahip) siler.
select pg_temp.as_user(:SU);
select format('insert into storage.objects (bucket_id, name, owner_id) values (%L, %L, %L)', 'sohbet', current_setting('test.s_trip') || '/foto1.jpg', 'aaaaaaaa-1840-0000-0000-000000000002') as sohbet_foto \gset
:sohbet_foto;
select pg_temp.as_user(:SN);
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'sohbet') = 0, 'dışarıdan biri sohbet fotoğrafını göremez'; end $$;
select pg_temp.hata_bekle(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'sohbet', current_setting('test.s_trip') || '/foto2.jpg'), '42501');
select pg_temp.as_user(:SU);
delete from storage.objects where bucket_id = 'sohbet';
do $$ begin assert (select count(*) from storage.objects where bucket_id = 'sohbet') = 0, 'yükleyen sohbet fotoğrafını siler'; end $$;
reset role;

-- #189 Keşfet kalitesi: eşikler ayarda (varsayılanlar migration'la); gizleme listesini yalnız admin okur / yazar; süzgeç ayarlarını
-- yalnız service_role okur (places-nearby).
do $$
begin
  assert (select (deger #>> '{turistik,yorum}')::int from public.yonetim_ayarlari where anahtar = 'kesfet_esikleri') = 50, 'Turistik en az 50 yorum';
  assert (select (deger #>> '{yemek,puan}')::numeric from public.yonetim_ayarlari where anahtar = 'kesfet_esikleri') = 3.8, 'Yemek en az 3,8';
  assert (select (deger #>> '{park,yorum}')::int from public.yonetim_ayarlari where anahtar = 'kesfet_esikleri') = 20, 'Park en az 20 yorum';
  assert (select (deger #>> '{sehir_yaricap_m}')::int from public.yonetim_ayarlari where anahtar = 'kesfet_esikleri') = 8000, '#189 Ek 2: şehir listesi 8 km';
end $$;
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$insert into public.kesfet_gizli (place_id, neden) values ('ChIJ-kuafor-duzce', 'kuaför')$$, '42501');
do $$ begin assert (select count(*) from public.kesfet_gizli) = 0, 'admin olmayan gizleme listesini görmez'; end $$;
select pg_temp.hata_bekle($$select public.kesfet_suzgec_ayarlari()$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.kesfet_gizli (place_id, neden) values ('ChIJ-kuafor-duzce', 'kuaför, Müze tipiyle');
select pg_temp.hata_bekle($$insert into public.kesfet_gizli (place_id) values ('kisa')$$, '23514');
do $$
begin
  assert (select ekleyen from public.kesfet_gizli where place_id = 'ChIJ-kuafor-duzce') = auth.uid(), 'ekleyen admin';
end $$;
select pg_temp.hata_bekle($$select public.kesfet_suzgec_ayarlari()$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.kesfet_gizli$$, '42501');
set role service_role;
do $$
declare a jsonb := public.kesfet_suzgec_ayarlari();
begin
  assert (a #>> '{esikler,turistik,puan}')::numeric = 3.8, 'service_role eşikleri okur';
  assert a -> 'gizli' = '["ChIJ-kuafor-duzce"]'::jsonb, 'service_role gizli listeyi okur';
end $$;
reset role;

-- #192 Önerilen gezi rotası önbelleği: yayınlı gezide herkes okur, yayınlanmamışta yalnız admin; yazma yalnız service_role; durak
-- değişince o günün bacakları silinir (süre değişikliği silmez); "Seyahatime al" bacakları fetched_at korunarak walk_cache'e
-- kopyalar (≤ 30 gün, üye, yayınlı gezi); günlük temizlik 30 günü aşanları siler.
reset role;
\set RU '''aaaaaaaa-1920-0000-0000-000000000001'''
\set RN '''aaaaaaaa-1920-0000-0000-000000000002'''
insert into auth.users (id, is_anonymous) values (:RU, false), (:RN, false);
insert into public.profiles (id, name, username) values (:RU, 'Rota', 'rota192'), (:RN, 'Disari', 'disari192');
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('19201920-0000-4000-8000-000000000001', 'Rotalı', 'rotali-192', 39.77, 30.52, true);
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('19201920-0000-4000-8000-000000000010', '19201920-0000-4000-8000-000000000001', 'Yayınlı rota', 'yayinli-rota-192', true),
  ('19201920-0000-4000-8000-000000000020', '19201920-0000-4000-8000-000000000001', 'Taslak rota', 'taslak-rota-192', false);
insert into public.gezi_gunleri (id, gezi_id, sira) values
  ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-000000000010', 1),
  ('19201920-0000-4000-8000-000000000021', '19201920-0000-4000-8000-000000000020', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, lat, lng) values
  ('19201920-0000-4000-8000-0000000000a1', '19201920-0000-4000-8000-000000000011', 1, 'A', 39.770, 30.520),
  ('19201920-0000-4000-8000-0000000000a2', '19201920-0000-4000-8000-000000000011', 2, 'B', 39.772, 30.523),
  ('19201920-0000-4000-8000-0000000000a3', '19201920-0000-4000-8000-000000000011', 3, 'C', 39.775, 30.526),
  ('19201920-0000-4000-8000-0000000000b1', '19201920-0000-4000-8000-000000000021', 1, 'T1', 39.770, 30.520),
  ('19201920-0000-4000-8000-0000000000b2', '19201920-0000-4000-8000-000000000021', 2, 'T2', 39.772, 30.523);
create function pg_temp.rota_doldur() returns void language sql as $$
  insert into public.gezi_rota_onbellek (gezi_gun_id, kimden_durak_id, kime_durak_id, mod, polyline, saniye, metre, fetched_at) values
    ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-0000000000a1', '19201920-0000-4000-8000-0000000000a2', 'WALK', 'abc', 300, 400, now() - interval '2 days'),
    ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-0000000000a2', '19201920-0000-4000-8000-0000000000a3', 'WALK', 'def', 360, 450, now() - interval '40 days'),
    ('19201920-0000-4000-8000-000000000021', '19201920-0000-4000-8000-0000000000b1', '19201920-0000-4000-8000-0000000000b2', 'WALK', 'ghi', 300, 400, now())
  on conflict do nothing;
$$;
set role service_role;
select pg_temp.rota_doldur();
set role anon;
do $$
begin
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011') = 2, 'anon yayınlı gezinin rotasını okur';
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 0, 'anon taslak gezinin rotasını göremez';
end $$;
set role authenticated;
select pg_temp.as_user(:RN);
do $$ begin assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 0, 'admin olmayan taslağı göremez'; end $$;
select pg_temp.hata_bekle($$insert into public.gezi_rota_onbellek (gezi_gun_id, kimden_durak_id, kime_durak_id, mod, polyline, saniye, metre) values ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-0000000000a1', '19201920-0000-4000-8000-0000000000a3', 'WALK', 'x', 1, 1)$$, '42501');
select pg_temp.hata_bekle($$delete from public.gezi_rota_onbellek$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 1, 'admin taslağın rotasını görür (BO önizleme)'; end $$;
reset role;

-- KK7: süre değişikliği silmez; sıra, yeni durak, silinen durak o günün bacaklarını siler (öbür güne dokunmaz).
update public.gezi_duraklari set sure_dk = 60, ad = 'A2' where id = '19201920-0000-4000-8000-0000000000a1';
do $$ begin assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011') = 2, 'süre / ad değişikliği bacakları silmez'; end $$;
update public.gezi_duraklari set sira = 9 where id = '19201920-0000-4000-8000-0000000000a3';
do $$
begin
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011') = 0, 'sıra değişince günün bacakları silinir';
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 1, 'öbür gün etkilenmez';
end $$;
update public.gezi_duraklari set sira = 3 where id = '19201920-0000-4000-8000-0000000000a3';
select pg_temp.rota_doldur();
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, lat, lng) values ('19201920-0000-4000-8000-0000000000a4', '19201920-0000-4000-8000-000000000011', 4, 'D', 39.778, 30.53);
do $$ begin assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011') = 0, 'yeni durak günün bacaklarını siler'; end $$;
select pg_temp.rota_doldur();
delete from public.gezi_duraklari where id = '19201920-0000-4000-8000-0000000000a4';
do $$ begin assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011') = 0, 'silinen durak günün bacaklarını siler'; end $$;
select pg_temp.rota_doldur();

-- KK5: Seyahatime al — üye kopyalar; 30 günü geçen bacak ve taslak gezinin bacağı kopyalanmaz; fetched_at korunur; walk_cache'teki
-- daha taze satır ezilmez; seyahatin listesinde olmayan place_id kabul edilmez; üye olmayan kopyalayamaz.
set role authenticated;
select pg_temp.as_user(:RU);
reset role; -- #263: kimlik istemciden seçilemez; sabit kimlikli kurulum superuser ile
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values ('19201920-0000-4000-8000-0000000000f1', :RU, 'ChIJ-rotali-192', 'Rotalı', 39.77, 30.52, 'Europe/Istanbul');
set role authenticated;
-- Listede A, C, T1, T2 var; B yok (önce).
insert into public.places (trip_id, place_id, lat, lng, added_by)
select '19201920-0000-4000-8000-0000000000f1', p, 39.77, 30.52, :RU from unnest(array['ChIJ-durak-Axxx', 'ChIJ-durak-Cxxx', 'ChIJ-durak-T1xx', 'ChIJ-durak-T2xx']) p;
do $$
begin
  -- A>B'nin B'si seyahatin listesinde değil → kopyalanmaz (üye yabancı bir kimlikle walk_cache'e bacak yazamaz).
  assert public.gezi_rotasini_seyahate_kopyala('19201920-0000-4000-8000-0000000000f1',
    '[{"durak_id":"19201920-0000-4000-8000-0000000000a1","place_id":"ChIJ-durak-Axxx"},{"durak_id":"19201920-0000-4000-8000-0000000000a2","place_id":"ChIJ-durak-Bxxx"}]') = 0,
    'listede olmayan place_id kopyalanmaz';
  assert not exists (select 1 from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and to_key = 'ChIJ-durak-Bxxx'), 'yabancı bacak yazılmadı';
end $$;
insert into public.places (trip_id, place_id, lat, lng, added_by) values ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-durak-Bxxx', 39.77, 30.52, :RU);
reset role;
insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, polyline, mode, fetched_at) values
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-durak-T1xx', 'ChIJ-durak-T2xx', 999, 999, 'taze', 'WALK', now() + interval '1 hour');
set role authenticated;
select pg_temp.as_user(:RU);
do $$
declare
  eslesme jsonb := '[{"durak_id":"19201920-0000-4000-8000-0000000000a1","place_id":"ChIJ-durak-Axxx"},{"durak_id":"19201920-0000-4000-8000-0000000000a2","place_id":"ChIJ-durak-Bxxx"},{"durak_id":"19201920-0000-4000-8000-0000000000a3","place_id":"ChIJ-durak-Cxxx"},{"durak_id":"19201920-0000-4000-8000-0000000000b1","place_id":"ChIJ-durak-T1xx"},{"durak_id":"19201920-0000-4000-8000-0000000000b2","place_id":"ChIJ-durak-T2xx"},{"durak_id":"x","place_id":"kisa"}]';
  n integer;
begin
  n := public.gezi_rotasini_seyahate_kopyala('19201920-0000-4000-8000-0000000000f1', eslesme);
  assert n = 1, 'yalnız taze ve yayınlı bacak kopyalanır: ' || n;
  assert (select seconds from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Axxx' and to_key = 'ChIJ-durak-Bxxx') = 300, 'bacak walk_cache''te';
  assert (select fetched_at from public.walk_cache where from_key = 'ChIJ-durak-Axxx' and to_key = 'ChIJ-durak-Bxxx') < now() - interval '1 day', 'fetched_at korunur';
  assert not exists (select 1 from public.walk_cache where from_key = 'ChIJ-durak-Bxxx'), '30 günü geçen bacak kopyalanmaz';
  assert (select seconds from public.walk_cache where from_key = 'ChIJ-durak-T1xx') = 999, 'taslak gezinin bacağı kopyalanmaz, var olan satır ezilmez';
end $$;
select pg_temp.as_user(:RN);
select pg_temp.hata_bekle($$select public.gezi_rotasini_seyahate_kopyala('19201920-0000-4000-8000-0000000000f1', '[]'::jsonb)$$, '42501');
select pg_temp.hata_bekle($$select public.rota_onbellegi_temizle()$$, '42501');

-- KK6: günlük temizlik (oturumsuz, cron) 30 günü aşan satırları siler: rota önbelleği ve walk_cache.
reset role;
update public.walk_cache set fetched_at = now() - interval '32 days' where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-T1xx';
select public.rota_onbellegi_temizle();
do $$
begin
  assert not exists (select 1 from public.gezi_rota_onbellek where kimden_durak_id = '19201920-0000-4000-8000-0000000000a2'), '40 günlük rota satırı silindi';
  assert exists (select 1 from public.gezi_rota_onbellek where kimden_durak_id = '19201920-0000-4000-8000-0000000000a1'), '2 günlük satır kalır';
  assert not exists (select 1 from public.walk_cache where from_key = 'ChIJ-durak-T1xx'), '32 günlük walk_cache satırı silindi';
  assert exists (select 1 from public.walk_cache where from_key = 'ChIJ-durak-Axxx'), 'kopyalanan (2 günlük) walk_cache satırı kalır';
end $$;

-- #312 KK6: eşik 31 değil 30 gün (Google 30 gün kuralı; tanım ertelenen 20261228220000'de). 30 gün + 1 saatlik satır silinir,
-- 29 günlük kalır. Test satırları sonda kaldırılır.
insert into public.gezi_rota_onbellek (gezi_gun_id, kimden_durak_id, kime_durak_id, mod, polyline, saniye, metre, fetched_at) values
  ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-0000000000a3', '19201920-0000-4000-8000-0000000000a1', 'WALK', 'otz', 300, 400, now() - interval '30 days 1 hour'),
  ('19201920-0000-4000-8000-000000000011', '19201920-0000-4000-8000-0000000000a1', '19201920-0000-4000-8000-0000000000a3', 'WALK', 'ydk', 300, 400, now() - interval '29 days');
insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, fetched_at) values
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-312-otuz', 'ChIJ-312-hedef', 300, 400, now() - interval '30 days 1 hour'),
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-312-yirmidokuz', 'ChIJ-312-hedef', 300, 400, now() - interval '29 days');
-- #737 Ö2 · #312: `yol_mesafeleri` de aynı 30 günlük eşikle silinir (ertelenen 20261228220000).
insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye, fetched_at) values
  ('ChIJ-312-yol-a', 'ChIJ-312-yol-otuz', 1000, 60, now() - interval '30 days 1 hour'),
  ('ChIJ-312-yol-a', 'ChIJ-312-yol-yirmidokuz', 1000, 60, now() - interval '29 days');
select public.rota_onbellegi_temizle();
do $$
begin
  assert not exists (select 1 from public.gezi_rota_onbellek where polyline = 'otz'), '#312 KK6: 30 günü aşan rota satırı silinir';
  assert exists (select 1 from public.gezi_rota_onbellek where polyline = 'ydk'), '#312 KK6: 29 günlük rota satırı kalır';
  assert not exists (select 1 from public.walk_cache where from_key = 'ChIJ-312-otuz'), '#312 KK6: 30 günü aşan walk_cache satırı silinir';
  assert exists (select 1 from public.walk_cache where from_key = 'ChIJ-312-yirmidokuz'), '#312 KK6: 29 günlük walk_cache satırı kalır';
  assert not exists (select 1 from public.yol_mesafeleri where yer_b = 'ChIJ-312-yol-otuz'), '#312 KK6: 30 gün 1 saat önceki yol_mesafeleri satırı gece temizliğinde silinir';
  assert exists (select 1 from public.yol_mesafeleri where yer_b = 'ChIJ-312-yol-yirmidokuz'), '#312 KK6: 29 gün önceki yol_mesafeleri satırı kalır';
end $$;
delete from public.gezi_rota_onbellek where polyline = 'ydk';
delete from public.walk_cache where from_key = 'ChIJ-312-yirmidokuz';
delete from public.yol_mesafeleri where yer_a = 'ChIJ-312-yol-a';

-- #926 KK1: route-legs "rota yok" bayrağı (walk_cache_rota_yok, yalnız service_role). Matris satırı varken seconds / meters /
-- fetched_at korunur, yalnız bayrak; satır yoksa yalnız anahtar + bayrak (seconds -1, polyline null). Üye çağıramaz.
reset role;
insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, fetched_at) values
  ('19201920-0000-4000-8000-0000000000f1', 'ChIJ-durak-Cxxx', 'ChIJ-durak-T2xx', 420, 500, now() - interval '20 days');
set role service_role;
do $$
begin
  assert public.walk_cache_rota_yok('19201920-0000-4000-8000-0000000000f1',
    '[{"from_key":"ChIJ-durak-Cxxx","to_key":"ChIJ-durak-T2xx"},{"from_key":"ChIJ-durak-T2xx","to_key":"ChIJ-durak-Cxxx"},{"from_key":"x","to_key":"x"},{"from_key":"y"}]') = 2,
    '#926: iki bacak işaretlenir (aynı uç ve eksik anahtar yok sayılır)';
end $$;
reset role;
do $$
declare
  m public.walk_cache;
  y public.walk_cache;
begin
  select * into m from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Cxxx' and to_key = 'ChIJ-durak-T2xx';
  assert m.seconds = 420 and m.meters = 500, '#926: matris satırının süresi korunur';
  assert m.fetched_at < now() - interval '19 days', '#926: matris satırının yaşı (fetched_at) korunur';
  assert m.polyline is null and m.rota_yok_at is not null, '#926: yalnız bayrak';
  select * into y from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-T2xx' and to_key = 'ChIJ-durak-Cxxx';
  assert y.seconds = -1 and y.meters = -1 and y.polyline is null and y.drive_polyline is null and y.rota_yok_at is not null, '#926: yeni satır yalnız anahtar + bayrak';
end $$;
set role authenticated;
select pg_temp.as_user(:RU);
select pg_temp.hata_bekle($$select public.walk_cache_rota_yok('19201920-0000-4000-8000-0000000000f1', '[]'::jsonb)$$, '42501');
reset role;

-- #1025 KK5: bayrak tazelenince bayraklı satırın araba yolu (drive_*) boşalır; seconds / meters / fetched_at yine korunur.
update public.walk_cache set drive_seconds = 600, drive_meters = 4000, drive_polyline = 'araba-yolu'
where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Cxxx' and to_key = 'ChIJ-durak-T2xx';
set role service_role;
select public.walk_cache_rota_yok('19201920-0000-4000-8000-0000000000f1', '[{"from_key":"ChIJ-durak-Cxxx","to_key":"ChIJ-durak-T2xx"}]');
reset role;
do $$
declare
  m public.walk_cache;
begin
  select * into m from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Cxxx' and to_key = 'ChIJ-durak-T2xx';
  assert m.drive_seconds is null and m.drive_meters is null and m.drive_polyline is null, '#1025 KK5: bayrak tazelenince araba yolu boşalır';
  assert m.seconds = 420 and m.fetched_at < now() - interval '19 days' and m.rota_yok_at > now() - interval '1 minute', '#1025 KK5: süre ve yaş korunur, bayrak taze';
end $$;

-- #1025 KK6: gece temizliği (`rota_yok_temizle`, aynı cron işi) 7 günü geçmiş bayrağı (ve ona bağlı araba yolunu) null yapar;
-- satır silinmez, taze bayrak kalır. Üye çağıramaz.
set role authenticated;
select pg_temp.as_user(:RU);
select pg_temp.hata_bekle($$select public.rota_yok_temizle()$$, '42501');
reset role;
update public.walk_cache set rota_yok_at = now() - interval '8 days', drive_seconds = 600, drive_meters = 4000, drive_polyline = 'araba-yolu'
where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Cxxx' and to_key = 'ChIJ-durak-T2xx';
select public.rota_yok_temizle();
do $$
declare
  m public.walk_cache;
  y public.walk_cache;
begin
  select * into m from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-Cxxx' and to_key = 'ChIJ-durak-T2xx';
  assert found, '#1025 KK6: satır silinmez';
  assert m.rota_yok_at is null and m.drive_polyline is null and m.drive_seconds is null, '#1025 KK6: 7 günü geçmiş bayrak ve araba yolu boşalır';
  assert m.seconds = 420 and m.meters = 500, '#1025 KK6: matris süresi korunur';
  select * into y from public.walk_cache where trip_id = '19201920-0000-4000-8000-0000000000f1' and from_key = 'ChIJ-durak-T2xx' and to_key = 'ChIJ-durak-Cxxx';
  assert found and y.rota_yok_at is not null, '#1025 KK6: taze bayrak kalır';
end $$;

-- Gezi silinince rota satırları da gider (cascade).
delete from public.geziler where id = '19201920-0000-4000-8000-000000000010';
do $$ begin assert not exists (select 1 from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000011'), 'cascade'; end $$;

-- #193 KK3 · KK12: "Seyahatime al" → Yeni seyahat — seyahat, günler, mekanlar ve plan tek işlemde; bir adım hata verirse hiçbiri
-- yazılmaz. Tarihsiz seyahat ("Tarih sonra") istenen sayıda tarihsiz günle; durak yoksa mekanlar atanmamış (KK10).
reset role;
\set YS '''aaaaaaaa-1930-0000-0000-000000000001'''
\set YA '''aaaaaaaa-1930-0000-0000-000000000002'''
insert into auth.users (id, is_anonymous) values (:YS, false), (:YA, true);
insert into public.profiles (id, name, username) values (:YS, 'Yeni', 'yeni193');
set role authenticated;
select pg_temp.as_user(:YS);
do $$
declare
  v uuid;
  sehir constant jsonb := '{"name": "Eskişehir''de üç gün", "city_place_id": "ChIJ_eskisehir_193", "city_label": "Eskişehir", "country_code": "TR", "lat": 39.77, "lng": 30.52, "tz": "Europe/Istanbul"}';
  mekanlar constant jsonb := '[{"place_id": "ChIJ_a_193", "primary_type": "museum", "lat": 39.77, "lng": 30.52, "dk": 90}, {"place_id": "ChIJ_b_193", "primary_type": "park", "lat": 39.78, "lng": 30.53, "dk": 45}, {"place_id": "ChIJ_c_193", "primary_type": "restaurant", "lat": 39.79, "lng": 30.54, "dk": 60}]';
begin
  -- Tarihli, 3 gün: 1. güne iki durak, 3. güne bir durak (sırayla).
  v := public.geziden_seyahat_ac(sehir || '{"start_date": "2026-10-16", "end_date": "2026-10-18"}', 3, mekanlar,
    '[{"gun": 1, "place_id": "ChIJ_a_193", "order_key": "i", "dk": 90}, {"gun": 1, "place_id": "ChIJ_b_193", "order_key": "r", "dk": 45}, {"gun": 3, "place_id": "ChIJ_c_193", "order_key": "i", "dk": 60}]');
  assert (select name from public.trips where id = v) = 'Eskişehir''de üç gün', 'ad = gezi başlığı';
  assert (select owner_id from public.trips where id = v) = auth.uid(), 'sahip çağıran';
  assert exists (select 1 from public.members where trip_id = v and user_id = auth.uid() and role = 'owner'), 'sahip üye';
  assert (select count(*) from public.days where trip_id = v) = 3, 'tarihli: 3 gün';
  assert (select date from public.days where trip_id = v and index = 3) = '2026-10-18', '3. gün tarihi';
  assert (select count(*) from public.places where trip_id = v and added_by = auth.uid()) = 3, '3 mekan, ekleyen çağıran';
  assert (select array_agg(p.place_id order by s.order_key) from public.stops s join public.days d on d.id = s.day_id join public.places p on p.id = s.place_ref where s.trip_id = v and d.index = 1) = array['ChIJ_a_193', 'ChIJ_b_193'], '1. gün iki durak, sırayla';
  assert (select s.minutes from public.stops s join public.days d on d.id = s.day_id where s.trip_id = v and d.index = 3) = 60, '3. gün durağı ve süresi';

  -- Tarihsiz ("Tarih sonra"), 3 gün, durak yok: mekanlar atanmamış.
  v := public.geziden_seyahat_ac(sehir, 3, mekanlar, '[]');
  assert (select start_date is null and end_date is null from public.trips where id = v), 'tarihsiz seyahat';
  assert (select count(*) from public.days where trip_id = v and date is null) = 3, 'tarihsiz: 3 tarihsiz gün';
  assert (select array_agg(index order by index) from public.days where trip_id = v) = array[1, 2, 3], 'gün sırası 1..3';
  assert (select count(*) from public.places where trip_id = v) = 3 and not exists (select 1 from public.stops where trip_id = v), 'mekanlar atanmamış';
  perform set_config('test.ys_sayi', (select count(*) from public.trips where owner_id = auth.uid())::text, false);
end $$;

-- Tek işlem: durak yazımı düşerse (sıra anahtarı yok) seyahat de, mekanlar da yazılmaz.
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{"name": "Yarım", "city_place_id": "ChIJ_y", "city_label": "Y", "lat": 1, "lng": 1, "tz": "Europe/Istanbul"}', 2, '[{"place_id": "ChIJ_a_193", "lat": 1, "lng": 1}]', '[{"gun": 1, "place_id": "ChIJ_a_193"}]')$$, '23502');
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{"name": "Yarım", "city_place_id": "ChIJ_y", "city_label": "Y", "lat": 1, "lng": 1, "tz": "Europe/Istanbul"}', 2, '[]', '[{"gun": 3, "place_id": "ChIJ_a_193", "order_key": "i"}]')$$, '22023');
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{"name": "Yarım", "city_place_id": "ChIJ_y", "city_label": "Y", "lat": 1, "lng": 1, "tz": "Europe/Istanbul", "start_date": "2026-10-16", "end_date": "2026-10-17"}', 3, '[]', '[]')$$, '22023');
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{"name": "Yarım", "city_place_id": "ChIJ_y", "city_label": "Y", "lat": 1, "lng": 1, "tz": "Europe/Istanbul"}', 31, '[]', '[]')$$, '22023');
do $$
begin
  assert (select count(*) from public.trips where owner_id = auth.uid())::text = current_setting('test.ys_sayi'), 'hata sonrası yarım seyahat yok';
  assert not exists (select 1 from public.trips where name = 'Yarım'), 'yarım seyahat yok';
end $$;
-- Misafir seyahat açamaz (trips_insert); anon çağıramaz.
select pg_temp.as_user(:YA, true);
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{"name": "Misafir", "city_place_id": "ChIJ_y", "city_label": "Y", "lat": 1, "lng": 1, "tz": "Europe/Istanbul"}', 1, '[]', '[]')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.geziden_seyahat_ac('{}', 1, '[]', '[]')$$, '42501');
reset role;

-- #197: şehrin Google kimliği, saat dilimi ve ülke kodu — tanınmayan saat dilimi yazılmaz (boş kalır); hattın yazımı yalnız boş alanları doldurur
-- (dolu alan ezilmez); istemci yazamaz; yayınlı şehrin kimliği herkese okunur; `icerik_sehirler` kimlik durumunu verir.
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('19701970-0000-4000-8000-000000000001', 'Kimlikli', 'kimlikli-197', 39.77, 30.52, true);
update public.sehirler set tz = 'Avrupa/Eskisehir' where slug = 'kimlikli-197';
do $$ begin assert (select tz from public.sehirler where slug = 'kimlikli-197') is null, 'tanınmayan saat dilimi yazılmaz'; end $$;
select pg_temp.hata_bekle($$update public.sehirler set place_id = 'kisa' where slug = 'kimlikli-197'$$, '23514');
select pg_temp.hata_bekle($$update public.sehirler set ulke_kodu = 'tr' where slug = 'kimlikli-197'$$, '23514');
do $$
begin
  assert not (select (x ->> 'kimlik')::boolean from jsonb_array_elements(public.icerik_sehirler()) x where x ->> 'slug' = 'kimlikli-197'), 'kimlik eksik görünür';
  assert public.icerik_sehir_kimligi_yaz('kimlikli-197', 'ChIJ_kimlikli_197', 'Europe/Istanbul', 'TR'), 'boş alanlar dolar';
  assert (select place_id = 'ChIJ_kimlikli_197' and tz = 'Europe/Istanbul' and ulke_kodu = 'TR' from public.sehirler where slug = 'kimlikli-197'), 'kimlik yazıldı';
  -- Bir kez: dolu alan ezilmez, yazılacak bir şey yoksa false.
  assert not public.icerik_sehir_kimligi_yaz('kimlikli-197', 'ChIJ_baska_kimlik', 'Europe/Berlin', 'DE'), 'dolu şehir yeniden yazılmaz';
  assert (select place_id from public.sehirler where slug = 'kimlikli-197') = 'ChIJ_kimlikli_197', 'kimlik korunur';
  assert (select (x ->> 'kimlik')::boolean from jsonb_array_elements(public.icerik_sehirler()) x where x ->> 'slug' = 'kimlikli-197'), 'kimlik var görünür';
  assert (select (x ->> 'lat')::float from jsonb_array_elements(public.icerik_sehirler()) x where x ->> 'slug' = 'kimlikli-197') = 39.77, 'liste konumu verir';
end $$;
set role anon;
do $$ begin assert (select tz from public.sehirler where slug = 'kimlikli-197') = 'Europe/Istanbul', 'anon yayınlı şehrin saat dilimini okur'; end $$;
reset role;
set role authenticated;
select pg_temp.as_user(:YS);
select pg_temp.hata_bekle($$select public.icerik_sehir_kimligi_yaz('kimlikli-197', 'ChIJ_x_123456', 'UTC', 'TR')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_sehirler()$$, '42501');
do $$ begin
  update public.sehirler set tz = 'UTC' where slug = 'kimlikli-197';
  assert (select tz from public.sehirler where slug = 'kimlikli-197') = 'Europe/Istanbul', 'admin olmayan şehri değiştiremez (RLS)';
end $$;
reset role;

-- #199: PostgREST gömme belirsizliği bekçisi. Bir tablo iki tabloya yabancı anahtarlıysa ve anahtar sütunları birincil anahtarın
-- parçasıysa PostgREST onu çoktan-çoğa bağlantı tablosu sayar; o iki tablo arasında doğrudan anahtar da varsa `a(b(…))` gömmesi
-- belirsiz kalır (PGRST201) ve sorgu düşer — #192'nin gezi_rota_onbellek'i gezi_gunleri ↔ gezi_duraklari gömmesini (önerilen gezi
-- ekranı, BO gezi editörü, gezi-rota) böyle düşürmüştü. API'ye açık şemada (public) böyle bir çift olmamalı.
do $$
declare
  ciftler text;
begin
  with fk as (
    select c.conrelid as jt, c.confrelid as hedef, c.conkey, c.conname
    from pg_catalog.pg_constraint c
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
  ), pk as (
    select conrelid, conkey from pg_catalog.pg_constraint where contype = 'p' and connamespace = 'public'::regnamespace
  ), baglanti as (
    select distinct a.jt, a.hedef as t1, b.hedef as t2
    from fk a
    join fk b on a.jt = b.jt and a.conname <> b.conname and a.hedef <> b.hedef
    join pk on pk.conrelid = a.jt
    where a.conkey <@ pk.conkey and b.conkey <@ pk.conkey
  )
  select string_agg(format('%s: %s ↔ %s', j.jt::regclass, j.t1::regclass, j.t2::regclass), '; ') into ciftler
  from baglanti j
  join pg_catalog.pg_class c1 on c1.oid = j.t1 and c1.relnamespace = 'public'::regnamespace
  join pg_catalog.pg_class c2 on c2.oid = j.t2 and c2.relnamespace = 'public'::regnamespace
  where exists (select 1 from fk d where (d.jt = j.t1 and d.hedef = j.t2) or (d.jt = j.t2 and d.hedef = j.t1));
  assert ciftler is null, format('PostgREST gömmesi belirsiz (PGRST201): %s', ciftler);
end $$;
-- Gün anahtarı kalksa da temizlik tam: gün silinince durakları, durak anahtarları da bacakları siler.
delete from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021';
insert into public.gezi_rota_onbellek (gezi_gun_id, kimden_durak_id, kime_durak_id, mod, polyline, saniye, metre) values
  ('19201920-0000-4000-8000-000000000021', '19201920-0000-4000-8000-0000000000b1', '19201920-0000-4000-8000-0000000000b2', 'WALK', 'ghi', 300, 400);
do $$
begin
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 1, 'taslak günün bacağı var';
  delete from public.gezi_gunleri where id = '19201920-0000-4000-8000-000000000021';
  assert (select count(*) from public.gezi_rota_onbellek where gezi_gun_id = '19201920-0000-4000-8000-000000000021') = 0, 'gün silinince bacakları da silinir';
end $$;

-- #200 KK5: "Günlere dağıt" tek işlemde yazılır ve değişiklik geçmişinde TEK kayıttır (akış grupsuz satırları okur); "Geri al"
-- eklenen durakları siler, kısalan süreleri ve uzayan gün bitişlerini eski haline getirir; geri alma da tek kayıttır. Mekanın
-- varsayılan süresi değişmez; 22:00'yi geçen bitiş reddedilir; başka seyahatin günü / mekanı yazılmaz; üye olmayan çağıramaz.
reset role;
\set DU '''aaaaaaaa-2000-0000-0000-000000000001'''
\set DN '''aaaaaaaa-2000-0000-0000-000000000002'''
insert into auth.users (id, is_anonymous) values (:DU, false), (:DN, false);
insert into public.profiles (id, name, username) values (:DU, 'Dagit', 'dagit200'), (:DN, 'Yabanci', 'yabanci200');
set role authenticated;
select pg_temp.as_user(:DU);
reset role; -- #263: kimlik istemciden seçilemez; sabit kimlikli kurulum superuser ile
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date)
  values ('20002000-0000-4000-8000-0000000000f1', :DU, 'ChIJ-dagit-200', 'Dağıt', 39.77, 30.52, 'Europe/Istanbul', '2026-11-02', '2026-11-03');
set role authenticated;
insert into public.places (id, trip_id, place_id, lat, lng, default_minutes, added_by) values
  ('20002000-0000-4000-8000-0000000000a1', '20002000-0000-4000-8000-0000000000f1', 'ChIJ-dagit-A-200', 39.77, 30.52, 90, :DU),
  ('20002000-0000-4000-8000-0000000000a2', '20002000-0000-4000-8000-0000000000f1', 'ChIJ-dagit-B-200', 39.77, 30.52, 60, :DU),
  ('20002000-0000-4000-8000-0000000000a3', '20002000-0000-4000-8000-0000000000f1', 'ChIJ-dagit-C-200', 39.77, 30.52, 60, :DU);
insert into public.stops (id, trip_id, day_id, place_ref, order_key, minutes)
select '20002000-0000-4000-8000-0000000000d1', '20002000-0000-4000-8000-0000000000f1', d.id, '20002000-0000-4000-8000-0000000000a1', 'a0', 90
from public.days d where d.trip_id = '20002000-0000-4000-8000-0000000000f1' and d.index = 1;
create temp table dagit_kayit (k bigint);
grant all on dagit_kayit to authenticated;
insert into dagit_kayit
select public.gunlere_dagit('20002000-0000-4000-8000-0000000000f1',
  (select jsonb_agg(x) from (
     select jsonb_build_object('day_id', d.id, 'place_ref', '20002000-0000-4000-8000-0000000000a2', 'order_key', 'a1', 'minutes', 45) x
     from public.days d where d.trip_id = '20002000-0000-4000-8000-0000000000f1' and d.index = 1
     union all
     select jsonb_build_object('day_id', d.id, 'place_ref', '20002000-0000-4000-8000-0000000000a3', 'order_key', 'a0', 'minutes', 60)
     from public.days d where d.trip_id = '20002000-0000-4000-8000-0000000000f1' and d.index = 2
     -- Başka seyahatin mekanı yazılmaz.
     union all
     (select jsonb_build_object('day_id', d.id, 'place_ref', p.id, 'order_key', 'a9', 'minutes', 60)
      from public.days d, public.places p where d.trip_id = '20002000-0000-4000-8000-0000000000f1' and d.index = 2
        and p.trip_id <> '20002000-0000-4000-8000-0000000000f1' limit 1)
   ) y),
  '[{"id": "20002000-0000-4000-8000-0000000000d1", "minutes": 68}]',
  (select jsonb_agg(jsonb_build_object('id', d.id, 'end_time', '21:15')) from public.days d where d.trip_id = '20002000-0000-4000-8000-0000000000f1' and d.index = 2));
do $$
declare
  k bigint := (select k from dagit_kayit);
  t uuid := '20002000-0000-4000-8000-0000000000f1';
begin
  assert (select count(*) from public.stops where trip_id = t) = 3, 'iki yeni durak (başka seyahatin mekanı yok)';
  assert (select minutes from public.stops where id = '20002000-0000-4000-8000-0000000000d1') = 68, 'mevcut durak kısaldı';
  assert (select default_minutes from public.places where id = '20002000-0000-4000-8000-0000000000a1') = 90, 'mekanın varsayılan süresi aynı';
  assert (select end_time from public.days where trip_id = t and index = 2) = time '21:15', 'gün uzadı';
  assert (select end_time from public.days where trip_id = t and index = 1) is null, 'öbür gün aynı';
  assert (select new from public.changes where id = k) = '{"mekan": 2, "kisalt": true, "uzat": true}'::jsonb, 'tek kayıt özeti';
  assert (select count(*) from public.changes where trip_id = t and grup = k) = 4, 'iki ekleme + süre + bitiş kayda bağlı';
  assert (select count(*) from public.changes where trip_id = t and grup is null and at = (select at from public.changes where id = k)) = 1, 'akışta tek satır';
end $$;
-- Doğrulama: 22:00'yi geçen bitiş; üye olmayan.
select pg_temp.hata_bekle($$select public.gunlere_dagit('20002000-0000-4000-8000-0000000000f1', '[]', '[]', '[{"id": "20002000-0000-4000-8000-000000000000", "end_time": "22:30"}]')$$, '22023');
select pg_temp.as_user(:DN);
select pg_temp.hata_bekle($$select public.gunlere_dagit('20002000-0000-4000-8000-0000000000f1', '[]', '[]', '[]')$$, '42501');
select pg_temp.hata_bekle($$select public.degisikligi_geri_al((select k from dagit_kayit))$$, '42501');
-- Geri al: tek seferde hepsi.
select pg_temp.as_user(:DU);
select public.degisikligi_geri_al((select k from dagit_kayit));
do $$
declare
  t uuid := '20002000-0000-4000-8000-0000000000f1';
  g bigint;
begin
  assert (select count(*) from public.stops where trip_id = t) = 1, 'eklenen duraklar silindi';
  assert (select minutes from public.stops where id = '20002000-0000-4000-8000-0000000000d1') = 90, 'süre eski haline döndü';
  assert (select end_time from public.days where trip_id = t and index = 2) is null, 'bitiş eski haline döndü';
  select id into g from public.changes where trip_id = t and entity = 'dagit_geri';
  assert g is not null, 'geri alma tek kayıt';
  assert (select count(*) from public.changes where trip_id = t and grup = g) = 4, 'geri almanın satırları kayda bağlı';
end $$;
select pg_temp.hata_bekle($$select public.degisikligi_geri_al((select id from public.changes where entity = 'dagit_geri' and trip_id = '20002000-0000-4000-8000-0000000000f1'))$$, '22023');
reset role;

-- #205 ── Konumun kaynağı: varsayılan google_30g + damga; konum değişince damga yenilenir; osm'de osm_id zorunlu;
-- kaynak google_30g'den çıkınca damga silinir; kontrol yalnız admin dışı rollere kapalı ve yalnız sayı verir.
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('20500000-0000-4000-8000-000000000001', 'Konum Şehri', 'konum-sehri', 40, 30, false);
do $$
declare
  s uuid := '20500000-0000-4000-8000-000000000001';
  k jsonb;
begin
  assert (select konum_kaynagi = 'google_30g' and google_fetched_at is not null from public.sehirler where id = s), 'varsayılan google_30g + damga';
  update public.sehirler set google_fetched_at = now() - interval '40 days' where id = s;
  k := public.konum_kaynagi_kontrol();
  assert (k -> 'sehirler' ->> 'suresi_gecen')::int >= 1, 'süresi geçen sayılır';
  assert (select array_agg(x order by x) from jsonb_object_keys(k -> 'sehirler') x) = array['elle', 'google_30g', 'konumsuz', 'osm', 'suresi_gecen', 'toplam'], 'yalnız sayılar (#205 Parça 1: konumsuz)';
  update public.sehirler set lat = 40.1 where id = s;
  assert (select google_fetched_at > now() - interval '1 minute' from public.sehirler where id = s), 'yeni Google konumu = yeni damga';
  begin
    update public.sehirler set konum_kaynagi = 'osm' where id = s;
    raise exception 'osm_id olmadan osm kabul edildi';
  exception when check_violation then null;
  end;
  update public.sehirler set konum_kaynagi = 'osm', osm_id = 'node/123', lat = 40.2 where id = s;
  assert (select google_fetched_at is null and osm_id = 'node/123' from public.sehirler where id = s), 'osm: damga silinir';
  begin
    update public.sehirler set osm_id = 'node/abc' where id = s;
    raise exception 'geçersiz osm_id kabul edildi';
  exception when check_violation then null;
  end;
  update public.sehirler set konum_kaynagi = 'elle', lat = 40.3 where id = s;
  assert (select konum_kaynagi = 'elle' and google_fetched_at is null from public.sehirler where id = s), 'elle';
  update public.sehirler set konum_kaynagi = 'google_30g' where id = s;
  assert (select google_fetched_at is not null from public.sehirler where id = s), 'google_30g''ye dönünce damga';
  delete from public.sehirler where id = s;
end $$;
-- #205 (inceleme 1–2): tetikleyici INSERT'te de çalışır; yerler ve gezi_duraklari da aynı kuralla.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('20500000-0000-4000-8000-000000000011', 'Konum Şehri 2', 'konum-sehri-2', 40, 30, false);
insert into public.geziler (id, sehir_id, baslik, slug) values ('20500000-0000-4000-8000-000000000012', '20500000-0000-4000-8000-000000000011', 'Konum gezisi', 'konum-gezisi');
insert into public.gezi_gunleri (id, gezi_id, sira) values ('20500000-0000-4000-8000-000000000013', '20500000-0000-4000-8000-000000000012', 1);
do $$
declare
  s uuid := '20500000-0000-4000-8000-000000000011';
  gun uuid := '20500000-0000-4000-8000-000000000013';
  y uuid;
  d uuid;
begin
  -- sehirler: osm/elle ile eklenen satır damga taşımaz; google_30g'de açık null verilse de damga alır.
  insert into public.sehirler (id, ad, slug, lat, lng, konum_kaynagi, osm_id) values ('20500000-0000-4000-8000-000000000014', 'OSM Şehri', 'osm-sehri', 40, 30, 'osm', 'relation/6');
  assert (select google_fetched_at is null from public.sehirler where id = '20500000-0000-4000-8000-000000000014'), 'sehirler insert osm: damga yok';
  insert into public.sehirler (id, ad, slug, lat, lng, konum_kaynagi) values ('20500000-0000-4000-8000-000000000015', 'Elle Şehri', 'elle-sehri', 40, 30, 'elle');
  assert (select google_fetched_at is null from public.sehirler where id = '20500000-0000-4000-8000-000000000015'), 'sehirler insert elle: damga yok';
  insert into public.sehirler (id, ad, slug, lat, lng, google_fetched_at) values ('20500000-0000-4000-8000-000000000016', 'Google Şehri', 'google-sehri', 40, 30, null);
  assert (select konum_kaynagi = 'google_30g' and google_fetched_at is not null from public.sehirler where id = '20500000-0000-4000-8000-000000000016'), 'sehirler insert google null: damga';

  -- yerler
  insert into public.yerler (sehir_id, ad, lat, lng) values (s, 'Google Yeri', 40, 30) returning id into y;
  assert (select konum_kaynagi = 'google_30g' and google_fetched_at is not null from public.yerler where id = y), 'yerler varsayılan google_30g + damga';
  update public.yerler set google_fetched_at = now() - interval '40 days' where id = y;
  update public.yerler set lng = 30.1 where id = y;
  assert (select google_fetched_at > now() - interval '1 minute' from public.yerler where id = y), 'yerler yeni konum = yeni damga';
  insert into public.yerler (sehir_id, ad, lat, lng, konum_kaynagi, osm_id) values (s, 'OSM Yeri', 40, 30, 'osm', 'way/45') returning id into y;
  assert (select google_fetched_at is null from public.yerler where id = y), 'yerler insert osm: damga yok';
  insert into public.yerler (sehir_id, ad, lat, lng, konum_kaynagi) values (s, 'Elle Yeri', 40, 30, 'elle') returning id into y;
  assert (select google_fetched_at is null from public.yerler where id = y), 'yerler insert elle: damga yok';
  begin
    insert into public.yerler (sehir_id, ad, lat, lng, konum_kaynagi) values (s, 'Kimliksiz OSM', 40, 30, 'osm');
    raise exception 'yerler: osm_id olmadan osm kabul edildi';
  exception when check_violation then null;
  end;

  -- gezi_duraklari
  insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng) values (gun, 1, 'Google Durağı', 40, 30) returning id into d;
  assert (select konum_kaynagi = 'google_30g' and google_fetched_at is not null from public.gezi_duraklari where id = d), 'gezi_duraklari varsayılan google_30g + damga';
  update public.gezi_duraklari set google_fetched_at = now() - interval '40 days' where id = d;
  update public.gezi_duraklari set lat = 40.1 where id = d;
  assert (select google_fetched_at > now() - interval '1 minute' from public.gezi_duraklari where id = d), 'gezi_duraklari yeni konum = yeni damga';
  insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, konum_kaynagi, osm_id) values (gun, 2, 'OSM Durağı', 40, 30, 'osm', 'node/7') returning id into d;
  assert (select google_fetched_at is null from public.gezi_duraklari where id = d), 'gezi_duraklari insert osm: damga yok';
  insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, konum_kaynagi) values (gun, 3, 'Elle Durağı', 40, 30, 'elle') returning id into d;
  assert (select google_fetched_at is null from public.gezi_duraklari where id = d), 'gezi_duraklari insert elle: damga yok';

  delete from public.sehirler where id in (s, '20500000-0000-4000-8000-000000000014', '20500000-0000-4000-8000-000000000015', '20500000-0000-4000-8000-000000000016');
end $$;
set role authenticated;
select pg_temp.as_user(:A);
select pg_temp.hata_bekle($$select public.konum_kaynagi_kontrol()$$, '42501');
reset role;
-- #205 PR 2a: kontrol anon ve service_role'e de kapalı.
set role anon;
select pg_temp.hata_bekle($$select public.konum_kaynagi_kontrol()$$, '42501');
reset role;
set role service_role;
do $$
begin
  perform public.konum_kaynagi_kontrol();
  raise exception 'service_role kontrolü çağırabildi';
exception when insufficient_privilege then null;
end $$;
reset role;

-- #205 KK9: osm/elle satırda koordinat kaynaksız değişirse google_30g + damga; kaynak yazılırsa (aynı değerle de) korunur.
-- KK10: damga gelecekte olamaz.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('20500000-0000-4000-8000-000000000021', 'Koruma Şehri', 'koruma-sehri', 40, 30, false);
insert into public.geziler (id, sehir_id, baslik, slug) values ('20500000-0000-4000-8000-000000000022', '20500000-0000-4000-8000-000000000021', 'Koruma gezisi', 'koruma-gezisi');
insert into public.gezi_gunleri (id, gezi_id, sira) values ('20500000-0000-4000-8000-000000000023', '20500000-0000-4000-8000-000000000022', 1);
do $$
declare
  s uuid := '20500000-0000-4000-8000-000000000021';
  gun uuid := '20500000-0000-4000-8000-000000000023';
  y uuid;
  d uuid;
begin
  -- sehirler: osm satıra yalnız yeni lat → google_30g, osm_id silinir, damga taze.
  update public.sehirler set konum_kaynagi = 'osm', osm_id = 'relation/9' where id = s;
  update public.sehirler set lat = 40.5 where id = s;
  assert (select konum_kaynagi = 'google_30g' and osm_id is null and google_fetched_at > now() - interval '1 minute' from public.sehirler where id = s),
    'KK9 sehirler: osm satıra yalnız lat → google_30g + damga';
  -- osm_id ile birlikte yazılan yeni koordinat osm kalır.
  update public.sehirler set konum_kaynagi = 'osm', osm_id = 'relation/9' where id = s;
  update public.sehirler set lat = 40.6, osm_id = 'relation/9' where id = s;
  assert (select konum_kaynagi = 'osm' and osm_id = 'relation/9' and google_fetched_at is null and lat = 40.6 from public.sehirler where id = s),
    'KK9 sehirler: osm_id aynı değerle yazılınca osm kalır';
  -- işaret bir sonraki UPDATE'e taşınmaz.
  update public.sehirler set lng = 30.6 where id = s;
  assert (select konum_kaynagi = 'google_30g' from public.sehirler where id = s), 'KK9: işaret satırdan satıra / komuttan komuta taşınmaz';
  -- koordinatsız güncelleme (ad) kaynağa dokunmaz.
  update public.sehirler set konum_kaynagi = 'elle' where id = s;
  update public.sehirler set ad = 'Koruma Şehri 2' where id = s;
  assert (select konum_kaynagi = 'elle' from public.sehirler where id = s), 'KK9: koordinat değişmeyince elle kalır';

  -- yerler: elle satırı haritada yeniden işaretlemek (konum_kaynagi = 'elle' aynı değerle) elle kalır; kaynaksız → google_30g.
  insert into public.yerler (sehir_id, ad, lat, lng, konum_kaynagi) values (s, 'Elle Yeri K', 40, 30, 'elle') returning id into y;
  update public.yerler set lat = 40.01, lng = 30.01, konum_kaynagi = 'elle' where id = y;
  assert (select konum_kaynagi = 'elle' and google_fetched_at is null from public.yerler where id = y), 'KK9 yerler: elle yeniden işaretleme';
  update public.yerler set lat = 40.02 where id = y;
  assert (select konum_kaynagi = 'google_30g' and google_fetched_at is not null from public.yerler where id = y), 'KK9 yerler: kaynaksız koordinat → google_30g';

  -- gezi_duraklari: osm durak, çok satırlı UPDATE'te her satır kendi başına.
  insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, konum_kaynagi, osm_id) values (gun, 1, 'OSM K1', 40, 30, 'osm', 'node/1') returning id into d;
  insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, konum_kaynagi, osm_id) values (gun, 2, 'OSM K2', 40, 30, 'osm', 'node/2');
  update public.gezi_duraklari set lat = 41 where gezi_gun_id = gun;
  assert (select count(*) from public.gezi_duraklari where gezi_gun_id = gun and konum_kaynagi = 'google_30g' and google_fetched_at is not null and osm_id is null) = 2,
    'KK9 gezi_duraklari: iki osm satır da google_30g';

  -- KK10: gelecek tarihli damga reddedilir (üç tablo); 1 güne kadar saat farkı kabul.
  begin
    update public.sehirler set konum_kaynagi = 'google_30g', google_fetched_at = now() + interval '10 years' where id = s;
    raise exception 'KK10 sehirler: gelecek damga kabul edildi';
  exception when check_violation then null;
  end;
  begin
    update public.yerler set google_fetched_at = now() + interval '10 years' where id = y;
    raise exception 'KK10 yerler: gelecek damga kabul edildi';
  exception when check_violation then null;
  end;
  begin
    insert into public.gezi_duraklari (gezi_gun_id, sira, ad, lat, lng, google_fetched_at) values (gun, 3, 'Gelecek', 40, 30, now() + interval '10 years');
    raise exception 'KK10 gezi_duraklari: gelecek damga kabul edildi';
  exception when check_violation then null;
  end;
  update public.yerler set google_fetched_at = now() + interval '1 hour' where id = y;
  assert (select google_fetched_at > now() from public.yerler where id = y), 'KK10: 1 saatlik saat farkı kabul';

  delete from public.sehirler where id = s;
end $$;

-- #205 KK7: "Seyahatime al" damgayı taşır; damga yoksa now(), gelecekteyse now()'a iner.
set role authenticated;
select pg_temp.as_user(:YS);
do $$
declare
  v uuid;
begin
  v := public.geziden_seyahat_ac(
    '{"name": "Damga", "city_place_id": "ChIJ_damga_205", "city_label": "Damga", "lat": 40, "lng": 30, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(
      jsonb_build_object('place_id', 'ChIJ_damga_eski', 'lat', 40, 'lng', 30, 'google_fetched_at', now() - interval '20 days'),
      jsonb_build_object('place_id', 'ChIJ_damga_yok', 'lat', 40, 'lng', 30),
      jsonb_build_object('place_id', 'ChIJ_damga_null', 'lat', 40, 'lng', 30, 'google_fetched_at', null),
      jsonb_build_object('place_id', 'ChIJ_damga_gelecek', 'lat', 40, 'lng', 30, 'google_fetched_at', now() + interval '10 years')),
    '[]');
  assert (select google_fetched_at between now() - interval '20 days 1 minute' and now() - interval '19 days' from public.places where trip_id = v and place_id = 'ChIJ_damga_eski'),
    'KK7: durağın damgası taşınır';
  assert (select count(*) from public.places where trip_id = v and place_id in ('ChIJ_damga_yok', 'ChIJ_damga_null', 'ChIJ_damga_gelecek')
    and google_fetched_at between now() - interval '1 minute' and now()) = 3, 'KK7: damgasız / null / gelecek → now()';
  delete from public.trips where id = v;
end $$;
reset role;

-- ---------------------------------------------------------------- #226: Places günlük sınırı (kullanıcı özeti × gün × kategori)
-- KK2: atomik artış, sınırda durur; KK3: yalnız service_role çalıştırır, anon ve authenticated (yönetici dahil) tabloya erişemez.
reset role;
set role service_role;
do $$
declare
  o constant text := repeat('a', 64);
  i integer;
begin
  for i in 1..3 loop
    assert public.places_sinir_artir(o, 'nearby', 3), 'KK2: sınırın altında izin';
  end loop;
  assert not public.places_sinir_artir(o, 'nearby', 3), 'KK2: sınır dolunca ret';
  assert not public.places_sinir_artir(o, 'nearby', 3), 'KK2: retten sonra da ret';
  assert (select adet from public.places_gunluk_sayac where ozet = o and kategori = 'nearby') = 3, 'KK2: ret sayacı artırmaz';
  assert public.places_sinir_artir(o, 'details', 3), 'KK2: kategoriler ayrı sayılır';
  assert public.places_sinir_artir(repeat('b', 64), 'nearby', 3), 'KK2: kullanıcılar ayrı sayılır';
  assert not public.places_sinir_artir(repeat('c', 64), 'nearby', 0), 'KK2: sıfır sınır her zaman ret';
  assert (select count(*) from public.places_gunluk_sayac where ozet = repeat('c', 64)) = 0, 'KK2: sıfır sınır satır yazmaz';
  -- places-light: bir çağrı önbellekte olmayan kimlik sayısı kadar sayılır; sınırı aşacak toplu istek bütünüyle reddedilir.
  assert public.places_sinir_artir(repeat('f', 64), 'details', 30, 25), 'KK2: 25 kimlik sığar';
  assert not public.places_sinir_artir(repeat('f', 64), 'details', 30, 6), 'KK2: 25 + 6 > 30 ret';
  assert public.places_sinir_artir(repeat('f', 64), 'details', 30, 5), 'KK2: 25 + 5 = 30 sığar';
  assert (select adet from public.places_gunluk_sayac where ozet = repeat('f', 64)) = 30, 'KK2: toplu artış';
  assert not public.places_sinir_artir(repeat('g', 64), 'details', 3, 4), 'KK2: ilk istek sınırdan büyükse ret';
  assert public.places_sinir_artir(o, 'metin', 3), 'KK2: Text Search yedeği kendi kategorisinde';
  -- Misafir toplam tavanı: iki farklı misafir özeti kendi sınırları içinde kalsa da toplamı aşamaz.
  assert public.places_sinir_artir(repeat('1', 64), 'nearby', 15, 1, 4), 'toplam: 1. misafir 1';
  assert public.places_sinir_artir(repeat('1', 64), 'nearby', 15, 2, 4), 'toplam: 1. misafir 2 (3/4)';
  assert public.places_sinir_artir(repeat('2', 64), 'nearby', 15, 1, 4), 'toplam: 2. misafir 1 (4/4)';
  assert not public.places_sinir_artir(repeat('2', 64), 'nearby', 15, 1, 4), 'toplam: tavan dolu, 2. misafir ret';
  assert not public.places_sinir_artir(repeat('3', 64), 'nearby', 15, 1, 4), 'toplam: tavan dolu, yeni misafir ret';
  assert (select adet from public.places_gunluk_sayac where ozet = 'misafir-toplam' and kategori = 'nearby') = 4, 'toplam: ret toplamı artırmaz';
  assert (select adet from public.places_gunluk_sayac where ozet = repeat('2', 64) and kategori = 'nearby') = 1, 'toplam: ret kullanıcıyı artırmaz';
  assert (select count(*) from public.places_gunluk_sayac where ozet = repeat('3', 64)) = 0, 'toplam: ret satır yazmaz';
  assert public.places_sinir_artir(repeat('3', 64), 'nearby', 15, 1), 'toplam: kayıtlı kullanıcı (tavansız) etkilenmez';
  -- Kullanıcı sınırı dolarsa toplamdan alınan pay geri verilir.
  assert public.places_sinir_artir(repeat('4', 64), 'photo', 2, 2, 10), 'toplam: 4. misafir 2/2';
  assert not public.places_sinir_artir(repeat('4', 64), 'photo', 2, 1, 10), 'toplam: kullanıcı sınırı ret';
  assert (select adet from public.places_gunluk_sayac where ozet = 'misafir-toplam' and kategori = 'photo') = 2, 'toplam: kullanıcı reddi toplamı geri alır';
end $$;
select pg_temp.hata_bekle($$select public.places_sinir_artir('misafir-toplam', 'details', 300)$$, '22023');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('h', 64), 'details', 300, 626)$$, '22023');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('h', 64), 'details', 300, 0)$$, '22023');
select pg_temp.hata_bekle($$select public.places_sinir_artir('kimlik-acik', 'nearby', 3)$$, '23514');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('d', 64), 'routes', 3)$$, '23514');
-- #246 KK2/KK4: Routes `rota` kategorisi; eleman sayılır (matris 25 × 25 = 625'e kadar tek çağrıda), misafir toplam tavanı.
do $$
begin
  assert public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 625), 'rota: 625 elemanlı matris tek çağrıda sayılır';
  assert public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 121), 'rota: normal gün (11 × 11)';
  assert (select adet from public.places_gunluk_sayac where ozet = repeat('7', 64) and kategori = 'rota') = 746, 'rota: eleman toplanır';
  assert public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 625), 'rota: 1371';
  assert public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 625), 'rota: 1996';
  assert not public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 5), 'rota: kullanıcı 2000 sınırı aşılmaz';
  assert public.places_sinir_artir(repeat('7', 64), 'rota', 2000, 4), 'rota: 2000 tam sığar';
  assert (select adet from public.places_gunluk_sayac where ozet = repeat('7', 64) and kategori = 'rota') = 2000, 'rota: ret sayacı artırmaz';
  assert (select count(*) from public.places_gunluk_sayac where ozet = repeat('7', 64) and kategori <> 'rota') = 0, 'rota: Places kovaları etkilenmez';
  -- Misafir: kendi sınırı 625 (#253: 25 noktalı ilk matris tek çağrıda sığar); bütün misafirlerin toplamı 3000.
  assert not public.places_sinir_artir(repeat('8', 64), 'rota', 500, 625, 3000), 'rota: tek çağrı (625) sınırdan (500) büyükse ret; p_adet en çok 625 olduğu için daha küçük bir sınırla denenir';
  assert (select count(*) from public.places_gunluk_sayac where ozet = 'misafir-toplam' and kategori = 'rota') = 0, 'rota: ilk ret toplamı açmaz';
  assert public.places_sinir_artir(repeat('8', 64), 'rota', 625, 625, 3000), 'rota: misafir 625 tek çağrıda geçer';
  assert not public.places_sinir_artir(repeat('8', 64), 'rota', 625, 1, 3000), 'rota: misafirin 626. elemanı ret';
  assert (select adet from public.places_gunluk_sayac where ozet = repeat('8', 64) and kategori = 'rota') = 625, 'rota: misafir 625 kalır';
  for i in 1..4 loop
    assert public.places_sinir_artir(lpad(to_hex(i), 64, '9'), 'rota', 625, 500, 3000), format('rota: %s. misafir 500', i);
  end loop;
  assert public.places_sinir_artir(lpad(to_hex(5), 64, '9'), 'rota', 625, 375, 3000), 'rota: toplam 3000 tam sığar';
  assert (select adet from public.places_gunluk_sayac where ozet = 'misafir-toplam' and kategori = 'rota') = 3000, 'rota: misafir toplamı 3000';
  assert not public.places_sinir_artir(repeat('a', 63) || 'b', 'rota', 625, 1, 3000), 'rota: tavan dolu, yeni misafir ret';
  assert not public.places_sinir_artir(lpad(to_hex(1), 64, '9'), 'rota', 625, 1, 3000), 'rota: dolu misafir ret';
  assert (select adet from public.places_gunluk_sayac where ozet = 'misafir-toplam' and kategori = 'rota') = 3000, 'rota: ret toplamı artırmaz';
  assert public.places_sinir_artir(repeat('7', 63) || '0', 'rota', 2000, 625), 'rota: kayıtlı kullanıcı misafir tavanından etkilenmez';
end $$;
reset role;
-- Temizlik (oturumsuz, cron): 7 günden eski satırlar silinir, bugünküler kalır.
do $$
begin
  insert into public.places_gunluk_sayac (ozet, gun, kategori, adet)
    values (repeat('5', 64), (now() at time zone 'Europe/Istanbul')::date - 8, 'details', 1),
           (repeat('5', 64), (now() at time zone 'Europe/Istanbul')::date - 7, 'details', 1);
  perform public.places_sayac_temizle();
  assert (select count(*) from public.places_gunluk_sayac where ozet = repeat('5', 64)) = 1, 'temizlik: yalnız 7 günden eski silinir';
  assert (select count(*) from public.places_gunluk_sayac where ozet = 'misafir-toplam') = 3, 'temizlik: bugünkü satırlar kalır (nearby, photo, rota)';
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert public.is_admin(), 'ön koşul: E yönetici'; end $$;
select pg_temp.hata_bekle($$select count(*) from public.places_gunluk_sayac$$, '42501');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('e', 64), 'details', 300)$$, '42501');
select pg_temp.hata_bekle($$select public.places_sayac_temizle()$$, '42501');
select pg_temp.as_user(:B);
select pg_temp.hata_bekle($$select count(*) from public.places_gunluk_sayac$$, '42501');
select pg_temp.hata_bekle($$insert into public.places_gunluk_sayac (ozet, kategori, adet) values (repeat('e', 64), 'details', 0)$$, '42501');
select pg_temp.hata_bekle($$update public.places_gunluk_sayac set adet = 0$$, '42501');
select pg_temp.hata_bekle($$delete from public.places_gunluk_sayac$$, '42501');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('e', 64), 'details', 300)$$, '42501');
select pg_temp.as_user(:G, true);
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('e', 64), 'details', 300)$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.places_gunluk_sayac$$, '42501');
select pg_temp.hata_bekle($$select public.places_sinir_artir(repeat('e', 64), 'details', 300)$$, '42501');
reset role;
do $$
begin
  assert (select relrowsecurity from pg_class where oid = 'public.places_gunluk_sayac'::regclass), 'KK3: RLS açık';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.places_sinir_artir(text, text, integer, integer, integer)'::regprocedure),
    'KK3: security definer, search_path boş';
end $$;
delete from public.places_gunluk_sayac;

-- #205 KK3: icerik_konum_osm_esle — yalnız google_30g satır, node'da yalnız 150 m içi; osm + osm_id yazılır, damga boşalır.
-- #733: way/relation sınır kutusuyla gelir (kutu ~10 m, kural 500 m: bu blokta hepsi kutuya yakın).
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('20500000-0000-4000-8000-000000000031', 'Eşleme Şehri', 'esleme-sehri', 40, 30, false);
insert into public.yerler (id, sehir_id, ad, lat, lng) values
  ('20500000-0000-4000-8000-000000000032', '20500000-0000-4000-8000-000000000031', 'Yakın Yer', 40, 30),
  ('20500000-0000-4000-8000-000000000033', '20500000-0000-4000-8000-000000000031', 'Uzak Yer', 40, 30);
insert into public.yerler (id, sehir_id, ad, lat, lng, konum_kaynagi) values
  ('20500000-0000-4000-8000-000000000034', '20500000-0000-4000-8000-000000000031', 'Elle Yer', 40, 30, 'elle');
insert into public.geziler (id, sehir_id, baslik, slug) values ('20500000-0000-4000-8000-000000000035', '20500000-0000-4000-8000-000000000031', 'Eşleme gezisi', 'esleme-gezisi');
insert into public.gezi_gunleri (id, gezi_id, sira) values ('20500000-0000-4000-8000-000000000036', '20500000-0000-4000-8000-000000000035', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, lat, lng) values ('20500000-0000-4000-8000-000000000037', '20500000-0000-4000-8000-000000000036', 1, 'Durak', 40, 30);
do $$
declare
  r jsonb;
begin
  r := public.icerik_konum_osm_esle(jsonb_build_array(
    jsonb_build_object('tablo', 'sehirler', 'id', '20500000-0000-4000-8000-000000000031', 'osm_id', 'node/1', 'lat', 40.0005, 'lng', 30),
    jsonb_build_object('tablo', 'yerler', 'id', '20500000-0000-4000-8000-000000000032', 'osm_id', 'way/2', 'lat', 40.001, 'lng', 30,
      'sinir', jsonb_build_object('minlat', 40.00095, 'minlon', 29.99995, 'maxlat', 40.00105, 'maxlon', 30.00005)),
    jsonb_build_object('tablo', 'yerler', 'id', '20500000-0000-4000-8000-000000000033', 'osm_id', 'node/3', 'lat', 40.002, 'lng', 30),
    jsonb_build_object('tablo', 'yerler', 'id', '20500000-0000-4000-8000-000000000034', 'osm_id', 'way/4', 'lat', 40, 'lng', 30,
      'sinir', jsonb_build_object('minlat', 39.99995, 'minlon', 29.99995, 'maxlat', 40.00005, 'maxlon', 30.00005)),
    jsonb_build_object('tablo', 'yerler', 'id', '20500000-0000-4000-8000-0000000000ff', 'osm_id', 'node/5', 'lat', 40, 'lng', 30),
    jsonb_build_object('tablo', 'gezi_duraklari', 'id', '20500000-0000-4000-8000-000000000037', 'osm_id', 'relation/6', 'lat', 40, 'lng', 30.001,
      'sinir', jsonb_build_object('minlat', 39.99995, 'minlon', 30.00095, 'maxlat', 40.00005, 'maxlon', 30.00105))));
  assert r = '{"yazilan": {"sehirler": 1, "yerler": 1, "gezi_duraklari": 1}, "atlanan": {"sehirler": 0, "yerler": 3, "gezi_duraklari": 0}}'::jsonb,
    format('KK3: sayılar beklenen gibi değil: %s', r);
  assert (select konum_kaynagi = 'osm' and osm_id = 'way/2' and google_fetched_at is null and lat = 40.001
            from public.yerler where id = '20500000-0000-4000-8000-000000000032'), 'KK3: kutuya ~105 m eşleşme osm olarak yazılır, damga boşalır';
  assert (select konum_kaynagi = 'google_30g' and osm_id is null and lat = 40
            from public.yerler where id = '20500000-0000-4000-8000-000000000033'), 'KK3: node 150 m dışı eşleşme yazılmaz (#733: node kuralı aynı)';
  assert (select konum_kaynagi = 'elle' and osm_id is null from public.yerler where id = '20500000-0000-4000-8000-000000000034'),
    'KK3: elle satıra dokunulmaz';
  assert (select konum_kaynagi = 'osm' and osm_id = 'node/1' from public.sehirler where id = '20500000-0000-4000-8000-000000000031'), 'KK3: şehir';
  assert (select konum_kaynagi = 'osm' and osm_id = 'relation/6' from public.gezi_duraklari where id = '20500000-0000-4000-8000-000000000037'), 'KK3: durak';
  -- İkinci çalıştırma: artık google_30g değil, atlanır (tekrar çalıştırmak güvenli).
  r := public.icerik_konum_osm_esle(jsonb_build_array(
    jsonb_build_object('tablo', 'yerler', 'id', '20500000-0000-4000-8000-000000000032', 'osm_id', 'node/9', 'lat', 40, 'lng', 30)));
  assert (r -> 'atlanan' ->> 'yerler')::int = 1 and (select osm_id = 'way/2' from public.yerler where id = '20500000-0000-4000-8000-000000000032'),
    'KK3: osm satırın üzerine yazılmaz';
  -- Bozuk girdi reddedilir.
  begin
    perform public.icerik_konum_osm_esle('[{"tablo": "places", "id": "20500000-0000-4000-8000-000000000032", "osm_id": "node/1", "lat": 40, "lng": 30}]');
    raise exception 'KK3: places tablosu kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle('[{"tablo": "yerler", "id": "20500000-0000-4000-8000-000000000033", "osm_id": "way/1;drop", "lat": 40, "lng": 30}]');
    raise exception 'KK3: bozuk osm_id kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle('{}');
    raise exception 'KK3: dizi olmayan girdi kabul edildi';
  exception when invalid_parameter_value then null;
  end;
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_konum_osm_esle('[]')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.icerik_konum_osm_esle('[]')$$, '42501');
reset role;
set role service_role;
do $$
begin
  perform public.icerik_konum_osm_esle('[]');
  raise exception 'service_role eşleştirmeyi çağırabildi';
exception when insufficient_privilege then null;
end $$;
reset role;
delete from public.sehirler where id = '20500000-0000-4000-8000-000000000031';

-- #733 KK1/KK3: icerik_konum_osm_esle alan kuralı — way/relation'da satır sınır kutusunun içindeyse 0 m (merkezi ~1 km uzak olsa da)
-- eşleşir; kutuya 600 m eşleşmez; node kuralı (merkeze 150 m) aynı; kutusuz ya da köşegeni 5 km'den büyük istek reddedilir;
-- yönetici olmayan çağıramaz. Koordinatlar uydurma. Kutu saklanmaz: yazılan yalnız lat/lng, osm_id.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('73300000-0000-4000-8000-000000000001', 'Alan Şehri', 'alan-sehri', 41, 29, false);
insert into public.yerler (id, sehir_id, ad, lat, lng) values
  ('73300000-0000-4000-8000-000000000002', '73300000-0000-4000-8000-000000000001', 'Kutu İçi Göl', 41.005, 29.012),
  ('73300000-0000-4000-8000-000000000003', '73300000-0000-4000-8000-000000000001', 'Kutuya 600 m', 41.005, 29.0272),
  ('73300000-0000-4000-8000-000000000004', '73300000-0000-4000-8000-000000000001', 'Kutuya 400 m', 41.005, 29.0248),
  ('73300000-0000-4000-8000-000000000005', '73300000-0000-4000-8000-000000000001', 'Reddedilen', 41.005, 29.01);
do $$
declare
  r jsonb;
  -- ~1,7 km × 1,1 km'lik alan; merkezi (41.005, 29.01). Doğu kenarı 29.02: 41° enleminde 0,001° boylam ~84 m.
  k jsonb := jsonb_build_object('minlat', 41, 'minlon', 29, 'maxlat', 41.01, 'maxlon', 29.02);
begin
  r := public.icerik_konum_osm_esle(jsonb_build_array(
    jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000002', 'osm_id', 'way/7331', 'lat', 41.005, 'lng', 29.01, 'sinir', k),
    jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000003', 'osm_id', 'relation/7332', 'lat', 41.005, 'lng', 29.01, 'sinir', k),
    jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000004', 'osm_id', 'way/7333', 'lat', 41.005, 'lng', 29.01, 'sinir', k)));
  assert r = '{"yazilan": {"sehirler": 0, "yerler": 2, "gezi_duraklari": 0}, "atlanan": {"sehirler": 0, "yerler": 1, "gezi_duraklari": 0}}'::jsonb,
    format('#733 KK3: sayılar beklenen gibi değil: %s', r);
  assert (select konum_kaynagi = 'osm' and osm_id = 'way/7331' and lat = 41.005 and lng = 29.01 and google_fetched_at is null
            from public.yerler where id = '73300000-0000-4000-8000-000000000002'), '#733 KK3: kutu içi (merkeze ~170 m) eşleşir, OSM konumu yazılır';
  assert (select konum_kaynagi = 'google_30g' and osm_id is null and lng = 29.0272
            from public.yerler where id = '73300000-0000-4000-8000-000000000003'), '#733 KK3: kutuya 600 m eşleşmez';
  assert (select konum_kaynagi = 'osm' and osm_id = 'way/7333' from public.yerler where id = '73300000-0000-4000-8000-000000000004'),
    '#733 KK1: kutuya 400 m (merkeze ~1,2 km) eşleşir';
  -- Node kuralı aynı: aynı uzaklıkta (kutuya 0 m olacak yerde) node merkeze 150 m'den uzaksa eşleşmez, kutu yok sayılır.
  r := public.icerik_konum_osm_esle(jsonb_build_array(
    jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'node/7334', 'lat', 41.005, 'lng', 29.0125, 'sinir', k)));
  assert (r -> 'atlanan' ->> 'yerler')::int = 1, '#733 KK1: node merkeze ~210 m eşleşmez (kutu node için kullanılmaz)';
  -- Kutusuz, köşegeni 5 km'den büyük, bozuk ya da OSM konumu dışında kalan kutu: istek reddedilir.
  begin
    perform public.icerik_konum_osm_esle(jsonb_build_array(
      jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'way/7335', 'lat', 41.005, 'lng', 29.01)));
    raise exception '#733 KK1: kutusuz way kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle(jsonb_build_array(
      jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'relation/7336', 'lat', 41.02, 'lng', 29.02,
        'sinir', jsonb_build_object('minlat', 41, 'minlon', 29, 'maxlat', 41.04, 'maxlon', 29.04))));
    raise exception '#733 KK1: köşegeni ~5,5 km kutu kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle(jsonb_build_array(
      jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'way/7337', 'lat', 41.005, 'lng', 29.01,
        'sinir', jsonb_build_object('minlat', 41.01, 'minlon', 29, 'maxlat', 41, 'maxlon', 29.02))));
    raise exception '#733 KK1: ters kutu kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle(jsonb_build_array(
      jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'way/7338', 'lat', 41.02, 'lng', 29.01, 'sinir', k)));
    raise exception '#733 KK1: kutu dışındaki OSM konumu kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.icerik_konum_osm_esle(jsonb_build_array(
      jsonb_build_object('tablo', 'yerler', 'id', '73300000-0000-4000-8000-000000000005', 'osm_id', 'way/7339', 'lat', 41.005, 'lng', 29.01,
        'sinir', jsonb_build_object('minlat', 'a', 'minlon', 29, 'maxlat', 41.01, 'maxlon', 29.02))));
    raise exception '#733 KK1: sayı olmayan kutu kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  assert (select konum_kaynagi = 'google_30g' and osm_id is null from public.yerler where id = '73300000-0000-4000-8000-000000000005'),
    '#733 KK1: reddedilen istek yazmaz';
end $$;
-- #733 KK3: yönetici olmayan (girişli kullanıcı, anonim, service_role) kutulu isteği de çağıramaz.
set role authenticated;
select pg_temp.as_user(:A);
select pg_temp.hata_bekle($$select public.icerik_konum_osm_esle('[{"tablo": "yerler", "id": "73300000-0000-4000-8000-000000000005", "osm_id": "way/7331", "lat": 41.005, "lng": 29.01, "sinir": {"minlat": 41, "minlon": 29, "maxlat": 41.01, "maxlon": 29.02}}]')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.icerik_konum_osm_esle('[{"tablo": "yerler", "id": "73300000-0000-4000-8000-000000000005", "osm_id": "way/7331", "lat": 41.005, "lng": 29.01, "sinir": {"minlat": 41, "minlon": 29, "maxlat": 41.01, "maxlon": 29.02}}]')$$, '42501');
reset role;
set role service_role;
do $$
begin
  perform public.icerik_konum_osm_esle('[{"tablo": "yerler", "id": "73300000-0000-4000-8000-000000000005", "osm_id": "way/7331", "lat": 41.005, "lng": 29.01, "sinir": {"minlat": 41, "minlon": 29, "maxlat": 41.01, "maxlon": 29.02}}]');
  raise exception '#733: service_role eşleştirmeyi çağırabildi';
exception when insufficient_privilege then null;
end $$;
reset role;
do $$
begin
  assert (select konum_kaynagi = 'google_30g' from public.yerler where id = '73300000-0000-4000-8000-000000000005'), '#733 KK3: yetkisiz çağrı yazmadı';
  assert (select not prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.icerik_konum_osm_esle(jsonb)'::regprocedure),
    '#733 KK2: security invoker, search_path boş';
  assert not has_function_privilege('authenticated', 'public.icerik_konum_osm_esle(jsonb)', 'execute')
     and not has_function_privilege('anon', 'public.icerik_konum_osm_esle(jsonb)', 'execute')
     and not has_function_privilege('service_role', 'public.icerik_konum_osm_esle(jsonb)', 'execute'), '#733 KK2: yetki aynı';
end $$;
delete from public.sehirler where id = '73300000-0000-4000-8000-000000000001';

-- #229 KK1: profil yalnız sahibine ve ortak seyahati olana görünür; seyahatten çıkınca görünmez.
insert into auth.users (id) values ('22900000-0000-4000-8000-000000000001'), ('22900000-0000-4000-8000-000000000002'), ('22900000-0000-4000-8000-000000000003');
insert into public.profiles (id, name, username) values
  ('22900000-0000-4000-8000-000000000001', 'Profil Bir', 'profil_bir'),
  ('22900000-0000-4000-8000-000000000002', 'Profil İki', 'profil_iki'),
  ('22900000-0000-4000-8000-000000000003', 'Profil Üç', 'profil_uc');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz)
  values ('22900000-0000-4000-8000-000000000010', '22900000-0000-4000-8000-000000000001', 'p229', 'Profil şehri', 40, 30, 'Europe/Istanbul');
insert into public.members (trip_id, user_id, display_name) values ('22900000-0000-4000-8000-000000000010', '22900000-0000-4000-8000-000000000002', 'Profil İki');
set role authenticated;
select pg_temp.as_user('22900000-0000-4000-8000-000000000001');
do $$
begin
  assert (select count(*) from public.profiles where id::text like '22900000-%') = 2, '#229: sahip kendini ve ortak üyeyi görür';
  assert not exists (select 1 from public.profiles where id = '22900000-0000-4000-8000-000000000003'), '#229: yabancıyı göremez';
end $$;
select pg_temp.as_user('22900000-0000-4000-8000-000000000003');
do $$
begin
  assert (select count(*) from public.profiles where id::text like '22900000-%') = 1, '#229: yabancı yalnız kendini görür';
  assert (select count(*) from public.profiles) = 1, '#229: rehber kapalı (toplu çekim yalnız kendi satırı)';
end $$;
select pg_temp.as_user(:G, true);
do $$ begin assert not exists (select 1 from public.profiles where id::text like '22900000-%'), '#229: misafir başkasının profilini göremez'; end $$;
reset role;
delete from public.members where trip_id = '22900000-0000-4000-8000-000000000010' and user_id = '22900000-0000-4000-8000-000000000002';
set role authenticated;
select pg_temp.as_user('22900000-0000-4000-8000-000000000002');
do $$
begin
  assert not exists (select 1 from public.profiles where id = '22900000-0000-4000-8000-000000000001'), '#229: seyahatten çıkınca göremez';
  assert exists (select 1 from public.profiles where id = '22900000-0000-4000-8000-000000000002'), '#229: kendini görür';
end $$;
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.ortak_seyahat_var('22900000-0000-4000-8000-000000000001')$$, '42501');
reset role;
do $$
begin
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.ortak_seyahat_var(uuid)'::regprocedure),
    '#229: yardımcı security definer, search_path boş';
end $$;
delete from public.trips where id = '22900000-0000-4000-8000-000000000010';
delete from auth.users where id::text like '22900000-%';

-- #234 KK1/KK2/KK3: seyahat silinince sohbet ve fisler klasörleri kuyruğa girer; kuyruk yalnız service_role'e açık.
insert into auth.users (id) values ('23400000-0000-4000-8000-000000000001');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('23400000-0000-4000-8000-000000000010', '23400000-0000-4000-8000-000000000001', 'p234', 'Kova şehri', 40, 30, 'Europe/Istanbul'),
  ('23400000-0000-4000-8000-000000000011', '23400000-0000-4000-8000-000000000001', 'p234', 'Kova şehri', 40, 30, 'Europe/Istanbul');
insert into storage.objects (bucket_id, name) values
  ('sohbet', '23400000-0000-4000-8000-000000000010/m1.jpg'),
  ('fisler', '23400000-0000-4000-8000-000000000010/f1.jpg'),
  ('fisler', '23400000-0000-4000-8000-000000000011/f2.jpg');
delete from public.trips where id = '23400000-0000-4000-8000-000000000010';
do $$
begin
  assert (select count(*) from public.silinecek_klasorler where trip_id = '23400000-0000-4000-8000-000000000010') = 2,
    '#234 KK2: silinen seyahat için iki satır';
  assert (select array_agg(kova order by kova) from public.silinecek_klasorler where trip_id = '23400000-0000-4000-8000-000000000010')
    = array['fisler', 'sohbet'], '#234 KK2: sohbet ve fisler';
  assert not exists (select 1 from public.silinecek_klasorler where trip_id = '23400000-0000-4000-8000-000000000011'),
    '#234 KK2: silinmeyen seyahat kuyruğa girmez';
  assert (select relrowsecurity from pg_class where oid = 'public.silinecek_klasorler'::regclass), '#234 KK1: RLS açık';
  assert not exists (select 1 from pg_policies where tablename = 'silinecek_klasorler'), '#234 KK1: politika yok';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.trips_klasor_kuyrugu()'::regprocedure),
    '#234 KK2: tetikleyici security definer, search_path boş';
end $$;
-- Hâlâ var olan seyahatin elle eklenmiş satırı listeye girmez (atlanır).
insert into public.silinecek_klasorler (kova, trip_id) values ('fisler', '23400000-0000-4000-8000-000000000011');
set role service_role;
do $$
declare
  r record;
  n int := 0;
begin
  for r in select * from public.kova_temizle_listesi(50) where trip_id::text like '23400000-%' loop
    n := n + 1;
    assert r.trip_id = '23400000-0000-4000-8000-000000000010', '#234 KK3: var olan seyahat atlanır';
    assert r.dosyalar = array['23400000-0000-4000-8000-000000000010/' || case r.kova when 'sohbet' then 'm1.jpg' else 'f1.jpg' end],
      '#234 KK3: yalnız o kova ve klasörün dosyaları';
  end loop;
  assert n = 2, '#234 KK3: iki klasör listelenir';
  assert (select count(*) from public.kova_temizle_listesi(0)) = 0, '#234 KK3: p_adet 0 boş döner';
  -- Dosya duruyorken kapanmaz (yarıda kalan tur sonraki turda devam eder).
  assert public.kova_temizle_bitir('sohbet', '23400000-0000-4000-8000-000000000010') is null, '#234 KK4: dosya varken kapanmaz';
  assert public.kova_temizle_bitir('fisler', '23400000-0000-4000-8000-000000000011') is null, '#234 KK3: var olan seyahat kapanmaz';
end $$;
reset role;
delete from storage.objects where name = '23400000-0000-4000-8000-000000000010/m1.jpg';
set role service_role;
do $$
begin
  assert public.kova_temizle_bitir('sohbet', '23400000-0000-4000-8000-000000000010'), '#234 KK3: boşalan klasör kapanır';
  assert not exists (select 1 from public.kova_temizle_listesi(50) where kova = 'sohbet' and trip_id = '23400000-0000-4000-8000-000000000010'),
    '#234 KK3: kapanan klasör yeniden listelenmez';
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('23400000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$select count(*) from public.silinecek_klasorler$$, '42501');
select pg_temp.hata_bekle($$insert into public.silinecek_klasorler (kova, trip_id) values ('sohbet', gen_random_uuid())$$, '42501');
select pg_temp.hata_bekle($$update public.silinecek_klasorler set silindi = now()$$, '42501');
select pg_temp.hata_bekle($$delete from public.silinecek_klasorler$$, '42501');
select pg_temp.hata_bekle($$select * from public.kova_temizle_listesi(50)$$, '42501');
select pg_temp.hata_bekle($$select public.kova_temizle_bitir('sohbet', '23400000-0000-4000-8000-000000000010')$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select count(*) from public.silinecek_klasorler$$, '42501');
select pg_temp.hata_bekle($$select * from public.kova_temizle_listesi(50)$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.silinecek_klasorler$$, '42501');
select pg_temp.hata_bekle($$insert into public.silinecek_klasorler (kova, trip_id) values ('sohbet', gen_random_uuid())$$, '42501');
select pg_temp.hata_bekle($$select * from public.kova_temizle_listesi(50)$$, '42501');
select pg_temp.hata_bekle($$select public.kova_temizle_bitir('sohbet', '23400000-0000-4000-8000-000000000010')$$, '42501');
reset role;
delete from public.trips where id = '23400000-0000-4000-8000-000000000011';
delete from storage.objects where name like '23400000-%';
delete from public.silinecek_klasorler where trip_id::text like '23400000-%';
delete from auth.users where id = '23400000-0000-4000-8000-000000000001';

-- #263 KK4a: authenticated kimlik veremez; verdiği değer kullanılmaz, sunucu üretir.
insert into auth.users (id) values ('26300000-0000-4000-8000-000000000001');
set role authenticated;
select pg_temp.as_user('26300000-0000-4000-8000-000000000001');
create temp table if not exists t263 (id uuid);
grant all on t263 to authenticated, service_role;
with y as (
  insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz)
  values ('26300000-0000-4000-8000-000000000010', auth.uid(), 'p263', 'Kimlik şehri', 40, 30, 'Europe/Istanbul')
  returning id)
insert into t263 select id from y;
do $$
begin
  assert (select count(*) from t263) = 1, '#263 KK1: seyahat oluşur';
  assert (select id from t263) <> '26300000-0000-4000-8000-000000000010', '#263 KK1: istemcinin verdiği kimlik kullanılmaz';
  assert not exists (select 1 from public.trips where id = '26300000-0000-4000-8000-000000000010'), '#263 KK1: verilen kimlikle satır yok';
  assert public.is_owner((select id from t263)), '#263 KK1: sahip üyeliği tetikleyiciyle gelir';
end $$;
reset role;
-- #263 KK4b: kuyruktaki kimlikle ekleme reddedilir (service_role ve sahip rolü dahil).
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('26300000-0000-4000-8000-000000000020', '26300000-0000-4000-8000-000000000001', 'p263', 'Kimlik şehri', 40, 30, 'Europe/Istanbul');
delete from public.trips where id = '26300000-0000-4000-8000-000000000020';
select pg_temp.hata_bekle($$insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('26300000-0000-4000-8000-000000000020', '26300000-0000-4000-8000-000000000001', 'p263', 'x', 40, 30, 'Europe/Istanbul')$$, '23505');
set role service_role;
select pg_temp.hata_bekle($$insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('26300000-0000-4000-8000-000000000020', '26300000-0000-4000-8000-000000000001', 'p263', 'x', 40, 30, 'Europe/Istanbul')$$, '23505');
reset role;
-- #263 KK4c: kapanmış kuyruk satırı aynı seyahat yeniden silinince açılır.
update public.silinecek_klasorler set silindi = now(), eklendi = now() - interval '3 days'
 where trip_id = '26300000-0000-4000-8000-000000000020';
-- Kimliğin yeniden doğması artık mümkün değil; tetikleyiciyi doğrudan sınamak için denetimi bu blokta atlıyoruz.
alter table public.trips disable trigger trips_b_kuyruk_denetimi;
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('26300000-0000-4000-8000-000000000020', '26300000-0000-4000-8000-000000000001', 'p263', 'x', 40, 30, 'Europe/Istanbul');
alter table public.trips enable trigger trips_b_kuyruk_denetimi;
delete from public.trips where id = '26300000-0000-4000-8000-000000000020';
do $$
begin
  assert (select count(*) from public.silinecek_klasorler
           where trip_id = '26300000-0000-4000-8000-000000000020' and silindi is null and eklendi > now() - interval '1 minute') = 2,
    '#263 KK3: kapanmış satır yeniden açılır';
  assert (select tgenabled from pg_trigger where tgname = 'trips_b_kuyruk_denetimi') = 'O', '#263 KK2: denetim yeniden açık';
end $$;
delete from public.trips where owner_id = '26300000-0000-4000-8000-000000000001';
delete from public.silinecek_klasorler where trip_id::text like '26300000-%' or trip_id in (select id from t263);
delete from auth.users where id = '26300000-0000-4000-8000-000000000001';

-- #266 KK1/KK3: seyahat kimliği hiçbir rol için değiştirilemez (authenticated sahip, service_role, tablo sahibi).
insert into auth.users (id) values ('26600000-0000-4000-8000-000000000001');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('26600000-0000-4000-8000-000000000010', '26600000-0000-4000-8000-000000000001', 'p266', 'Kimlik şehri', 40, 30, 'Europe/Istanbul');
set role authenticated;
select pg_temp.as_user('26600000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$update public.trips set id = gen_random_uuid() where id = '26600000-0000-4000-8000-000000000010'$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$update public.trips set id = gen_random_uuid() where id = '26600000-0000-4000-8000-000000000010'$$, '42501');
reset role;
select pg_temp.hata_bekle($$update public.trips set id = gen_random_uuid() where id = '26600000-0000-4000-8000-000000000010'$$, '42501');
do $$
begin
  assert exists (select 1 from public.trips where id = '26600000-0000-4000-8000-000000000010'), '#266 KK1: kimlik aynı kaldı';
end $$;
-- Kimlik dışındaki güncelleme service_role için çalışmaya devam eder.
set role service_role;
update public.trips set city_label = 'Kimlik şehri 2' where id = '26600000-0000-4000-8000-000000000010';
reset role;
do $$
begin
  assert (select city_label from public.trips where id = '26600000-0000-4000-8000-000000000010') = 'Kimlik şehri 2',
    '#266 KK1: diğer alanlar güncellenir';
end $$;

-- #266 KK2/KK3: silme kuyruğunda satır silinemez; service_role da silemez. Kapatma (update) çalışır.
delete from public.trips where id = '26600000-0000-4000-8000-000000000010';
set role service_role;
select pg_temp.hata_bekle($$delete from public.silinecek_klasorler where trip_id = '26600000-0000-4000-8000-000000000010'$$, '42501');
select public.kova_temizle_bitir('sohbet', '26600000-0000-4000-8000-000000000010');
reset role;
do $$
begin
  assert (select count(*) from public.silinecek_klasorler where trip_id = '26600000-0000-4000-8000-000000000010') = 2,
    '#266 KK2: kuyruk satırları duruyor';
  assert not has_table_privilege('service_role', 'public.silinecek_klasorler', 'delete'), '#266 KK2: service_role delete yetkisi yok';
  assert has_table_privilege('service_role', 'public.silinecek_klasorler', 'update'), '#266 KK2: service_role kapatabilir';
end $$;
delete from public.silinecek_klasorler where trip_id::text like '26600000-%';
delete from auth.users where id = '26600000-0000-4000-8000-000000000001';

-- #234 KK6: tetikleyiciden önce silinmiş seyahatlerin klasörleri kuru çalıştırmayla kuyruğa onay bekleyerek girer; silme onaydan sonra.
insert into auth.users (id) values ('23460000-0000-4000-8000-000000000001');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('23460000-0000-4000-8000-000000000010', '23460000-0000-4000-8000-000000000001', 'p2346', 'Yetim şehri', 40, 30, 'Europe/Istanbul'),
  ('23460000-0000-4000-8000-000000000040', '23460000-0000-4000-8000-000000000001', 'p2346', 'Yetim şehri', 40, 30, 'Europe/Istanbul');
insert into storage.objects (bucket_id, name, metadata) values
  ('sohbet', '23460000-0000-4000-8000-000000000010/var.jpg', '{"size": 100}'),
  ('sohbet', '23460000-0000-4000-8000-000000000020/m1.jpg', '{"size": 1048576}'),
  ('fisler', '23460000-0000-4000-8000-000000000020/f1.jpg', '{"size": 524288}'),
  ('sohbet', 'uuid-degil/x.jpg', '{"size": 10}'),
  ('avatars', '23460000-0000-4000-8000-000000000050/a.jpg', '{"size": 10}'),
  ('fisler', '23460000-0000-4000-8000-000000000030/f.jpg', '{"size": 10}');
-- C (…30) tetikleyiciyle zaten kuyrukta (onay beklemez).
insert into public.silinecek_klasorler (kova, trip_id) values ('fisler', '23460000-0000-4000-8000-000000000030');
do $$
begin
  assert not exists (select 1 from public.silinecek_klasorler where onay_bekliyor), '#234 KK6: başlangıçta onay bekleyen yok';
end $$;
set role service_role;
do $$
declare
  r record;
begin
  select * into r from public.yetim_klasorleri_kuyruga_al();
  assert r.klasor = 2 and r.dosya = 2, '#234 KK6: yalnız seyahati olmayan, kuyrukta olmayan iki klasör (sohbet + fisler)';
  assert r.mb = 1.5, '#234 KK6: toplam MB';
  assert (select count(*) from public.silinecek_klasorler where trip_id::text like '23460000-%' and yetim) = 2,
    '#234 KK6: kuru çalıştırmanın satırları yetim işaretli';
  -- Yeniden çalıştırmak aynı sayıyı verir, yeni satır yazmaz.
  select * into r from public.yetim_klasorleri_kuyruga_al();
  assert r.klasor = 2 and r.dosya = 2, '#234 KK6: kuru çalıştırma tekrarlanabilir';
  assert (select count(*) from public.silinecek_klasorler where trip_id::text like '23460000-%') = 3, '#234 KK6: tekrar yeni satır yazmaz';
  -- Onay bekleyen satırı temizleyici listelemez; var olan seyahatin ve avatars kovasının klasörü kuyrukta değil.
  assert not exists (select 1 from public.kova_temizle_listesi(50) where trip_id = '23460000-0000-4000-8000-000000000020'),
    '#234 KK6: onay bekleyen silinmez';
  assert exists (select 1 from public.kova_temizle_listesi(50) where trip_id = '23460000-0000-4000-8000-000000000030'),
    '#234 KK6: normal kuyruk çalışmaya devam eder';
end $$;
reset role;
do $$
begin
  assert not exists (select 1 from public.silinecek_klasorler where trip_id in
    ('23460000-0000-4000-8000-000000000010', '23460000-0000-4000-8000-000000000050')), '#234 KK6: var olan seyahat ve avatars kuyruğa girmez';
  assert (select count(*) from storage.objects where name like '23460000-%' or name = 'uuid-degil/x.jpg') = 6, '#234 KK6: kuru çalıştırma dosya silmez';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.yetim_klasorleri_kuyruga_al()'::regprocedure)
     and (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.yetim_klasorleri_onayla(bigint)'::regprocedure),
    '#234 KK6: fonksiyonlar security definer, search_path boş';
  -- Herkese açık loga yalnız üç sayı gider.
  assert pg_get_function_result('public.yetim_klasorleri_kuyruga_al()'::regprocedure) = 'TABLE(klasor bigint, dosya bigint, mb numeric)',
    '#234 KK6: kuru çalıştırma yalnız klasör, dosya, MB döndürür';
end $$;
set role authenticated;
select pg_temp.as_user('23460000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$select * from public.yetim_klasorleri_kuyruga_al()$$, '42501');
select pg_temp.hata_bekle($$select public.yetim_klasorleri_onayla(2)$$, '42501');
select pg_temp.hata_bekle($$update public.silinecek_klasorler set onay_bekliyor = false$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select * from public.yetim_klasorleri_kuyruga_al()$$, '42501');
select pg_temp.hata_bekle($$select public.yetim_klasorleri_onayla(2)$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select * from public.yetim_klasorleri_kuyruga_al()$$, '42501');
select pg_temp.hata_bekle($$select public.yetim_klasorleri_onayla(2)$$, '42501');
reset role;
-- Ürün 2'yi gördükten sonra kuru çalıştırma yeniden koşar ve görülmemiş bir klasör ekler: 2'lik onay reddedilir, hiçbir satır açılmaz.
insert into storage.objects (bucket_id, name, metadata) values ('sohbet', '23460000-0000-4000-8000-000000000060/y.jpg', '{"size": 10}');
set role service_role;
do $$
declare
  r record;
  v_red boolean := false;
begin
  select * into r from public.yetim_klasorleri_kuyruga_al();
  assert r.klasor = 3, '#234 KK6: yeni yetim klasör sayıya girer';
  begin
    perform public.yetim_klasorleri_onayla(2);
  exception when sqlstate 'P0001' then
    v_red := true;
  end;
  assert v_red, '#234 KK6: sayı tutmayan onay reddedilir';
  assert (select count(*) from public.silinecek_klasorler where trip_id::text like '23460000-%' and onay_bekliyor) = 3,
    '#234 KK6: reddedilen onay hiçbir satırı açmaz';
  assert not exists (select 1 from public.kova_temizle_listesi(50) where trip_id::text like '23460000-%' and trip_id <> '23460000-0000-4000-8000-000000000030'),
    '#234 KK6: reddedilen onaydan sonra temizleyici yetim listelemez';
  v_red := false;
  begin
    perform public.yetim_klasorleri_onayla(null);
  exception when sqlstate 'P0001' then
    v_red := true;
  end;
  assert v_red, '#234 KK6: sayısız onay reddedilir';
  assert public.yetim_klasorleri_onayla(3) = 3, '#234 KK6: gördüğü sayıyla onay üç satırı açar';
  assert (select count(*) from public.kova_temizle_listesi(50) where trip_id = '23460000-0000-4000-8000-000000000020') = 2,
    '#234 KK6: onaydan sonra temizleyici listeler';
  assert public.yetim_klasorleri_onayla(0) = 0, '#234 KK6: onay tekrarlanabilir';
end $$;
reset role;
-- Yetim satırlar normal silmelerin önüne geçmez: kuru çalıştırmadan sonra gelen normal satır yine önce listelenir.
insert into public.silinecek_klasorler (kova, trip_id, eklendi) values ('sohbet', '23460000-0000-4000-8000-000000000070', now() + interval '1 hour');
set role service_role;
do $$
declare
  v_normal bigint;
  v_yetim bigint;
begin
  select min(n) filter (where l.trip_id = '23460000-0000-4000-8000-000000000070'),
         min(n) filter (where l.trip_id in ('23460000-0000-4000-8000-000000000020', '23460000-0000-4000-8000-000000000060'))
    into v_normal, v_yetim
    from public.kova_temizle_listesi(50) with ordinality as l(kova, trip_id, dosyalar, n);
  assert v_normal is not null and v_yetim is not null and v_normal < v_yetim, '#234 KK6: normal satır yetimden önce gelir';
  assert (select trip_id from public.kova_temizle_listesi(1)) <> '23460000-0000-4000-8000-000000000020'
     and (select trip_id from public.kova_temizle_listesi(1)) <> '23460000-0000-4000-8000-000000000060',
    '#234 KK6: tek kişilik turda yetim gelmez';
end $$;
reset role;
-- Onay bekleyen bir satırın seyahati normal yoldan silinirse satır onay beklemez.
insert into public.silinecek_klasorler (kova, trip_id, onay_bekliyor, yetim) values ('sohbet', '23460000-0000-4000-8000-000000000040', true, true);
delete from public.trips where id = '23460000-0000-4000-8000-000000000040';
do $$
begin
  assert not exists (select 1 from public.silinecek_klasorler where trip_id = '23460000-0000-4000-8000-000000000040' and (onay_bekliyor or yetim)),
    '#234 KK6: tetikleyici onay ve yetim işaretini kaldırır';
end $$;
delete from public.trips where id = '23460000-0000-4000-8000-000000000010';
delete from storage.objects where name like '23460000-%' or name = 'uuid-degil/x.jpg';
delete from public.silinecek_klasorler where trip_id::text like '23460000-%';
delete from auth.users where id = '23460000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------- #262: Google koordinatı 30 günü geçmeden yenilenir
-- Kaynaklar places, trips (şehir + eski otel alanı) ve stays; yenileme yaşı 25 gün; aynı place_id tek istek; son deneme
-- damgası; 404 ve 30 gün boşaltması (satır silinmez); ayrı aylık sayaç; akışa düşmez; yalnız service_role.
insert into auth.users (id, is_anonymous) values ('26200000-0000-4000-8000-000000000001', false);
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at) values
  ('26200000-0000-4000-8000-000000000010', '26200000-0000-4000-8000-000000000001', 'ChIJ_262_sehir', 'Yenileme şehri', 40, 30, 'Europe/Istanbul', now() - interval '27 days'),
  ('26200000-0000-4000-8000-000000000020', '26200000-0000-4000-8000-000000000001', 'ChIJ_262_sehir2', 'Yenileme şehri', 40, 30, 'Europe/Istanbul', now());
update public.trips set hotel_place_id = 'ChIJ_262_eski', hotel_lat = 40.1, hotel_lng = 30.1, hotel_fetched_at = now() - interval '35 days'
  where id = '26200000-0000-4000-8000-000000000020';
insert into public.places (trip_id, place_id, lat, lng, google_fetched_at, note) values
  ('26200000-0000-4000-8000-000000000010', 'ChIJ_262_eski', 40.1, 30.1, now() - interval '40 days', 'kullanıcı notu'),
  ('26200000-0000-4000-8000-000000000020', 'ChIJ_262_eski', 40.1, 30.1, now() - interval '31 days', null),
  ('26200000-0000-4000-8000-000000000010', 'ChIJ_262_esik', 40.2, 30.2, now() - interval '26 days', null),
  ('26200000-0000-4000-8000-000000000010', 'ChIJ_262_taze', 40.3, 30.3, now() - interval '24 days', null),
  ('26200000-0000-4000-8000-000000000020', 'ChIJ_262_yok', 40.4, 30.4, now() - interval '28 days', 'silinmez'),
  ('26200000-0000-4000-8000-000000000020', 'ChIJ_262_suresi', 40.5, 30.5, now() - interval '33 days', 'kalır');
insert into public.stays (trip_id, place_id, lat, lng, label, google_fetched_at) values
  ('26200000-0000-4000-8000-000000000010', 'ChIJ_262_otel', 40.6, 30.6, 'Otelim', now() - interval '29 days'),
  ('26200000-0000-4000-8000-000000000010', null, 40.7, 30.7, 'Pinim', now() - interval '90 days'),
  ('26200000-0000-4000-8000-000000000020', 'ChIJ_262_eski', 40.1, 30.1, 'Aynı yer', now() - interval '32 days');
-- #584: place_id'li otelin adı label'da tutulmaz; kullanıcının adı takma_ad'dadır.
update public.stays set takma_ad = 'Otelim' where place_id = 'ChIJ_262_otel';
delete from public.changes where trip_id::text like '26200000-%';
set role service_role;
do $$
declare
  v text[];
  b record;
begin
  -- Dört kaynak tek listede; place_id tekil; en eski damga önce; place_id'siz otel (kullanıcı pini) kapsam dışı.
  select array_agg(place_id) into v from public.places_yenilenecekler(500) where place_id like 'ChIJ_262_%';
  assert v = array['ChIJ_262_eski', 'ChIJ_262_suresi', 'ChIJ_262_otel', 'ChIJ_262_yok', 'ChIJ_262_sehir', 'ChIJ_262_esik'],
    '#262: 25 günü geçen place_id''ler (places, trips, stays), en eski önce, tekil: ' || v::text;
  -- Son deneme: aynı gün ikinci kez verilmez.
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id like 'ChIJ_262_%'), '#262: o gün denenen atlanır';
  assert (select count(*) from public.places_yenileme_deneme where place_id like 'ChIJ_262_%') = 6, '#262: son deneme damgası';
  -- Dün denenmiş place_id hiç denenmemişin arkasına geçer (kalıcı hatalı satır kuyruğu kilitlemez).
  update public.places_yenileme_deneme set son_deneme = now() - interval '1 day' where place_id in ('ChIJ_262_eski', 'ChIJ_262_suresi');
  delete from public.places_yenileme_deneme where place_id = 'ChIJ_262_esik';
  select array_agg(place_id) into v from public.places_yenilenecekler(2) where place_id like 'ChIJ_262_%';
  assert v = array['ChIJ_262_esik', 'ChIJ_262_eski'], '#262: denenmemiş önce, sonra en eski: ' || v::text;
  assert (select count(*) from public.places_yenilenecekler(0)) = 0, '#262: p_adet 0 boş döner';

  -- Yazma: aynı place_id'nin places (2), trips oteli (1) ve stays (1) satırları birlikte.
  assert public.places_koordinat_yenile('ChIJ_262_eski', 40.15, 30.15) = 4, '#262: aynı place_id''nin dört satırı birlikte yazılır';
  assert (select count(*) from public.places where place_id = 'ChIJ_262_eski' and lat = 40.15 and lng = 30.15
    and google_fetched_at > now() - interval '1 minute') = 2, '#262 places: koordinat ve damga yenilenir';
  assert (select hotel_lat = 40.15 and hotel_fetched_at > now() - interval '1 minute' from public.trips
    where id = '26200000-0000-4000-8000-000000000020'), '#262 trips oteli: koordinat ve damga yenilenir';
  assert (select lat = 40.15 and google_fetched_at > now() - interval '1 minute' from public.stays where place_id = 'ChIJ_262_eski'),
    '#262 stays: koordinat ve damga yenilenir';
  assert public.places_koordinat_yenile('ChIJ_262_sehir', 40.05, 30.05) = 1, '#262 trips şehri yazılır';
  assert (select lat = 40.05 and google_fetched_at > now() - interval '1 minute' from public.trips
    where id = '26200000-0000-4000-8000-000000000010'), '#262 trips şehri: koordinat ve damga yenilenir';
  assert public.places_koordinat_yenile('ChIJ_262_otel', 40.65, 30.65) = 1, '#262 stays oteli yazılır';
  assert public.places_koordinat_yenile('ChIJ_262_eski', 41, 31) = 0, '#262: taze satıra ikinci kez yazılmaz';
  assert public.places_koordinat_yenile('ChIJ_262_taze', 41, 31) = 0, '#262: yenileme yaşına gelmemiş satıra yazılmaz';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id in ('ChIJ_262_eski', 'ChIJ_262_sehir', 'ChIJ_262_otel')),
    '#262: yenilenen listeden çıkar';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';

  -- 404: o place_id'nin koordinatı hemen boşalır; satır, place_id ve not kalır; listeden çıkar.
  select * into b from public.places_koordinat_bosalt('ChIJ_262_yok');
  assert b.yer = 1 and b.seyahat = 0 and b.otel = 0 and b.konaklama = 0, '#262 404: yalnız o place_id boşalır';
  assert (select lat is null and lng is null and note = 'silinmez' from public.places where place_id = 'ChIJ_262_yok'),
    '#262 404: satır silinmez, koordinat boş, not kalır';
  -- #329 KK6: places-yenile 404'te boşaltmadan sonra place_id'yi "bulunamadı" işaretler; boş satır olarak da geri gelmez.
  perform public.places_bulunamadi('ChIJ_262_yok');
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_262_yok'), '#262 404: listeden çıkar';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';

  -- 30. gün: süresi geçen her koordinat boşalır (places, trips şehri ve oteli, stays); taze ve place_id'siz otel kalır.
  -- #318 inceleme 4: kesilen tur 32 gün eşiğiyle çağırır; 32 günü geçen boşalır, 30–32 gün arası sonraki başarılı tura kalır.
  update public.trips set google_fetched_at = now() - interval '31 days' where id = '26200000-0000-4000-8000-000000000010';
  select * into b from public.places_koordinat_bosalt(null, 32);
  assert b.yer = 1 and b.seyahat = 0, '#262 32 gün eşiği: 33 günlük places boşalır, 31 günlük trips şehri kalır';
  assert (select lat is null and note = 'kalır' from public.places where place_id = 'ChIJ_262_suresi'), '#262 32 gün: 33 günlük koordinat boşalır';
  assert (select lat is not null from public.trips where id = '26200000-0000-4000-8000-000000000010'), '#262 32 gün: 31 günlük koordinat kalır';

  update public.trips set hotel_fetched_at = now() - interval '31 days' where id = '26200000-0000-4000-8000-000000000020';
  update public.stays set google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_262_otel';
  select * into b from public.places_koordinat_bosalt();
  assert b.yer = 0 and b.seyahat >= 1 and b.otel >= 1 and b.konaklama >= 1, '#262 30 gün: trips şehri ve oteli, stays boşalır (places yukarıda 32 günde boşaldı)';
  assert (select lat is null and note = 'kalır' from public.places where place_id = 'ChIJ_262_suresi'), '#262 30 gün: places boşalır, not kalır';
  assert (select lat is null and lng is null and city_place_id = 'ChIJ_262_sehir' and city_label = 'Yenileme şehri' from public.trips
    where id = '26200000-0000-4000-8000-000000000010'), '#262 30 gün: trips şehri boşalır, place_id ve ad kalır';
  assert (select hotel_lat is null and hotel_lng is null and hotel_place_id = 'ChIJ_262_eski' from public.trips
    where id = '26200000-0000-4000-8000-000000000020'), '#262 30 gün: trips oteli boşalır';
  assert (select lat is null and takma_ad = 'Otelim' from public.stays where place_id = 'ChIJ_262_otel'), '#262 30 gün: stays boşalır, ad kalır';
  assert (select lat = 40.7 from public.stays where label = 'Pinim'), '#262: place_id''siz otel (kullanıcı pini) boşalmaz';
  assert (select count(*) from public.places where place_id in ('ChIJ_262_eski', 'ChIJ_262_esik', 'ChIJ_262_taze') and lat is not null) = 4,
    '#262 30 gün: taze koordinat kalır';
  assert (select count(*) from public.places where trip_id::text like '26200000-%') = 6, '#262: hiçbir satır silinmez';
  -- #329 KK6: boşalan koordinat artık sıranın sonunda yeniden istenir ve yenileme boş satıra yazar (ayrıntı #329 bölümünde).
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';
  assert (select count(*) from public.places_yenilenecekler(500) where place_id in ('ChIJ_262_suresi', 'ChIJ_262_sehir')) = 2,
    '#329: boş koordinat yeniden istenir';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';
  assert public.places_koordinat_yenile('ChIJ_262_suresi', 40, 30) = 1, '#329: boşaltılan koordinata yenilemede yazılır';
  assert not exists (select 1 from public.changes where trip_id::text like '26200000-%'), '#262: yenileme ve boşaltma akışa düşmez';

  -- Aylık sayaç: sınıra kadar artar, aşacak istek bütünüyle reddedilir; günlük Places sayacına yazılmaz.
  delete from public.places_yenileme_sayac;
  assert public.places_yenileme_artir(300, 500), '#262 sayaç: 300/500';
  assert public.places_yenileme_artir(200, 500), '#262 sayaç: 500/500 sığar';
  assert not public.places_yenileme_artir(1, 500), '#262 sayaç: sınır dolunca ret';
  assert (select adet from public.places_yenileme_sayac) = 500, '#262 sayaç: ret artırmaz';
  assert not public.places_yenileme_artir(10, 5), '#262 sayaç: sınırdan büyük ilk istek ret';
  assert public.places_yenileme_durdu(), '#262: ilk durma bildirilir';
  assert not public.places_yenileme_durdu(), '#262: aynı ay ikinci durma bildirilmez';
  assert (select relrowsecurity from pg_class where oid = 'public.places_yenileme_sayac'::regclass), '#262: sayaç RLS açık';
  assert (select relrowsecurity from pg_class where oid = 'public.places_yenileme_deneme'::regclass), '#262: deneme RLS açık';
  assert not exists (select 1 from pg_policies where tablename in ('places_yenileme_sayac', 'places_yenileme_deneme')), '#262: politika yok';
  delete from public.places_yenileme_sayac;
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_262_%';
end $$;
select pg_temp.hata_bekle($$select * from public.places_yenilenecekler(501)$$, '22023');
select pg_temp.hata_bekle($$select public.places_yenileme_artir(0, 8000)$$, '22023');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_262_esik', 91, 30)$$, '22023');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('', 40, 30)$$, '22023');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt('')$$, '22023');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt(null, 29)$$, '22023');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt(null, 61)$$, '22023');
-- #332 KK6: eşik 30–32 (32'den gevşek eşik DB'nin 30 gün kuralını gevşetirdi); 32 yukarıda kabul edildi.
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt(null, 33)$$, '22023');
reset role;
-- Koordinatın yarısı boşalamaz.
select pg_temp.hata_bekle($$update public.places set lat = null where place_id = 'ChIJ_262_taze'$$, '23514');
select pg_temp.hata_bekle($$update public.trips set lng = null where id = '26200000-0000-4000-8000-000000000020'$$, '23514');
select pg_temp.hata_bekle($$update public.stays set lat = null where label = 'Pinim'$$, '23514');
-- #330: kullanıcının kendi koordinat değişikliği de artık akışa düşmez (koordinat `changes`'a hiç yazılmaz).
update public.places set lat = 40.25 where place_id = 'ChIJ_262_esik';
do $$
begin
  assert not exists (select 1 from public.changes where trip_id::text like '26200000-%' and entity = 'places' and field = 'lat'),
    '#330: kullanıcının koordinat değişikliği akışa düşmez';
end $$;
set role authenticated;
select pg_temp.as_user('26200000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$select count(*) from public.places_yenileme_sayac$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.places_yenileme_deneme$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.google_koordinatlari$$, '42501');
select pg_temp.hata_bekle($$select * from public.places_yenilenecekler(10)$$, '42501');
select pg_temp.hata_bekle($$select public.places_yenileme_artir(1, 8000)$$, '42501');
select pg_temp.hata_bekle($$select public.places_yenileme_durdu()$$, '42501');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_262_esik', 40, 30)$$, '42501');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt()$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select count(*) from public.places_yenileme_sayac$$, '42501');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_262_esik', 40, 30)$$, '42501');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt('ChIJ_262_esik')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.places_yenileme_sayac$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.places_yenileme_deneme$$, '42501');
select pg_temp.hata_bekle($$select * from public.places_yenilenecekler(10)$$, '42501');
select pg_temp.hata_bekle($$select public.places_yenileme_artir(1, 8000)$$, '42501');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_262_esik', 40, 30)$$, '42501');
select pg_temp.hata_bekle($$select * from public.places_koordinat_bosalt()$$, '42501');
reset role;
-- ---------------------------------------------------------------- #329 KK6: koordinatı boş satırlar da yenilenir
-- place_id'si dolu, koordinatı boş satır (places, trips şehri) sıranın sonunda; 20 saatte bir; 404 alan bir daha denenmez
-- (404'ten sonra yeniden eklenen yine denenir); yenileme boş satıra yazar ve 404 işaretini kaldırır; işaret akışa düşmez;
-- sayaç aynı (`places_yenileme_artir`, yukarıda sınandı); yalnız service_role.
insert into auth.users (id, is_anonymous) values ('32900000-0000-4000-8000-000000000001', false);
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at) values
  ('32900000-0000-4000-8000-000000000010', '32900000-0000-4000-8000-000000000001', 'ChIJ_329_sehir', 'Konumsuz şehir', null, null, 'Europe/Istanbul', now() - interval '45 days');
insert into public.places (trip_id, place_id, lat, lng, google_fetched_at, note) values
  ('32900000-0000-4000-8000-000000000010', 'ChIJ_329_dolu', 40.1, 30.1, now() - interval '27 days', null),
  ('32900000-0000-4000-8000-000000000010', 'ChIJ_329_bos', null, null, now() - interval '40 days', 'not kalır'),
  ('32900000-0000-4000-8000-000000000010', 'ChIJ_329_yok', null, null, now() - interval '40 days', null),
  ('32900000-0000-4000-8000-000000000010', 'ChIJ_329_bos2', null, null, now() - interval '35 days', null);
delete from public.changes where trip_id::text like '32900000-%';
set role service_role;
do $$
declare
  v text[];
begin
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_329_%';
  -- Dolu (yenileme yaşında) önce; boşlar sonda, en eski damga önce (eşitte place_id).
  select array_agg(place_id) into v from public.places_yenilenecekler(500) where place_id like 'ChIJ_329_%';
  assert v = array['ChIJ_329_dolu', 'ChIJ_329_sehir', 'ChIJ_329_bos', 'ChIJ_329_yok', 'ChIJ_329_bos2'],
    '#329 KK6: boş satırlar sıranın sonunda: ' || v::text;
  -- 20 saat kuralı: aynı gün ikinci kez verilmez; 21 saat önce denenen yeniden, 19 saat önce denenen değil.
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id like 'ChIJ_329_%'), '#329 KK6: o gün denenen atlanır';
  update public.places_yenileme_deneme set son_deneme = now() - interval '21 hours' where place_id = 'ChIJ_329_bos';
  update public.places_yenileme_deneme set son_deneme = now() - interval '19 hours' where place_id = 'ChIJ_329_bos2';
  select array_agg(place_id) into v from public.places_yenilenecekler(500) where place_id like 'ChIJ_329_%';
  assert v = array['ChIJ_329_bos'], '#329 KK6: boş satır 20 saatte bir denenir: ' || coalesce(v::text, 'boş');

  -- 404: işaret; bir daha denenmez. Mekân satırı "bulunamadı" olur (koordinat boş), satır ve not kalır.
  perform public.places_koordinat_bosalt('ChIJ_329_yok');
  assert public.places_bulunamadi('ChIJ_329_yok') = 1, '#329 KK6: 404 boş mekân satırını işaretler';
  assert (select konum_bulunamadi is not null and lat is null from public.places where place_id = 'ChIJ_329_yok'), '#329: places.konum_bulunamadi';
  assert (select bulunamadi is not null from public.places_yenileme_deneme where place_id = 'ChIJ_329_yok'), '#329: deneme.bulunamadi';
  update public.places_yenileme_deneme set son_deneme = now() - interval '3 days' where place_id like 'ChIJ_329_%';
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_329_yok'), '#329 KK6: 404 alan bir daha denenmez';
  -- 404'ten sonra yeniden eklenen (damgası 404'ten yeni) satır yine denenir.
  update public.places_yenileme_deneme set bulunamadi = now() - interval '1 hour', son_deneme = now() - interval '3 days' where place_id = 'ChIJ_329_yok';
  update public.places set google_fetched_at = now() - interval '30 minutes' where place_id = 'ChIJ_329_yok';
  assert exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_329_yok'), '#329 KK6: 404''ten sonra eklenen yine denenir';

  -- Yenileme boş satıra yazar (koordinat + damga), kullanıcı alanı kalır; 404 işaretleri kalkar; şehir de yazılır.
  assert public.places_koordinat_yenile('ChIJ_329_bos', 40.2, 30.2) = 1, '#329 KK6: boş satıra yazılır';
  assert (select lat = 40.2 and lng = 30.2 and google_fetched_at > now() - interval '1 minute' and note = 'not kalır'
    from public.places where place_id = 'ChIJ_329_bos'), '#329 KK6: koordinat ve damga, not kalır';
  assert public.places_koordinat_yenile('ChIJ_329_yok', 40.3, 30.3) = 1, '#329: bulunamadı işaretli satır başarıda yazılır';
  assert (select konum_bulunamadi is null from public.places where place_id = 'ChIJ_329_yok'), '#329: başarı places işaretini kaldırır';
  assert (select bulunamadi is null from public.places_yenileme_deneme where place_id = 'ChIJ_329_yok'), '#329: başarı deneme işaretini kaldırır';
  assert public.places_koordinat_yenile('ChIJ_329_sehir', 40.0, 30.0) = 1, '#329 KK6: koordinatı boş trips şehri yazılır';
  assert public.places_koordinat_yenile('ChIJ_329_bos', 41, 31) = 0, '#329: taze satıra ikinci kez yazılmaz';
  assert (select count(*) from public.places where trip_id = '32900000-0000-4000-8000-000000000010') = 4, '#329: hiçbir satır silinmez';
  assert not exists (select 1 from public.changes where trip_id::text like '32900000-%'), '#329: yenileme ve 404 işareti akışa düşmez';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_329_%';
end $$;
select pg_temp.hata_bekle($$select public.places_bulunamadi('')$$, '22023');
reset role;
set role authenticated;
select pg_temp.as_user('32900000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$select public.places_bulunamadi('ChIJ_329_bos')$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.google_bos_koordinatlari$$, '42501');
-- #329 inceleme 4: üye (sahip dahil) 404 işaretini değiştiremez ve eklemede veremez; işareti yalnız iş yazar.
select pg_temp.hata_bekle($$update public.places set konum_bulunamadi = now() where place_id = 'ChIJ_329_bos2'$$, '42501');
insert into public.places (trip_id, place_id, lat, lng, konum_bulunamadi, added_by) values
  ('32900000-0000-4000-8000-000000000010', 'ChIJ_329_ekle', null, null, now(), '32900000-0000-4000-8000-000000000001');
reset role;
do $$
begin
  assert (select konum_bulunamadi is null from public.places where place_id = 'ChIJ_329_ekle'), '#329: üye eklemede 404 işareti veremez';
  assert (select count(*) from public.places where place_id = 'ChIJ_329_bos2' and konum_bulunamadi is null) = 1, '#329: işaret değişmedi';
end $$;
set role authenticated;
select pg_temp.as_user('32900000-0000-4000-8000-000000000001');
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.places_bulunamadi('ChIJ_329_bos')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.places_bulunamadi('ChIJ_329_bos')$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.google_bos_koordinatlari$$, '42501');
reset role;
-- Mekânın üyesi işareti görür (uygulama "Konum bulunamadı" der); işaret yalnız bu sütunda, Google içeriği yok.
do $$
begin
  assert exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'places' and column_name = 'konum_bulunamadi'),
    '#329: places.konum_bulunamadi sütunu';
end $$;
-- ---------------------------------------------------------------- #516: gece koordinat temizliği (kapıdan bağımsız)
-- Her kaynakta bir 31 günlük (boşalır) ve bir 29 günlük (kalır) koordinat; #262'nin satırları yeniden kullanılır.
update public.places set lat = 40.3, lng = 30.3, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_262_suresi';
update public.places set lat = 40.4, lng = 30.4, google_fetched_at = now() - interval '29 days' where place_id = 'ChIJ_262_yok';
update public.trips set lat = 40.0, lng = 30.0, google_fetched_at = now() - interval '31 days' where id = '26200000-0000-4000-8000-000000000010';
update public.trips set lat = 40.2, lng = 30.2, google_fetched_at = now() - interval '29 days',
  hotel_lat = 40.1, hotel_lng = 30.1, hotel_fetched_at = now() - interval '31 days' where id = '26200000-0000-4000-8000-000000000020';
update public.stays set lat = 40.6, lng = 30.6, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_262_otel';
update public.stays set lat = 40.15, lng = 30.15, google_fetched_at = now() - interval '29 days' where place_id = 'ChIJ_262_eski';
set role service_role;
do $$
declare k public.gece_temizligi_kayit;
begin
  k := public.gece_temizligi();
  assert k.yer >= 1 and k.seyahat >= 1 and k.otel >= 1 and k.konaklama >= 1, '#516 KK1: dört kaynakta da boşaltır: ' || row_to_json(k)::text;
  assert (select lat is null and lng is null and note = 'kalır' from public.places where place_id = 'ChIJ_262_suresi'), '#516 KK4: 31 günlük places boşalır, not kalır';
  assert (select lat = 40.4 from public.places where place_id = 'ChIJ_262_yok'), '#516 KK4: 29 günlük places kalır';
  assert (select lat is null and city_place_id = 'ChIJ_262_sehir' from public.trips where id = '26200000-0000-4000-8000-000000000010'), '#516 KK4: 31 günlük trips şehri boşalır';
  assert (select lat = 40.2 and hotel_lat is null and hotel_place_id = 'ChIJ_262_eski' from public.trips where id = '26200000-0000-4000-8000-000000000020'),
    '#516 KK4: 29 günlük trips şehri kalır, 31 günlük oteli boşalır';
  assert (select lat is null and takma_ad = 'Otelim' from public.stays where place_id = 'ChIJ_262_otel'), '#516 KK4: 31 günlük stays boşalır';
  assert (select lat = 40.15 from public.stays where place_id = 'ChIJ_262_eski'), '#516 KK4: 29 günlük stays kalır';
  assert (select lat = 40.7 from public.stays where label = 'Pinim'), '#516: place_id''siz otel (kullanıcı pini) boşalmaz';
  -- KK5: çalışma kaydı yalnız sayı tutar; ikinci çalışmada boşaltılacak bir şey kalmaz.
  assert (select count(*) from public.gece_temizligi_kayit where id = k.id and yer = k.yer and seyahat = k.seyahat) = 1, '#516 KK5: kayıt yazılır';
  k := public.gece_temizligi();
  assert k.yer = 0 and k.seyahat = 0 and k.otel = 0 and k.konaklama = 0, '#516: ikinci çalışma boş: ' || row_to_json(k)::text;
  assert not exists (select 1 from public.changes where trip_id::text like '26200000-%' and field in ('lat', 'lng', 'hotel_lat', 'hotel_lng')
    and at > now() - interval '1 minute' and new = 'null'::jsonb), '#516: boşaltma akışa düşmez';
end $$;
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.gece_temizligi()$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.gece_temizligi_kayit$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.gece_temizligi()$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.gece_temizligi_kayit$$, '42501');
reset role;
-- ---------------------------------------------------------------- #205 Parça 1: içerik tablolarında 30 günü geçen Google koordinatı
-- KK1: gece temizliği `sehirler`, `yerler`, `gezi_duraklari`'ndaki 30 günü geçen google_30g satırın lat/lng'sini boşaltır; satır,
-- ad, place_id ve damga kalır; 29 günlük, osm ve elle satıra dokunmaz. KK3: `konum_kaynagi_kontrol()` gece kaydına yalnız sayı
-- olarak yazılır ve boşaltmadan sonra `suresi_gecen` her tabloda 0. KK2: "Seyahatime al" konumsuz durağı konumsuz mekan olarak
-- kopyalar. Yetki: boşaltma fonksiyonunu yalnız postgres (gece işi) çalıştırır.
-- KK4: ilk boşaltma (20261218100000) bir gece işi çalışması olarak kaydedilir; sayılar `gece_temizligi_kayit`'ın ilk satırında.
do $$
begin
  assert (select konum_kontrol is not null and icerik_sehir >= 0 and icerik_yer >= 0 and icerik_durak >= 0
    from public.gece_temizligi_kayit order by id limit 1), 'P1 KK4: ilk boşaltmanın sayıları gece kaydında';
end $$;
insert into public.sehirler (id, ad, slug, lat, lng, yayin, google_fetched_at) values
  ('20590000-0000-4000-8000-000000000001', 'Eski Şehir P1', 'eski-sehir-p1', 40, 30, true, now() - interval '31 days'),
  ('20590000-0000-4000-8000-000000000002', 'Taze Şehir P1', 'taze-sehir-p1', 41, 31, true, now() - interval '29 days');
insert into public.sehirler (id, ad, slug, lat, lng, yayin, konum_kaynagi, osm_id) values
  ('20590000-0000-4000-8000-000000000003', 'OSM Şehir P1', 'osm-sehir-p1', 42, 32, true, 'osm', 'relation/205');
insert into public.yerler (id, sehir_id, ad, place_id, lat, lng, yayin, google_fetched_at) values
  ('20590000-0000-4000-8000-000000000011', '20590000-0000-4000-8000-000000000001', 'Eski Yer P1', 'ChIJ_p1_eski_yer', 40.1, 30.1, true, now() - interval '31 days'),
  ('20590000-0000-4000-8000-000000000012', '20590000-0000-4000-8000-000000000001', 'Taze Yer P1', 'ChIJ_p1_taze_yer', 40.2, 30.2, true, now() - interval '29 days');
insert into public.yerler (id, sehir_id, ad, lat, lng, yayin, konum_kaynagi) values
  ('20590000-0000-4000-8000-000000000013', '20590000-0000-4000-8000-000000000001', 'Elle Yer P1', 40.3, 30.3, true, 'elle');
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('20590000-0000-4000-8000-000000000021', '20590000-0000-4000-8000-000000000001', 'Parça 1 gezisi', 'parca-1-gezisi', true);
insert into public.gezi_gunleri (id, gezi_id, sira) values ('20590000-0000-4000-8000-000000000022', '20590000-0000-4000-8000-000000000021', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, place_id, lat, lng, google_fetched_at) values
  ('20590000-0000-4000-8000-000000000031', '20590000-0000-4000-8000-000000000022', 1, 'Eski Durak P1', 'ChIJ_p1_eski_durak', 40.4, 30.4, now() - interval '31 days'),
  ('20590000-0000-4000-8000-000000000032', '20590000-0000-4000-8000-000000000022', 2, 'Taze Durak P1', 'ChIJ_p1_taze_durak', 40.5, 30.5, now() - interval '29 days');
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, lat, lng, konum_kaynagi, osm_id) values
  ('20590000-0000-4000-8000-000000000033', '20590000-0000-4000-8000-000000000022', 3, 'OSM Durak P1', 40.6, 30.6, 'osm', 'node/205');
do $$
begin
  -- Ön koşul: kontrol 30 günü geçen dolu koordinatı sayar.
  assert (public.konum_kaynagi_kontrol() -> 'gezi_duraklari' ->> 'suresi_gecen')::int >= 1, 'ön koşul: süresi geçen durak sayılır';
  -- Koordinat ikisi birlikte boş olur.
  begin
    update public.yerler set lat = null where id = '20590000-0000-4000-8000-000000000012';
    raise exception 'P1: yalnız lat boşaltılabildi';
  exception when check_violation then null;
  end;
  -- Gün 30–60.
  begin
    perform public.icerik_koordinat_bosalt(29);
    raise exception 'P1: 29 gün kabul edildi';
  exception when invalid_parameter_value then null;
  end;
end $$;
set role service_role;
do $$
declare
  k public.gece_temizligi_kayit;
  t text;
  a text;
begin
  -- KK1 · KK3: gece işi (#516 `gece_temizligi()`) içerik adımını da çalıştırır; sayılar aynı kayıtta.
  k := public.gece_temizligi();
  assert k.icerik_sehir >= 1 and k.icerik_yer >= 1 and k.icerik_durak >= 1, 'P1 KK1: üç tabloda da boşaltır: ' || row_to_json(k)::text;
  -- KK3: kontrol gece kaydında, yalnız sayı; boşaltmadan sonra süresi geçen dolu koordinat yok.
  assert (select array_agg(x order by x) from jsonb_object_keys(k.konum_kontrol) x) = array['gezi_duraklari', 'sehirler', 'yerler'], 'P1 KK3: üç tablo: ' || k.konum_kontrol::text;
  for t in select jsonb_object_keys(k.konum_kontrol) loop
    assert (select array_agg(x order by x) from jsonb_object_keys(k.konum_kontrol -> t) x)
      = array['elle', 'google_30g', 'konumsuz', 'osm', 'suresi_gecen', 'toplam'], 'P1 KK3: yalnız sayaçlar: ' || t;
    for a in select jsonb_object_keys(k.konum_kontrol -> t) loop
      assert jsonb_typeof(k.konum_kontrol -> t -> a) = 'number', 'P1 KK3: yalnız sayı: ' || t || '.' || a;
    end loop;
    assert (k.konum_kontrol -> t ->> 'suresi_gecen')::int = 0, 'P1 KK3: boşaltmadan sonra süresi geçen 0: ' || t;
    assert (k.konum_kontrol -> t ->> 'konumsuz')::int >= 1, 'P1 KK3: konumsuz sayılır: ' || t;
  end loop;
  assert (select count(*) from public.gece_temizligi_kayit where id = k.id and konum_kontrol is not null) = 1, 'P1 KK3: kayıt yazılır';
  -- İkinci gece: boşaltılacak bir şey kalmaz.
  k := public.gece_temizligi();
  assert k.icerik_sehir = 0 and k.icerik_yer = 0 and k.icerik_durak = 0, 'P1: ikinci çalışma boş: ' || row_to_json(k)::text;
end $$;
reset role;
do $$
begin
  -- KK1: satır silinmez; ad, place_id, kaynak ve damga kalır (damga boşaltmayla yenilenmez).
  assert (select lat is null and lng is null and ad = 'Eski Şehir P1' and yayin and konum_kaynagi = 'google_30g'
    and google_fetched_at < now() - interval '30 days' from public.sehirler where id = '20590000-0000-4000-8000-000000000001'), 'P1 KK1: eski şehir boşalır, damga kalır';
  assert (select lat = 41 from public.sehirler where id = '20590000-0000-4000-8000-000000000002'), 'P1 KK1: 29 günlük şehir kalır';
  assert (select lat = 42 and konum_kaynagi = 'osm' from public.sehirler where id = '20590000-0000-4000-8000-000000000003'), 'P1 KK1: osm şehre dokunulmaz';
  assert (select lat is null and lng is null and place_id = 'ChIJ_p1_eski_yer' and google_fetched_at < now() - interval '30 days'
    from public.yerler where id = '20590000-0000-4000-8000-000000000011'), 'P1 KK1: eski yer boşalır';
  assert (select lat = 40.2 from public.yerler where id = '20590000-0000-4000-8000-000000000012'), 'P1 KK1: 29 günlük yer kalır';
  assert (select lat = 40.3 and konum_kaynagi = 'elle' from public.yerler where id = '20590000-0000-4000-8000-000000000013'), 'P1 KK1: elle yere dokunulmaz';
  assert (select lat is null and lng is null and ad = 'Eski Durak P1' and sira = 1 and place_id = 'ChIJ_p1_eski_durak'
    from public.gezi_duraklari where id = '20590000-0000-4000-8000-000000000031'), 'P1 KK1: eski durak boşalır, sırası kalır';
  assert (select lat = 40.5 from public.gezi_duraklari where id = '20590000-0000-4000-8000-000000000032'), 'P1 KK1: 29 günlük durak kalır';
  assert (select lat = 40.6 from public.gezi_duraklari where id = '20590000-0000-4000-8000-000000000033'), 'P1 KK1: osm durağa dokunulmaz';
  assert (select count(*) from public.gezi_duraklari where gezi_gun_id = '20590000-0000-4000-8000-000000000022') = 3, 'P1 KK1: durak silinmez';
  -- Yeni koordinat (hat yeniden yükleme) yeni damga alır.
  update public.gezi_duraklari set lat = 40.41, lng = 30.41 where id = '20590000-0000-4000-8000-000000000031';
  assert (select google_fetched_at > now() - interval '1 minute' from public.gezi_duraklari where id = '20590000-0000-4000-8000-000000000031'),
    'P1: yeni koordinat yeni damga';
end $$;
-- KK2: yayındaki konumsuz durak herkese okunur (çökmez: lat/lng null döner).
set role anon;
do $$
begin
  assert (select lat is null and lng is null from public.sehirler where id = '20590000-0000-4000-8000-000000000001'), 'P1 KK2: anon konumsuz şehri okur';
  assert (select lat is null from public.yerler where id = '20590000-0000-4000-8000-000000000011'), 'P1 KK2: anon konumsuz yeri okur';
end $$;
reset role;
-- KK2: "Seyahatime al" konumsuz durağı konumsuz mekan (#318/#329 "konumu güncellenemeyen") ve durak olarak kopyalar; damga taşınır.
set role authenticated;
select pg_temp.as_user(:YS);
do $$
declare
  v uuid;
  p public.places;
begin
  v := public.geziden_seyahat_ac(
    '{"name": "Konumsuz", "city_place_id": "ChIJ_p1_sehir", "city_label": "Eski Şehir P1", "lat": null, "lng": null, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(
      jsonb_build_object('place_id', 'ChIJ_p1_eski_durak', 'lat', null, 'lng', null, 'google_fetched_at', now() - interval '31 days', 'dk', 45),
      jsonb_build_object('place_id', 'ChIJ_p1_taze_durak', 'lat', 40.5, 'lng', 30.5, 'google_fetched_at', now() - interval '29 days', 'dk', 45)),
    '[{"gun": 1, "place_id": "ChIJ_p1_eski_durak", "order_key": "a"}, {"gun": 1, "place_id": "ChIJ_p1_taze_durak", "order_key": "b"}]');
  select * into p from public.places where trip_id = v and place_id = 'ChIJ_p1_eski_durak';
  assert p.lat is null and p.lng is null, 'P1 KK2: konumsuz mekan';
  assert p.google_fetched_at < now() - interval '30 days', 'P1 KK2: damga taşınır';
  assert (select count(*) from public.stops where trip_id = v) = 2, 'P1 KK2: iki durak da güne girer';
  assert (select lat is null from public.trips where id = v), 'P1 KK2: şehir konumu boşsa seyahat konumsuz açılır';
  assert (select lat = 40.5 from public.places where trip_id = v and place_id = 'ChIJ_p1_taze_durak'), 'P1 KK2: konumlu mekan aynı';
  delete from public.trips where id = v;
end $$;
-- Yetki: boşaltma ve kontrol yalnız postgres.
select pg_temp.hata_bekle($$select * from public.icerik_koordinat_bosalt(30)$$, '42501');
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select * from public.icerik_koordinat_bosalt(30)$$, '42501');
select pg_temp.hata_bekle($$select public.konum_kaynagi_kontrol()$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select * from public.icerik_koordinat_bosalt(30)$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select * from public.icerik_koordinat_bosalt(30)$$, '42501');
select pg_temp.hata_bekle($$select public.konum_kaynagi_kontrol()$$, '42501');
reset role;
-- #642 (#640 incelemesi, M-G): `gece_temizligi_icerik` tetikleyicisi içerik adımının hatasını yutar. İçerik adımı düşer (burada
-- bir satırı boşalttıktan sonra) → yalnız o adım geri alınır; places adımı kalır, içerik sayıları 0, `konum_kontrol` boş (null).
begin;
create or replace function public.icerik_koordinat_bosalt(p_gun integer default 30)
returns table (sehir integer, yer integer, durak integer)
language plpgsql security definer set search_path = ''
as $$
begin
  update public.yerler set lat = null, lng = null where id = '20590000-0000-4000-8000-000000000012';
  raise exception 'test: içerik adımı düştü';
end;
$$;
update public.places set lat = 40.31, lng = 30.31, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_262_suresi';
set role service_role;
do $$
declare k public.gece_temizligi_kayit;
begin
  k := public.gece_temizligi();
  assert k.yer >= 1, '#642: içerik adımı düşünce places adımı kalır: ' || row_to_json(k)::text;
  assert k.icerik_sehir = 0 and k.icerik_yer = 0 and k.icerik_durak = 0, '#642: içerik sayıları 0: ' || row_to_json(k)::text;
  assert k.konum_kontrol is null, '#642: konum_kontrol boş yazılır';
end $$;
reset role;
do $$
begin
  assert (select lat is null from public.places where place_id = 'ChIJ_262_suresi'), '#642: places boşaltması kalır';
  assert (select lat = 40.2 from public.yerler where id = '20590000-0000-4000-8000-000000000012'), '#642: düşen içerik adımının yazdığı geri alınır';
  assert (select count(*) from public.gece_temizligi_kayit k
    where k.id = (select max(id) from public.gece_temizligi_kayit) and k.konum_kontrol is null and k.yer >= 1) = 1, '#642: kayıt yazılır, konum_kontrol boş';
end $$;
rollback;
delete from public.sehirler where id in ('20590000-0000-4000-8000-000000000001', '20590000-0000-4000-8000-000000000002', '20590000-0000-4000-8000-000000000003');
-- #642 KK3 · KK5: içerik şehrinden kurulan seyahatte şehir koordinatının damgası şehrin kendi damgasıdır, now() değil. Eski istemci
-- damga göndermese de sunucu aynı Google kimlikli içerik şehrinden bulur; istemcinin daha taze damgası şehrinkini geçemez. 30 günü
-- geçen damgada şehir koordinatı boş yazılır.
insert into public.sehirler (id, ad, slug, lat, lng, yayin, place_id, tz, google_fetched_at) values
  ('64200000-0000-4000-8000-000000000011', 'Damgalı Şehir', 'damgali-sehir-642', 41.1, 29.1, true, 'ChIJ_642_sehir_taze', 'Europe/Istanbul', now() - interval '10 days'),
  ('64200000-0000-4000-8000-000000000012', 'Eski Damgalı Şehir', 'eski-damgali-sehir-642', 41.2, 29.2, true, 'ChIJ_642_sehir_eski', 'Europe/Istanbul', now() - interval '31 days');
set role authenticated;
select pg_temp.as_user(:YS);
do $$
declare
  v uuid;
  t public.trips;
begin
  v := public.geziden_seyahat_ac(
    '{"name": "Damga 642", "city_place_id": "ChIJ_642_sehir_taze", "city_label": "Damgalı Şehir", "lat": 41.1, "lng": 29.1, "tz": "Europe/Istanbul"}', 1, '[]', '[]');
  select * into t from public.trips where id = v;
  assert t.lat = 41.1 and t.google_fetched_at between now() - interval '10 days 1 minute' and now() - interval '9 days 23 hours',
    '#642 KK3: seyahat şehri şehrin damgasını alır: ' || t.google_fetched_at::text;
  delete from public.trips where id = v;
  v := public.geziden_seyahat_ac(jsonb_build_object('name', 'Damga 642', 'city_place_id', 'ChIJ_642_sehir_taze', 'city_label', 'Damgalı Şehir',
    'lat', 41.1, 'lng', 29.1, 'tz', 'Europe/Istanbul', 'google_fetched_at', now()), 1, '[]', '[]');
  assert (select google_fetched_at < now() - interval '9 days' from public.trips where id = v), '#642 KK3: istemcinin taze damgası şehrinkini geçemez';
  delete from public.trips where id = v;
  v := public.geziden_seyahat_ac(
    '{"name": "Damga 642", "city_place_id": "ChIJ_642_sehir_eski", "city_label": "Eski Damgalı Şehir", "lat": 41.2, "lng": 29.2, "tz": "Europe/Istanbul"}', 1, '[]', '[]');
  assert (select lat is null and lng is null and google_fetched_at < now() - interval '30 days' from public.trips where id = v),
    '#642 KK3: 30 günü geçen şehir damgasında koordinat boş';
  delete from public.trips where id = v;
  -- Eşleşen içerik şehri yoksa istemcinin damgası (gelecek tarihli olamaz); o da yoksa now().
  v := public.geziden_seyahat_ac(jsonb_build_object('name', 'Damga 642', 'city_place_id', 'ChIJ_642_baska', 'city_label', 'Başka',
    'lat', 41.3, 'lng', 29.3, 'tz', 'Europe/Istanbul', 'google_fetched_at', now() - interval '3 days'), 1, '[]', '[]');
  assert (select lat = 41.3 and google_fetched_at between now() - interval '3 days 1 minute' and now() - interval '2 days 23 hours'
    from public.trips where id = v), '#642 KK3: istemcinin gönderdiği şehir damgası';
  delete from public.trips where id = v;
  v := public.geziden_seyahat_ac(jsonb_build_object('name', 'Damga 642', 'city_place_id', 'ChIJ_642_baska', 'city_label', 'Başka',
    'lat', 41.3, 'lng', 29.3, 'tz', 'Europe/Istanbul', 'google_fetched_at', now() + interval '10 days'), 1, '[]', '[]');
  assert (select google_fetched_at <= now() from public.trips where id = v), '#642 KK3: gelecek tarihli damga now()''a iner';
  delete from public.trips where id = v;
  -- Geçersiz damga metni işlemi düşürmez: damgasız sayılır (now()); mekanın geçersiz damgası da.
  v := public.geziden_seyahat_ac(jsonb_build_object('name', 'Damga 642', 'city_place_id', 'ChIJ_642_baska', 'city_label', 'Başka',
    'lat', 41.3, 'lng', 29.3, 'tz', 'Europe/Istanbul', 'google_fetched_at', 'bozuk'), 1,
    '[{"place_id": "ChIJ_642_mekan", "lat": 41.3, "lng": 29.3, "google_fetched_at": "bozuk"}]', '[]');
  assert (select lat = 41.3 and google_fetched_at > now() - interval '1 minute' from public.trips where id = v), '#642: geçersiz şehir damgası now()';
  assert (select google_fetched_at > now() - interval '1 minute' from public.places where trip_id = v), '#642: geçersiz mekan damgası now()';
  delete from public.trips where id = v;
end $$;
reset role;
delete from public.sehirler where id in ('64200000-0000-4000-8000-000000000011', '64200000-0000-4000-8000-000000000012');
-- ---------------------------------------------------------------- #663: 30 gün kuralı, damga takibi (#658 incelemesi)
insert into public.sehirler (id, ad, slug, lat, lng, yayin, place_id, tz, google_fetched_at) values
  ('66300000-0000-4000-8000-000000000001', 'Damga Şehri 663', 'damga-sehri-663', 41.5, 29.5, true, 'ChIJ_663_sehir', 'Europe/Istanbul', now() - interval '5 days');
-- KK1 · KK5: damgası 30 günü geçmiş `bilinen` öğesi koordinatsız döner; öğe (place_id) ve kategori kalır. Taze öğe damgasını korur.
do $$
declare
  b jsonb := public.bilinen_temizle(jsonb_build_object(
    'ChIJ-663-eski-00001', jsonb_build_object('kategori', 'museum', 'lat', 40.1, 'lng', 30.1, 'google_fetched_at', now() - interval '31 days'),
    'ChIJ-663-taze-00002', jsonb_build_object('kategori', 'park', 'lat', 40.2, 'lng', 30.2, 'google_fetched_at', now() - interval '29 days')), now());
begin
  assert b ? 'ChIJ-663-eski-00001' and b -> 'ChIJ-663-eski-00001' ->> 'kategori' = 'museum'
    and b -> 'ChIJ-663-eski-00001' -> 'lat' = 'null' and b -> 'ChIJ-663-eski-00001' -> 'lng' = 'null'
    and (b -> 'ChIJ-663-eski-00001' ->> 'google_fetched_at')::timestamptz < now() - interval '30 days',
    '#663 KK1: eski damgalı öğe koordinatsız döner; place_id, kategori ve eski damga kalır: ' || b::text;
  assert (b -> 'ChIJ-663-taze-00002' ->> 'lat')::float = 40.2
    and (b -> 'ChIJ-663-taze-00002' ->> 'google_fetched_at')::timestamptz < now() - interval '28 days', '#663 KK1: taze öğe damgasıyla kalır';
  -- Varsayılan damga (kayıtta now()) yalnız damgasız öğeye; eski damga varsayılanla tazelenmez.
  assert public.bilinen_temizle(b, now()) = b, '#663 KK1: ikinci temizlik aynı';
end $$;

-- KK3 · KK5: "Seyahatime al"da elle verilen taze damga durağın eski damgasını geçemez; 30 günü geçtiyse mekan koordinatsız.
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('66300000-0000-4000-8000-000000000021', '66300000-0000-4000-8000-000000000001', 'Damga gezisi 663', 'damga-gezisi-663', true);
insert into public.gezi_gunleri (id, gezi_id, sira) values ('66300000-0000-4000-8000-000000000022', '66300000-0000-4000-8000-000000000021', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, place_id, lat, lng, google_fetched_at) values
  ('66300000-0000-4000-8000-000000000031', '66300000-0000-4000-8000-000000000022', 1, 'Eski Durak 663', 'ChIJ_663_durak_eski', 41.51, 29.51, now() - interval '31 days'),
  ('66300000-0000-4000-8000-000000000032', '66300000-0000-4000-8000-000000000022', 2, 'Taze Durak 663', 'ChIJ_663_durak_taze', 41.52, 29.52, now() - interval '10 days');
-- Çok gezili durum: aynı place_id başka (eski) bir gezide 31 günlük damgayla, taze gezide 5 günlük damgayla duruyor.
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('66300000-0000-4000-8000-000000000041', '66300000-0000-4000-8000-000000000001', 'Eski gezi 663', 'eski-gezi-663', true),
  ('66300000-0000-4000-8000-000000000051', '66300000-0000-4000-8000-000000000001', 'Taze gezi 663', 'taze-gezi-663', true);
insert into public.gezi_gunleri (id, gezi_id, sira) values
  ('66300000-0000-4000-8000-000000000042', '66300000-0000-4000-8000-000000000041', 1),
  ('66300000-0000-4000-8000-000000000052', '66300000-0000-4000-8000-000000000051', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, place_id, lat, lng, google_fetched_at) values
  ('66300000-0000-4000-8000-000000000043', '66300000-0000-4000-8000-000000000042', 1, 'Ortak Eski 663', 'ChIJ_663_ortak', 41.54, 29.54, now() - interval '31 days'),
  ('66300000-0000-4000-8000-000000000053', '66300000-0000-4000-8000-000000000052', 1, 'Ortak Taze 663', 'ChIJ_663_ortak', 41.55, 29.55, now() - interval '5 days');
set role authenticated;
select pg_temp.as_user(:YS);
do $$
declare
  v uuid;
  p public.places;
begin
  v := public.geziden_seyahat_ac(
    '{"name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(
      jsonb_build_object('place_id', 'ChIJ_663_durak_eski', 'lat', 41.51, 'lng', 29.51, 'google_fetched_at', now(), 'dk', 45),
      jsonb_build_object('place_id', 'ChIJ_663_durak_taze', 'lat', 41.52, 'lng', 29.52, 'dk', 45),
      jsonb_build_object('place_id', 'ChIJ_663_gezide_yok', 'lat', 41.53, 'lng', 29.53, 'google_fetched_at', now() - interval '3 days', 'dk', 45)),
    '[{"gun": 1, "place_id": "ChIJ_663_durak_eski", "order_key": "a"}]');
  select * into p from public.places where trip_id = v and place_id = 'ChIJ_663_durak_eski';
  assert p.lat is null and p.lng is null and p.google_fetched_at < now() - interval '30 days',
    '#663 KK3: elle verilen taze damga durağın eski damgasını geçemez, koordinat boş: ' || row_to_json(p)::text;
  assert (select count(*) from public.stops where trip_id = v) = 1, '#663 KK3: konumsuz mekan yine güne girer';
  select * into p from public.places where trip_id = v and place_id = 'ChIJ_663_durak_taze';
  assert p.lat = 41.52 and p.google_fetched_at between now() - interval '10 days 1 minute' and now() - interval '9 days 23 hours',
    '#663 KK3: damga göndermeyen istemcide durağın damgası (now() değil): ' || row_to_json(p)::text;
  select * into p from public.places where trip_id = v and place_id = 'ChIJ_663_gezide_yok';
  assert p.lat = 41.53 and p.google_fetched_at between now() - interval '3 days 1 minute' and now() - interval '2 days 23 hours',
    '#663 KK3: gezide olmayan mekanda istemcinin damgası';
  delete from public.trips where id = v;
  -- Çok gezili: `gezi_id` gelince yalnız o gezinin durağına bakılır; eski gezideki eski damga taze geziden alınan seyahati
  -- koordinatsız yazdırmaz. Elle verilen taze damga yine o gezinin durağının damgasını geçemez.
  v := public.geziden_seyahat_ac(
    '{"gezi_id": "66300000-0000-4000-8000-000000000051", "name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(jsonb_build_object('place_id', 'ChIJ_663_ortak', 'lat', 41.55, 'lng', 29.55, 'google_fetched_at', now(), 'dk', 45)), '[]');
  select * into p from public.places where trip_id = v and place_id = 'ChIJ_663_ortak';
  assert p.lat = 41.55 and p.google_fetched_at between now() - interval '5 days 1 minute' and now() - interval '4 days 23 hours',
    '#663 KK3: seçilen gezinin durağının damgası, başka gezininki değil: ' || row_to_json(p)::text;
  delete from public.trips where id = v;
  -- Eski geziden alınınca o gezinin eski damgası: koordinat boş.
  v := public.geziden_seyahat_ac(
    '{"gezi_id": "66300000-0000-4000-8000-000000000041", "name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(jsonb_build_object('place_id', 'ChIJ_663_ortak', 'lat', 41.54, 'lng', 29.54, 'google_fetched_at', now(), 'dk', 45)), '[]');
  assert (select lat is null and google_fetched_at < now() - interval '30 days' from public.places where trip_id = v and place_id = 'ChIJ_663_ortak'),
    '#663 KK3: eski gezinin durağı eski damgayla, koordinatsız';
  delete from public.trips where id = v;
  -- gezi_id gelmezse (eski istemci) ya da geçersizse güvenli taraf: bütün gezilerin en eski damgası.
  v := public.geziden_seyahat_ac(
    '{"gezi_id": "bozuk", "name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(jsonb_build_object('place_id', 'ChIJ_663_ortak', 'lat', 41.55, 'lng', 29.55, 'google_fetched_at', now(), 'dk', 45)), '[]');
  assert (select lat is null and google_fetched_at < now() - interval '30 days' from public.places where trip_id = v and place_id = 'ChIJ_663_ortak'),
    '#663 KK3: gezi_id yoksa bütün gezilerin en eski damgası (güvenli taraf)';
  delete from public.trips where id = v;
  -- Geçerli biçimde ama eşleşmeyen gezi_id: seçilen gezide durak yoksa bütün gezilerin en eski damgasına düşülür; istemcinin now()'ı
  -- kazanmaz. (a) var olmayan bir gezinin rasgele uuid'si.
  v := public.geziden_seyahat_ac(
    '{"gezi_id": "6630dead-beef-4000-8000-00000000abcd", "name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(jsonb_build_object('place_id', 'ChIJ_663_durak_eski', 'lat', 41.51, 'lng', 29.51, 'google_fetched_at', now(), 'dk', 45)), '[]');
  assert (select lat is null and google_fetched_at < now() - interval '30 days' from public.places where trip_id = v and place_id = 'ChIJ_663_durak_eski'),
    '#663 KK3: rasgele gezi_id ile damga eski kalır, koordinat boş';
  delete from public.trips where id = v;
  -- (b) var olan ama bu place_id'yi taşımayan başka bir gezinin id'si (durak yalnız "Damga gezisi 663"te, 31 günlük).
  v := public.geziden_seyahat_ac(
    '{"gezi_id": "66300000-0000-4000-8000-000000000051", "name": "Damga 663", "city_place_id": "ChIJ_663_sehir", "city_label": "Damga Şehri 663", "lat": 41.5, "lng": 29.5, "tz": "Europe/Istanbul"}', 1,
    jsonb_build_array(jsonb_build_object('place_id', 'ChIJ_663_durak_eski', 'lat', 41.51, 'lng', 29.51, 'google_fetched_at', now(), 'dk', 45)), '[]');
  assert (select lat is null and google_fetched_at < now() - interval '30 days' from public.places where trip_id = v and place_id = 'ChIJ_663_durak_eski'),
    '#663 KK3: başka gezinin id''siyle damga eski kalır, koordinat boş';
  delete from public.trips where id = v;
end $$;

-- KK4 · KK5: "Tekrar kur" (istemci, `tekrarSehri` + `sehirKonumu`) yeni seyahati kaynağın şehir damgasıyla yazar; burada yalnız
-- veritabanının bu damgayı now()'a çevirmediği sınanır. İstemcinin damgayı taşıdığının asıl kanıtı Jest testi:
-- `src/features/sihirbaz/__tests__/tekrarDamga663.test.ts`.
do $$
declare
  kaynak uuid;
  yeni uuid;
  d timestamptz;
begin
  insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at)
    values (auth.uid(), 'ChIJ_663_sehir', 'Damga Şehri 663', 41.5, 29.5, 'Europe/Istanbul', now() - interval '20 days')
    returning id, google_fetched_at into kaynak, d;
  insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at)
    select auth.uid(), t.city_place_id, t.city_label, t.lat, t.lng, t.tz, t.google_fetched_at from public.trips t where t.id = kaynak
    returning id into yeni;
  assert (select google_fetched_at = d and lat = 41.5 from public.trips where id = yeni), '#663 KK4: Tekrar kur kaynağın eski şehir damgasını taşır';
  delete from public.trips where id in (kaynak, yeni);
end $$;
reset role;

-- KK2 · KK5: gece adımı `bilinen` taslaktaki süresi geçmiş koordinatları boşaltır, sayısını kayda yazar; ikinci çalışma bir şey
-- değiştirmez. Taslağın `updated_at`'i oynamaz.
insert into public.sehir_rehberi_taslak (sehir_id, bolumler, bilinen, updated_at) values ('66300000-0000-4000-8000-000000000001', '[]',
  jsonb_build_object(
    'ChIJ-663-eski-00001', jsonb_build_object('kategori', 'museum', 'lat', 40.1, 'lng', 30.1, 'google_fetched_at', now() - interval '31 days'),
    'ChIJ-663-eski-00003', jsonb_build_object('kategori', 'cafe', 'lat', 40.3, 'lng', 30.3, 'google_fetched_at', now() - interval '45 days'),
    'ChIJ-663-taze-00002', jsonb_build_object('kategori', 'park', 'lat', 40.2, 'lng', 30.2, 'google_fetched_at', now() - interval '29 days'),
    'ChIJ-663-bos-000004', jsonb_build_object('kategori', 'store', 'lat', null, 'lng', null, 'google_fetched_at', null)),
  '2026-01-01T00:00:00Z');
-- Ön koşul: bütün taslaklarda boşalacak öğe yalnız bu taslağın iki eski öğesi (sayı kesin olsun).
do $$ begin
  assert (select sum(public.bilinen_suresi_gecen_sayi(bilinen)) from public.sehir_rehberi_taslak) = 2, '#663 ön koşul: boşalacak iki öğe';
end $$;
set role service_role;
do $$
declare
  k public.gece_temizligi_kayit;
begin
  k := public.gece_temizligi();
  assert k.bilinen = 2, '#663 KK2: gece adımı süresi geçen iki öğeyi boşaltır: ' || row_to_json(k)::text;
  assert (select count(*) from public.gece_temizligi_kayit where id = k.id and bilinen = k.bilinen) = 1, '#663 KK2: sayı kayda yazılır';
  k := public.gece_temizligi();
  assert k.bilinen = 0, '#663 KK5: ikinci çalışma bir şey değiştirmez: ' || row_to_json(k)::text;
end $$;
reset role;
do $$
declare
  t public.sehir_rehberi_taslak;
begin
  select * into t from public.sehir_rehberi_taslak where sehir_id = '66300000-0000-4000-8000-000000000001';
  assert t.bilinen -> 'ChIJ-663-eski-00001' -> 'lat' = 'null' and t.bilinen -> 'ChIJ-663-eski-00001' -> 'lng' = 'null'
    and t.bilinen -> 'ChIJ-663-eski-00003' -> 'lat' = 'null' and t.bilinen -> 'ChIJ-663-eski-00003' ->> 'kategori' = 'cafe'
    and (t.bilinen -> 'ChIJ-663-eski-00003' ->> 'google_fetched_at')::timestamptz < now() - interval '44 days',
    '#663 KK2: süresi geçen öğeler koordinatsız, öğe ve damgası kalır: ' || t.bilinen::text;
  assert (t.bilinen -> 'ChIJ-663-taze-00002' ->> 'lat')::float = 40.2, '#663 KK2: taze öğe kalır';
  assert t.bilinen ? 'ChIJ-663-bos-000004', '#663 KK2: koordinatsız öğe kalır';
  assert t.updated_at = '2026-01-01T00:00:00Z', '#663 KK2: taslağın updated_at''i değişmez';
end $$;
-- Adım düşerse yalnız kendi yazdıkları geri alınır: places adımı kalır, `bilinen` boş (null) yazılır (#642 içerik adımıyla aynı düzen).
begin;
create or replace function public.bilinen_koordinat_bosalt() returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  update public.sehir_rehberi_taslak set bilinen = '{}' where sehir_id = '66300000-0000-4000-8000-000000000001';
  raise exception 'test: bilinen adımı düştü';
end;
$$;
update public.places set lat = 40.31, lng = 30.31, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_262_suresi';
set role service_role;
do $$
declare k public.gece_temizligi_kayit;
begin
  k := public.gece_temizligi();
  assert k.yer >= 1, '#663 KK2: bilinen adımı düşünce places adımı kalır: ' || row_to_json(k)::text;
  assert k.bilinen is null, '#663 KK2: bilinen sayısı boş yazılır';
  assert k.konum_kontrol is not null, '#663 KK2: içerik adımı etkilenmez';
end $$;
reset role;
do $$
begin
  assert (select lat is null from public.places where place_id = 'ChIJ_262_suresi'), '#663 KK2: places boşaltması kalır';
  assert (select bilinen ? 'ChIJ-663-taze-00002' from public.sehir_rehberi_taslak where sehir_id = '66300000-0000-4000-8000-000000000001'),
    '#663 KK2: düşen bilinen adımının yazdığı geri alınır';
end $$;
rollback;
-- Yetki: adım yalnız postgres (gece işi).
set role service_role;
select pg_temp.hata_bekle($$select public.bilinen_koordinat_bosalt()$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.bilinen_koordinat_bosalt()$$, '42501');
reset role;
delete from public.sehir_rehberi_taslak where sehir_id = '66300000-0000-4000-8000-000000000001';
delete from public.sehirler where id = '66300000-0000-4000-8000-000000000001';
-- ---------------------------------------------------------------- #345 KK1: kapak atfı (geziler, sehirler, yerler)
-- Okuma ve yazma satırın mevcut kuralıyla aynı: yayındaki satırın atfı herkese görünür, taslağınki görünmez; yalnız admin yazar.
-- Biçim denetimi: yalnız yazar / lisans / kaynak_url, yazar zorunlu, kaynak https.
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif) values
  ('34500000-0000-4000-8000-000000000001', 'Atıf Açık', 'atif-acik', 39.7, 30.5, true, 'https://upload.wikimedia.org/wikipedia/commons/sehirler-a.webp',
    '{"yazar": "Ayşe Y.", "lisans": "CC BY-SA 4.0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:A.jpg"}'),
  ('34500000-0000-4000-8000-000000000002', 'Atıf Taslak', 'atif-taslak', 39.7, 30.5, false, 'https://upload.wikimedia.org/wikipedia/commons/sehirler-b.webp', '{"yazar": "Tripmate"}');
insert into public.yerler (id, sehir_id, ad, lat, lng, yayin, kapak_url, kapak_atif) values
  ('34500000-0000-4000-8000-000000000011', '34500000-0000-4000-8000-000000000001', 'Yayındaki yer', 39.7, 30.5, true, 'https://upload.wikimedia.org/wikipedia/commons/yerler-a.webp',
    '{"yazar": "Ali K.", "lisans": "CC0", "kaynak_url": null}'),
  ('34500000-0000-4000-8000-000000000012', '34500000-0000-4000-8000-000000000001', 'Taslak yer', 39.7, 30.5, false, 'https://upload.wikimedia.org/wikipedia/commons/yerler-b.webp',
    '{"yazar": "Tripmate"}');
insert into public.geziler (id, sehir_id, baslik, slug, yayin, kapak_url, kapak_atif) values
  ('34500000-0000-4000-8000-000000000021', '34500000-0000-4000-8000-000000000001', 'Yayındaki gezi', 'atif-gezi-acik', true, 'https://upload.wikimedia.org/wikipedia/commons/geziler-a.webp',
    '{"yazar": "Veli D.", "lisans": "CC BY 2.0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:B.jpg"}'),
  ('34500000-0000-4000-8000-000000000022', '34500000-0000-4000-8000-000000000001', 'Taslak gezi', 'atif-gezi-taslak', false, null, null);
-- Biçim dışı atıf reddedilir (tablo sahibi için de).
select pg_temp.hata_bekle($$update public.yerler set kapak_atif = '{"lisans": "CC0"}' where id = '34500000-0000-4000-8000-000000000011'$$, '23514');
select pg_temp.hata_bekle($$update public.yerler set kapak_atif = '{"yazar": "  "}' where id = '34500000-0000-4000-8000-000000000011'$$, '23514');
select pg_temp.hata_bekle($$update public.geziler set kapak_atif = '{"yazar": "X", "foto": "y"}' where id = '34500000-0000-4000-8000-000000000021'$$, '23514');
select pg_temp.hata_bekle($$update public.sehirler set kapak_atif = '{"yazar": "X", "kaynak_url": "http://ornek"}' where slug = 'atif-acik'$$, '23514');
select pg_temp.hata_bekle($$update public.sehirler set kapak_atif = '"Tripmate"' where slug = 'atif-acik'$$, '23514');
set role anon;
do $$
begin
  assert (select kapak_atif ->> 'yazar' from public.sehirler where slug = 'atif-acik') = 'Ayşe Y.', '#345: yayındaki şehrin atfı okunur';
  assert (select kapak_atif ->> 'lisans' from public.yerler where id = '34500000-0000-4000-8000-000000000011') = 'CC0', '#345: yayındaki yerin atfı okunur';
  assert (select kapak_atif ->> 'kaynak_url' from public.geziler where slug = 'atif-gezi-acik') like 'https://commons.%', '#345: yayındaki gezinin atfı okunur';
  assert not exists (select 1 from public.sehirler where slug = 'atif-taslak'), '#345: taslak şehrin atfı görünmez';
  assert not exists (select 1 from public.yerler where id = '34500000-0000-4000-8000-000000000012'), '#345: taslak yerin atfı görünmez';
  assert not exists (select 1 from public.geziler where slug = 'atif-gezi-taslak'), '#345: taslak gezi görünmez';
end $$;
update public.yerler set kapak_atif = '{"yazar": "Saldırgan"}' where id = '34500000-0000-4000-8000-000000000011';
reset role;
set role authenticated;
select pg_temp.as_user('26200000-0000-4000-8000-000000000001');
update public.geziler set kapak_atif = '{"yazar": "Saldırgan"}' where slug = 'atif-gezi-acik';
update public.sehirler set kapak_atif = null where slug = 'atif-acik';
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.yerler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yerler-c.webp', kapak_atif = '{"yazar": "Tripmate"}' where id = '34500000-0000-4000-8000-000000000012';
update public.geziler set kapak_atif = null where slug = 'atif-gezi-taslak';
reset role;
do $$
begin
  assert (select kapak_atif ->> 'yazar' from public.yerler where id = '34500000-0000-4000-8000-000000000011') = 'Ali K.', '#345: anon atıf yazamaz';
  assert (select kapak_atif ->> 'yazar' from public.geziler where slug = 'atif-gezi-acik') = 'Veli D.', '#345: sıradan hesap atıf yazamaz';
  assert (select kapak_atif is not null from public.sehirler where slug = 'atif-acik'), '#345: sıradan hesap atfı silemez';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yerler-c.webp' and kapak_atif = '{"yazar": "Tripmate"}' from public.yerler where id = '34500000-0000-4000-8000-000000000012'),
    '#345: admin kapağı değiştirir, atıf Tripmate olur';
end $$;
-- #345 KK2: içerik hattı Commons kapağını yazar. Boş kapak yazılır; dolu kapak yalnız taslak satırda ve Commons'tan
-- geldiyse değişir (Ece'nin kapağı ve yayındaki kapak ezilmez); yer gezinin şehrinden; uygulama rolleri çağıramaz.
insert into public.yerler (id, sehir_id, ad, lat, lng, yayin, place_id, kapak_url, kapak_atif) values
  ('34500000-0000-4000-8000-000000000013', '34500000-0000-4000-8000-000000000001', 'Kapaksız taslak', 39.7, 30.5, false, 'ChIJ_345_bos', null, null),
  ('34500000-0000-4000-8000-000000000014', '34500000-0000-4000-8000-000000000002', 'Başka şehir', 39.7, 30.5, false, 'ChIJ_345_bos', null, null),
  ('34500000-0000-4000-8000-000000000015', '34500000-0000-4000-8000-000000000001', 'Commons taslak', 39.7, 30.5, false, 'ChIJ_345_commons', 'https://upload.wikimedia.org/wikipedia/commons/eski.jpg',
    '{"yazar": "Eski", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:Eski.jpg"}');
update public.yerler set place_id = 'ChIJ_345_tripmate' where id = '34500000-0000-4000-8000-000000000012';
update public.yerler set place_id = 'ChIJ_345_yayinda' where id = '34500000-0000-4000-8000-000000000011';
do $$
declare
  a constant jsonb := '{"yazar": "Commons Yazarı", "lisans": "CC BY-SA 4.0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:Yeni.jpg"}';
  r jsonb;
begin
  r := public.icerik_kapak_yaz(jsonb_build_object(
    'sehir_slug', 'atif-acik', 'gezi_slug', 'atif-gezi-taslak',
    'gezi', jsonb_build_object('kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-g.jpg', 'kapak_atif', a),
    'sehir', jsonb_build_object('kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-s.jpg', 'kapak_atif', a),
    'yerler', jsonb_build_array(
      jsonb_build_object('place_id', 'ChIJ_345_bos', 'kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-1.jpg', 'kapak_atif', a),
      jsonb_build_object('place_id', 'ChIJ_345_commons', 'kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-2.jpg', 'kapak_atif', a),
      jsonb_build_object('place_id', 'ChIJ_345_tripmate', 'kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-3.jpg', 'kapak_atif', a),
      jsonb_build_object('place_id', 'ChIJ_345_yayinda', 'kapak_url', 'https://upload.wikimedia.org/wikipedia/commons/yeni-4.jpg', 'kapak_atif', a))));
  assert (r ->> 'yazilan')::int = 3, '#345 KK2: gezi + 2 yer yazılır, sonuç ' || r::text;
  assert jsonb_array_length(r -> 'atlanan') = 3, '#345 KK2: yayındaki şehir, Tripmate ve yayındaki yer atlanır';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yeni-g.jpg' and kapak_atif = a from public.geziler where slug = 'atif-gezi-taslak'), '#345 KK2: boş gezi kapağı yazılır';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/sehirler-a.webp' from public.sehirler where slug = 'atif-acik'), '#345 KK2: yayındaki şehrin kapağı ezilmez';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yeni-1.jpg' from public.yerler where id = '34500000-0000-4000-8000-000000000013'), '#345 KK2: boş yer kapağı yazılır';
  assert (select kapak_url is null from public.yerler where id = '34500000-0000-4000-8000-000000000014'), '#345 KK2: başka şehirdeki aynı place_id yazılmaz';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yeni-2.jpg' from public.yerler where id = '34500000-0000-4000-8000-000000000015'), '#345 KK2: taslaktaki Commons kapağı yenilenir';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yerler-c.webp' from public.yerler where id = '34500000-0000-4000-8000-000000000012'), '#345 KK2: Ece''nin (Tripmate) kapağı ezilmez';
  assert (select kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/yerler-a.webp' from public.yerler where id = '34500000-0000-4000-8000-000000000011'), '#345 KK2: yayındaki yerin kapağı ezilmez';
end $$;
select pg_temp.hata_bekle($$select public.icerik_kapak_yaz('{"sehir_slug": "yok-boyle"}')$$, '22023');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_kapak_yaz('{"sehir_slug": "atif-acik"}')$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.icerik_kapak_yaz('{"sehir_slug": "atif-acik"}')$$, '42501');
reset role;
delete from public.sehirler where id::text like '34500000-%';

delete from public.trips where id::text like '26200000-%';
delete from public.changes where trip_id::text like '26200000-%';
delete from auth.users where id = '26200000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------- #314: gezi yayınlanınca durak yerleri de yayına girer
-- Y1, Y2 durakta ve taslak; Y3 durakta ama elle yayından kaldırılmış; Y4 durakta değil (taslak kalır).
-- Y5: Y1'le aynı place_id ama başka (yayındaki) şehirde; gezi açılınca taslak kalmalı.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values
  ('31400000-0000-4000-8000-000000000020', 'Öteki Şehir', 'oteki-sehir-314', 40, 30, true);
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.yerler (id, sehir_id, place_id, ad, lat, lng, yayin) values
  ('31400000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000001', 'ChIJ_314_yer_bir', 'Y1', 39.7, 30.5, false),
  ('31400000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-000000000001', 'ChIJ_314_yer_iki', 'Y2', 39.7, 30.5, false),
  ('31400000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-000000000001', 'ChIJ_314_yer_uc', 'Y3', 39.7, 30.5, true),
  ('31400000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-000000000001', 'ChIJ_314_yer_dort', 'Y4', 39.7, 30.5, false),
  ('31400000-0000-4000-8000-000000000005', '31400000-0000-4000-8000-000000000020', 'ChIJ_314_yer_bir', 'Y5', 40, 30, false);
update public.yerler set yayin = false where id = '31400000-0000-4000-8000-000000000003';
insert into public.geziler (id, sehir_id, baslik, slug) values
  ('31400000-0000-4000-8000-000000000010', '11111111-1111-4111-8111-000000000001', 'Gezi 314', 'gezi-314');
insert into public.gezi_gunleri (id, gezi_id, sira) values ('31400000-0000-4000-8000-000000000011', '31400000-0000-4000-8000-000000000010', 1);
insert into public.gezi_duraklari (gezi_gun_id, sira, place_id, ad, lat, lng) values
  ('31400000-0000-4000-8000-000000000011', 1, 'ChIJ_314_yer_bir', 'Y1', 39.7, 30.5),
  ('31400000-0000-4000-8000-000000000011', 2, 'ChIJ_314_yer_iki', 'Y2', 39.7, 30.5),
  ('31400000-0000-4000-8000-000000000011', 3, 'ChIJ_314_yer_bir', 'Y1 tekrar', 39.7, 30.5),
  ('31400000-0000-4000-8000-000000000011', 4, 'ChIJ_314_yer_uc', 'Y3', 39.7, 30.5),
  ('31400000-0000-4000-8000-000000000011', 5, null, 'Yersiz durak', 39.7, 30.5);
do $$
begin
  assert (select yayindan_kaldirildi from public.yerler where id = '31400000-0000-4000-8000-000000000003'), '#314 KK2: yayından alınan yer işaretlenir';
  assert not (select yayindan_kaldirildi from public.yerler where id = '31400000-0000-4000-8000-000000000001'), '#314 KK2: taslak doğan yer işaretsiz';
  assert public.gezi_yayina_girecek_yer_sayisi('31400000-0000-4000-8000-000000000010') = 2, '#314 KK3: sayaç Y1 ve Y2 (tekrar sayılmaz, kaldırılan ve yersiz durak yok)';
end $$;
-- Yayından önce: sıradan hesap taslak yerleri görmez, sayaç 0 döner.
select pg_temp.as_email(:B, 'b@ornek.com');
do $$
begin
  assert (select count(*) from public.yerler where id::text like '31400000-%') = 0, '#314 KK5: yayın öncesi taslak yer görünmez';
  assert public.gezi_yayina_girecek_yer_sayisi('31400000-0000-4000-8000-000000000010') = 0, '#314: admin olmayan sayaçta taslak göremez';
end $$;
-- Admin olmayan geziyi yayınlayamaz (RLS), yerler değişmez.
update public.geziler set yayin = true where id = '31400000-0000-4000-8000-000000000010';
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert (select count(*) from public.yerler where id::text like '31400000-%' and yayin) = 0, '#314: admin olmayan yayınlayamaz'; end $$;
update public.geziler set yayin = true where id = '31400000-0000-4000-8000-000000000010';
select pg_temp.as_email(:B, 'b@ornek.com');
do $$
begin
  assert (select count(*) from public.yerler where id in ('31400000-0000-4000-8000-000000000001', '31400000-0000-4000-8000-000000000002')) = 2,
    '#314 KK1/KK5: gezi yayınlanınca durak yerleri görünür';
  assert (select count(*) from public.yerler where id = '31400000-0000-4000-8000-000000000003') = 0, '#314 KK2/KK5: elle kaldırılan yer gizli kalır';
  assert (select count(*) from public.yerler where id = '31400000-0000-4000-8000-000000000004') = 0, '#314: durakta olmayan taslak yer gizli kalır';
  assert (select count(*) from public.yerler where id = '31400000-0000-4000-8000-000000000005') = 0, '#314: başka şehirdeki aynı place_id gizli kalır';
end $$;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert not (select yayin from public.yerler where id = '31400000-0000-4000-8000-000000000005'), '#314: başka şehirdeki aynı place_id taslak kalır'; end $$;
-- KK4: gezi yayından kalkınca yerler yayında kalır; yeniden yayında elle kaldırılan yine açılmaz.
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.geziler set yayin = false where id = '31400000-0000-4000-8000-000000000010';
do $$ begin assert (select count(*) from public.yerler where id::text like '31400000-%' and yayin) = 2, '#314 KK4: gezi kalkınca yerler yayında kalır'; end $$;
update public.yerler set yayin = false where id = '31400000-0000-4000-8000-000000000002';
update public.geziler set yayin = true where id = '31400000-0000-4000-8000-000000000010';
do $$
begin
  assert not (select yayin from public.yerler where id = '31400000-0000-4000-8000-000000000002'), '#314 KK2: sonradan elle kaldırılan da geri alınmaz';
  assert not (select yayin from public.yerler where id = '31400000-0000-4000-8000-000000000003'), '#314 KK2: kaldırılan yer ikinci yayında da kapalı';
end $$;
-- Elle yeniden yayına alınan yerin işareti kalkar.
update public.yerler set yayin = true where id = '31400000-0000-4000-8000-000000000003';
do $$ begin assert not (select yayindan_kaldirildi from public.yerler where id = '31400000-0000-4000-8000-000000000003'), '#314 KK2: yeniden yayında işaret kalkar'; end $$;
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.gezi_yayini_yerleri_ac()$$, '42501');
reset role;
delete from public.geziler where id = '31400000-0000-4000-8000-000000000010';
delete from public.yerler where id::text like '31400000-%';
delete from public.sehirler where id = '31400000-0000-4000-8000-000000000020';

-- ---------------------------------------------------------------- #401 KK2–KK4: il önerileri
-- Yayındaki listenin görünür satırlarını herkes okur; taslak liste ve gizli satır yalnız admin'e görünür; yalnız admin yazar.
-- Yükleme yalnız içerik hattının (postgres); yayındaki listeye yazmaz. Sıralama tek çağrıda 1..n olur.
select public.icerik_il_taslak_yukle('{"il": "Deneme", "slug": "il-deneme", "oneriler": [
  {"sira": 1, "ad": "Göl", "kategori": "doga", "amaclar": ["doga"], "ilce": "Merkez", "merkeze_km": 9, "neden": "Kısa yürüyüş", "osm": "node/1", "lat": 40.6, "lng": 31.6},
  {"sira": 2, "ad": "Çarşı", "kategori": "carsi", "amaclar": [], "neden": "Esnaf sokakları", "place_id": "ChIJ_401_b"},
  {"sira": 3, "ad": "Müze", "kategori": "muze", "amaclar": ["kultur_tarih"], "neden": "Yağmurlu gün"}]}'::jsonb);
do $$
begin
  assert (select degistiren = 'rehber' and not yayinda from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK3: yükleme taslak, Rehber yazdı';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 3, '#401 KK3: 3 yer yüklendi';
end $$;
-- Biçim dışı satır reddedilir: bilinmeyen kategori, 90 karakteri aşan neden, geçersiz amaç, yinelenen sıra.
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori) values ('il-deneme', 9, 'X', 'gece')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, neden) values ('il-deneme', 9, 'X', 'doga', repeat('a', 91))$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, amaclar) values ('il-deneme', 9, 'X', 'doga', '{deniz}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori) values ('il-deneme', 1, 'X', 'doga')$$, '23505');
-- Taslak liste: anon ve sıradan hesap görmez, yazamaz.
set role anon;
do $$
begin
  assert not exists (select 1 from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK2: taslak liste anon''a görünmez';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-deneme'), '#401 KK2: taslak satır anon''a görünmez';
end $$;
select pg_temp.hata_bekle($$select public.il_oneri_sirala('il-deneme', '{}')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{}'::jsonb)$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:A);
update public.il_listeleri set yayinda = true where il_slug = 'il-deneme';
reset role;
do $$ begin assert (select not yayinda from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK2: sıradan hesap listeyi yayınlayamaz, yayinda hâlâ false'; end $$;
set role authenticated;
select pg_temp.as_user(:A);
update public.il_oneriler set ad = 'Saldırgan' where il_slug = 'il-deneme';
delete from public.il_oneriler where il_slug = 'il-deneme';
delete from public.il_listeleri where il_slug = 'il-deneme';
reset role;
do $$
begin
  assert exists (select 1 from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK2: sıradan hesap listeyi silemez';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 3, '#401 KK2: sıradan hesap satır silemez';
end $$;
set role authenticated;
select pg_temp.as_user(:A);
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori) values ('il-deneme', 4, 'X', 'doga')$$, '42501');
select pg_temp.hata_bekle($$select public.il_oneri_sirala('il-deneme', '{}')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{}'::jsonb)$$, '42501');
do $$ begin assert not exists (select 1 from public.il_oneriler where il_slug = 'il-deneme'), '#401 KK2: taslak satır sıradan hesaba görünmez'; end $$;
-- Admin: okur, gizler, ekler, sıralar, yayınlar; her değişiklik "son değişiklik"i BO'ya çevirir.
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme' and ad <> 'Saldırgan') = 3, '#401 KK2: sıradan hesap yazamadı, admin taslağı okur'; end $$;
update public.il_oneriler set gorunur = false where il_slug = 'il-deneme' and sira = 3;
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, primary_type) values ('il-deneme', 4, 'Yeni yer', 'manzara', 'ChIJ_401_d', 'park');
select public.il_oneri_sirala('il-deneme', array(select id from public.il_oneriler where il_slug = 'il-deneme' order by sira desc));
select pg_temp.hata_bekle($$select public.il_oneri_sirala('il-deneme', array(select id from public.il_oneriler where il_slug = 'il-deneme' and sira > 1))$$, '22023');
update public.il_listeleri set yayinda = true, yayinlandi_at = now() where il_slug = 'il-deneme';
do $$
begin
  assert (select sira from public.il_oneriler where ad = 'Yeni yer' and il_slug = 'il-deneme') = 1, '#401 KK4: sürüklenen sıra 1..n yazıldı';
  assert (select array_agg(sira order by sira) from public.il_oneriler where il_slug = 'il-deneme') = '{1,2,3,4}', '#401 KK4: sıra ardışık';
  assert (select degistiren = 'yonetim' from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK4: son değişiklik BO';
  assert (select yayinda from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK4: admin yayınladı';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 4, '#401 KK4: admin yayındaki listenin bütün satırlarını okur';
  assert exists (select 1 from public.il_oneriler where il_slug = 'il-deneme' and not gorunur), '#401 KK4: admin yayındaki listede gizli satırı okur';
end $$;
reset role;
-- Yayındaki liste sıradan hesaba görünür: yazma politikası burada ölçülür (taslakta satır zaten görünmez).
set role authenticated;
select pg_temp.as_user(:A);
do $$ begin assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 3, '#401 KK2: sıradan hesap yayındaki görünür satırları görür'; end $$;
update public.il_oneriler set gorunur = false, ad = 'x' where il_slug = 'il-deneme';
delete from public.il_oneriler where il_slug = 'il-deneme';
update public.il_listeleri set yayinda = false where il_slug = 'il-deneme';
delete from public.il_listeleri where il_slug = 'il-deneme';
reset role;
do $$
begin
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 4, '#401 KK2: sıradan hesap yayındaki satırı silemez';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme' and gorunur) = 3, '#401 KK2: sıradan hesap yayındaki satırı gizleyemez';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-deneme' and ad = 'x'), '#401 KK2: sıradan hesap yayındaki satırın adını değiştiremez';
  assert (select yayinda from public.il_listeleri where il_slug = 'il-deneme'), '#401 KK2: sıradan hesap yayındaki listeyi geri çekemez';
end $$;
-- Yayında: herkes görünür satırları okur, gizli satır görünmez; yükleme yayındaki listeye yazmaz.
set role anon;
do $$
begin
  assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 3, '#401 KK2: yayındaki listenin görünür satırları okunur';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-deneme' and ad = 'Müze'), '#401 KK4: gizli yer görünmez';
end $$;
reset role;
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{"il": "Deneme", "slug": "il-deneme", "oneriler": []}'::jsonb)$$, '55000');
do $$ begin assert (select count(*) from public.il_oneriler where il_slug = 'il-deneme') = 4, '#401 KK3: yayındaki listeye dokunulmaz'; end $$;
delete from public.il_listeleri where il_slug = 'il-deneme';

-- ---------------------------------------------------------------- #974: il satırının Google konumu (KK1, KK2, KK5)
-- OSM'siz ve place_id'li satırın konumu Google'dan (google_30g, damga yükleme anı); OSM'li satır Google konumu alamaz.
-- Konum anon ve sıradan hesaba yalnız bugünkü okuma yolundan (yayındaki listenin görünür satırı) döner; yazamazlar.
-- places-yenile sırası kullanıcı tablolarından sonra; 30 günü geçen konum gece temizliğinde boşalır (satır, place_id, metin kalır).
select set_config('test.r974', public.icerik_il_taslak_yukle('{"il": "Konum", "slug": "il-974", "oneriler": [
  {"sira": 1, "ad": "Göl", "kategori": "doga", "neden": "OSM", "osm": "node/974", "place_id": "ChIJ_974_osm", "lat": 40.6, "lng": 31.6},
  {"sira": 2, "ad": "Arasta", "kategori": "carsi", "neden": "Google", "place_id": "ChIJ_974_il_eski", "lat": 40.4, "lng": 31.0, "konum_kaynagi": "google_30g"},
  {"sira": 3, "ad": "Yayla", "kategori": "doga", "neden": "Google taze", "place_id": "ChIJ_974_il_taze", "lat": 40.5, "lng": 31.1, "konum_kaynagi": "google_30g"},
  {"sira": 4, "ad": "Şelale", "kategori": "doga", "neden": "Google boşalmış", "place_id": "ChIJ_974_il_bos", "lat": 40.3, "lng": 31.3, "konum_kaynagi": "google_30g"},
  {"sira": 5, "ad": "Kale", "kategori": "tarih", "neden": "Kullanıcıda da var", "place_id": "ChIJ_974_kullanici", "lat": 40.2, "lng": 31.2, "konum_kaynagi": "google_30g"},
  {"sira": 6, "ad": "Han", "kategori": "tarih", "neden": "Konumsuz", "place_id": "ChIJ_974_konumsuz"}]}'::jsonb)::text, false);
do $$
declare r jsonb := current_setting('test.r974')::jsonb;
begin
  assert r ->> 'yer' = '6' and r ->> 'konum' = '5' and r ->> 'osm_konum' = '1' and r ->> 'google_konum' = '4', '#974 KK1: dönüş yalnız sayı: ' || r::text;
  assert (select konum_kaynagi = 'osm' and google_fetched_at is null from public.il_oneriler where place_id = 'ChIJ_974_osm'), '#974 KK1: OSM satırı osm, damgasız';
  assert (select konum_kaynagi = 'google_30g' and lat = 40.4 and google_fetched_at > now() - interval '1 minute'
    from public.il_oneriler where place_id = 'ChIJ_974_il_eski'), '#974 KK1: Google satırı google_30g, damga yükleme anı';
  assert (select konum_kaynagi is null and lat is null and google_fetched_at is null from public.il_oneriler where place_id = 'ChIJ_974_konumsuz'),
    '#974 KK1: konumsuz satır kaynaksız';
end $$;
-- OSM'li satır Google konumu alamaz; OSM'siz satır OSM konumu sayılamaz; Google konumu damgasız ve place_id'siz olamaz.
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{"il": "Konum", "slug": "il-974x", "oneriler": [{"sira": 1, "ad": "X", "kategori": "doga", "osm": "node/1", "place_id": "ChIJ_974_x", "lat": 40, "lng": 30, "konum_kaynagi": "google_30g"}]}'::jsonb)$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{"il": "Konum", "slug": "il-974x", "oneriler": [{"sira": 1, "ad": "X", "kategori": "doga", "place_id": "ChIJ_974_x", "lat": 40, "lng": 30}]}'::jsonb)$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_taslak_yukle('{"il": "Konum", "slug": "il-974x", "oneriler": [{"sira": 1, "ad": "X", "kategori": "doga", "lat": 40, "lng": 30, "konum_kaynagi": "google_30g"}]}'::jsonb)$$, '22023');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng, konum_kaynagi) values ('il-974', 9, 'X', 'doga', 'ChIJ_974_x', 40, 30, 'google_30g')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, osm, place_id, lat, lng, konum_kaynagi, google_fetched_at) values ('il-974', 9, 'X', 'doga', 'node/2', 'ChIJ_974_x', 40, 30, 'google_30g', now())$$, '23514');
do $$ begin assert not exists (select 1 from public.il_listeleri where il_slug = 'il-974x'), '#974: reddedilen yükleme hiçbir şey yazmaz'; end $$;

-- KK5: taslakken anon ve sıradan hesap Google konumunu görmez.
set role anon;
do $$ begin assert not exists (select 1 from public.il_oneriler where il_slug = 'il-974'), '#974 KK5: taslaktaki Google konumu anon''a görünmez'; end $$;
reset role;
update public.il_listeleri set yayinda = true, yayinlandi_at = now() where il_slug = 'il-974';
-- KK5 (KK3): yayında, bugünkü okuma yolu (istemcinin `il_oneriler` + `il_listeleri!inner(yayinda)` sorgusu) konumu verir.
set role anon;
do $$
begin
  assert (select lat = 40.4 and lng = 31.0 from public.il_oneriler o join public.il_listeleri l on l.il_slug = o.il_slug
           where o.il_slug = 'il-974' and o.gorunur and l.yayinda and o.place_id = 'ChIJ_974_il_eski'), '#974 KK5: anon Google konumunu bugünkü yoldan okur';
end $$;
update public.il_oneriler set lat = 1, lng = 1, konum_kaynagi = 'osm' where il_slug = 'il-974';
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng, konum_kaynagi, google_fetched_at) values ('il-974', 9, 'X', 'doga', 'ChIJ_974_x', 40, 30, 'google_30g', now())$$, '42501');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_974_il_eski', 1, 1)$$, '42501');
select pg_temp.hata_bekle($$select public.il_konum_bosalt(30)$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:A);
do $$ begin assert (select count(*) from public.il_oneriler where il_slug = 'il-974' and lat is not null) = 5, '#974 KK5: sıradan hesap konumlu satırları okur'; end $$;
update public.il_oneriler set lat = 1, lng = 1, google_fetched_at = now() + interval '20 days' where il_slug = 'il-974';
update public.il_oneriler set konum_kaynagi = 'osm' where il_slug = 'il-974';
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng, konum_kaynagi, google_fetched_at) values ('il-974', 9, 'X', 'doga', 'ChIJ_974_x', 40, 30, 'google_30g', now())$$, '42501');
select pg_temp.hata_bekle($$select public.places_koordinat_yenile('ChIJ_974_il_eski', 1, 1)$$, '42501');
select pg_temp.hata_bekle($$select public.places_yenilenecekler(10)$$, '42501');
select pg_temp.hata_bekle($$select public.il_konum_bosalt(30)$$, '42501');
reset role;
do $$
begin
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-974' and (lat = 1 or google_fetched_at > now() + interval '1 day')),
    '#974 KK5: anon ve sıradan hesap konumu ve damgayı yazamaz';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-974' and konum_kaynagi = 'google_30g') = 4, '#974 KK5: kaynağı değiştiremez';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-974') = 6, '#974 KK5: satır ekleyemez';
end $$;

-- KK2: places-yenile sırası. Kullanıcı satırı (25 günü geçen) önce; sonra 25 günü geçen il satırı; en sonda konumu boşalmış
-- google_30g il satırı. Taze il satırı, OSM satırı ve konumsuz (kaynaksız) satır listeye girmez; kullanıcıda da olan place_id
-- il grubunda yinelenmez.
insert into auth.users (id, is_anonymous) values ('97400000-0000-4000-8000-000000000001', false);
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at) values
  ('97400000-0000-4000-8000-000000000010', '97400000-0000-4000-8000-000000000001', 'ChIJ_974_sehir', 'Şehir', 40, 31, 'Europe/Istanbul', now());
insert into public.places (trip_id, place_id, lat, lng, google_fetched_at) values
  ('97400000-0000-4000-8000-000000000010', 'ChIJ_974_kullanici', 40.2, 31.2, now() - interval '26 days');
update public.il_oneriler set google_fetched_at = now() - interval '27 days' where place_id in ('ChIJ_974_il_eski', 'ChIJ_974_kullanici');
update public.il_oneriler set lat = null, lng = null, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_974_il_bos';
update public.il_listeleri set degistiren = 'rehber' where il_slug = 'il-974';
set role service_role;
do $$
declare
  v text[];
  w boolean[];
begin
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_974_%';
  select array_agg(place_id), array_agg(il) into v, w from public.places_yenilenecekler(500) where place_id like 'ChIJ_974_%';
  assert v = array['ChIJ_974_kullanici', 'ChIJ_974_il_eski', 'ChIJ_974_il_bos'], '#974 KK2: il satırları kullanıcı tablolarından sonra: ' || coalesce(v::text, 'boş');
  -- İnceleme 1: `il` işareti; places-yenile sayaç tüm listeye yetmezse yalnız `il = false` satırlarla yeniden dener.
  assert w = array[false, true, true], '#974 KK2: il işareti: ' || coalesce(w::text, 'boş');
  -- Yenileme il satırına yazar (damga now()); OSM ve konumsuz satıra dokunmaz; BO "son değişiklik" değişmez.
  assert public.places_koordinat_yenile('ChIJ_974_il_eski', 40.45, 31.05) = 1, '#974 KK2: il satırı yenilenir';
  assert (select lat = 40.45 and google_fetched_at > now() - interval '1 minute' and ad = 'Arasta' and neden = 'Google'
    from public.il_oneriler where place_id = 'ChIJ_974_il_eski'), '#974 KK2: koordinat ve damga yazılır, metin kalır';
  assert public.places_koordinat_yenile('ChIJ_974_il_bos', 40.35, 31.35) = 1, '#974 KK2: boşalmış il satırı yeniden dolar';
  assert public.places_koordinat_yenile('ChIJ_974_kullanici', 40.25, 31.25) = 2, '#974 KK2: aynı place_id kullanıcı ve il satırına birlikte yazılır';
  assert public.places_koordinat_yenile('ChIJ_974_osm', 1, 1) = 0 and public.places_koordinat_yenile('ChIJ_974_konumsuz', 1, 1) = 0,
    '#974 KK2: OSM ve konumsuz il satırı Google ile yazılmaz';
  assert public.places_koordinat_yenile('ChIJ_974_il_taze', 1, 1) = 0, '#974 KK2: taze il satırı yeniden yazılmaz';
  assert (select degistiren = 'rehber' from public.il_listeleri where il_slug = 'il-974'), '#974: sistem yenilemesi BO son değişikliğini değiştirmez';
  -- 404 alan boş il satırı bir daha denenmez (#329 kuralı).
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_974_%';
  update public.il_oneriler set lat = null, lng = null, google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_974_il_bos';
  perform public.places_bulunamadi('ChIJ_974_il_bos');
  update public.places_yenileme_deneme set son_deneme = now() - interval '3 days' where place_id = 'ChIJ_974_il_bos';
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_974_il_bos'), '#974: 404 alan il satırı bir daha denenmez';
  -- İnceleme 3: dolu il satırı da (25–30. gün) damgasından sonra 404 aldıysa her gün yeniden istenmez.
  update public.il_oneriler set google_fetched_at = now() - interval '27 days' where place_id = 'ChIJ_974_il_eski';
  delete from public.places_yenileme_deneme where place_id = 'ChIJ_974_il_eski';
  assert exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_974_il_eski'), '#974: 25 günü geçen dolu il satırı istenir';
  perform public.places_bulunamadi('ChIJ_974_il_eski');
  update public.places_yenileme_deneme set son_deneme = now() - interval '3 days' where place_id = 'ChIJ_974_il_eski';
  assert not exists (select 1 from public.places_yenilenecekler(500) where place_id = 'ChIJ_974_il_eski'), '#974 inceleme 3: 404 alan dolu il satırı her gün istenmez';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_974_%';
end $$;
reset role;

-- KK2 · KK5: 30 günü geçen Google konumu gece temizliğinde boşalır (yenileme kapalıyken de: gece işi Google'a gitmez); satır,
-- place_id, metin ve damga kalır; 29 günlük ve OSM satırı kalır; kayıtta yalnız sayı.
update public.il_oneriler set google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_974_il_eski';
update public.il_oneriler set google_fetched_at = now() - interval '29 days' where place_id = 'ChIJ_974_il_taze';
update public.il_listeleri set degistiren = 'rehber' where il_slug = 'il-974';
set role service_role;
do $$
declare k public.gece_temizligi_kayit;
begin
  k := public.gece_temizligi();
  assert k.il_oneri = 1, '#974 KK2: gece temizliği 30 günü geçen il konumunu boşaltır: ' || row_to_json(k)::text;
  assert (select lat is null and lng is null and place_id = 'ChIJ_974_il_eski' and ad = 'Arasta' and neden = 'Google'
    and konum_kaynagi = 'google_30g' and google_fetched_at < now() - interval '30 days'
    from public.il_oneriler where sira = 2 and il_slug = 'il-974'), '#974 KK2: satır, place_id, metin ve damga kalır';
  assert (select lat = 40.5 from public.il_oneriler where place_id = 'ChIJ_974_il_taze'), '#974 KK2: 29 günlük il konumu kalır';
  assert (select lat = 40.6 from public.il_oneriler where place_id = 'ChIJ_974_osm'), '#974 KK2: OSM konumu boşalmaz';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-974') = 6, '#974 KK2: hiçbir satır silinmez';
  assert (select degistiren = 'rehber' from public.il_listeleri where il_slug = 'il-974'), '#974: gece temizliği BO son değişikliğini değiştirmez';
  k := public.gece_temizligi();
  assert k.il_oneri = 0, '#974: ikinci çalışma boş';
end $$;
reset role;
set role anon;
do $$ begin assert (select lat is null from public.il_oneriler where place_id = 'ChIJ_974_il_eski'), '#974 KK5: boşalan konum anon''a da boş döner'; end $$;
reset role;
delete from public.il_listeleri where il_slug = 'il-974';
delete from public.trips where id = '97400000-0000-4000-8000-000000000010';

-- ---------------------------------------------------------------- #984: yayındaki il listesinde konumu boş satırı işaretle
-- `il_google_konum_isaretle` yalnız service_role: OSM'siz, place_id'li, konumu boş, görünür satıra `google_30g` koyar; konumu
-- places-yenile'nin `il_bos` grubu getirir (yayındaki listede de). Satır silinmez, metin/sıra/gorunur değişmez.
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values ('il-984', 'Konum', true, now()), ('il-984b', 'Öbür', true, now());
insert into public.il_listeleri (il_slug, il) values ('il-984t', 'Taslak');
-- #1535'ten önce yazılmış satırlar (BO eklemesi o zaman işaretsizdi): eklemede işaret konmasın diye sistem yazımı olarak.
select set_config('gezi.il_yukleme', 'evet', false);
insert into public.il_oneriler (il_slug, sira, ad, kategori, neden, osm, place_id, lat, lng, gorunur) values
  ('il-984', 1, 'Hedef', 'doga', 'Boş', null, 'ChIJ_984_hedef', null, null, true),
  ('il-984', 2, 'Göl', 'doga', 'OSM', 'node/984', 'ChIJ_984_osm', null, null, true),
  ('il-984', 3, 'Gizli', 'tarih', 'Gizli', null, 'ChIJ_984_gizli', null, null, false),
  ('il-984', 4, 'Dolu', 'tarih', 'Dolu', null, 'ChIJ_984_dolu', 40.1, 31.1, true),
  ('il-984', 5, 'Kimliksiz', 'carsi', null, null, null, null, null, true),
  ('il-984b', 1, 'Öbür', 'doga', null, null, 'ChIJ_984_b', null, null, true),
  ('il-984t', 1, 'Taslakta', 'doga', null, null, 'ChIJ_984_taslak', null, null, true);
select set_config('gezi.il_yukleme', '', false);
update public.il_listeleri set degistiren = 'rehber' where il_slug in ('il-984', 'il-984b', 'il-984t');
do $$ begin
  assert not has_function_privilege('anon', 'public.il_google_konum_isaretle(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.il_google_konum_isaretle(text)', 'execute')
     and has_function_privilege('service_role', 'public.il_google_konum_isaretle(text)', 'execute'),
    '#984 KK1: yalnız service_role çağırır';
  assert (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
           where p.oid = 'public.il_google_konum_isaretle(text)'::regprocedure), '#984 KK1: security definer, search_path boş';
end $$;
set role anon;
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle('il-984')$$, '42501');
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle()$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:A);
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle('il-984')$$, '42501');
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle()$$, '42501');
reset role;
do $$ begin assert not exists (select 1 from public.il_oneriler where il_slug like 'il-984%' and konum_kaynagi is not null),
  '#984 KK4: anon ve sıradan hesap işaretleyemez'; end $$;
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle('il-984-yok')$$, 'P0002');
select pg_temp.hata_bekle($$select public.il_google_konum_isaretle('il-984t')$$, '55000');
do $$ begin assert (select konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ_984_taslak'), '#984: taslak liste slug''la işaretlenmez'; end $$;
set role service_role;
do $$
declare
  v_toplam bigint := (select count(*) from public.il_oneriler);
  w boolean;
begin
  assert public.il_google_konum_isaretle('il-984') = 1, '#984 KK1: yalnız uygun satır işaretlenir';
  assert (select konum_kaynagi = 'google_30g' and lat is null and google_fetched_at is null and ad = 'Hedef' and neden = 'Boş'
            and sira = 1 and gorunur from public.il_oneriler where place_id = 'ChIJ_984_hedef'), '#984 KK1: işaret; ad, neden, sıra, gorunur kalır';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-984' and konum_kaynagi is not null and place_id <> 'ChIJ_984_hedef'),
    '#984 KK4: OSM''li, gizli, konumu dolu ve place_id''siz satır işaretlenmez';
  assert (select gorunur = false from public.il_oneriler where place_id = 'ChIJ_984_gizli'), '#984 KK1: gizli satır gizli kalır';
  assert (select konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ_984_b'), '#984 KK1: sehir_slug yalnız o ili işaretler';
  assert public.il_google_konum_isaretle('il-984') = 0, '#984: ikinci çağrı boş';
  assert (select count(*) from public.il_oneriler) = v_toplam, '#984 KK4: çağrı satır silmez';
  assert (select degistiren = 'rehber' from public.il_listeleri where il_slug = 'il-984'), '#984: işaret BO son değişikliğini değiştirmez';
  -- KK2: işaretli satır places-yenile'nin il grubunda (il = true); yayındaki listeye konum yazılır, damgalanır.
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_984_%';
  select y.il into w from public.places_yenilenecekler(500) y where y.place_id = 'ChIJ_984_hedef';
  assert w is true, '#984 KK2: işaretli satır il_bos grubunda';
  assert not exists (select 1 from public.places_yenilenecekler(500) y where y.place_id in ('ChIJ_984_osm', 'ChIJ_984_gizli', 'ChIJ_984_dolu')),
    '#984 KK2: işaretsiz satır Google listesine girmez';
  assert public.places_koordinat_yenile('ChIJ_984_hedef', 40.7, 31.7) = 1, '#984 KK2: yayındaki listeye konum yazılır';
  assert (select lat = 40.7 and google_fetched_at > now() - interval '1 minute' and ad = 'Hedef'
            from public.il_oneriler where place_id = 'ChIJ_984_hedef'), '#984 KK2: konum ve damga, metin kalır';
  -- sehir_slug verilmezse bütün yayındaki iller. Öbür testlerin il satırlarına yan etki olmasın diye alt işlemde çalışır ve
  -- sonunda geri alınır (bilinçli hata `P0984`).
  begin
    perform public.il_google_konum_isaretle();
    assert (select konum_kaynagi = 'google_30g' from public.il_oneriler where place_id = 'ChIJ_984_b'), '#984 KK1: parametresiz çağrı bütün yayındaki illerde işaretler';
    assert (select konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ_984_taslak'), '#984: taslak liste parametresiz çağrıda da işaretlenmez';
    assert (select count(*) from public.il_oneriler) = v_toplam, '#984 KK4: parametresiz çağrı da satır silmez';
    raise exception 'geri al' using errcode = 'P0984';
  exception when sqlstate 'P0984' then null;
  end;
  assert (select konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ_984_b'), '#984: parametresiz çağrının denemesi geri alındı';
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_984_%';
end $$;
reset role;
set role anon;
do $$ begin assert (select lat = 40.7 from public.il_oneriler where place_id = 'ChIJ_984_hedef'), '#984 KK2: yayındaki listede konum anon''a döner'; end $$;
reset role;
-- KK5: BO'dan ("+ Yer ekle": yalnız place_id ve primary_type) sonradan eklenen OSM'siz satır google_30g alır. #1535: işareti
-- eklemede DB koyar; #984 fonksiyonuna iş kalmaz.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, primary_type) values ('il-984', 6, 'Yeni', 'yemek', 'ChIJ_984_bo', 'restaurant');
reset role;
set role service_role;
do $$ begin
  assert public.il_google_konum_isaretle('il-984') = 0, '#1535 KK1: BO satırı eklemede işaretli';
  assert (select konum_kaynagi = 'google_30g' and sira = 6 from public.il_oneriler where place_id = 'ChIJ_984_bo'), '#984 KK5: BO satırı google_30g';
end $$;
reset role;
delete from public.il_listeleri where il_slug in ('il-984', 'il-984b', 'il-984t');

-- ---------------------------------------------------------------- #990: görünmeyen il satırı aylık yenilemeden çıkar
-- `places_yenilenecekler` il grupları (`il_dolu`, `il_bos`) yalnız görünür ve yayındaki listede duran satırı seçer: BO'da
-- gizlenen satır ve taslağa dönen listenin satırı Google'a gitmez; satır yeniden görünür olunca yine seçilir.
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values ('il-990', 'Görünür', true, now()), ('il-990t', 'Geri çekilen', true, now());
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng, konum_kaynagi, google_fetched_at, gorunur) values
  ('il-990', 1, 'Görünür boş', 'doga', 'ChIJ_990_gorunur', null, null, 'google_30g', null, true),
  ('il-990', 2, 'Görünür dolu', 'doga', 'ChIJ_990_gorunur_dolu', 40.1, 31.1, 'google_30g', now() - interval '27 days', true),
  ('il-990', 3, 'Gizli boş', 'tarih', 'ChIJ_990_gizli', null, null, 'google_30g', null, false),
  ('il-990', 4, 'Gizli dolu', 'tarih', 'ChIJ_990_gizli_dolu', 40.2, 31.2, 'google_30g', now() - interval '27 days', false),
  ('il-990t', 1, 'Taslakta boş', 'doga', 'ChIJ_990_taslak', null, null, 'google_30g', null, true),
  ('il-990t', 2, 'Taslakta dolu', 'doga', 'ChIJ_990_taslak_dolu', 40.3, 31.3, 'google_30g', now() - interval '27 days', true);
update public.il_listeleri set yayinda = false where il_slug = 'il-990t';
set role service_role;
do $$
declare
  v text[];
begin
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_990_%';
  select array_agg(place_id order by place_id) into v from public.places_yenilenecekler(500) where place_id like 'ChIJ_990_%';
  assert v = array['ChIJ_990_gorunur', 'ChIJ_990_gorunur_dolu'], '#990 KK1: yalnız görünür ve yayındaki satır: ' || coalesce(v::text, 'boş');
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_990_%';
end $$;
reset role;
-- Satır yeniden görünür olur ya da liste yeniden yayına girerse bir sonraki turda yine seçilir (`konum_kaynagi` değişmedi).
update public.il_oneriler set gorunur = true where place_id in ('ChIJ_990_gizli', 'ChIJ_990_gizli_dolu');
update public.il_listeleri set yayinda = true, yayinlandi_at = now() where il_slug = 'il-990t';
set role service_role;
do $$
declare
  v text[];
begin
  select array_agg(place_id order by place_id) into v from public.places_yenilenecekler(500) where place_id like 'ChIJ_990_%';
  assert v = array['ChIJ_990_gizli', 'ChIJ_990_gizli_dolu', 'ChIJ_990_gorunur', 'ChIJ_990_gorunur_dolu', 'ChIJ_990_taslak', 'ChIJ_990_taslak_dolu'],
    '#990 KK1: yeniden görünen satır yine seçilir: ' || coalesce(v::text, 'boş');
  delete from public.places_yenileme_deneme where place_id like 'ChIJ_990_%';
end $$;
reset role;
delete from public.il_listeleri where il_slug in ('il-990', 'il-990t');

-- ---------------------------------------------------------------- #757 KK2–KK3: taslak il listelerini toplu yayınla
-- BO tek güncellemeyle (`update … where il_slug in (…) and not yayinda`) yayınlar; yetki `il_listeleri_admin` RLS'inde.
insert into public.il_listeleri (il_slug, il) values ('il-757a', 'Bir'), ('il-757b', 'İki'), ('il-757c', 'Üç');
insert into public.il_oneriler (il_slug, sira, ad, kategori) values ('il-757a', 1, 'Göl', 'doga');
insert into public.il_oneriler (il_slug, sira, ad, kategori, gorunur) values ('il-757b', 1, 'Gizli', 'doga', false);
update public.il_listeleri set degistiren = 'rehber', degisti_at = now() - interval '1 day' where il_slug like 'il-757_';
set role authenticated;
select pg_temp.as_user(:A);
update public.il_listeleri set yayinda = true, yayinlandi_at = now(), degistiren = 'yonetim'
 where il_slug in ('il-757a', 'il-757b', 'il-757c') and not yayinda;
reset role;
do $$
begin
  assert not exists (select 1 from public.il_listeleri where il_slug like 'il-757_' and (yayinda or degistiren <> 'rehber')),
    '#757 KK3: admin olmayan toplu yayınlayamaz';
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
-- KK1: N = taslakta olup en az 1 görünür yeri olan il (istemcideki il_oneriler!inner + gorunur süzgecinin karşılığı).
do $$
begin
  assert (select array_agg(l.il_slug order by l.il_slug) from public.il_listeleri l
           where l.il_slug like 'il-757_' and not l.yayinda
             and exists (select 1 from public.il_oneriler o where o.il_slug = l.il_slug and o.gorunur)) = '{il-757a}',
    '#757 KK1: yalnız görünür yeri olan taslak sayılır';
end $$;
update public.il_listeleri set yayinda = true, yayinlandi_at = now(), degistiren = 'yonetim', degisti_at = now()
 where il_slug in ('il-757a') and not yayinda;
reset role;
do $$
begin
  assert (select yayinda and yayinlandi_at is not null and degistiren = 'yonetim' and degisti_at > now() - interval '1 minute'
            from public.il_listeleri where il_slug = 'il-757a'), '#757 KK2: admin toplu yayınladı, tarih ve yonetim yazıldı';
  assert (select count(*) from public.il_listeleri where il_slug in ('il-757b', 'il-757c') and not yayinda) = 2,
    '#757 KK1: görünür yeri olmayan taslak yayına girmez';
end $$;
delete from public.il_listeleri where il_slug like 'il-757_';

-- #432 1/3: gezi paylaşımı (KK3 link + RLS, KK5 girişsiz özet, KK6 kaynak_paylasim, KK8 ölçüm).
\set PA '''43200000-0000-4000-8000-0000000000a1'''
\set PB '''43200000-0000-4000-8000-0000000000b2'''
\set PX '''43200000-0000-4000-8000-0000000000e4'''
\set PM '''43200000-0000-4000-8000-0000000000f5'''
reset role;
insert into auth.users (id, is_anonymous) values (:PA, false), (:PB, false), (:PX, false), (:PM, true);
insert into public.profiles (id, name, username) values (:PA, 'Ece', 'ece432');
insert into public.trips (id, owner_id, name, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('43200000-0000-4000-8000-000000000001', :PA, 'Paylaşılan Roma', 'ChIJ-roma-432', 'Roma', 'IT', 41.9, 12.49, 'Europe/Rome', '2026-10-12', '2026-10-13');
insert into public.members (trip_id, user_id, display_name) values ('43200000-0000-4000-8000-000000000001', :PB, 'Berk');
update public.days set start_time = '10:00' where trip_id = '43200000-0000-4000-8000-000000000001' and index = 2;
insert into public.places (id, trip_id, place_id, primary_type, lat, lng, note, added_by) values
  ('43200000-0000-4000-8000-000000000011', '43200000-0000-4000-8000-000000000001', 'ChIJ-kolezyum-432', 'tourist_attraction', 41.89, 12.49, 'gizli not', :PA),
  ('43200000-0000-4000-8000-000000000012', '43200000-0000-4000-8000-000000000001', 'ChIJ-muze-432', 'museum', 41.90, 12.45, null, :PA),
  ('43200000-0000-4000-8000-000000000013', '43200000-0000-4000-8000-000000000001', 'ChIJ-havuz-432', 'park', 41.91, 12.48, null, :PA);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select '43200000-0000-4000-8000-000000000001', d.id, x.p::uuid, x.k, 60
from (values ('43200000-0000-4000-8000-000000000011', 1, 'b'), ('43200000-0000-4000-8000-000000000012', 1, 'a'), ('43200000-0000-4000-8000-000000000013', 2, 'a')) x(p, g, k)
join public.days d on d.trip_id = '43200000-0000-4000-8000-000000000001' and d.index = x.g;
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('43200000-0000-4000-8000-000000000020', 'Roma 432', 'roma-432', 41.9, 12.49, true);
insert into public.yerler (sehir_id, place_id, ad, lat, lng, yayin) values
  ('43200000-0000-4000-8000-000000000020', 'ChIJ-kolezyum-432', 'Kolezyum', 41.89, 12.49, true),
  ('43200000-0000-4000-8000-000000000020', 'ChIJ-havuz-432', 'Yayında olmayan ad', 41.91, 12.48, false);

set role authenticated;
-- KK3: dışarıdan biri (X) başkasının seyahati için link oluşturamaz; kendi adına olmayan link de yok.
select pg_temp.as_user(:PX);
select pg_temp.hata_bekle($$insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001')$$, '42501');
-- A link oluşturur; token 24 karakter base64url, kişi adları varsayılan kapalı.
select pg_temp.as_user(:PA);
insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001');
do $$
declare g public.gezi_paylasim;
begin
  select * into g from public.gezi_paylasim where trip_id = '43200000-0000-4000-8000-000000000001';
  assert g.token ~ '^[A-Za-z0-9_-]{24}$', '#432 KK3: token 24 karakter base64url: ' || g.token;
  assert not g.kisi_adlari_acik, '#432 KK2: kişi adları varsayılan kapalı';
  assert g.acik and g.olusturan = auth.uid(), '#432 KK3: açık, oluşturan A';
end $$;
-- Aynı kişi aynı seyahatte ikinci açık link açamaz (tek link).
select pg_temp.hata_bekle($$insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001')$$, '23505');
-- #517 KK1/KK5: link oluşunca seyahatin diğer üyesi (B) `changes`'ta satırı görür; başka seyahatin üyesi (X) görmez; token yok.
select pg_temp.as_user(:PB);
do $$
declare c public.changes;
begin
  select * into c from public.changes where trip_id = '43200000-0000-4000-8000-000000000001' and entity = 'gezi_paylasim';
  assert c.id is not null, '#517 KK1: B paylaşım kaydını görür';
  assert c.field = 'acik' and c.old is null and c.new = 'true'::jsonb, '#517 KK1: kayıtta yalnız acik: ' || row_to_json(c)::text;
  assert c.user_id = '43200000-0000-4000-8000-0000000000a1', '#517 KK1: kaydı A yazdı';
end $$;
select pg_temp.hata_bekle($$select public.degisikligi_geri_al((select id from public.changes where entity = 'gezi_paylasim' limit 1))$$, '22023');
-- #530 inceleme 2: B'nin kendi linki yok ama seyahatte link açıldığını bilir (Sıradaki adım "Gezini paylaş" düşer).
do $$ begin assert public.paylasim_yapildi('43200000-0000-4000-8000-000000000001'), '#530-2: üye, başkasının linkini bilir'; end $$;
select pg_temp.as_user(:PX);
do $$ begin assert not exists (select 1 from public.changes where entity = 'gezi_paylasim'), '#517 KK5: başka seyahatin üyesi kaydı görmez'; end $$;
do $$ begin assert not public.paylasim_yapildi('43200000-0000-4000-8000-000000000001'), '#530-2: üye olmayan öğrenemez'; end $$;
select pg_temp.as_user(:PA);
-- Token, oluşturan ve sayaçlar istemciden yazılamaz.
select pg_temp.hata_bekle($$insert into public.gezi_paylasim (trip_id, token) values ('43200000-0000-4000-8000-000000000001', 'aaaaaaaaaaaaaaaaaaaaaaaa')$$, '42501');
select pg_temp.hata_bekle($$update public.gezi_paylasim set token = 'aaaaaaaaaaaaaaaaaaaaaaaa'$$, '42501');
select pg_temp.hata_bekle($$update public.gezi_paylasim set acilma_sayisi = 999$$, '42501');
select pg_temp.hata_bekle($$delete from public.gezi_paylasim$$, '42501');
-- B (üye) A'nın linkini görmez ve kapatamaz; kendi linkini açabilir.
select pg_temp.as_user(:PB);
do $$ begin assert (select count(*) from public.gezi_paylasim) = 0, '#432 KK3: B, A''nın linkini görmez'; end $$;
update public.gezi_paylasim set acik = false;
reset role;
do $$ begin assert (select bool_and(acik) from public.gezi_paylasim where trip_id = '43200000-0000-4000-8000-000000000001'), '#432 KK3: B, A''nın linkini kapatamaz'; end $$;
-- kaynak_paylasim istemciden yazılamaz.
set role authenticated;
select pg_temp.as_user(:PA);
select pg_temp.hata_bekle($$update public.trips set kaynak_paylasim = (select id from public.gezi_paylasim limit 1) where id = '43200000-0000-4000-8000-000000000001'$$, '42501');
reset role;

-- KK5: girişsiz özet. Notlar, davet token'ı, kişi adları (kapalıyken) dönmez; durak adı yalnız yayındaki içeriğimizden.
reset role;
select set_config('test.paylasim_token', (select token from public.gezi_paylasim where trip_id = '43200000-0000-4000-8000-000000000001'), false);
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select * from public.gezi_paylasim$$, '42501');
reset role;
set role anon;
do $$
declare
  o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
  m text := o::text;
begin
  assert not (o ->> 'kapali')::boolean, '#432 KK5: açık link';
  assert o ->> 'ad' = 'Paylaşılan Roma' and (o ->> 'gun_sayisi')::int = 2 and (o ->> 'durak_sayisi')::int = 3, '#432 KK2: ad, gün, durak: ' || m;
  assert (o ->> 'kisi_sayisi')::int = 2, '#432 KK2: N kişi gezdi';
  assert not (o ? 'kisi_adlari'), '#510: kişi adları alanı hiç dönmez';
  -- 2/3b (Ürün kararı, 21 Kasım): yalnız paylaşanın (A, Ece) adı döner, diğer üyenin (B, Berk) adı dönmez.
  assert o ->> 'paylasan' = 'Ece', '#432 2/3b: paylaşanın adı döner: ' || m;
  assert position('Berk' in m) = 0, '#510: diğer üyenin adı dönmez';
  assert (o ->> 'id')::uuid is not null, '#432 2/3b: olay hedefi (paylaşım kimliği) döner';
  assert o #>> '{gunler,0,duraklar,0,dakika}' is not null, '#432 2/3b: durak süresi döner: ' || m;
  assert position('gizli not' in m) = 0, '#432 KK2: not dönmez';
  assert position('invite' in m) = 0, '#432: davet token anahtarı yok';
  assert position('ChIJ' in m) = 0, '#432: place_id dönmez';
  assert o #>> '{gunler,0,duraklar,0,tur}' = 'museum' and o #>> '{gunler,0,duraklar,0,ad}' is null, '#432 KK5: sıra order_key ile; içeriğimizde yoksa ad null: ' || m;
  assert o #>> '{gunler,0,duraklar,1,ad}' = 'Kolezyum', '#432 KK5: yayındaki yer adı';
  assert o #>> '{gunler,1,duraklar,0,ad}' is null, '#432 KK5: yayında olmayan içeriğin adı dönmez';
  assert public.paylasim_ozeti('bilinmeyen-token-xxxxxxxx') is null and public.paylasim_ozeti('kisa') is null, '#432: bilinmeyen token null';
end $$;
reset role;
do $$ begin assert (select acilma_sayisi from public.gezi_paylasim where token = current_setting('test.paylasim_token')) = 1, '#432 KK8: girişsiz açılış sayacı +1'; end $$;
-- #1256: durak il listesindeyse özet il kategorisini (`kategori`) döndürür; yalnız yayındaki listenin görünür satırı. Listede
-- olmayan ya da gizli / yayında olmayan satırdaki durakta null. place_id dönmez.
-- #1273 KK1 · #1284 KK1: il listesindeki ad, ad `coalesce`'inin ilk kaynağı (sonra yayındaki rehber yeri ve gezi durağı; Plan
-- ile aynı sıra); taslak listeden ve gizli satırdan ad da dönmez. KK5: gizli satır ve taslak liste AYRI place_id'lerde (muze:
-- gizli satır; taslak: yalnız taslak listede), biri sızarsa hangisi olduğu belli olsun. Taslak durak geçici olarak 1. güne
-- eklenir, blok sonunda çıkarılır.
-- KK3: aynı place_id birden çok yayındaki listedeyse seyahatin ilinin satırı, seyahatin ili yoksa (Roma) il anahtarına göre
-- alfabetik ilk.
insert into public.places (id, trip_id, place_id, primary_type, lat, lng, added_by) values
  ('43200000-0000-4000-8000-000000000014', '43200000-0000-4000-8000-000000000001', 'ChIJ-taslak-1273', null, 41.92, 12.47, :PA),
  ('43200000-0000-4000-8000-000000000015', '43200000-0000-4000-8000-000000000001', 'ChIJ-iki-il-1273', null, 41.93, 12.46, :PA);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select '43200000-0000-4000-8000-000000000001', d.id, x.p::uuid, x.k, 60
from (values ('43200000-0000-4000-8000-000000000014', 'c'), ('43200000-0000-4000-8000-000000000015', 'd')) x(p, k)
join public.days d on d.trip_id = '43200000-0000-4000-8000-000000000001' and d.index = 1;
-- #1284 KK3: 'bolu' ve 'amasya' bilerek gerçek il anahtarı: KK3 sınaması seyahatin ilini `iller` tablosundan (`il_bul`,
-- `il_etiketten` → `iller.slug`) bulur, il listesi anahtarı onunla eşleşmeli; `test-` önekli anahtar hiçbir ille eşleşmez.
-- Alfabetik sınama da seyahatin ilinden (Bolu) önce gelen bir anahtar ister. Test veritabanında bu iki ilin listesi yok
-- (yoksa aşağıdaki `insert` çakışırdı); blok sonunda silinen yalnız burada eklenen iki liste ve satırları.
insert into public.il_listeleri (il_slug, il, yayinda) values
  ('test-1256-yayin', 'Test', true), ('test-1256-taslak', 'Test', false), ('bolu', 'Bolu', true), ('amasya', 'Amasya', true);
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id) values
  ('test-1256-yayin', 1, 'Havuz İl Adı', 'doga', 'ChIJ-havuz-432'),
  ('test-1256-yayin', 2, 'Gizli Müze', 'tarih', 'ChIJ-muze-432'),
  ('test-1256-taslak', 1, 'Taslak Yer', 'muze', 'ChIJ-taslak-1273'),
  ('bolu', 1, 'Bolu Adı', 'doga', 'ChIJ-iki-il-1273'),
  ('amasya', 1, 'Amasya Adı', 'tarih', 'ChIJ-iki-il-1273');
update public.il_oneriler set gorunur = false where il_slug = 'test-1256-yayin' and sira = 2;
set role anon;
select pg_temp.as_user(null);
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o #>> '{gunler,1,duraklar,0,kategori}' = 'doga', '#1256: il listesindeki durakta kategori döner: ' || o::text;
  assert o #>> '{gunler,1,duraklar,0,ad}' = 'Havuz İl Adı', '#1273 KK1 · #1284: il listesindeki ad: ' || o::text;
  assert o #>> '{gunler,0,duraklar,0,kategori}' is null and o #>> '{gunler,0,duraklar,0,ad}' is null,
    '#1273 KK1 · KK5: gizli il satırının adı ve kategorisi dönmez: ' || o::text;
  assert o #>> '{gunler,0,duraklar,2,kategori}' is null and o #>> '{gunler,0,duraklar,2,ad}' is null,
    '#1273 KK1 · KK5: taslak listenin adı ve kategorisi dönmez: ' || o::text;
  assert position('Gizli Müze' in o::text) = 0 and position('Taslak Yer' in o::text) = 0, '#1273 KK1: gizli ve taslak ad hiçbir yerde yok';
  assert o #>> '{gunler,0,duraklar,1,ad}' = 'Kolezyum' and o #>> '{gunler,0,duraklar,1,kategori}' is null,
    '#1256: listede olmayan durakta kategori null; ad rehberden: ' || o::text;
  assert (o #> '{gunler,0,duraklar,1}') ? 'kategori', '#1256: kategori anahtarı listede olmayan durakta da var';
  assert o #>> '{gunler,0,duraklar,3,ad}' = 'Amasya Adı' and o #>> '{gunler,0,duraklar,3,kategori}' = 'tarih',
    '#1273 KK3: seyahatin ili yoksa alfabetik ilk il (amasya < bolu), ad ve kategori aynı satırdan: ' || o::text;
  assert position('ChIJ' in o::text) = 0, '#1256: place_id dönmez: ' || o::text;
end $$;
reset role;
-- #1284 KK1 · KK2: yer hem yayındaki rehberde hem il listesindeyse il listesindeki ad önce gelir (Plan'daki adla aynı).
update public.yerler set yayin = true where place_id = 'ChIJ-havuz-432';
set role anon;
do $$ begin
  assert public.paylasim_ozeti(current_setting('test.paylasim_token')) #>> '{gunler,1,duraklar,0,ad}' = 'Havuz İl Adı',
    '#1284 KK1: il listesi adı yayındaki rehber adından önce';
end $$;
reset role;
-- #1284 KK1: il satırı gizlenince ad yine yayındaki rehberden gelir; gizli satırın adı dönmez.
update public.il_oneriler set gorunur = false where il_slug = 'test-1256-yayin' and sira = 1;
set role anon;
do $$ begin
  assert public.paylasim_ozeti(current_setting('test.paylasim_token')) #>> '{gunler,1,duraklar,0,ad}' = 'Yayında olmayan ad',
    '#1284 KK1: il satırı gizliyse rehber adı';
end $$;
reset role;
update public.il_oneriler set gorunur = true where il_slug = 'test-1256-yayin' and sira = 1;
update public.yerler set yayin = false where place_id = 'ChIJ-havuz-432';
-- #1273 KK3: seyahatin ili Bolu (koordinat yok, şehir etiketinden) → Bolu'nun satırı, alfabetik ilk (Amasya) değil.
update public.trips set lat = null, lng = null, city_label = 'Bolu, Türkiye' where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o #>> '{gunler,0,duraklar,3,ad}' = 'Bolu Adı' and o #>> '{gunler,0,duraklar,3,kategori}' = 'doga',
    '#1273 KK3: seyahatin ilinin satırı seçilir (etiketten): ' || o::text;
end $$;
reset role;
-- Koordinat etiketten önce gelir: Bolu merkezinin koordinatı, etiket Amasya olsa da Bolu.
update public.trips set lat = 40.735, lng = 31.607, city_label = 'Amasya' where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$ begin
  assert public.paylasim_ozeti(current_setting('test.paylasim_token')) #>> '{gunler,0,duraklar,3,ad}' = 'Bolu Adı',
    '#1273 KK3: seyahatin ili koordinattan (Bolu)';
end $$;
reset role;
update public.trips set lat = 41.9, lng = 12.49, city_label = 'Roma' where id = '43200000-0000-4000-8000-000000000001';
delete from public.stops where place_ref in ('43200000-0000-4000-8000-000000000014', '43200000-0000-4000-8000-000000000015');
delete from public.places where id in ('43200000-0000-4000-8000-000000000014', '43200000-0000-4000-8000-000000000015');
delete from public.il_oneriler where il_slug like 'test-1256-%' or il_slug in ('bolu', 'amasya');
delete from public.il_listeleri where il_slug like 'test-1256-%' or il_slug in ('bolu', 'amasya');
-- #1273 KK5: `paylasim_ozeti` her girişsiz ya da girişli çağrıda açılış sayacını (`acilma_sayisi`, #432 KK8) bir artırır; bu
-- bloğun çağrıları da sayıldı. Sayaç, yukarıda "#432 KK8: girişsiz açılış sayacı +1" ile doğrulanan değere (1) geri alınır:
-- bu blok sonraki paylaşım testlerine durum sızdırmasın, sayaç bu blok hiç yokmuş gibi ilerlesin (#517 KK-ek2 kendi değerini
-- yazar, ama araya giren testler sayaca bakabilir).
update public.gezi_paylasim set acilma_sayisi = 1 where token = current_setting('test.paylasim_token');
-- #519 KK5: girişsiz çağrıda hiçbir durakta `place_id` anahtarı yok; girişli (hesaplı) çağrıda yalnız adsız duraklarda var.
-- Misafir (anonim oturum) girişsiz sayılır: alıcı ekranı ona "Giriş yapınca…" satırını gösterir, ad çözmez.
set role anon;
select pg_temp.as_user(null);
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o ->> 'kapali' = 'false', 'ön koşul: özet açık: ' || o::text;
  assert not exists (select 1 from jsonb_array_elements(o -> 'gunler') g, jsonb_array_elements(g -> 'duraklar') d where d ? 'place_id'),
    '#519 KK1: girişsiz çağrıda place_id yok: ' || o::text;
end $$;
reset role;
set role authenticated;
select pg_temp.as_user(:PM, true);
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o ->> 'kapali' = 'false', 'ön koşul: misafire özet açık: ' || o::text;
  assert not exists (select 1 from jsonb_array_elements(o -> 'gunler') g, jsonb_array_elements(g -> 'duraklar') d where d ? 'place_id'),
    '#519 KK1: misafir çağrıda place_id yok: ' || o::text;
end $$;
select pg_temp.as_user(:PX);
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o #>> '{gunler,0,duraklar,0,ad}' is null and o #>> '{gunler,0,duraklar,0,place_id}' = 'ChIJ-muze-432',
    '#519 KK1: girişli çağrıda adsız durakta place_id: ' || o::text;
  assert o #>> '{gunler,0,duraklar,1,ad}' = 'Kolezyum' and not (o #> '{gunler,0,duraklar,1}' ? 'place_id'),
    '#519 KK1: adı olan durakta place_id yok: ' || o::text;
  assert o #>> '{gunler,1,duraklar,0,ad}' is null and o #>> '{gunler,1,duraklar,0,place_id}' = 'ChIJ-havuz-432',
    '#519 KK1: yayında olmayan içerikteki durak adsız, place_id döner: ' || o::text;
  assert position('gizli not' in o::text) = 0 and position('Berk' in o::text) = 0, '#519: girişli özette de not ve diğer üyenin adı yok';
end $$;
reset role;
select pg_temp.as_user(null);
-- #517 KK-ek1: linkte paylaşanın yalnız ilk adı; KK3: kip (başlamış/bitmiş "gezdi", başlamamış ya da tarihsiz "gidiyor").
update public.members set display_name = 'Ece Soyadıgizli' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
set role anon;
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o ->> 'paylasan' = 'Ece' and position('Soyadıgizli' in o::text) = 0, '#517 KK-ek1: yalnız ilk ad: ' || o::text;
  assert o ->> 'kisi_kip' = 'gezdi', '#517 KK3: geçmiş seyahat gezdi';
  assert position('2026-10' in o::text) = 0, '#517 KK3: tarih dönmez';
end $$;
reset role;
-- #530 inceleme 1: sekme, bölünmez boşluk (U+00A0) ve baştaki boşlukta da yalnız ilk ad.
update public.members set display_name = E'Ece\tSoyadıgizli' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan' = 'Ece', '#530-1: sekmede bölünür'; end $$;
reset role;
update public.members set display_name = E'\u00a0Ece\u00a0Soyadıgizli' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan' = 'Ece', '#530-1: bölünmez boşlukta bölünür: ' || (public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan'); end $$;
reset role;
-- #530 3. inceleme 3: istemcideki JS \s ile aynı küme — dar bölünmez boşluk (U+202F), ince boşluk (U+2009), ideografik (U+3000).
update public.members set display_name = E'Ece\u202fSoyadıgizli' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan' = 'Ece', '#530-3.3: U+202F''de bölünür: ' || (public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan'); end $$;
reset role;
update public.members set display_name = E'\u3000Ece\u2009Soyadıgizli' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'paylasan' = 'Ece', '#530-3.3: U+3000 / U+2009''da bölünür'; end $$;
-- #530 3. inceleme 3: anonim rol paylaşım bilgisini soramaz.
select pg_temp.hata_bekle($$select public.paylasim_yapildi('43200000-0000-4000-8000-000000000001')$$, '42501');
reset role;
update public.trips set start_date = current_date - 1, end_date = current_date + 1 where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'kisi_kip' = 'geziyor', '#530-3: süren seyahat geziyor'; end $$;
reset role;
update public.trips set start_date = current_date + 10, end_date = current_date + 11 where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'kisi_kip' = 'gidiyor', '#517 KK3: başlamamış seyahat gidiyor'; end $$;
reset role;
update public.trips set start_date = null, end_date = null where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'kisi_kip' = 'gidiyor', '#517 KK3: tarihsiz seyahat gidiyor'; end $$;
reset role;
update public.trips set start_date = '2026-10-12', end_date = '2026-10-13' where id = '43200000-0000-4000-8000-000000000001';
update public.members set display_name = 'Ece' where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PA;
-- #517 KK-ek2: sayaç token başına günde en çok 500 artar; ertesi gün yeniden sayar.
update public.gezi_paylasim set acilma_gunu = current_date, acilma_gun_sayisi = 499, acilma_sayisi = 10 where token = current_setting('test.paylasim_token');
set role anon;
select public.paylasim_ozeti(current_setting('test.paylasim_token'));
-- #530 inceleme 6: tavandaki (501.) açılış da özeti döndürür; `acilma_gunu` henüz değişmedi.
do $$ begin assert (public.paylasim_ozeti(current_setting('test.paylasim_token')) ->> 'kapali')::boolean is false, '#517 KK-ek2: tavanda da özet döner'; end $$;
reset role;
do $$ begin assert (select acilma_sayisi = 11 and acilma_gun_sayisi = 500 and acilma_gunu = current_date from public.gezi_paylasim where token = current_setting('test.paylasim_token')), '#517 KK-ek2: 500. açılıştan sonra sayaç durur'; end $$;
update public.gezi_paylasim set acilma_gunu = current_date - 1 where token = current_setting('test.paylasim_token');
set role anon;
select public.paylasim_ozeti(current_setting('test.paylasim_token'));
reset role;
do $$ begin assert (select acilma_sayisi = 12 and acilma_gun_sayisi = 1 from public.gezi_paylasim where token = current_setting('test.paylasim_token')), '#517 KK-ek2: ertesi gün yeniden sayar'; end $$;
-- #432 KK4: önizleme (Open Graph) özeti. Anon okur; sayaç artmaz; yalnız başlık, sayılar ve şehrin yayındaki editör kapağı.
-- Durak listesi, seyahat adı, tarih, konum, place_id ve diğer üyelerin adı dönmez.
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif) values
  ('43200000-0000-4000-8000-0000000000c1', 'Roma', 'roma-432-kk4', 41.9, 12.49, true,
   'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Roma.jpg/1280px-Roma.jpg', '{"yazar": "Ali Veli", "lisans": "CC BY-SA 4.0"}');
set role anon;
do $$
declare
  o jsonb := public.paylasim_onizleme(current_setting('test.paylasim_token'));
  m text := o::text;
begin
  assert o ->> 'paylasan' = 'Ece' and o ->> 'sehir' = 'Roma', '#432 KK4: paylaşan ve şehir: ' || m;
  assert (o ->> 'gun_sayisi')::int = 2 and (o ->> 'durak_sayisi')::int = 3 and (o ->> 'kisi_sayisi')::int = 2 and o ->> 'kisi_kip' = 'gezdi', '#432 KK4: sayılar: ' || m;
  assert o ->> 'kapak_url' like 'https://upload.wikimedia.org/%' and o #>> '{kapak_atif,yazar}' = 'Ali Veli', '#432 KK4: şehrin editör kapağı ve atfı: ' || m;
  assert (select array_agg(k order by k) from jsonb_object_keys(o) k)
    = array['amac', 'durak_sayisi', 'gun_sayisi', 'kapak_atif', 'kapak_url', 'kisi_kip', 'kisi_sayisi', 'paylasan', 'sehir'],
    '#432 KK4 · #715 KK3: yalnız önizleme alanları: ' || m;
  assert o -> 'amac' = 'null'::jsonb, '#715 KK3: hazır geziden gelmeyen seyahatte amaç yok: ' || m;
  assert position('Berk' in m) = 0 and position('Paylaşılan Roma' in m) = 0 and position('ChIJ' in m) = 0 and position('2026-10' in m) = 0
     and position('41.9' in m) = 0 and position('gizli not' in m) = 0, '#432 KK4: ad, tarih, konum, Google kimliği, not dönmez: ' || m;
  assert public.paylasim_onizleme('bilinmeyen-token-xxxxxxxx') is null and public.paylasim_onizleme('kisa') is null
     and public.paylasim_onizleme(null) is null, '#432 KK4: bilinmeyen ya da biçim dışı token null';
end $$;
reset role;
do $$ begin assert (select acilma_sayisi = 12 from public.gezi_paylasim where token = current_setting('test.paylasim_token')), '#432 KK4: önizleme açılış sayılmaz'; end $$;
-- #707: geniş kapağın atfı yok (`kapak_atif` karo kapağa ait); geniş kapak olsa da görsel atfı bilinen karo kapak.
update public.sehirler set genis_kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/RomaGenis.jpg/1280px-RomaGenis.jpg',
       kapak_atif = '{"yazar": "Ali Veli", "lisans": "CC0"}'
 where id = '43200000-0000-4000-8000-0000000000c1';
set role anon;
do $$
declare o jsonb := public.paylasim_onizleme(current_setting('test.paylasim_token'));
begin
  assert o ->> 'kapak_url' = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Roma.jpg/1280px-Roma.jpg'
     and o #>> '{kapak_atif,lisans}' = 'CC0' and position('RomaGenis' in o::text) = 0,
    '#707: geniş kapak dönmez, görsel ve atıf aynı (karo) fotoğrafın: ' || o::text;
end $$;
reset role;
-- #928 (#895 kuralı): şehir taslakta da olsa atıflı kapağı döner (`sehir_kapaklari()` ile aynı); atıfsız kapak dönmez
-- (25 km içindeki "Roma 432" kapaksız); özet yine döner.
update public.sehirler set yayin = false where id = '43200000-0000-4000-8000-0000000000c1';
set role anon;
do $$
declare o jsonb := public.paylasim_onizleme(current_setting('test.paylasim_token'));
begin
  assert o ->> 'kapak_url' = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Roma.jpg/1280px-Roma.jpg'
     and o #>> '{kapak_atif,yazar}' = 'Ali Veli', '#928: taslak şehrin atıflı kapağı döner: ' || o::text;
end $$;
reset role;
update public.sehirler set kapak_atif = null where id = '43200000-0000-4000-8000-0000000000c1';
set role anon;
do $$
declare o jsonb := public.paylasim_onizleme(current_setting('test.paylasim_token'));
begin
  assert o ->> 'sehir' = 'Roma' and o -> 'kapak_url' = 'null'::jsonb and o -> 'kapak_atif' = 'null'::jsonb, '#928: atıfsız kapak dönmez: ' || o::text;
end $$;
reset role;
delete from public.sehirler where id = '43200000-0000-4000-8000-0000000000c1';
-- #715 KK3: önizlemenin amacı. Seyahat hazır geziden geldiyse (olaylar.gezi_alindi, meta.seyahat) o gezinin ilk amacı:
-- önce "Yeni seyahat" ile açılış, yoksa ilk aktarılan gezi. Yalnız seyahatin üyelerinin kaydı ve yalnız yayındaki gezi sayılır.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('71500000-0000-4000-8000-0000000000c1', 'Amaç 715', 'amac-715', 10, 10, true);
insert into public.geziler (id, sehir_id, baslik, slug, yayin, amaclar) values
  ('71500000-0000-4000-8000-000000000001', '71500000-0000-4000-8000-0000000000c1', 'Lezzet 715', 'lezzet-715', true, array['lezzet', 'doga']),
  ('71500000-0000-4000-8000-000000000002', '71500000-0000-4000-8000-0000000000c1', 'Doğa 715', 'doga-715', true, array['doga']),
  ('71500000-0000-4000-8000-000000000003', '71500000-0000-4000-8000-0000000000c1', 'Taslak 715', 'taslak-715', false, array['gece']),
  ('71500000-0000-4000-8000-000000000004', '71500000-0000-4000-8000-0000000000c1', 'Kültür 715', 'kultur-715', true, array['kultur_tarih']);
insert into public.olaylar (user_id, tur, hedef_id, meta, created_at) values
  -- Üye olmayanın kaydı (aynı seyahat kimliğiyle bile) sayılmaz.
  (:PX, 'gezi_alindi', '71500000-0000-4000-8000-000000000004', '{"seyahat": "43200000-0000-4000-8000-000000000001", "yeni_seyahat": true}', now() - interval '5 days'),
  -- Yayında olmayan gezi sayılmaz.
  (:PA, 'gezi_alindi', '71500000-0000-4000-8000-000000000003', '{"seyahat": "43200000-0000-4000-8000-000000000001", "yeni_seyahat": true}', now() - interval '4 days'),
  -- Başka seyahatin kaydı sayılmaz.
  (:PA, 'gezi_alindi', '71500000-0000-4000-8000-000000000004', '{"seyahat": "43200000-0000-4000-8000-0000000000ff", "yeni_seyahat": true}', now() - interval '4 days'),
  -- Üye B'nin aktarması (yeni seyahat değil).
  (:PB, 'gezi_alindi', '71500000-0000-4000-8000-000000000002', '{"seyahat": "43200000-0000-4000-8000-000000000001", "secenek": "tum"}', now() - interval '3 days');
set role anon;
do $$ begin
  assert public.paylasim_onizleme(current_setting('test.paylasim_token')) ->> 'amac' = 'doga', '#715 KK3: yalnız aktarılan gezi varsa onun ilk amacı';
end $$;
reset role;
insert into public.olaylar (user_id, tur, hedef_id, meta, created_at) values
  (:PA, 'gezi_alindi', '71500000-0000-4000-8000-000000000001', '{"seyahat": "43200000-0000-4000-8000-000000000001", "yeni_seyahat": true}', now() - interval '2 days');
set role anon;
do $$
declare o jsonb := public.paylasim_onizleme(current_setting('test.paylasim_token'));
begin
  assert o ->> 'amac' = 'lezzet', '#715 KK3: seyahati açan gezinin İLK amacı (önceki aktarmadan önce gelir): ' || o::text;
  assert position('715' in o::text) = 0 and position('71500000' in o::text) = 0, '#715 KK3: gezi adı ya da kimliği dönmez: ' || o::text;
end $$;
reset role;
-- Seyahati açan gezinin amacı yoksa amaç yok (aktarılan başka gezinin amacına düşülmez; worker `yok`).
update public.geziler set amaclar = '{}' where id = '71500000-0000-4000-8000-000000000001';
set role anon;
do $$ begin
  assert public.paylasim_onizleme(current_setting('test.paylasim_token')) -> 'amac' = 'null'::jsonb, '#715 KK3: gezinin amacı yoksa null';
end $$;
reset role;
delete from public.olaylar where hedef_id in (select id from public.geziler where sehir_id = '71500000-0000-4000-8000-0000000000c1');
delete from public.geziler where sehir_id = '71500000-0000-4000-8000-0000000000c1';
delete from public.sehirler where id = '71500000-0000-4000-8000-0000000000c1';
do $$ begin
  assert has_function_privilege('anon', 'public.paylasim_onizleme(text)', 'execute'), '#432 KK4: anon çağırır';
  assert (select provolatile = 's' from pg_proc where oid = 'public.paylasim_onizleme(text)'::regprocedure), '#432 KK4: stable (yazmaz)';
end $$;
-- #510: anahtar kalktı. Oluşturan kolonu güncelleyemez; kolon açık olsa bile (eski satır ya da eski uygulamanın insert'ü) adlar dönmez.
set role authenticated;
select pg_temp.as_user(:PA);
select pg_temp.hata_bekle($$update public.gezi_paylasim set kisi_adlari_acik = true$$, '42501');
reset role;
update public.gezi_paylasim set kisi_adlari_acik = true where token = current_setting('test.paylasim_token');
set role anon;
do $$
declare m text := public.paylasim_ozeti(current_setting('test.paylasim_token'))::text;
begin
  assert position('kisi_adlari' in m) = 0 and position('Berk' in m) = 0, '#510: kolon açıkken de kişi adları dönmez: ' || m;
end $$;
reset role;
update public.gezi_paylasim set kisi_adlari_acik = false where token = current_setting('test.paylasim_token');
-- #515 2. inceleme 3: seyahatin harcaması ve paylaşanın IBAN'ı girişsiz özette dönmez.
with h as (
  insert into public.harcamalar (trip_id, aciklama, tutar_kurus, tl_kurus, odeyen_id)
    values ('43200000-0000-4000-8000-000000000001', 'gizli harcama 515', 51515, 51515, :PA) returning id, trip_id
)
insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus) select id, trip_id, :PA, 51515 from h;
insert into public.odeme_bilgileri (user_id, iban) values (:PA, 'TR515151515151515151515151');
set role anon;
do $$
declare
  o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
  m text := o::text;
begin
  -- #517 KK-ek3: önce özetin açık döndüğü doğrulanır (kapalı özet boş olduğu için aşağıdakiler kendiliğinden geçerdi).
  assert o ->> 'kapali' = 'false', '#515: özet açık: ' || m;
  -- Tutar uuid'lerde geçebilecek bir rakam dizisiyle değil, alan adlarıyla aranır (uuid'de 't', 'r', 'k' harfi olmaz).
  assert position('gizli harcama' in m) = 0 and position('tutar' in m) = 0 and position('kurus' in m) = 0, '#515: harcama dönmez: ' || m;
  assert position('TR5151' in m) = 0 and position('iban' in lower(m)) = 0, '#515: IBAN dönmez: ' || m;
end $$;
reset role;
-- #515 2. inceleme 2: `ad` yalnız seyahatin kendi adı; adsız seyahatte null (istemci "Roma gezisi" yazar).
update public.trips set name = null where id = '43200000-0000-4000-8000-000000000001';
set role anon;
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o -> 'ad' = 'null'::jsonb and o ->> 'sehir' = 'Roma', '#515: adsız seyahatte ad null, şehir döner: ' || o::text;
end $$;
reset role;
update public.trips set name = 'Paylaşılan Roma' where id = '43200000-0000-4000-8000-000000000001';

-- Harita izni: günde 200 yükleme.
reset role;
update public.gezi_paylasim set harita_gunu = current_date, harita_sayisi = 199 where token = current_setting('test.paylasim_token');
set role anon;
do $$
begin
  assert public.paylasim_harita_izni(current_setting('test.paylasim_token')), '#432: 200. harita yüklemesi izinli';
  assert not public.paylasim_harita_izni(current_setting('test.paylasim_token')), '#432: 201. harita yüklemesi izinsiz';
end $$;
reset role;
update public.gezi_paylasim set harita_gunu = current_date - 1 where token = current_setting('test.paylasim_token');
set role anon;
do $$ begin assert public.paylasim_harita_izni(current_setting('test.paylasim_token')), '#432: ertesi gün sayaç sıfırlanır'; end $$;
-- Girişsiz "Seyahatime al" yok.
select pg_temp.hata_bekle($$select public.paylasimdan_al(current_setting('test.paylasim_token'))$$, '42501');
reset role;

-- KK6: X "Seyahatime al" yapar: tarihsiz yeni seyahat, aynı gün ve duraklar, not yok, kaynak_paylasim dolu, olay yazılır.
set role authenticated;
select pg_temp.as_user(:PX);
select set_config('test.alinan', public.paylasimdan_al(current_setting('test.paylasim_token'))::text, false);
do $$
declare v uuid := current_setting('test.alinan')::uuid;
begin
  assert (select owner_id from public.trips where id = v) = auth.uid(), '#432 KK5: yeni seyahatin sahibi X';
  assert (select kaynak_paylasim from public.trips where id = v) is not null, '#432 KK6: kaynak_paylasim dolu';
  assert (select start_date from public.trips where id = v) is null, '#432: tarihsiz';
  assert (select count(*) from public.days where trip_id = v) = 2, '#432: 2 gün';
  assert (select start_time from public.days where trip_id = v and index = 2) = '10:00', '#432: gün saati taşınır';
  assert (select count(*) from public.stops where trip_id = v) = 3, '#432: 3 durak';
  assert (select count(*) from public.places where trip_id = v and note is not null) = 0, '#432 KK2: not taşınmaz';
  assert (select count(*) from public.members where trip_id = v) = 1, '#432: üyeler taşınmaz';
  assert not public.is_member('43200000-0000-4000-8000-000000000001'), '#432: X kaynak seyahate üye olmaz';
  assert (select count(*) from public.olaylar where tur = 'paylasimdan_alindi' and user_id = auth.uid()) = 1, '#432 KK8: paylasimdan_alindi';
end $$;
insert into public.olaylar (tur) values ('paylasim_acildi');
reset role;
do $$ begin assert (select kaynak_paylasim from public.trips where id = current_setting('test.alinan')::uuid) = (select id from public.gezi_paylasim where token = current_setting('test.paylasim_token')), '#432 KK6: kaynak_paylasim doğru paylaşım'; end $$;
-- #330 (a): "Seyahatime al" kopyasının ekleme satırı koordinatı kopyalanan damgayla birlikte tutar (gece işi o damgadan
-- sayar); koordinat alan satırı (`field = 'lat'` vb.) yazılmaz.
do $$
declare v uuid := current_setting('test.alinan')::uuid;
begin
  assert exists (select 1 from public.places where trip_id = v and lat is not null), 'ön koşul: kopyalanan mekanda koordinat var';
  assert exists (select 1 from public.changes c join public.places p on p.id::text = c.entity_id
    where c.trip_id = v and c.entity = 'places' and c.old is null and c.new ? 'lat'
      and (c.new ->> 'google_fetched_at')::timestamptz = p.google_fetched_at),
    '#330 (a): kopyanın ekleme satırında koordinat, mekanın kopyalanan damgasıyla birlikte';
  assert not exists (select 1 from public.changes where trip_id = v and field in ('lat', 'lng', 'hotel_lat', 'hotel_lng')),
    '#330 (a): Seyahatime al kopyası koordinat alan satırı yazmaz';
end $$;

-- PRD §7: 30 günü geçen Google koordinatı girişsiz özette dönmez, Seyahatime al'da kopyalanmaz (place_id ve damga kalır).
reset role;
update public.places set google_fetched_at = now() - interval '31 days' where id = '43200000-0000-4000-8000-000000000011';
-- #515 inceleme 5: 29 günlük koordinat sınırın içinde, döner.
update public.places set google_fetched_at = now() - interval '29 days' where id = '43200000-0000-4000-8000-000000000012';
set role anon;
do $$
declare o jsonb := public.paylasim_ozeti(current_setting('test.paylasim_token'));
begin
  assert o #>> '{gunler,0,duraklar,1,ad}' = 'Kolezyum', 'ön koşul: eski damgalı durak Kolezyum';
  assert o #> '{gunler,0,duraklar,1,lat}' = 'null'::jsonb and o #> '{gunler,0,duraklar,1,lng}' = 'null'::jsonb, '#435: 31 günlük koordinat null: ' || o::text;
  assert (o #>> '{gunler,0,duraklar,0,lat}')::numeric = 41.90 and (o #>> '{gunler,0,duraklar,0,lng}')::numeric = 12.45, '#515: 29 günlük koordinat döner: ' || o::text;
end $$;
reset role;
set role authenticated;
select pg_temp.as_user(:PX);
select set_config('test.alinan2', public.paylasimdan_al(current_setting('test.paylasim_token'))::text, false);
reset role;
do $$
declare
  v uuid := current_setting('test.alinan2')::uuid;
  e public.places;
  t public.places;
begin
  select * into e from public.places where trip_id = v and place_id = 'ChIJ-kolezyum-432';
  select * into t from public.places where trip_id = v and place_id = 'ChIJ-muze-432';
  assert e.lat is null and e.lng is null, '#435: eski koordinat boş kopyalanır';
  assert e.google_fetched_at = (select google_fetched_at from public.places where id = '43200000-0000-4000-8000-000000000011'), '#435: google_fetched_at korunur';
  assert t.lat = 41.90 and t.lng = 12.45, '#435: taze koordinat kopyalanır';
end $$;
delete from public.trips where id = current_setting('test.alinan2')::uuid;

-- #435: 30 günü geçen şehir koordinatı da kopyalanmaz (place_id ve damga kalır).
update public.trips set google_fetched_at = now() - interval '90 days' where id = '43200000-0000-4000-8000-000000000001';
set role authenticated;
select pg_temp.as_user(:PX);
select set_config('test.alinan3', public.paylasimdan_al(current_setting('test.paylasim_token'))::text, false);
reset role;
do $$
declare
  y public.trips;
  k public.trips;
begin
  select * into y from public.trips where id = current_setting('test.alinan3')::uuid;
  select * into k from public.trips where id = '43200000-0000-4000-8000-000000000001';
  assert k.lat is not null, 'ön koşul: kaynakta şehir koordinatı var';
  assert y.lat is null and y.lng is null, '#435: 90 günlük şehir koordinatı null kopyalanır';
  assert y.city_place_id is not distinct from k.city_place_id and y.google_fetched_at = k.google_fetched_at, '#435: şehir place_id ve damga korunur';
end $$;
delete from public.trips where id = current_setting('test.alinan3')::uuid;
update public.trips set google_fetched_at = now() where id = '43200000-0000-4000-8000-000000000001';

-- #435: misafir (anonim) Seyahatime al ile seyahat kuramaz.
set role authenticated;
select pg_temp.as_user(:PM, true);
select pg_temp.hata_bekle($$select public.paylasimdan_al(current_setting('test.paylasim_token'))$$, '42501');
reset role;

-- #435: misafir (anonim) üye link açamaz.
insert into public.members (trip_id, user_id, display_name) values ('43200000-0000-4000-8000-000000000001', :PM, 'Misafir');
set role authenticated;
select pg_temp.as_user(:PM, true);
do $$ begin assert public.is_member('43200000-0000-4000-8000-000000000001') and public.is_anonymous(), 'ön koşul: PM misafir üye'; end $$;
select pg_temp.hata_bekle($$insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001')$$, '42501');
reset role;
delete from public.members where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PM;

-- KK3: kapatılan link "kapalı" döner, yeniden açılamaz, Seyahatime al yapılamaz; oluşturan seyahatten çıkınca da kapalı sayılır.
set role authenticated;
select pg_temp.as_user(:PA);
update public.gezi_paylasim set acik = false;
-- #517 KK1/KK5: kapanınca da B satırı görür (eski true, yeni false); X görmez; satırda token yok.
select pg_temp.as_user(:PB);
do $$ begin assert exists (select 1 from public.changes where trip_id = '43200000-0000-4000-8000-000000000001' and entity = 'gezi_paylasim'
  and field = 'acik' and old = 'true'::jsonb and new = 'false'::jsonb and user_id = '43200000-0000-4000-8000-0000000000a1'), '#517 KK1: B kapatma kaydını görür'; end $$;
-- #530 3. inceleme 4: kapatılan link "Gezini paylaş" adımını geri getirmez (hiç paylaşıldı = evet).
do $$ begin assert public.paylasim_yapildi('43200000-0000-4000-8000-000000000001'), '#530-3.4: kapatılsa da paylaşıldı sayılır'; end $$;
select pg_temp.as_user(:PX);
do $$ begin assert not exists (select 1 from public.changes where entity = 'gezi_paylasim'), '#517 KK5: X kapatma kaydını görmez'; end $$;
reset role;
do $$ begin assert not exists (select 1 from public.changes c where c.entity = 'gezi_paylasim'
  and position(current_setting('test.paylasim_token') in row_to_json(c)::text) > 0), '#517 KK1: kayıtta token yok'; end $$;
set role authenticated;
select pg_temp.as_user(:PA);
do $$ begin assert (select kapatildi_at from public.gezi_paylasim where token = current_setting('test.paylasim_token')) is not null, '#432 KK3: kapatma damgası'; end $$;
select pg_temp.hata_bekle($$update public.gezi_paylasim set acik = true$$, '42501');
reset role;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token')) = '{"kapali": true}'::jsonb, '#432 KK3: kapalı link'; end $$;
do $$ begin assert public.paylasim_onizleme(current_setting('test.paylasim_token')) is null, '#432 KK4: kapalı linkte önizleme özeti yok'; end $$;
do $$ begin assert not public.paylasim_harita_izni(current_setting('test.paylasim_token')), '#432: kapalı linkte harita yok'; end $$;
reset role;
set role authenticated;
select pg_temp.as_user(:PX);
select pg_temp.hata_bekle($$select public.paylasimdan_al(current_setting('test.paylasim_token'))$$, 'P0002');
select pg_temp.as_user(:PB);
insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001');
reset role;
select set_config('test.paylasim_token_b', (select token from public.gezi_paylasim where olusturan = :PB and acik), false);
delete from public.members where trip_id = '43200000-0000-4000-8000-000000000001' and user_id = :PB;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token_b')) = '{"kapali": true}'::jsonb, '#432: oluşturan çıkınca link kapalı sayılır'; end $$;
reset role;
do $$ begin assert (select not acik and kapatildi_at is not null from public.gezi_paylasim where token = current_setting('test.paylasim_token_b')), '#435: oluşturan çıkınca link kapanır'; end $$;
-- Yeniden üye olsa da eski link canlanmaz.
insert into public.members (trip_id, user_id, display_name) values ('43200000-0000-4000-8000-000000000001', :PB, 'Berk');
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token_b')) = '{"kapali": true}'::jsonb, '#435: yeniden üyelikte eski link kapalı kalır'; end $$;
reset role;
-- #530 3. inceleme 1: sahip olmayan üye (Q) hesabını silince açık linki kapanır ve "kapandı" kaydı düşer.
\set PQ '''43200000-0000-4000-8000-0000000000c3'''
insert into auth.users (id, is_anonymous) values (:PQ, false);
insert into public.members (trip_id, user_id, display_name) values ('43200000-0000-4000-8000-000000000001', :PQ, 'Kerem');
set role authenticated;
select pg_temp.as_user(:PQ);
insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001');
reset role;
select set_config('test.paylasim_token_q', (select token from public.gezi_paylasim where olusturan = :PQ and acik), false);
delete from auth.users where id = :PQ;
do $$
declare g public.gezi_paylasim;
begin
  select * into g from public.gezi_paylasim where token = current_setting('test.paylasim_token_q');
  assert g.olusturan is null and not g.acik and g.kapatildi_at is not null, '#530-3.1: hesap silinince link kapanır: ' || row_to_json(g)::text;
  assert exists (select 1 from public.changes where entity = 'gezi_paylasim' and entity_id = g.id::text
    and old = 'true'::jsonb and new = 'false'::jsonb and user_id is null), '#530-3.1: kapandı kaydı düşer';
end $$;
set role anon;
do $$ begin assert public.paylasim_ozeti(current_setting('test.paylasim_token_q')) = '{"kapali": true}'::jsonb, '#530-3.1: silinen hesabın linki kapalı'; end $$;
reset role;

-- #530 inceleme 6: açık linki olan seyahat silinir; hata yok, `changes`'ta paylaşım satırı kalmaz (cascade bekçisi).
set role authenticated;
select pg_temp.as_user(:PB);
insert into public.gezi_paylasim (trip_id) values ('43200000-0000-4000-8000-000000000001');
reset role;
do $$ begin assert exists (select 1 from public.gezi_paylasim where trip_id = '43200000-0000-4000-8000-000000000001' and acik), 'ön koşul: açık link var'; end $$;
delete from public.trips where id = current_setting('test.alinan')::uuid or id = '43200000-0000-4000-8000-000000000001';
do $$ begin assert not exists (select 1 from public.changes where entity = 'gezi_paylasim' and trip_id = '43200000-0000-4000-8000-000000000001'), '#530-6: silinen seyahatte paylaşım kaydı kalmaz'; end $$;
delete from public.olaylar where tur in ('paylasimdan_alindi', 'paylasim_acildi');
delete from public.sehirler where id = '43200000-0000-4000-8000-000000000020';
delete from auth.users where id in (:PA, :PB, :PX, :PM);
do $$ begin assert (select count(*) from public.gezi_paylasim) = 0, '#432: seyahat silinince linkler de silinir'; end $$;

-- #407 Arkadaşlar sekmesi: kişiler (birlikte gezdiklerin), açık paylaşımların akışı, ♥ (KK1, KK2, KK3, KK3b) + #533 incelemesi.
-- A: Bursa (A, B, D, misafir G) ve tek başına Antalya, Eskişehir. C: İzmir. B, Bursa'nın üyesi: Bursa linki B'nin akışına girmez
-- (kendi seyahati), Antalya linki girer. Eskişehir linki bu sürümden önce açılmış sayılır (akista = false), akışa girmez.
\set FA '''40700000-0000-4000-8000-0000000000a1'''
\set FB '''40700000-0000-4000-8000-0000000000b2'''
\set FC '''40700000-0000-4000-8000-0000000000c3'''
\set FD '''40700000-0000-4000-8000-0000000000d4'''
\set FG '''40700000-0000-4000-8000-0000000000e5'''
reset role;
insert into auth.users (id, is_anonymous) values (:FA, false), (:FB, false), (:FC, false), (:FD, false), (:FG, true);
insert into public.profiles (id, name, username, photo_url) values
  (:FA, 'Ayşe Yılmaz', 'ayse407', 'https://lh3.googleusercontent.com/a/ayse407'), (:FC, 'Can', 'can407', null);
insert into public.trips (id, owner_id, name, city_place_id, city_label, country_code, lat, lng, tz) values
  ('40700000-0000-4000-8000-000000000001', :FA, null, 'ChIJ-bursa-407', 'Bursa', 'TR', 40.18, 29.06, 'Europe/Istanbul'),
  ('40700000-0000-4000-8000-000000000002', :FC, null, 'ChIJ-izmir-407', 'İzmir', 'TR', 38.42, 27.14, 'Europe/Istanbul'),
  ('40700000-0000-4000-8000-000000000003', :FA, null, 'ChIJ-antalya-407', 'Antalya', 'TR', 36.88, 30.70, 'Europe/Istanbul'),
  ('40700000-0000-4000-8000-000000000004', :FA, null, 'ChIJ-eskisehir-407', 'Eskişehir', 'TR', 39.77, 30.52, 'Europe/Istanbul');
update public.members set display_name = 'Ayşe' || chr(160) || 'Yılmaz' where user_id = :FA;
insert into public.members (trip_id, user_id, display_name, guest) values
  ('40700000-0000-4000-8000-000000000001', :FB, 'Berk', false), ('40700000-0000-4000-8000-000000000001', :FD, 'Deniz Kaya', false),
  ('40700000-0000-4000-8000-000000000001', :FG, 'Misafir', true);
set role authenticated;
select pg_temp.as_user(:FA);
insert into public.gezi_paylasim (trip_id) values
  ('40700000-0000-4000-8000-000000000001'), ('40700000-0000-4000-8000-000000000003'), ('40700000-0000-4000-8000-000000000004');
select pg_temp.as_user(:FC);
insert into public.gezi_paylasim (trip_id) values ('40700000-0000-4000-8000-000000000002');
reset role;
-- İnceleme 2: bu sürümden önce açılmış link (migration var olan satırları false yapar; yenilerin varsayılanı true).
update public.gezi_paylasim set akista = false where trip_id = '40700000-0000-4000-8000-000000000004';
do $$ begin assert (select bool_and(akista) from public.gezi_paylasim where trip_id <> '40700000-0000-4000-8000-000000000004'), '#533: yeni link akışa açık'; end $$;
select set_config('test.l1', (select id::text from public.gezi_paylasim where trip_id = '40700000-0000-4000-8000-000000000001'), false);
select set_config('test.l2', (select id::text from public.gezi_paylasim where trip_id = '40700000-0000-4000-8000-000000000002'), false);
select set_config('test.l3', (select id::text from public.gezi_paylasim where trip_id = '40700000-0000-4000-8000-000000000003'), false);
select set_config('test.l4', (select id::text from public.gezi_paylasim where trip_id = '40700000-0000-4000-8000-000000000004'), false);
select set_config('test.l3_token', (select token from public.gezi_paylasim where trip_id = '40700000-0000-4000-8000-000000000003'), false);
set role authenticated;
-- KK1/KK2/KK3: B, A ile birlikte gezdi: kişilerde A ve D var (yalnız ilk ad), C ve kendisi yok; akışta yalnız A'nın Antalya
-- linki (Bursa B'nin kendi seyahati, Eskişehir eski link); token, soyadı ve ♥ sayısı yok.
select pg_temp.as_user(:FB);
do $$
declare r record; m text;
begin
  assert (select array_agg(user_id order by user_id) from public.arkadaslarim()) = array['40700000-0000-4000-8000-0000000000a1', '40700000-0000-4000-8000-0000000000d4', '40700000-0000-4000-8000-0000000000e5']::uuid[], '#407 KK1: birlikte gezdiklerin';
  assert (select ad from public.arkadaslarim() where user_id = '40700000-0000-4000-8000-0000000000a1') = 'Ayşe', '#533 8a: kişi satırında ilk ad (U+00A0)';
  assert (select ad from public.arkadaslarim() where user_id = '40700000-0000-4000-8000-0000000000d4') = 'Deniz', '#533 8a: kişi satırında ilk ad';
  -- PR #612 inceleme 1: misafir hesap `misafir = true`, diğerleri false; Arkadaşlar sekmesinin kümesi, sırası, adı ve fotoğrafı aynı.
  assert (select misafir from public.arkadaslarim() where user_id = '40700000-0000-4000-8000-0000000000e5'), '#574: misafir yol arkadaşı işaretli';
  assert (select bool_and(not misafir) from public.arkadaslarim() where user_id <> '40700000-0000-4000-8000-0000000000e5'), '#574: normal arkadaş misafir değil';
  assert (select array_agg(row(user_id, ad, foto)::text) from public.arkadaslarim())
    = array['(40700000-0000-4000-8000-0000000000d4,Deniz,)', '(40700000-0000-4000-8000-0000000000e5,Misafir,)',
            '(40700000-0000-4000-8000-0000000000a1,Ayşe,https://lh3.googleusercontent.com/a/ayse407)'],
    '#574: Arkadaşlar sekmesinin sonuç kümesi ve sırası değişmedi: ' || (select array_agg(row(user_id, ad, foto)::text) from public.arkadaslarim())::text;
  assert pg_get_function_result('public.arkadaslarim()'::regprocedure) = 'TABLE(user_id uuid, ad text, foto text, misafir boolean)',
    '#574: dönüş kolonları';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.arkadaslarim()'::regprocedure),
    '#574: arkadaslarim security definer ve search_path korunur';
  assert has_function_privilege('authenticated', 'public.arkadaslarim()', 'execute')
    and not has_function_privilege('anon', 'public.arkadaslarim()', 'execute'), '#574: yetkiler korunur';
  assert (select count(*) from public.arkadas_paylasimlari()) = 1, '#407 KK2 + #533 1, 2: yalnız birlikte gezilen kişinin, kendi seyahatin olmayan, yeni linki';
  select * into r from public.arkadas_paylasimlari();
  m := row_to_json(r)::text;
  assert r.id = current_setting('test.l3')::uuid and r.paylasan_ad = 'Ayşe' and r.sehir = 'Antalya', '#407 KK2: kart: ' || m;
  assert r.foto = 'https://lh3.googleusercontent.com/a/ayse407', '#533: kartta kişinin fotoğrafı: ' || m;
  assert r.gun_sayisi = 1 and r.kisi_sayisi = 1 and r.kisi_kip = 'gidiyor' and not r.begendim, '#407 KK2: özet: ' || m;
  assert position(current_setting('test.l3_token') in m) = 0 and position('Yılmaz' in m) = 0, '#407 KK3: token ve soyadı akışta yok';
  assert position('begeni_sayisi' in m) = 0, '#533 soru 1: ♥ sayısı istemciye dönmez';
  assert (select count(*) from public.gezi_paylasim) = 0, '#407 KK3: gezi_paylasim select kuralı değişmedi';
  assert (public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) ->> 'kapali')::boolean is false, '#407 KK3: kart alıcı ekranını kimlikle açar';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) ->> 'paylasan' = 'Ayşe', '#407 KK3: alıcı ekranında ilk ad';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l2')::uuid) is null, '#407 KK3: birlikte gezilmeyenin linki açılmaz';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l4')::uuid) is null, '#533 2: eski link kimlikle açılmaz';
  assert public.paylasim_harita_izni_kimlik(current_setting('test.l3')::uuid), '#407 KK3: harita izni kimlikle';
  assert not public.paylasim_harita_izni_kimlik(current_setting('test.l2')::uuid), '#533 8c: birlikte gezilmeyenin haritası kimlikle açılmaz';
  assert not public.paylasim_harita_izni_kimlik(current_setting('test.l4')::uuid), '#533 8c: eski linkin haritası kimlikle açılmaz';
end $$;
-- #710 KK1/KK3: akış satırı kaynak seyahatin saat dilimini taşır; yalnız görünen satırda dolu, başka kolon açılmaz.
-- Antalya (B'nin gördüğü) ve İzmir (C'nin, B görmez) farklı dilime alınır; test sonunda geri döner.
reset role;
update public.trips set tz = 'Asia/Tokyo' where id = '40700000-0000-4000-8000-000000000003';
update public.trips set tz = 'America/New_York' where id = '40700000-0000-4000-8000-000000000002';
set role authenticated;
select pg_temp.as_user(:FB);
do $$
declare r record;
begin
  assert (select count(*) from public.arkadas_paylasimlari()) = 1, '#710 KK3: görünen satır kümesi değişmedi';
  select * into r from public.arkadas_paylasimlari();
  assert r.id = current_setting('test.l3')::uuid and r.tz = 'Asia/Tokyo', '#710 KK1: satırda kaynak seyahatin dilimi: ' || row_to_json(r)::text;
  assert position('America/New_York' in (select coalesce(json_agg(x)::text, '') from public.arkadas_paylasimlari() x)) = 0,
    '#710 KK3: görünmeyen seyahatin dilimi akışa girmez';
  assert pg_get_function_result('public.arkadas_paylasimlari()'::regprocedure) = 'TABLE(id uuid, paylasan uuid, paylasan_ad text, '
    'foto text, sehir text, ad text, olusturuldu timestamp with time zone, gun_sayisi integer, durak_sayisi integer, '
    'kisi_sayisi integer, kisi_kip text, begendim boolean, tz text, kapak_sehir uuid)', '#710 KK3 · #895: yalnız tz ve kapak şehri eklendi: '
    || pg_get_function_result('public.arkadas_paylasimlari()'::regprocedure);
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.arkadas_paylasimlari()'::regprocedure),
    '#710 KK1: security definer ve search_path korunur';
  assert has_function_privilege('authenticated', 'public.arkadas_paylasimlari()', 'execute')
    and not has_function_privilege('anon', 'public.arkadas_paylasimlari()', 'execute'), '#710 KK1: yetkiler korunur';
end $$;
reset role;
update public.trips set tz = 'Europe/Istanbul' where id in ('40700000-0000-4000-8000-000000000002', '40700000-0000-4000-8000-000000000003');
-- #519 KK5: kimlikle açılış (`paylasim_ozeti_kimlik`, aynı gövde): girişli B'ye yalnız adsız durakta place_id döner.
-- Duraklar yalnız bu test için eklenir ve sonra silinir (sonraki testlerin gün/durak sayıları değişmesin).
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('51900000-0000-4000-8000-000000000020', 'Deneme 519', 'deneme-519', 36.9, 30.7, true);
insert into public.yerler (sehir_id, place_id, ad, lat, lng, yayin) values
  ('51900000-0000-4000-8000-000000000020', 'ChIJ-adli-519', 'Deneme Müzesi 519', 36.88, 30.70, true);
insert into public.places (id, trip_id, place_id, primary_type, lat, lng, added_by) values
  ('51900000-0000-4000-8000-000000000011', '40700000-0000-4000-8000-000000000003', 'ChIJ-adli-519', 'museum', 36.88, 30.70, :FA),
  ('51900000-0000-4000-8000-000000000012', '40700000-0000-4000-8000-000000000003', 'ChIJ-adsiz-519', 'cafe', 36.89, 30.71, :FA);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes)
select '40700000-0000-4000-8000-000000000003', d.id, x.p::uuid, x.k, 30
from (values ('51900000-0000-4000-8000-000000000011', 'a'), ('51900000-0000-4000-8000-000000000012', 'b')) x(p, k)
join public.days d on d.trip_id = '40700000-0000-4000-8000-000000000003' and d.index = 1;
set role authenticated;
select pg_temp.as_user(:FB);
do $$
declare o jsonb := public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
begin
  assert o #>> '{gunler,0,duraklar,0,ad}' = 'Deneme Müzesi 519' and not (o #> '{gunler,0,duraklar,0}' ? 'place_id'),
    '#519 KK1: kimlikle açılışta adı olan durakta place_id yok: ' || o::text;
  assert o #>> '{gunler,0,duraklar,1,ad}' is null and o #>> '{gunler,0,duraklar,1,place_id}' = 'ChIJ-adsiz-519',
    '#519 KK1: kimlikle açılışta adsız durakta place_id: ' || o::text;
end $$;
reset role;
delete from public.stops where place_ref in ('51900000-0000-4000-8000-000000000011', '51900000-0000-4000-8000-000000000012');
delete from public.places where id in ('51900000-0000-4000-8000-000000000011', '51900000-0000-4000-8000-000000000012');
delete from public.yerler where place_id = 'ChIJ-adli-519';
delete from public.sehirler where id = '51900000-0000-4000-8000-000000000020';
set role authenticated;
select pg_temp.as_user(:FB);
-- #540 KK3: akış izleyenden başlar (kısmi indeks); A ile iki ortak seyahat olsa da kart bir kez gelir.
do $$ begin assert (select indexdef like '%(olusturan) WHERE (acik AND akista)' from pg_indexes where indexname = 'gezi_paylasim_olusturan_akista'), '#540 KK3: kısmi indeks'; end $$;
reset role;
insert into public.trips (id, owner_id, name, city_place_id, city_label, country_code, lat, lng, tz) values
  ('40700000-0000-4000-8000-000000000005', :FA, null, 'ChIJ-bolu-407', 'Bolu', 'TR', 40.73, 31.61, 'Europe/Istanbul');
insert into public.members (trip_id, user_id, display_name, guest) values ('40700000-0000-4000-8000-000000000005', :FB, 'Berk', false);
set role authenticated;
select pg_temp.as_user(:FB);
do $$ begin assert (select array_agg(id) from public.arkadas_paylasimlari()) = array[current_setting('test.l3')::uuid], '#540 KK3: iki ortak seyahatte kart bir kez'; end $$;
reset role;
delete from public.trips where id = '40700000-0000-4000-8000-000000000005';
set role authenticated;
select pg_temp.as_user(:FB);
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l2')::uuid)$$, 'P0002');
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l4')::uuid)$$, 'P0002');
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l4')::uuid)$$, '42501');
do $$ begin assert public.paylasimdan_al_kimlik(current_setting('test.l3')::uuid) is not null, '#407 KK3: Seyahatime al kimlikle'; end $$;
-- Soru 4: kimlikle açılış `acilma_sayisi`'na sayılır ama 500/gün tavanına sayılmaz; tavan dolu olsa da sayaç artar.
-- (#540 KK4: B bugün zaten açtı; bugün ilk kez açan D.)
reset role;
update public.gezi_paylasim set acilma_sayisi = 0, acilma_gunu = current_date, acilma_gun_sayisi = 500 where id = current_setting('test.l3')::uuid;
set role authenticated;
select pg_temp.as_user(:FD);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
reset role;
do $$ begin assert (select acilma_sayisi = 1 and acilma_gun_sayisi = 500 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#533 soru 4: akıştan açılış tavana sayılmaz'; end $$;
-- Linkle açılış tavanı değişmedi: tavan doluyken sayaç durur.
set role anon;
select pg_temp.as_user(null);
select public.paylasim_ozeti(current_setting('test.l3_token'));
reset role;
do $$ begin assert (select acilma_sayisi = 1 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#517 KK-ek2: linkle açılış tavanı sürüyor'; end $$;
-- #540 KK4: kimlikle açılış kişi başına günde en çok bir kez sayılır. B ve D bugün açtı: yeniden açışları sayılmaz.
update public.gezi_paylasim set acilma_sayisi = 0 where id = current_setting('test.l3')::uuid;
set role authenticated;
select pg_temp.as_user(:FB);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
select pg_temp.as_user(:FD);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
reset role;
do $$ begin assert (select acilma_sayisi = 0 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#540 KK4: aynı gün ikinci açılış sayılmaz'; end $$;
do $$ begin assert (select count(*) from public.paylasim_acilisi where paylasim_id = current_setting('test.l3')::uuid) = 2, '#540 KK4: (paylaşım, kişi) başına tek satır'; end $$;
-- Ertesi gün (B'nin son açılışı dün): ilk açılış sayılır, ikincisi sayılmaz; D'ninki yine sayılmaz.
update public.paylasim_acilisi set gun = current_date - 1 where user_id = :FB;
set role authenticated;
select pg_temp.as_user(:FB);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
select pg_temp.as_user(:FD);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
reset role;
do $$ begin assert (select acilma_sayisi = 1 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#540 KK4: ertesi gün bir kez daha sayılır'; end $$;
do $$ begin assert (select gun = current_date from public.paylasim_acilisi where user_id = '40700000-0000-4000-8000-0000000000b2' and paylasim_id = current_setting('test.l3')::uuid), '#540 KK4: gün ilerler'; end $$;
-- #540 KK4 (Ürün kararı): sayaç kısa ömürlü; ertesi gün açılınca önceki günün satırları (başka paylaşım ve kişininki de)
-- silinir, tabloda yalnız bugünün satırları kalır. Dünkü iki satır eklenir: D'nin Bursa'sı (bu paylaşım değil) ve D'nin
-- Antalya'sı (bu paylaşım, dün); B bugün Antalya'yı açar.
update public.paylasim_acilisi set gun = current_date - 1 where user_id = :FD;
insert into public.paylasim_acilisi (paylasim_id, user_id, gun) values (current_setting('test.l1')::uuid, :FD, current_date - 1);
do $$ begin assert (select count(*) from public.paylasim_acilisi where gun < current_date) = 2, '#540 KK4 ön koşul: dünün iki satırı'; end $$;
set role authenticated;
select pg_temp.as_user(:FB);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
reset role;
do $$ begin assert not exists (select 1 from public.paylasim_acilisi where gun < current_date), '#540 KK4: ertesi gün önceki günün satırı kalmaz'; end $$;
do $$ begin assert (select array_agg(user_id) from public.paylasim_acilisi) = array['40700000-0000-4000-8000-0000000000b2'::uuid], '#540 KK4: yalnız bugünün satırı kalır'; end $$;
do $$ begin assert (select acilma_sayisi = 1 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#540 KK4: B bugün ikinci kez sayılmaz'; end $$;
-- D bugün yeniden açar: dünkü satırı silindiği için bir kez sayılır.
set role authenticated;
select pg_temp.as_user(:FD);
select public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
reset role;
do $$ begin assert (select acilma_sayisi = 2 from public.gezi_paylasim where id = current_setting('test.l3')::uuid), '#540 KK4: dünkü satırı silinen D bugün bir kez sayılır'; end $$;
-- #540 KK4: açılış kaydı istemciye kapalı (okuma, yazma, silme yok).
set role authenticated;
select pg_temp.as_user(:FB);
select pg_temp.hata_bekle($$select * from public.paylasim_acilisi$$, '42501');
select pg_temp.hata_bekle($$insert into public.paylasim_acilisi (paylasim_id, user_id, gun) values (current_setting('test.l3')::uuid, auth.uid(), current_date + 1)$$, '42501');
select pg_temp.hata_bekle($$update public.paylasim_acilisi set gun = current_date - 1$$, '42501');
select pg_temp.hata_bekle($$delete from public.paylasim_acilisi$$, '42501');
reset role;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select * from public.paylasim_acilisi$$, '42501');
reset role;
set role authenticated;
-- A kendi paylaşımını akışta görmez; D, B ile aynı: Bursa (kendi seyahati) yok, Antalya var.
select pg_temp.as_user(:FA);
do $$ begin assert (select count(*) from public.arkadas_paylasimlari()) = 0, '#407 KK2: kendi paylaşımın akışta yok'; end $$;
select pg_temp.as_user(:FD);
do $$ begin assert (select array_agg(id) from public.arkadas_paylasimlari()) = array[current_setting('test.l3')::uuid], '#533 1: üyesi olduğun seyahatin linki akışta yok'; end $$;
-- C (birlikte gezmedi) A'nın linkini görmez, açamaz, beğenemez.
select pg_temp.as_user(:FC);
do $$
begin
  assert (select count(*) from public.arkadaslarim()) = 0 and (select count(*) from public.arkadas_paylasimlari()) = 0, '#407 KK3: C kimseyi görmez';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) is null and not public.paylasim_harita_izni_kimlik(current_setting('test.l3')::uuid), '#407 KK3: C açamaz';
end $$;
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l3')::uuid)$$, 'P0002');
-- #533 8b: misafir oturum (Bursa üyesi G) akışı görmez, kimlikle açamaz, ♥ veremez.
select pg_temp.as_user(:FG, true);
do $$
begin
  assert (select count(*) from public.arkadas_paylasimlari()) = 0, '#533 8b: misafir akışı görmez';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) is null, '#533 8b: misafir kimlikle açamaz';
  assert not public.paylasim_harita_izni_kimlik(current_setting('test.l3')::uuid), '#533 8b: misafir haritayı kimlikle açamaz';
end $$;
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l3')::uuid)$$, 'P0002');
-- KK3b: B ve D beğenir, kişi başına bir kez; başkası adına beğenemez; kim beğendi yalnız kendine görünür.
select pg_temp.as_user(:FB);
insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid);
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid)$$, '23505');
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id, user_id) values (current_setting('test.l3')::uuid, '40700000-0000-4000-8000-0000000000d4')$$, '42501');
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l2')::uuid)$$, '42501');
select pg_temp.as_user(:FD);
insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid);
do $$ begin assert (select count(*) from public.paylasim_begeni) = 1, '#407 KK3b: yalnız kendi beğenini görürsün'; end $$;
select pg_temp.as_user(:FB);
do $$ begin assert (select begendim from public.arkadas_paylasimlari()), '#407 KK3b: benim beğenim'; end $$;
delete from public.paylasim_begeni where paylasim_id = current_setting('test.l3')::uuid;
select pg_temp.as_user(:FA);
do $$ begin assert (select count(*) from public.paylasim_begeni) = 0, '#407 KK3b: paylaşan kim beğendi görmez'; end $$;
delete from public.paylasim_begeni;
reset role;
do $$ begin assert (select count(*) from public.paylasim_begeni where paylasim_id = current_setting('test.l3')::uuid) = 1, '#407 KK3b: B geri aldı, başkasınınki silinmez'; end $$;
-- KK3: seyahatten çıkarılan (D) artık kişileri ve paylaşımları görmez, beğenemez.
delete from public.members where trip_id = '40700000-0000-4000-8000-000000000001' and user_id = :FD;
set role authenticated;
select pg_temp.as_user(:FD);
do $$
begin
  assert (select count(*) from public.arkadaslarim()) = 0 and (select count(*) from public.arkadas_paylasimlari()) = 0, '#407 KK3: çıkarılan kişi görmez';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) is null, '#407 KK3: çıkarılan kişi açamaz';
end $$;
select pg_temp.hata_bekle($$insert into public.paylasim_begeni (paylasim_id) values (current_setting('test.l3')::uuid)$$, '42501');
-- KK2: link kapanınca kart akıştan düşer; akıştan açılan ekran "{ad} bu paylaşımı kapattı." der (#533 4).
select pg_temp.as_user(:FA);
update public.gezi_paylasim set acik = false where id = current_setting('test.l3')::uuid;
select pg_temp.as_user(:FB);
do $$
declare o jsonb := public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid);
begin
  assert (select count(*) from public.arkadas_paylasimlari()) = 0, '#407 KK2: kapanan link düşer';
  assert (o ->> 'kapali')::boolean and o ->> 'paylasan' = 'Ayşe' and o - 'kapali' - 'paylasan' = '{}'::jsonb, '#533 4: kapalı + ilk ad, başka alan yok: ' || o::text;
end $$;
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l3')::uuid)$$, 'P0002');
select pg_temp.as_user(:FC);
do $$ begin assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) is null, '#533 4: birlikte gezmeyene kapalı link de görünmez'; end $$;
-- #540 KK5: oluşturanı silinmiş (null) paylaşım: açık da kapalı da olsa null; "kapalı" bilgisi dönmez, sayaç artmaz.
select pg_temp.as_user(:FB);
do $$ begin assert (public.paylasim_ozeti_kimlik(current_setting('test.l1')::uuid) ->> 'kapali')::boolean is false, '#540 KK5 ön koşul: Bursa linki açılır'; end $$;
reset role;
update public.gezi_paylasim set olusturan = null, acilma_sayisi = 0 where id in (current_setting('test.l1')::uuid, current_setting('test.l3')::uuid);
update public.paylasim_acilisi set gun = current_date - 1;
set role authenticated;
select pg_temp.as_user(:FB);
do $$
begin
  assert public.paylasim_ozeti_kimlik(current_setting('test.l3')::uuid) is null, '#540 KK5: sahipsiz kapalı link null, "kapalı" yok';
  assert public.paylasim_ozeti_kimlik(current_setting('test.l1')::uuid) is null, '#540 KK5: sahipsiz açık link null';
end $$;
reset role;
do $$ begin assert (select sum(acilma_sayisi) from public.gezi_paylasim where id in (current_setting('test.l1')::uuid, current_setting('test.l3')::uuid)) = 0, '#540 KK5: sahipsiz linkte sayaç artmaz'; end $$;
-- #533 8c: anon rolü hiçbir arkadaş fonksiyonunu çağıramaz.
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select * from public.arkadas_paylasimlari()$$, '42501');
select pg_temp.hata_bekle($$select * from public.arkadaslarim()$$, '42501');
select pg_temp.hata_bekle($$select public.paylasim_ozeti_kimlik(current_setting('test.l2')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.paylasim_harita_izni_kimlik(current_setting('test.l2')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.paylasimdan_al_kimlik(current_setting('test.l2')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.ilk_kelime('a b')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:FB);
select pg_temp.hata_bekle($$select public.paylasim_ozeti_govde(current_setting('test.l3')::uuid)$$, '42501');
reset role;
delete from public.trips where owner_id in (:FA, :FB, :FC, :FD, :FG);
delete from public.olaylar where user_id in (:FA, :FB, :FC, :FD, :FG);
delete from auth.users where id in (:FA, :FB, :FC, :FD, :FG);
do $$ begin assert (select count(*) from public.paylasim_begeni) = 0, '#407: hesap silinince beğeniler de silinir'; end $$;

-- #573 Uygulama içi davet (KK1): seyahat_davetleri. A: Bursa (A, B, D, misafir G) ve Urla (A, M; 5–6 Aralık). C: İzmir (yalnız).
-- M ve D ayrıca Mardin'de birlikte. B, M ile hiç birlikte gezmedi (M'nin fotoğrafı B'ye dönmez, #229).
\set SA '''57300000-0000-4000-8000-0000000000a1'''
\set SB '''57300000-0000-4000-8000-0000000000b2'''
\set SC '''57300000-0000-4000-8000-0000000000c3'''
\set SD '''57300000-0000-4000-8000-0000000000d4'''
\set SG '''57300000-0000-4000-8000-0000000000e5'''
\set SM '''57300000-0000-4000-8000-0000000000f6'''
reset role;
insert into auth.users (id, is_anonymous) values (:SA, false), (:SB, false), (:SC, false), (:SD, false), (:SG, true), (:SM, false);
insert into public.profiles (id, name, username, photo_url) values
  (:SA, 'Ayşe Yılmaz', 'ayse573', 'https://example.com/ayse.jpg'), (:SB, 'Berk', 'berk573', null),
  (:SM, 'Mert Can', 'mert573', 'https://example.com/mert.jpg');
insert into public.trips (id, owner_id, name, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('57300000-0000-4000-8000-000000000001', :SA, null, 'ChIJ-bursa-573', 'Bursa', 'TR', 40.18, 29.06, 'Europe/Istanbul', null, null),
  ('57300000-0000-4000-8000-000000000002', :SA, 'Urla bağ rotası', 'ChIJ-urla-573', 'Urla', 'TR', 38.32, 26.76, 'Europe/Istanbul', '2026-12-05', '2026-12-06'),
  ('57300000-0000-4000-8000-000000000003', :SC, null, 'ChIJ-izmir-573', 'İzmir', 'TR', 38.42, 27.14, 'Europe/Istanbul', null, null),
  ('57300000-0000-4000-8000-000000000004', :SM, null, 'ChIJ-mardin-573', 'Mardin', 'TR', 37.31, 40.73, 'Europe/Istanbul', null, null),
  ('57300000-0000-4000-8000-000000000005', :SA, null, 'ChIJ-sile-573', 'Şile', 'TR', 41.17, 29.61, 'Europe/Istanbul', null, null);
insert into public.members (trip_id, user_id, display_name, guest) values
  ('57300000-0000-4000-8000-000000000001', :SB, 'Berk', false), ('57300000-0000-4000-8000-000000000001', :SD, 'Deniz', false),
  ('57300000-0000-4000-8000-000000000001', :SG, 'Misafir', true), ('57300000-0000-4000-8000-000000000002', :SM, 'Mert Can', false),
  ('57300000-0000-4000-8000-000000000004', :SD, 'Deniz', false);
select set_config('test.urla', '57300000-0000-4000-8000-000000000002', false);
set role authenticated;

-- KK1: A, birlikte gezdiği B'yi Urla'ya davet eder; aynı kişiye ikinci bekleyen davet yazılmaz.
select pg_temp.as_user(:SA);
do $$
begin
  assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[]) = 1, '#573 KK1: davet yazılır';
  assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2', '57300000-0000-4000-8000-0000000000b2']::uuid[]) = 0, '#573 KK1: en çok bir bekleyen davet';
  -- Kendine, zaten üye olana (M) davet yazılmaz; boş liste bir şey yazmaz.
  assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000a1', '57300000-0000-4000-8000-0000000000f6']::uuid[]) = 0, '#573 KK1: kendine ve üyeye davet yok';
  assert public.davet_gonder(current_setting('test.urla')::uuid, array[]::uuid[]) = 0, '#573 KK1: boş liste';
  assert (select count(*) from public.seyahat_davetleri) = 1, '#573 KK1: tek satır';
  assert (select durum from public.seyahat_davetleri) = 'bekliyor', '#573 KK1: durum bekliyor';
end $$;
-- KK1: ortak seyahat geçmişi olmayan (C) ve misafir hesap (G) davet edilemez; biri tutmazsa hiçbiri yazılmaz (D de yazılmaz).
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000c3']::uuid[])$$, '42501');
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000e5']::uuid[])$$, '42501');
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4', '57300000-0000-4000-8000-0000000000c3']::uuid[])$$, '42501');
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, (select array_agg(gen_random_uuid()) from generate_series(1, 21)))$$, '22023');
do $$ begin assert (select count(*) from public.seyahat_davetleri) = 1, '#573 KK1: reddedilen çağrı hiç satır yazmaz'; end $$;
-- KK1: istemci tabloya doğrudan yazamaz, durumu doğrudan değiştiremez, silemez.
select pg_temp.hata_bekle($$insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen) values (current_setting('test.urla')::uuid, '57300000-0000-4000-8000-0000000000a1', '57300000-0000-4000-8000-0000000000d4')$$, '42501');
select pg_temp.hata_bekle($$update public.seyahat_davetleri set durum = 'katildi'$$, '42501');
select pg_temp.hata_bekle($$delete from public.seyahat_davetleri$$, '42501');
-- KK1: davet eden, davet edilenin yerine cevap veremez; kendi davetini kutusunda görmez.
select pg_temp.hata_bekle($$select public.daveti_reddet((select id from public.seyahat_davetleri))$$, 'P0002');
select pg_temp.hata_bekle($$select public.davete_katil((select id from public.seyahat_davetleri))$$, 'P0002');
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#573: davet eden kutusunda görmez'; end $$;
select set_config('test.d1', (select id::text from public.seyahat_davetleri), false);
-- KK1: seyahatin üyesi olmayan (B, C) ya da misafir oturum davet gönderemez.
select pg_temp.as_user(:SC);
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[])$$, '42501');
select pg_temp.as_user(:SB);
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[])$$, '42501');
select pg_temp.as_user(:SG, true);
select pg_temp.hata_bekle($$select public.davet_gonder('57300000-0000-4000-8000-000000000001'::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[])$$, '42501');
do $$ begin assert (select count(*) from public.davetlerim()) = 0 and (select count(*) from public.seyahat_davetleri) = 0, '#573: misafir hiçbir daveti görmez'; end $$;
-- KK1: satırı yalnız davet eden ve davet edilen görür (seyahatin diğer üyesi M ve C görmez).
select pg_temp.as_user(:SM);
do $$ begin assert (select count(*) from public.seyahat_davetleri) = 0, '#573 KK1: diğer üye görmez'; end $$;
select pg_temp.as_user(:SC);
do $$ begin assert (select count(*) from public.seyahat_davetleri) = 0, '#573 KK1: dışarıdan biri görmez'; end $$;
select pg_temp.hata_bekle($$select public.daveti_reddet(current_setting('test.d1')::uuid)$$, 'P0002');
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d1')::uuid)$$, 'P0002');
-- KK2 · KK3: B'nin kutusu: davet edenin ilk adı ve fotoğrafı, gezinin adı, şehri, tarihleri, gün sayısı; kişiler davet eden
-- önde, ilk ad; B ile hiç gezmemiş M'nin fotoğrafı dönmez. Token dönmez.
select pg_temp.as_user(:SB);
do $$
declare r record; m text;
begin
  select * into r from public.davetlerim();
  m := row_to_json(r)::text;
  assert (select count(*) from public.seyahat_davetleri) = 1, '#573 KK1: davet edilen görür';
  assert r.id = current_setting('test.d1')::uuid and r.trip_id = current_setting('test.urla')::uuid, '#573: kimlikler: ' || m;
  assert r.davet_eden_ad = 'Ayşe' and r.davet_eden_foto = 'https://example.com/ayse.jpg', '#573 KK2: davet eden: ' || m;
  assert r.ad = 'Urla bağ rotası' and r.sehir = 'Urla' and r.start_date = '2026-12-05' and r.end_date = '2026-12-06' and r.gun_sayisi = 2, '#573 KK2: gezi: ' || m;
  assert r.kisiler = '[{"sira": 1, "ad": "Ayşe", "foto": "https://example.com/ayse.jpg"}, {"sira": 2, "ad": "Mert", "foto": null}]'::jsonb, '#573 KK2: yüzler: ' || m;
  assert m not like '%invite_token%', '#573: token dönmez';
  assert m not like '%57300000-0000-4000-8000-0000000000f6%' and r.kisiler::text not like '%57300000%', '#573 inceleme 6: kişilerin kullanıcı kimliği dönmez';
end $$;
-- B seyahati hâlâ göremez (davet üyelik değildir).
do $$ begin assert (select count(*) from public.trips where id = current_setting('test.urla')::uuid) = 0, '#573: davet seyahati açmaz'; end $$;
-- KK4 · Hayır: durum reddetti; kutudan düşer; ikinci cevap yok. Davet eden "Geri çevirdi" görür.
select public.daveti_reddet(current_setting('test.d1')::uuid);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#573 KK4: reddedilen kutudan düşer'; end $$;
select pg_temp.hata_bekle($$select public.daveti_reddet(current_setting('test.d1')::uuid)$$, 'P0002');
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d1')::uuid)$$, 'P0002');
do $$ begin assert not exists (select 1 from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid()), '#573 inceleme 7: reddedilen davetle üye olunmaz'; end $$;
select pg_temp.as_user(:SA);
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d1')::uuid) = 'reddetti', '#573 KK5: davet eden durumu görür'; end $$;
-- #607 KK1: geri çevrilen davet 7 gün yenilenmez; çağrı hata verir, hiç satır yazılmaz. #1268 KK1: kendi kodu P0002
-- ("birlikte gezdiğin kişi" 42501'den ayrı; istemci bu koda bakar).
select set_config('test.davet_once', (select count(*)::text from public.seyahat_davetleri), false);
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[])$$, 'P0002');
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4', '57300000-0000-4000-8000-0000000000b2']::uuid[])$$, 'P0002');
do $$ begin assert (select count(*) from public.seyahat_davetleri) = current_setting('test.davet_once')::integer, '#607 KK1: 7 gün içindeki çağrı hiç satır yazmaz'; end $$;
-- Kural yalnız aynı seyahate: A, B'yi başka seyahatine (Şile) hemen davet edebilir.
do $$ begin assert public.davet_gonder('57300000-0000-4000-8000-000000000005'::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[]) = 1, '#607 KK1: başka seyahate davet serbest'; end $$;
-- Şile daveti aşağıdaki kutu sayımlarına girmesin.
reset role;
update public.seyahat_davetleri set durum = 'iptal', yanitlandi = now() where trip_id = '57300000-0000-4000-8000-000000000005' and durum = 'bekliyor';
set role authenticated;
select pg_temp.as_user(:SA);
-- Ret 6 gün 23 saat önceyse hâlâ yok; 7 gün 1 dakika önceyse yeniden davet edilebilir (bekleyen yok).
reset role;
update public.seyahat_davetleri set yanitlandi = now() - interval '6 days 23 hours' where id = current_setting('test.d1')::uuid;
set role authenticated;
select pg_temp.as_user(:SA);
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[])$$, 'P0002');
reset role;
update public.seyahat_davetleri set yanitlandi = now() - interval '7 days 1 minute' where id = current_setting('test.d1')::uuid;
set role authenticated;
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[]) = 1, '#607 KK1: 7 gün sonra yeniden davet'; end $$;
select set_config('test.d2', (select id::text from public.seyahat_davetleri where durum = 'bekliyor'), false);
-- KK4 · Katıl: davet linkinin üyelik yolu (davetle_katil, kanal app); durum katildi; seyahat açılır.
select pg_temp.as_user(:SB);
do $$
declare o jsonb := public.davete_katil(current_setting('test.d2')::uuid);
begin
  assert (o ->> 'trip_id')::uuid = current_setting('test.urla')::uuid and not (o ->> 'zaten_uye')::boolean, '#573 KK4: katılım cevabı: ' || o::text;
  assert (select joined_via from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid()) = 'app', '#573 KK4: davetle_katil yolu (app)';
  assert (select landed_at from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid()) is not null, '#573 KK4: karşılama damgası';
  assert (select display_name from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid()) = 'Berk', '#573 KK4: ad profilden';
  assert (select count(*) from public.trips where id = current_setting('test.urla')::uuid) = 1, '#573 KK4: seyahat açılır';
  assert (select durum from public.seyahat_davetleri where id = current_setting('test.d2')::uuid) = 'katildi', '#573 KK4: durum katildi';
  assert (select count(*) from public.davetlerim()) = 0, '#573 KK4: katılınca kutudan düşer';
end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d2')::uuid)$$, 'P0002');
-- Üye olan B'ye yeni davet yazılmaz.
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[]) = 0, '#573: üyeye davet yok'; end $$;
-- Davet eden seyahatten çıkınca bekleyen daveti geçersizdir: M, Mardin'den birlikte gezdiği D'yi Urla'ya çağırır, sonra çıkar.
select pg_temp.as_user(:SM);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#573: üye olan herkes davet eder'; end $$;
select pg_temp.as_user(:SD);
do $$
declare r record;
begin
  select * into r from public.davetlerim();
  assert r.davet_eden_ad = 'Mert' and r.davet_eden_foto = 'https://example.com/mert.jpg', '#573: D davetini görür, birlikte gezdiği M''nin fotoğrafıyla';
end $$;
select set_config('test.d3', (select id::text from public.seyahat_davetleri), false);
reset role;
-- #573 inceleme 5: D artık M ile hiçbir seyahatte değilse davet edenin fotoğrafı da dönmez (#229).
delete from public.members where trip_id = '57300000-0000-4000-8000-000000000004' and user_id = :SD;
set role authenticated;
select pg_temp.as_user(:SD);
do $$
declare r record;
begin
  select * into r from public.davetlerim();
  assert r.davet_eden_ad = 'Mert' and r.davet_eden_foto is null, '#573 inceleme 5: ortak seyahat yoksa davet edenin fotoğrafı yok';
  assert r.kisiler -> 0 ->> 'foto' is null and r.kisiler -> 1 ->> 'foto' = 'https://example.com/ayse.jpg', '#573 inceleme 5: fotoğraf yalnız ortak seyahati olan üyenin: ' || r.kisiler::text;
end $$;
reset role;
-- #573 inceleme 7: katılım satırı kilitler ve yalnız bekleyen daveti katildi yapar (eşzamanlı reddetle yarış).
-- #607 ek 5: metin denetimleri yorumsuz gövdeye bakar (yorumdaki bir "for update" ya da kaymış sıra yanlış geçirmesin).
do $$
declare g text := lower(regexp_replace(pg_get_functiondef('public.davete_katil(uuid)'::regprocedure), '--[^\n]*', '', 'g'));
begin
  assert g like '%for update%' and g like '%x.durum = ''bekliyor''%', '#573 inceleme 7: kilit ve durum koşulu';
end $$;
-- KK1: aynı kişiye ikinci bekleyen davet dizinde de engellenir.
select pg_temp.hata_bekle(format($$insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen) values (%L, %L, %L)$$, '57300000-0000-4000-8000-000000000002', '57300000-0000-4000-8000-0000000000a1', '57300000-0000-4000-8000-0000000000d4'), '23505');
select pg_temp.hata_bekle(format($$insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen, durum) values (%L, %L, %L, 'gitti')$$, '57300000-0000-4000-8000-000000000002', '57300000-0000-4000-8000-0000000000a1', '57300000-0000-4000-8000-0000000000c3'), '23514');
delete from public.members where trip_id = '57300000-0000-4000-8000-000000000002' and user_id = :SM;
set role authenticated;
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#573: davet eden çıkınca davet düşer'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d3')::uuid)$$, 'P0002');
-- #605 inceleme 1: bekleyen davet üyeliğe ikinci bir kapı değildir. Urla'da şimdi A (sahip) ve B var; A, Bursa'dan birlikte
-- gezdiği D'yi çağırır, D davet linkiyle katılır (davet `katildi` olur), A onu çıkarır; link yenilense de eski davetle dönemez.
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#605 1: D''ye davet'; end $$;
reset role;
select set_config('test.d4', (select id::text from public.seyahat_davetleri where davet_edilen = :SD and durum = 'bekliyor'), false);
select set_config('test.tok', (select invite_token from public.trips where id = '57300000-0000-4000-8000-000000000002'), false);
select set_config('test.davet_sayisi', (select count(*)::text from public.seyahat_davetleri), false);
set role authenticated;
select pg_temp.as_user(:SD);
select public.davetle_katil(current_setting('test.tok'), 'app');
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d4')::uuid) = 'katildi', '#605 1: linkle üye olunca bekleyen davet kapanır'; end $$;
select pg_temp.as_user(:SA);
delete from public.members where trip_id = current_setting('test.urla')::uuid and user_id = '57300000-0000-4000-8000-0000000000d4';
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 1: çıkarılan kişinin kutusunda eski davet yok'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d4')::uuid)$$, 'P0002');
select pg_temp.as_user(:SA);
select public.rotate_invite_token(current_setting('test.urla')::uuid) is not null;
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 1: link yenilense de eski davet kutuya dönmez'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d4')::uuid)$$, 'P0002');
do $$ begin assert (select count(*) from public.trips where id = current_setting('test.urla')::uuid) = 0, '#605 1: çıkarılan kişi seyahate dönmez'; end $$;
-- Kendisi ayrılan da eski davetle dönemez: yeni davet, linkle katılım, ayrılma.
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#605 1: D''ye yeni davet'; end $$;
reset role;
select set_config('test.d5', (select id::text from public.seyahat_davetleri where davet_edilen = :SD and durum = 'bekliyor'), false);
select set_config('test.tok', (select invite_token from public.trips where id = '57300000-0000-4000-8000-000000000002'), false);
set role authenticated;
select pg_temp.as_user(:SD);
select public.davetle_katil(current_setting('test.tok'), 'app');
delete from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid();
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 1: kendisi ayrılanın kutusunda eski davet yok'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d5')::uuid)$$, 'P0002');
-- Link yenilenince seyahatin bekleyen davetleri `iptal` olur ve kutudan düşer.
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#605 1: D''ye üçüncü davet'; end $$;
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 1, '#605 1: bekleyen davet kutuda'; end $$;
select set_config('test.d6', (select id::text from public.davetlerim()), false);
select pg_temp.as_user(:SA);
select public.rotate_invite_token(current_setting('test.urla')::uuid) is not null;
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 1: link yenilenince bekleyen davet kutudan düşer'; end $$;
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d6')::uuid) = 'iptal', '#605 1: durum iptal'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d6')::uuid)$$, 'P0002');
-- Davet eden ayrılınca gönderdiği bekleyen davet `iptal` olur; seyahate geri dönse de canlanmaz.
select pg_temp.as_user(:SB);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#605 1: B''den D''ye davet'; end $$;
select set_config('test.d7', (select id::text from public.seyahat_davetleri where davet_eden = auth.uid() and durum = 'bekliyor'), false);
delete from public.members where trip_id = current_setting('test.urla')::uuid and user_id = auth.uid();
reset role;
select set_config('test.tok', (select invite_token from public.trips where id = '57300000-0000-4000-8000-000000000002'), false);
set role authenticated;
select pg_temp.as_user(:SB);
select public.davetle_katil(current_setting('test.tok'), 'app');
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 1: davet eden geri dönse de eski davet canlanmaz'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d7')::uuid)$$, 'P0002');
reset role;
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d7')::uuid) = 'iptal', '#605 1: davet edenin ayrılmasıyla iptal'; end $$;
do $$ begin assert (select count(*) from public.seyahat_davetleri) = current_setting('test.davet_sayisi')::integer + 3, '#605 1: tetikleyiciler satır silmez'; end $$;
-- Tetikleyici fonksiyonları istemciye açık değil.
set role authenticated;
select pg_temp.as_user(:SA);
select pg_temp.hata_bekle($$select public.davet_link_yenilendi()$$, '42501');
select pg_temp.hata_bekle($$select public.davet_uye_oldu()$$, '42501');
select pg_temp.hata_bekle($$select public.davet_uye_cikti()$$, '42501');
-- #605 öz-inceleme 4: çıkma tetikleyicisinin "davet edilen çıktı" dalı doğrudan: üye olan D'ye (süper kullanıcıyla) bekleyen
-- davet satırı kurulur, D çıkınca davet `iptal`.
reset role;
insert into public.members (trip_id, user_id, display_name, guest) values ('57300000-0000-4000-8000-000000000002', :SD, 'Deniz', false);
insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen) values ('57300000-0000-4000-8000-000000000002', :SA, :SD);
select set_config('test.d8', (select id::text from public.seyahat_davetleri where davet_edilen = :SD and durum = 'bekliyor'), false);
delete from public.members where trip_id = '57300000-0000-4000-8000-000000000002' and user_id = :SD;
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d8')::uuid) = 'iptal', '#605 öz-inceleme 4: davet edilen çıkınca daveti iptal'; end $$;
-- Sahip, davet edeni (B) çıkarınca B'nin gönderdiği bekleyen davet `iptal`.
set role authenticated;
select pg_temp.as_user(:SB);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#605 öz-inceleme 4: B''den D''ye davet'; end $$;
select set_config('test.d9', (select id::text from public.seyahat_davetleri where davet_eden = auth.uid() and durum = 'bekliyor'), false);
select pg_temp.as_user(:SA);
delete from public.members where trip_id = current_setting('test.urla')::uuid and user_id = '57300000-0000-4000-8000-0000000000b2';
select pg_temp.as_user(:SD);
do $$ begin assert (select count(*) from public.davetlerim()) = 0, '#605 öz-inceleme 4: sahip davet edeni çıkarınca davet kutudan düşer'; end $$;
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d9')::uuid)$$, 'P0002');
reset role;
do $$ begin assert (select durum from public.seyahat_davetleri where id = current_setting('test.d9')::uuid) = 'iptal', '#605 öz-inceleme 4: sahip davet edeni çıkarınca iptal'; end $$;
-- #605 öz-inceleme 1: `davete_katil` kilit sırası `rotate_invite_token` ile aynı: önce seyahat, sonra davet satırı.
do $$
declare g text := lower(regexp_replace(pg_get_functiondef('public.davete_katil(uuid)'::regprocedure), '--[^\n]*', '', 'g'));
begin
  assert position('for key share' in g) > 0 and position('for key share' in g) < position('for update' in g), '#605 öz-inceleme 1: önce seyahat kilidi';
  -- #607 ek 1: davet satırı kilitlendikten sonra davet yeniden denetlenir (davet eden hâlâ üye, ben henüz üye değilim).
  assert position('davet_gecerli(d.id)' in substr(g, position('for update' in g))) > 0, '#607 ek 1: kilitten sonra yeniden denetim';
end $$;
-- #607 KK1: günlük sınır gönderen başına işlem kilidiyle sayılır (eşzamanlı iki çağrı birlikte 50'yi aşmasın).
do $$ begin assert lower(regexp_replace(pg_get_functiondef('public.davet_gonder(uuid, uuid[])'::regprocedure), '--[^\n]*', '', 'g')) like '%pg_advisory_xact_lock(%', '#607 KK1: gönderen kilidi'; end $$;
-- #607 KK1: gönderen başına 24 saatte en çok 50 davet; aşan çağrı hiç satır yazmaz. A'nın son 24 saatteki davetleri
-- (süper kullanıcıyla `iptal` satırlar) 49'a tamamlanır; 24 saatten eski 5 satır sayılmaz. 50. davet yazılır, 51. yazılmaz.
insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen, durum, created_at)
select current_setting('test.urla')::uuid, :SA, :SC, 'iptal', now() - interval '1 hour'
from generate_series(1, 49 - (select count(*)::integer from public.seyahat_davetleri where davet_eden = :SA and created_at > now() - interval '24 hours'));
insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen, durum, created_at)
select current_setting('test.urla')::uuid, :SA, :SC, 'iptal', now() - interval '25 hours' from generate_series(1, 5);
set role authenticated;
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#607 KK1: 50. davet yazılır'; end $$;
select set_config('test.davet_once', (select count(*)::text from public.seyahat_davetleri), false);
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000b2']::uuid[])$$, 'P0001');
do $$ begin assert (select count(*) from public.seyahat_davetleri) = current_setting('test.davet_once')::integer, '#607 KK1: sınırı aşan çağrı hiç satır yazmaz'; end $$;
-- Yeni satır yazmayan çağrı (D'nin bekleyen daveti var) sınırın üstünde de (51) hata vermez.
reset role;
insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen, durum) values (current_setting('test.urla')::uuid, :SA, :SC, 'iptal');
set role authenticated;
select pg_temp.as_user(:SA);
do $$ begin assert public.davet_gonder(current_setting('test.urla')::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 0, '#607 KK1: yazmayan çağrı sınırda hata vermez'; end $$;
-- #1268 KK3 · Bilinen sınır, #607 (Ürün kararı: kod değişmez, test bugünkü davranışı gösterir): davet satırları seyahatle
-- birlikte silinir (`on delete cascade`), o yüzden seyahat açıp silmek günlük 50 sınırını sıfırlar. A'nın son 24 saatteki
-- `iptal` satırları A'nın açtığı bir seyahate (T2) taşınır; sınırdayken yeni seyahate (T3) davet yazılmaz; T2 silinince yazılır.
reset role;
insert into public.trips (id, owner_id, name, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('57300000-0000-4000-8000-000000000006', :SA, null, 'ChIJ-sinir-t2-573', 'Kilyos', 'TR', 41.24, 29.02, 'Europe/Istanbul', null, null),
  ('57300000-0000-4000-8000-000000000007', :SA, null, 'ChIJ-sinir-t3-573', 'Ağva', 'TR', 41.13, 29.85, 'Europe/Istanbul', null, null);
update public.seyahat_davetleri set trip_id = '57300000-0000-4000-8000-000000000006'
where davet_eden = :SA and durum = 'iptal' and created_at > now() - interval '24 hours';
set role authenticated;
select pg_temp.as_user(:SA);
select pg_temp.hata_bekle($$select public.davet_gonder('57300000-0000-4000-8000-000000000007'::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[])$$, 'P0001');
delete from public.trips where id = '57300000-0000-4000-8000-000000000006';
do $$ begin assert public.davet_gonder('57300000-0000-4000-8000-000000000007'::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#1268 KK3: bilinen sınır, #607: seyahat silinince günlük sınır sıfırlanır'; end $$;
-- #1268 KK2 · Ret beklemesi gönderen başına: D, A'nın Şile davetini az önce geri çevirdi; A yeniden davet edemez (P0002),
-- Şile'nin diğer üyesi B (Bursa'da D ile gezdi) D'yi aynı seyahate hemen davet edebilir, satır yazılır.
reset role;
insert into public.members (trip_id, user_id, display_name, guest) values ('57300000-0000-4000-8000-000000000005', :SB, 'Berk', false);
insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen, durum, yanitlandi)
values ('57300000-0000-4000-8000-000000000005', :SA, :SD, 'reddetti', now());
set role authenticated;
select pg_temp.as_user(:SA);
select pg_temp.hata_bekle($$select public.davet_gonder('57300000-0000-4000-8000-000000000005'::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[])$$, 'P0002');
select pg_temp.as_user(:SB);
do $$ begin assert public.davet_gonder('57300000-0000-4000-8000-000000000005'::uuid, array['57300000-0000-4000-8000-0000000000d4']::uuid[]) = 1, '#1268 KK2: başka gönderen hemen davet eder'; end $$;
do $$ begin assert exists (select 1 from public.seyahat_davetleri where trip_id = '57300000-0000-4000-8000-000000000005' and davet_eden = auth.uid() and davet_edilen = '57300000-0000-4000-8000-0000000000d4' and durum = 'bekliyor'), '#1268 KK2: satır yazıldı'; end $$;
select pg_temp.as_user(:SD);
-- Yardımcı fonksiyon istemciye açık değil; anon rolü hiçbir davet fonksiyonunu ve tabloyu kullanamaz.
select pg_temp.hata_bekle($$select public.davet_gecerli(current_setting('test.d3')::uuid)$$, '42501');
reset role;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select count(*) from public.seyahat_davetleri$$, '42501');
select pg_temp.hata_bekle($$select * from public.davetlerim()$$, '42501');
select pg_temp.hata_bekle($$select public.davet_gonder(current_setting('test.urla')::uuid, array[]::uuid[])$$, '42501');
select pg_temp.hata_bekle($$select public.davete_katil(current_setting('test.d3')::uuid)$$, '42501');
select pg_temp.hata_bekle($$select public.daveti_reddet(current_setting('test.d3')::uuid)$$, '42501');
reset role;
delete from public.trips where owner_id in (:SA, :SB, :SC, :SD, :SG, :SM);
delete from public.olaylar where user_id in (:SA, :SB, :SC, :SD, :SG, :SM);
delete from auth.users where id in (:SA, :SB, :SC, :SD, :SG, :SM);
do $$ begin assert (select count(*) from public.seyahat_davetleri) = 0, '#573: seyahat ve hesap silinince davetler de silinir'; end $$;

-- #578 Profil v12: il il harita (KK3), gitmek istenen iller ve RLS'si (KK4), rozetler (KK5), gizlilik (KK6).
-- PA (Ece) ile PB (Deniz) birlikte gezdi; PC kimseyle gezmedi; PG misafir.
\set PA '''57800000-0000-4000-8000-0000000000a1'''
\set PB '''57800000-0000-4000-8000-0000000000b2'''
\set PC '''57800000-0000-4000-8000-0000000000c3'''
\set PG '''57800000-0000-4000-8000-0000000000e5'''
reset role;
-- KK3: 81 il merkezi kendi ilinde bulunur (koordinat → harita izdüşümü → il sınırı içinde-mi).
do $$
declare
  r record;
  yanlis text := '';
begin
  for r in select * from (values
    (1,37.00,35.32),(2,37.76,38.28),(3,38.76,30.54),(4,39.72,43.05),(5,40.65,35.83),(6,39.93,32.86),(7,36.89,30.71),(8,41.18,41.82),
    (9,37.85,27.85),(10,39.65,27.88),(11,40.14,29.98),(12,38.88,40.50),(13,38.40,42.11),(14,40.74,31.61),(15,37.72,30.29),
    (16,40.19,29.06),(17,40.15,26.41),(18,40.60,33.62),(19,40.55,34.95),(20,37.78,29.09),(21,37.91,40.24),(22,41.68,26.56),
    (23,38.68,39.22),(24,39.75,39.49),(25,39.90,41.27),(26,39.78,30.52),(27,37.07,37.38),(28,40.91,38.39),(29,40.46,39.48),
    (30,37.58,43.74),(31,36.20,36.16),(32,37.76,30.55),(33,36.80,34.63),(34,41.01,28.98),(35,38.42,27.14),(36,40.60,43.10),
    (37,41.38,33.78),(38,38.73,35.48),(39,41.73,27.22),(40,39.15,34.16),(41,40.77,29.92),(42,37.87,32.48),(43,39.42,29.98),
    (44,38.35,38.31),(45,38.61,27.43),(46,37.58,36.94),(47,37.31,40.74),(48,37.22,28.36),(49,38.75,41.49),(50,38.62,34.71),
    (51,37.97,34.68),(52,40.98,37.88),(53,41.02,40.52),(54,40.78,30.40),(55,41.29,36.33),(56,37.93,41.94),(57,42.03,35.15),
    (58,39.75,37.02),(59,40.98,27.51),(60,40.31,36.55),(61,41.00,39.72),(62,39.11,39.55),(63,37.16,38.79),(64,38.68,29.41),
    (65,38.49,43.38),(66,39.82,34.81),(67,41.45,31.79),(68,38.37,34.03),(69,40.26,40.23),(70,37.18,33.22),(71,39.85,33.51),
    (72,37.89,41.13),(73,37.52,42.46),(74,41.63,32.34),(75,41.11,42.70),(76,39.92,44.04),(77,40.65,29.27),(78,41.20,32.62),
    (79,36.72,37.12),(80,37.07,36.25),(81,40.84,31.16)) v (plaka, lat, lng)
  loop
    if public.il_bul(r.lat, r.lng) is distinct from r.plaka then
      yanlis := yanlis || format(' %s→%s', r.plaka, public.il_bul(r.lat, r.lng));
    end if;
  end loop;
  assert yanlis = '', '#578 KK3: il merkezi başka ilde:' || yanlis;
  assert (select count(*) from public.iller) = 81 and (select count(distinct plaka) from public.il_sinirlari) = 81, '#578 KK2: 81 il';
  -- Kıyı, ada ve göl: Boğaz'ın iki yakası, Büyükada, Bozcaada (haritada çizili değil, en yakın il), Akdamar, Eğirdir.
  assert public.il_bul(41.005, 28.977) = 34 and public.il_bul(40.990, 29.029) = 34 and public.il_bul(40.858, 29.120) = 34, '#578 KK3: İstanbul';
  assert public.il_bul(39.920, 32.854) = 6 and public.il_bul(38.419, 27.128) = 35 and public.il_bul(38.501, 43.373) = 65, '#578 KK3: Ankara, İzmir, Van';
  assert public.il_bul(39.834, 26.070) = 17 and public.il_bul(38.341, 43.034) = 65 and public.il_bul(37.874, 30.850) = 32, '#578 KK3: ada ve göl';
  assert public.il_bul(36.737, 27.687) = 48 and public.il_bul(38.643, 34.829) = 50, '#578 KK3: Datça, Göreme';
  assert public.il_bul(41.9, 12.49) is null and public.il_bul(37.98, 23.73) is null and public.il_bul(null, null) is null, '#578 KK3: yurt dışı ve boş koordinat';
  assert public.il_adi_sade('Hakkâri, Türkiye') = 'hakkari' and public.il_adi_sade('IĞDIR') = 'igdir', '#578 KK3: il adı sadeleşir';
end $$;

insert into auth.users (id, is_anonymous) values (:PA, false), (:PB, false), (:PC, false), (:PG, true);
insert into public.profiles (id, name, username, photo_url) values
  (:PA, 'Ece Özçınar', 'ece578', 'https://lh3.googleusercontent.com/a/ece578'), (:PB, 'Deniz Kaya', 'deniz578', null),
  (:PC, 'Can', 'can578', null);
-- T1 Bolu (PA kurdu, PB katıldı), bitti; T2 Kapadokya (PB kurdu, PA katıldı), yaklaşıyor; T3 PB yalnız, bitti, şehrin
-- koordinatı boşalmış (Hakkâri); T4 PB yalnız, bitti, Roma (yurt dışı); T5–T6 PB ile PA, bitti (Ekip ve Plancı için);
-- T7 PB yalnız, tarihsiz taslak.
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('57800000-0000-4000-8000-000000000001', :PA, 'ChIJ-bolu-578', 'Bolu', 'TR', 40.735, 31.608, 'Europe/Istanbul', current_date - 40, current_date - 39),
  ('57800000-0000-4000-8000-000000000002', :PB, 'ChIJ-kapadokya-578', 'Kapadokya', 'TR', 38.643, 34.829, 'Europe/Istanbul', current_date + 10, current_date + 11),
  ('57800000-0000-4000-8000-000000000003', :PB, 'ChIJ-hakkari-578', 'Hakkâri', 'TR', null, null, 'Europe/Istanbul', current_date - 90, current_date - 88),
  ('57800000-0000-4000-8000-000000000004', :PB, 'ChIJ-roma-578', 'Roma', 'IT', 41.9, 12.49, 'Europe/Rome', current_date - 200, current_date - 198),
  ('57800000-0000-4000-8000-000000000005', :PB, 'ChIJ-izmir-578', 'İzmir', 'TR', 38.419, 27.128, 'Europe/Istanbul', current_date - 300, current_date - 299),
  ('57800000-0000-4000-8000-000000000006', :PB, 'ChIJ-datca-578', 'Datça', 'TR', 36.737, 27.687, 'Europe/Istanbul', current_date - 400, current_date - 399);
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz) values
  ('57800000-0000-4000-8000-000000000007', :PB, 'ChIJ-van-578', 'Van', 'TR', 38.501, 43.373, 'Europe/Istanbul');
insert into public.members (trip_id, user_id, display_name) values
  ('57800000-0000-4000-8000-000000000001', :PB, 'Deniz Kaya'), ('57800000-0000-4000-8000-000000000002', :PA, 'Ece'),
  ('57800000-0000-4000-8000-000000000005', :PA, 'Ece'), ('57800000-0000-4000-8000-000000000006', :PA, 'Ece');
-- T1'in durakları: Ankara (gezildi), Van (atlandı), koordinatı boşalmış yer; T2'de (yaklaşan) Muğla durağı sayılmaz.
insert into public.places (id, trip_id, place_id, lat, lng) values
  ('57800000-0000-4000-8000-0000000000f1', '57800000-0000-4000-8000-000000000001', 'ChIJ-578-ankara', 39.92, 32.854),
  ('57800000-0000-4000-8000-0000000000f2', '57800000-0000-4000-8000-000000000001', 'ChIJ-578-van', 38.501, 43.373),
  ('57800000-0000-4000-8000-0000000000f3', '57800000-0000-4000-8000-000000000001', 'ChIJ-578-bos', null, null),
  ('57800000-0000-4000-8000-0000000000f4', '57800000-0000-4000-8000-000000000002', 'ChIJ-578-mugla', 37.035, 27.430),
  ('57800000-0000-4000-8000-0000000000f5', '57800000-0000-4000-8000-000000000005', 'ChIJ-578-yemek2', 38.42, 27.13),
  ('57800000-0000-4000-8000-0000000000f6', '57800000-0000-4000-8000-000000000006', 'ChIJ-578-yemek3', 36.74, 27.69);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes, skipped)
select p.trip_id, (select d.id from public.days d where d.trip_id = p.trip_id order by d.index limit 1), p.id, 'a' || right(p.id::text, 1), 60,
  p.id = '57800000-0000-4000-8000-0000000000f2'
from public.places p where p.id::text like '57800000-0000-4000-8000-0000000000f%';
-- Lezzet: üç gezilen yer il listesinde "yemek" (biri gizli satırda da olsa görünür satırı sayılır); Van atlandığı için sayılmaz.
insert into public.il_listeleri (il_slug, il) values ('il-578', 'Deneme');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, gorunur) values
  ('il-578', 1, 'A', 'yemek', 'ChIJ-578-ankara', true), ('il-578', 2, 'B', 'tatli_kahve', 'ChIJ-578-yemek2', true),
  ('il-578', 3, 'C', 'yemek', 'ChIJ-578-yemek3', true), ('il-578', 4, 'D', 'doga', 'ChIJ-578-van', true),
  ('il-578', 5, 'E', 'muze', 'ChIJ-578-yemek3', false);

set role authenticated;
-- KK4: sahibi yazar; arkadaşı okur; başkası ve misafir göremez, yazamaz.
select pg_temp.as_user(:PA);
insert into public.istek_iller (plaka) values (36), (48);
select pg_temp.hata_bekle($$insert into public.istek_iller (user_id, plaka) values ('57800000-0000-4000-8000-0000000000b2', 61)$$, '42501');
select pg_temp.hata_bekle($$insert into public.istek_iller (plaka) values (99)$$, '23503');
select pg_temp.hata_bekle($$insert into public.istek_iller (plaka) values (36)$$, '23505');
select pg_temp.hata_bekle($$update public.istek_iller set plaka = 1$$, '42501');
select pg_temp.as_user(:PB);
insert into public.istek_iller (plaka) values (61), (48);
do $$
begin
  assert (select array_agg(plaka order by plaka) from public.istek_iller where user_id = '57800000-0000-4000-8000-0000000000a1') = array[36, 48]::smallint[], '#578 KK4: arkadaş okur';
end $$;
delete from public.istek_iller where user_id = '57800000-0000-4000-8000-0000000000a1';
select pg_temp.as_user(:PC);
do $$ begin assert (select count(*) from public.istek_iller) = 0, '#578 KK4: birlikte gezmeyen okuyamaz'; end $$;
select pg_temp.hata_bekle($$insert into public.istek_iller (user_id, plaka) values ('57800000-0000-4000-8000-0000000000a1', 1)$$, '42501');
select pg_temp.as_user(:PG, true);
select pg_temp.hata_bekle($$insert into public.istek_iller (plaka) values (1)$$, '42501');
reset role;
-- Misafir, PA ile aynı seyahatte olsa da istekleri okuyamaz.
insert into public.members (trip_id, user_id, display_name, guest) values ('57800000-0000-4000-8000-000000000001', :PG, 'Misafir', true);
set role authenticated;
select pg_temp.as_user(:PG, true);
do $$ begin assert (select count(*) from public.istek_iller) = 0, '#578 KK4: misafir istekleri okuyamaz'; end $$;
reset role;
delete from public.members where trip_id = '57800000-0000-4000-8000-000000000001' and user_id = :PG;
set role authenticated;
select pg_temp.as_user(:PA);
do $$ begin assert (select count(*) from public.istek_iller where user_id = auth.uid()) = 2, '#578 KK4: arkadaş başkasınınkini silemez'; end $$;
select pg_temp.hata_bekle($$select * from public.gidilen_iller$$, '42501');
select pg_temp.hata_bekle($$select * from public.profil_rozetleri$$, '42501');
select pg_temp.hata_bekle($$select * from public.il_sinirlari$$, '42501');
select pg_temp.hata_bekle($$select public.il_bul(41, 29)$$, '42501');
do $$ begin assert (select count(*) from public.iller) = 81, '#578: il listesi herkese açık'; end $$;

-- KK3, KK5, KK6: PA, PB'nin profiline bakar.
do $$
declare
  o jsonb := public.profil_ozeti('57800000-0000-4000-8000-0000000000b2');
begin
  assert o ->> 'ad' = 'Deniz Kaya' and not (o ->> 'kendi')::boolean and (o ->> 'harita_acik')::boolean, '#578: arkadaşın profili: ' || o::text;
  assert o -> 'gizlilik' = 'null'::jsonb, '#578 KK6: arkadaşın gizlilik ayarı dönmez';
  -- Bolu (şehir), Ankara (gezilen durak), Hakkâri (koordinatsız şehir, adıyla), İzmir, Muğla (Datça). Van atlandı, Kapadokya
  -- yaklaşıyor, Roma yurt dışı, koordinatı boş durak sayılmaz.
  assert o -> 'gidilen' = '[6, 14, 30, 35, 48]'::jsonb, '#578 KK3: gittiği iller: ' || (o -> 'gidilen')::text;
  assert o -> 'istek' = '[48, 61]'::jsonb or o -> 'istek' = '[61, 48]'::jsonb, '#578 KK4: istek';
  assert o -> 'benim_istek' = '[36, 48]'::jsonb, '#578 KK4: ortak iller için benim isteklerim';
  assert (o ->> 'yol_arkadasi')::integer = 1, '#578: yol arkadaşı';
  -- KK6: yalnız bitmiş geziler (Kapadokya ve tarihsiz Van yok); yeniden eskiye.
  assert (select array_agg(g ->> 'sehir' order by i) from jsonb_array_elements(o -> 'geziler') with ordinality x (g, i)) = array['Bolu', 'Hakkâri', 'Roma', 'İzmir', 'Datça'],
    '#578 KK6: arkadaşın yalnız geçmiş gezileri: ' || (o -> 'geziler')::text;
  assert (o -> 'geziler' -> 0 -> 'kisiler') - 0 = '[]'::jsonb and (o -> 'geziler' -> 0 -> 'kisiler' -> 0) - 'renk' = '{"harf": "E", "foto": "https://lh3.googleusercontent.com/a/ece578"}'::jsonb,
    '#578: gezideki diğer kişi: ' || (o -> 'geziler' -> 0 -> 'kisiler')::text;
  -- Yüz rengi kişiye bağlı: aynı kişi her gezide aynı renkte (0–2).
  assert (o -> 'geziler' -> 0 -> 'kisiler' -> 0 ->> 'renk')::integer between 0 and 2
    and (o -> 'geziler' -> 0 -> 'kisiler' -> 0 -> 'renk') = (o -> 'geziler' -> 3 -> 'kisiler' -> 0 -> 'renk'), '#578: yüz rengi kişiye bağlı';
  assert (o -> 'geziler' -> 0 ->> 'uyesiyim')::boolean and not (o -> 'geziler' -> 1 ->> 'uyesiyim')::boolean, '#578: izleyen üyesi mi';
  -- KK5: Lezzet 3 (Ankara, İzmir, Datça; gizli müze satırı sayılmaz), Ekip 3 (PA ile Bolu, İzmir, Datça), Plancı 3 (PA'nın
  -- katıldığı Kapadokya, İzmir, Datça). Kazanılmamış Doğa ve Kültür arkadaşa dönmez.
  assert o -> 'rozetler' = '{"lezzet": 3, "ekip": 3, "planci": 3}'::jsonb, '#578 KK5: rozetler: ' || (o -> 'rozetler')::text;
end $$;
-- Kendi profilinde: yaklaşan gezi de var, kazanılmamış rozetin sayısı da döner, gizlilik ayarı döner.
select pg_temp.as_user(:PB);
do $$
declare
  o jsonb := public.profil_ozeti('57800000-0000-4000-8000-0000000000b2');
begin
  assert (o ->> 'kendi')::boolean and o ->> 'gizlilik' = 'friends' and o -> 'benim_istek' = 'null'::jsonb, '#578: kendi profilin';
  assert o -> 'geziler' -> 0 ->> 'sehir' = 'Kapadokya' and jsonb_array_length(o -> 'geziler') = 6, '#578: kendi profilinde yaklaşan gezi önde';
  assert o -> 'rozetler' = '{"lezzet": 3, "doga": 0, "kultur": 0, "ekip": 3, "planci": 3}'::jsonb, '#578 KK5: kendi rozetlerin: ' || (o -> 'rozetler')::text;
end $$;
-- KK6: harita "yalnız ben" → arkadaş haritayı ve gezileri görmez.
update public.profiles set map_visibility = 'me' where id = auth.uid();
select pg_temp.as_user(:PA);
do $$
declare
  o jsonb := public.profil_ozeti('57800000-0000-4000-8000-0000000000b2');
begin
  assert not (o ->> 'harita_acik')::boolean and o -> 'gidilen' = 'null'::jsonb and o -> 'geziler' = '[]'::jsonb, '#578 KK6: gizli harita: ' || o::text;
  -- #600: istekler, yol arkadaşı sayısı ve rozetler de dönmez (gezi sıklığı); ad, foto ve izleyenin kendi istekleri kalır.
  assert o -> 'istek' = '[]'::jsonb, '#600: gizli haritada istek boş: ' || (o -> 'istek')::text;
  assert o -> 'yol_arkadasi' = 'null'::jsonb, '#600: gizli haritada yol arkadaşı null: ' || (o -> 'yol_arkadasi')::text;
  assert o -> 'rozetler' = '{}'::jsonb, '#600: gizli haritada rozet yok: ' || (o -> 'rozetler')::text;
  assert o ->> 'ad' = 'Deniz Kaya' and jsonb_typeof(o -> 'benim_istek') = 'array', '#600: ad ve izleyenin istekleri kalır: ' || o::text;
  assert (select count(*) from public.istek_iller where user_id = '57800000-0000-4000-8000-0000000000b2') = 0
    and (select count(*) from public.istek_iller where user_id = auth.uid()) = 2, '#600: gizli haritada istek tablosu da kapalı';
end $$;
-- #600: sahibi "yalnız ben"de kendi isteklerini okumaya devam eder.
select pg_temp.as_user(:PB);
do $$ begin
  assert (select array_agg(plaka order by plaka) from public.istek_iller where user_id = auth.uid()) = array[48, 61]::smallint[],
    '#600: sahibi gizli haritada kendi isteklerini okur';
end $$;
-- Birlikte gezmeyen ve misafir profili göremez.
select pg_temp.as_user(:PC);
do $$ begin assert public.profil_ozeti('57800000-0000-4000-8000-0000000000b2') is null, '#578: birlikte gezmeyen göremez'; end $$;
select pg_temp.as_user(:PG, true);
do $$ begin assert public.profil_ozeti('57800000-0000-4000-8000-0000000000b2') is null, '#578: misafir göremez'; end $$;
reset role;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select public.profil_ozeti('57800000-0000-4000-8000-0000000000b2')$$, '42501');
select pg_temp.hata_bekle($$select * from public.istek_iller$$, '42501');
select pg_temp.hata_bekle($$select public.il_bul(41, 29)$$, '42501');
reset role;
delete from public.il_oneriler where il_slug = 'il-578';
delete from public.il_listeleri where il_slug = 'il-578';
delete from public.trips where id::text like '57800000-0000-4000-8000-00000000000%';
delete from public.olaylar where user_id in (:PA, :PB, :PC, :PG);
delete from auth.users where id in (:PA, :PB, :PC, :PG);
do $$ begin assert (select count(*) from public.istek_iller) = 0, '#578: hesap silinince istekler de silinir'; end $$;

-- ---------------------------------------------------------------- #330: değişiklik geçmişinde (`changes`) Google koordinatı 30 günü geçmez
-- Ürün kararı (a), PR #636. KK1: `log_change` koordinat için alan satırı yazmaz; ekleme/silme satırı koordinatı damgasıyla
-- tutar, "Sil → Geri al" koordinatıyla getirir. KK2: gece işi satır silmez, 30 günü jsonb'deki damgadan sayar; damgasız
-- Google koordinatı süresi geçmiş sayılır. KK3: kullanıcının pini (`place_id`'siz konaklama, `hotel_place_id`'siz otel) kalır.
do $$
begin
  assert not exists (select 1 from public.changes c where c.field in ('lat', 'lng', 'hotel_lat', 'hotel_lng')),
    '#330 KK1: yukarıdaki testlerin hiçbiri koordinat alan satırı yazmadı';
end $$;
insert into auth.users (id, is_anonymous) values ('33000000-0000-4000-8000-000000000001', false);
select pg_temp.as_user('33000000-0000-4000-8000-000000000001');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, google_fetched_at) values
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'ChIJ_330_sehir', 'Geçmiş şehri', 40, 30, 'Europe/Istanbul', now());
-- KK1: ekleme, güncelleme ve silme; places, trips (şehir + otel) ve stays (place_id'li ve pin).
insert into public.places (id, trip_id, place_id, lat, lng, note) values
  ('33000000-0000-4000-8000-000000000020', '33000000-0000-4000-8000-000000000010', 'ChIJ_330_yer', 40.1, 30.1, 'not');
update public.places set lat = 40.2, lng = 30.2, note = 'yeni not' where id = '33000000-0000-4000-8000-000000000020';
update public.trips set lat = 40.3, lng = 30.3, hotel_place_id = 'ChIJ_330_otel', hotel_lat = 40.4, hotel_lng = 30.4, hotel_fetched_at = now()
  where id = '33000000-0000-4000-8000-000000000010';
insert into public.stays (trip_id, place_id, lat, lng, label, google_fetched_at) values
  ('33000000-0000-4000-8000-000000000010', 'ChIJ_330_konak', 40.5, 30.5, 'Konak', now());
update public.stays set lat = 40.55, lng = 30.55 where place_id = 'ChIJ_330_konak';
delete from public.stays where place_id = 'ChIJ_330_konak';
delete from public.places where id = '33000000-0000-4000-8000-000000000020';
do $$
declare
  t constant uuid := '33000000-0000-4000-8000-000000000010';
  k constant text[] := array['lat', 'lng', 'hotel_lat', 'hotel_lng'];
begin
  assert not exists (select 1 from public.changes c where c.trip_id = t and c.field = any (k)),
    '#330 KK1: tetikleyici koordinat alan satırı yazmaz';
  assert exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'places' and c.field is null and c.old is null
    and c.new ->> 'place_id' = 'ChIJ_330_yer' and (c.new ->> 'lat')::float = 40.1 and c.new ->> 'google_fetched_at' is not null),
    '#330 KK1: ekleme satırı koordinatı damgasıyla tutar';
  assert exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'places' and c.field is null and c.new is null
    and c.old ->> 'note' = 'yeni not' and (c.old ->> 'lat')::float = 40.2 and c.old ->> 'google_fetched_at' is not null),
    '#330 KK1: silme satırı koordinatı damgasıyla tutar';
  assert exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'places' and c.field = 'note'),
    '#330 KK1: aynı güncellemedeki başka alan yazılır';
  assert exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'trips' and c.field = 'hotel_place_id'),
    '#330 KK1: otel değişikliği akışa düşer (koordinatsız)';
  assert (select count(*) from public.changes c where c.trip_id = t and c.entity = 'stays') = 2
    and exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'stays' and c.old is null
      and c.new ->> 'place_id' = 'ChIJ_330_konak' and c.new ? 'lat' and c.new ->> 'google_fetched_at' is not null),
    '#330 KK1: stays ekleme ve silme damgasıyla yazılır, yalnız koordinat güncellemesi yazılmaz';
end $$;
-- KK1 (a): mekan silinip hemen geri alınınca koordinatıyla geri gelir (haritada ve rotada kalır).
set role authenticated;
select pg_temp.as_user('33000000-0000-4000-8000-000000000001');
select public.degisikligi_geri_al((select id from public.changes where trip_id = '33000000-0000-4000-8000-000000000010'
  and entity = 'places' and entity_id = '33000000-0000-4000-8000-000000000020' and field is null and new is null));
reset role;
do $$
begin
  assert (select lat = 40.2 and lng = 30.2 and place_id = 'ChIJ_330_yer' and note = 'yeni not' and google_fetched_at is not null
    from public.places where id = '33000000-0000-4000-8000-000000000020'),
    '#330 (a): hemen geri alınan silme mekanı koordinatıyla geri getirir';
end $$;
-- Önceki testlerin satırlarını bu bloğun sayımından ayırmak için bir kez boşalt (yalnız service_role).
set role service_role;
select public.changes_koordinat_bosalt(30);
reset role;
-- KK2/KK3: elle yazılan satırlar (eski tetikleyicinin yazdıkları ve kopya/silme biçimleri).
insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new, at) values
  -- a: eski alan satırı, 1 günlük: damgası yok → süresi geçmiş, boşalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'places', 'k330-a', 'lat', '40.1', '40.2', now() - interval '1 day'),
  -- c: "Seyahatime al" kopyası: `at` bugün, kopyalanan google_fetched_at 31 gün → boşalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'places', 'k330-c', null, null,
    jsonb_build_object('place_id', 'ChIJ_330_kopya', 'lat', 40.6, 'lng', 30.6, 'google_fetched_at', now() - interval '31 days', 'note', 'kopya'), now()),
  -- d: kopya, damga 29 gün → kalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'places', 'k330-d', null, null,
    jsonb_build_object('place_id', 'ChIJ_330_taze', 'lat', 40.7, 'lng', 30.7, 'google_fetched_at', now() - interval '29 days'), now()),
  -- e: damgasız mekan silme satırı, `at` bugün → damga yok, süresi geçmiş: boşalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'places', 'k330-e', null,
    jsonb_build_object('place_id', 'ChIJ_330_damgasiz', 'lat', 40.8, 'lng', 30.8, 'note', 'silindi'), null, now()),
  -- f: şehir damgası taze, otel damgası 31 gün → yalnız otel anahtarları çıkar.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'trips', 'k330-f', null, null,
    jsonb_build_object('lat', 40.9, 'lng', 30.9, 'google_fetched_at', now(), 'hotel_place_id', 'ChIJ_330_otel_f',
      'hotel_lat', 41, 'hotel_lng', 31, 'hotel_fetched_at', now() - interval '31 days'), now()),
  -- g: koordinatsız eski satır → dokunulmaz.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'members', 'k330-g', null, null, '{"role": "editor"}', now() - interval '40 days'),
  -- h: place_id'siz konaklama (kullanıcı pini), damgasız, 40 günlük → kalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'stays', 'k330-h', null,
    jsonb_build_object('place_id', null, 'label', 'Pin', 'lat', 40.8, 'lng', 30.8, 'google_fetched_at', null), null, now() - interval '40 days'),
  -- i: hotel_place_id'siz otel (pin), damgasız; şehir damgası taze → hepsi kalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'trips', 'k330-i', null, null,
    jsonb_build_object('lat', 40.9, 'lng', 30.9, 'google_fetched_at', now(), 'hotel_place_id', null,
      'hotel_lat', 41.1, 'hotel_lng', 31.1, 'hotel_fetched_at', null), now() - interval '40 days'),
  -- j: place_id'li konaklama, damgasız → boşalır.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'stays', 'k330-j', null,
    jsonb_build_object('place_id', 'ChIJ_330_konak_j', 'label', 'Otel', 'lat', 40.2, 'lng', 30.2, 'google_fetched_at', null), null, now()),
  -- k: place_id'li otel, damgasız; şehir damgası taze → yalnız otel çıkar.
  ('33000000-0000-4000-8000-000000000010', '33000000-0000-4000-8000-000000000001', 'trips', 'k330-k', null, null,
    jsonb_build_object('lat', 40.9, 'lng', 30.9, 'google_fetched_at', now(), 'hotel_place_id', 'ChIJ_330_otel_k',
      'hotel_lat', 41.2, 'hotel_lng', 31.2, 'hotel_fetched_at', null), now());
set role service_role;
do $$
declare
  t constant uuid := '33000000-0000-4000-8000-000000000010';
  k constant text[] := array['lat', 'lng', 'hotel_lat', 'hotel_lng'];
  g public.gece_temizligi_kayit;
  satir_once bigint := (select count(*) from public.changes where trip_id = t);
  g_once jsonb := (select new from public.changes where entity_id = 'k330-g');
begin
  g := public.gece_temizligi();
  assert g.degisiklik = 6, '#330 KK2: gece a, c, e, f, j, k''yi boşaltır: ' || row_to_json(g)::text;
  assert (select old is null and new is null and field = 'lat' from public.changes where entity_id = 'k330-a'),
    '#330 KK2: damgasız eski alan satırı (1 günlük) boşalır, satır kalır';
  assert (select not new ?| k and new ->> 'note' = 'kopya' and new ->> 'place_id' = 'ChIJ_330_kopya' from public.changes where entity_id = 'k330-c'),
    '#330 KK2: Seyahatime al kopyası (eski damga, yeni at) 30 günü geçmiş sayılır; koordinat dışı kalır';
  assert (select (new ->> 'lat')::float = 40.7 and new ? 'lng' from public.changes where entity_id = 'k330-d'), '#330 KK2: 29 günlük damgalı kopya kalır';
  assert (select not old ?| k and old ->> 'note' = 'silindi' and new is null from public.changes where entity_id = 'k330-e'),
    '#330 KK2: damgasız mekan koordinatı süresi geçmiş sayılır (at bugün olsa da)';
  assert (select new ? 'lat' and new ? 'lng' and not new ? 'hotel_lat' and not new ? 'hotel_lng' from public.changes where entity_id = 'k330-f'),
    '#330 KK2: otel kendi damgasıyla, şehir kendi damgasıyla';
  assert (select new = g_once from public.changes where entity_id = 'k330-g'), '#330 KK2: koordinatsız satıra dokunulmaz';
  assert (select (old ->> 'lat')::float = 40.8 and old ? 'lng' and old ->> 'label' = 'Pin' from public.changes where entity_id = 'k330-h'),
    '#330 KK3: place_id''siz konaklamanın pini damgasız ve 40 günlük olsa da kalır';
  assert (select (new ->> 'hotel_lat')::float = 41.1 and new ? 'hotel_lng' and new ? 'lat' from public.changes where entity_id = 'k330-i'),
    '#330 KK3: hotel_place_id''siz otelin pini kalır';
  assert (select not old ?| k and old ->> 'label' = 'Otel' from public.changes where entity_id = 'k330-j'),
    '#330 KK2: place_id''li damgasız konaklama koordinatı boşalır';
  assert (select new ? 'lat' and not new ? 'hotel_lat' and not new ? 'hotel_lng' from public.changes where entity_id = 'k330-k'),
    '#330 KK2: place_id''li damgasız otel koordinatı boşalır, taze şehir kalır';
  assert exists (select 1 from public.changes c where c.trip_id = t and c.entity = 'places' and c.new is null
    and c.entity_id = '33000000-0000-4000-8000-000000000020' and c.old ? 'lat'),
    '#330 KK2: taze damgalı silme satırı koordinatını tutar';
  assert (select count(*) from public.changes where trip_id = t) = satir_once, '#330 KK2: gece işi satır silmez (Sohbet aynı)';
  g := public.gece_temizligi();
  assert g.degisiklik = 0 and public.changes_koordinat_bosalt(30) = 0, '#330: ikinci çalışma boş';
end $$;
select pg_temp.hata_bekle($$select public.changes_koordinat_bosalt(29)$$, '22023');
select pg_temp.hata_bekle($$select public.changes_koordinat_bosalt(61)$$, '22023');
select pg_temp.hata_bekle($$select public.changes_koordinat_bosalt(null)$$, '22023');
reset role;
-- 30 günü geçmiş silme geri alınınca mekan koordinatsız döner (kabul; #329 KK6). Damga silme satırında 31 güne çekilir.
update public.changes set old = jsonb_set(old, '{google_fetched_at}', to_jsonb(now() - interval '31 days'))
where trip_id = '33000000-0000-4000-8000-000000000010' and entity = 'places' and entity_id = '33000000-0000-4000-8000-000000000020'
  and field is null and new is null;
set role service_role;
select public.changes_koordinat_bosalt(30);
reset role;
delete from public.places where id = '33000000-0000-4000-8000-000000000020';
set role authenticated;
select pg_temp.as_user('33000000-0000-4000-8000-000000000001');
select public.degisikligi_geri_al((select max(id) from public.changes where trip_id = '33000000-0000-4000-8000-000000000010'
  and entity = 'places' and entity_id = '33000000-0000-4000-8000-000000000020' and field is null and new is null
  and (old ->> 'google_fetched_at')::timestamptz < now() - interval '30 days'));
reset role;
do $$
begin
  assert (select lat is null and lng is null and place_id = 'ChIJ_330_yer' from public.places where id = '33000000-0000-4000-8000-000000000020'),
    '#330 (a): 30 günü geçmiş silme koordinatsız geri gelir';
end $$;
-- Onayı engellemeyen: `changes` adımı düşerse gece işinin 1. adımı (ana tablolar) geri alınmaz; kayıtta `degisiklik` boş.
update public.places set lat = 40.3, lng = 30.3, google_fetched_at = now() - interval '31 days' where id = '33000000-0000-4000-8000-000000000020';
begin;
create or replace function public.changes_koordinat_bosalt(p_gun integer) returns integer
language plpgsql security definer set search_path = '' as $$ begin raise exception 'test: adım düştü'; end $$;
set local role service_role;
do $$
declare g public.gece_temizligi_kayit;
begin
  g := public.gece_temizligi();
  assert g.yer >= 1 and g.degisiklik is null, '#330: changes adımı düşünce kayıt yazılır, degisiklik boş: ' || row_to_json(g)::text;
  assert (select lat is null from public.places where id = '33000000-0000-4000-8000-000000000020'),
    '#330: changes adımı düşse de ana tablodaki boşaltma kalır';
end $$;
rollback;
set role authenticated;
select pg_temp.as_user('33000000-0000-4000-8000-000000000001');
select pg_temp.hata_bekle($$select public.changes_koordinat_bosalt(30)$$, '42501');
select pg_temp.hata_bekle($$select public.changes_koordinat_suz('places', '{}'::jsonb, now())$$, '42501');
reset role;
set role anon;
select pg_temp.hata_bekle($$select public.changes_koordinat_bosalt(30)$$, '42501');
reset role;
delete from public.trips where id = '33000000-0000-4000-8000-000000000010';
delete from auth.users where id = '33000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------- #584: otel adı Google'dan saklanmaz; takma ad
-- KK1: place_id'li otelin adı yazılmaz (stays.label, trips.hotel_label; tetikleyici, istemciden bağımsız).
-- KK2: takma ad seyahatin üyesince yazılır (stays_update), dışarıdan biri yazamaz; boş ya da 80'den uzun olamaz
-- (#630 KK1: ham değer ölçülür, 80 karakter + boşluklar da reddedilir).
\set O584 '''58400000-0000-4000-8000-000000000001'''
\set M584 '''58400000-0000-4000-8000-000000000002'''
\set Y584 '''58400000-0000-4000-8000-000000000003'''
reset role;
insert into auth.users (id, is_anonymous) values (:O584, false), (:M584, false), (:Y584, false);
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('58400000-0000-4000-8000-000000000010', :O584, 'ChIJ-584-sehir', 'Şehir 584', 40, 30, 'Europe/Istanbul', current_date + 5, current_date + 6),
  ('58400000-0000-4000-8000-000000000020', :O584, 'ChIJ-584-sehir', 'Şehir 584b', 40, 30, 'Europe/Istanbul', current_date + 5, current_date + 6);
insert into public.members (trip_id, user_id, display_name) values ('58400000-0000-4000-8000-000000000010', :M584, 'Üye');

-- KK1: üye yeni otel ekler; place_id varsa gelen ad tutulmaz, place_id'siz noktanın adı tutulur.
set role authenticated;
select pg_temp.as_user(:M584);
insert into public.stays (trip_id, place_id, lat, lng, label, created_by) values
  ('58400000-0000-4000-8000-000000000010', 'ChIJ-584-otel', 40.1, 30.1, 'Yeni Google 584', :M584),
  ('58400000-0000-4000-8000-000000000010', null, 40.2, 30.2, 'Pin 584', :M584);
update public.stays set label = 'Yine Google 584' where place_id = 'ChIJ-584-otel';
do $$ begin
  assert (select label is null from public.stays where place_id = 'ChIJ-584-otel'), '#584 KK1: place_id''li otelin adı yazılmaz';
  assert (select label = 'Pin 584' from public.stays where place_id is null and trip_id = '58400000-0000-4000-8000-000000000010'),
    '#584 KK1: place_id''siz noktanın adı kalır';
  assert not exists (select 1 from public.changes where trip_id = '58400000-0000-4000-8000-000000000010'
    and (old::text like '%Google 584%' or new::text like '%Google 584%')), '#584 KK1: Google adı akışa da düşmez';
end $$;
select pg_temp.as_user(:O584);
update public.trips set hotel_place_id = 'ChIJ-584-otel', hotel_lat = 40.1, hotel_lng = 30.1, hotel_label = 'Yeni Google 584'
  where id = '58400000-0000-4000-8000-000000000010';
do $$ begin
  assert (select hotel_label is null from public.trips where id = '58400000-0000-4000-8000-000000000010'),
    '#584 KK1: trips.hotel_label place_id varken yazılmaz';
end $$;

-- KK2: takma ad.
select pg_temp.as_user(:M584);
update public.stays set takma_ad = 'Bizim otel' where place_id = 'ChIJ-584-otel';
do $$ begin
  assert (select takma_ad = 'Bizim otel' from public.stays where place_id = 'ChIJ-584-otel'), '#584 KK2: üye takma ad verir';
  assert exists (select 1 from public.changes where entity = 'stays' and field = 'takma_ad' and new = '"Bizim otel"'),
    '#584 KK2: takma ad değişikliği akışa yazılır';
end $$;
select pg_temp.hata_bekle($$update public.stays set takma_ad = '   ' where place_id = 'ChIJ-584-otel'$$, '23514');
select pg_temp.hata_bekle(format($$update public.stays set takma_ad = %L where place_id = 'ChIJ-584-otel'$$, repeat('x', 81)), '23514');
-- #630 KK1: kırpılınca 80 olan ama ham hali uzun değer de reddedilir; tam 80 karakter kabul edilir.
select pg_temp.hata_bekle(format($$update public.stays set takma_ad = %L where place_id = 'ChIJ-584-otel'$$, '  ' || repeat('x', 80) || '  '), '23514');
update public.stays set takma_ad = repeat('y', 80) where place_id = 'ChIJ-584-otel';
do $$ begin
  assert (select char_length(takma_ad) = 80 from public.stays where place_id = 'ChIJ-584-otel'), '#630 KK1: tam 80 karakter kabul edilir';
end $$;
update public.stays set takma_ad = 'Bizim otel' where place_id = 'ChIJ-584-otel';
select pg_temp.as_user(:Y584);
update public.stays set takma_ad = 'Yabancı' where place_id = 'ChIJ-584-otel';
do $$ begin assert (select count(*) from public.stays where place_id = 'ChIJ-584-otel') = 0, '#584 KK2: dışarıdan biri oteli görmez'; end $$;
reset role;
do $$ begin
  assert (select takma_ad = 'Bizim otel' from public.stays where place_id = 'ChIJ-584-otel'), '#584 KK2: dışarıdan biri takma ad yazamaz';
end $$;

delete from public.trips where id::text like '58400000-%';
delete from auth.users where id in (:O584, :M584, :Y584);

-- #518 BO paylaşım hunisi (`yonetim_paylasim_hunisi`): KK1 link · açılış · Seyahatime al dönemle; KK3 tekrar olayı link
-- sayısına girmez, ayrı sayılır; KK4 yalnız yönetici. Önceki testlerin satırları da sayıldığından fark (delta) karşılaştırılır.
reset role;
\set H518 '''51800000-0000-4000-8000-0000000000a1'''
\set K518 '''51800000-0000-4000-8000-0000000000a2'''
insert into auth.users (id, is_anonymous) values (:H518, false), (:K518, false);
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('51800000-0000-4000-8000-000000000001', :H518, 'ChIJ-518', 'İzmir', 38.42, 27.14, 'Europe/Istanbul');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
create temp table once_518 as select public.yonetim_paylasim_hunisi(7) as h7, public.yonetim_paylasim_hunisi(30) as h30;
reset role;
-- Kohort: 7 gün içinde iki link (biri kapalı); 10 gün önce bir link (önceki 7 gün ve 30 gün); 40 gün önce bir link (dışarıda).
insert into public.gezi_paylasim (id, trip_id, olusturan, acilma_sayisi, created_at) values
  ('51800000-0000-4000-8000-000000000011', '51800000-0000-4000-8000-000000000001', :H518, 7, now() - interval '1 day');
insert into public.gezi_paylasim (id, trip_id, olusturan, acik, kapatildi_at, acilma_sayisi, created_at) values
  ('51800000-0000-4000-8000-000000000012', '51800000-0000-4000-8000-000000000001', :H518, false, now() - interval '1 day', 3, now() - interval '2 days'),
  ('51800000-0000-4000-8000-000000000013', '51800000-0000-4000-8000-000000000001', :H518, false, now() - interval '9 days', 100, now() - interval '10 days'),
  ('51800000-0000-4000-8000-000000000014', '51800000-0000-4000-8000-000000000001', :H518, false, now() - interval '39 days', 50, now() - interval '40 days');
insert into public.olaylar (user_id, tur, hedef_id, meta, created_at) values
  (:H518, 'paylasim_olustu', '51800000-0000-4000-8000-000000000011', '{"kaynak": "menu"}', now() - interval '1 day'),
  (:H518, 'paylasim_olustu', '51800000-0000-4000-8000-000000000011', '{"kaynak": "menu", "tekrar": true}', now() - interval '20 hours'),
  (:H518, 'paylasim_olustu', '51800000-0000-4000-8000-000000000011', '{"kaynak": "siradaki_adim", "tekrar": true}', now() - interval '2 hours'),
  -- meta istemciden: metin "true" tekrar sayılmaz (yalnız jsonb true).
  (:H518, 'paylasim_olustu', '51800000-0000-4000-8000-000000000011', '{"tekrar": "true"}', now() - interval '2 hours'),
  (:H518, 'paylasim_olustu', '51800000-0000-4000-8000-000000000013', '{"tekrar": true}', now() - interval '10 days'),
  -- Bu dönemin linklerinden 3 alım.
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000011', null, now() - interval '1 hour'),
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000011', null, now() - interval '1 day'),
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000012', null, now() - interval '1 day'),
  -- Önceki dönemin linkinden 2 alım: biri bu dönemde olsa da bu döneme değil, linkin kohortuna (önceki) sayılır.
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000013', null, now() - interval '9 days'),
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000013', null, now() - interval '2 hours'),
  -- Eski linkten (40 gün) bugünkü alım ve hedefsiz olay hiçbir döneme sayılmaz.
  (:K518, 'paylasimdan_alindi', '51800000-0000-4000-8000-000000000014', null, now() - interval '1 hour'),
  (:K518, 'paylasimdan_alindi', null, null, now() - interval '1 hour');
grant select on once_518 to authenticated;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o once_518;
  h7 jsonb := public.yonetim_paylasim_hunisi(7);
  h30 jsonb := public.yonetim_paylasim_hunisi(30);
  fark7 jsonb;
begin
  select * into o from once_518;
  fark7 := jsonb_build_object(
    'link', (h7 ->> 'link')::int - (o.h7 ->> 'link')::int,
    'tekrar', (h7 ->> 'tekrar')::int - (o.h7 ->> 'tekrar')::int,
    'acilis', (h7 ->> 'acilis')::int - (o.h7 ->> 'acilis')::int,
    'alinan', (h7 ->> 'alinan')::int - (o.h7 ->> 'alinan')::int,
    'alinan_onceki', (h7 ->> 'alinan_onceki')::int - (o.h7 ->> 'alinan_onceki')::int);
  assert (h7 ->> 'olay_var')::boolean and (h7 ->> 'donem')::int = 7, format('#518: olay var: %s', h7);
  assert fark7 = '{"link": 2, "tekrar": 2, "acilis": 10, "alinan": 3, "alinan_onceki": 2}'::jsonb,
    format('#518 KK1/KK3: 7 gün farkı (kohort; tekrar link sayısına, eski linkten alım döneme girmez): %s', fark7);
  assert not h7 ? 'link_onceki', '#518: kullanılmayan alan dönmez';
  assert (h30 ->> 'link')::int - (o.h30 ->> 'link')::int = 3
     and (h30 ->> 'acilis')::int - (o.h30 ->> 'acilis')::int = 110
     and (h30 ->> 'tekrar')::int - (o.h30 ->> 'tekrar')::int = 3
     and (h30 ->> 'alinan')::int - (o.h30 ->> 'alinan')::int = 5, format('#518 KK1: 30 gün: %s / %s', o.h30, h30);
  assert (public.yonetim_paylasim_hunisi(1) ->> 'alinan')::int >= 0, '#518: Bugün dönemi çalışır';
end $$;
select pg_temp.hata_bekle($$select public.yonetim_paylasim_hunisi(14)$$, '22023');
-- KK4: normal kullanıcı (seyahat sahibi bile) ve girişsiz çağıramaz.
select pg_temp.as_user(:H518);
select pg_temp.hata_bekle($$select public.yonetim_paylasim_hunisi(7)$$, '42501');
select pg_temp.as_user(:B);
select pg_temp.hata_bekle($$select public.yonetim_paylasim_hunisi(30)$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select public.yonetim_paylasim_hunisi(7)$$, '42501');
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.yonetim_paylasim_hunisi(integer)', 'execute'), '#518 KK4: anon yetkisi yok';
end $$;
delete from public.olaylar where user_id in (:H518, :K518);
delete from public.trips where id = '51800000-0000-4000-8000-000000000001';
delete from auth.users where id in (:H518, :K518);

-- #383 ── changes'ta üye adı: yeni kayıtta yazılmaz; eski satırlar temizlik migration'ıyla (20261226100000) adsız olur, ikinci
-- geçiş hiçbir satırı değiştirmez.
\set U383 '''38300000-0000-4000-8000-000000000001'''
\set V383 '''38300000-0000-4000-8000-000000000002'''
insert into auth.users (id, is_anonymous) values (:U383, false), (:V383, false);
insert into public.profiles (id, name, username) values (:U383, 'Selin Gizliad', 'selin383'), (:V383, 'Okan Gizliad', 'okan383');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('38300000-0000-4000-8000-000000000010', :U383, 'ChIJ-izmir', 'İzmir', 38.4, 27.1, 'Europe/Istanbul');
insert into public.members (trip_id, user_id, display_name) values ('38300000-0000-4000-8000-000000000010', :V383, 'Okan Gizliad');
-- KK1: profilde ad değişince üyelik satırı güncellenir; ad için alan satırı oluşmaz, ekleme satırında ad yok.
update public.members set display_name = 'Okan Yeniad' where user_id = :V383;
do $$
begin
  assert exists (select 1 from public.changes where trip_id = '38300000-0000-4000-8000-000000000010' and entity = 'members'
                 and entity_id = '38300000-0000-4000-8000-000000000002' and field is null and new ->> 'user_id' is not null),
    '#383: katılış kaydı var';
  assert not exists (select 1 from public.changes where trip_id = '38300000-0000-4000-8000-000000000010'
                     and position('Gizliad' in coalesce(old::text, '') || coalesce(new::text, '') || coalesce(field, '')) > 0),
    '#383 KK1: üyelik kaydında ad yok';
  assert not exists (select 1 from public.changes where trip_id = '38300000-0000-4000-8000-000000000010' and field = 'display_name'),
    '#383 KK1: ad değişikliği alan satırı yazılmaz';
end $$;
-- Eski tetikleyicinin yazdığı biçimde satırlar (ekleme/silme jsonb'sinde ad, ad değişikliği alan satırı, adlı devir) + dokunulmayacak
-- bir satır (başka varlık, `display_name` anahtarlı değil).
insert into public.changes (trip_id, user_id, entity, entity_id, field, old, new) values
  ('38300000-0000-4000-8000-000000000010', :V383, 'members', '38300000-0000-4000-8000-000000000002', null, null,
   '{"user_id": "38300000-0000-4000-8000-000000000002", "display_name": "Okan Gizliad", "role": "member"}'),
  ('38300000-0000-4000-8000-000000000010', null, 'members', '38300000-0000-4000-8000-000000000002', null,
   '{"user_id": "38300000-0000-4000-8000-000000000002", "display_name": "Okan Gizliad", "role": "member"}', null),
  ('38300000-0000-4000-8000-000000000010', :V383, 'members', '38300000-0000-4000-8000-000000000002', 'display_name', '"Okan Gizliad"', '"Okan Eskiad"'),
  ('38300000-0000-4000-8000-000000000010', null, 'trips', '38300000-0000-4000-8000-000000000010', 'ownership_transferred', '"Selin Gizliad"', '"Okan Gizliad"'),
  ('38300000-0000-4000-8000-000000000010', :U383, 'stays', 's383', null, null, '{"id": "s383", "label": "Otel"}');
create temp table once_383 as select count(*) as n from public.changes;
\i migrations/20261226100000_changes_uye_adi_temizligi.sql
create temp table sonra_383 as select id, xmin::text as x from public.changes where trip_id = '38300000-0000-4000-8000-000000000010';
do $$
begin
  assert (select count(*) from public.changes) = (select n from once_383), '#383: temizlik satır silmez';
  assert not exists (select 1 from public.changes
                     where position('Gizliad' in coalesce(old::text, '') || coalesce(new::text, '')) > 0
                        or position('Eskiad' in coalesce(old::text, '') || coalesce(new::text, '')) > 0),
    '#383: temizlikten sonra changes''ta ad yok';
  assert (select count(*) from public.changes where trip_id = '38300000-0000-4000-8000-000000000010' and entity = 'members'
          and field is null and (old ->> 'role' = 'member' or new ->> 'role' = 'member')) = 3, '#383: üyelik satırı kalır (katılış + iki eski), yalnız ad çıkar';
  assert not exists (select 1 from public.changes where entity = 'members'
                     and (coalesce(old ? 'display_name', false) or coalesce(new ? 'display_name', false))), '#383: display_name anahtarı kalmaz';
  assert exists (select 1 from public.changes where trip_id = '38300000-0000-4000-8000-000000000010' and field = 'ownership_transferred'
                 and old is null and new is null), '#383: devir kaydı adsız kalır';
  assert exists (select 1 from public.changes where entity = 'stays' and entity_id = 's383' and new ->> 'label' = 'Otel'),
    '#383: başka satıra dokunulmaz';
end $$;
-- İkinci geçiş: hiçbir satır değişmez (xmin aynı kalır).
\i migrations/20261226100000_changes_uye_adi_temizligi.sql
do $$
begin
  assert not exists (select 1 from public.changes c join sonra_383 s on s.id = c.id where c.xmin::text <> s.x),
    '#383: temizlik ikinci geçişte satır değiştirmez';
end $$;
-- Sahip hesabını silerse: devir adsız, ad hiçbir satırda yok.
select pg_temp.as_user(:U383);
select public.delete_account();
reset role;
do $$
begin
  assert (select owner_id from public.trips where id = '38300000-0000-4000-8000-000000000010') = '38300000-0000-4000-8000-000000000002', '#383: devir';
  assert not exists (select 1 from public.changes
                     where position('Selin' in coalesce(old::text, '') || coalesce(new::text, '')) > 0), '#383: silinenin adı changes''ta yok';
end $$;
drop table once_383, sonra_383;
delete from public.trips where id = '38300000-0000-4000-8000-000000000010';
delete from auth.users where id in (:U383, :V383);

-- ---------------------------------------------------------------- #737 Parça 1: yol fiyatları (BO), mesafe önbelleği, oylar
-- KK16: herkes (oturumlu) okur, yalnız admin yazar; çift yönsüz (ters sırayla eklenen aynı çift reddedilir); başlangıç verisi.
reset role;
\set YS '''73700000-0000-4000-8000-000000000001'''
\set YU '''73700000-0000-4000-8000-000000000002'''
\set YD '''73700000-0000-4000-8000-000000000003'''
\set YN '''73700000-0000-4000-8000-000000000004'''
insert into auth.users (id, is_anonymous) values (:YS, false), (:YU, false), (:YD, false), (:YN, false);
insert into public.profiles (id, name, username) values (:YS, 'Selin', 'selin737'), (:YU, 'Umut', 'umut737'), (:YD, 'Deniz', 'deniz737'), (:YN, 'Disari', 'disari737');
do $$
begin
  assert public.yol_sehir_anahtari('  İstanbul ') = 'istanbul', 'anahtar: İ ve boşluk';
  assert public.yol_sehir_anahtari('ESKİŞEHİR') = 'eskisehir', 'anahtar: büyük harf';
  assert public.yol_sehir_anahtari('Afyon Karahisar') = 'afyon-karahisar', 'anahtar: boşluk tire olur';
  assert (select count(*) from public.yol_ciftleri where sehir_a = 'istanbul' or sehir_b = 'istanbul') = 5, 'başlangıç: İstanbul''dan beş çift';
  assert (select sehir_a || '>' || sehir_b from public.yol_ciftleri where ad_a = 'Eskişehir' or ad_b = 'Eskişehir') = 'eskisehir>istanbul', 'çift sıralı yazılır';
  assert (select ad_a from public.yol_ciftleri where sehir_b = 'istanbul' and sehir_a = 'eskisehir') = 'Eskişehir', 'adlar anahtarla birlikte yer değiştirir';
  assert (select benzin_kurus from public.yol_ayarlari) > 0, 'genel ayar var';
end $$;
set role authenticated;
select pg_temp.as_user(:YU);
do $$
begin
  assert (select count(*) from public.yol_ciftleri) >= 5, 'üye fiyatları okur';
  assert (select count(*) from public.yol_ayarlari) = 1, 'üye genel ayarı okur';
end $$;
update public.yol_ayarlari set benzin_kurus = 1;
update public.yol_ciftleri set kopru_otoyol_kurus = 1;
delete from public.yol_ciftleri;
do $$
begin
  assert (select benzin_kurus from public.yol_ayarlari) = 5500, 'admin olmayan genel ayarı değiştiremez';
  assert not exists (select 1 from public.yol_ciftleri where kopru_otoyol_kurus = 1), 'admin olmayan fiyatı değiştiremez';
  assert (select count(*) from public.yol_ciftleri) >= 5, 'admin olmayan çift silemez';
end $$;
select pg_temp.hata_bekle($$insert into public.yol_ciftleri (ad_a, ad_b) values ('Bolu', 'Düzce')$$, '42501');
select pg_temp.as_user(:YU, true);
do $$ begin assert (select count(*) from public.yol_ciftleri) >= 5, 'misafir de okur'; end $$;
reset role;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select count(*) from public.yol_ciftleri$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.yol_ciftleri (ad_a, ad_b, kopru_otoyol_kurus) values ('Düzce', 'Bolu', 12000);
do $$
begin
  assert (select ad_a || '–' || ad_b from public.yol_ciftleri where sehir_a = 'bolu' and sehir_b = 'duzce') = 'Bolu–Düzce', 'admin ekler; sıralanır';
end $$;
select pg_temp.hata_bekle($$insert into public.yol_ciftleri (ad_a, ad_b) values ('BOLU', 'düzce')$$, '23505');
select pg_temp.hata_bekle($$insert into public.yol_ciftleri (ad_a, ad_b) values ('Bolu', ' bolu ')$$, '23514');
-- Tren alanları birlikte; en az ≤ en çok; alt satır fiyatsız olmaz.
select pg_temp.hata_bekle($$update public.yol_ciftleri set tren_min_kurus = 100 where sehir_a = 'bolu'$$, '23514');
select pg_temp.hata_bekle($$update public.yol_ciftleri set tren_min_kurus = 200, tren_max_kurus = 100, tren_dakika = 60 where sehir_a = 'bolu'$$, '23514');
select pg_temp.hata_bekle($$update public.yol_ciftleri set otobus_alt = 'x' where sehir_a = 'bolu'$$, '23514');
-- Fiyat değişince güncelleme tarihi bugün olur (elle verilmediyse).
update public.yol_ciftleri set guncellendi = '2026-01-01' where sehir_a = 'bolu';
update public.yol_ciftleri set otobus_min_kurus = 20000, otobus_max_kurus = 30000, otobus_dakika = 70 where sehir_a = 'bolu';
update public.yol_ayarlari set benzin_kurus = 5600;
do $$
begin
  assert (select guncellendi from public.yol_ciftleri where sehir_a = 'bolu') = current_date, 'fiyat değişince tarih bugün';
  assert (select benzin_kurus from public.yol_ayarlari) = 5600, 'admin genel ayarı değiştirir';
  assert (select guncellendi from public.yol_ayarlari) = current_date, 'genel ayar tarihi bugün';
end $$;
select pg_temp.hata_bekle($$insert into public.yol_ayarlari (id, benzin_kurus, tuketim_l_100km) values (false, 1000, 7)$$, '23514');
delete from public.yol_ciftleri where sehir_a = 'bolu';
do $$ begin assert not exists (select 1 from public.yol_ciftleri where sehir_a = 'bolu'), 'admin siler'; end $$;
update public.yol_ayarlari set benzin_kurus = 5500;

-- KK3: mesafe önbelleği istemciye kapalı (admin dahil); yalnız service_role.
select pg_temp.hata_bekle($$select count(*) from public.yol_mesafeleri$$, '42501');
select pg_temp.as_user(:YU);
select pg_temp.hata_bekle($$select count(*) from public.yol_mesafeleri$$, '42501');
select pg_temp.hata_bekle($$insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJaaaaaaaaaa', 'ChIJbbbbbbbbbb', 1, 1)$$, '42501');
reset role;
select pg_temp.hata_bekle($$insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJbbbbbbbbbb', 'ChIJaaaaaaaaaa', 1, 1)$$, '23514');
select pg_temp.hata_bekle($$insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJaaaaaaaaaa', 'ChIJbbbbbbbbbb', 1, null)$$, '23514');
insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJaaaaaaaaaa', 'ChIJbbbbbbbbbb', 330000, 13200);
-- E1: Edge Function JS `<` (kod birimi) ile sıralar; sütunlar collate "C" olduğu için veritabanının yereli ne olursa olsun aynı
-- sıra geçer (büyük harf ve "_" küçük harften önce). Çift anahtarı da (yol_ciftleri) bayt sırasıyla.
insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJZzzzzzzzzz', 'ChIJaaaaaaaaaa', 1, 1), ('ChIJ_zzzzzzzzz', 'ChIJaaaaaaaaaa', 1, 1);
select pg_temp.hata_bekle($$insert into public.yol_mesafeleri (yer_a, yer_b, metre, saniye) values ('ChIJaaaaaaaaaa', 'ChIJZzzzzzzzzz', 1, 1)$$, '23514');
do $$
begin
  assert (select count(*) from pg_catalog.pg_attribute a join pg_catalog.pg_collation c on c.oid = a.attcollation
          where a.attrelid in ('public.yol_mesafeleri'::regclass, 'public.yol_ciftleri'::regclass)
            and a.attname in ('yer_a', 'yer_b', 'sehir_a', 'sehir_b') and c.collname = 'C') = 4, 'E1: anahtar sütunları collate "C"';
end $$;
insert into public.yol_mesafeleri (yer_a, yer_b) values ('ChIJaaaaaaaaaa', 'ChIJcccccccccc');
delete from public.yol_mesafeleri;

-- KK8: oylar. Selin seyahati kurar, Umut ve Deniz katılır; dışarıdan biri göremez, yazamaz.
set role authenticated;
select pg_temp.as_user(:YS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:YS, 'ChIJ-yol737', 'Eskişehir', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-12-05', '2026-12-06');
reset role;
select id as y_trip, invite_token as y_token from public.trips where owner_id = :YS \gset
select set_config('test.y_trip', :'y_trip', false);
set role authenticated;
select pg_temp.as_user(:YU);
select public.join_trip(:'y_token', 'Umut');
select pg_temp.as_user(:YD);
select public.join_trip(:'y_token', 'Deniz');
select pg_temp.as_user(:YS);
-- KK10: oy yokken sohbette yol kartı yok; ilk oy kartı sunucuda düşürür (Selin adına, sabit metin).
do $$ begin assert not exists (select 1 from public.mesajlar where trip_id = current_setting('test.y_trip')::uuid and tur = 'yol'), 'KK10: oy yokken kart yok'; end $$;
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YS, 'araba');
do $$ begin
  assert (select count(*) from public.mesajlar where trip_id = current_setting('test.y_trip')::uuid and tur = 'yol'
          and metin = 'Nasıl gidelim?' and user_id = '73700000-0000-4000-8000-000000000001') = 1, 'KK10: ilk oyla kart düşer';
end $$;
select pg_temp.hata_bekle(format('insert into public.yol_oylari (trip_id, user_id, secenek) values (%L, %L, %L)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002', 'tren'), '42501');
select pg_temp.hata_bekle(format('insert into public.yol_oylari (trip_id, user_id, secenek) values (%L, %L, %L)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000001', 'tren'), '23505');
select pg_temp.hata_bekle(format('insert into public.yol_oylari (trip_id, user_id, secenek) values (%L, %L, %L) on conflict (trip_id, user_id) do update set secenek = excluded.secenek',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000001', 'gemi'), '23514');
-- Oyu taşımak: upsert (tek oy kalır).
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YS, 'tren')
  on conflict (trip_id, user_id) do update set secenek = excluded.secenek, updated_at = now();
select pg_temp.as_user(:YU);
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YU, 'araba');
update public.yol_oylari set secenek = 'ucak' where user_id = :YS;
delete from public.yol_oylari where user_id = :YS;
do $$
declare t uuid := current_setting('test.y_trip')::uuid;
begin
  assert (select count(*) from public.yol_oylari where trip_id = t) = 2, 'üye bütün oyları okur';
  assert (select secenek from public.yol_oylari where trip_id = t and user_id = '73700000-0000-4000-8000-000000000001') = 'tren',
    'oy taşındı; başkası değiştiremez, silemez';
end $$;
select pg_temp.hata_bekle(format('update public.yol_oylari set user_id = %L where user_id = %L',
  '73700000-0000-4000-8000-000000000003', '73700000-0000-4000-8000-000000000002'), '42501');
delete from public.yol_oylari where user_id = :YU;
do $$ begin assert not exists (select 1 from public.yol_oylari where user_id = '73700000-0000-4000-8000-000000000002'), 'üye kendi oyunu geri alır'; end $$;
select pg_temp.as_user(:YN);
do $$ begin assert (select count(*) from public.yol_oylari) = 0, 'üye olmayan oyları göremez'; end $$;
select pg_temp.hata_bekle(format('insert into public.yol_oylari (trip_id, user_id, secenek) values (%L, %L, %L)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000004', 'araba'), '42501');

-- KK14–KK15: taslak harcama. Umut (ekleyen) Deniz'i sürücü yapar; 4.000 ₺ arabadaki üç kişiye eşit (kalan kuruş sürücüye).
select pg_temp.as_user(:YU);
select public.harcama_taslak_ekle(:'y_trip', 'Araba · gidiş-dönüş', 400001, :YD, array[:YS, :YU, :YD]::uuid[]) as t1 \gset
select set_config('test.t1', :'t1', false);
do $$
declare h uuid := current_setting('test.t1')::uuid; t uuid := current_setting('test.y_trip')::uuid;
begin
  assert (select taslak and kategori = 'ulasim' and odeyen_id = '73700000-0000-4000-8000-000000000003' and olusturan = auth.uid()
          from public.harcamalar where id = h), 'taslak: ulaşım, ödeyen sürücü, ekleyen çağıran';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = h) = 400001, 'paylar toplamı';
  assert (select pay_kurus from public.harcama_paylari where harcama_id = h and user_id = '73700000-0000-4000-8000-000000000003') = 133335, 'kalan kuruş sürücüye';
  assert public.seyahat_net(t, '73700000-0000-4000-8000-000000000003') = 0, 'taslak bakiyeye girmez (sürücü)';
  assert public.seyahat_net(t, '73700000-0000-4000-8000-000000000001') = 0, 'taslak bakiyeye girmez (pay sahibi)';
  assert not public.seyahat_hesabinda(t, '73700000-0000-4000-8000-000000000001'), 'taslak hesapta saymaz';
end $$;
-- Taslak yüzünden hesaplaşma açılamaz (açık borç yok).
select pg_temp.hata_bekle(format('insert into public.odesmeler (trip_id, kimden, kime, tl_kurus) values (%L, %L, %L, 100)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002', '73700000-0000-4000-8000-000000000003'), '22023');
-- Doğrudan taslak eklenemez; üye olmayan sürücü / kişi, boş liste, sıfır tutar reddedilir.
select pg_temp.hata_bekle(format('insert into public.harcamalar (trip_id, tutar_kurus, tl_kurus, odeyen_id, taslak) values (%L, 100, 100, %L, true)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002'), '42501');
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 100, %L, array[%L]::uuid[])', current_setting('test.y_trip'), 'x',
  '73700000-0000-4000-8000-000000000004', '73700000-0000-4000-8000-000000000002'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 100, %L, array[%L]::uuid[])', current_setting('test.y_trip'), 'x',
  '73700000-0000-4000-8000-000000000002', '73700000-0000-4000-8000-000000000004'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 100, %L, %L::uuid[])', current_setting('test.y_trip'), 'x',
  '73700000-0000-4000-8000-000000000002', '{}'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 0, %L, array[%L]::uuid[])', current_setting('test.y_trip'), 'x',
  '73700000-0000-4000-8000-000000000002', '73700000-0000-4000-8000-000000000002'), '22023');
-- Kimse taslağı düzenleyemez: ekleyen (doğrudan ve harcama_kaydet), sahip, sürücü bile doğrudan; kesin harcama taslağa çevrilemez.
select pg_temp.hata_bekle(format('update public.harcamalar set aciklama = %L where id = %L', 'x', current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set taslak = false where id = %L', current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, %L, %L, 100, %L, 100, %L, %L, null, null, %L)',
  current_setting('test.y_trip'), current_setting('test.t1'), 'x', 'TRY', 'ulasim', '73700000-0000-4000-8000-000000000003',
  '[{"user_id": "73700000-0000-4000-8000-000000000003", "pay_kurus": 100}]'), '42501');
select pg_temp.as_user(:YS);
select pg_temp.hata_bekle(format('update public.harcamalar set tl_kurus = 100, tutar_kurus = 100 where id = %L', current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('select public.harcama_kesinlestir(%L, 100)', current_setting('test.t1')), '42501');
-- Sahip taslağı silemez (ekleyen ya da sürücü değil).
select pg_temp.hata_bekle(format('delete from public.harcamalar where id = %L', current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select id from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and old is null)), '42501');
do $$ begin assert exists (select 1 from public.harcamalar where id = current_setting('test.t1')::uuid), 'sahip taslağı silemedi'; end $$;
select public.harcama_kaydet(:'y_trip', null, 'Kahve', 3000, 'TRY', 3000, 'yemek', :YS, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :YS, 'pay_kurus', 1500), jsonb_build_object('user_id', :YU, 'pay_kurus', 1500))) as k1 \gset
select pg_temp.hata_bekle(format('update public.harcamalar set taslak = true where id = %L', :'k1'), '42501');
do $$ begin assert public.seyahat_net(current_setting('test.y_trip')::uuid, '73700000-0000-4000-8000-000000000001') = 1500, 'kesin harcama bakiyeye girer'; end $$;
-- Sürücü gerçek tutarı yazar ve kesinleştirir: paylar aynı üç kişiye yeniden eşit; bakiyeye girer.
select pg_temp.as_user(:YD);
update public.harcamalar set tl_kurus = 360000, tutar_kurus = 360000 where id = :'t1';
do $$ begin assert (select tl_kurus from public.harcamalar where id = current_setting('test.t1')::uuid) = 400001, 'sürücü de doğrudan düzenleyemez'; end $$;
select pg_temp.hata_bekle(format('select public.harcama_kesinlestir(%L, 0)', current_setting('test.t1')), '22023');
select public.harcama_kesinlestir(:'t1', 360000);
do $$
declare h uuid := current_setting('test.t1')::uuid; t uuid := current_setting('test.y_trip')::uuid;
begin
  assert (select not taslak and tl_kurus = 360000 and tutar_kurus = 360000 from public.harcamalar where id = h), 'kesinleşti';
  assert (select count(*) from public.harcama_paylari where harcama_id = h and pay_kurus = 120000) = 3, 'paylar yeniden eşit';
  assert public.seyahat_net(t, '73700000-0000-4000-8000-000000000003') = 240000, 'kesinleşince bakiyeye girer';
  assert exists (select 1 from public.changes where entity = 'harcamalar' and entity_id = h::text and field = 'taslak'), 'kesinleştirme akışa düşer';
end $$;
select pg_temp.hata_bekle(format('select public.harcama_kesinlestir(%L, 100)', current_setting('test.t1')), '22023');
-- Ö1: kesinleştirme "Son değişiklikler"den geri alınamaz (sürücü, ekleyen, sahip); tutar ve kesinlik yerinde kalır.
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and field = 'tl_kurus')), '22023');
select pg_temp.as_user(:YU);
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and field = 'tl_kurus')), '22023');
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and field = 'taslak')), '22023');
select pg_temp.as_user(:YS);
select pg_temp.hata_bekle(format('select public.degisikligi_geri_al(%s)',
  (select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and field = 'tl_kurus')), '22023');
do $$
declare h uuid := current_setting('test.t1')::uuid;
begin
  assert (select not taslak and tl_kurus = 360000 from public.harcamalar where id = h), 'Ö1: kesinleştirme geri alınmadı';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = h) = 360000, 'Ö1: paylar yerinde';
end $$;
-- Kesinleşen harcamanın sonraki düzenlemesi bugünkü kuralla (ekleyen ya da sahip) ve geri alınabilir.
select pg_temp.as_user(:YU);
update public.harcamalar set aciklama = 'Araba · dönüş dahil' where id = :'t1';
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.t1') and field = 'aciklama'));
do $$ begin assert (select aciklama from public.harcamalar where id = current_setting('test.t1')::uuid) = 'Araba · gidiş-dönüş', 'kesin harcamada geri al çalışır'; end $$;
-- Geri al: `taslak` sütunu gelmeden silinmiş harcamanın kaydında (`changes.old`) `taslak` anahtarı yok; silme geri alınınca
-- harcama kesin (`taslak = false`) olarak döner, NOT NULL'a takılmaz.
select set_config('test.k1', :'k1', false);
select pg_temp.as_user(:YS);
delete from public.harcamalar where id = :'k1';
reset role;
update public.changes set old = old - 'taslak'
  where entity = 'harcamalar' and entity_id = :'k1' and field is null and new is null;
do $$ begin
  assert (select count(*) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.k1')
          and field is null and new is null and not old ? 'taslak') = 1, 'eski kayıtta taslak anahtarı yok';
end $$;
set role authenticated;
select pg_temp.as_user(:YS);
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = :'k1' and field is null and new is null));
do $$ begin
  assert (select not taslak and tl_kurus = 3000 from public.harcamalar where id = current_setting('test.k1')::uuid), 'taslak anahtarsız silme geri alındı, kesin';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = current_setting('test.k1')::uuid) = 3000, 'paylar da döndü';
end $$;
select pg_temp.as_user(:YD);
-- Silme: taslağı ekleyen de sürücü de siler (sürücü ekleyen ya da sahip olmasa da).
select pg_temp.as_user(:YS);
select public.harcama_taslak_ekle(:'y_trip', 'Araba', 9000, :YD, array[:YS, :YD]::uuid[]) as t2 \gset
select public.harcama_taslak_ekle(:'y_trip', 'Araba', 9000, :YD, array[:YS, :YD]::uuid[]) as t3 \gset
select pg_temp.as_user(:YU);
delete from public.harcamalar where id = :'t2';
do $$ begin assert (select count(*) from public.harcamalar where taslak) = 2, 'üçüncü kişi taslağı silemez'; end $$;
select pg_temp.as_user(:YD);
delete from public.harcamalar where id = :'t2';
select pg_temp.as_user(:YS);
delete from public.harcamalar where id = :'t3';
do $$ begin assert not exists (select 1 from public.harcamalar where taslak), 'sürücü ve ekleyen siler'; end $$;
-- Yabancı anahtar boşalması (durak / ekleyen) taslakta engellenmez; seyahat silinince taslak da gider.
select public.harcama_taslak_ekle(:'y_trip', 'Araba', 9000, :YD, array[:YS, :YD]::uuid[]) as t4 \gset
reset role;
update public.harcamalar set stop_id = null, olusturan = null where id = :'t4';
set role authenticated;
-- #737 Parça 2 KK10: sohbetin "Nasıl gidelim?" kartını (tur 'yol') yalnız sunucu yazar: üye de dışarıdan biri de istemciden
-- ekleyemez (RLS). Başka oylar, oy taşıma ve geri alıp yeniden oylama ikinci kart düşürmez; silinen kart yerini korur.
select pg_temp.as_user(:YU);
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, metin) values (%L, %L, %L)', current_setting('test.y_trip'), 'yol', 'Nasıl gidelim?'), '42501');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, user_id, tur, metin) values (%L, %L, %L, %L)', current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002', 'yol', 'Sahte kart'), '42501');
insert into public.mesajlar (trip_id, tur, metin) values (:'y_trip', 'metin', 'Düz mesaj yine yazılır');
select pg_temp.as_user(:YN);
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, tur, metin) values (%L, %L, %L)', current_setting('test.y_trip'), 'yol', 'Nasıl gidelim?'), '42501');
select pg_temp.as_user(:YD);
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YD, 'otobus');
select pg_temp.as_user(:YU);
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YU, 'tren');
select pg_temp.as_user(:YS);
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YS, 'araba')
  on conflict (trip_id, user_id) do update set secenek = excluded.secenek, updated_at = now();
do $$ begin
  assert (select count(*) from public.mesajlar where trip_id = current_setting('test.y_trip')::uuid and tur = 'yol') = 1, 'KK10: kart bir kez';
end $$;
reset role;
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, user_id, tur, metin) values (%L, %L, %L, %L)', current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000003', 'yol', 'Nasıl gidelim?'), '23505');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, user_id, tur, metin) values (%L, %L, %L, %L)', current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000003', 'yol', '  '), '23514');
select pg_temp.hata_bekle(format('insert into public.mesajlar (trip_id, user_id, tur, metin, place_id) values (%L, %L, %L, %L, %L)', current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000003', 'yol', 'Nasıl gidelim?', 'ChIJaaaaaaaaaa'), '23514');
do $$ begin
  assert has_function_privilege('authenticated', 'public.yol_sohbet_karti()', 'execute') = false, 'KK10: kart fonksiyonu doğrudan çağrılamaz';
end $$;
set role authenticated;
select pg_temp.as_user(:YS);
update public.mesajlar set silindi_at = now() where trip_id = :'y_trip' and tur = 'yol';
select pg_temp.as_user(:YD);
delete from public.yol_oylari where user_id = :YD;
insert into public.yol_oylari (trip_id, user_id, secenek) values (:'y_trip', :YD, 'araba');
do $$ begin
  assert (select count(*) from public.mesajlar where trip_id = current_setting('test.y_trip')::uuid and tur = 'yol') = 1, 'KK10: silinen kart yeniden düşmez';
end $$;

-- ---------------------------------------------------------------- #788: yol tahmini ve şehir çifti kaydı
-- KK2: taslak ilk tahmini ve şehir çiftini yazar (kalkış açıklamadan, varış seyahatin şehri; çift yönsüz: kayıt
-- Eskişehir–İstanbul sırasında, kalkış İstanbul). Çift yoksa bağ
-- boş, taslak yine eklenir. KK3/KK6: kesinleşme ikisine dokunmaz. KK5: istemci yazamaz; BO sayısını yalnız yönetici okur.
select pg_temp.as_user(:YU);
select public.harcama_taslak_ekle(:'y_trip', 'Yol · İstanbul → Eskişehir', 300000, :YD, array[:YS, :YU, :YD]::uuid[]) as y788a \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol ·  İSTANBUL  → eskişehir', 300000, :YD, array[:YS, :YD]::uuid[]) as y788b \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol · İstanbul → Eskişehir', 300000, :YD, array[:YU, :YD]::uuid[]) as y788c \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol · Sinop → Eskişehir', 250000, :YD, array[:YS, :YD]::uuid[]) as y788d \gset
select set_config('test.y788a', :'y788a', false), set_config('test.y788b', :'y788b', false),
       set_config('test.y788c', :'y788c', false), set_config('test.y788d', :'y788d', false);
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul');
begin
  assert (select yol_cifti_id = ie and tahmin_kurus = 300000 and taslak from public.harcamalar where id = current_setting('test.y788a')::uuid),
    '#788 KK2: taslak çifti ve tahmini yazar';
  assert (select yol_cifti_id from public.harcamalar where id = current_setting('test.y788b')::uuid) = ie, '#788 KK2: büyük harf ve boşluk fark etmez';
  assert (select yol_cifti_id is null and tahmin_kurus = 250000 and taslak from public.harcamalar where id = current_setting('test.y788d')::uuid),
    '#788 KK2: çift yoksa bağ boş, taslak yine eklenir';
  assert (select yol_cifti_id is null and tahmin_kurus = 400001 and tl_kurus = 360000 and not taslak
          from public.harcamalar where id = current_setting('test.t1')::uuid), '#788: açıklamasında rota olmayan taslak (t1) bağsız, tahmin kaldı';
end $$;
-- KK5: istemci iki sütunu yazamaz (ekleme, kesin harcamada güncelleme); taslakta zaten düzenleme yok.
select pg_temp.hata_bekle(format('insert into public.harcamalar (trip_id, tutar_kurus, tl_kurus, odeyen_id, tahmin_kurus) values (%L, 100, 100, %L, 100)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002'), '42501');
select pg_temp.hata_bekle(format('insert into public.harcamalar (trip_id, tutar_kurus, tl_kurus, odeyen_id, yol_cifti_id) values (%L, 100, 100, %L, %L)',
  current_setting('test.y_trip'), '73700000-0000-4000-8000-000000000002', (select id from public.yol_ciftleri where sehir_b = 'istanbul' limit 1)), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set tahmin_kurus = 1 where id = %L', current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set yol_cifti_id = %L where id = %L',
  (select id from public.yol_ciftleri where sehir_b = 'istanbul' limit 1), current_setting('test.t1')), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set tahmin_kurus = 1 where id = %L', current_setting('test.y788a')), '42501');
-- KK3 / KK6: sürücü kesinleştirir; tahmin ve çift aynı kalır, tutar gerçek olur.
select pg_temp.as_user(:YD);
select public.harcama_kesinlestir(:'y788a', 330000);
select public.harcama_kesinlestir(:'y788b', 300000);
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul');
begin
  assert (select not taslak and tl_kurus = 330000 and tutar_kurus = 330000 and tahmin_kurus = 300000 and yol_cifti_id = ie
          from public.harcamalar where id = current_setting('test.y788a')::uuid), '#788 KK6: kesinleşince tahmin ve çift aynı';
  assert not exists (select 1 from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.y788a')
                     and field in ('tahmin_kurus', 'yol_cifti_id')), '#788 KK3: kesinleşme iki sütuna dokunmaz';
end $$;
select pg_temp.as_user(:YU);
select pg_temp.hata_bekle(format('update public.harcamalar set yol_cifti_id = null where id = %L', current_setting('test.y788a')), '42501');
select pg_temp.as_user(:YD);
-- KK5: BO sayısını üye (yönetici olmayan), üye olmayan, misafir ve oturumsuz okuyamaz.
select pg_temp.hata_bekle($$select * from public.yol_cifti_istatistikleri()$$, '42501');
select pg_temp.as_user(:YN);
select pg_temp.hata_bekle($$select * from public.yol_cifti_istatistikleri()$$, '42501');
select pg_temp.as_user(:YU, true);
select pg_temp.hata_bekle($$select * from public.yol_cifti_istatistikleri()$$, '42501');
reset role;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select * from public.yol_cifti_istatistikleri()$$, '42501');
reset role;
-- KK4: N < 3 ise ortancalar boş; yönetici okur. Üye olmadığı seyahatin harcamasını yine göremez (yalnız toplam).
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul'); r record;
begin
  select * into r from public.yol_cifti_istatistikleri() where yol_cifti_id = ie;
  assert r.kesinlesen = 2 and r.ortanca_gercek_kurus is null and r.ortanca_sapma_yuzde is null, '#788 KK4: N < 3 ise ortanca yok';
  assert (select count(*) from public.yol_cifti_istatistikleri()) = 1, '#788 KK4: taslak ve bağsız harcama sayılmaz';
  assert not exists (select 1 from public.harcamalar where id = current_setting('test.y788a')::uuid), '#788 KK5: yönetici harcamayı doğrudan göremez';
end $$;
select pg_temp.as_user(:YD);
select public.harcama_kesinlestir(:'y788c', 240000);
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul'); r record;
begin
  select * into r from public.yol_cifti_istatistikleri() where yol_cifti_id = ie;
  -- Gerçek: 240.000 / 300.000 / 330.000 → ortanca 300.000. #811 KK1: sapma işaretli, (gerçek − tahmin) / gerçek:
  -- −%25 / %0 / +%9,09 → ortanca %0 (mutlak olsaydı %9).
  assert r.kesinlesen = 3 and r.ortanca_gercek_kurus = 300000 and r.ortanca_sapma_yuzde = 0,
    format('#788 KK4 · #811 KK1: üç kesinleşmeyle ortancalar (%s, %s, %s)', r.kesinlesen, r.ortanca_gercek_kurus, r.ortanca_sapma_yuzde);
end $$;
-- #811 KK1: tahmin hep 300.000. Gerçek 400.000 eklenince (+%25) dört değer −%25 / %0 / +%9,09 / +%25 → ortanca +%5 (tahmin
-- düşük kaldı, artı). Sonra 200.000 ve 150.000 (−%50, −%100): altı değerin ortası (−%25 ile %0) → −%12,5 → −%13 (sıfırdan uzağa).
select pg_temp.as_user(:YU);
select public.harcama_taslak_ekle(:'y_trip', 'Yol · İstanbul → Eskişehir', 300000, :YD, array[:YU, :YD]::uuid[]) as y811a \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol · İstanbul → Eskişehir', 300000, :YD, array[:YU, :YD]::uuid[]) as y811b \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol · İstanbul → Eskişehir', 300000, :YD, array[:YU, :YD]::uuid[]) as y811c \gset
select pg_temp.as_user(:YD);
select public.harcama_kesinlestir(:'y811a', 400000);
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul'); r record;
begin
  select * into r from public.yol_cifti_istatistikleri() where yol_cifti_id = ie;
  assert r.kesinlesen = 4 and r.ortanca_sapma_yuzde = 5, format('#811 KK1: tahmin düşük kalınca artı (%s)', r.ortanca_sapma_yuzde);
end $$;
select pg_temp.as_user(:YD);
select public.harcama_kesinlestir(:'y811b', 200000);
select public.harcama_kesinlestir(:'y811c', 150000);
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul'); r record;
begin
  select * into r from public.yol_cifti_istatistikleri() where yol_cifti_id = ie;
  assert r.kesinlesen = 6 and r.ortanca_sapma_yuzde = -13, format('#811 KK1: tahmin yüksek kalınca eksi (%s)', r.ortanca_sapma_yuzde);
end $$;
-- #844 KK4: aşırı oran (gerçek 150.000–400.000 kuruş, tahmin 10^13 kuruş → ortanca sapma ≈ −3,3×10^9 %) integer'ı taşırıp RPC'yi düşürmez;
-- yüzde −2147483647'de kıstırılır. Satırlar geçici değiştirilir ve özel hata koduyla geri alınır (sonraki testler etkilenmez).
reset role;
do $$
declare ie uuid := (select id from public.yol_ciftleri where sehir_a = 'eskisehir' and sehir_b = 'istanbul'); r record;
begin
  begin
    -- Tahmin kesinleşmede değişmez (guard); yalnız bu blokta kapatılır, istisnayla birlikte geri alınır.
    alter table public.harcamalar disable trigger harcamalar_taslak_guard;
    update public.harcamalar set tahmin_kurus = 10000000000000
      where yol_cifti_id = ie and not taslak and kategori = 'ulasim';
    select * into r from public.yol_cifti_istatistikleri() where yol_cifti_id = ie;
    assert r.kesinlesen = 6 and r.ortanca_sapma_yuzde = -2147483647,
      format('#844 KK4: aşırı oranda sapma kıstırılır, RPC düşmez (%s)', r.ortanca_sapma_yuzde);
    raise exception 'geri al' using errcode = 'T8440';
  exception when sqlstate 'T8440' then null;
  end;
  assert (select count(*) from public.harcamalar where yol_cifti_id = ie and tahmin_kurus = 10000000000000) = 0,
    '#844 KK4: geçici değişiklik geri alındı';
end $$;
set role authenticated;
-- Çift silinince bağ boşalır (taslakta da; silme engellenmez). Silinen taslak geri alınırsa çift yoksa bağsız döner.
insert into public.yol_ciftleri (ad_a, ad_b) values ('Bolu', 'Eskişehir');
select pg_temp.as_user(:YU);
select public.harcama_taslak_ekle(:'y_trip', 'Yol · Bolu → Eskişehir', 120000, :YD, array[:YU, :YD]::uuid[]) as y788e \gset
select public.harcama_taslak_ekle(:'y_trip', 'Yol · Bolu → Eskişehir', 120000, :YD, array[:YU, :YD]::uuid[]) as y788f \gset
select set_config('test.y788e', :'y788e', false), set_config('test.y788f', :'y788f', false);
delete from public.harcamalar where id = :'y788f';
select pg_temp.as_email(:E, 'yonetici@example.com');
delete from public.yol_ciftleri where sehir_a = 'bolu';
reset role;
do $$ begin
  assert not exists (select 1 from public.yol_ciftleri where sehir_a = 'bolu'), '#788: yönetici bağlı taslağı olan çifti siler';
  assert (select taslak and yol_cifti_id is null and tahmin_kurus = 120000 from public.harcamalar where id = current_setting('test.y788e')::uuid),
    '#788: çift silinince bağ boşalır, tahmin kalır';
end $$;
set role authenticated;
select pg_temp.as_user(:YU);
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = :'y788f' and field is null and new is null));
do $$ begin
  assert (select taslak and yol_cifti_id is null and tahmin_kurus = 120000 from public.harcamalar where id = current_setting('test.y788f')::uuid),
    '#788: silinen taslak geri gelir; çift yoksa bağsız';
end $$;

-- #759 KK6: taslak yetkisi. Üye olmayan taslak ekleyemez ve kesinleştiremez; misafir (anonim) üye taslak ekleyemez;
-- sürücünün sildiği taslağı ekleyen geri alınca taslak olarak (bakiyeye girmeden) döner.
reset role;
\set YG '''73700000-0000-4000-8000-000000000005'''
insert into auth.users (id, is_anonymous) values (:YG, true);
set role authenticated;
select pg_temp.as_user(:YG, true);
select public.join_trip(:'y_token', 'Misafir');
do $$ begin
  assert public.is_member(current_setting('test.y_trip')::uuid) and public.is_anonymous(), 'ön koşul: YG misafir üye';
end $$;
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 9000, %L, array[%L]::uuid[])', current_setting('test.y_trip'),
  'Araba', '73700000-0000-4000-8000-000000000003', '73700000-0000-4000-8000-000000000003'), '42501');
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 9000, %L, array[%L]::uuid[])', current_setting('test.y_trip'),
  'Araba', '73700000-0000-4000-8000-000000000005', '73700000-0000-4000-8000-000000000005'), '42501');
select pg_temp.as_user(:YN);
select pg_temp.hata_bekle(format('select public.harcama_taslak_ekle(%L, %L, 9000, %L, array[%L]::uuid[])', current_setting('test.y_trip'),
  'Araba', '73700000-0000-4000-8000-000000000003', '73700000-0000-4000-8000-000000000003'), '42501');
select pg_temp.hata_bekle(format('select public.harcama_kesinlestir(%L, 9000)', current_setting('test.y788e')), '42501');
select pg_temp.as_user(:YD);
delete from public.harcamalar where id = :'y788e';
do $$ begin assert not exists (select 1 from public.harcamalar where id = current_setting('test.y788e')::uuid), 'KK6: sürücü taslağı sildi'; end $$;
select pg_temp.as_user(:YU);
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = :'y788e' and field is null and new is null));
do $$
declare h uuid := current_setting('test.y788e')::uuid; t uuid := current_setting('test.y_trip')::uuid;
begin
  assert (select taslak and tl_kurus = 120000 from public.harcamalar where id = h), 'KK6: silinen taslak geri alınır, taslak kalır';
  assert (select sum(pay_kurus) from public.harcama_paylari where harcama_id = h) = 120000, 'KK6: paylar da döner';
  assert not exists (select 1 from public.harcamalar where trip_id = t and taslak and olusturan in
    ('73700000-0000-4000-8000-000000000004', '73700000-0000-4000-8000-000000000005')), 'KK6: üye olmayan ve misafir taslak eklemedi';
end $$;
-- #759 KK5: kesinleştirme taslak satırını kilitleyerek okur (`for update`): eşzamanlı iki çağrıdan ikincisi ilkini bekler,
-- sonra satırı kesin görür ve 22023 alır; paylar iki kez yazılmaz. Eşzamanlılık tek psql oturumunda sınanamaz; tanım denetlenir.
do $$ begin
  assert pg_catalog.pg_get_functiondef('public.harcama_kesinlestir(uuid, bigint)'::regprocedure) ~* 'from public\.harcamalar where id = p_id for update', 'KK5: harcama_kesinlestir satırı kilitler';
end $$;

select pg_temp.as_user(:YS);
delete from public.trips where id = :'y_trip';
reset role;
do $$ begin assert not exists (select 1 from public.harcamalar where trip_id = current_setting('test.y_trip')::uuid), 'seyahatle taslak da silindi'; end $$;
delete from auth.users where id in (:YS, :YU, :YD, :YN, :YG);


-- #795 ölçüm: KK2 `yol_*` olay türleri (eski türler de geçer); KK3 meta yalnız { tur, kisi }; KK5 başka kullanıcı adına `yol_*`
-- yazılamaz; KK4 `yonetim_olcum_hunisi` yalnız yönetici, yalnız toplam (ilk plan kullanıcı başına bir kez).
reset role;
\set S795 '''79500000-0000-4000-8000-000000000001'''
\set D795 '''79500000-0000-4000-8000-000000000002'''
insert into auth.users (id, is_anonymous) values (:S795, false), (:D795, false);
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
create temp table once_795 as select public.yonetim_olcum_hunisi(7) as h7;
-- KK2 + KK3: kendi adına geçerli meta ile yazılır; eski tür de yazılır (kısıt silmeden yeniden kuruldu).
select pg_temp.as_user(:S795);
insert into public.olaylar (tur, hedef_id, meta) values
  ('yol_acildi', null, '{"tur": "araba", "kisi": 4}'),
  ('yol_acildi', null, '{"tur": "tren", "kisi": 1}'),
  ('yol_oy', null, '{"tur": "otobus", "kisi": 12}'),
  ('yol_taslak', null, '{"tur": "araba", "kisi": 3}'),
  ('ana_kur_ac', null, null);
-- KK5: başka kullanıcı adına `yol_*` yazılamaz (RLS).
select pg_temp.hata_bekle(format($$insert into public.olaylar (user_id, tur, meta) values (%L, 'yol_acildi', '{"tur": "araba", "kisi": 2}')$$, '79500000-0000-4000-8000-000000000002'), '42501');
select pg_temp.hata_bekle(format($$insert into public.olaylar (user_id, tur, meta) values (%L, 'yol_oy', '{"tur": "tren", "kisi": 2}')$$, '79500000-0000-4000-8000-000000000002'), '42501');
select pg_temp.hata_bekle(format($$insert into public.olaylar (user_id, tur, meta) values (%L, 'yol_taslak', '{"tur": "araba", "kisi": 2}')$$, '79500000-0000-4000-8000-000000000002'), '42501');
-- KK3: ad, tutar, şehir, konum ya da bozuk meta reddedilir.
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_oy', '{"tur": "araba", "kisi": 2, "sehir": "Bursa"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_taslak', '{"tur": "araba", "kisi": 2, "tutar": 240000}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "araba", "kisi": 2, "lat": 40.1, "lng": 29.0}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', null)$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "araba"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "yuru", "kisi": 2}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "araba", "kisi": "2"}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "araba", "kisi": 0}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '{"tur": "araba", "kisi": 2.5}')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_acildi', '[1]')$$, '23514');
select pg_temp.hata_bekle($$insert into public.olaylar (tur, meta) values ('yol_gizli', '{"tur": "araba", "kisi": 2}')$$, '23514');
-- KK4: ilk plan kullanıcı başına bir kez (S795'in ikinci planındaki 900 sn sayılmaz); 40 gün önceki yol olayı 7 güne girmez.
reset role;
insert into public.olaylar (user_id, tur, meta, created_at) values
  (:S795, 'plan_kuruldu', '{"sure_sn": 90, "ilk_acilistan_sn": 100}', now() - interval '2 days'),
  (:S795, 'plan_kuruldu', '{"sure_sn": 90, "ilk_acilistan_sn": 900}', now() - interval '1 hour'),
  (:D795, 'plan_kuruldu', '{"ilk_acilistan_sn": 400}', now() - interval '1 day'),
  (:D795, 'yol_oy', '{"tur": "ucak", "kisi": 2}', now() - interval '40 days');
grant select on once_795 to authenticated;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o once_795;
  h7 jsonb := public.yonetim_olcum_hunisi(7);
  fark jsonb;
begin
  select * into o from once_795;
  fark := jsonb_build_object(
    'n', (h7 #>> '{ilk_acilis,n}')::int - (o.h7 #>> '{ilk_acilis,n}')::int,
    'alti', (h7 #>> '{ilk_acilis,alti}')::int - (o.h7 #>> '{ilk_acilis,alti}')::int,
    'acildi', (h7 #>> '{yol,acildi}')::int - (o.h7 #>> '{yol,acildi}')::int,
    'oy', (h7 #>> '{yol,oy}')::int - (o.h7 #>> '{yol,oy}')::int,
    'taslak', (h7 #>> '{yol,taslak}')::int - (o.h7 #>> '{yol,taslak}')::int);
  assert fark = '{"n": 2, "alti": 1, "acildi": 2, "oy": 1, "taslak": 1}'::jsonb, format('#795 KK4: 7 gün farkı: %s', fark);
  assert (h7 #>> '{ilk_acilis,medyan_sn}')::int = 250, format('#795 KK4: ortanca (100 ve 400): %s', h7);
  assert (h7 #>> '{ilk_acilis,olay_var}')::boolean and (h7 #>> '{yol,olay_var}')::boolean, format('#795: olay var: %s', h7);
  assert (public.yonetim_olcum_hunisi(30) #>> '{yol,oy}')::int = (h7 #>> '{yol,oy}')::int, '#795: 40 gün önceki olay 30 güne de girmez';
  assert (public.yonetim_olcum_hunisi(1) #>> '{yol,acildi}')::int >= 2, '#795: Bugün dönemi çalışır';
  assert h7::text not like '%79500000%', '#795 KK4: kişi kimliği dönmez';
end $$;
select pg_temp.hata_bekle($$select public.yonetim_olcum_hunisi(14)$$, '22023');
-- KK4: normal kullanıcı ve girişsiz çağıramaz.
select pg_temp.as_user(:S795);
select pg_temp.hata_bekle($$select public.yonetim_olcum_hunisi(7)$$, '42501');
set role anon;
select pg_temp.hata_bekle($$select public.yonetim_olcum_hunisi(7)$$, '42501');
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.yonetim_olcum_hunisi(integer)', 'execute'), '#795 KK4: anon yetkisi yok';
end $$;
delete from public.olaylar where user_id in (:S795, :D795);
delete from auth.users where id in (:S795, :D795);


-- #803 hazır gezi paylaş linki: KK9 `hazir_paylasim_acildi` girişliye yazılır (eski türler de geçer), girişsiz (anon) olay
-- yazamaz, başka kullanıcı adına yazılamaz; KK4 girişsiz alıcı ekranı içerik tablolarını anon okur (taslak gezi görünmez);
-- "Haritada gör" hazır gezi başına günde 200 (`hazir_harita_izni`), sayaç tablosu istemciye kapalı.
reset role;
\set S803 '''80300000-0000-4000-8000-000000000001'''
\set D803 '''80300000-0000-4000-8000-000000000002'''
insert into auth.users (id, is_anonymous) values (:S803, false), (:D803, false);
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('80300000-0000-4000-8000-000000000a01', 'Paylaşımlı', 'paylasimli-803', 39.77, 30.52, true);
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('80300000-0000-4000-8000-000000000b01', '80300000-0000-4000-8000-000000000a01', 'Hazır gezi 803', 'hazir-gezi-803', true),
  ('80300000-0000-4000-8000-000000000b02', '80300000-0000-4000-8000-000000000a01', 'Taslak gezi 803', 'taslak-gezi-803', false);
insert into public.gezi_gunleri (id, gezi_id, sira) values
  ('80300000-0000-4000-8000-000000000c01', '80300000-0000-4000-8000-000000000b01', 1),
  ('80300000-0000-4000-8000-000000000c02', '80300000-0000-4000-8000-000000000b02', 1);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, kategori, lat, lng) values
  ('80300000-0000-4000-8000-000000000d01', '80300000-0000-4000-8000-000000000c01', 1, 'Durak bir', 'museum', 39.770, 30.520),
  ('80300000-0000-4000-8000-000000000d02', '80300000-0000-4000-8000-000000000c02', 1, 'Taslak durak', 'cafe', 39.771, 30.521);
-- KK9: girişli kişi kendi adına yazar; eski türler de geçer (kısıt silmeden yeniden kuruldu).
set role authenticated;
select pg_temp.as_user(:S803);
insert into public.olaylar (tur, hedef_id) values
  ('hazir_paylasim_acildi', '80300000-0000-4000-8000-000000000b01'),
  ('paylasim_acildi', null),
  ('gezi_goruntulendi', '80300000-0000-4000-8000-000000000b01'),
  ('ana_kur_ac', null);
insert into public.olaylar (tur, meta) values ('yol_oy', '{"tur": "araba", "kisi": 2}');
select pg_temp.hata_bekle(format($$insert into public.olaylar (user_id, tur, hedef_id) values (%L, 'hazir_paylasim_acildi', '80300000-0000-4000-8000-000000000b01')$$, '80300000-0000-4000-8000-000000000002'), '42501');
select pg_temp.hata_bekle($$insert into public.olaylar (tur) values ('hazir_paylasim_gizli')$$, '23514');
-- KK9: girişsiz açılışta olay yazılamaz (anon'un olaylar'a yetkisi yok).
set role anon;
select pg_temp.hata_bekle($$insert into public.olaylar (tur, hedef_id) values ('hazir_paylasim_acildi', '80300000-0000-4000-8000-000000000b01')$$, '42501');
-- KK4 · KK6: anon yayındaki gezinin gününü ve durağını okur; taslak gezi (ve günü, durağı) görünmez → "Bu link açılmıyor".
do $$
begin
  assert (select count(*) from public.geziler where slug = 'hazir-gezi-803') = 1, '#803 KK4: yayındaki gezi anon okunur';
  assert (select count(*) from public.gezi_duraklari d join public.gezi_gunleri g on g.id = d.gezi_gun_id
          where g.gezi_id = '80300000-0000-4000-8000-000000000b01') = 1, '#803 KK4: durak anon okunur';
  assert (select count(*) from public.geziler where slug = 'taslak-gezi-803') = 0, '#803 KK6: taslak gezi anon görünmez';
  assert (select count(*) from public.gezi_duraklari where gezi_gun_id = '80300000-0000-4000-8000-000000000c02') = 0, '#803 KK6: taslak durak görünmez';
end $$;
-- Harita izni: yayındaki gezide verilir; taslak ve bilinmeyen slug'da verilmez; sayaç istemciye kapalı.
do $$
begin
  assert public.hazir_harita_izni('hazir-gezi-803'), '#803: yayındaki hazır gezide harita izni';
  assert not public.hazir_harita_izni('taslak-gezi-803'), '#803: taslak gezide harita yok';
  assert not public.hazir_harita_izni('yok-803'), '#803: bilinmeyen slug''da harita yok';
end $$;
select pg_temp.hata_bekle($$select * from public.hazir_harita_sayaci$$, '42501');
select pg_temp.hata_bekle($$insert into public.hazir_harita_sayaci (gezi_id, sayi) values ('80300000-0000-4000-8000-000000000b01', 0)$$, '42501');
set role authenticated;
select pg_temp.as_user(:S803);
select pg_temp.hata_bekle($$select * from public.hazir_harita_sayaci$$, '42501');
select pg_temp.hata_bekle($$update public.hazir_harita_sayaci set sayi = 0$$, '42501');
-- Günde 200: 200. yükleme izinli, 201. izinsiz; ertesi gün sayaç sıfırlanır.
reset role;
update public.hazir_harita_sayaci set gun = current_date, sayi = 199 where gezi_id = '80300000-0000-4000-8000-000000000b01';
set role anon;
do $$
begin
  assert public.hazir_harita_izni('hazir-gezi-803'), '#803: 200. harita yüklemesi izinli';
  assert not public.hazir_harita_izni('hazir-gezi-803'), '#803: 201. harita yüklemesi izinsiz';
  assert not public.hazir_harita_izni('hazir-gezi-803'), '#803: 202. harita yüklemesi de izinsiz';
end $$;
reset role;
-- #809 KK5: sınır dolunca reddedilen istekler sayacı artırmaz (200'de kalır).
do $$ begin
  assert (select sayi from public.hazir_harita_sayaci where gezi_id = '80300000-0000-4000-8000-000000000b01') = 200, '#809 KK5: sınırda sayaç 200''de kalır';
end $$;
-- #809 KK5: yayın anı gelmemiş gezide ve şehri yayında olmayan gezide harita izni yok; sayaç satırı da açılmaz.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('80300000-0000-4000-8000-000000000a02', 'Kapalı şehir', 'kapali-sehir-809', 39.0, 30.0, false);
insert into public.geziler (id, sehir_id, baslik, slug, yayin, yayin_at) values
  ('80300000-0000-4000-8000-000000000b03', '80300000-0000-4000-8000-000000000a01', 'İleri tarihli 809', 'ileri-tarihli-809', true, now() + interval '1 day'),
  ('80300000-0000-4000-8000-000000000b04', '80300000-0000-4000-8000-000000000a02', 'Kapalı şehirde 809', 'kapali-sehirde-809', true, null);
set role anon;
do $$
begin
  assert not public.hazir_harita_izni('ileri-tarihli-809'), '#809 KK5: yayın anı gelmemiş gezide harita yok';
  assert not public.hazir_harita_izni('kapali-sehirde-809'), '#809 KK5: şehri yayında olmayan gezide harita yok';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.hazir_harita_sayaci where gezi_id in ('80300000-0000-4000-8000-000000000b03', '80300000-0000-4000-8000-000000000b04')) = 0, '#809 KK5: izinsiz gezide sayaç yok';
end $$;
update public.hazir_harita_sayaci set gun = current_date - 1 where gezi_id = '80300000-0000-4000-8000-000000000b01';
set role anon;
do $$ begin assert public.hazir_harita_izni('hazir-gezi-803'), '#803: ertesi gün sayaç sıfırlanır'; end $$;
reset role;
do $$ begin
  assert (select sayi from public.hazir_harita_sayaci where gezi_id = '80300000-0000-4000-8000-000000000b01') = 1, '#803: yeni günde sayaç 1';
end $$;
-- #808 KK4: hazır gezi linkinin önizleme özeti (`hazir_onizleme`). Anon çağırır, yazmaz; yalnız yayındaki gezi. Taslak,
-- yayın anı gelmemiş, şehri yayında olmayan, bilinmeyen ya da biçim dışı slug null (başlık sızmaz).
update public.sehirler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/P808.jpg/1280px-P808.jpg',
       kapak_atif = '{"yazar": "Ali Veli", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:P808.jpg"}'
 where id = '80300000-0000-4000-8000-000000000a01';
update public.geziler set amaclar = array['lezzet', 'doga'] where id = '80300000-0000-4000-8000-000000000b01';
update public.geziler set amaclar = array['gece'] where id = '80300000-0000-4000-8000-000000000b02';
insert into public.gezi_gunleri (id, gezi_id, sira) values ('80300000-0000-4000-8000-000000000c03', '80300000-0000-4000-8000-000000000b01', 2);
insert into public.gezi_duraklari (id, gezi_gun_id, sira, ad, kategori, lat, lng) values
  ('80300000-0000-4000-8000-000000000d03', '80300000-0000-4000-8000-000000000c03', 1, 'Durak iki', 'park', 39.772, 30.522),
  ('80300000-0000-4000-8000-000000000d04', '80300000-0000-4000-8000-000000000c03', 2, 'Durak üç', 'cafe', 39.773, 30.523);
set role anon;
do $$
declare
  o jsonb := public.hazir_onizleme('hazir-gezi-803');
  m text := o::text;
begin
  assert o ->> 'baslik' = 'Hazır gezi 803' and o ->> 'sehir' = 'Paylaşımlı', '#808 KK2: gezinin başlığı ve şehri: ' || m;
  assert (o ->> 'gun_sayisi')::int = 2 and (o ->> 'durak_sayisi')::int = 3, '#808 KK2: gün ve durak sayısı: ' || m;
  assert o ->> 'kapak_url' like 'https://upload.wikimedia.org/%P808%' and o #>> '{kapak_atif,lisans}' = 'CC0', '#808 KK3: şehrin editör kapağı ve atfı: ' || m;
  -- #816 KK2: atıftan yalnız yazar, lisans ve kaynak_url döner.
  assert (select array_agg(k order by k) from jsonb_object_keys(o -> 'kapak_atif') k) = array['kaynak_url', 'lisans', 'yazar']
     and o #>> '{kapak_atif,yazar}' = 'Ali Veli' and o #>> '{kapak_atif,kaynak_url}' = 'https://commons.wikimedia.org/wiki/File:P808.jpg',
    '#816 KK2: atıf alanları yazar/lisans/kaynak_url: ' || m;
  assert o ->> 'amac' = 'lezzet', '#808 KK3: gezinin ilk amacı: ' || m;
  assert (select array_agg(k order by k) from jsonb_object_keys(o) k)
    = array['amac', 'baslik', 'durak_sayisi', 'gun_sayisi', 'kapak_atif', 'kapak_url', 'sehir'], '#808 KK4: yalnız önizleme alanları: ' || m;
  assert position('Durak bir' in m) = 0 and position('39.77' in m) = 0 and position('80300000' in m) = 0 and position('Taslak' in m) = 0,
    '#808 KK4: durak adı, konum, kimlik ve taslak dönmez: ' || m;
  assert public.hazir_onizleme('taslak-gezi-803') is null, '#808 KK4: taslak gezinin başlığı sızmaz';
  -- #816 KK1: invoker; anon'un okuduğu tablolarda RLS taslağı kendisi süzer (gezi, günü, durağı görünmez).
  assert (select count(*) from public.geziler where slug = 'taslak-gezi-803') = 0, '#816 KK1: RLS taslak geziyi süzer';
  assert (select count(*) from public.gezi_gunleri where gezi_id = '80300000-0000-4000-8000-000000000b02') = 0
     and (select count(*) from public.gezi_duraklari k join public.gezi_gunleri d on d.id = k.gezi_gun_id where d.gezi_id = '80300000-0000-4000-8000-000000000b02') = 0,
    '#816 KK1: RLS taslağın gün ve duraklarını süzer';
  assert public.hazir_onizleme('yok-808') is null and public.hazir_onizleme('_slug') is null and public.hazir_onizleme('Hazir-Gezi-803') is null
     and public.hazir_onizleme('x') is null and public.hazir_onizleme(null) is null, '#808 KK4: bilinmeyen ya da biçim dışı slug null';
end $$;
reset role;
-- Yayın anı gelmemiş gezi ve yayında olmayan şehir: null.
update public.geziler set yayin_at = now() + interval '1 day' where id = '80300000-0000-4000-8000-000000000b01';
set role anon;
do $$ begin
  assert public.hazir_onizleme('hazir-gezi-803') is null, '#808 KK4: yayın anı gelmemiş gezi null';
  assert (select count(*) from public.geziler where slug = 'hazir-gezi-803') = 0
     and (select count(*) from public.gezi_gunleri where gezi_id = '80300000-0000-4000-8000-000000000b01') = 0,
    '#816 KK1: RLS planlı geziyi ve günlerini süzer';
end $$;
reset role;
-- #816 KK1: ikinci katman. RLS'i atlayan çağıranda (süper kullanıcı) da `gezi_yayinda` planlı ve taslak geziyi null döndürür.
do $$ begin
  assert public.hazir_onizleme('hazir-gezi-803') is null and public.hazir_onizleme('taslak-gezi-803') is null,
    '#816 KK1: gezi_yayinda ikinci katman (planlı, taslak)';
end $$;
update public.geziler set yayin_at = null where id = '80300000-0000-4000-8000-000000000b01';
update public.sehirler set yayin = false where id = '80300000-0000-4000-8000-000000000a01';
set role anon;
do $$ begin
  assert public.hazir_onizleme('hazir-gezi-803') is null, '#808 KK4: şehri yayında olmayan gezi null';
  assert (select count(*) from public.geziler where slug = 'hazir-gezi-803') = 0
     and (select count(*) from public.sehirler where id = '80300000-0000-4000-8000-000000000a01') = 0,
    '#816 KK1: RLS şehri kapalı geziyi ve şehri süzer';
end $$;
reset role;
do $$ begin assert public.hazir_onizleme('hazir-gezi-803') is null, '#816 KK1: gezi_yayinda ikinci katman (şehri kapalı)'; end $$;
update public.sehirler set yayin = true, kapak_url = null, kapak_atif = null where id = '80300000-0000-4000-8000-000000000a01';
update public.geziler set amaclar = '{}' where id = '80300000-0000-4000-8000-000000000b01';
-- Girişli kullanıcı da aynı özeti alır; kapak ve amaç yoksa null (worker `amac-yok.png`).
set role authenticated;
select pg_temp.as_user(:S803);
do $$
declare o jsonb := public.hazir_onizleme('hazir-gezi-803');
begin
  assert o -> 'kapak_url' = 'null'::jsonb and o -> 'kapak_atif' = 'null'::jsonb and o -> 'amac' = 'null'::jsonb, '#808 KK3: kapaksız ve amaçsız: ' || o::text;
  assert public.hazir_onizleme('taslak-gezi-803') is null, '#808 KK4: girişliye de taslak null';
  -- #826 KK1: girişli, yönetici olmayan kullanıcı taslak slug'la null alır; RLS taslağı ona da süzer.
  assert not public.is_admin(), '#826 KK1: ön koşul: kullanıcı yönetici değil';
  assert public.hazir_onizleme('taslak-gezi-803') is null
     and (select count(*) from public.geziler where slug = 'taslak-gezi-803') = 0, '#826 KK1: yönetici olmayan girişliye taslak null';
end $$;
reset role;
do $$ begin
  assert has_function_privilege('anon', 'public.hazir_onizleme(text)', 'execute'), '#808 KK4: anon çağırır';
  assert has_function_privilege('authenticated', 'public.hazir_onizleme(text)', 'execute'), '#826 KK2: girişli kullanıcı çağırır';
  assert (select provolatile = 's' from pg_proc where oid = 'public.hazir_onizleme(text)'::regprocedure), '#808 KK4: stable (yazmaz, sayaç yok)';
  assert (select not prosecdef from pg_proc where oid = 'public.hazir_onizleme(text)'::regprocedure), '#816 KK1: security invoker (RLS çağıranın yetkisiyle)';
  assert not has_function_privilege('public', 'public.hazir_onizleme(text)', 'execute'), '#808 KK4: public çağıramaz';
  assert (select proconfig from pg_proc where oid = 'public.hazir_onizleme(text)'::regprocedure) = array['search_path=""'], '#808 KK4: search_path boş';
end $$;
delete from public.olaylar where user_id in (:S803, :D803);
delete from public.geziler where id in ('80300000-0000-4000-8000-000000000b01', '80300000-0000-4000-8000-000000000b02', '80300000-0000-4000-8000-000000000b03', '80300000-0000-4000-8000-000000000b04');
delete from public.sehirler where id in ('80300000-0000-4000-8000-000000000a01', '80300000-0000-4000-8000-000000000a02');
delete from auth.users where id in (:S803, :D803);

-- ── #800 Çanta v20 Parça 1: eşya listesi, kategoriler, gezinin türü, çanta maddeleri (KK1, KK2)
reset role;
\set C1 '''80000000-0000-4000-8000-000000000001'''
\set C2 '''80000000-0000-4000-8000-000000000002'''
\set C3 '''80000000-0000-4000-8000-000000000003'''
insert into auth.users (id, is_anonymous) values (:C1, false), (:C2, false), (:C3, false);
insert into public.profiles (id, name, username) values (:C1, 'Ece', 'ece800'), (:C2, 'Mert', 'mert800'), (:C3, 'Dis', 'dis800');
set role authenticated;
select pg_temp.as_user(:C1);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:C1, 'ChIJ-kazdaglari', 'Kazdağları', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
select pg_temp.as_user(:C3);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:C3, 'ChIJ-baska', 'Başka', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
reset role;
select id as canta_trip, invite_token as canta_token from public.trips where owner_id = :C1 \gset
select id as baska_trip from public.trips where owner_id = :C3 \gset
select set_config('test.canta_trip', :'canta_trip', false);
set role authenticated;
select pg_temp.as_user(:C2);
select public.join_trip(:'canta_token', 'Mert');

-- KK2: başlangıç listesi bir kez yüklenir; ikinci çağrı (ikinci cihaz) bir şey eklemez; sıra korunur.
select pg_temp.as_user(:C1);
do $$
declare
  liste jsonb := '[{"ad": "Telefon şarj aleti", "kategori": "elektronik", "etiketler": []},
                   {"ad": "Powerbank", "kategori": "elektronik", "etiketler": []},
                   {"ad": "Uyku tulumu", "kategori": "kamp_ekipmani", "etiketler": ["kamp"]},
                   {"ad": "Termos", "kategori": "kamp_ekipmani", "etiketler": ["kamp", "araba"]}]';
begin
  assert public.esya_listesi_baslat(liste) = 4, '#800 KK2: ilk çağrı 4 eşya ekler';
  assert public.esya_listesi_baslat(liste) = 0, '#800 KK2: ikinci çağrı eklemez (çiftlenmez)';
  assert (select count(*) from public.esyalar) = 4, '#800 KK2: 4 eşya';
  assert (select array_agg(ad order by created_at) from public.esyalar) = array['Telefon şarj aleti', 'Powerbank', 'Uyku tulumu', 'Termos'],
    '#800 KK2: sıra korunur';
  assert (select etiketler from public.esyalar where ad = 'Termos') = array['kamp', 'araba'], '#800 KK2: etiketler';
  -- Kullanıcı hepsini silse de liste yeniden yüklenmez.
  delete from public.esyalar where user_id = auth.uid();
  assert public.esya_listesi_baslat(liste) = 0, '#800 KK2: silinen başlangıç listesi geri gelmez';
end $$;
select pg_temp.hata_bekle($$select public.esya_listesi_baslat('{"ad": "x"}')$$, '22023');
-- Bilinmeyen kategori ya da etiket reddedilir (işlem geri alınır, başlangıç işareti de yazılmaz).
select pg_temp.as_user(:C3);
select pg_temp.hata_bekle($$select public.esya_listesi_baslat('[{"ad": "x", "kategori": "deniz", "etiketler": []}]')$$, '23514');
select pg_temp.hata_bekle($$select public.esya_listesi_baslat('[{"ad": "x", "kategori": "plaj", "etiketler": ["uzay"]}]')$$, '23514');
do $$ begin
  assert public.esya_listesi_baslat('[{"ad": "Şnorkel", "kategori": "plaj", "etiketler": ["deniz"]}]') = 1, '#800 KK2: hatalı denemeden sonra yüklenir';
end $$;
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.esya_listesi_baslat(jsonb)', 'execute'), '#800: anon başlatamaz';
  assert not has_table_privilege('anon', 'public.esyalar', 'select'), '#800: anon eşya okuyamaz';
  assert not has_table_privilege('anon', 'public.canta_maddeleri', 'select'), '#800: anon madde okuyamaz';
  assert not has_table_privilege('authenticated', 'public.esya_listesi_baslangic', 'insert'), '#800: başlangıç işareti doğrudan yazılmaz';
end $$;
set role authenticated;

-- KK1: eşya ve kategori yalnız sahibine görünür ve yazılır.
select pg_temp.as_user(:C1);
insert into public.esya_kategorileri (ad) values ('Fotoğraf');
select pg_temp.hata_bekle($$insert into public.esya_kategorileri (ad) values ('fotoğraf')$$, '23505');
insert into public.esyalar (ad, kategori, etiketler) values ('Mayo', 'kiyafet', '{deniz,kaplica}');
insert into public.esyalar (ad, kategori_id) select 'Tripod', id from public.esya_kategorileri where ad = 'Fotoğraf';
select pg_temp.hata_bekle($$insert into public.esyalar (ad, kategori) values ('x', null)$$, '23514');
select pg_temp.hata_bekle($$insert into public.esyalar (ad, kategori, etiketler) values ('x', 'kiyafet', '{gece}')$$, '23514');
select pg_temp.hata_bekle(format($$insert into public.esyalar (ad, kategori, etiketler) values (%L, 'kiyafet', '{}')$$, repeat('a', 61)), '23514');
reset role;
select id as c1_kategori from public.esya_kategorileri where user_id = :C1 \gset
select id as c1_mayo from public.esyalar where user_id = :C1 and ad = 'Mayo' \gset
set role authenticated;
select pg_temp.as_user(:C2);
do $$ begin
  assert (select count(*) from public.esyalar) = 0, '#800 KK1: başkasının eşyası görünmez';
  assert (select count(*) from public.esya_kategorileri) = 0, '#800 KK1: başkasının kategorisi görünmez';
end $$;
select pg_temp.hata_bekle(format($$insert into public.esyalar (user_id, ad, kategori) values (%L, 'x', 'kiyafet')$$, :C1), '42501');
-- Başkasının kategorisi kullanılamaz.
select pg_temp.hata_bekle(format($$insert into public.esyalar (ad, kategori_id) values ('x', %L)$$, :'c1_kategori'), '23503');
do $$ declare n integer; begin
  update public.esyalar set ad = 'x' where ad = 'Mayo';
  get diagnostics n = row_count;
  assert n = 0, '#800 KK1: başkasının eşyası değiştirilemez';
  delete from public.esyalar where ad = 'Mayo';
  get diagnostics n = row_count;
  assert n = 0, '#800 KK1: başkasının eşyası silinemez';
end $$;

-- KK1/KK5: gezinin türü üyelerce okunur ve yazılır; bilinmeyen etiket reddedilir; dışarıdan biri yazamaz.
update public.trips set canta_turleri = '{kamp,araba}' where id = :'canta_trip';
select pg_temp.as_user(:C1);
do $$ begin
  assert (select canta_turleri from public.trips where id = current_setting('test.canta_trip')::uuid) = array['kamp', 'araba'], '#800 KK5: üye türü yazar, sahip okur';
  -- Tür seçimi grup geçmişine ve sohbete "seyahati değiştirdi" diye düşmez.
  assert not exists (select 1 from public.changes where entity = 'trips' and field = 'canta_turleri'),
    '#800: canta_turleri changes''e yazılmaz';
end $$;
-- Aynı güncellemede başka alan değişirse yalnız o alan yazılır.
update public.trips set canta_turleri = '{kamp}', name = 'Kazdağları hafta sonu' where id = :'canta_trip';
do $$ begin
  assert exists (select 1 from public.changes where entity = 'trips' and field = 'name' and trip_id = current_setting('test.canta_trip')::uuid), '#800: ad değişikliği yine yazılır';
  assert not exists (select 1 from public.changes where entity = 'trips' and field = 'canta_turleri'), '#800: canta_turleri yine yazılmaz';
end $$;
update public.trips set canta_turleri = '{kamp,araba}' where id = :'canta_trip';
select pg_temp.hata_bekle(format($$update public.trips set canta_turleri = '{gece}' where id = %L$$, :'canta_trip'), '23514');
select pg_temp.as_user(:C3);
do $$ declare n integer; begin
  update public.trips set canta_turleri = '{}' where id = current_setting('test.canta_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#800: üye olmayan türü değiştiremez';
end $$;

-- KK1: kişisel çanta maddesi yalnız sahibine görünür; üye bile okuyamaz, yazamaz.
select pg_temp.as_user(:C1);
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori, esya_id) values (:'canta_trip', :C1, 'Mayo', 'kiyafet', :'c1_mayo');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori_id) values (:'canta_trip', :C1, 'Tripod', :'c1_kategori');
update public.canta_maddeleri set cantada = true where ad = 'Mayo';
-- Ortak madde (Parça 2 şeması): sahipsiz; özel kategori olmaz.
insert into public.canta_maddeleri (trip_id, kapsam, ad) values (:'canta_trip', 'ortak', 'Çadır');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, kategori_id) values (%L, 'ortak', 'x', %L)$$, :'canta_trip', :'c1_kategori'), '23514');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, sahip_id, ad) values (%L, 'ortak', %L, 'x')$$, :'canta_trip', :C1), '23514');
-- Kişisel madde kategorisiz olmaz; üye olunmayan gezide yazılmaz.
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad) values (%L, %L, 'x')$$, :'canta_trip', :C1), '23514');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (%L, %L, 'x', 'plaj')$$, :'baska_trip', :C1), '42501');
select pg_temp.as_user(:C2);
do $$ begin
  assert (select count(*) from public.canta_maddeleri) = 1, '#800 KK1: üye yalnız ortak maddeyi görür';
  assert (select ad from public.canta_maddeleri) = 'Çadır', '#800 KK1: görünen ortak madde';
end $$;
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (%L, %L, 'x', 'plaj')$$, :'canta_trip', :C1), '42501');
-- Başkasının eşyasını kaynak gösteremez.
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori, esya_id) values (%L, %L, 'x', 'plaj', %L)$$, :'canta_trip', :C2, :'c1_mayo'), '23503');
do $$ declare n integer; begin
  update public.canta_maddeleri set cantada = false where ad = 'Mayo';
  get diagnostics n = row_count;
  assert n = 0, '#800 KK1: üye başkasının kişisel maddesini değiştiremez';
  delete from public.canta_maddeleri where ad in ('Mayo', 'Tripod');
  get diagnostics n = row_count;
  assert n = 0, '#800 KK1: üye başkasının kişisel maddesini silemez';
end $$;
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'canta_trip', :C2, 'Kafa lambası', 'kamp_ekipmani');
-- Ortak maddede "çantada" işaretini yalnız getiren koyar (Parça 2 şeması); getiren gezinin üyesi olmalı.
select pg_temp.hata_bekle($$update public.canta_maddeleri set cantada = true where ad = 'Çadır'$$, '42501');
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Çadır'$$, :C3), '23514');
-- Getiren değişince işaret kalkar: üstlenip aynı anda "çantada" demek işaret koymaz.
update public.canta_maddeleri set getiren_id = auth.uid(), cantada = true where ad = 'Çadır';
do $$ begin assert not (select cantada from public.canta_maddeleri where ad = 'Çadır'), '#800: getiren değişince çantada false'; end $$;
update public.canta_maddeleri set cantada = true where ad = 'Çadır';
do $$ begin assert (select cantada from public.canta_maddeleri where ad = 'Çadır'), '#800: getiren çantada işaretler'; end $$;
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set trip_id = %L where ad = 'Çadır'$$, :'baska_trip'), '42501');
-- Kapsam ve sahip güncellemeyle değişmez (kişisel ↔ ortak geçişi yeni satırla).
select pg_temp.hata_bekle($$update public.canta_maddeleri set kapsam = 'ortak', sahip_id = null where ad = 'Kafa lambası'$$, '42501');
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set kapsam = 'kisisel', sahip_id = %L, kategori = 'kamp_ekipmani', getiren_id = null where ad = 'Çadır'$$, :C2), '42501');
select pg_temp.as_user(:C1);
do $$ begin
  assert (select count(*) from public.canta_maddeleri) = 3, '#800 KK1: sahip kendi 2 maddesini ve ortak maddeyi görür, üyenin kişiselini görmez';
  assert (select cantada from public.canta_maddeleri where ad = 'Mayo'), '#800 KK6: çantada işareti';
end $$;
select pg_temp.hata_bekle($$update public.canta_maddeleri set cantada = false where ad = 'Çadır'$$, '42501');
select pg_temp.as_user(:C3);
do $$ begin assert (select count(*) from public.canta_maddeleri) = 0, '#800 KK1: üye olmayan madde görmez'; end $$;
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad) values (%L, 'ortak', 'x')$$, :'canta_trip'), '42501');
-- Sınır: kullanıcı başına en çok 50 kategori.
select pg_temp.as_user(:C2);
insert into public.esya_kategorileri (ad) select 'K' || g from generate_series(1, 50) g;
select pg_temp.hata_bekle($$insert into public.esya_kategorileri (ad) values ('K51')$$, '23514');
-- Profildeki eşya silinince çantadaki madde kalır, yalnız kaynağı boşalır.
select pg_temp.as_user(:C1);
delete from public.esyalar where ad = 'Mayo';
do $$ begin
  assert (select esya_id from public.canta_maddeleri where ad = 'Mayo') is null, '#800: kaynak boşalır, madde kalır';
end $$;
-- Hesap silinince (sahiplik devri + auth silme) eşya listesi, kategoriler ve kişisel maddeler gider; ortak madde kalır,
-- ekleyeni boşalır (koruma engellemez). Çanta grup geçmişine yazılmaz.
select prepare_account_deletion();
reset role;
delete from auth.users where id = :C1;
do $$ begin
  assert not exists (select 1 from public.esyalar where user_id = '80000000-0000-4000-8000-000000000001'), '#800: hesap silinince eşya listesi gider';
  assert not exists (select 1 from public.esya_kategorileri where user_id = '80000000-0000-4000-8000-000000000001'), '#800: hesap silinince kategoriler gider';
  assert not exists (select 1 from public.canta_maddeleri where sahip_id = '80000000-0000-4000-8000-000000000001'), '#800: hesap silinince kişisel maddeler gider';
  assert (select ekleyen from public.canta_maddeleri where ad = 'Çadır') is null, '#800: ortak madde kalır, ekleyen boşalır';
  assert (select getiren_id from public.canta_maddeleri where ad = 'Çadır') = '80000000-0000-4000-8000-000000000002', '#800: getiren kalır';
  assert (select count(*) from public.canta_maddeleri where sahip_id = '80000000-0000-4000-8000-000000000002') = 1, '#800: diğer üyenin kişiseli kalır';
  assert not exists (select 1 from public.changes where entity = 'canta_maddeleri'), '#800: çanta maddesi grup geçmişine yazılmaz';
end $$;
set role authenticated;
select pg_temp.as_user(:C2);
select prepare_account_deletion();
select pg_temp.as_user(:C3);
select prepare_account_deletion();
reset role;
delete from auth.users where id in (:C2, :C3);
do $$ begin
  assert not exists (select 1 from public.esya_kategorileri where user_id = '80000000-0000-4000-8000-000000000002'), '#800: hesap silinince kategoriler gider (2)';
  assert not exists (select 1 from public.esya_listesi_baslangic where user_id in ('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000003')), '#800: başlangıç işareti gider';
end $$;

-- ── #800 Çanta v20 Parça 2: ortak liste (KK7, KK8), başkasına ver (KK9), sohbet yok (KK10), ayrılan üye (KK+P2a, KK+P2b)
\set O1 '''80000000-0000-4000-8000-000000000011'''
\set O2 '''80000000-0000-4000-8000-000000000012'''
\set O3 '''80000000-0000-4000-8000-000000000013'''
\set O4 '''80000000-0000-4000-8000-000000000014'''
insert into auth.users (id, is_anonymous) values (:O1, false), (:O2, false), (:O3, false), (:O4, false);
insert into public.profiles (id, name, username) values (:O1, 'Ece', 'ece800o'), (:O2, 'Mert', 'mert800o'), (:O3, 'Ayse', 'ayse800o'), (:O4, 'Dis', 'dis800o');
set role authenticated;
select pg_temp.as_user(:O1);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:O1, 'ChIJ-kazdaglari', 'Kazdağları', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
select pg_temp.as_user(:O4);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:O4, 'ChIJ-baska', 'Başka', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
reset role;
select id as ortak_trip, invite_token as ortak_token from public.trips where owner_id = :O1 \gset
select id as ikinci_trip, invite_token as ikinci_token from public.trips where owner_id = :O4 \gset
select set_config('test.ortak_trip', :'ortak_trip', false);
set role authenticated;
select pg_temp.as_user(:O2);
select public.join_trip(:'ortak_token', 'Mert');
select pg_temp.as_user(:O3);
select public.join_trip(:'ortak_token', 'Ayşe');
select public.join_trip(:'ikinci_token', 'Ayşe');

-- KK7/KK8: her üye ortak listeye ekler ve kişi atar (kendini, başkasını ya da "Sonra"); "çantada"yı yalnız getiren değiştirir.
select pg_temp.as_user(:O2);
insert into public.canta_maddeleri (trip_id, kapsam, ad) values (:'ortak_trip', 'ortak', 'JBL hoparlör');
select pg_temp.as_user(:O3);
insert into public.canta_maddeleri (trip_id, kapsam, ad, getiren_id) values (:'ortak_trip', 'ortak', 'Kamp ocağı', :O2);
-- Ekleyen getiren değilse "çantada" diye ekleyemez; dışarıdan biri getiren olamaz.
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, getiren_id, cantada) values (%L, 'ortak', 'x', %L, true)$$, :'ortak_trip', :O2), '42501');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, getiren_id) values (%L, 'ortak', 'x', %L)$$, :'ortak_trip', :O4), '23514');
select pg_temp.hata_bekle($$update public.canta_maddeleri set cantada = true where ad = 'Kamp ocağı'$$, '42501');
-- "Ben getiririm": üstlenilmeyeni üstlenir.
update public.canta_maddeleri set getiren_id = auth.uid() where ad = 'JBL hoparlör';
select pg_temp.as_user(:O2);
update public.canta_maddeleri set cantada = true where ad = 'Kamp ocağı';
select pg_temp.hata_bekle($$update public.canta_maddeleri set cantada = true where ad = 'JBL hoparlör'$$, '42501');
do $$ begin
  assert (select cantada from public.canta_maddeleri where ad = 'Kamp ocağı'), '#800 KK7: getiren "Çantama koydum" der';
  assert (select getiren_id from public.canta_maddeleri where ad = 'JBL hoparlör') = '80000000-0000-4000-8000-000000000013', '#800 KK7: Ben getiririm';
end $$;
-- KK8: satıra dokunup devretmek ya da bırakmak her üyede; getiren değişince işaret kalkar.
select pg_temp.as_user(:O1);
update public.canta_maddeleri set getiren_id = '80000000-0000-4000-8000-000000000011' where ad = 'Kamp ocağı';
do $$ begin
  assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') = '80000000-0000-4000-8000-000000000011', '#800 KK8: devir';
  assert not (select cantada from public.canta_maddeleri where ad = 'Kamp ocağı'), '#800 KK8: devirde çantada false';
end $$;
update public.canta_maddeleri set getiren_id = null where ad = 'Kamp ocağı';
do $$ begin assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') is null, '#800 KK8: bırak (Sonra)'; end $$;
-- #968 KK5: üstlenilmemişi her üye atar; başkasının üstlendiğini yalnız o kişi ya da gezi yöneticisi (sahip) değiştirir.
select pg_temp.as_user(:O3);
update public.canta_maddeleri set getiren_id = '80000000-0000-4000-8000-000000000012' where ad = 'Kamp ocağı';
do $$ begin assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') = '80000000-0000-4000-8000-000000000012', '#968 KK5: üstlenilmemişi üye atar'; end $$;
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Kamp ocağı'$$, :O3), '42501');
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Kamp ocağı'$$, :O1), '42501');
select pg_temp.hata_bekle($$update public.canta_maddeleri set getiren_id = null where ad = 'Kamp ocağı'$$, '42501');
-- Üye olmayana atama yine üyelik hatası (önce o denetlenir).
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Kamp ocağı'$$, :O4), '23514');
do $$ begin
  assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') = '80000000-0000-4000-8000-000000000012', '#968 KK5: başkasınınki yerinde kalır';
end $$;
-- Getireni değiştirmeyen güncelleme (ad) etkilenmez.
update public.canta_maddeleri set ad = 'Kamp ocağı ve tüp' where ad = 'Kamp ocağı';
update public.canta_maddeleri set ad = 'Kamp ocağı' where ad = 'Kamp ocağı ve tüp';
-- Getiren kendisi devreder ("Ayşe'ye verildi"); alan da geri verebilir.
update public.canta_maddeleri set getiren_id = '80000000-0000-4000-8000-000000000012' where ad = 'JBL hoparlör';
select pg_temp.as_user(:O2);
update public.canta_maddeleri set getiren_id = '80000000-0000-4000-8000-000000000013' where ad = 'JBL hoparlör';
do $$ begin assert (select getiren_id from public.canta_maddeleri where ad = 'JBL hoparlör') = '80000000-0000-4000-8000-000000000013', '#968 KK5: getiren devreder'; end $$;
select pg_temp.hata_bekle($$update public.canta_maddeleri set getiren_id = null where ad = 'JBL hoparlör'$$, '42501');
-- Gezi yöneticisi başkasının üstlendiğini bırakır.
select pg_temp.as_user(:O1);
update public.canta_maddeleri set getiren_id = null where ad = 'Kamp ocağı';
do $$ begin assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') is null, '#968 KK5: yönetici değiştirir'; end $$;
-- #968 öz-inceleme 1: ortak eşya üstlenmiş üyeyi yönetim panelinden silen admin (gezinin sahibi değil) engellenmez; eşya
-- "Üstlenilmedi"ye döner, silme tamamlanır.
reset role;
\set O5 '''80000000-0000-4000-8000-000000000015'''
insert into auth.users (id, is_anonymous) values (:O5, false);
insert into public.profiles (id, name, username) values (:O5, 'Selin', 'selin968o');
set role authenticated;
select pg_temp.as_user(:O5);
select public.join_trip(:'ortak_token', 'Selin');
update public.canta_maddeleri set getiren_id = auth.uid() where ad = 'Kamp ocağı';
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin assert public.is_admin() and not public.is_owner(current_setting('test.ortak_trip')::uuid), '#968: admin gezinin sahibi değil'; end $$;
select public.yonetim_hesap_sil(:O5);
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '80000000-0000-4000-8000-000000000015'), '#968: admin hesabı sildi';
  assert (select getiren_id is null from public.canta_maddeleri where ad = 'Kamp ocağı'), '#968: silinenin üstlendiği eşya Üstlenilmedi''ye döner';
end $$;
-- Getiren gezide değilse (ör. veri tutarsızlığı) boşaltma her üyeye açık; yine de üyeye başkasınınkini vermek kapalı (yukarıda).
-- #993 KK3: istisnanın testi (20270114300000_canta_ustlenen_yetkisi.sql:28-29). Tutarsızlık yalnız üyelik denetimi kapalıyken kurulur.
alter table public.canta_maddeleri disable trigger canta_maddeleri_guard;
update public.canta_maddeleri set getiren_id = :O4 where ad = 'Kamp ocağı';
alter table public.canta_maddeleri enable trigger canta_maddeleri_guard;
do $$ begin
  assert not exists (select 1 from public.members where trip_id = current_setting('test.ortak_trip')::uuid and user_id = '80000000-0000-4000-8000-000000000014'),
    '#993 KK3: getiren gezide değil';
end $$;
set role authenticated;
select pg_temp.as_user(:O2);
do $$ begin
  assert not public.is_owner(current_setting('test.ortak_trip')::uuid), '#993 KK3: Mert yönetici değil';
  assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') = '80000000-0000-4000-8000-000000000014', '#993 KK3: getiren O4';
end $$;
-- Üye eşyayı kendine alamaz (yalnız boşaltma serbest), ama boşaltabilir.
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Kamp ocağı'$$, :O2), '42501');
update public.canta_maddeleri set getiren_id = null where ad = 'Kamp ocağı';
do $$ begin assert (select getiren_id from public.canta_maddeleri where ad = 'Kamp ocağı') is null, '#993 KK3: gezide olmayanın eşyasını her üye boşaltır'; end $$;

-- #993 KK4: başkasının üstlendiği ortak eşyayı yalnız getiren ya da gezi yöneticisi (sahip) siler; üstlenilmemişi her üye siler.
-- Silinemeyen satır hata vermez, RLS onu görmez (0 satır); uygulama Sil'i önceden "{kişi} getiriyor" bandına çevirir.
insert into public.canta_maddeleri (trip_id, kapsam, ad, getiren_id) values (:'ortak_trip', 'ortak', 'Termos 993', :O2), (:'ortak_trip', 'ortak', 'Hamak 993', :O2);
select pg_temp.as_user(:O3);
insert into public.canta_maddeleri (trip_id, kapsam, ad) values (:'ortak_trip', 'ortak', 'Kibrit 993');
do $$ declare n integer; begin
  delete from public.canta_maddeleri where ad in ('Termos 993', 'Hamak 993');
  get diagnostics n = row_count;
  assert n = 0, '#993 KK4: üye başkasının üstlendiğini silemez';
  assert (select count(*) from public.canta_maddeleri where ad in ('Termos 993', 'Hamak 993')) = 2, '#993 KK4: eşyalar yerinde';
end $$;
select pg_temp.as_user(:O2);
do $$ declare n integer; begin
  delete from public.canta_maddeleri where ad = 'Kibrit 993';
  get diagnostics n = row_count;
  assert n = 1, '#993 KK4: üstlenilmemişi her üye siler';
  delete from public.canta_maddeleri where ad = 'Termos 993';
  get diagnostics n = row_count;
  assert n = 1, '#993 KK4: getiren kendi üstlendiğini siler';
end $$;
select pg_temp.as_user(:O1);
do $$ declare n integer; begin
  delete from public.canta_maddeleri where ad = 'Hamak 993';
  get diagnostics n = row_count;
  assert n = 1, '#993 KK4: gezi yöneticisi başkasının üstlendiğini siler';
end $$;
-- Getiren artık gezide değilse (KK3'teki tutarsızlık) her üye siler: boşaltıp silmekle aynı sonuç.
insert into public.canta_maddeleri (trip_id, kapsam, ad) values (:'ortak_trip', 'ortak', 'Mangal 993');
reset role;
alter table public.canta_maddeleri disable trigger canta_maddeleri_guard;
update public.canta_maddeleri set getiren_id = :O4 where ad = 'Mangal 993';
alter table public.canta_maddeleri enable trigger canta_maddeleri_guard;
set role authenticated;
select pg_temp.as_user(:O3);
do $$ declare n integer; begin
  delete from public.canta_maddeleri where ad = 'Mangal 993';
  get diagnostics n = row_count;
  assert n = 1, '#993 KK4: gezide olmayanın üstlendiğini her üye siler';
end $$;
-- Kişisel madde bugünkü gibi: sahibi siler.
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ortak_trip', :O3, 'Tarak 993', 'kisisel_bakim');
do $$ declare n integer; begin
  delete from public.canta_maddeleri where ad = 'Tarak 993';
  get diagnostics n = row_count;
  assert n = 1, '#993 KK4: kişisel maddeyi sahibi siler';
end $$;
select pg_temp.as_user(:O1);

-- KK9: kişisel madde başkasına verilir → o kişi adına ortak satır, kişisel satır silinir; çantada işareti ve özel kategori düşer.
select pg_temp.as_user(:O2);
insert into public.esya_kategorileri (ad) values ('Mutfak');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ortak_trip', :O2, 'Kahve demliği', 'yiyecek');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori_id) select :'ortak_trip', :O2, 'Çaydanlık', id from public.esya_kategorileri where ad = 'Mutfak';
update public.canta_maddeleri set cantada = true where ad = 'Kahve demliği';
reset role;
select id as o2_kahve from public.canta_maddeleri where ad = 'Kahve demliği' \gset
select id as o2_caydanlik from public.canta_maddeleri where ad = 'Çaydanlık' \gset
set role authenticated;
-- Başkası (üye de olsa) benim kişisel maddemi veremez; kendime ya da üye olmayana verilemez (madde yerinde kalır).
select pg_temp.as_user(:O3);
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver(%L, %L)$$, :'o2_kahve', :O1), 'P0002');
select pg_temp.as_user(:O2);
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver(%L, %L)$$, :'o2_kahve', :O2), '22023');
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver(%L, %L)$$, :'o2_kahve', :O4), '23514');
do $$ begin
  assert (select count(*) from public.canta_maddeleri where ad = 'Kahve demliği' and kapsam = 'kisisel') = 1, '#800 KK9: hatada kişisel madde kalır';
  assert not exists (select 1 from public.canta_maddeleri where ad = 'Kahve demliği' and kapsam = 'ortak'), '#800 KK9: hatada ortak satır oluşmaz';
end $$;
do $$
declare
  yeni uuid;
begin
  yeni := public.canta_baskasina_ver((select id from public.canta_maddeleri where ad = 'Kahve demliği'), '80000000-0000-4000-8000-000000000013');
  assert not exists (select 1 from public.canta_maddeleri where kapsam = 'kisisel' and ad = 'Kahve demliği'), '#800 KK9: kişisel satır silinir';
  assert (select kapsam from public.canta_maddeleri where id = yeni) = 'ortak', '#800 KK9: ortak satır';
  assert (select getiren_id from public.canta_maddeleri where id = yeni) = '80000000-0000-4000-8000-000000000013', '#800 KK9: o kişi adına';
  assert not (select cantada from public.canta_maddeleri where id = yeni), '#800 KK9: yeni getiren henüz çantasına koymadı';
  assert (select kategori from public.canta_maddeleri where id = yeni) = 'yiyecek', '#800 KK9: öntanımlı kategori korunur';
  yeni := public.canta_baskasina_ver((select id from public.canta_maddeleri where ad = 'Çaydanlık'), '80000000-0000-4000-8000-000000000011');
  assert (select kategori is null and kategori_id is null from public.canta_maddeleri where id = yeni), '#800 KK9: özel kategori ortakta görünmez';
end $$;
-- Ortak madde getirene görünür ("Üstlendiğin ortak eşyalar"); işaretini o koyar.
select pg_temp.as_user(:O3);
update public.canta_maddeleri set cantada = true where ad = 'Kahve demliği';
do $$ begin
  assert (select cantada from public.canta_maddeleri where ad = 'Kahve demliği' and getiren_id = auth.uid()), '#800 KK9: alan kişi işaretler';
end $$;
-- Ortak madde fonksiyonla verilmez (yalnız kişisel; ortakta getiren güncellenir).
select pg_temp.as_user(:O2);
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver((select id from public.canta_maddeleri where ad = 'JBL hoparlör'), %L)$$, :O1), 'P0002');
reset role;
select id as o_jbl from public.canta_maddeleri where ad = 'JBL hoparlör' \gset
set role authenticated;
-- Dışarıdan biri fonksiyonla da başkasının maddesini veremez; ortak maddede getireni ve işareti değiştiremez.
select pg_temp.as_user(:O4);
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver(%L, %L)$$, :'o2_caydanlik', :O1), 'P0002');
select pg_temp.hata_bekle(format($$select public.canta_baskasina_ver(%L, %L)$$, :'o_jbl', :O1), 'P0002');
do $$ declare n integer; begin
  update public.canta_maddeleri set getiren_id = auth.uid() where trip_id = current_setting('test.ortak_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#800 KK7: üye olmayan getireni değiştiremez';
  update public.canta_maddeleri set cantada = false where trip_id = current_setting('test.ortak_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#800 KK7: üye olmayan çantada işaretini değiştiremez';
  delete from public.canta_maddeleri where trip_id = current_setting('test.ortak_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#800 KK7: üye olmayan ortak maddeyi silemez';
end $$;
reset role;
-- #806 KK+P2-9: yetkisiz canta_baskasina_ver çağrılarından sonra maddeler yerinde ve aynı getirenle kalır.
do $$ begin
  assert (select getiren_id from public.canta_maddeleri where ad = 'Çaydanlık' and kapsam = 'ortak') = '80000000-0000-4000-8000-000000000011',
    '#806 KK+P2-9: Çaydanlık yerinde kalır';
  assert (select getiren_id from public.canta_maddeleri where ad = 'JBL hoparlör' and kapsam = 'ortak') = '80000000-0000-4000-8000-000000000013',
    '#806 KK+P2-9: JBL hoparlör yerinde kalır';
end $$;
do $$ begin
  assert not has_function_privilege('anon', 'public.canta_baskasina_ver(uuid, uuid)', 'execute'), '#800 KK9: anon veremez';
  assert not has_function_privilege('authenticated', 'public.canta_uye_cikti()', 'execute'), '#800: tetikleyici fonksiyonu doğrudan çağrılmaz';
  assert not has_function_privilege('authenticated', 'public.canta_maddeleri_ustlenen_yetkisi()', 'execute'), '#968: tetikleyici fonksiyonu doğrudan çağrılmaz';
  -- KK10: ortak listeye ekleme ve atama grup geçmişine (dolayısıyla sohbete) düşmez.
  assert not exists (select 1 from public.changes where entity = 'canta_maddeleri'), '#800 KK10: çanta sohbete düşmez';
end $$;

-- KK+P2a / KK+P2b: üye ayrılınca o gezideki kişisel maddeleri silinir, üstlendiği ortak maddeler "Üstlenilmedi"ye döner.
set role authenticated;
select pg_temp.as_user(:O3);
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ortak_trip', :O3, 'Mayo', 'kiyafet'), (:'ortak_trip', :O3, 'Şnorkel', 'plaj');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ikinci_trip', :O3, 'Bere', 'kiyafet');
insert into public.canta_maddeleri (trip_id, kapsam, ad, getiren_id) values (:'ikinci_trip', 'ortak', 'Kızak', :O3);
select pg_temp.as_user(:O1);
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ortak_trip', :O1, 'Diş fırçası', 'kisisel_bakim');
select pg_temp.as_user(:O3);
delete from public.members where trip_id = :'ortak_trip' and user_id = auth.uid();
-- Ayrılan üye ortak listeyi artık göremez ve yazamaz.
do $$ declare n integer; begin
  assert (select count(*) from public.canta_maddeleri where trip_id = current_setting('test.ortak_trip')::uuid) = 0, '#800: ayrılan üye ortak listeyi görmez';
  update public.canta_maddeleri set getiren_id = auth.uid() where trip_id = current_setting('test.ortak_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#800: ayrılan üye ortak maddeyi üstlenemez';
end $$;
reset role;
do $$
declare
  g uuid := current_setting('test.ortak_trip')::uuid;
  ayse uuid := '80000000-0000-4000-8000-000000000013';
begin
  assert not exists (select 1 from public.canta_maddeleri where trip_id = g and sahip_id = ayse), '#800 KK+P2a: ayrılanın kişisel maddeleri silinir';
  assert not exists (select 1 from public.canta_maddeleri where trip_id = g and getiren_id = ayse), '#800 KK+P2b: ayrılanın getireni boşalır';
  assert (select getiren_id is null and not cantada from public.canta_maddeleri where trip_id = g and ad = 'Kahve demliği'),
    '#800 KK+P2b: madde Üstlenilmedi''ye döner, çantada işareti kalkar';
  assert (select getiren_id is null from public.canta_maddeleri where trip_id = g and ad = 'JBL hoparlör'), '#800 KK+P2b: ikinci madde de boşalır';
  assert exists (select 1 from public.canta_maddeleri where trip_id = g and ad = 'Diş fırçası'), '#800 KK+P2a: diğer üyenin kişiseli kalır';
  -- Başka gezideki maddeleri etkilenmez.
  assert exists (select 1 from public.canta_maddeleri where sahip_id = ayse and ad = 'Bere'), '#800 KK+P2a: başka gezideki kişisel madde kalır';
  assert (select getiren_id from public.canta_maddeleri where ad = 'Kızak') = ayse, '#800 KK+P2b: başka gezideki getiren kalır';
  assert not exists (select 1 from public.changes where entity = 'canta_maddeleri'), '#800 KK10: ayrılma temizliği geçmişe yazılmaz';
end $$;
-- Sahip bir üyeyi çıkarınca da aynısı olur.
set role authenticated;
select pg_temp.as_user(:O2);
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'ortak_trip', :O2, 'Powerbank', 'elektronik');
update public.canta_maddeleri set getiren_id = auth.uid() where ad = 'Kamp ocağı';
select pg_temp.as_user(:O1);
delete from public.members where trip_id = :'ortak_trip' and user_id = :O2;
reset role;
do $$
declare
  g uuid := current_setting('test.ortak_trip')::uuid;
  mert uuid := '80000000-0000-4000-8000-000000000012';
begin
  assert not exists (select 1 from public.canta_maddeleri where trip_id = g and sahip_id = mert), '#800 KK+P2a: çıkarılanın kişisel maddeleri silinir';
  assert (select getiren_id is null from public.canta_maddeleri where trip_id = g and ad = 'Kamp ocağı'), '#800 KK+P2b: çıkarılanın getireni boşalır';
  assert (select count(*) from public.canta_maddeleri where trip_id = g and kapsam = 'ortak') = 4, '#800: ortak maddeler kalır';
end $$;
-- Seyahat silinince tetikleyici engel olmaz; maddeler zincirle gider.
delete from public.trips where id = :'ortak_trip';
do $$ begin
  assert not exists (select 1 from public.canta_maddeleri where trip_id = current_setting('test.ortak_trip')::uuid), '#800: seyahat silinince maddeler gider';
end $$;
delete from public.trips where id = :'ikinci_trip';

-- ── #806 Çanta küçükleri: doldurma bayrağı (KK3), ekleyen kilidi (KK4), sınırlarda kilit (KK5, KK6), üyelikte satır kilidi
-- (KK+P2-7), ayrılan üye (KK+P2-9).
reset role;
\set K1 '''80600000-0000-4000-8000-000000000001'''
\set K2 '''80600000-0000-4000-8000-000000000002'''
\set K3 '''80600000-0000-4000-8000-000000000003'''
\set K4 '''80600000-0000-4000-8000-000000000004'''
insert into auth.users (id, is_anonymous) values (:K1, false), (:K2, false), (:K3, false), (:K4, false);
insert into public.profiles (id, name, username) values (:K1, 'Ece', 'ece806'), (:K2, 'Mert', 'mert806'), (:K3, 'Ayse', 'ayse806'), (:K4, 'Dis', 'dis806');
set role authenticated;
select pg_temp.as_user(:K1);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:K1, 'ChIJ-kazdaglari', 'Kazdağları', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
reset role;
select id as k_trip, invite_token as k_token from public.trips where owner_id = :K1 \gset
select set_config('test.k_trip', :'k_trip', false);
set role authenticated;
select pg_temp.as_user(:K2);
select public.join_trip(:'k_token', 'Mert');
select pg_temp.as_user(:K3);
select public.join_trip(:'k_token', 'Ayşe');

-- KK3: doldurma ekranı bayrağı yalnız kendi adıma ve üyesi olduğum gezide yazılır; yalnız ben görürüm; ikinci yazım çakışmaz.
select pg_temp.as_user(:K2);
insert into public.canta_doldurma (trip_id) values (:'k_trip');
insert into public.canta_doldurma (trip_id) values (:'k_trip') on conflict do nothing;
select pg_temp.hata_bekle(format($$insert into public.canta_doldurma (trip_id, user_id) values (%L, %L)$$, :'k_trip', :K1), '42501');
do $$ begin
  assert (select count(*) from public.canta_doldurma where trip_id = current_setting('test.k_trip')::uuid) = 1, '#806 KK3: bayrak bir kez yazılır';
end $$;
select pg_temp.hata_bekle(format($$delete from public.canta_doldurma where trip_id = %L$$, :'k_trip'), '42501');
select pg_temp.hata_bekle(format($$update public.canta_doldurma set created_at = now() where trip_id = %L$$, :'k_trip'), '42501');
select pg_temp.as_user(:K1);
do $$ begin
  assert (select count(*) from public.canta_doldurma) = 0, '#806 KK3: başkasının bayrağı görünmez';
end $$;
select pg_temp.as_user(:K4);
select pg_temp.hata_bekle(format($$insert into public.canta_doldurma (trip_id) values (%L)$$, :'k_trip'), '42501');
reset role;
do $$ begin
  assert not has_table_privilege('anon', 'public.canta_doldurma', 'select'), '#806 KK3: anon okuyamaz';
  assert not has_table_privilege('anon', 'public.canta_doldurma', 'insert'), '#806 KK3: anon yazamaz';
end $$;

-- KK4: ekleyen hiçbir üye tarafından boşaltılamaz ya da değiştirilemez (hesap silinince boşalması Parça 1 testinde).
set role authenticated;
select pg_temp.as_user(:K2);
insert into public.canta_maddeleri (trip_id, kapsam, ad) values (:'k_trip', 'ortak', 'Çadır');
select pg_temp.hata_bekle($$update public.canta_maddeleri set ekleyen = null where ad = 'Çadır'$$, '42501');
select pg_temp.as_user(:K1);
select pg_temp.hata_bekle($$update public.canta_maddeleri set ekleyen = null where ad = 'Çadır'$$, '42501');
select pg_temp.hata_bekle($$update public.canta_maddeleri set ekleyen = auth.uid() where ad = 'Çadır'$$, '42501');
do $$ begin
  assert (select ekleyen from public.canta_maddeleri where ad = 'Çadır') = '80600000-0000-4000-8000-000000000002', '#806 KK4: ekleyen yerinde';
end $$;

-- KK6: başkasının kimliğiyle ekleme (politika: ekleyen = auth.uid()).
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, ekleyen) values (%L, 'ortak', 'x', %L)$$, :'k_trip', :K2), '42501');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori, ekleyen) values (%L, %L, 'x', 'plaj', %L)$$, :'k_trip', :K1, :K2), '42501');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, ekleyen) values (%L, 'ortak', 'x', null)$$, :'k_trip'), '42501');

-- KK6: sayı sınırları — 301. eşya, 201. kişisel madde, 201. ortak madde.
select pg_temp.as_user(:K2);
insert into public.esyalar (ad, kategori) select 'Eşya ' || g, 'elektronik' from generate_series(1, 300) g;
select pg_temp.hata_bekle($$insert into public.esyalar (ad, kategori) values ('Eşya 301', 'elektronik')$$, '23514');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) select :'k_trip', :K2, 'Madde ' || g, 'kiyafet' from generate_series(1, 200) g;
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (%L, %L, 'Madde 201', 'kiyafet')$$, :'k_trip', :K2), '23514');
-- Ortak listede Çadır var: 199 daha ile 200.
insert into public.canta_maddeleri (trip_id, kapsam, ad) select :'k_trip', 'ortak', 'Ortak ' || g from generate_series(1, 199) g;
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad) values (%L, 'ortak', 'Ortak 201')$$, :'k_trip'), '23514');
-- Kişisel sınır kişi başına: başka üye kendi çantasına ekleyebilir.
select pg_temp.as_user(:K1);
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'k_trip', :K1, 'Mayo', 'kiyafet');
reset role;
do $$ begin
  assert (select count(*) from public.esyalar where user_id = '80600000-0000-4000-8000-000000000002') = 300, '#806 KK6: 300 eşya';
  assert (select count(*) from public.canta_maddeleri where sahip_id = '80600000-0000-4000-8000-000000000002') = 200, '#806 KK6: 200 kişisel';
  assert (select count(*) from public.canta_maddeleri where trip_id = current_setting('test.k_trip')::uuid and kapsam = 'ortak') = 200, '#806 KK6: 200 ortak';
  -- KK5: sayımdan önce danışma kilidi (eşzamanlı iki ekleme sırayla sayılır); KK+P2-7: getirenin üyeliği kilitlenerek okunur.
  assert (select prosrc like '%pg_advisory_xact_lock%' from pg_proc where oid = 'public.canta_siniri()'::regprocedure), '#806 KK5: danışma kilidi';
  assert (select prosrc like '%for key share%' from pg_proc where oid = 'public.canta_maddeleri_guard()'::regprocedure), '#806 KK+P2-7: üyelik kilidi';
end $$;

-- #822 KK5: yetkisiz eklemede sınır tetikleyicisi kilit almadan ve saymadan döner; liste dolu olsa da ret RLS'ten (42501, 23514
-- değil). K2'nin eşya, kişisel ve ortak listesi dolu; kategori listesi de sınıra (50) kadar doldurulur.
set role authenticated;
select pg_temp.as_user(:K2);
insert into public.esya_kategorileri (ad) select 'Kategori ' || g from generate_series(1, 50) g;
select pg_temp.as_user(:K1);
select pg_temp.hata_bekle(format($$insert into public.esyalar (user_id, ad, kategori) values (%L, 'x', 'elektronik')$$, :K2), '42501');
select pg_temp.hata_bekle(format($$insert into public.esya_kategorileri (user_id, ad) values (%L, 'x')$$, :K2), '42501');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (%L, %L, 'x', 'kiyafet')$$, :'k_trip', :K2), '42501');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad, ekleyen) values (%L, 'ortak', 'x', %L)$$, :'k_trip', :K2), '42501');
select pg_temp.as_user(:K4);
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad) values (%L, 'ortak', 'x')$$, :'k_trip'), '42501');
-- Üye olmayanın kendi kişisel maddesi: K4'ün bu gezide çantası olamaz (sınır dolu değil); yalnız RLS reddini sınar.
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (%L, %L, 'x', 'kiyafet')$$, :'k_trip', :K4), '42501');
-- Yetkili eklemede sınır yerinde.
select pg_temp.as_user(:K2);
select pg_temp.hata_bekle($$insert into public.esyalar (ad, kategori) values ('Eşya 301', 'elektronik')$$, '23514');
select pg_temp.hata_bekle($$insert into public.esya_kategorileri (ad) values ('Kategori 51')$$, '23514');
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad) values (%L, 'ortak', 'Ortak 201')$$, :'k_trip'), '23514');
reset role;
do $$ begin
  assert (select count(*) from public.esyalar where user_id = '80600000-0000-4000-8000-000000000002') = 300, '#822 KK5: K2 eşyaları 300';
  assert (select count(*) from public.esya_kategorileri where user_id = '80600000-0000-4000-8000-000000000002') = 50, '#822 KK5: K2 adına kategori eklenmedi (50)';
  assert (select count(*) from public.canta_maddeleri where trip_id = current_setting('test.k_trip')::uuid and kapsam = 'ortak') = 200, '#822 KK5: ortak 200';
end $$;

-- KK+P2-9: ayrılan üye ortak listeye ekleyemez (42501), ortak maddeyi silemez ve değiştiremez; kimse ona devredemez.
set role authenticated;
-- Sınır dolu olmasın (sınır tetikleyicisi RLS'ten önce çalışır): bir ortak madde silinir.
select pg_temp.as_user(:K2);
delete from public.canta_maddeleri where ad = 'Ortak 199';
select pg_temp.as_user(:K3);
delete from public.members where trip_id = :'k_trip' and user_id = auth.uid();
select pg_temp.hata_bekle(format($$insert into public.canta_maddeleri (trip_id, kapsam, ad) values (%L, 'ortak', 'Kızak')$$, :'k_trip'), '42501');
do $$ declare n integer; begin
  delete from public.canta_maddeleri where trip_id = current_setting('test.k_trip')::uuid;
  get diagnostics n = row_count;
  assert n = 0, '#806 KK+P2-9: ayrılan üye ortak maddeyi silemez';
end $$;
select pg_temp.as_user(:K1);
select pg_temp.hata_bekle(format($$update public.canta_maddeleri set getiren_id = %L where ad = 'Çadır'$$, :K3), '23514');
reset role;
do $$ begin
  assert exists (select 1 from public.canta_maddeleri where ad = 'Çadır' and trip_id = current_setting('test.k_trip')::uuid and getiren_id is null),
    '#806 KK+P2-9: Çadır yerinde, getireni yok';
end $$;
delete from public.trips where id = :'k_trip';
delete from auth.users where id in (:K1, :K2, :K3, :K4);
do $$ begin
  assert not exists (select 1 from public.canta_doldurma where trip_id = current_setting('test.k_trip')::uuid), '#806 KK3: seyahat silinince bayrak gider';
end $$;

-- ---------------------------------------------------------------- #882 KK2: kapak önerileri (yalnız admin; adaylar uygulamaya görünmez)
\set U882 '''88200000-0000-4000-8000-000000000001'''
insert into auth.users (id, is_anonymous) values (:U882, false);
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values
  ('88200000-0000-4000-8000-000000000011', 'Kapak Şehri', 'kapak-882', 39.7, 30.5, true);
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values
  ('88200000-0000-4000-8000-000000000021', '88200000-0000-4000-8000-000000000011', 'Kapak gezisi', 'kapak-882-gezi', true);
-- Hat (postgres) yazar; aynı dosya ikinci kez eklenmez.
do $$
declare
  c constant jsonb := '{"sira": 1, "yol": "gezi/kapak-882-gezi/0123456789abcdef01234567.webp", "kaynak": "commons",
    "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:K.jpg",
    "lisans": "CC BY-SA 4.0", "yazar": "Ayşe Y.", "atif": "Foto: Ayşe Y. · CC BY-SA 4.0"}';
  p constant jsonb := '{"sira": 2, "yol": "gezi/kapak-882-gezi/89abcdef0123456789abcdef.webp", "kaynak": "pexels",
    "kaynak_url": "https://images.pexels.com/photos/123/pexels-photo-123.jpeg", "sayfa_url": "https://www.pexels.com/photo/kale-123/",
    "lisans": "Pexels", "yazar": "Can D.", "atif": "Foto: Can D. · Pexels"}';
  r jsonb;
begin
  r := public.icerik_kapak_onerisi_yaz(jsonb_build_object('hedef', 'gezi', 'slug', 'kapak-882-gezi', 'oneriler', jsonb_build_array(c, p)));
  assert (r ->> 'eklenen')::int = 2, '#882 KK2: iki öneri eklenir ' || r::text;
  r := public.icerik_kapak_onerisi_yaz(jsonb_build_object('hedef', 'gezi', 'slug', 'kapak-882-gezi', 'oneriler', jsonb_build_array(c)));
  assert (r ->> 'eklenen')::int = 0 and (r ->> 'var_olan')::int = 1, '#882 KK2: aynı dosya ikinci kez eklenmez ' || r::text;
  r := public.icerik_kapak_onerisi_yaz(jsonb_build_object('hedef', 'sehir', 'slug', 'kapak-882', 'oneriler',
    jsonb_build_array(c || '{"yol": "sehir/kapak-882/0123456789abcdef01234567.webp"}')));
  assert (r ->> 'eklenen')::int = 1, '#882 KK2: şehir önerisi eklenir';
  assert (select count(*) from public.kapak_onerileri where durum = 'bekliyor' and (gezi_id is not null or sehir_id is not null)) >= 3, '#882: bekliyor';
end $$;
select pg_temp.hata_bekle($$select public.icerik_kapak_onerisi_yaz('{"hedef": "gezi", "slug": "yok-boyle", "oneriler": []}')$$, 'P0002');
select pg_temp.hata_bekle($$select public.icerik_kapak_onerisi_yaz('{"hedef": "yer", "slug": "kapak-882", "oneriler": []}')$$, '22023');
-- KK1/KK7: NC/ND lisans, Google adresi, kaynakla uyuşmayan lisans, iki hedef birden reddedilir (tablo kısıtı).
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'commons',
  'https://upload.wikimedia.org/x.jpg', 'https://commons.wikimedia.org/wiki/File:X.jpg', 'CC BY-NC 4.0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'commons',
  'https://upload.wikimedia.org/x.jpg', 'https://commons.wikimedia.org/wiki/File:X.jpg', 'CC BY-ND 4.0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'pexels',
  'https://lh3.googleusercontent.com/p/x', 'https://www.pexels.com/photo/x-1/', 'Pexels', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'pexels',
  'https://images.pexels.com/photos/1/a.jpg', 'https://www.pexels.com/photo/x-1/', 'CC BY 4.0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (gezi_id, sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000021', '88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'pexels',
  'https://images.pexels.com/photos/1/a.jpg', 'https://www.pexels.com/photo/x-1/', 'Pexels', 'Y', 'Foto: Y')$$, '23514');
insert into storage.objects (bucket_id, name) values ('kapak-aday', 'gezi/kapak-882-gezi/0123456789abcdef01234567.webp');
-- Anon: tabloyu hiç okuyamaz; kovayı göremez; fonksiyonları çağıramaz.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.kapak_onerileri$$, '42501');
select pg_temp.hata_bekle($$select public.kapak_onerisi_onayla(gen_random_uuid(), 'x')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_kapak_onerisi_yaz('{}')$$, '42501');
do $$ begin
  assert not exists (select 1 from storage.objects where bucket_id = 'kapak-aday'), '#882 KK2: anon aday kovasını görmez';
end $$;
reset role;
-- Sıradan hesap: hiçbir satır görünmez, yazamaz, onaylayamaz, kovayı görmez.
set role authenticated;
select pg_temp.as_user(:U882);
do $$ begin
  assert (select count(*) from public.kapak_onerileri) = 0, '#882 KK2: sıradan hesap öneri görmez';
  assert not exists (select 1 from storage.objects where bucket_id = 'kapak-aday'), '#882 KK2: sıradan hesap aday kovasını görmez';
end $$;
update public.kapak_onerileri set durum = 'onaylandi';
select pg_temp.hata_bekle($$insert into public.kapak_onerileri (sehir_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('88200000-0000-4000-8000-000000000011', 1, 'sehir/kapak-882/aaaaaaaaaaaaaaaaaaaaaaaa.webp', 'pexels',
  'https://images.pexels.com/photos/1/a.jpg', 'https://www.pexels.com/photo/x-1/', 'Pexels', 'Y', 'Foto: Y')$$, '42501');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri limit 1)), '42501');
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('kapak-aday', 'gezi/x/aaaaaaaaaaaaaaaaaaaaaaaa.webp')$$, '42501');
reset role;
do $$ begin
  assert (select count(*) from public.kapak_onerileri where durum = 'bekliyor') = 3, '#882 KK2: sıradan hesap durumu değiştiremez';
  assert (select kapak_url is null from public.geziler where slug = 'kapak-882-gezi'), '#882 KK3: sıradan hesap kapak yapamaz';
end $$;
-- Admin: görür, kovayı okur; yanlış adresle onaylanamaz; onaylayınca kapak + atıf yazılır, diğer bekleyen reddedilir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert (select count(*) from public.kapak_onerileri where durum = 'bekliyor') = 3, '#882 KK2: admin önerileri görür';
  assert exists (select 1 from storage.objects where bucket_id = 'kapak-aday'), '#882 KK2: admin aday kovasını okur';
end $$;
select pg_temp.hata_bekle($$select public.icerik_kapak_onerisi_yaz('{}')$$, '42501');
-- #891 KK6: admin de aday kovasına yazamaz, değiştiremez, silemez (yalnız hat, service_role).
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('kapak-aday', 'gezi/x/bbbbbbbbbbbbbbbbbbbbbbbb.webp')$$, '42501');
do $$ declare n integer; begin
  update storage.objects set name = 'gezi/x/cccccccccccccccccccccccc.webp' where bucket_id = 'kapak-aday';
  get diagnostics n = row_count;
  assert n = 0, '#891 KK6: admin aday kovasındaki dosyayı değiştiremez';
  delete from storage.objects where bucket_id = 'kapak-aday';
  get diagnostics n = row_count;
  assert n = 0, '#891 KK6: admin aday kovasından silemez';
end $$;
-- #891 KK5/KK6: adres projenin kendi alt alan adına sabit (JWT `iss`). `iss` yokken doğru biçimli adres de reddedilir.
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
-- #933 KK4: `iss` `set_config(..., false)` ile eklenir, yani işlem bitince düşmez, oturumda kalır. Sonraki testler
-- claim'leri `pg_temp.as_user` ile baştan kurar (yalnız `sub` ve `is_anonymous`); `iss` ilk `as_user` çağrısında silinir.
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"iss": "https://xwqeobelyeuzoxyuvauw.supabase.co/auth/v1"}')::text, false);
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://baska.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'http://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co.kotu.com/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/geziler/baska.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://kotu.ornek.com/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/x/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), '22023');
select public.kapak_onerisi_onayla((select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp');
select pg_temp.hata_bekle(format($$select public.kapak_onerisi_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp')$$,
  (select id from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null)), 'P0002');
-- KK3 "Hiçbiri": şehrin bekleyenleri reddedilir.
update public.kapak_onerileri set durum = 'reddedildi' where sehir_id = '88200000-0000-4000-8000-000000000011' and durum = 'bekliyor';
reset role;
do $$ begin
  assert (select kapak_url like '%/icerik/kapak/oneri/gezi/kapak-882-gezi/0123456789abcdef01234567.webp' from public.geziler where slug = 'kapak-882-gezi'),
    '#882 KK3: onaylanan öneri kapak olur';
  assert (select kapak_atif = '{"yazar": "Ayşe Y.", "lisans": "CC BY-SA 4.0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:K.jpg"}'
    from public.geziler where slug = 'kapak-882-gezi'), '#882 KK3: atıf kaydedilir';
  assert (select durum = 'onaylandi' and karar_at is not null from public.kapak_onerileri where kaynak = 'commons' and gezi_id is not null), '#882 KK3: onaylandı';
  assert (select durum = 'reddedildi' and karar_at is not null from public.kapak_onerileri where kaynak = 'pexels'), '#882 KK3: aynı hedefin diğer önerisi reddedilir';
  assert (select durum = 'reddedildi' and karar_at is not null from public.kapak_onerileri where sehir_id is not null), '#882 KK3: Hiçbiri, hepsi reddedilir';
end $$;
-- Hedef silinince önerisi de gider.
delete from public.sehirler where id = '88200000-0000-4000-8000-000000000011';
delete from storage.objects where bucket_id = 'kapak-aday';
delete from auth.users where id = :U882;
do $$ begin
  assert not exists (select 1 from public.kapak_onerileri), '#882: hedef silinince öneri gider';
end $$;

-- ── #869 Çanta v28: "Diğer" kategorisi (KK9 tahmin), "↗ Ortak" (KK8: kişisel maddem ortak listeye benim adıma geçer).
reset role;
\set V1 '''86900000-0000-4000-8000-000000000001'''
\set V2 '''86900000-0000-4000-8000-000000000002'''
\set V3 '''86900000-0000-4000-8000-000000000003'''
insert into auth.users (id, is_anonymous) values (:V1, false), (:V2, false), (:V3, false);
insert into public.profiles (id, name, username) values (:V1, 'Ece', 'ece869v'), (:V2, 'Mert', 'mert869v'), (:V3, 'Dis', 'dis869v');
set role authenticated;
select pg_temp.as_user(:V1);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:V1, 'ChIJ-kazdaglari', 'Kazdağları', 'TR', 39.7, 26.8, 'Europe/Istanbul', '2026-12-12', '2026-12-13');
reset role;
select id as v_trip, invite_token as v_token from public.trips where owner_id = :V1 \gset
select set_config('test.v_trip', :'v_trip', false);
set role authenticated;
select pg_temp.as_user(:V2);
select public.join_trip(:'v_token', 'Mert');
-- "Diğer": profil eşyası, kişisel ve ortak maddede geçerli; bilinmeyen anahtar yine reddedilir.
select pg_temp.as_user(:V1);
insert into public.esyalar (ad, kategori) values ('Şemsiyelik', 'diger');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'v_trip', :V1, 'Şemsiyelik', 'diger');
insert into public.canta_maddeleri (trip_id, kapsam, ad, kategori) values (:'v_trip', 'ortak', 'Masa örtüsü', 'diger');
select pg_temp.hata_bekle($$insert into public.esyalar (ad, kategori) values ('x', 'baska')$$, '23514');
insert into public.esya_kategorileri (ad) values ('Fotoğraf');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori) values (:'v_trip', :V1, 'Termos', 'kamp_ekipmani');
insert into public.canta_maddeleri (trip_id, sahip_id, ad, kategori_id) select :'v_trip', :V1, 'Tripod', id from public.esya_kategorileri where ad = 'Fotoğraf';
update public.canta_maddeleri set cantada = true where ad = 'Termos';
reset role;
select id as v_termos from public.canta_maddeleri where ad = 'Termos' \gset
select id as v_tripod from public.canta_maddeleri where ad = 'Tripod' \gset
set role authenticated;
-- Başkası (üye de olsa, dışarıdan biri de) benim kişisel maddemi ortağa geçiremez; madde yerinde kalır.
select pg_temp.as_user(:V2);
select pg_temp.hata_bekle(format($$select public.canta_ortaga_gec(%L)$$, :'v_termos'), 'P0002');
select pg_temp.as_user(:V3);
select pg_temp.hata_bekle(format($$select public.canta_ortaga_gec(%L)$$, :'v_termos'), 'P0002');
-- Ortak madde fonksiyonla geçirilmez (yalnız kişisel).
select pg_temp.as_user(:V1);
select pg_temp.hata_bekle($$select public.canta_ortaga_gec((select id from public.canta_maddeleri where ad = 'Masa örtüsü'))$$, 'P0002');
do $$
declare
  yeni uuid;
begin
  assert (select count(*) from public.canta_maddeleri where ad = 'Termos' and kapsam = 'kisisel') = 1, '#869 KK8: yetkisiz çağrıdan sonra madde yerinde';
  yeni := public.canta_ortaga_gec((select id from public.canta_maddeleri where ad = 'Termos'));
  assert not exists (select 1 from public.canta_maddeleri where kapsam = 'kisisel' and ad = 'Termos'), '#869 KK8: kişisel satır silinir';
  assert (select kapsam from public.canta_maddeleri where id = yeni) = 'ortak', '#869 KK8: ortak satır';
  -- #1614 KK5: ortak listeye BOŞTA taşınır (getiren yok); "bavulda" işareti taşınmaz.
  assert (select getiren_id from public.canta_maddeleri where id = yeni) is null, '#1614 KK5: getiren boş (boşta)';
  assert not (select cantada from public.canta_maddeleri where id = yeni), '#1614 KK5: boşta eşya bavulda sayılmaz';
  assert (select kategori from public.canta_maddeleri where id = yeni) = 'kamp_ekipmani', '#869 KK8: öntanımlı kategori korunur';
  yeni := public.canta_ortaga_gec((select id from public.canta_maddeleri where ad = 'Tripod'));
  assert (select kategori = 'diger' and kategori_id is null and not cantada from public.canta_maddeleri where id = yeni), '#869 KK8: özel kategori ortakta Diğer olur (adı görünmez)';
end $$;
-- Üye ortak maddeyi boşta görür ve "Ben getiririm" diyebilir (#1614 KK5).
select pg_temp.as_user(:V2);
do $$ begin
  assert (select getiren_id from public.canta_maddeleri where ad = 'Termos') is null, '#1614 KK5: üye ortağa geçeni boşta görür';
  assert (select count(*) from public.canta_maddeleri where trip_id = current_setting('test.v_trip')::uuid and kapsam = 'kisisel') = 0, '#869: üye kişisel maddeyi görmez';
end $$;
-- Boşta eşyayı getiren olmadan kimse "bavulda" işaretleyemez.
select pg_temp.hata_bekle($$update public.canta_maddeleri set cantada = true where ad = 'Termos'$$, '42501');
-- Silinmiş (geçirilmiş) madde ikinci kez geçirilmez.
select pg_temp.as_user(:V1);
select pg_temp.hata_bekle(format($$select public.canta_ortaga_gec(%L)$$, :'v_tripod'), 'P0002');
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.canta_ortaga_gec(uuid)', 'execute'), '#869 KK8: anon geçiremez';
  assert has_function_privilege('authenticated', 'public.canta_ortaga_gec(uuid)', 'execute'), '#869 KK8: üye çağırır';
  assert not exists (select 1 from public.changes where entity = 'canta_maddeleri'), '#869 KK8: ortağa geçiş sohbete düşmez';
end $$;
delete from public.trips where id = :'v_trip';
delete from auth.users where id in (:V1, :V2, :V3);

-- ---------------------------------------------------------------- #869 KK7: profil Geziler zaman çizelgesi
-- `profil_ozeti` gezide ilk 3 durağın kimliği (`duraklar`), sohbet fotoğraflarının yolu (`fotolar`, en yeni 3) ve hazır gezi
-- kapağı (`kapak`). Durak ve fotoğraf yalnız izleyenin üyesi olduğu gezide; kapak yayınlı hazır gezinin (herkese açık içerik).
-- G1 (Ece) G1 gezisini kurdu, G2 (Deniz) katıldı; G2 gezisi Ece'nin tek başına, hazır geziden.
\set G1 '''86970000-0000-4000-8000-0000000000a1'''
\set G2 '''86970000-0000-4000-8000-0000000000b2'''
reset role;
insert into auth.users (id, is_anonymous) values (:G1, false), (:G2, false);
insert into public.profiles (id, name, username) values (:G1, 'Ece', 'ece869'), (:G2, 'Deniz', 'deniz869');
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('86970000-0000-4000-8000-000000000001', :G1, 'ChIJ-bolu-869', 'Bolu', 'TR', 40.735, 31.608, 'Europe/Istanbul', current_date - 40, current_date - 39),
  ('86970000-0000-4000-8000-000000000002', :G1, 'ChIJ-mardin-869', 'Mardin', 'TR', 37.31, 40.74, 'Europe/Istanbul', current_date - 90, current_date - 89);
insert into public.members (trip_id, user_id, display_name) values ('86970000-0000-4000-8000-000000000001', :G2, 'Deniz');
-- G1 durakları: 1. gün b, a (sıra anahtarıyla a önce), atlanan c; 2. gün d; 2. gün e (4. durak, dönmez).
insert into public.places (id, trip_id, place_id, lat, lng) values
  ('86970000-0000-4000-8000-0000000000f1', '86970000-0000-4000-8000-000000000001', 'ChIJ-869-golcuk', 40.70, 31.60),
  ('86970000-0000-4000-8000-0000000000f2', '86970000-0000-4000-8000-000000000001', 'ChIJ-869-abant', 40.60, 31.28),
  ('86970000-0000-4000-8000-0000000000f3', '86970000-0000-4000-8000-000000000001', 'ChIJ-869-atlanan', 40.61, 31.29),
  ('86970000-0000-4000-8000-0000000000f4', '86970000-0000-4000-8000-000000000001', 'ChIJ-869-kokez', 40.80, 31.70),
  ('86970000-0000-4000-8000-0000000000f5', '86970000-0000-4000-8000-000000000001', 'ChIJ-869-dorduncu', 40.81, 31.71),
  ('86970000-0000-4000-8000-0000000000f6', '86970000-0000-4000-8000-000000000002', 'ChIJ-869-mardin-yer', 37.31, 40.74);
insert into public.stops (trip_id, day_id, place_ref, order_key, minutes, skipped)
select p.trip_id, (select d.id from public.days d where d.trip_id = p.trip_id and d.index = v.gun), p.id, v.sira, 60, v.atla
from public.places p
join (values ('f1', 1, 'b', false), ('f2', 1, 'a', false), ('f3', 1, 'aa', true), ('f4', 2, 'a', false), ('f5', 2, 'b', false), ('f6', 1, 'a', false))
  v (son, gun, sira, atla) on p.id = ('86970000-0000-4000-8000-0000000000' || v.son)::uuid;
-- G1 sohbeti: 4 fotoğraf (en yeni 3 döner), silinmiş fotoğraf ve metin mesajı dönmez. G2'de 1 fotoğraf.
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000001', :G1, 'foto', '86970000-0000-4000-8000-000000000001/1.jpg');
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000001', :G2, 'foto', '86970000-0000-4000-8000-000000000001/2.jpg');
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000001', :G1, 'foto', '86970000-0000-4000-8000-000000000001/3.jpg');
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000001', :G1, 'foto', '86970000-0000-4000-8000-000000000001/silinen.jpg');
update public.mesajlar set silindi_at = now() where foto_yolu like '%/silinen.jpg';
insert into public.mesajlar (trip_id, user_id, tur, metin) values ('86970000-0000-4000-8000-000000000001', :G2, 'metin', 'Gölcük çok güzeldi');
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000001', :G2, 'foto', '86970000-0000-4000-8000-000000000001/4.jpg');
insert into public.mesajlar (trip_id, user_id, tur, foto_yolu) values ('86970000-0000-4000-8000-000000000002', :G1, 'foto', '86970000-0000-4000-8000-000000000002/m.jpg');
-- G2 hazır geziden: önce taslak (yayınsız) bir gezinin olayı, sonra yayınlı ve kapaklı gezinin; başkasının olayı sayılmaz.
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values ('86970000-0000-4000-8000-0000000000c1', 'Mardin 869', 'mardin-869', 37.31, 40.74, true);
insert into public.geziler (id, sehir_id, baslik, slug, kapak_url, yayin) values
  ('86970000-0000-4000-8000-0000000000d1', '86970000-0000-4000-8000-0000000000c1', 'Taslak', 'taslak-869', 'https://upload.wikimedia.org/wikipedia/commons/taslak.jpg', false),
  ('86970000-0000-4000-8000-0000000000d2', '86970000-0000-4000-8000-0000000000c1', 'Mardin''de iki gün', 'mardin-869-gezi', 'https://upload.wikimedia.org/wikipedia/commons/mardin.jpg', true),
  ('86970000-0000-4000-8000-0000000000d3', '86970000-0000-4000-8000-0000000000c1', 'Başka', 'baska-869', 'https://upload.wikimedia.org/wikipedia/commons/baska.jpg', true);
insert into public.olaylar (user_id, tur, hedef_id, meta, created_at) values
  (:G1, 'gezi_alindi', '86970000-0000-4000-8000-0000000000d1', '{"seyahat": "86970000-0000-4000-8000-000000000002"}', now() - interval '3 minutes'),
  (:G2, 'gezi_alindi', '86970000-0000-4000-8000-0000000000d3', '{"seyahat": "86970000-0000-4000-8000-000000000002"}', now() - interval '2 minutes'),
  (:G1, 'gezi_alindi', '86970000-0000-4000-8000-0000000000d2', '{"seyahat": "86970000-0000-4000-8000-000000000002", "yeni_seyahat": true}', now() - interval '1 minute');
set role authenticated;
-- Kendi profilinde: iki gezide de durak ve fotoğraf; kapak yalnız hazır geziden kurulanda.
select pg_temp.as_user(:G1);
do $$
declare
  o jsonb := public.profil_ozeti('86970000-0000-4000-8000-0000000000a1');
  bolu jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Bolu');
  mardin jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Mardin');
begin
  assert bolu -> 'duraklar' = '["ChIJ-869-abant", "ChIJ-869-golcuk", "ChIJ-869-kokez"]'::jsonb, '#869 KK7: ilk 3 durak, gün ve sıraya göre, atlanan yok: ' || (bolu -> 'duraklar')::text;
  assert bolu -> 'fotolar' = '["86970000-0000-4000-8000-000000000001/4.jpg", "86970000-0000-4000-8000-000000000001/3.jpg", "86970000-0000-4000-8000-000000000001/2.jpg"]'::jsonb,
    '#869 KK7: en yeni 3 sohbet fotoğrafı, silinen yok: ' || (bolu -> 'fotolar')::text;
  assert bolu -> 'kapak' = 'null'::jsonb, '#869 KK7: hazır geziden olmayan gezide kapak yok';
  assert mardin -> 'kapak' = '"https://upload.wikimedia.org/wikipedia/commons/mardin.jpg"'::jsonb, '#869 KK7: yayınlı hazır gezinin kapağı (taslak ve başkasının olayı değil): ' || (mardin -> 'kapak')::text;
  assert mardin -> 'duraklar' = '["ChIJ-869-mardin-yer"]'::jsonb and jsonb_array_length(mardin -> 'fotolar') = 1, '#869 KK7: kendi tek başına gezisi';
end $$;
-- Arkadaşın profilinde: birlikte gidilen gezide durak ve fotoğraf; katılmadığı gezide yok (kapak herkese açık içerik).
select pg_temp.as_user(:G2);
do $$
declare
  o jsonb := public.profil_ozeti('86970000-0000-4000-8000-0000000000a1');
  bolu jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Bolu');
  mardin jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Mardin');
begin
  assert (bolu ->> 'uyesiyim')::boolean and jsonb_array_length(bolu -> 'duraklar') = 3 and jsonb_array_length(bolu -> 'fotolar') = 3, '#869 KK7: birlikte gidilen gezi: ' || bolu::text;
  assert not (mardin ->> 'uyesiyim')::boolean and mardin -> 'duraklar' = '[]'::jsonb and mardin -> 'fotolar' = '[]'::jsonb,
    '#869 KK7: katılmadığı gezinin durağı ve fotoğrafı dönmez: ' || mardin::text;
  assert mardin -> 'kapak' = '"https://upload.wikimedia.org/wikipedia/commons/mardin.jpg"'::jsonb, '#869 KK7: hazır gezi kapağı arkadaşta da';
  -- Sohbet kovası yalnız üyeye açık: katılmadığı gezinin fotoğraf yolu zaten dönmüyor.
  assert not public.fis_seyahat_uyesi('86970000-0000-4000-8000-000000000002/m.jpg'), '#869 KK7: katılmadığı gezinin kovası kapalı';
end $$;
-- Harita "yalnız ben" → arkadaş gezileri hiç görmez (#600 ile aynı).
select pg_temp.as_user(:G1);
update public.profiles set map_visibility = 'me' where id = auth.uid();
select pg_temp.as_user(:G2);
do $$ begin
  assert public.profil_ozeti('86970000-0000-4000-8000-0000000000a1') -> 'geziler' = '[]'::jsonb, '#869 KK7: gizli haritada gezi yok';
end $$;
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.profil_ozeti(uuid)', 'execute'), '#869 KK7: anon çağıramaz';
  assert has_function_privilege('authenticated', 'public.profil_ozeti(uuid)', 'execute'), '#869 KK7: hesaplı çağırır';
end $$;
delete from public.trips where id::text like '86970000-0000-4000-8000-00000000000%';
delete from public.geziler where sehir_id = '86970000-0000-4000-8000-0000000000c1';
delete from public.sehirler where id = '86970000-0000-4000-8000-0000000000c1';
delete from public.olaylar where user_id in (:G1, :G2);
delete from auth.users where id in (:G1, :G2);

-- ---------------------------------------------------------------- #895 KK3: taslak şehrin kapağı (yalnız kapak alanları)
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif, ozet) values
  ('89500000-0000-4000-8000-000000000001', 'Bolu895', 'bolu-895', 40.73, 31.61, false, 'https://upload.wikimedia.org/wikipedia/commons/bolu.jpg',
   '{"yazar": "Tripmate"}', 'Taslak rehber özeti'),
  ('89500000-0000-4000-8000-000000000002', 'Kapaksız895', 'kapaksiz-895', 41.0, 32.0, false, null, null, null),
  ('89500000-0000-4000-8000-000000000003', 'Atıfsız895', 'atifsiz-895', 41.2, 32.6, false, 'https://upload.wikimedia.org/wikipedia/commons/atifsiz.jpg', null, null);
set role authenticated;
select pg_temp.as_user(:B);
do $$ begin
  assert not exists (select 1 from public.sehirler where slug = 'bolu-895'), '#895: taslak şehir tablodan yine okunmaz (rehber taslakta)';
  assert (select kapak_url from public.sehir_kapaklari() where slug = 'bolu-895') = 'https://upload.wikimedia.org/wikipedia/commons/bolu.jpg', '#895 KK3: taslak şehrin kapağı okunur';
  assert (select kapak_atif ->> 'yazar' from public.sehir_kapaklari() where slug = 'bolu-895') = 'Tripmate', '#895 KK4: atıf gelir';
  assert not exists (select 1 from public.sehir_kapaklari() where slug = 'kapaksiz-895'), '#895 KK3: kapaksız şehir dönmez';
  assert not exists (select 1 from public.sehir_kapaklari() where slug = 'atifsiz-895'), '#895 KK4: atıfsız kapak dönmez';
  assert (select count(*) from public.sehir_kapaklari() where not public.kapak_atfi_gecerli(kapak_atif)) = 0, '#895: atıf yalnız izinli alanlar';
end $$;
set role anon;
select pg_temp.as_user(:G, true);
do $$ begin
  assert (select count(*) from public.sehir_kapaklari() where slug = 'bolu-895') = 1, '#895 KK3: anonim de taslak şehrin kapağını okur';
end $$;
reset role;
do $$ begin
  -- Yalnız kapak alanları: özet, rehber, place_id, tz, yayın durumu dönmez.
  assert (select pg_get_function_result('public.sehir_kapaklari()'::regprocedure))
    = 'TABLE(id uuid, ad text, slug text, lat double precision, lng double precision, kapak_url text, kapak_atif jsonb)', '#895 KK3: yalnız kapak alanları';
  assert has_function_privilege('anon', 'public.sehir_kapaklari()', 'execute'), '#895: anon çağırır';
end $$;
delete from public.sehirler where id in ('89500000-0000-4000-8000-000000000001', '89500000-0000-4000-8000-000000000002', '89500000-0000-4000-8000-000000000003');

-- ---------------------------------------------------------------- #895 KK1: konumu istemciye gelmeyen kartta 25 km yedeği
-- Profil › Geziler (`profil_ozeti`) ve Arkadaşlar akışı (`arkadas_paylasimlari`) seyahatin koordinatını dönmez; 25 km içindeki
-- kapaklı (atıflı) şehrin yalnız kimliği döner (`kapak_sehir`). Taslak şehir dahil; atıfsız kapak ve 25 km dışı null.
\set K1 '''89510000-0000-4000-8000-0000000000a1'''
\set K2 '''89510000-0000-4000-8000-0000000000b2'''
\set K3 '''89510000-0000-4000-8000-0000000000d3'''
reset role;
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif) values
  ('89510000-0000-4000-8000-0000000000c1', 'Bolu8951', 'bolu-8951', 40.735, 31.607, false, 'https://upload.wikimedia.org/wikipedia/commons/bolu8951.jpg', '{"yazar": "Tripmate"}'),
  ('89510000-0000-4000-8000-0000000000c2', 'Uzak8951', 'uzak-8951', 40.95, 31.607, true, 'https://upload.wikimedia.org/wikipedia/commons/uzak8951.jpg', '{"yazar": "Tripmate"}'),
  ('89510000-0000-4000-8000-0000000000c3', 'Atıfsız8951', 'atifsiz-8951', 40.74, 31.46, true, 'https://upload.wikimedia.org/wikipedia/commons/atifsiz8951.jpg', null);
insert into public.sehirler (id, ad, slug, lat, lng, yayin, kapak_url, kapak_atif) values
  ('89510000-0000-4000-8000-0000000000c4', 'Akçakoca8951', 'akcakoca-8951', 40.92, 31.44, true, 'https://upload.wikimedia.org/wikipedia/commons/akcakoca8951.jpg', '{"yazar": "Tripmate"}'),
  ('89510000-0000-4000-8000-0000000000c5', 'Abant8951', 'abant-8951', 40.745, 31.44, true, null, null);
-- #940 gibi: kısıttan önce yazılmış Google adresli eski kapak (en yakın ve adı en önde) dönmez. Kısıt geçici kalkar.
alter table public.sehirler drop constraint sehirler_kapak_url_izinli;
update public.sehirler set kapak_url = 'https://lh3.googleusercontent.com/p/eski8951', kapak_atif = '{"yazar": "Tripmate"}'
 where id = '89510000-0000-4000-8000-0000000000c5';
insert into auth.users (id, is_anonymous) values (:K1, false), (:K2, false), (:K3, false);
insert into public.profiles (id, name, username) values (:K1, 'Kerem', 'kerem8951'), (:K2, 'Lale', 'lale8951'), (:K3, 'Nur', 'nur8951');
-- 1: birlikte gidilen (arkadaşlık için). 2: K1'in tek başına "Abant" gezisi. 25 km içinde: Akçakoca8951 (≈ 20 km), Bolu8951
-- (≈ 14 km), atıfsız şehir (≈ 2 km), Google adresli eski kapak (≈ 1 km). Uzak8951 ≈ 26 km, dışarıda. Sonuç ad sırasında ilk
-- geçerli şehir, Akçakoca8951 (istemcinin `sehirEslestir`'i ve `seyahat_sehir_kapagi` ile aynı; en yakın değil).
-- 3: Mardin, 25 km içinde kapaklı şehir yok.
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('89510000-0000-4000-8000-000000000001', :K1, 'ChIJ-8951-bir', 'Ankara', 'TR', 39.93, 32.85, 'Europe/Istanbul', current_date - 30, current_date - 29),
  ('89510000-0000-4000-8000-000000000002', :K1, 'ChIJ-8951-abant', 'Abant', 'TR', 40.74, 31.44, 'Europe/Istanbul', current_date - 20, current_date - 19),
  ('89510000-0000-4000-8000-000000000003', :K1, 'ChIJ-8951-mardin', 'Mardin', 'TR', 37.31, 40.74, 'Europe/Istanbul', current_date - 10, current_date - 9);
insert into public.members (trip_id, user_id, display_name) values ('89510000-0000-4000-8000-000000000001', :K2, 'Lale');
set role authenticated;
select pg_temp.as_user(:K1);
insert into public.gezi_paylasim (trip_id) values ('89510000-0000-4000-8000-000000000002'), ('89510000-0000-4000-8000-000000000003');
do $$
declare
  o jsonb := public.profil_ozeti(auth.uid());
  abant jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Abant');
  mardin jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Mardin');
begin
  assert abant ->> 'kapak_sehir' = '89510000-0000-4000-8000-0000000000c4', '#895 KK1: 25 km içinde ad sırasında ilk geçerli kapaklı şehir (atıfsız, Google adresli ve 25 km dışı değil): ' || abant::text;
  assert mardin -> 'kapak_sehir' = 'null'::jsonb, '#895 KK1: 25 km içinde kapaklı şehir yoksa null: ' || mardin::text;
  assert position('40.74' in o::text) = 0 and position('31.44' in o::text) = 0, '#895: seyahatin koordinatı dönmez';
end $$;
-- Arkadaşın akışında aynı kimlik; koordinat yine dönmez.
select pg_temp.as_user(:K2);
do $$
declare m text := (select coalesce(json_agg(x)::text, '') from public.arkadas_paylasimlari() x);
begin
  assert (select kapak_sehir from public.arkadas_paylasimlari() where sehir = 'Abant') = '89510000-0000-4000-8000-0000000000c4', '#895 KK1: akışta 25 km yedeği: ' || m;
  assert (select kapak_sehir from public.arkadas_paylasimlari() where sehir = 'Mardin') is null, '#895 KK1: akışta yakın kapak yoksa null: ' || m;
  assert position('40.74' in m) = 0 and position('31.44' in m) = 0, '#895: akışta seyahatin koordinatı yok: ' || m;
  -- Yardımcı yalnız sunucu fonksiyonlarının içinden; istemci konum sorgulayamaz.
  perform pg_temp.hata_bekle($q$select public.kapak_sehri_yakin(40.74, 31.44)$q$, '42501');
end $$;
-- #1207 KK2: başkasının profilinde (`kendi = false`) açık haritada bitmiş gezinin `kapak_sehir`'i dolu; koordinat yine yok.
do $$
declare
  o jsonb := public.profil_ozeti('89510000-0000-4000-8000-0000000000a1');
  abant jsonb := (select g from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Abant');
begin
  assert (o ->> 'kendi')::boolean = false and (o ->> 'harita_acik')::boolean, '#1207 KK2: başkasının açık profili: ' || o::text;
  assert abant ->> 'kapak_sehir' = '89510000-0000-4000-8000-0000000000c4', '#1207 KK2: başkasının profilinde de 25 km yedeği: ' || coalesce(abant::text, 'Abant yok');
  assert position('40.74' in o::text) = 0 and position('31.44' in o::text) = 0, '#1207 KK2: başkasının profilinde koordinat dönmez';
end $$;
-- #1234 KK3: K1 ile ortak gezisi olmayan K3, harita herkese açıkken (`everyone`) bile profil özetini alamaz; ne `kapak_sehir`
-- ne de şehir kimliği döner. #1234 KK4: harita ayarı sabit bir değerle değil, testten önceki değeriyle geri yazılır.
reset role;
select map_visibility as k1_harita from public.profiles where id = :K1 \gset
update public.profiles set map_visibility = 'everyone' where id = :K1;
set role authenticated;
select pg_temp.as_user(:K3);
do $$
declare o jsonb := public.profil_ozeti('89510000-0000-4000-8000-0000000000a1');
begin
  -- Null özet kapak şehrini de taşımaz; ayrı bir "kapak_sehir yok" assert'i burada her zaman geçerdi (#1244 KK1).
  assert o is null, '#1234 KK3: ortak gezisi olmayan kullanıcı açık haritada da profil özeti almaz: ' || o::text;
end $$;
-- #1244 KK1: yabancının boş olmayan yanıtlarda da K1'in kapak şehrini görmediği ayrı durum. K3, K2 ile (K1 olmadan) bir
-- gezi yapar; böylece K2'nin profil özetini (null değil) ve K2'nin paylaşımıyla dolu bir Arkadaşlar akışını alır. K1'in
-- paylaşımları açık ve akışta, K2'nin Ankara gezisinde K1 de var; yine de K3 ikisinde de K1'in Abant gezisini, kapak şehrini
-- ve şehir kimliğini görmez, K1'in kendi paylaşımı akışa düşmez.
reset role;
select map_visibility as k2_harita from public.profiles where id = :K2 \gset
update public.profiles set map_visibility = 'everyone' where id = :K2;
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('89510000-0000-4000-8000-000000000004', :K3, 'ChIJ-8951-izmir', 'İzmir', 'TR', 38.42, 27.14, 'Europe/Istanbul', current_date - 15, current_date - 14);
insert into public.members (trip_id, user_id, display_name) values ('89510000-0000-4000-8000-000000000004', :K2, 'Lale');
set role authenticated;
select pg_temp.as_user(:K2);
insert into public.gezi_paylasim (trip_id) values ('89510000-0000-4000-8000-000000000001');
select pg_temp.as_user(:K3);
do $$
declare
  o jsonb := public.profil_ozeti('89510000-0000-4000-8000-0000000000b2');
  a text := (select coalesce(json_agg(x)::text, '[]') from public.arkadas_paylasimlari() x);
begin
  assert o is not null and not (o ->> 'kendi')::boolean and (o ->> 'harita_acik')::boolean
         and exists (select 1 from jsonb_array_elements(o -> 'geziler') g where g ->> 'sehir' = 'Ankara'),
    '#1244 KK1: yol arkadaşı K2''nin özeti dolu (K1''li Ankara gezisi var): ' || coalesce(o::text, 'null');
  assert position('89510000-0000-4000-8000-0000000000c4' in o::text) = 0 and position('Abant' in o::text) = 0,
    '#1244 KK1: dolu özette K1''in Abant gezisi ve kapak şehri yok: ' || o::text;
  assert exists (select 1 from public.arkadas_paylasimlari() x
                  where x.paylasan = '89510000-0000-4000-8000-0000000000b2' and x.sehir = 'Ankara'),
    '#1244 KK1: K3''ün akışı dolu (K2''nin paylaşımı): ' || a;
  assert not exists (select 1 from public.arkadas_paylasimlari() x
                      where x.paylasan = '89510000-0000-4000-8000-0000000000a1'
                         or x.kapak_sehir = '89510000-0000-4000-8000-0000000000c4'),
    '#1244 KK1: dolu akışta K1''in paylaşımı ve kapak şehri yok: ' || a;
end $$;
reset role;
delete from public.gezi_paylasim where trip_id = '89510000-0000-4000-8000-000000000001';
delete from public.trips where id = '89510000-0000-4000-8000-000000000004';
update public.profiles set map_visibility = :'k2_harita' where id = :K2;
set role authenticated;
-- Aynı ayarda ortak gezisi olan K2 şehir kimliğini alır: yukarıdaki null harita ayarından değil, ortak gezi kuralından.
select pg_temp.as_user(:K2);
do $$ begin
  assert (select g ->> 'kapak_sehir' from jsonb_array_elements(public.profil_ozeti('89510000-0000-4000-8000-0000000000a1') -> 'geziler') g
           where g ->> 'sehir' = 'Abant') = '89510000-0000-4000-8000-0000000000c4', '#1234 KK3: ortak gezisi olan aynı ayarda kapak şehrini alır';
end $$;
reset role;
update public.profiles set map_visibility = :'k1_harita' where id = :K1;
-- Harita "yalnız ben" olunca gezi listesi boş, `kapak_sehir` hiçbir yerde dönmez.
update public.profiles set map_visibility = 'me' where id = :K1;
set role authenticated;
select pg_temp.as_user(:K2);
do $$
declare o jsonb := public.profil_ozeti('89510000-0000-4000-8000-0000000000a1');
begin
  assert (o ->> 'kendi')::boolean = false and not (o ->> 'harita_acik')::boolean and o -> 'geziler' = '[]'::jsonb, '#1207 KK2: gizli haritada gezi yok: ' || o::text;
  assert position('kapak_sehir' in o::text) = 0 and position('89510000-0000-4000-8000-0000000000c4' in o::text) = 0,
    '#1207 KK2: gizli haritada kapak şehri de yok: ' || o::text;
end $$;
reset role;
update public.profiles set map_visibility = :'k1_harita' where id = :K1;
update public.sehirler set kapak_url = null, kapak_atif = null where id = '89510000-0000-4000-8000-0000000000c5';
alter table public.sehirler add constraint sehirler_kapak_url_izinli
  check (kapak_url is null or public.banner_gorsel_adresi_gecerli(kapak_url)) not valid;
alter table public.sehirler validate constraint sehirler_kapak_url_izinli;
-- Akçakoca kapağını kaybederse sıradaki geçerli şehir (taslak Bolu8951) gelir.
update public.sehirler set kapak_url = null, kapak_atif = null where id = '89510000-0000-4000-8000-0000000000c4';
do $$ begin
  assert public.kapak_sehri_yakin(40.74, 31.44) = '89510000-0000-4000-8000-0000000000c1', '#895 KK1: taslak şehir de yedek olur';
end $$;
-- Konumu boşalmış seyahat (gece temizliği) yalnız adla eşleşir: kimlik null.
update public.trips set lat = null, lng = null where id = '89510000-0000-4000-8000-000000000002';
do $$ begin
  assert public.kapak_sehri_yakin(null, null) is null, '#895 KK1: konumsuz seyahatte null';
  assert not has_function_privilege('anon', 'public.kapak_sehri_yakin(double precision, double precision)', 'execute')
    and not has_function_privilege('authenticated', 'public.kapak_sehri_yakin(double precision, double precision)', 'execute'),
    '#895: yardımcı istemciye kapalı';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.arkadas_paylasimlari()'::regprocedure)
    and has_function_privilege('authenticated', 'public.arkadas_paylasimlari()', 'execute')
    and not has_function_privilege('anon', 'public.arkadas_paylasimlari()', 'execute'), '#895: akış yetkileri korunur';
  -- #1207 KK1: konumla çalışan yardımcı ve profil özeti de definer + boş search_path.
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
           where oid = 'public.kapak_sehri_yakin(double precision, double precision)'::regprocedure),
    '#1207 KK1: kapak_sehri_yakin security definer ve search_path boş';
  assert (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.profil_ozeti(uuid)'::regprocedure),
    '#1207 KK1: profil_ozeti security definer ve search_path boş';
end $$;
set role authenticated;
select pg_temp.as_user(:K1);
do $$ begin
  assert (select g -> 'kapak_sehir' from jsonb_array_elements(public.profil_ozeti(auth.uid()) -> 'geziler') g where g ->> 'sehir' = 'Abant') = 'null'::jsonb,
    '#895 KK1: konumu boşalan seyahatte kapak şehri yok';
end $$;
reset role;
delete from public.trips where id::text like '89510000-0000-4000-8000-00000000000%';
delete from public.sehirler where id::text like '89510000-0000-4000-8000-0000000000c%';
delete from auth.users where id in (:K1, :K2, :K3);

-- #928 KK1/KK2: `sehirler`, `geziler`, `yerler` kapak adresi banner kuralıyla (Commons ya da projenin `icerik` kovası).
-- Google fotoğraf adresi (googleusercontent, maps/places.googleapis.com) ve başka sunucu reddedilir; admin ve hat için de.
\set S928 '''92800000-0000-4000-8000-000000000001'''
\set U928 '''92800000-0000-4000-8000-0000000000a1'''
insert into public.sehirler (id, ad, slug, lat, lng, yayin) values (:S928, 'Şanlıurfa', 'sanliurfa-928', 37.16, 38.79, false);
insert into public.geziler (id, sehir_id, baslik, slug, yayin) values ('92800000-0000-4000-8000-000000000002', :S928, 'Urfa 928', 'urfa-928', false);
insert into public.yerler (id, sehir_id, ad, lat, lng, yayin) values ('92800000-0000-4000-8000-000000000003', :S928, 'Balıklıgöl 928', 37.15, 38.78, false);
select pg_temp.hata_bekle($$update public.sehirler set kapak_url = 'https://lh3.googleusercontent.com/places/abc=w800' where slug = 'sanliurfa-928'$$, '23514');
select pg_temp.hata_bekle($$update public.sehirler set kapak_url = 'https://lh3.googleusercontent.com/p/AF1QipX' where slug = 'sanliurfa-928'$$, '23514');
select pg_temp.hata_bekle($$update public.geziler set kapak_url = 'https://maps.googleapis.com/maps/api/place/photo' where slug = 'urfa-928'$$, '23514');
select pg_temp.hata_bekle($$update public.yerler set kapak_url = 'https://places.googleapis.com/v1/places/x/photos/y/media' where id = '92800000-0000-4000-8000-000000000003'$$, '23514');
select pg_temp.hata_bekle($$update public.yerler set kapak_url = 'http://ornek.com/k.jpg' where id = '92800000-0000-4000-8000-000000000003'$$, '23514');
select pg_temp.hata_bekle($$update public.geziler set kapak_url = 'https://upload.wikimedia.org/wikipedia/en/a/ab/Poster.jpg' where slug = 'urfa-928'$$, '23514');
-- İçerik hattı da Google adresi yazamaz.
select pg_temp.hata_bekle($$select public.icerik_kapak_yaz(jsonb_build_object('sehir_slug', 'sanliurfa-928', 'gezi_slug', 'urfa-928',
  'gezi', jsonb_build_object('kapak_url', 'https://lh3.googleusercontent.com/p/x', 'kapak_atif', '{"yazar": "X"}'::jsonb)))$$, '23514');
-- Admin (BO) de yazamaz; Commons ve kova adresi kabul edilir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$update public.sehirler set kapak_url = 'https://lh3.googleusercontent.com/p/x' where slug = 'sanliurfa-928'$$, '23514');
update public.sehirler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/u/ur/Urfa.jpg/1920px-Urfa.jpg', kapak_atif = '{"yazar": "Tripmate"}' where slug = 'sanliurfa-928';
update public.geziler set kapak_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/geziler/928/a.webp' where slug = 'urfa-928';
update public.yerler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/b/b1/Balikligol.jpg' where id = '92800000-0000-4000-8000-000000000003';
reset role;
do $$ begin
  assert (select kapak_url like 'https://upload.wikimedia.org/wikipedia/commons/%' from public.sehirler where slug = 'sanliurfa-928'), '#928 KK2: Commons kapağı kabul edilir (şehir)';
  assert (select kapak_url like 'https://xwqeobelyeuzoxyuvauw.supabase.co/%' from public.geziler where slug = 'urfa-928'), '#928 KK2: kova adresi kabul edilir (gezi)';
  assert (select kapak_url like 'https://upload.wikimedia.org/wikipedia/commons/%' from public.yerler where id = '92800000-0000-4000-8000-000000000003'), '#928 KK2: Commons kapağı kabul edilir (yer)';
  assert (select count(*) from pg_constraint where conname in ('sehirler_kapak_url_izinli', 'geziler_kapak_url_izinli', 'yerler_kapak_url_izinli') and convalidated) = 3,
    '#928 KK1: ihlal yokken üç kısıt da doğrulanmış';
end $$;
-- #928 KK1 yedek yolu (#946 KK4: gerçek tabloda, `yerler`): uyumsuz eski satır varken konan tetikleyici yalnız değişen
-- kapağı denetler (öteki alanlar yazılır). Kısıt kalkar, tetikleyici konur; `begin; … rollback;` hepsini geri alır.
begin;
alter table public.yerler drop constraint yerler_kapak_url_izinli;
update public.yerler set kapak_url = 'https://lh3.googleusercontent.com/p/eski' where id = '92800000-0000-4000-8000-000000000003';
create trigger yerler_kapak_url_izinli before insert or update of kapak_url on public.yerler
  for each row execute function public.kapak_adresi_denetle();
update public.yerler set ad = 'Balıklıgöl 928 yeni' where id = '92800000-0000-4000-8000-000000000003';
select pg_temp.hata_bekle($$update public.yerler set kapak_url = 'https://lh3.googleusercontent.com/p/x' where id = '92800000-0000-4000-8000-000000000003'$$, '23514');
select pg_temp.hata_bekle($$insert into public.yerler (sehir_id, ad, lat, lng, yayin, kapak_url) values ('92800000-0000-4000-8000-000000000001', 'x928', 37.1, 38.7, false, 'https://maps.googleapis.com/x')$$, '23514');
update public.yerler set kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/a.jpg' where id = '92800000-0000-4000-8000-000000000003';
do $$ begin
  assert (select ad = 'Balıklıgöl 928 yeni' and kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/a.jpg'
          from public.yerler where id = '92800000-0000-4000-8000-000000000003'),
    '#928 · #946 KK4: tetikleyici öteki alan yazımını durdurmaz, izinli adresi kabul eder';
end $$;
rollback;
do $$ begin
  assert (select count(*) from pg_constraint where conname = 'yerler_kapak_url_izinli' and convalidated) = 1
     and not exists (select 1 from pg_trigger where tgname = 'yerler_kapak_url_izinli')
     and (select ad = 'Balıklıgöl 928' from public.yerler where id = '92800000-0000-4000-8000-000000000003'),
    '#946 KK4: tetikleyici denemesi geri alındı, kısıt yerinde';
end $$;
-- #946 KK2: geniş kapak da karo kapakla aynı adres kuralından geçer.
select pg_temp.hata_bekle($$update public.sehirler set genis_kapak_url = 'https://lh3.googleusercontent.com/places/abc=w800' where slug = 'sanliurfa-928'$$, '23514');
select pg_temp.hata_bekle($$update public.sehirler set genis_kapak_url = 'sehirler/x.webp' where slug = 'sanliurfa-928'$$, '23514');
update public.sehirler set genis_kapak_url = 'https://upload.wikimedia.org/wikipedia/commons/b/b1/UrfaGenis.jpg' where slug = 'sanliurfa-928';
update public.sehirler set genis_kapak_url = null where slug = 'sanliurfa-928';
do $$ begin
  assert (select count(*) from pg_constraint where conname = 'sehirler_genis_kapak_url_izinli' and convalidated) = 1,
    '#946 KK2: geniş kapak kısıtı doğrulanmış';
end $$;
-- #928 ek: davet özeti şehir kapağını `sehir_kapaklari()` kuralıyla alır: rehberi taslaktaki şehrin atıflı kapağı, aksansız
-- ad eşleşmesiyle de ("Sanliurfa" = "Şanlıurfa"; konum 25 km dışında). Atıfsız kapak dönmez.
insert into auth.users (id, is_anonymous) values (:U928, false);
insert into public.profiles (id, name, username) values (:U928, 'Ece', 'ece928');
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date) values
  ('92800000-0000-4000-8000-0000000000b1', :U928, 'ChIJ-urfa-928', 'Sanliurfa', 'TR', 10.0, 10.0, 'Europe/Istanbul', current_date + 10, current_date + 11);
select invite_token as t928 from public.trips where id = '92800000-0000-4000-8000-0000000000b1' \gset
select set_config('test.t928', :'t928', false);
set role anon;
do $$
declare o jsonb := public.davet_ozeti(current_setting('test.t928'));
begin
  assert o ->> 'kapak_url' = 'https://upload.wikimedia.org/wikipedia/commons/thumb/u/ur/Urfa.jpg/1920px-Urfa.jpg'
     and o -> 'kapak_atif' = '{"yazar": "Tripmate"}'::jsonb, '#928: davet özetinde taslak şehrin atıflı kapağı (aksansız ad): ' || o::text;
end $$;
reset role;
update public.sehirler set kapak_atif = null where slug = 'sanliurfa-928';
set role anon;
do $$
declare o jsonb := public.davet_ozeti(current_setting('test.t928'));
begin
  assert o -> 'kapak_url' = 'null'::jsonb and o -> 'kapak_atif' = 'null'::jsonb, '#928: atıfsız kapak davet özetinde dönmez: ' || o::text;
end $$;
reset role;
-- #940 Ürün değişiklik 1: okuma süzgeci. Kısıt/tetikleyiciden önce yazılmış (tetikleyici yedeğinde tabloda kalan) Google
-- adresli atıflı kapak `sehir_kapaklari()`'ndan ve davet özetinden dönmez. Eski satırı taklit etmek için kısıt geçici kalkar.
-- #946 KK4: kısıt elle yeniden yazılmaz; `begin; … rollback;` geri alır, migration'daki tanım değişirse test ayrışmaz.
-- Paylaşım önizlemesi de aynı kuralla (`seyahat_sehir_kapagi`) süzülür.
begin;
alter table public.sehirler drop constraint sehirler_kapak_url_izinli;
update public.sehirler set kapak_url = 'https://lh3.googleusercontent.com/p/eski928', kapak_atif = '{"yazar": "Tripmate"}' where slug = 'sanliurfa-928';
insert into public.gezi_paylasim (trip_id, olusturan) values ('92800000-0000-4000-8000-0000000000b1', :U928);
select set_config('test.p928', (select token from public.gezi_paylasim where trip_id = '92800000-0000-4000-8000-0000000000b1'), true);
set local role anon;
do $$
declare
  o jsonb := public.davet_ozeti(current_setting('test.t928'));
  p jsonb := public.paylasim_onizleme(current_setting('test.p928'));
begin
  assert not exists (select 1 from public.sehir_kapaklari() k where k.slug = 'sanliurfa-928'), '#940: Google adresli eski kapak sehir_kapaklari()''ndan dönmez';
  assert o -> 'kapak_url' = 'null'::jsonb and o -> 'kapak_atif' = 'null'::jsonb, '#940: Google adresli eski kapak davet özetinde dönmez: ' || o::text;
  assert p is not null and p ->> 'sehir' = 'Sanliurfa' and p -> 'kapak_url' = 'null'::jsonb and p -> 'kapak_atif' = 'null'::jsonb
     and position('googleusercontent' in p::text) = 0,
    '#946 KK4: Google adresli eski kapak paylaşım önizlemesinde dönmez: ' || coalesce(p::text, 'null');
end $$;
rollback;
do $$ begin
  assert (select count(*) from pg_constraint where conname = 'sehirler_kapak_url_izinli' and convalidated) = 1
     and not exists (select 1 from public.gezi_paylasim where trip_id = '92800000-0000-4000-8000-0000000000b1'),
    '#946 KK4: deneme geri alındı, kısıt yerinde';
end $$;
do $$ begin
  assert not has_function_privilege('anon', 'public.seyahat_sehir_kapagi(text, double precision, double precision)', 'execute')
     and not has_function_privilege('authenticated', 'public.seyahat_sehir_kapagi(text, double precision, double precision)', 'execute'),
    '#928: yardımcı fonksiyon istemciye kapalı';
  assert not has_function_privilege('anon', 'public.sehir_adi_sade(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.sehir_adi_sade(text)', 'execute'),
    '#946 KK3: sehir_adi_sade istemciye kapalı';
  assert public.sehir_adi_sade(' Eskişehir ') = public.sehir_adi_sade('Eskisehir') and public.sehir_adi_sade('İstanbul') = 'istanbul', '#928: sade ad';
end $$;
delete from public.trips where id = '92800000-0000-4000-8000-0000000000b1';
delete from public.yerler where id = '92800000-0000-4000-8000-000000000003';
delete from public.geziler where id = '92800000-0000-4000-8000-000000000002';
delete from public.sehirler where id = :S928;

-- #905 KK2 · KK3 · KK5: Plan'da "Bu günü kaldır" ve 5 sn "Geri al". Yalnız seyahatin üyesi (mevcut `days_all` kuralı) kaldırır
-- ve geri alır. Durakları kalkar, mekanları listede kalır; sonraki günler bir öne kayar (numara ve tarih), bitiş tarihi bir gün
-- geri; tek günlük gezide kaldırılamaz. Geri al günü (aynı kimlik, numara, tarih, saat), durakları, harcama bağını ve bitişi geri
-- koyar; bir kez. Değişiklik geçmişinde tek kayıt (satırlar kayda bağlı), kayıtta üye adı yok (#711). Gün eklemenin geri
-- alınması (bitişi uzatmamış eklenen gün) bitişi kısaltmaz.
reset role;
\set GU '''aaaaaaaa-9050-0000-0000-000000000001'''
\set GM '''aaaaaaaa-9050-0000-0000-000000000002'''
\set GN '''aaaaaaaa-9050-0000-0000-000000000003'''
insert into auth.users (id, is_anonymous) values (:GU, false), (:GM, false), (:GN, false);
insert into public.profiles (id, name, username) values (:GU, 'Gün Sahibi', 'gunsahibi905'), (:GM, 'Gün Üyesi', 'gunuyesi905'), (:GN, 'Yabancı', 'yabanci905');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date)
  values ('90500000-0000-4000-8000-0000000000f1', :GU, 'ChIJ-gun-905', 'Gün', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-09');
insert into public.members (trip_id, user_id, display_name) values ('90500000-0000-4000-8000-0000000000f1', :GM, 'Gün Üyesi');
update public.days set start_time = '10:00' where trip_id = '90500000-0000-4000-8000-0000000000f1' and index = 2;
insert into public.places (id, trip_id, place_id, lat, lng, default_minutes, added_by) values
  ('90500000-0000-4000-8000-0000000000a1', '90500000-0000-4000-8000-0000000000f1', 'ChIJ-gun-A-905', 39.77, 30.52, 60, :GU),
  ('90500000-0000-4000-8000-0000000000a2', '90500000-0000-4000-8000-0000000000f1', 'ChIJ-gun-B-905', 39.77, 30.52, 60, :GU),
  ('90500000-0000-4000-8000-0000000000a3', '90500000-0000-4000-8000-0000000000f1', 'ChIJ-gun-C-905', 39.77, 30.52, 60, :GU);
insert into public.stops (id, trip_id, day_id, place_ref, order_key, minutes, skipped)
select v.id::uuid, '90500000-0000-4000-8000-0000000000f1', d.id, v.place::uuid, v.k, 45, v.atla
from (values ('90500000-0000-4000-8000-0000000000d1', '90500000-0000-4000-8000-0000000000a1', 'a0', 2, false),
             ('90500000-0000-4000-8000-0000000000d2', '90500000-0000-4000-8000-0000000000a2', 'a1', 2, true),
             ('90500000-0000-4000-8000-0000000000d3', '90500000-0000-4000-8000-0000000000a3', 'a0', 3, false)) v(id, place, k, gun, atla)
join public.days d on d.trip_id = '90500000-0000-4000-8000-0000000000f1' and d.index = v.gun;
begin;
insert into public.harcamalar (id, trip_id, aciklama, tutar_kurus, tl_kurus, odeyen_id, stop_id, olusturan)
  values ('90500000-0000-4000-8000-0000000000e1', '90500000-0000-4000-8000-0000000000f1', 'Bilet', 100, 100, :GU, '90500000-0000-4000-8000-0000000000d1', :GU);
insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus)
  values ('90500000-0000-4000-8000-0000000000e1', '90500000-0000-4000-8000-0000000000f1', :GU, 100);
commit;
create temp table gun905 (ad text primary key, gun uuid, k bigint);
grant all on gun905 to authenticated;
insert into gun905 (ad, gun) select 'g' || index, id from public.days where trip_id = '90500000-0000-4000-8000-0000000000f1';
do $$ begin
  assert not has_function_privilege('anon', 'public.gunu_kaldir(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.gun_kaldirmayi_geri_al(bigint)', 'execute'), '#905: anon çağıramaz';
end $$;
set role authenticated;
-- Üye olmayan kaldıramaz.
select pg_temp.as_user(:GN);
select pg_temp.hata_bekle($$select public.gunu_kaldir((select gun from gun905 where ad = 'g2'))$$, '42501');
-- Üye (sahip değil) aradaki günü kaldırır.
select pg_temp.as_user(:GM);
update gun905 set k = public.gunu_kaldir(gun) where ad = 'g2';
do $$
declare
  t uuid := '90500000-0000-4000-8000-0000000000f1';
  k bigint := (select k from gun905 where ad = 'g2');
  c public.changes;
begin
  assert (select count(*) from public.days where trip_id = t) = 2, '#905 KK2: gün silindi';
  assert (select index from public.days where id = (select gun from gun905 where ad = 'g3')) = 2, '#905 KK2: sonraki gün bir öne kaydı';
  assert (select date from public.days where id = (select gun from gun905 where ad = 'g3')) = date '2027-01-08', '#905 KK2: tarihi de kaydı';
  assert (select end_date from public.trips where id = t) = date '2027-01-08', '#905 KK2: bitiş bir gün geri';
  assert not exists (select 1 from public.stops where id in ('90500000-0000-4000-8000-0000000000d1', '90500000-0000-4000-8000-0000000000d2')), '#905 KK2: durakları kalktı';
  assert (select count(*) from public.places where trip_id = t) = 3, '#905 KK2: mekanlar listede kalır';
  assert (select stop_id from public.harcamalar where id = '90500000-0000-4000-8000-0000000000e1') is null, 'harcamanın durak bağı boşaldı';
  select * into c from public.changes where id = k;
  assert c.entity = 'gun_kaldir' and c.user_id = 'aaaaaaaa-9050-0000-0000-000000000002' and c.grup is null, '#905 KK5: tek kayıt, kimin yaptığı';
  assert c.new = '{"index": 2, "durak": 2}'::jsonb, '#905 KK5: kayıt özeti: ' || c.new::text;
  assert position('Gün Üyesi' in c.old::text) = 0 and position('Gün Sahibi' in c.old::text) = 0, '#711: kayıtta üye adı yok';
  assert (select count(*) from public.changes where trip_id = t and grup = k) >= 4, '#905 KK5: silme, durak ve kayma satırları kayda bağlı';
  assert (select count(*) from public.changes where trip_id = t and grup is null and at = c.at) = 1, '#905 KK5: akışta tek satır';
end $$;
-- Geri al: üye olmayan yapamaz; başka üye (sahip) yapabilir; bir kez.
select pg_temp.as_user(:GN);
select pg_temp.hata_bekle($$select public.gun_kaldirmayi_geri_al((select k from gun905 where ad = 'g2'))$$, '42501');
select pg_temp.as_user(:GU);
select pg_temp.hata_bekle($$select public.gun_kaldirmayi_geri_al((select min(id) from public.changes where trip_id = '90500000-0000-4000-8000-0000000000f1'))$$, '42501');
do $$
declare
  t uuid := '90500000-0000-4000-8000-0000000000f1';
  g2 uuid := (select gun from gun905 where ad = 'g2');
  geri bigint;
begin
  assert public.gun_kaldirmayi_geri_al((select k from gun905 where ad = 'g2')) = g2, '#905 KK3: günün kimliği döner';
  assert (select count(*) from public.days where trip_id = t) = 3, '#905 KK3: gün geri geldi';
  assert (select index from public.days where id = g2) = 2 and (select date from public.days where id = g2) = date '2027-01-08'
     and (select start_time from public.days where id = g2) = time '10:00', '#905 KK3: aynı numara, tarih ve saat';
  assert (select index from public.days where id = (select gun from gun905 where ad = 'g3')) = 3
     and (select date from public.days where id = (select gun from gun905 where ad = 'g3')) = date '2027-01-09', '#905 KK3: sonraki gün eski yerine';
  assert (select count(*) from public.stops where day_id = g2) = 2
     and (select order_key from public.stops where id = '90500000-0000-4000-8000-0000000000d1') = 'a0'
     and (select skipped from public.stops where id = '90500000-0000-4000-8000-0000000000d2'), '#905 KK3: duraklar eski yerinde';
  assert (select stop_id from public.harcamalar where id = '90500000-0000-4000-8000-0000000000e1') = '90500000-0000-4000-8000-0000000000d1', 'harcama bağı geri geldi';
  assert (select end_date from public.trips where id = t) = date '2027-01-09', '#905 KK3: bitiş eski haline döndü';
  select id into geri from public.changes where trip_id = t and entity = 'gun_kaldir_geri';
  assert geri is not null and (select user_id from public.changes where id = geri) = 'aaaaaaaa-9050-0000-0000-000000000001', '#905 KK5: geri alma tek kayıt';
  assert (select count(*) from public.changes where trip_id = t and grup is null and at = (select at from public.changes where id = geri)) = 1, '#905 KK5: geri alma akışta tek satır';
end $$;
select pg_temp.hata_bekle($$select public.gun_kaldirmayi_geri_al((select k from gun905 where ad = 'g2'))$$, '22023');
-- Son gün kaldırılınca bitiş bir gün geri; tek gün kalınca kaldırılamaz.
update gun905 set k = public.gunu_kaldir(gun) where ad = 'g3';
do $$ begin
  assert (select end_date from public.trips where id = '90500000-0000-4000-8000-0000000000f1') = date '2027-01-08', '#905 KK2: son gün → bitiş bir gün geri';
end $$;
update gun905 set k = public.gunu_kaldir(gun) where ad = 'g2';
select pg_temp.hata_bekle($$select public.gunu_kaldir((select gun from gun905 where ad = 'g1'))$$, '22023');
do $$ begin
  assert (select count(*) from public.days where trip_id = '90500000-0000-4000-8000-0000000000f1') = 1, '#905 KK2: tek gün kaldı';
  assert (select end_date from public.trips where id = '90500000-0000-4000-8000-0000000000f1') = date '2027-01-07', '#905 KK2: bitiş = başlangıç';
end $$;
-- KK4: istemci gün ekler (bitiş uzamaz); eklemeyi geri almak bitişi kısaltmaz.
insert into public.days (trip_id, index, date) values ('90500000-0000-4000-8000-0000000000f1', 2, '2027-01-08');
select public.gunu_kaldir((select id from public.days where trip_id = '90500000-0000-4000-8000-0000000000f1' and index = 2));
do $$ begin
  assert (select count(*) from public.days where trip_id = '90500000-0000-4000-8000-0000000000f1') = 1, '#905 KK4: eklenen gün geri alındı';
  assert (select end_date from public.trips where id = '90500000-0000-4000-8000-0000000000f1') = date '2027-01-07', '#905 KK4: bitiş aynı';
end $$;
reset role;
delete from public.trips where id = '90500000-0000-4000-8000-0000000000f1';

-- #1005 KK4 · KK5 (#905 küçükleri): Geri al gezinin kendi kimliğiyle ekler (kayıttaki anlık görüntü değil); bitişi yalnız
-- kaldırmanın bıraktığı değer yerindeyse geri koyar. Gün ekleme (`gun_ekle`) bitişi yeni günün tarihine uzatır (yalnız ileri),
-- akışta tek satır; eklemenin Geri al'ı (`gun_eklemeyi_geri_al`) bitişi eklemeden önceki değere döndürür, arada biri bitişi
-- değiştirdiyse dokunmaz; gün sayısı tarih aralığından az olan eski gezide bitişi öne çekmez.
reset role;
\set KU '''aaaaaaaa-1005-0000-0000-000000000001'''
\set KM '''aaaaaaaa-1005-0000-0000-000000000002'''
\set KN '''aaaaaaaa-1005-0000-0000-000000000003'''
insert into auth.users (id, is_anonymous) values (:KU, false), (:KM, false), (:KN, false);
insert into public.profiles (id, name, username) values (:KU, 'Küçük Sahip', 'kucuksahip1005'), (:KM, 'Küçük Üye', 'kucukuye1005'), (:KN, 'Küçük Yabancı', 'kucukyabanci1005');
-- f1: 7–9 Ocak, 3 gün (tutarlı). f2: başkasının gezisi (KM üye değil). f3: eski gezi — 7–15 Ocak ama 3 gün.
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('10050000-0000-4000-8000-0000000000f1', :KU, 'ChIJ-kucuk-1005', 'Küçük', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-09'),
  ('10050000-0000-4000-8000-0000000000f2', :KN, 'ChIJ-kucuk-1005', 'Başka', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-08'),
  ('10050000-0000-4000-8000-0000000000f3', :KU, 'ChIJ-kucuk-1005', 'Eski', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-09');
update public.trips set end_date = '2027-01-15' where id = '10050000-0000-4000-8000-0000000000f3';
insert into public.members (trip_id, user_id, display_name) values
  ('10050000-0000-4000-8000-0000000000f1', :KM, 'Küçük Üye'), ('10050000-0000-4000-8000-0000000000f3', :KM, 'Küçük Üye');
insert into public.stays (id, trip_id, place_id, lat, lng) values
  ('10050000-0000-4000-8000-0000000000c1', '10050000-0000-4000-8000-0000000000f1', 'ChIJ-otel-1005', 39.77, 30.52);
update public.days set start_stay_id = '10050000-0000-4000-8000-0000000000c1', end_stay_id = '10050000-0000-4000-8000-0000000000c1'
  where trip_id = '10050000-0000-4000-8000-0000000000f1' and index = 3;
create temp table kucuk1005 (ad text primary key, k bigint, e jsonb);
grant all on kucuk1005 to authenticated;
do $$ begin
  assert not has_function_privilege('anon', 'public.gun_ekle(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.gun_eklemeyi_geri_al(uuid, date)', 'execute'), '#1005: anon çağıramaz';
end $$;
set role authenticated;

-- KK4 · trip_id: kayıttaki anlık görüntü başka geziyi gösterse de gün kilitlenen geziye (kaydın gezisi) döner.
select pg_temp.as_user(:KM);
insert into kucuk1005 (ad, k) select 'k2', public.gunu_kaldir(id) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1' and index = 2;
do $$ begin
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-08', '#1005: kaldırma bitişi kısalttı';
  assert ((select old from public.changes where id = (select k from kucuk1005 where ad = 'k2')) ->> 'bitis_sonra')::date = date '2027-01-08',
    '#1005 KK4: kayıt kaldırmanın bıraktığı bitişi taşır';
end $$;
reset role;
update public.changes set old = jsonb_set(old, '{gun,trip_id}', '"10050000-0000-4000-8000-0000000000f2"')
  where id = (select k from kucuk1005 where ad = 'k2');
set role authenticated;
select pg_temp.as_user(:KM);
do $$
declare g uuid := public.gun_kaldirmayi_geri_al((select k from kucuk1005 where ad = 'k2'));
begin
  assert (select trip_id from public.days where id = g) = '10050000-0000-4000-8000-0000000000f1', '#1005 KK4: gün kilitlenen gezinin kimliğiyle geri geldi';
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1') = 3, '#1005 KK4: gezide 3 gün';
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-09', '#1005 KK4: bitiş yerindeydi → eski haline';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f2') = 2, '#1005 KK4: başka geziye gün eklenmedi';
end $$;
set role authenticated;

-- KK4 · bitiş: kaldırmadan sonra biri bitişi değiştirdiyse Geri al ona dokunmaz.
select pg_temp.as_user(:KM);
insert into kucuk1005 (ad, k) select 'k3', public.gunu_kaldir(id) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1' and index = 2;
select pg_temp.as_user(:KU);
update public.trips set end_date = '2027-01-12' where id = '10050000-0000-4000-8000-0000000000f1';
select public.gun_kaldirmayi_geri_al((select k from kucuk1005 where ad = 'k3'));
do $$ begin
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1') = 3, '#1005 KK4: gün geri geldi';
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-12', '#1005 KK4: arada değişen bitişe dokunulmadı';
end $$;
reset role;
update public.trips set end_date = '2027-01-09' where id = '10050000-0000-4000-8000-0000000000f1';
set role authenticated;

-- KK5 · gün ekleme: yalnız üye; bitiş bir gün uzar; yeni gün son günün otelinden; akışta tek satır ("gün ekledi").
select pg_temp.as_user(:KN);
select pg_temp.hata_bekle($$select public.gun_ekle('10050000-0000-4000-8000-0000000000f1')$$, '42501');
select pg_temp.as_user(:KM);
insert into kucuk1005 (ad, e) values ('e4', public.gun_ekle('10050000-0000-4000-8000-0000000000f1'));
do $$
declare
  t uuid := '10050000-0000-4000-8000-0000000000f1';
  e jsonb := (select e from kucuk1005 where ad = 'e4');
  g public.days;
  satir public.changes;
begin
  select * into g from public.days where id = (e ->> 'id')::uuid;
  assert e ->> 'index' = '4' and e ->> 'bitis' = '2027-01-09', '#1005 KK5: dönen numara ve eklemeden önceki bitiş: ' || e::text;
  assert g.trip_id = t and g.index = 4 and g.date = date '2027-01-10', '#1005 KK5: 4. gün, tarihi sırayı izler';
  assert g.start_stay_id = '10050000-0000-4000-8000-0000000000c1' and g.end_stay_id = '10050000-0000-4000-8000-0000000000c1', '#56: son günün otelinden';
  assert (select end_date from public.trips where id = t) = date '2027-01-10', '#1005 KK5: bitiş bir gün uzadı';
  select * into satir from public.changes where trip_id = t and entity = 'days' and entity_id = g.id::text and field is null;
  assert satir.grup is null and satir.user_id = 'aaaaaaaa-1005-0000-0000-000000000002', '#1005 KK5: akışta "gün ekledi"';
  assert (select count(*) from public.changes where trip_id = t and at = satir.at and grup is null) = 1, '#1005 KK5: akışta tek satır';
  assert exists (select 1 from public.changes where trip_id = t and entity = 'trips' and field = 'end_date' and grup = satir.id), '#1005 KK5: bitiş satırı eklemeye bağlı';
end $$;
-- Eklemenin Geri al'ı: üye olmayan yapamaz; gün gider, bitiş eklemeden önceki değere döner; akışta tek kayıt.
select pg_temp.as_user(:KN);
select pg_temp.hata_bekle($$select public.gun_eklemeyi_geri_al(((select e from kucuk1005 where ad = 'e4') ->> 'id')::uuid, '2027-01-09')$$, '42501');
select pg_temp.as_user(:KU);
update kucuk1005 set k = public.gun_eklemeyi_geri_al((e ->> 'id')::uuid, (e ->> 'bitis')::date) where ad = 'e4';
do $$
declare
  t uuid := '10050000-0000-4000-8000-0000000000f1';
  k bigint := (select k from kucuk1005 where ad = 'e4');
begin
  assert (select count(*) from public.days where trip_id = t) = 3, '#1005 KK5: eklenen gün gitti';
  assert (select end_date from public.trips where id = t) = date '2027-01-09', '#1005 KK5: bitiş eski haline';
  assert (select entity from public.changes where id = k) = 'gun_kaldir', '#1005 KK5: geri alma tek kayıt';
  assert (select count(*) from public.changes where trip_id = t and grup is null and at = (select at from public.changes where id = k)) = 1, '#1005 KK5: akışta tek satır';
end $$;

-- KK5 · arada biri bitişi değiştirdiyse eklemenin Geri al'ı ona dokunmaz.
insert into kucuk1005 (ad, e) values ('e5', public.gun_ekle('10050000-0000-4000-8000-0000000000f1'));
update public.trips set end_date = '2027-01-20' where id = '10050000-0000-4000-8000-0000000000f1';
select public.gun_eklemeyi_geri_al(((select e from kucuk1005 where ad = 'e5') ->> 'id')::uuid, '2027-01-09');
do $$ begin
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1') = 3, '#1005 KK5: eklenen gün gitti';
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-20', '#1005 KK5: değişen bitişe dokunulmadı';
end $$;

-- KK5 · eski gezi (7–15 Ocak, 3 gün): ekleme bitişi değiştirmez (yeni gün aralıkta), Geri al bitişi öne çekmez.
select pg_temp.as_user(:KM);
insert into kucuk1005 (ad, e) values ('e6', public.gun_ekle('10050000-0000-4000-8000-0000000000f3'));
do $$ begin
  assert (select date from public.days where id = ((select e from kucuk1005 where ad = 'e6') ->> 'id')::uuid) = date '2027-01-10', '#1005 KK5: eski gezide 4. gün';
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f3') = date '2027-01-15', '#1005 KK5: eski gezide bitiş yerinde';
end $$;
select public.gun_eklemeyi_geri_al((e ->> 'id')::uuid, (e ->> 'bitis')::date) from kucuk1005 where ad = 'e6';
do $$ begin
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f3') = 3, '#1005 KK5: eski gezide eklenen gün gitti';
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f3') = date '2027-01-15', '#1005 KK5: Geri al bitişi öne çekmedi';
end $$;
-- Başlangıçtan önceki bir "eski bitiş" kabul edilmez (bitiş yerinde kalır).
update public.trips set end_date = '2027-01-09' where id = '10050000-0000-4000-8000-0000000000f1';
insert into kucuk1005 (ad, e) values ('e7', public.gun_ekle('10050000-0000-4000-8000-0000000000f1'));
select public.gun_eklemeyi_geri_al(((select e from kucuk1005 where ad = 'e7') ->> 'id')::uuid, '2026-12-01');
do $$ begin
  assert (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-10', '#1005: geçersiz eski bitiş yok sayıldı';
end $$;

-- KK-ek1 · sırasız geri al: 3 gün (7–9 Ocak); önce 3. gün, sonra (başka üye) 2. gün kaldırılır; önce 3. günün kaldırılması geri
-- alınır (numara sona çekilir: 2; tarih numaradan 8 Ocak; bitiş son günden önce kalmaz), sonra 2. gününki (eski yerine, 3. gün
-- 9 Ocak'a kayar; bitiş 9 Ocak). Tarihler her adımda numarayla tutarlı.
reset role;
update public.trips set end_date = '2027-01-09' where id = '10050000-0000-4000-8000-0000000000f1';
insert into kucuk1005 (ad, e) select 's' || index, jsonb_build_object('id', id) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1';
set role authenticated;
select pg_temp.as_user(:KU);
update kucuk1005 set k = public.gunu_kaldir((e ->> 'id')::uuid) where ad = 's3';
select pg_temp.as_user(:KM);
update kucuk1005 set k = public.gunu_kaldir((e ->> 'id')::uuid) where ad = 's2';
do $$ begin
  assert (select count(*) from public.days where trip_id = '10050000-0000-4000-8000-0000000000f1') = 1
     and (select end_date from public.trips where id = '10050000-0000-4000-8000-0000000000f1') = date '2027-01-07', '#1005 KK-ek1: iki kaldırma sonrası tek gün, bitiş 7 Ocak';
end $$;
select pg_temp.as_user(:KU);
select public.gun_kaldirmayi_geri_al((select k from kucuk1005 where ad = 's3'));
do $$
declare
  t uuid := '10050000-0000-4000-8000-0000000000f1';
  s3 uuid := ((select e from kucuk1005 where ad = 's3') ->> 'id')::uuid;
begin
  assert (select index from public.days where id = s3) = 2 and (select date from public.days where id = s3) = date '2027-01-08',
    '#1005 KK-ek1: sona çekilen günün tarihi numaradan: ' || (select date from public.days where id = s3)::text;
  assert not exists (select 1 from public.days where trip_id = t and date <> date '2027-01-07' + (index - 1)), '#1005 KK-ek1: tarihler numarayla tutarlı (1)';
  assert (select end_date from public.trips where id = t) = date '2027-01-08', '#1005 KK-ek1: bitiş son gün: ' || (select end_date from public.trips where id = t)::text;
end $$;
select public.gun_kaldirmayi_geri_al((select k from kucuk1005 where ad = 's2'));
do $$
declare
  t uuid := '10050000-0000-4000-8000-0000000000f1';
  s2 uuid := ((select e from kucuk1005 where ad = 's2') ->> 'id')::uuid;
  s3 uuid := ((select e from kucuk1005 where ad = 's3') ->> 'id')::uuid;
begin
  assert (select index from public.days where id = s2) = 2 and (select date from public.days where id = s2) = date '2027-01-08', '#1005 KK-ek1: 2. gün eski yerinde';
  assert (select index from public.days where id = s3) = 3 and (select date from public.days where id = s3) = date '2027-01-09', '#1005 KK-ek1: 3. gün 9 Ocak';
  assert not exists (select 1 from public.days where trip_id = t and date <> date '2027-01-07' + (index - 1)), '#1005 KK-ek1: tarihler numarayla tutarlı (2)';
  assert (select end_date from public.trips where id = t) = date '2027-01-09', '#1005 KK-ek1: bitiş son gün: ' || (select end_date from public.trips where id = t)::text;
end $$;
reset role;
delete from public.trips where id in ('10050000-0000-4000-8000-0000000000f1', '10050000-0000-4000-8000-0000000000f2', '10050000-0000-4000-8000-0000000000f3');

-- #995 Test kullanıcısı (KK4): `profiles.test_hesabi` yalnız sunucudan değişir; test hesabının olayları, seyahatleri ve paylaşım
-- linkleri metrik sayımlarına girmez (aynı işi yapan normal hesap girer); test hesabı yalnız üyesi olduğu seyahatleri görür;
-- `test_gezilerini_temizle()` yalnız test hesabının SAHİBİ olduğu seyahatleri siler, test olmayan hesapta hiçbir şey yapmaz.
reset role;
\set T995 '''99500000-0000-4000-8000-0000000000a1'''
\set N995 '''99500000-0000-4000-8000-0000000000a2'''
\set O995 '''99500000-0000-4000-8000-0000000000a3'''
insert into auth.users (id, is_anonymous) values (:T995, false), (:N995, false), (:O995, false);
insert into public.profiles (id, name, username) values (:O995, 'Başkası', 'baskasi_995');
-- Sunucu (postgres / service_role) test hesabını işaretler.
insert into public.profiles (id, name, username, test_hesabi) values (:T995, 'Test Kullanıcısı', 'test_kullanicisi_995', true);
set role service_role;
update public.profiles set name = 'Test Kullanıcısı' where id = :T995;
update public.profiles set test_hesabi = true where id = :T995;
reset role;
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz) values
  ('99500000-0000-4000-8000-000000000003', :O995, 'ChIJ-995-o', 'Bolu', 40.73, 31.61, 'Europe/Istanbul');
insert into public.members (trip_id, user_id, display_name, role) values ('99500000-0000-4000-8000-000000000003', :T995, 'Test', 'member');

set role authenticated;
-- Normal hesap kendini test hesabı yapamaz: profil eklerken de, sonradan da.
select pg_temp.as_user(:N995);
select pg_temp.hata_bekle($$insert into public.profiles (id, name, username, test_hesabi) values ('99500000-0000-4000-8000-0000000000a2', 'Normal', 'normal_995', true)$$, '42501');
insert into public.profiles (id, name, username) values (:N995, 'Normal', 'normal_995');
select pg_temp.hata_bekle($$update public.profiles set test_hesabi = true where id = auth.uid()$$, '42501');
update public.profiles set name = 'Normal Kişi' where id = auth.uid();
do $$ begin
  assert not (select test_hesabi from public.profiles where id = auth.uid()), '#995 KK4: normal hesap test_hesabi true yapamaz';
  assert (select name from public.profiles where id = auth.uid()) = 'Normal Kişi', '#995: diğer profil alanları değişir';
end $$;
-- Test hesabı da işaretini kaldıramaz; kendi adını değiştirebilir.
select pg_temp.as_user(:T995);
select pg_temp.hata_bekle($$update public.profiles set test_hesabi = false where id = auth.uid()$$, '42501');
update public.profiles set name = 'Test Kullanıcısı 2' where id = auth.uid();
do $$ begin assert (select test_hesabi from public.profiles where id = auth.uid()), '#995 KK4: işaret yerinde'; end $$;
-- Sayım görünümleri istemciye kapalı.
select pg_temp.hata_bekle($$select count(*) from public.sayim_olaylari$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.sayim_seyahatleri$$, '42501');
select pg_temp.hata_bekle($$select count(*) from public.sayim_paylasimlari$$, '42501');

-- Metrikler: önce/sonra farkı (önceki testlerin satırları da sayılır).
select pg_temp.as_email(:E, 'yonetici@example.com');
create temp table once_995 as select public.yonetim_genel(7) as g, public.yonetim_paylasim_hunisi(7) as p, public.yonetim_olcum_hunisi(7) as o,
  public.gezi_alinma_sayisi('33333333-3333-4333-8333-000000000001') as alinma;
reset role;
grant select on once_995 to authenticated;
set role authenticated;

-- Test hesabı gerçek kullanıcı gibi: seyahat kurar, olay yazar, paylaşım linki açar.
select pg_temp.as_user(:T995);
-- Seyahat kimliği sunucuda üretilir (trips_kimlik_sunucuda); dönen kimlik psql değişkenine alınır.
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz) values
  (:T995, 'ChIJ-995-t', 'Bolu', 40.73, 31.61, 'Europe/Istanbul') returning id as t995 \gset
select set_config('test.t995', :'t995', false);
insert into public.olaylar (tur, hedef_id, meta) values
  ('plan_kuruldu', current_setting('test.t995')::uuid, '{"sure_sn": 40, "ilk_acilistan_sn": 60}'),
  ('gezi_alindi', '33333333-3333-4333-8333-000000000001', jsonb_build_object('seyahat', current_setting('test.t995'))),
  ('yol_acildi', current_setting('test.t995')::uuid, '{"tur": "araba", "kisi": 2}');
insert into public.gezi_paylasim (trip_id) values (current_setting('test.t995')::uuid);
insert into public.olaylar (tur, hedef_id)
  select 'paylasimdan_alindi', g.id from public.gezi_paylasim g where g.trip_id = current_setting('test.t995')::uuid;
-- KK4: yalnız üyesi olduğu seyahatleri görür (kendi + üye olduğu); başkasının seyahati görünmez.
do $$ begin
  assert (select count(*) from public.trips) = 2, '#995 KK4: test hesabı kendi ve üyesi olduğu seyahati görür: ' || (select count(*) from public.trips);
  assert not exists (select 1 from public.trips where owner_id not in ('99500000-0000-4000-8000-0000000000a1', '99500000-0000-4000-8000-0000000000a3')),
    '#995 KK4: başka seyahat görünmez';
end $$;
-- Denetim: aynı işi normal hesap yapınca sayılır.
select pg_temp.as_user(:N995);
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz) values
  (:N995, 'ChIJ-995-n', 'Bolu', 40.73, 31.61, 'Europe/Istanbul') returning id as n995 \gset
select set_config('test.n995', :'n995', false);
insert into public.olaylar (tur, hedef_id, meta) values ('plan_kuruldu', :'n995', '{"sure_sn": 50, "ilk_acilistan_sn": 70}');

select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o once_995;
  g jsonb := public.yonetim_genel(7);
  p jsonb := public.yonetim_paylasim_hunisi(7);
  ol jsonb := public.yonetim_olcum_hunisi(7);
begin
  select * into o from once_995;
  assert (g #>> '{plan,sayi}')::int - (o.g #>> '{plan,sayi}')::int = 1, format('#995 KK4: plan sayısına yalnız normal hesap girer: %s → %s', o.g -> 'plan', g -> 'plan');
  assert (g #>> '{davet,kurulan}')::int - (o.g #>> '{davet,kurulan}')::int = 1, format('#995 KK4: kurulan seyahate test seyahati girmez: %s → %s', o.g -> 'davet', g -> 'davet');
  assert (g #>> '{gezi,sayi}')::int = (o.g #>> '{gezi,sayi}')::int, '#995 KK4: test hesabının gezi alımı sayılmaz';
  assert (p ->> 'link')::int = (o.p ->> 'link')::int and (p ->> 'alinan')::int = (o.p ->> 'alinan')::int, format('#995 KK4: paylaşım hunisi: %s → %s', o.p, p);
  assert (ol #>> '{yol,acildi}')::int = (o.o #>> '{yol,acildi}')::int, '#995 KK4: yol olayı sayılmaz';
  assert (ol #>> '{ilk_acilis,n}')::int - (o.o #>> '{ilk_acilis,n}')::int = 1, format('#995 KK4: ilk açılış ölçümüne yalnız normal hesap: %s → %s', o.o, ol);
  assert public.gezi_alinma_sayisi('33333333-3333-4333-8333-000000000001') = o.alinma, '#995 KK4: gezinin alınma sayısı değişmez';
end $$;

-- #1001 KK2: ana sayfa "en çok alınan" seçimi test hesabının alımlarını saymaz. Test hesabı, şu an birinci olmayan
-- yayındaki bir geziyi birinciden daha çok kez alır; seçim değişmez. Denetim: aynı alımları normal hesap yapınca değişir.
reset role;
select public.ana_sayfa_en_cok_alinan() as ilk_1001 \gset
select g.id as rakip_1001
  from public.geziler g join public.sehirler s on s.id = g.sehir_id
  where g.yayin and s.yayin and (g.yayin_at is null or g.yayin_at <= now()) and g.id <> :'ilk_1001'
  order by g.created_at limit 1 \gset
-- Birinciyi geçmeye yetecek alım sayısı: son 30 gündeki en yüksek gezi_alindi sayısının bir fazlası.
select coalesce(max(n), 0) + 1 as adet_1001
  from (select count(*) as n from public.olaylar where tur = 'gezi_alindi' and created_at > now() - interval '30 days' group by hedef_id) x \gset
select set_config('test.rakip_1001', :'rakip_1001', false), set_config('test.ilk_1001', :'ilk_1001', false),
  set_config('test.adet_1001', :'adet_1001', false);
set role authenticated;
select pg_temp.as_user(:T995);
insert into public.olaylar (tur, hedef_id, meta)
  select 'gezi_alindi', current_setting('test.rakip_1001')::uuid, jsonb_build_object('seyahat', 'test-' || i)
  from generate_series(1, current_setting('test.adet_1001')::int) i;
do $$ begin
  assert (select count(*) from public.olaylar where tur = 'gezi_alindi' and meta ->> 'seyahat' like 'test-%')
    = current_setting('test.adet_1001')::int, '#1001 KK2: test hesabının alımları yazıldı';
end $$;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.ana_sayfa_en_cok_alinan() = current_setting('test.ilk_1001')::uuid,
    format('#1001 KK2: test hesabının %s alımı "en çok alınan"ı değiştirmez', current_setting('test.adet_1001'));
end $$;
select pg_temp.as_user(:N995);
insert into public.olaylar (tur, hedef_id, meta)
  select 'gezi_alindi', current_setting('test.rakip_1001')::uuid, jsonb_build_object('seyahat', 'normal-' || i)
  from generate_series(1, current_setting('test.adet_1001')::int) i;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.ana_sayfa_en_cok_alinan() = current_setting('test.rakip_1001')::uuid,
    '#1001 KK2 denetim: aynı alımları normal hesap yapınca "en çok alınan" değişir';
end $$;

-- Temizlik: test olmayan hesapta hiçbir şey silmez.
select pg_temp.as_user(:N995);
do $$ begin
  assert public.test_gezilerini_temizle() = 0, '#995 KK4: normal hesapta temizlik 0';
  assert exists (select 1 from public.trips where id = current_setting('test.n995')::uuid), '#995 KK4: normal hesabın seyahati yerinde';
end $$;
-- Test hesabı: yalnız sahibi olduğu seyahat silinir; üyesi olduğu başkasının seyahati ve diğer seyahatler kalır.
select pg_temp.as_user(:T995);
do $$ begin assert public.test_gezilerini_temizle() = 1, '#995 KK4: test hesabı kendi seyahatini siler'; end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.trips where id = current_setting('test.t995')::uuid), '#995 KK4: test seyahati silindi';
  assert exists (select 1 from public.trips where id = '99500000-0000-4000-8000-000000000003'), '#995 KK4: üyesi olunan başkasının seyahati kalır';
  assert exists (select 1 from public.trips where id = current_setting('test.n995')::uuid), '#995 KK4: normal hesabın seyahati kalır';
  assert exists (select 1 from public.members where trip_id = '99500000-0000-4000-8000-000000000003' and user_id = '99500000-0000-4000-8000-0000000000a1'),
    '#995 KK4: başkasının seyahatindeki üyelik silinmez';
  assert (select count(*) from public.trips where owner_id is null or owner_id::text not like '99500000-%') > 0, '#995: önceki testlerin seyahatleri yerinde';
end $$;
set role anon;
select pg_temp.as_user(null);
select pg_temp.hata_bekle($$select public.test_gezilerini_temizle()$$, '42501');
reset role;
delete from public.trips where owner_id in (:T995, :N995, :O995);
delete from auth.users where id in (:T995, :N995, :O995);

-- #602 KK8: koordinatı boşalmış bitmiş seyahatin şehir etiketi kendi verimizle ile döner (`il_etiketten`):
-- "Kapadokya" (rehber bölgesi) Nevşehir'i, "Bodrum" yayındaki il listesinin ilçesiyle Muğla'yı, "Ortahisar, Nevşehir" etiketteki
-- il adıyla Nevşehir'i sayar. "Merkez", resmî listede belirsiz "Kemer" (listelerimizde yalnız Antalya'da olsa da), taslak
-- listedeki ve gizli önerideki ilçe, bilinmeyen ad sayılmaz. Koordinat varsa etiketten önce gelir.
-- KK9: `profil_rozetleri` tek kişi için okunurken `gezilen` bütün kullanıcılar için hesaplanmaz (CTE Scan yok, members dizini).
\set K1 '''60200000-0000-4000-8000-0000000000a1'''
insert into auth.users (id, is_anonymous) values (:K1, false);
insert into public.profiles (id, name, username) values (:K1, 'Kaan', 'kaan602');
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values
  ('mugla', 'Muğla', true, now()), ('antalya', 'Antalya', true, now()), ('nevsehir', 'Nevşehir', true, now()),
  ('rize', 'Rize', true, now()), ('trabzon', 'Trabzon', true, now());
insert into public.il_listeleri (il_slug, il) values ('artvin', 'Artvin');
insert into public.il_oneriler (il_slug, sira, ad, kategori, ilce, gorunur) values
  ('mugla', 1, 'Kale', 'tarih', 'Bodrum', true), ('antalya', 1, 'Plaj', 'doga', 'Kemer', true),
  ('nevsehir', 1, 'Vadi', 'doga', 'Merkez', true), ('rize', 1, 'Çay', 'manzara', 'Merkez', true),
  ('trabzon', 1, 'Yayla', 'doga', 'Ortahisar', true), ('rize', 2, 'Gizli', 'doga', 'Fındıklı', false),
  ('artvin', 1, 'Taslak', 'doga', 'Hopa', true),
  -- #1147 KK2: tek harfli ilçe adı (kısa parça süzgeci olmasa "A" Trabzon'u bulurdu).
  ('trabzon', 2, 'Tek harf', 'doga', 'A', true);
insert into public.trips (id, owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
select ('60200000-0000-4000-8000-0000000000' || lpad(x.n::text, 2, '0'))::uuid, :K1, 'ChIJ-602-' || x.n, x.etiket, 'TR', x.lat, x.lng,
  'Europe/Istanbul', current_date - 10 * x.n, current_date - 10 * x.n
from (values (1, 'Kapadokya', null::float8, null::float8), (2, 'Bodrum, Muğla, Türkiye', null, null),
  (3, 'Ortahisar, Nevşehir', null, null), (4, 'Merkez', null, null), (5, 'Kemer', null, null), (6, 'Fındıklı', null, null),
  (7, 'Hopa', null, null), (8, 'Bilinmeyen Kasaba', null, null), (9, 'Kapadokya', 41.0, 29.0)) x (n, etiket, lat, lng);
do $$
declare
  satir text;
  plan text := '';
begin
  assert public.il_etiketten('Bodrum') = 48 and public.il_etiketten('Kemer, Antalya') = 7 and public.il_etiketten('Göreme') = 50
    and public.il_etiketten(null) is null, '#602 KK8: il_etiketten';
  -- #1137 KK2: parça sırası uygulamadaki `ilEslesmesi` gibi; iki ili gösteren etikette ilk parçanın ili (bölge önce değil).
  -- İl adı yine her parçadan önce gelir.
  -- #1147 KK1: "Bodrum, Göreme" (ilçe önde, belde arkada) eski sırada (önce bütün parçalarda bölge/belde) Nevşehir'di.
  assert public.il_etiketten('Bodrum, Kapadokya') = 48 and public.il_etiketten('Kapadokya, Bodrum') = 50
    and public.il_etiketten('Bodrum, Göreme') = 48 and public.il_etiketten('Bodrum, Nevşehir') = 50,
    '#1137 KK2: parça sırası: ' || concat_ws(' ', public.il_etiketten('Bodrum, Kapadokya'), public.il_etiketten('Kapadokya, Bodrum'),
      public.il_etiketten('Bodrum, Göreme'), public.il_etiketten('Bodrum, Nevşehir'));
  -- #1147 KK2: 2 karakterden kısa parça uygulamadaki gibi atılır; tek harfli "A" ilçesi (Trabzon) sayılmaz.
  assert public.il_etiketten('A, Kapadokya') = 50 and public.il_etiketten(' A ') is null and public.il_etiketten('A') is null,
    '#1147 KK2: kısa parça: ' || concat_ws(' ', public.il_etiketten('A, Kapadokya'), coalesce(public.il_etiketten(' A ')::text, 'null'),
      coalesce(public.il_etiketten('A')::text, 'null'));
  -- #1137 KK1, #1147 KK4: `gidilen_iller` planında `il_etiketten` bir kez, `il_bul` kol başına bir kez (şehir ve durak) geçer
  -- (seçimde ve süzgeçte ayrı ayrı hesaplanmaz).
  for satir in execute 'explain verbose select * from public.gidilen_iller' loop
    plan := plan || satir || E'\n';
  end loop;
  assert (length(plan) - length(replace(plan, 'il_etiketten(', ''))) / length('il_etiketten(') = 1, '#1137 KK1: tek çağrı: ' || plan;
  assert (length(plan) - length(replace(plan, 'il_bul(', ''))) / length('il_bul(') = 2, '#1147 KK4: kol başına tek il_bul: ' || plan;
  plan := '';
  -- 48 Bodrum, 50 Kapadokya ve Ortahisar, Nevşehir; 34 koordinatlı "Kapadokya" seyahati (İstanbul koordinatı) etiketten önce.
  assert (select array_agg(plaka order by plaka) from public.gidilen_iller where user_id = '60200000-0000-4000-8000-0000000000a1')
    = array[34, 48, 50]::smallint[], '#602 KK8: gidilen: ' || (select array_agg(plaka order by plaka) from public.gidilen_iller
      where user_id = '60200000-0000-4000-8000-0000000000a1')::text;
  for satir in execute 'explain select * from public.profil_rozetleri where user_id = ''60200000-0000-4000-8000-0000000000a1''' loop
    plan := plan || satir || E'\n';
  end loop;
  assert plan not like '%CTE Scan%' and plan like '%user_id = pr.id%', '#602 KK9: gezilen kişiye göre süzülür: ' || plan;
end $$;
select pg_temp.as_user(:K1);
set role authenticated;
do $$ begin
  assert public.profil_ozeti(auth.uid()) -> 'gidilen' = '[34, 48, 50]'::jsonb,
    '#602 KK8: profil haritası: ' || (public.profil_ozeti(auth.uid()) -> 'gidilen')::text;
end $$;
select pg_temp.hata_bekle($$select public.il_etiketten('Bodrum')$$, '42501');
reset role;
delete from public.trips where owner_id = :K1;
delete from public.il_listeleri where il_slug in ('mugla', 'antalya', 'nevsehir', 'rize', 'trabzon', 'artvin');
delete from auth.users where id = :K1;

-- #1194 KK1 · KK2 · KK3: günün durak sırası tek çağrıda, tek işlemde (`durak_sirasi_yaz`, security invoker). Üye (sahip ya da
-- katılan) yazar; bir durak yazılamazsa (başka günün, yinelenen, olmayan) hiçbiri değişmez; üye olmayan hiçbir şeyi
-- değiştiremez (görmediği gün → 42501; kendi gününe başkasının durağı → hiçbiri). log_change her durak için order_key satırını
-- yazar (aynı `at`, grupsuz).
reset role;
\set SU '''11940000-0000-4000-8000-0000000000a1'''
\set SM '''11940000-0000-4000-8000-0000000000a2'''
\set SN '''11940000-0000-4000-8000-0000000000a3'''
insert into auth.users (id, is_anonymous) values (:SU, false), (:SM, false), (:SN, false);
insert into public.profiles (id, name, username) values (:SU, 'Sira', 'sira1194'), (:SM, 'Uye', 'uye1194'), (:SN, 'Yabanci', 'yabanci1194');
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('11940000-0000-4000-8000-0000000000f1', :SU, 'ChIJ-sira-1194', 'Sıra', 39.77, 30.52, 'Europe/Istanbul', '2026-11-02', '2026-11-03'),
  ('11940000-0000-4000-8000-0000000000f2', :SN, 'ChIJ-sira-1194-b', 'Başka', 39.77, 30.52, 'Europe/Istanbul', '2026-11-02', '2026-11-02');
insert into public.members (trip_id, user_id, display_name) values ('11940000-0000-4000-8000-0000000000f1', :SM, 'Uye');
insert into public.places (id, trip_id, place_id, lat, lng, default_minutes, added_by) values
  ('11940000-0000-4000-8000-0000000000b1', '11940000-0000-4000-8000-0000000000f1', 'ChIJ-sira-A-1194', 39.77, 30.52, 60, :SU),
  ('11940000-0000-4000-8000-0000000000b2', '11940000-0000-4000-8000-0000000000f1', 'ChIJ-sira-B-1194', 39.77, 30.52, 60, :SU),
  ('11940000-0000-4000-8000-0000000000b3', '11940000-0000-4000-8000-0000000000f1', 'ChIJ-sira-C-1194', 39.77, 30.52, 60, :SU),
  ('11940000-0000-4000-8000-0000000000b4', '11940000-0000-4000-8000-0000000000f1', 'ChIJ-sira-D-1194', 39.77, 30.52, 60, :SU);
insert into public.stops (id, trip_id, day_id, place_ref, order_key, minutes)
select x.id::uuid, '11940000-0000-4000-8000-0000000000f1', d.id, x.p::uuid, x.k, 60
from (values ('11940000-0000-4000-8000-0000000000d1', '11940000-0000-4000-8000-0000000000b1', 'a0', 1),
             ('11940000-0000-4000-8000-0000000000d2', '11940000-0000-4000-8000-0000000000b2', 'a1', 1),
             ('11940000-0000-4000-8000-0000000000d3', '11940000-0000-4000-8000-0000000000b3', 'a2', 1),
             ('11940000-0000-4000-8000-0000000000d4', '11940000-0000-4000-8000-0000000000b4', 'a0', 2)) x (id, p, k, gun)
join public.days d on d.trip_id = '11940000-0000-4000-8000-0000000000f1' and d.index = x.gun;
create function pg_temp.sira_1194() returns text
language sql as $$
  select string_agg(right(s.id::text, 2), ',' order by s.order_key) from public.stops s
  where s.trip_id = '11940000-0000-4000-8000-0000000000f1'
    and s.day_id = (select id from public.days where trip_id = '11940000-0000-4000-8000-0000000000f1' and index = 1);
$$;
create function pg_temp.gun_1194(i integer) returns text
language sql as $$
  select id::text from public.days where trip_id = '11940000-0000-4000-8000-0000000000f1' and index = i;
$$;
grant execute on function pg_temp.sira_1194(), pg_temp.gun_1194(integer) to authenticated;
-- Anonim rol çağıramaz.
set role anon;
select pg_temp.hata_bekle($$select public.durak_sirasi_yaz('11940000-0000-4000-8000-0000000000f1', '[]')$$, '42501');
-- Katılan üye yazar: tek çağrıda d3, d1, d2.
set role authenticated;
select pg_temp.as_user(:SM);
select public.durak_sirasi_yaz(pg_temp.gun_1194(1)::uuid,
  '[{"id": "11940000-0000-4000-8000-0000000000d3", "order_key": "b0"},
    {"id": "11940000-0000-4000-8000-0000000000d1", "order_key": "b1"},
    {"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "b2"}]');
do $$
declare
  t uuid := '11940000-0000-4000-8000-0000000000f1';
begin
  assert pg_temp.sira_1194() = 'd3,d1,d2', '#1194 KK1: üye sırayı yazar: ' || pg_temp.sira_1194();
  -- KK3: satır tetikleyicisi her durak için bir order_key satırı yazar; aynı işlem → aynı an, grupsuz (akışta görünür).
  assert (select count(*) from public.changes where trip_id = t and entity = 'stops' and field = 'order_key') = 3,
    '#1194 KK3: her durak için bir order_key satırı';
  assert (select count(distinct at) from public.changes where trip_id = t and entity = 'stops' and field = 'order_key') = 1,
    '#1194 KK3: tek işlem, tek an';
  assert (select bool_and(grup is null and user_id = auth.uid()) from public.changes where trip_id = t and field = 'order_key'),
    '#1194 KK3: yazanın kimliği, grupsuz';
end $$;
-- Sahip de yazar; değişmeyen anahtar log yazmaz.
select pg_temp.as_user(:SU);
select public.durak_sirasi_yaz(pg_temp.gun_1194(1)::uuid,
  '[{"id": "11940000-0000-4000-8000-0000000000d1", "order_key": "b0"},
    {"id": "11940000-0000-4000-8000-0000000000d3", "order_key": "b1"},
    {"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "b2"}]');
do $$ begin
  assert pg_temp.sira_1194() = 'd1,d3,d2', '#1194 KK1: sahip yazar: ' || pg_temp.sira_1194();
  assert (select count(*) from public.changes where trip_id = '11940000-0000-4000-8000-0000000000f1' and field = 'order_key') = 5,
    '#1194 KK3: yalnız değişen iki durak loglanır';
end $$;
-- KK1: yarıda kalan yazım — biri yazılamazsa hiçbiri değişmez (başka günün durağı, yinelenen, olmayan durak).
select pg_temp.hata_bekle(format($$select public.durak_sirasi_yaz(%L,
  '[{"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c0"},
    {"id": "11940000-0000-4000-8000-0000000000d1", "order_key": "c1"},
    {"id": "11940000-0000-4000-8000-0000000000d4", "order_key": "c2"}]')$$, pg_temp.gun_1194(1)), 'P0002');
select pg_temp.hata_bekle(format($$select public.durak_sirasi_yaz(%L,
  '[{"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c0"},
    {"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c1"}]')$$, pg_temp.gun_1194(1)), 'P0002');
select pg_temp.hata_bekle(format($$select public.durak_sirasi_yaz(%L,
  '[{"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c0"},
    {"id": "11940000-0000-4000-8000-00000000ffff", "order_key": "c1"}]')$$, pg_temp.gun_1194(1)), 'P0002');
select pg_temp.hata_bekle(format($$select public.durak_sirasi_yaz(%L, '[{"id": "11940000-0000-4000-8000-0000000000d2"}]')$$, pg_temp.gun_1194(1)), '22023');
select pg_temp.hata_bekle(format($$select public.durak_sirasi_yaz(%L, '{}')$$, pg_temp.gun_1194(1)), '22023');
do $$ begin
  assert pg_temp.sira_1194() = 'd1,d3,d2', '#1194 KK1: hata sonrası sıra eski: ' || pg_temp.sira_1194();
  assert (select order_key from public.stops where id = '11940000-0000-4000-8000-0000000000d4') = 'a0', '#1194 KK1: öbür gün aynı';
  assert (select count(*) from public.changes where trip_id = '11940000-0000-4000-8000-0000000000f1' and field = 'order_key') = 5,
    '#1194 KK3: başarısız yazım log bırakmaz';
end $$;
-- KK2: üye olmayan hiçbir şeyi değiştiremez: kendi gününe başkasının durakları → hiçbiri; görmediği gün → 42501.
select pg_temp.as_user(:SN);
select pg_temp.hata_bekle($$select public.durak_sirasi_yaz((select id from public.days where trip_id = '11940000-0000-4000-8000-0000000000f2' limit 1),
  '[{"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c0"}]')$$, 'P0002');
reset role;
create temp table sira_1194_gun (id uuid);
insert into sira_1194_gun select id from public.days where trip_id = '11940000-0000-4000-8000-0000000000f1' and index = 1;
grant select on sira_1194_gun to authenticated;
set role authenticated;
select pg_temp.hata_bekle($$select public.durak_sirasi_yaz((select id from sira_1194_gun),
  '[{"id": "11940000-0000-4000-8000-0000000000d2", "order_key": "c0"},
    {"id": "11940000-0000-4000-8000-0000000000d3", "order_key": "c1"}]')$$, '42501');
-- Doğrudan güncelleme de RLS'e takılır (0 satır); RPC aynı kuralı uygular.
update public.stops set order_key = 'z' where id = '11940000-0000-4000-8000-0000000000d2';
reset role;
do $$ begin
  assert pg_temp.sira_1194() = 'd1,d3,d2', '#1194 KK2: üye olmayan değiştiremez: ' || pg_temp.sira_1194();
  assert (select count(*) from public.changes where trip_id = '11940000-0000-4000-8000-0000000000f1' and field = 'order_key') = 5,
    '#1194 KK2: üye olmayanın denemesi log bırakmaz';
end $$;
delete from public.trips where id in ('11940000-0000-4000-8000-0000000000f1', '11940000-0000-4000-8000-0000000000f2');
delete from auth.users where id in (:SU, :SM, :SN);
-- #1206 KK3: yetkiler katalogda da korunur: anon'un execute'u yok, security invoker (yetki stops RLS'inden), search_path boş.
do $$ begin
  assert not has_function_privilege('anon', 'public.durak_sirasi_yaz(uuid, jsonb)', 'execute'), '#1206 KK3: anon çağıramaz';
  assert has_function_privilege('authenticated', 'public.durak_sirasi_yaz(uuid, jsonb)', 'execute'), '#1206 KK3: üye çağırır';
  assert (select not prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.durak_sirasi_yaz(uuid, jsonb)'::regprocedure),
    '#1206 KK3: security invoker ve search_path=""';
end $$;

-- #1170 KK1: places, stops ve days silmesi süzgeçsiz dinleniyor (#1155); replica identity varsayılan kalmalı, yoksa başka
-- gezilerin silinen satırları (not, place_id, trip_id, lat/lng) her istemciye gider.
do $$ begin
  assert (select array_agg(relname::text || '=' || relreplident::text order by relname) from pg_class
    where relnamespace = 'public'::regnamespace and relname in ('places', 'stops', 'days'))
    = array['days=d', 'places=d', 'stops=d'],
    '#1170 KK1: replica identity: ' || (select array_agg(relname::text || '=' || relreplident::text order by relname)
      from pg_class where relnamespace = 'public'::regnamespace and relname in ('places', 'stops', 'days'))::text;
end $$;

-- #1199 Bölüşüm modu ve pay sayıları: harcama_kaydet yazar (pay modunda pay sayısı zorunlu, öbür modlarda boş); eski imza modu
-- boşaltır; yalnız üyeler okur, yalnız ekleyen ya da sahip yazar (paylara doğrudan yazım yok); geri al (düzenleme · silme) mod ve
-- pay sayılarını da geri getirir.
reset role;
\set BS '''aaaaaaaa-1199-0000-0000-000000000001'''
\set BU '''aaaaaaaa-1199-0000-0000-000000000002'''
\set BV '''aaaaaaaa-1199-0000-0000-000000000003'''
\set BN '''aaaaaaaa-1199-0000-0000-000000000004'''
insert into auth.users (id, is_anonymous) values (:BS, false), (:BU, false), (:BV, false), (:BN, false);
insert into public.profiles (id, name, username) values (:BS, 'Ece', 'ece1199'), (:BU, 'Ayse', 'ayse1199'), (:BV, 'Mert', 'mert1199'), (:BN, 'Disari', 'disari1199');
set role authenticated;
select pg_temp.as_user(:BS);
insert into public.trips (owner_id, city_place_id, city_label, country_code, lat, lng, tz, start_date, end_date)
  values (:BS, 'ChIJ-bolusum1199', 'Bolusum', 'TR', 39.77, 30.52, 'Europe/Istanbul', '2026-11-20', '2026-11-22');
reset role;
select id as b_trip, invite_token as b_token from public.trips where owner_id = :BS and city_place_id = 'ChIJ-bolusum1199' \gset
select set_config('test.b_trip', :'b_trip', false);
set role authenticated;
select pg_temp.as_user(:BU);
select public.join_trip(:'b_token', 'Ayşe');
select pg_temp.as_user(:BV);
select public.join_trip(:'b_token', 'Mert');

-- KK1 · KK2: Ayşe 550 ₺'yi paya göre böler (Ece 2, Ayşe 1, Mert 2 → 220 / 110 / 220).
select pg_temp.as_user(:BU);
select public.harcama_kaydet(:'b_trip', null, 'Müze kart', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 22000, 'pay_sayisi', 2),
                    jsonb_build_object('user_id', :BU, 'pay_kurus', 11000, 'pay_sayisi', 1),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 22000, 'pay_sayisi', 2)), 'pay') as b1 \gset
select set_config('test.b1', :'b1', false);
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select bolusum_modu from public.harcamalar where id = h) = 'pay', '#1199 KK2: pay modu yazıldı';
  assert (select string_agg(pay_sayisi::text || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = h)
    = '2:22000,1:11000,2:22000', '#1199 KK2: pay sayıları ve paylar';
end $$;
-- Pay modunda pay sayısı eksik, sıfır ya da kesirli olamaz; mod yalnız esit/tutar/pay; toplam kuralı aynen geçerli.
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 10000}]', 'pay'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 10000, "pay_sayisi": 0}]', 'pay'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 10000, "pay_sayisi": 1.5}]', 'pay'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 10000}]', 'yari'), '22023');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, null, %L, 10000, %L, 10000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 9000, "pay_sayisi": 1}]', 'pay'), '23514');
-- Tutar ve Eşit modunda pay sayısı gelse de boş yazılır.
select public.harcama_kaydet(:'b_trip', null, 'Kahve', 10000, 'TRY', 10000, 'yemek', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 5000, 'pay_sayisi', 3),
                    jsonb_build_object('user_id', :BU, 'pay_kurus', 5000)), 'tutar') as b2 \gset
select set_config('test.b2', :'b2', false);
select public.harcama_kaydet(:'b_trip', null, 'Tramvay', 9000, 'TRY', 9000, 'ulasim', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 3000), jsonb_build_object('user_id', :BU, 'pay_kurus', 3000),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 3000)), 'esit') as b3 \gset
select set_config('test.b3', :'b3', false);
-- KK1: eski imza (eski uygulama sürümü) modu boş yazar.
select public.harcama_kaydet(:'b_trip', null, 'Eski', 4000, 'TRY', 4000, 'diger', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BU, 'pay_kurus', 4000))) as b4 \gset
select set_config('test.b4', :'b4', false);
do $$
begin
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b2')::uuid) = 'tutar', '#1199 KK2: tutar modu';
  assert not exists (select 1 from public.harcama_paylari where harcama_id = current_setting('test.b2')::uuid and pay_sayisi is not null),
    '#1199 KK2: tutar modunda pay sayısı boş';
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b3')::uuid) = 'esit', '#1199 KK2: eşit modu';
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b4')::uuid) is null, '#1199 KK1: eski imza modu boş';
end $$;

-- KK4: dışarıdan biri modu ve pay sayılarını göremez; üye görür.
select pg_temp.as_user(:BN);
do $$
begin
  assert not exists (select 1 from public.harcamalar where trip_id = current_setting('test.b_trip')::uuid), '#1199 KK4: dışarıdan mod görünmez';
  assert not exists (select 1 from public.harcama_paylari where trip_id = current_setting('test.b_trip')::uuid), '#1199 KK4: dışarıdan pay sayısı görünmez';
end $$;
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, %L, %L, 55000, %L, 55000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), current_setting('test.b1'), 'x', 'TRY', 'bilet', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000002", "pay_kurus": 55000, "pay_sayisi": 1}]', 'pay'), '42501');
-- KK4: Mert (üye, ekleyen değil, sahip değil) okur ama modu ve pay sayılarını değiştiremez.
select pg_temp.as_user(:BV);
do $$
begin
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b1')::uuid) = 'pay', '#1199 KK4: üye modu okur';
  assert (select pay_sayisi from public.harcama_paylari where harcama_id = current_setting('test.b1')::uuid and user_id = auth.uid()) = 2,
    '#1199 KK4: üye pay sayısını okur';
end $$;
update public.harcamalar set bolusum_modu = 'esit' where id = :'b1';
select pg_temp.hata_bekle(format('update public.harcama_paylari set pay_sayisi = 9 where harcama_id = %L', current_setting('test.b1')), '42501');
select pg_temp.hata_bekle(format('select public.harcama_kaydet(%L, %L, %L, 55000, %L, 55000, %L, %L, null, null, %L, %L)',
  current_setting('test.b_trip'), current_setting('test.b1'), 'x', 'TRY', 'bilet', 'aaaaaaaa-1199-0000-0000-000000000002',
  '[{"user_id": "aaaaaaaa-1199-0000-0000-000000000003", "pay_kurus": 55000, "pay_sayisi": 1}]', 'pay'), '42501');
do $$
begin
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b1')::uuid) = 'pay', '#1199 KK4: üye modu değiştiremez';
  assert (select sum(pay_sayisi) from public.harcama_paylari where harcama_id = current_setting('test.b1')::uuid) = 5,
    '#1199 KK4: üye pay sayısını değiştiremez';
end $$;

-- KK2 · KK3: Ayşe yalnız pay sayılarını değiştirir (Ece 4, Ayşe 2, Mert 4; oran ve tutarlar aynı).
select pg_temp.as_user(:BU);
select public.harcama_kaydet(:'b_trip', :'b1', 'Müze kart', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 22000, 'pay_sayisi', 4),
                    jsonb_build_object('user_id', :BU, 'pay_kurus', 11000, 'pay_sayisi', 2),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 22000, 'pay_sayisi', 4)), 'pay');
do $$ begin
  assert (select sum(pay_sayisi) from public.harcama_paylari where harcama_id = current_setting('test.b1')::uuid) = 10,
    '#1199 KK2: yalnız pay sayısı değişse de yazılır';
end $$;
select max(id) as b_sayi_kaydi from public.changes where entity = 'harcamalar' and entity_id = :'b1' and field = 'updated_at' \gset
-- Ardından Tutar'a geçer (300 / 100 / 150): mod 'tutar', pay sayıları boşalır.
select public.harcama_kaydet(:'b_trip', :'b1', 'Müze kart', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 30000), jsonb_build_object('user_id', :BU, 'pay_kurus', 10000),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 15000)), 'tutar');
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select bolusum_modu from public.harcamalar where id = h) = 'tutar', '#1199 KK2: mod değişti';
  assert not exists (select 1 from public.harcama_paylari where harcama_id = h and pay_sayisi is not null), '#1199 KK2: pay sayıları boşaldı';
end $$;
-- KK3: Tutar'a geçiş geri alınır → mod 'pay', pay sayıları 4 · 2 · 4 ve paylar 220 / 110 / 220.
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.b1') and field = 'bolusum_modu'));
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select bolusum_modu from public.harcamalar where id = h) = 'pay', '#1199 KK3: mod geri döndü';
  assert (select string_agg(pay_sayisi::text || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = h)
    = '4:22000,2:11000,4:22000', '#1199 KK3: pay sayıları ve paylar geri döndü: '
      || (select string_agg(coalesce(pay_sayisi::text, '-') || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = h);
end $$;
-- KK3: yalnız pay sayısı değişikliği de geri alınır (tutar alanı değişmedi; harcamanın kaydı updated_at).
select public.degisikligi_geri_al(:b_sayi_kaydi);
do $$ begin
  assert (select string_agg(pay_sayisi::text, ',' order by user_id) from public.harcama_paylari where harcama_id = current_setting('test.b1')::uuid)
    = '2,1,2', '#1199 KK3: pay sayıları ilk haline döndü';
end $$;
-- KK3: silme geri alınınca mod ve pay sayıları birlikte gelir.
delete from public.harcamalar where id = :'b1';
select public.degisikligi_geri_al((select max(id) from public.changes where entity = 'harcamalar' and entity_id = current_setting('test.b1') and new is null and field is null));
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select bolusum_modu from public.harcamalar where id = h) = 'pay', '#1199 KK3: silme geri alındı (mod)';
  assert (select string_agg(pay_sayisi::text || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = h)
    = '2:22000,1:11000,2:22000', '#1199 KK3: silme geri alındı (pay sayıları)';
end $$;
-- KK1: eski imzayla düzenlenen pay harcaması eski çıkarıma döner (mod ve pay sayıları boş).
select public.harcama_kaydet(:'b_trip', :'b1', 'Müze kart', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 22000), jsonb_build_object('user_id', :BU, 'pay_kurus', 11000),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 22000)));
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select bolusum_modu from public.harcamalar where id = h) is null, '#1199 KK1: eski imza modu boşaltır';
  assert not exists (select 1 from public.harcama_paylari where harcama_id = h and pay_sayisi is not null), '#1199 KK1: eski imza pay sayılarını boşaltır';
end $$;

-- #1226 KK2: bölüşüm modu doğrudan yazımla değişmez (harcamalar_guard); ekleyen (Ayşe) de sahip (Ece) de harcamalar_update
-- politikasıyla modu yazamaz, yeni harcamayı modla doğrudan ekleyemez. Modu aynı bırakan doğrudan düzenleme sürer.
select pg_temp.as_user(:BU);
select pg_temp.hata_bekle(format('update public.harcamalar set bolusum_modu = %L where id = %L', 'pay', current_setting('test.b1')), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set bolusum_modu = %L where id = %L', 'esit', current_setting('test.b2')), '42501');
select pg_temp.hata_bekle(format('update public.harcamalar set bolusum_modu = null where id = %L', current_setting('test.b3')), '42501');
select pg_temp.hata_bekle(format(
  'insert into public.harcamalar (trip_id, aciklama, tutar_kurus, para_birimi, tl_kurus, kategori, odeyen_id, olusturan, bolusum_modu) values (%L, %L, 100, %L, 100, %L, %L, %L, %L)',
  current_setting('test.b_trip'), 'x', 'TRY', 'diger', 'aaaaaaaa-1199-0000-0000-000000000002', 'aaaaaaaa-1199-0000-0000-000000000002', 'esit'), '42501');
update public.harcamalar set aciklama = 'Müze kartı' where id = :'b1';
select pg_temp.as_user(:BS);
select pg_temp.hata_bekle(format('update public.harcamalar set bolusum_modu = %L where id = %L', 'pay', current_setting('test.b1')), '42501');
do $$
begin
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b1')::uuid) is null, '#1226 KK2: doğrudan UPDATE modu değiştirmedi';
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b2')::uuid) = 'tutar', '#1226 KK2: doğrudan UPDATE tutar modunu değiştirmedi';
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b3')::uuid) = 'esit', '#1226 KK2: doğrudan UPDATE modu boşaltmadı';
  assert (select aciklama from public.harcamalar where id = current_setting('test.b1')::uuid) = 'Müze kartı', '#1226 KK2: modu aynı bırakan doğrudan düzenleme sürer';
end $$;
-- #1226 KK2: harcama_kaydet ile mod değişir (ekleyen Ayşe: Tutar → Eşit).
select pg_temp.as_user(:BU);
select public.harcama_kaydet(:'b_trip', :'b2', 'Kahve', 10000, 'TRY', 10000, 'yemek', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 5000), jsonb_build_object('user_id', :BU, 'pay_kurus', 5000)), 'esit');
do $$ begin
  assert (select bolusum_modu from public.harcamalar where id = current_setting('test.b2')::uuid) = 'esit', '#1226 KK2: harcama_kaydet modu değiştirir';
end $$;
-- #1226 KK3: gezi sahibi Ece (harcamayı ekleyen değil) harcama_kaydet ile modu (boş → Pay) ve pay sayılarını (1 · 3 · 1) değiştirir.
select pg_temp.as_user(:BS);
select public.harcama_kaydet(:'b_trip', :'b1', 'Müze kartı', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 11000, 'pay_sayisi', 1),
                    jsonb_build_object('user_id', :BU, 'pay_kurus', 33000, 'pay_sayisi', 3),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 11000, 'pay_sayisi', 1)), 'pay');
do $$
declare h uuid := current_setting('test.b1')::uuid;
begin
  assert (select olusturan from public.harcamalar where id = h) = 'aaaaaaaa-1199-0000-0000-000000000002'::uuid, '#1226 KK3: ekleyen Ayşe';
  assert (select bolusum_modu from public.harcamalar where id = h) = 'pay', '#1226 KK3: sahip modu değiştirdi';
  assert (select string_agg(pay_sayisi::text || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = h)
    = '1:11000,3:33000,1:11000', '#1226 KK3: sahip pay sayılarını değiştirdi';
end $$;
-- Ardından sahip yalnız pay sayılarını değiştirir (2 · 1 · 2), mod Pay kalır.
select public.harcama_kaydet(:'b_trip', :'b1', 'Müze kartı', 55000, 'TRY', 55000, 'bilet', :BU, null, null,
  jsonb_build_array(jsonb_build_object('user_id', :BS, 'pay_kurus', 22000, 'pay_sayisi', 2),
                    jsonb_build_object('user_id', :BU, 'pay_kurus', 11000, 'pay_sayisi', 1),
                    jsonb_build_object('user_id', :BV, 'pay_kurus', 22000, 'pay_sayisi', 2)), 'pay');
do $$ begin
  assert (select string_agg(pay_sayisi::text || ':' || pay_kurus, ',' order by user_id) from public.harcama_paylari where harcama_id = current_setting('test.b1')::uuid)
    = '2:22000,1:11000,2:22000', '#1226 KK3: sahip yalnız pay sayılarını değiştirdi';
end $$;
reset role;
delete from public.trips where id = :'b_trip';
delete from auth.users where id in (:BS, :BU, :BV, :BN);

-- ---------------------------------------------------------------- #1318 KK2: il önerisi fotoğraf adayları (yalnız admin yazar; uygulama yalnız onaylıyı okur)
\set U1318 '''13180000-0000-4000-8000-000000000001'''
insert into auth.users (id, is_anonymous) values (:U1318, false);
insert into public.il_listeleri (il_slug, il, yayinda) values ('foto-1318', 'Foto İli', true);
insert into public.il_oneriler (id, il_slug, sira, ad, kategori, osm) values
  ('13180000-0000-4000-8000-000000000011', 'foto-1318', 1, 'Göl Kıyısı', 'doga', 'way/1318'),
  ('13180000-0000-4000-8000-000000000012', 'foto-1318', 2, 'Seyir Terası', 'manzara', null);
-- Hat (postgres) yazar: OSM'le ve adla eşler; eşleşmeyen sayılır; aynı dosya ikinci kez eklenmez; bekleyeni olan yer atlanır.
do $$
declare
  a constant jsonb := '{"sira": 1, "yol": "yer/foto-1318/0123456789abcdef01234567.webp", "kaynak": "commons",
    "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:G.jpg",
    "lisans": "CC BY-SA 4.0", "yazar": "Ayşe Y.", "atif": "Foto: Ayşe Y. · CC BY-SA 4.0"}';
  b constant jsonb := '{"sira": 2, "yol": "yer/foto-1318/89abcdef0123456789abcdef.webp", "kaynak": "commons",
    "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/c/cd/H.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:H.jpg",
    "lisans": "CC0", "yazar": "Can D.", "atif": "Foto: Can D. · CC0"}';
  r jsonb;
begin
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'foto-1318', 'yerler', jsonb_build_array(
    jsonb_build_object('osm', 'way/1318', 'ad', 'Başka ad', 'oneriler', jsonb_build_array(a, b)),
    jsonb_build_object('ad', '  seyir terası ', 'oneriler', jsonb_build_array(a || '{"yol": "yer/foto-1318/aaaaaaaaaaaaaaaaaaaaaaaa.webp"}')),
    jsonb_build_object('ad', 'Olmayan Yer', 'oneriler', jsonb_build_array(a)))));
  assert r = '{"eklenen": 3, "var_olan": 0, "eslesmeyen": 1, "atlanan": 0, "hatali": 0}', '#1318 KK2: OSM ve adla eşler ' || r::text;
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'foto-1318', 'yerler', jsonb_build_array(
    jsonb_build_object('osm', 'way/1318', 'ad', 'Göl Kıyısı', 'oneriler', jsonb_build_array(a)))));
  assert r ->> 'atlanan' = '1' and r ->> 'eklenen' = '0', '#1318 KK2: bekleyeni olan yer yeni aday almaz ' || r::text;
  assert jsonb_array_length(public.icerik_yer_foto_durumu('foto-1318') -> 0 -> 'bilinen') = 2, '#1318 KK1: hat bilinen dosyaları görür';
  assert (public.icerik_yer_foto_durumu('foto-1318') -> 0 ->> 'bekleyen') = '2', '#1318 KK1: bekleyen sayısı';
end $$;
select pg_temp.hata_bekle($$select public.icerik_yer_foto_onerisi_yaz('{"il_slug": "foto-1318", "yerler": [{"ad": "Göl Kıyısı", "oneriler": [{},{},{},{}]}]}')$$, '22023');
-- NC/ND lisans, Google adresi, yanlış yol reddedilir (tablo kısıtı). Öneri satırına yalnız onaylı kopyanın adresi yazılır:
-- Google, Commons'a doğrudan bağlantı ya da kovadaki başka dosya reddedilir.
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('13180000-0000-4000-8000-000000000012', 1, 'yer/foto-1318/bbbbbbbbbbbbbbbbbbbbbbbb.webp', 'commons',
  'https://upload.wikimedia.org/x.jpg', 'https://commons.wikimedia.org/wiki/File:X.jpg', 'CC BY-NC 4.0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('13180000-0000-4000-8000-000000000012', 1, 'yer/foto-1318/bbbbbbbbbbbbbbbbbbbbbbbb.webp', 'commons',
  'https://lh3.googleusercontent.com/p/x', 'https://commons.wikimedia.org/wiki/File:X.jpg', 'CC0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('13180000-0000-4000-8000-000000000012', 1, 'gezi/foto-1318/bbbbbbbbbbbbbbbbbbbbbbbb.webp', 'commons',
  'https://upload.wikimedia.org/x.jpg', 'https://commons.wikimedia.org/wiki/File:X.jpg', 'CC0', 'Y', 'Foto: Y')$$, '23514');
select pg_temp.hata_bekle($$update public.il_oneriler set foto_url = 'https://lh3.googleusercontent.com/p/x',
  foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:X.jpg"}' where il_slug = 'foto-1318'$$, '23514');
select pg_temp.hata_bekle($$update public.il_oneriler set foto_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg',
  foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:G.jpg"}' where il_slug = 'foto-1318'$$, '23514');
select pg_temp.hata_bekle($$update public.il_oneriler set foto_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/geziler/x.webp',
  foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:G.jpg"}' where il_slug = 'foto-1318'$$, '23514');
-- Atıfsız fotoğraf yazılamaz.
select pg_temp.hata_bekle($$update public.il_oneriler set foto_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp'
  where il_slug = 'foto-1318'$$, '23514');
-- Anon: aday tablosunu okuyamaz; fonksiyonları çağıramaz; öneri satırında fotoğraf yok.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.yer_foto_onerileri$$, '42501');
select pg_temp.hata_bekle($$select public.yer_foto_onayla(gen_random_uuid(), 'x')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_onerisi_yaz('{}')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_durumu('foto-1318')$$, '42501');
do $$ begin
  assert (select count(*) from public.il_oneriler where il_slug = 'foto-1318' and foto_url is null) = 2, '#1318 KK2: onaysız aday uygulamaya görünmez';
end $$;
reset role;
-- Sıradan hesap: aday görmez, yazamaz, onaylayamaz, öneri satırına fotoğraf yazamaz.
set role authenticated;
select pg_temp.as_user(:U1318);
do $$ declare n integer; begin
  assert (select count(*) from public.yer_foto_onerileri) = 0, '#1318 KK2: sıradan hesap aday görmez';
  update public.yer_foto_onerileri set durum = 'onaylandi';
  update public.il_oneriler set foto_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg',
    foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:G.jpg"}' where il_slug = 'foto-1318';
  get diagnostics n = row_count;
  assert n = 0, '#1318 KK2: sıradan hesap öneri satırına fotoğraf yazamaz';
end $$;
select pg_temp.hata_bekle(format($$select public.yer_foto_onayla(%L, 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp')$$,
  '00000000-0000-0000-0000-000000000000'), '42501');
reset role;
do $$ begin
  assert (select count(*) from public.yer_foto_onerileri y join public.il_oneriler o on o.id = y.oneri_id
          where o.il_slug = 'foto-1318' and y.durum = 'bekliyor') = 3, '#1318 KK2: sıradan hesap durumu değiştiremez';
end $$;
-- Admin: görür; başka adresle onaylanamaz; onaylayınca fotoğraf + atıf öneri satırına yazılır, aynı yerin diğer adayı reddedilir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert (select count(*) from public.yer_foto_onerileri y join public.il_oneriler o on o.id = y.oneri_id where o.il_slug = 'foto-1318') = 3,
    '#1318 KK3: admin adayları görür';
end $$;
select pg_temp.hata_bekle($$select public.icerik_yer_foto_onerisi_yaz('{}')$$, '42501');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"iss": "https://xwqeobelyeuzoxyuvauw.supabase.co/auth/v1"}')::text, false);
select pg_temp.hata_bekle($$select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/foto-1318/0123456789abcdef01234567.webp'),
  'https://baska.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp')$$, '22023');
select pg_temp.hata_bekle($$select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/foto-1318/0123456789abcdef01234567.webp'),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/89abcdef0123456789abcdef.webp')$$, '22023');
select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/foto-1318/0123456789abcdef01234567.webp'),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp');
-- KK3 "Hepsini reddet": yerin bekleyen adayları reddedilir.
update public.yer_foto_onerileri set durum = 'reddedildi' where oneri_id = '13180000-0000-4000-8000-000000000012' and durum = 'bekliyor';
reset role;
do $$ declare r jsonb; begin
  assert (select foto_url like '%/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp'
            and foto_atif = '{"yazar": "Ayşe Y.", "lisans": "CC BY-SA 4.0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:G.jpg"}'
          from public.il_oneriler where id = '13180000-0000-4000-8000-000000000011'), '#1318 KK3: onaylanan aday fotoğraf ve atıf olur';
  assert (select durum = 'reddedildi' and karar_at is not null from public.yer_foto_onerileri where yol = 'yer/foto-1318/89abcdef0123456789abcdef.webp'),
    '#1318 KK3: aynı yerin diğer adayı reddedilir';
  assert (select durum = 'reddedildi' from public.yer_foto_onerileri where oneri_id = '13180000-0000-4000-8000-000000000012'), '#1318 KK3: hepsini reddet';
  -- Fotoğraflı yer yeni aday almaz; reddedilen dosya geri gelmez, yeni dosya gelir (yeni aday ara).
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'foto-1318', 'yerler', jsonb_build_array(
    jsonb_build_object('osm', 'way/1318', 'ad', 'Göl Kıyısı', 'oneriler', '[{"sira": 1, "yol": "yer/foto-1318/cccccccccccccccccccccccc.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/e/ef/Y.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:Y.jpg",
      "lisans": "CC0", "yazar": "Y", "atif": "Foto: Y · CC0"}]'::jsonb),
    jsonb_build_object('ad', 'Seyir Terası', 'oneriler', '[{"sira": 1, "yol": "yer/foto-1318/aaaaaaaaaaaaaaaaaaaaaaaa.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:G.jpg",
      "lisans": "CC BY-SA 4.0", "yazar": "Ayşe Y.", "atif": "Foto: Ayşe Y. · CC BY-SA 4.0"}, {"sira": 2, "yol": "yer/foto-1318/dddddddddddddddddddddddd.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/1/12/Z.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:Z.jpg",
      "lisans": "CC0", "yazar": "Z", "atif": "Foto: Z · CC0"}]'::jsonb))));
  assert r = '{"eklenen": 1, "var_olan": 1, "eslesmeyen": 0, "atlanan": 1, "hatali": 0}', '#1318 KK3: reddedilen geri gelmez, yeni aday gelir ' || r::text;
end $$;
-- Uygulama (anon) yayındaki listede yalnız onaylı fotoğrafı okur.
set role anon;
do $$ begin
  assert (select foto_url is not null and foto_atif ->> 'lisans' = 'CC BY-SA 4.0' from public.il_oneriler where id = '13180000-0000-4000-8000-000000000011'),
    '#1318 KK2: uygulama onaylı fotoğrafı ve atfı okur';
  assert (select foto_url is null from public.il_oneriler where id = '13180000-0000-4000-8000-000000000012'), '#1318 KK2: onaysız yerde fotoğraf yok';
end $$;
reset role;
-- #1331 KK6: anon onaydan sonra yalnız onaylı fotoğrafı görür (öneri satırında), aday satırını görmez.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.yer_foto_onerileri where durum = 'onaylandi'$$, '42501');
reset role;
-- #1331 KK6: kararı verilmiş adayı yeniden onaylamak P0002 (onaylanmış da reddedilmiş de).
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"iss": "https://xwqeobelyeuzoxyuvauw.supabase.co/auth/v1"}')::text, false);
select pg_temp.hata_bekle($$select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/foto-1318/0123456789abcdef01234567.webp'),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp')$$, 'P0002');
select pg_temp.hata_bekle($$select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/foto-1318/89abcdef0123456789abcdef.webp'),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/89abcdef0123456789abcdef.webp')$$, 'P0002');
reset role;
-- #1331 KK2 "Kaldır": anon ve sıradan hesap çağıramaz; admin kaldırınca fotoğraf ve atıf boşalır, onaylanan aday reddedilir,
-- adres döner (istemci kopyayı siler). Fotoğrafsız yerde P0002. Yer sonraki koşuda yeni aday alır; eski dosyalar gelmez.
set role anon;
select pg_temp.hata_bekle($$select public.yer_foto_kaldir('13180000-0000-4000-8000-000000000011')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:U1318);
select pg_temp.hata_bekle($$select public.yer_foto_kaldir('13180000-0000-4000-8000-000000000011')$$, '42501');
reset role;
do $$ begin
  assert (select foto_url is not null from public.il_oneriler where id = '13180000-0000-4000-8000-000000000011'), '#1331 KK2: yetkisiz kaldırma işlemez';
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ declare v text; begin
  v := public.yer_foto_kaldir('13180000-0000-4000-8000-000000000011');
  assert v like '%/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp', '#1331 KK2: kaldırılan adres döner';
end $$;
select pg_temp.hata_bekle($$select public.yer_foto_kaldir('13180000-0000-4000-8000-000000000011')$$, 'P0002');
select pg_temp.hata_bekle($$select public.yer_foto_kaldir('13180000-0000-4000-8000-000000000012')$$, 'P0002');
reset role;
-- Aynı kopya iki yerde onaylıysa kaldırma null döner (istemci paylaşılan dosyayı silmez).
update public.il_oneriler set foto_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/foto-1318/0123456789abcdef01234567.webp',
  foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:G.jpg"}'
  where id in ('13180000-0000-4000-8000-000000000011', '13180000-0000-4000-8000-000000000012');
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.yer_foto_kaldir('13180000-0000-4000-8000-000000000012') is null, '#1331 KK2: paylaşılan kopyanın adresi dönmez';
  assert public.yer_foto_kaldir('13180000-0000-4000-8000-000000000011') is not null, '#1331 KK2: son kullanan kaldırınca adres döner';
end $$;
reset role;
do $$ declare r jsonb; begin
  assert (select foto_url is null and foto_atif is null from public.il_oneriler where id = '13180000-0000-4000-8000-000000000011'),
    '#1331 KK2: fotoğraf ve atıf boşalır';
  assert (select durum = 'reddedildi' from public.yer_foto_onerileri where yol = 'yer/foto-1318/0123456789abcdef01234567.webp'),
    '#1331 KK2: onaylanan aday reddedilir';
  assert not exists (select 1 from public.yer_foto_onerileri y where y.oneri_id = '13180000-0000-4000-8000-000000000011' and y.durum = 'onaylandi'),
    '#1331 KK2: onaylı aday kalmaz';
  assert (public.icerik_yer_foto_durumu('foto-1318') -> 0 ->> 'fotolu') = 'false', '#1331 KK2: yer yeniden aday alabilir';
  -- Bekleyen aday (cccc…) bu yerde hâlâ var; önce reddedilir, sonra yeni koşu: eski dosyalar gelmez, yenisi gelir.
  update public.yer_foto_onerileri set durum = 'reddedildi' where oneri_id = '13180000-0000-4000-8000-000000000011' and durum = 'bekliyor';
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'foto-1318', 'yerler', jsonb_build_array(
    jsonb_build_object('osm', 'way/1318', 'ad', 'Göl Kıyısı', 'oneriler', '[{"sira": 1, "yol": "yer/foto-1318/0123456789abcdef01234567.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:G.jpg",
      "lisans": "CC BY-SA 4.0", "yazar": "Ayşe Y.", "atif": "Foto: Ayşe Y. · CC BY-SA 4.0"}, {"sira": 2, "yol": "yer/foto-1318/eeeeeeeeeeeeeeeeeeeeeeee.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/9/98/W.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:W.jpg",
      "lisans": "CC0", "yazar": "W", "atif": "Foto: W · CC0"}]'::jsonb))));
  assert r = '{"eklenen": 1, "var_olan": 1, "eslesmeyen": 0, "atlanan": 0, "hatali": 0}', '#1331 KK2: kaldırılan yer yeni aday alır, eski dosya gelmez ' || r::text;
end $$;
-- #1331 KK5: tek adayın kısıt hatası (NC lisans) koşuyu geri almaz; o aday atlanır ve sayılır.
do $$ declare r jsonb; begin
  update public.yer_foto_onerileri set durum = 'reddedildi' where oneri_id = '13180000-0000-4000-8000-000000000012' and durum = 'bekliyor';
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'foto-1318', 'yerler', jsonb_build_array(
    jsonb_build_object('ad', 'Seyir Terası', 'oneriler', '[{"sira": 1, "yol": "yer/foto-1318/ffffffffffffffffffffffff.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/f/ff/NC.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:NC.jpg",
      "lisans": "CC BY-NC 4.0", "yazar": "N", "atif": "Foto: N"}, {"sira": 2, "yol": "yer/foto-1318/abababababababababababab.webp", "kaynak": "commons",
      "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/a/aa/OK.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:OK.jpg",
      "lisans": "CC0", "yazar": "O", "atif": "Foto: O · CC0"}]'::jsonb))));
  assert r ->> 'hatali' = '1', '#1331 KK5: hatalı aday sayılır ' || r::text;
  assert exists (select 1 from public.yer_foto_onerileri where yol = 'yer/foto-1318/abababababababababababab.webp'), '#1331 KK5: diğer aday yazılır';
  assert not exists (select 1 from public.yer_foto_onerileri where yol = 'yer/foto-1318/ffffffffffffffffffffffff.webp'), '#1331 KK5: hatalı aday yazılmaz';
end $$;
-- #1331 KK3: admin `kapak-aday` kovasında yalnız `yer/` altını silebilir; sıradan hesap silemez.
insert into storage.objects (bucket_id, name) values ('kapak-aday', 'yer/foto-1318/silinecek.webp'), ('kapak-aday', 'gezi/foto-1318/kalir.webp'),
  ('kapak-aday', 'yer/foto-1318/yetkisiz.webp');
set role authenticated;
select pg_temp.as_user(:U1318);
do $$ declare n integer; begin
  delete from storage.objects where bucket_id = 'kapak-aday' and name = 'yer/foto-1318/yetkisiz.webp';
  get diagnostics n = row_count;
  assert n = 0, '#1331 KK3: sıradan hesap aday dosyası silemez';
end $$;
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ declare n integer; begin
  delete from storage.objects where bucket_id = 'kapak-aday' and name in ('yer/foto-1318/silinecek.webp', 'gezi/foto-1318/kalir.webp');
  get diagnostics n = row_count;
  assert n = 1, '#1331 KK3: admin yalnız yer/ altındaki aday dosyasını siler';
end $$;
reset role;
do $$ begin
  assert exists (select 1 from storage.objects where bucket_id = 'kapak-aday' and name = 'gezi/foto-1318/kalir.webp'), '#1331 KK3: kapak önerisi dosyası kalır';
  assert exists (select 1 from storage.objects where bucket_id = 'kapak-aday' and name = 'yer/foto-1318/yetkisiz.webp'), '#1331 KK3: yetkisiz silme işlemez';
end $$;
delete from storage.objects where bucket_id = 'kapak-aday' and name like any (array['yer/foto-1318/%', 'gezi/foto-1318/%']);
-- Öneri silinince adayları da gider.
delete from public.il_listeleri where il_slug = 'foto-1318';
delete from auth.users where id = :U1318;
do $$ begin
  assert not exists (select 1 from public.yer_foto_onerileri where yol like 'yer/foto-1318/%'), '#1318: öneri silinince adayları gider';
end $$;

-- ---------------------------------------------------------------- #1442 KK3d-3: yayındaki il listesinde dar place_id yazımı
-- `icerik_il_place_id_yaz` yalnız postgres (içerik hattı): yalnız yayındaki listede, OSM kimliği ve eski place_id'ye tam uyan
-- satırın yalnız `place_id`'si yazılır. BO alanları (ad, kategori, amaçlar, neden, gorunur, sıra), konum ve damga değişmez;
-- uymayan bir öğe bütün çağrıyı geri alır; BO "son değişiklik" satırı değişmez.
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values ('il-1442', 'Kimlik', true, now());
insert into public.il_listeleri (il_slug, il) values ('il-1442t', 'Taslak');
insert into public.il_oneriler (il_slug, sira, ad, kategori, amaclar, neden, osm, place_id, lat, lng, konum_kaynagi, google_fetched_at, gorunur) values
  ('il-1442', 1, 'Göl', 'doga', '{doga}', 'Göl kıyısı', 'node/14421', 'ChIJ_1442_eski1', 40.1, 31.1, 'osm', null, true),
  ('il-1442', 2, 'Tepe', 'manzara', '{}', 'Manzara', 'way/14422', 'ChIJ_1442_eski2', 40.2, 31.2, 'osm', null, true),
  ('il-1442', 3, 'Lokanta', 'yemek', '{lezzet}', 'Yemek', null, 'ChIJ_1442_google', 40.3, 31.3, 'google_30g', now() - interval '2 days', true),
  ('il-1442', 4, 'Gizli', 'carsi', '{}', 'Gizli', 'node/14424', 'ChIJ_1442_gizli', 40.4, 31.4, 'osm', null, false),
  ('il-1442t', 1, 'Taslakta', 'doga', '{}', null, 'node/14425', 'ChIJ_1442_taslak', null, null, null, null, true);
update public.il_listeleri set degistiren = 'rehber', degisti_at = now() - interval '1 day' where il_slug in ('il-1442', 'il-1442t');
create temp table il_1442_once as select id, to_jsonb(o) - 'place_id' as satir, place_id from public.il_oneriler o where il_slug like 'il-1442%';
do $$ begin
  assert not has_function_privilege('anon', 'public.icerik_il_place_id_yaz(text, jsonb)', 'execute')
     and not has_function_privilege('authenticated', 'public.icerik_il_place_id_yaz(text, jsonb)', 'execute')
     and not has_function_privilege('service_role', 'public.icerik_il_place_id_yaz(text, jsonb)', 'execute'),
    '#1442 KK3d-3: yalnız postgres çağırır';
  assert (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
           where p.oid = 'public.icerik_il_place_id_yaz(text, jsonb)'::regprocedure), '#1442 KK3d-3: security definer, search_path boş';
end $$;
set role anon;
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null}]')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null}]')$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null}]')$$, '42501');
reset role;
-- Liste yok / taslak / bozuk girdi.
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442-yok', '[{"osm":"node/14421","eski":null,"yeni":null}]')$$, 'P0002');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442t', '[{"osm":"node/14425","eski":"ChIJ_1442_taslak","yeni":null}]')$$, '55000');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '{"osm":"node/14421"}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null,"ad":"Başka"}]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null,"gorunur":false}]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1"}]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"nokta/1","eski":"ChIJ_1442_eski1","yeni":null}]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":"kısa"}]')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null},{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":null}]')$$, '22023');
-- Eski id uymayan öğe ya da OSM uyuşmazlığı (Google konumlu satırın place_id'si listede olmayan bir OSM kimliğiyle):
-- bütün çağrı geri alınır. #1488 KK2: ikinci çağrı (`node/99999`) `osm` eşleşmesinde düşer; fonksiyondaki `konum_kaynagi is distinct
-- from 'google_30g'` koşulu sınanmaz ve hiç devreye girmez, çünkü `il_oneriler_google_kimlik` kısıtı Google konumlu satırı
-- OSM'siz tutar (o satır `osm = …` eşleşmesine zaten giremez).
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":"ChIJ_1442_yeni1"},{"osm":"way/14422","eski":"ChIJ_1442_baska","yeni":null}]')$$, 'P0002');
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/99999","eski":"ChIJ_1442_google","yeni":null}]')$$, 'P0002');
do $$ begin
  assert not exists (select 1 from public.il_oneriler o join il_1442_once b using (id) where o.place_id is distinct from b.place_id),
    '#1442 KK3d-3: reddedilen çağrı hiçbir şey yazmaz (tek işlem)';
end $$;
do $$
declare
  r jsonb;
  v_toplam bigint := (select count(*) from public.il_oneriler);
begin
  r := public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":"ChIJ_1442_yeni1"},{"osm":"node/14424","eski":"ChIJ_1442_gizli","yeni":null}]');
  assert r = '{"slug": "il-1442", "yazilan": 2}'::jsonb, '#1442 KK3d-3: yazılan satır sayısı döner';
  assert (select place_id = 'ChIJ_1442_yeni1' from public.il_oneriler where il_slug = 'il-1442' and osm = 'node/14421'), '#1442 KK3d-3: yeni id yazılır';
  assert (select place_id is null from public.il_oneriler where il_slug = 'il-1442' and osm = 'node/14424'), '#1442 KK3d-3: null yazılır';
  assert not exists (select 1 from public.il_oneriler o join il_1442_once b using (id) where (to_jsonb(o) - 'place_id') is distinct from b.satir),
    '#1442 KK3d-3: ad, kategori, amaçlar, neden, gorunur, sıra, konum, kaynak ve damga değişmez';
  assert (select gorunur = false from public.il_oneriler where il_slug = 'il-1442' and osm = 'node/14424'), '#1442 KK3d-3: gizli satır gizli kalır';
  assert not exists (select 1 from public.il_oneriler o join il_1442_once b using (id)
                      where o.osm not in ('node/14421', 'node/14424') and o.place_id is distinct from b.place_id),
    '#1442 KK3d-3: girdide olmayan satırın place_id''si değişmez';
  assert (select count(*) from public.il_oneriler) = v_toplam, '#1442 KK3d-3: satır silinmez, eklenmez';
  assert (select degistiren = 'rehber' and degisti_at < now() - interval '1 hour' from public.il_listeleri where il_slug = 'il-1442'),
    '#1442 KK3d-3: BO son değişiklik satırı değişmez';
  assert (select yayinda from public.il_listeleri where il_slug = 'il-1442'), '#1442 KK3d-3: liste yayında kalır';
end $$;
-- Aynı çağrı ikinci kez: eski id artık uymaz, hiçbir şey yazılmaz.
select pg_temp.hata_bekle($$select public.icerik_il_place_id_yaz('il-1442', '[{"osm":"node/14421","eski":"ChIJ_1442_eski1","yeni":"ChIJ_1442_yeni1"}]')$$, 'P0002');
set role anon;
do $$ begin
  assert (select place_id = 'ChIJ_1442_yeni1' from public.il_oneriler where il_slug = 'il-1442' and osm = 'node/14421'), '#1442 KK3d-3: yeni id anon''a döner';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-1442' and osm = 'node/14424'), '#1442 KK3d-3: gizli satır anon''a görünmez';
end $$;
reset role;
drop table il_1442_once;
delete from public.il_listeleri where il_slug in ('il-1442', 'il-1442t');

-- ---------------------------------------------------------------- #1504 KK2a–KK2b: yayındaki ilin şehir kimliği (`il_sehir_kimlikleri`)
-- Nereye'de yayındaki il satırı Google'a gitmeden sihirbazı açsın diye: il listesi yayında, şehir satırı taslak olabilir. Yalnız
-- place_id, tz, ulke_kodu ve (Google konumu 30 günden yeniyse) konum + damga döner; ad, özet, kapak dönmez.
reset role;
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values
  ('il-1504', 'Kimlikli', true, now()),      -- yayındaki il + taslak şehir, taze Google konumu
  ('il-1504e', 'Eski konum', true, now()),   -- yayındaki il + taslak şehir, 30 günü geçmiş Google konumu
  ('il-1504o', 'OSM konum', true, now()),    -- yayındaki il + yayındaki şehir, OSM konumu (Google değil, damgasız)
  ('il-1504k', 'Kimliksiz', true, now()),    -- yayındaki il, şehrin place_id'si yok
  ('il-1504y', 'Şehirsiz', true, now());     -- yayındaki il, eşleşen şehir yok
insert into public.il_listeleri (il_slug, il) values ('il-1504t', 'Taslak il'); -- taslak il + kimlikli şehir
insert into public.sehirler (ad, slug, ozet, kapak_url, lat, lng, yayin, place_id, tz, ulke_kodu, konum_kaynagi, osm_id, google_fetched_at) values
  ('Gizli Ad 1504', 'il-1504', 'Gizli özet 1504', null, 40.73, 31.6, false, 'ChIJ_1504_taze_kimlik', 'Europe/Istanbul', 'TR', 'google_30g', null, now() - interval '2 days'),
  ('Gizli Ad 1504e', 'il-1504e', 'Gizli özet 1504e', null, 41.1, 32.1, false, 'ChIJ_1504_eski_kimlik', 'Europe/Istanbul', 'TR', 'google_30g', null, now() - interval '31 days'),
  ('Açık 1504o', 'il-1504o', null, null, 39.9, 32.8, true, 'ChIJ_1504_osm_kimlik', 'Europe/Istanbul', 'TR', 'osm', 'node/1504', null),
  ('Gizli Ad 1504k', 'il-1504k', null, null, 38.1, 30.1, false, null, null, null, 'google_30g', null, now()),
  ('Gizli Ad 1504t', 'il-1504t', 'Gizli özet 1504t', null, 37.1, 29.1, false, 'ChIJ_1504_taslak_il', 'Europe/Istanbul', 'TR', 'google_30g', null, now());
do $$ begin
  assert has_function_privilege('anon', 'public.il_sehir_kimlikleri()', 'execute')
     and has_function_privilege('authenticated', 'public.il_sehir_kimlikleri()', 'execute'),
    '#1504 KK2a: anon ve authenticated çalıştırır';
  assert not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                      where p.oid = 'public.il_sehir_kimlikleri()'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
    '#1504 KK2a: public''ten execute alındı';
  assert (select p.prosecdef and p.proconfig @> array['search_path=""'] and p.provolatile = 's' from pg_proc p
           where p.oid = 'public.il_sehir_kimlikleri()'::regprocedure), '#1504 KK2a: security definer, search_path boş, stable';
end $$;
set role anon;
do $$
declare
  r record;
  satir jsonb;
begin
  -- Ön koşul: taslak şehir satırları anon'a RLS'le görünmüyor (kimlik yalnız bu yoldan).
  assert not exists (select 1 from public.sehirler where slug in ('il-1504', 'il-1504e', 'il-1504t')), '#1504 KK2b: taslak şehir anon''a görünmez';
  -- Yayındaki il + taslak şehir → kimlik ve taze konum (damgasıyla) döner.
  select * into r from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504';
  assert r.place_id = 'ChIJ_1504_taze_kimlik' and r.tz = 'Europe/Istanbul' and r.ulke_kodu = 'TR', '#1504 KK2b: yayındaki il + taslak şehir → kimlik döner';
  assert r.lat = 40.73 and r.lng = 31.6 and r.google_fetched_at between now() - interval '3 days' and now() - interval '1 day',
    '#1504 KK2b: 30 günden yeni Google konumu damgasıyla döner';
  -- 30 günü geçmiş Google konumu: kimlik döner, konum ve damga boş.
  select * into r from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504e';
  assert r.place_id = 'ChIJ_1504_eski_kimlik' and r.lat is null and r.lng is null and r.google_fetched_at is null,
    '#1504 KK2b: 30 günü geçmiş konum boş döner';
  -- OSM konumu (Google verisi değil): konum döner, damga yok.
  select * into r from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504o';
  assert r.place_id = 'ChIJ_1504_osm_kimlik' and r.lat = 39.9 and r.lng = 32.8 and r.google_fetched_at is null, '#1504 KK2a: OSM konumu damgasız döner';
  -- Taslak il → boş; place_id'siz şehir ve eşleşmeyen il → satır yok.
  assert not exists (select 1 from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504t'), '#1504 KK2b: taslak il → boş';
  assert not exists (select 1 from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504k'), '#1504 KK2a: place_id''siz şehir → satır yok';
  assert not exists (select 1 from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504y'), '#1504 KK2a: eşleşmeyen il → satır yok';
  -- Taslak şehrin adı ve özeti bu yoldan okunamaz: dönen sütunlar yalnız kimlik ve konum; hiçbir değerde ad ya da özet yok.
  for satir in select to_jsonb(k) from public.il_sehir_kimlikleri() k where k.il_slug like 'il-1504%' loop
    assert (select array_agg(a order by a) from jsonb_object_keys(satir) a)
           = array['google_fetched_at', 'il_slug', 'lat', 'lng', 'place_id', 'tz', 'ulke_kodu'],
      '#1504 KK2b: yalnız kimlik ve konum sütunları döner: ' || satir::text;
    assert satir::text not like '%Gizli%', '#1504 KK2b: taslak şehrin adı ve özeti dönmez';
  end loop;
end $$;
select pg_temp.hata_bekle($$select ad from public.il_sehir_kimlikleri()$$, '42703');
select pg_temp.hata_bekle($$select ozet from public.il_sehir_kimlikleri()$$, '42703');
reset role;
set role authenticated;
select pg_temp.as_user(:B);
do $$ begin
  assert (select count(*) from public.il_sehir_kimlikleri() k where k.il_slug like 'il-1504%') = 3, '#1504 KK2a: kullanıcıya da yalnız 3 kimlikli yayındaki il';
  assert not exists (select 1 from public.sehirler where slug = 'il-1504'), '#1504 KK2b: taslak şehir kullanıcıya görünmez';
end $$;
reset role;
-- Liste geri çekilince kimlik de dönmez.
update public.il_listeleri set yayinda = false where il_slug = 'il-1504';
set role anon;
do $$ begin
  assert not exists (select 1 from public.il_sehir_kimlikleri() k where k.il_slug = 'il-1504'), '#1504 KK2b: geri çekilen il → boş';
end $$;
reset role;
delete from public.sehirler where slug like 'il-1504%';
delete from public.il_listeleri where il_slug like 'il-1504%';

-- ---------------------------------------------------------------- #1526: BO'dan eklenen yerin merkeze_km'si
-- BO "+ Yer ekle" satırı konumsuz yazar; konum `places_koordinat_yenile` ile yazılınca `il_oneri_merkeze_km` tetikleyicisi
-- `merkeze_km`'yi il merkezine (merkeze_km ≤ 2 görünür konumlu satırların ortancası; #1011 `ilMerkezi`) haversine km, 0,1 ile
-- doldurur. Merkez (40.0, 31.0). Sayım #966 KK4 `merkezSayisi`: görünür, konumlu (osm ya da place_id), merkeze_km ≤ 15.
-- Seçici (`useIlMerkezSatirlari`: gömülü satırlar merkeze_km ≤ 15 ve görünür, sonra `merkezSayisi`) ve özet satırı (ilin bütün
-- satırları, `merkezSayisi`) aynı süzgeçle sayılır; ikisi de burada ayrı sorgularla sınanır.
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values ('il-1526', 'Merkezli', true, now()), ('il-1526m', 'Merkezsiz', true, now());
insert into public.il_oneriler (il_slug, sira, ad, kategori, merkeze_km, osm, lat, lng, konum_kaynagi, gorunur) values
  ('il-1526', 1, 'Merkez 1', 'tarih', 0, 'node/15261', 40.0, 31.0, 'osm', true),
  ('il-1526', 2, 'Merkez 2', 'tarih', 1, 'node/15262', 40.002, 31.002, 'osm', true),
  ('il-1526', 3, 'Merkez 3', 'tarih', 2, 'node/15263', 39.998, 30.998, 'osm', true),
  ('il-1526', 4, 'Merkez 4', 'tarih', 0, 'node/15264', 40.0, 31.0, 'osm', true),
  -- Yanlış konumlu tek yer ortancayı kaydırmaz; gizli satır merkeze girmez (girseydi ortanca 40.001 olurdu).
  ('il-1526', 5, 'Yanlış konumlu', 'yemek', 1, 'node/15265', 41.45, 31.79, 'osm', true),
  ('il-1526', 6, 'Gizli', 'yemek', 0, 'node/15266', 45.0, 35.0, 'osm', false),
  ('il-1526', 7, 'Uzak', 'doga', 40, 'node/15267', 40.36, 31.0, 'osm', true),
  ('il-1526m', 1, 'İlçede', 'doga', 30, 'node/15268', 40.3, 31.3, 'osm', true);
do $$ begin
  assert not has_function_privilege('anon', 'public.il_oneri_merkeze_km()', 'execute')
     and not has_function_privilege('authenticated', 'public.il_oneri_merkeze_km()', 'execute')
     and not has_function_privilege('service_role', 'public.il_oneri_merkeze_km()', 'execute'),
    '#1526 KK4: tetikleyici fonksiyonunu kimse doğrudan çağıramaz';
  assert (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
           where p.oid = 'public.il_oneri_merkeze_km()'::regprocedure), '#1526: security definer, search_path boş';
end $$;
-- BO "+ Yer ekle" (`ilOneriEkle`: yalnız place_id ve primary_type), admin olarak. Konum yok: merkeze_km boş, sayım değişmez.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, primary_type) values
  ('il-1526', 8, 'Yakın', 'yemek', 'ChIJ_1526_yakin', 'restaurant'),
  ('il-1526', 9, 'Yirmi km', 'doga', 'ChIJ_1526_uzak', 'park'),
  ('il-1526', 10, 'Doğuda', 'doga', 'ChIJ_1526_dogu', 'park');
do $$
declare
  v_secici integer;
  v_ozet integer;
begin
  assert (select count(*) from public.il_oneriler where place_id like 'ChIJ_1526_%' and merkeze_km is null) = 3, '#1526 KK1: konumsuz BO satırının merkeze_km''si boş';
  -- #1535 KK1: işareti istemci değil DB koyar (ilOneriEkle konum_kaynagi göndermez).
  assert (select count(*) from public.il_oneriler where place_id like 'ChIJ_1526_%' and konum_kaynagi = 'google_30g'
           and not merkeze_km_turetilmis and google_fetched_at is null) = 3,
    '#1535 KK1: BO''dan place_id ile osm''siz eklenen satır google_30g alır';
  select count(*) into v_secici from public.il_oneriler
   where il_slug = 'il-1526' and merkeze_km <= 15 and gorunur and (osm is not null or place_id is not null);
  select count(*) filter (where gorunur and (osm is not null or place_id is not null) and merkeze_km is not null and merkeze_km <= 15)
    into v_ozet from public.il_oneriler where il_slug = 'il-1526';
  assert v_secici = 5 and v_ozet = 5, format('#1526 KK3: başta Merkez 5 (seçici %s, özet %s)', v_secici, v_ozet);
end $$;
reset role;
-- KK4: admin olmayan konum ve merkeze_km yazamaz (sıradan hesap ve anon).
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng) values ('il-1526', 20, 'X', 'doga', 'ChIJ_1526_x', 40.01, 31.0)$$, '42501');
update public.il_oneriler set lat = 40.01, lng = 31.0 where place_id = 'ChIJ_1526_yakin';
update public.il_oneriler set merkeze_km = 1 where place_id = 'ChIJ_1526_uzak';
reset role;
set role anon;
select pg_temp.hata_bekle($$insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng) values ('il-1526', 20, 'X', 'doga', 'ChIJ_1526_x', 40.01, 31.0)$$, '42501');
update public.il_oneriler set lat = 40.01, lng = 31.0 where place_id = 'ChIJ_1526_yakin';
reset role;
do $$ begin
  assert (select count(*) from public.il_oneriler where place_id like 'ChIJ_1526_%' and lat is null and merkeze_km is null) = 3,
    '#1526 KK4: admin olmayan konum ya da merkeze_km yazamaz';
end $$;
-- Konum Google'dan yazılır (#984 işaret + #974 places-yenile; yeni istek yok, aynı yol). 3 km kuzey: Merkez bir artar.
set role service_role;
do $$
declare
  v_toplam bigint := (select count(*) from public.il_oneriler);
begin
  assert public.il_google_konum_isaretle('il-1526') = 0, '#1535 KK1: BO satırları eklemede işaretli; #984 yolunda iş kalmaz';
  assert (select count(*) from public.places_yenilenecekler(500) y where y.place_id like 'ChIJ_1526_%' and y.il) = 3,
    '#1535 KK1: işaretli BO satırları bir sonraki places-yenile turuna girer';
  -- 3 km = 3 / 6371 rad enlem; 20 km aynı.
  assert public.places_koordinat_yenile('ChIJ_1526_yakin', 40.0 + degrees(3.0 / 6371), 31.0) = 1, '#1526: yakın yerin konumu yazılır';
  assert public.places_koordinat_yenile('ChIJ_1526_uzak', 40.0 + degrees(20.0 / 6371), 31.0) = 1, '#1526: 20 km''deki yerin konumu yazılır';
  assert (select count(*) from public.il_oneriler) = v_toplam, '#1526 KK4: satır silinmez';
end $$;
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  v_secici integer;
  v_ozet integer;
begin
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_yakin') = 3.0,
    '#1526 KK1: 3 km''deki yerin merkeze_km''si 3,0: ' || coalesce((select merkeze_km::text from public.il_oneriler where place_id = 'ChIJ_1526_yakin'), 'boş');
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_uzak') = 20.0, '#1526 KK1: 20 km''deki yerin merkeze_km''si 20,0';
  select count(*) into v_secici from public.il_oneriler
   where il_slug = 'il-1526' and merkeze_km <= 15 and gorunur and (osm is not null or place_id is not null);
  select count(*) filter (where gorunur and (osm is not null or place_id is not null) and merkeze_km is not null and merkeze_km <= 15)
    into v_ozet from public.il_oneriler where il_slug = 'il-1526';
  assert v_secici = 6 and v_ozet = 6, format('#1526 KK3: 3 km''deki yer Merkez''i bir artırır, 20 km''deki sayılmaz (seçici %s, özet %s)', v_secici, v_ozet);
end $$;
reset role;
set role service_role;
do $$ begin
  -- Haversine (düz enlem-boylam farkı değil): 40° enleminde 0,1° boylam ≈ 8,5 km.
  assert public.places_koordinat_yenile('ChIJ_1526_dogu', 40.0, 31.1) = 1, '#1526: doğudaki yerin konumu yazılır';
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_dogu') = 8.5, '#1526 KK1: 0,1° boylam 40° enlemde 8,5 km';
end $$;
reset role;
-- #1535 KK2: türetilmiş (işaretli) değer konumla yaşar. Sıradan hesap işareti ya da değeri değiştiremez (RLS); admin de işareti
-- doğrudan yazamaz (tetikleyici yok sayar).
do $$ begin
  assert (select merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_yakin'), '#1535 KK2: tetikleyicinin yazdığı değer işaretli';
end $$;
set role authenticated;
select pg_temp.as_email(:B, 'b@ornek.com');
update public.il_oneriler set merkeze_km_turetilmis = false where place_id = 'ChIJ_1526_yakin';
update public.il_oneriler set merkeze_km = 1 where place_id = 'ChIJ_1526_yakin';
update public.il_oneriler set merkeze_km_turetilmis = true where place_id = 'ChIJ_1526_uzak';
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.il_oneriler set merkeze_km_turetilmis = false where place_id = 'ChIJ_1526_yakin';
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, primary_type, merkeze_km_turetilmis) values
  ('il-1526', 13, 'İşaret denemesi', 'doga', 'ChIJ_1526_isaret', 'park', true);
reset role;
do $$ begin
  assert (select merkeze_km = 3.0 and merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_yakin'),
    '#1535 KK4: sıradan hesap ve istemci işareti ya da değeri değiştiremez';
  assert (select merkeze_km = 20.0 and merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_uzak'), '#1535 KK4: işaret değişmez';
  assert (select not merkeze_km_turetilmis and merkeze_km is null from public.il_oneriler where place_id = 'ChIJ_1526_isaret'),
    '#1535 KK2: eklemede istemcinin işareti yok sayılır';
end $$;
-- 30. gün: konum boşalınca işaretli değer de boşalır; konum 10 km'ye yeniden yazılınca 10,0 olur.
update public.il_oneriler set google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_1526_yakin';
do $$ begin
  assert public.il_konum_bosalt(30) >= 1, '#1526: 30 günü geçen konum boşalır';
  assert (select lat is null and merkeze_km is null and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_yakin'),
    '#1535 KK2: konum boşalınca işaretli merkeze_km de boşalır';
  assert (select merkeze_km = 0 from public.il_oneriler where osm = 'node/15261'), '#1535 KK2: OSM satırının değeri kalır';
end $$;
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1526_yakin', 40.0 + degrees(10.0 / 6371), 31.0) = 1, '#1526: boşalan konum yeniden dolar';
  assert (select merkeze_km = 10.0 and merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_yakin'),
    '#1535 KK2: konum 10 km''ye yeniden yazılınca işaretli değer 10,0: '
      || coalesce((select merkeze_km::text from public.il_oneriler where place_id = 'ChIJ_1526_yakin'), 'boş');
end $$;
reset role;
-- 25. gün yenilemesi (konum dolu, yeniden yazılır): işaretli değer yeni konumdan yeniden hesaplanır.
update public.il_oneriler set google_fetched_at = now() - interval '26 days' where place_id = 'ChIJ_1526_uzak';
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1526_uzak', 40.0 + degrees(12.0 / 6371), 31.0) = 1, '#1535: dolu konum yenilenir';
  assert (select merkeze_km = 12.0 and merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_uzak'),
    '#1535 KK2: yenilemede işaretli değer yeniden hesaplanır';
end $$;
reset role;
-- Admin değeri elle yazarsa işaret kalkar; değer artık konum yenilemesiyle değişmez.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.il_oneriler set merkeze_km = 11 where place_id = 'ChIJ_1526_uzak';
reset role;
update public.il_oneriler set google_fetched_at = now() - interval '26 days' where place_id = 'ChIJ_1526_uzak';
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1526_uzak', 40.0 + degrees(20.0 / 6371), 31.0) = 1, '#1535: konum yenilenir';
  assert (select merkeze_km = 11 and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_uzak'),
    '#1535 KK2: elle yazılan değer işaretsiz, yenilemede kalır';
end $$;
reset role;
-- #1545 KK1: admin konumsuz satırı dolu merkeze_km ve `merkeze_km_turetilmis = true` ile eklerse işaret yok sayılır (INSERT'te
-- false). Değer elle yazılmış sayılır: konum yazılınca yeniden hesaplanmaz, 30. günde konum boşalınca silinmez.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, primary_type, merkeze_km, merkeze_km_turetilmis) values
  ('il-1526', 14, 'Elle km', 'doga', 'ChIJ_1545_elle', 'park', 4, true);
reset role;
do $$ begin
  assert (select merkeze_km = 4 and not merkeze_km_turetilmis and lat is null from public.il_oneriler where place_id = 'ChIJ_1545_elle'),
    '#1545 KK1: eklemede istemcinin işareti dolu değerle de yok sayılır';
end $$;
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1545_elle', 40.0 + degrees(10.0 / 6371), 31.0) = 1, '#1545: konum yazılır';
  assert (select merkeze_km = 4 and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1545_elle'),
    '#1545 KK1: elle eklenen değer konum yazılınca değişmez: '
      || coalesce((select merkeze_km::text from public.il_oneriler where place_id = 'ChIJ_1545_elle'), 'boş');
end $$;
reset role;
update public.il_oneriler set google_fetched_at = now() - interval '31 days' where place_id = 'ChIJ_1545_elle';
do $$ begin
  assert public.il_konum_bosalt(30) >= 1, '#1545: 30 günü geçen konum boşalır';
  assert (select lat is null and merkeze_km = 4 and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1545_elle'),
    '#1545 KK1: konum boşalınca elle eklenen merkeze_km kalır';
end $$;
-- Konum ekleme anında biliniyorsa (admin konumla yazar) aynı hesap; merkezi bilinmeyen ilde (merkeze_km ≤ 2 konumlu yer yok) boş.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, lat, lng) values
  ('il-1526', 11, 'Konumlu', 'doga', 'ChIJ_1526_konumlu', 40.0 - degrees(5.0 / 6371), 31.0),
  ('il-1526', 12, 'Bin beş yüz km', 'doga', 'ChIJ_1526_bin', 40.0 + degrees(1500.0 / 6371), 31.0),
  ('il-1526m', 2, 'Merkezsiz', 'doga', 'ChIJ_1526_merkezsiz', 40.0, 31.0);
do $$ begin
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_konumlu') = 5.0, '#1526 KK1: eklemede konum varsa merkeze_km hemen yazılır';
  -- R = 6371 km (`mesafeM`): 1500 km'de 0,1 km hassasiyetle ayırt edilir (R = 6370 olsa 1499,8 çıkardı).
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_bin') = 1500.0,
    '#1526 KK1: R = 6371 km: ' || coalesce((select merkeze_km::text from public.il_oneriler where place_id = 'ChIJ_1526_bin'), 'boş');
  assert (select merkeze_km is null from public.il_oneriler where place_id = 'ChIJ_1526_merkezsiz'), '#1526: il merkezi bilinmiyorsa merkeze_km boş';
end $$;
reset role;
-- İçerik hattının yüklemesi (INSERT) merkeze_km'yi dosyadan yazar: dosyada boşsa yüklemede boş kalır. Hattın google_30g satırının
-- konumu sonradan yeniden yazılınca (places-yenile, UPDATE) boş değer aynı kuralla dolar; dosyadaki dolu değer değişmez.
select public.icerik_il_taslak_yukle('{"il": "Hat", "slug": "il-1526h", "oneriler": [
  {"sira": 1, "ad": "Merkez", "kategori": "tarih", "amaclar": [], "merkeze_km": 0, "osm": "node/15269", "lat": 40.0, "lng": 31.0},
  {"sira": 2, "ad": "Dosyada boş", "kategori": "doga", "amaclar": [], "osm": "node/15270", "lat": 40.05, "lng": 31.0},
  {"sira": 3, "ad": "Dosyada 7", "kategori": "doga", "amaclar": [], "merkeze_km": 7, "osm": "node/15271", "lat": 40.3, "lng": 31.0},
  {"sira": 4, "ad": "Google boş", "kategori": "doga", "amaclar": [], "place_id": "ChIJ_1526_hat_bos", "konum_kaynagi": "google_30g", "lat": 40.0, "lng": 31.0},
  {"sira": 5, "ad": "Google 9", "kategori": "doga", "amaclar": [], "merkeze_km": 9, "place_id": "ChIJ_1526_hat_dolu", "konum_kaynagi": "google_30g", "lat": 40.0, "lng": 31.0},
  {"sira": 6, "ad": "Hat konumsuz", "kategori": "doga", "amaclar": [], "place_id": "ChIJ_1535_hat_konumsuz"}]}'::jsonb);
do $$ begin
  assert (select merkeze_km is null from public.il_oneriler where osm = 'node/15270'), '#1526: hat yüklemesinde dosyadaki boş merkeze_km boş kalır';
  assert (select merkeze_km = 7 from public.il_oneriler where osm = 'node/15271'), '#1526: hat yüklemesinde dosyadaki değer kalır';
  assert (select merkeze_km is null from public.il_oneriler where place_id = 'ChIJ_1526_hat_bos'), '#1526: hattın google_30g satırı da yüklemede boş kalır';
  assert (select konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ_1535_hat_konumsuz'),
    '#1535 KK1: hat yüklemesindeki osm''siz, place_id''li konumsuz satır google_30g almaz';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-1526h' and osm is not null and konum_kaynagi = 'osm') = 3,
    '#1535 KK1: hattın osm''li satırları değişmez';
  assert (select count(*) from public.il_oneriler where il_slug = 'il-1526h' and merkeze_km_turetilmis) = 0, '#1535 KK2: hat değeri işaretsiz';
end $$;
-- 25. gün: places-yenile konumu yeniden yazar (UPDATE OF lat, lng; gezi.il_yukleme UPDATE'i korumaz).
update public.il_listeleri set yayinda = true, yayinlandi_at = now() where il_slug = 'il-1526h';
update public.il_oneriler set google_fetched_at = now() - interval '26 days' where place_id in ('ChIJ_1526_hat_bos', 'ChIJ_1526_hat_dolu');
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1526_hat_bos', 40.0 + degrees(4.0 / 6371), 31.0) = 1, '#1526: hattın boş satırının konumu yenilenir';
  assert public.places_koordinat_yenile('ChIJ_1526_hat_dolu', 40.0 + degrees(4.0 / 6371), 31.0) = 1, '#1526: hattın dolu satırının konumu yenilenir';
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_hat_bos') = 4.0,
    '#1526: yenilemede (UPDATE) dosyadaki boş merkeze_km aynı kuralla dolar';
  assert (select merkeze_km from public.il_oneriler where place_id = 'ChIJ_1526_hat_dolu') = 9, '#1526: yenileme dosyadaki dolu değeri değiştirmez';
end $$;
reset role;
-- #1535 KK2: 30. günde boşaltma işaretli (yenilemede türetilen) değeri boşaltır, hattın dosyadan getirdiği değeri bırakır.
update public.il_oneriler set google_fetched_at = now() - interval '31 days' where place_id in ('ChIJ_1526_hat_bos', 'ChIJ_1526_hat_dolu');
do $$ begin
  assert public.il_konum_bosalt(30) >= 2, '#1535: 30 günü geçen hat konumları boşalır';
  assert (select lat is null and merkeze_km is null and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_hat_bos'),
    '#1535 KK2: boşaltmada işaretli değer boşalır';
  assert (select lat is null and merkeze_km = 9 and not merkeze_km_turetilmis from public.il_oneriler where place_id = 'ChIJ_1526_hat_dolu'),
    '#1535 KK2: boşaltmada hattın değeri kalır';
end $$;
-- #1535 KK3: haversine h kayan nokta hatasıyla 1'i aşınca asin hata vermez. Neredeyse karşı uçtaki bu çiftte h = 1 + 4,4e-16
-- ve sqrt(h) > 1: sınırsız `asin(sqrt(h))` "input is out of range" verir ve konum yazımı bütünüyle düşerdi. Tanım da denetlenir.
do $$ begin
  assert (select pg_get_functiondef('public.il_oneri_merkeze_km()'::regprocedure) like '%asin(least(1, sqrt(h)))%'),
    '#1535 KK3: asin(least(1, sqrt(h)))';
end $$;
insert into public.il_listeleri (il_slug, il, yayinda, yayinlandi_at) values ('il-1535a', 'Karşı', true, now());
insert into public.il_oneriler (il_slug, sira, ad, kategori, merkeze_km, osm, lat, lng, konum_kaynagi) values
  ('il-1535a', 1, 'Merkez', 'tarih', 0, 'node/15351', -64.90090710524076, -158.73771078229984, 'osm');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id) values ('il-1535a', 2, 'Karşı uç', 'doga', 'ChIJ_1535_karsi');
set role service_role;
do $$ begin
  assert public.places_koordinat_yenile('ChIJ_1535_karsi', 64.90090745377267, 21.262288714761908) = 1, '#1535 KK3: h > 1 olunca konum yazımı düşmez';
  assert (select merkeze_km = 20015.1 from public.il_oneriler where place_id = 'ChIJ_1535_karsi'), '#1535 KK3: karşı uç π·R = 20015,1 km';
end $$;
reset role;
delete from public.places_yenileme_deneme where place_id like 'ChIJ_1526_%' or place_id like 'ChIJ_1535_%';
delete from public.il_listeleri where il_slug like 'il-1526%' or il_slug = 'il-1535a';

-- ── #1574 B1: il çalışma alanı verisi ──
-- Yer durumu: gorunur ikiye ayrılır; yer_durumu yazılır, durum okunur, gorunur hep durum = 'oneri' ile aynı.
select public.icerik_il_taslak_yukle('{"il": "B1 Deneme", "slug": "il-1574", "oneriler": [
  {"sira": 1, "ad": "Kale", "kategori": "tarih", "osm": "node/15741"},
  {"sira": 2, "ad": "Küçük cami", "kategori": "tarih", "osm": "node/15742"},
  {"sira": 3, "ad": "Göl", "kategori": "doga", "osm": "node/15743"},
  {"sira": 4, "ad": "Han", "kategori": "tarih", "osm": "node/15744"}]}'::jsonb);
do $$ begin
  assert (select bool_and(durum = 'oneri' and yer_durumu = 'oneri' and gorunur) from public.il_oneriler where il_slug = 'il-1574'),
    '#1574 B1: yüklenen yer öneri';
end $$;
-- Eski BO "Gizle" anahtarı aday yapar; yer_durumu yazılınca gorunur ondan türer.
update public.il_oneriler set gorunur = false where il_slug = 'il-1574' and sira = 2;
update public.il_oneriler set yer_durumu = 'yeni' where il_slug = 'il-1574' and sira = 3;
update public.il_oneriler set yer_durumu = 'elendi', konum_dogrulanamadi = true where il_slug = 'il-1574' and sira = 4;
do $$ begin
  assert (select durum = 'aday' and not gorunur from public.il_oneriler where il_slug = 'il-1574' and sira = 2), '#1574 B1: gizle → aday';
  assert (select durum = 'yeni' and not gorunur from public.il_oneriler where il_slug = 'il-1574' and sira = 3), '#1574 B1: yeni görünmez';
  assert (select durum = 'elendi' and not gorunur and konum_dogrulanamadi from public.il_oneriler where il_slug = 'il-1574' and sira = 4),
    '#1574 B1: elendi görünmez, konum işareti ayrı';
end $$;
update public.il_oneriler set yer_durumu = 'oneri' where il_slug = 'il-1574' and sira = 3;
update public.il_oneriler set gorunur = true where il_slug = 'il-1574' and sira = 4;
do $$ begin
  assert (select durum = 'oneri' and gorunur from public.il_oneriler where il_slug = 'il-1574' and sira = 3), '#1574 B1: yeni → öneri görünür';
  assert (select durum = 'oneri' and gorunur from public.il_oneriler where il_slug = 'il-1574' and sira = 4), '#1574 B1: göster → öneri';
end $$;
update public.il_oneriler set yer_durumu = 'yeni' where il_slug = 'il-1574' and sira = 3;
-- Var olan (B1 öncesi) satır: yer_durumu boş, durum gorunur'dan türer. Tutarsız çift reddedilir; bilinmeyen durum reddedilir.
do $$ begin
  assert (select count(*) from public.il_oneriler where yer_durumu is null and durum <> case when gorunur then 'oneri' else 'aday' end) = 0,
    '#1574 B1: boş yer_durumu gorunur''dan türer';
end $$;
select pg_temp.hata_bekle($$update public.il_oneriler set yer_durumu = 'gizli' where il_slug = 'il-1574' and sira = 1$$, '23514');
select pg_temp.hata_bekle($$update public.il_oneriler set durum = 'aday' where il_slug = 'il-1574' and sira = 1$$, '428C9');
-- Tanıtım: değer biçimi alan alan denetlenir.
insert into public.il_tanitim (il_slug, alan, taslak, onayli, kaynaklar) values
  ('il-1574', 'tema', '["Doğa ve göller", "Tarih"]', '["Doğa ve göller", "Tarih"]', '{https://example.org/bitlis}'),
  ('il-1574', 'ideal_sure', '{"gun": 3, "not": "merkez · Ahlat"}', '{"gun": 3, "not": "merkez · Ahlat"}', '{}'),
  ('il-1574', 'iyi_aylar', '["kis","kis","kis","ilkbahar","ilkbahar","yok","yok","yok","sonbahar","sonbahar","yok","kis"]', null, '{}'),
  ('il-1574', 'havalimani', '"Yok · en yakın Muş (~1 sa)"', null, '{}');
insert into public.il_tanitim (il_slug, alan, onayli)
  select 'il-1574', 'one_cikan', jsonb_build_array(
    (select id from public.il_oneriler where il_slug = 'il-1574' and sira = 1)::text,
    (select id from public.il_oneriler where il_slug = 'il-1574' and sira = 2)::text);
select pg_temp.hata_bekle($$insert into public.il_tanitim (il_slug, alan, taslak) values ('il-1574', 'kapak', '"x"')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_tanitim (il_slug, alan, taslak) values ('il-1574', 'bolge', '""')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_tanitim (il_slug, alan, taslak) values ('il-1574', 'mevsim_notu', to_jsonb(repeat('a', 201)))$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set taslak = '{"gun": 15}' where il_slug = 'il-1574' and alan = 'ideal_sure'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set taslak = '{"gun": 2, "x": 1}' where il_slug = 'il-1574' and alan = 'ideal_sure'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set taslak = '["kis"]' where il_slug = 'il-1574' and alan = 'iyi_aylar'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set taslak = '["kis","kis","kis","kis","kis","yaz","yaz","yaz","kis","kis","kis","kis"]' where il_slug = 'il-1574' and alan = 'iyi_aylar'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set taslak = '["a","b","c","d","e","f","g"]' where il_slug = 'il-1574' and alan = 'tema'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set kaynaklar = '{http://example.org}' where il_slug = 'il-1574' and alan = 'tema'$$, '23514');
select pg_temp.hata_bekle($$update public.il_tanitim set onayli = '["x"]' where il_slug = 'il-1574' and alan = 'one_cikan'$$, '23514');
do $$ begin
  assert (select taslak_at is not null and onaylandi_at is not null from public.il_tanitim where il_slug = 'il-1574' and alan = 'tema'),
    '#1574 B1: damgalar kendiliğinden';
  assert (select taslak_at is not null and onaylandi_at is null from public.il_tanitim where il_slug = 'il-1574' and alan = 'havalimani'),
    '#1574 B1: onaysız alanın onay damgası boş';
end $$;
-- İlgi alanları ve eşleme: yalnız aynı ilin yeri; aynı ad iki kez olmaz.
insert into public.il_listeleri (il_slug, il) values ('il-1574b', 'Başka');
insert into public.il_oneriler (il_slug, sira, ad, kategori, osm) values ('il-1574b', 1, 'Başka yer', 'doga', 'node/15749');
update public.il_tanitim set onayli = onayli || jsonb_build_array((select id from public.il_oneriler where il_slug = 'il-1574b')::text)
 where il_slug = 'il-1574' and alan = 'one_cikan';
insert into public.il_ilgi_alanlari (il_slug, sira, ad, aciklama, durum) values
  ('il-1574', 1, 'Tarihi yapılar', 'Kale, medrese, kervansaray', 'onayli'),
  ('il-1574', 2, 'Göller ve doğa', null, 'bekliyor'),
  ('il-1574', 3, 'Kapalı seçenek', null, 'onayli');
update public.il_ilgi_alanlari set acik = false where il_slug = 'il-1574' and sira = 3;
insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  select a.id, o.id, case o.sira when 1 then 'mutlaka' when 2 then 'yer_kalirsa' else 'tercihen' end, o.sira
    from public.il_ilgi_alanlari a, public.il_oneriler o
   where a.il_slug = 'il-1574' and a.sira = 1 and o.il_slug = 'il-1574' and o.sira in (1, 2, 3);
insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  select a.id, o.id, 'mutlaka', 1 from public.il_ilgi_alanlari a, public.il_oneriler o
   where a.il_slug = 'il-1574' and a.sira = 2 and o.il_slug = 'il-1574' and o.sira = 1;
select pg_temp.hata_bekle($$insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  select a.id, o.id, 'mutlaka', 9 from public.il_ilgi_alanlari a, public.il_oneriler o
   where a.il_slug = 'il-1574' and a.sira = 1 and o.il_slug = 'il-1574b'$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  select a.id, o.id, 'bazen', 9 from public.il_ilgi_alanlari a, public.il_oneriler o
   where a.il_slug = 'il-1574' and a.sira = 1 and o.il_slug = 'il-1574' and o.sira = 4$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_ilgi_alanlari (il_slug, sira, ad) values ('il-1574', 9, ' tarihi yapılar ')$$, '23505');
insert into public.il_plan_kurallari (il_slug, sira, tur, metin, ayrinti) values
  ('il-1574', 1, 'ilce_kumesi', 'Günler ilçe kümelerine göre', '{"kumeler": [["Merkez"], ["Ahlat", "Adilcevaz"]]}'),
  ('il-1574', 2, 'otel_ussu', 'Otel üssü önerisi: Tatvan', null),
  ('il-1574b', 1, 'otel_ussu', 'Taslak ilin üssü', null);
select pg_temp.hata_bekle($$insert into public.il_plan_kurallari (il_slug, sira, tur, metin) values ('il-1574', 3, 'hava', 'X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_plan_kurallari (il_slug, sira, tur, metin, ayrinti) values ('il-1574', 3, 'diger', 'X', '[1]')$$, '23514');
-- Taslak il: okuma fonksiyonları boş döner.
set role anon;
do $$ begin
  assert public.il_tanitimi_oku('il-1574') = '{}'::jsonb, '#1574 B1: taslak ilin tanıtımı anon''a boş';
  assert public.il_ilgi_alanlari_oku('il-1574') = '[]'::jsonb, '#1574 B1: taslak ilin ilgi alanları anon''a boş';
  assert public.il_otel_usleri_oku('il-1574') = '[]'::jsonb, '#1574 otel üssü: taslak ilin üsleri anon''a boş';
end $$;
select pg_temp.hata_bekle($$select 1 from public.il_tanitim$$, '42501');
select pg_temp.hata_bekle($$select 1 from public.il_ilgi_alanlari$$, '42501');
select pg_temp.hata_bekle($$select 1 from public.il_ilgi_alani_yerleri$$, '42501');
select pg_temp.hata_bekle($$select 1 from public.il_plan_kurallari$$, '42501');
reset role;
update public.il_listeleri set yayinda = true, yayinlandi_at = now() where il_slug = 'il-1574';
-- Yayındaki il: anon yalnız onaylı alanları ve açık + onaylı ilgi alanlarını okur; tablolara doğrudan erişemez.
set role anon;
do $$
declare
  t jsonb := public.il_tanitimi_oku('il-1574');
  i jsonb := public.il_ilgi_alanlari_oku('il-1574');
begin
  assert t ? 'tema' and t ? 'ideal_sure' and not (t ? 'havalimani') and not (t ? 'iyi_aylar'), '#1574 B1: yalnız onaylı alan döner';
  assert (t -> 'ideal_sure' ->> 'gun') = '3', '#1574 B1: onaylı değer döner';
  assert jsonb_array_length(t -> 'one_cikan') = 1 and (t -> 'one_cikan' -> 0 ->> 'ad') = 'Kale',
    '#1574 B1: öne çıkanlarda yalnız bu ilin öneri durumundaki yeri, adıyla (aday ve başka ilin yeri düşer)';
  assert t::text not like '%example.org%', '#1574 B1: kaynak bağlantısı uygulamaya dönmez';
  assert jsonb_array_length(i) = 1 and (i -> 0 ->> 'ad') = 'Tarihi yapılar', '#1574 B1: yalnız açık ve onaylı ilgi alanı';
  assert (i -> 0 ->> 'yer_sayisi') = '2', '#1574 B1: yeni yer ilgi alanında dönmez, aday döner';
  assert (select array_agg(e ->> 'ad' order by n) from jsonb_array_elements(i -> 0 -> 'yerler') with ordinality x(e, n)) = '{Kale,"Küçük cami"}',
    '#1574 B1: yerler sırayla';
  assert (i -> 0 -> 'yerler' -> 1 ->> 'oncelik') = 'yer_kalirsa', '#1574 B1: öncelik döner';
  assert jsonb_array_length(public.il_otel_usleri_oku('il-1574')) = 1
     and (public.il_otel_usleri_oku('il-1574') -> 0 ->> 'metin') = 'Otel üssü önerisi: Tatvan',
    '#1574 otel üssü: yayındaki ilde yalnız otel_ussu kuralı döner (ilçe kümesi dönmez)';
  assert public.il_otel_usleri_oku('il-1574b') = '[]'::jsonb and public.il_otel_usleri_oku('yok') = '[]'::jsonb,
    '#1574 otel üssü: taslak ilin (kuralı olsa da) ya da olmayan ilin üsleri boş';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-1574' and ad = 'Küçük cami'),
    '#1574 B1: aday yer uygulamanın öneri listesinde görünmez';
end $$;
select pg_temp.hata_bekle($$select 1 from public.il_tanitim$$, '42501');
select pg_temp.hata_bekle($$insert into public.il_tanitim (il_slug, alan, onayli) values ('il-1574', 'bolge', '"x"')$$, '42501');
reset role;
-- Sıradan hesap: okumaz, yazamaz (RLS); okuma fonksiyonlarını çağırır.
select (select id from public.il_ilgi_alanlari where il_slug = 'il-1574' and sira = 2) as "B1_ALAN",
       (select id from public.il_oneriler where il_slug = 'il-1574' and sira = 2) as "B1_YER" \gset
set role authenticated;
select pg_temp.as_user(:A);
do $$ begin
  assert not exists (select 1 from public.il_tanitim), '#1574 B1: sıradan hesap tanıtım tablosunu görmez';
  assert not exists (select 1 from public.il_ilgi_alanlari), '#1574 B1: sıradan hesap ilgi alanlarını görmez';
  assert not exists (select 1 from public.il_ilgi_alani_yerleri), '#1574 B1: sıradan hesap eşlemeyi görmez';
  assert not exists (select 1 from public.il_plan_kurallari), '#1574 B1: sıradan hesap plan kurallarını görmez';
  assert public.il_tanitimi_oku('il-1574') ? 'tema', '#1574 B1: sıradan hesap onaylı tanıtımı okur';
  assert jsonb_array_length(public.il_otel_usleri_oku('il-1574')) = 1, '#1574 otel üssü: sıradan hesap üsleri okur';
end $$;
select pg_temp.hata_bekle($$insert into public.il_tanitim (il_slug, alan, onayli) values ('il-1574', 'bolge', '"x"')$$, '42501');
select pg_temp.hata_bekle($$insert into public.il_ilgi_alanlari (il_slug, sira, ad) values ('il-1574', 8, 'X')$$, '42501');
select pg_temp.hata_bekle($$insert into public.il_plan_kurallari (il_slug, sira, tur, metin) values ('il-1574', 8, 'diger', 'X')$$, '42501');
select pg_temp.hata_bekle(format($$insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  values (%L, %L, 'mutlaka', 9)$$, :'B1_ALAN', :'B1_YER'), '42501');
select pg_temp.hata_bekle($$select public.il_oneri_durum_esle()$$, '42501');
select pg_temp.hata_bekle($$select public.il_ilgi_alani_yeri_denetle()$$, '42501');
update public.il_tanitim set onayli = '["Saldırgan"]' where alan = 'tema';
update public.il_oneriler set yer_durumu = 'elendi' where il_slug = 'il-1574';
delete from public.il_ilgi_alani_yerleri;
reset role;
do $$ begin
  assert (select onayli = '["Doğa ve göller", "Tarih"]' from public.il_tanitim where il_slug = 'il-1574' and alan = 'tema'),
    '#1574 B1: sıradan hesap tanıtımı değiştiremez';
  assert not exists (select 1 from public.il_oneriler where il_slug = 'il-1574' and durum = 'elendi'), '#1574 B1: sıradan hesap yer durumunu değiştiremez';
  assert (select count(*) from public.il_ilgi_alani_yerleri e join public.il_ilgi_alanlari a on a.id = e.ilgi_alani_id where a.il_slug = 'il-1574') = 4,
    '#1574 B1: sıradan hesap eşlemeyi silemez';
end $$;
-- Admin: okur, onaylar, durumu değiştirir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
update public.il_tanitim set onayli = taslak where il_slug = 'il-1574' and alan = 'havalimani';
update public.il_oneriler set yer_durumu = 'aday' where il_slug = 'il-1574' and sira = 3;
update public.il_ilgi_alanlari set durum = 'onayli' where il_slug = 'il-1574' and sira = 2;
do $$ begin
  assert (select count(*) from public.il_tanitim where il_slug = 'il-1574') = 5, '#1574 B1: admin tanıtımı okur';
  assert (select count(*) from public.il_plan_kurallari where il_slug = 'il-1574') = 2, '#1574 B1: admin plan kurallarını okur';
end $$;
insert into public.il_plan_kurallari (il_slug, sira, tur, metin, ayrinti) values
  ('il-1574', 4, 'otel_ussu', 'Ahlat da olur', '{"ilce": "Ahlat"}'), ('il-1574', 3, 'yemek', 'Büryan kebabı', null);
do $$ begin
  assert (select array_agg(e ->> 'metin' order by n) from jsonb_array_elements(public.il_otel_usleri_oku('il-1574')) with ordinality x(e, n))
     = '{"Otel üssü önerisi: Tatvan","Ahlat da olur"}', '#1574 otel üssü: admin eklediği üs sırayla döner, yemek dönmez';
  assert (public.il_otel_usleri_oku('il-1574') -> 1 -> 'ayrinti' ->> 'ilce') = 'Ahlat', '#1574 otel üssü: ayrinti döner';
  assert public.il_tanitimi_oku('il-1574') ? 'havalimani', '#1574 B1: admin onayı uygulamaya geçer';
  assert jsonb_array_length(public.il_ilgi_alanlari_oku('il-1574')) = 2, '#1574 B1: onaylanan ilgi alanı döner';
  assert (public.il_ilgi_alanlari_oku('il-1574') -> 0 ->> 'yer_sayisi') = '3', '#1574 B1: adaya çevrilen yer ilgi alanına girer';
end $$;
update public.il_oneriler set yer_durumu = 'elendi' where il_slug = 'il-1574' and sira = 2;
do $$ begin
  assert (public.il_ilgi_alanlari_oku('il-1574') -> 0 ->> 'yer_sayisi') = '2', '#1574 B1: elenen yer ilgi alanından düşer';
end $$;
reset role;
-- Sınır (başlıkta yazılı): taslak ilin yeniden yüklenmesi yerleri yeniden yazar; eşleme gider, il verisi kalır.
insert into public.il_ilgi_alanlari (il_slug, sira, ad, durum) values ('il-1574b', 1, 'Doğa', 'onayli');
insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira)
  select a.id, o.id, 'mutlaka', 1 from public.il_ilgi_alanlari a, public.il_oneriler o where a.il_slug = 'il-1574b' and o.il_slug = 'il-1574b';
select public.icerik_il_taslak_yukle('{"il": "Başka", "slug": "il-1574b", "oneriler": [{"sira": 1, "ad": "Başka yer", "kategori": "doga", "osm": "node/15749"}]}'::jsonb);
do $$ begin
  assert exists (select 1 from public.il_ilgi_alanlari where il_slug = 'il-1574b'), '#1574 B1: yeniden yüklemede ilgi alanı kalır';
  assert not exists (select 1 from public.il_ilgi_alani_yerleri e join public.il_ilgi_alanlari a on a.id = e.ilgi_alani_id where a.il_slug = 'il-1574b'),
    '#1574 B1: yeniden yüklemede eşleme gider (B3 koruyacak)';
end $$;
-- Yer silinince eşlemesi gider; liste silinince her şey gider (yeni tablolar).
delete from public.il_oneriler where il_slug = 'il-1574' and sira = 3;
do $$ begin
  assert (select count(*) from public.il_ilgi_alani_yerleri e join public.il_ilgi_alanlari a on a.id = e.ilgi_alani_id where a.il_slug = 'il-1574') = 3,
    '#1574 B1: silinen yerin eşlemesi gider';
end $$;
delete from public.il_listeleri where il_slug in ('il-1574', 'il-1574b');
do $$ begin
  assert not exists (select 1 from public.il_tanitim where il_slug = 'il-1574')
     and not exists (select 1 from public.il_ilgi_alanlari where il_slug = 'il-1574')
     and not exists (select 1 from public.il_plan_kurallari where il_slug = 'il-1574'), '#1574 B1: liste silinince il verisi gider';
end $$;

-- #1574 B5: Geziler sekmesi › kullanıcı seyahatlerinin toplu özeti (`il_gezi_ozeti`). Yalnız admin; yalnız sayılar; yer en az
-- 3 ayrı seyahatte geçmeli; hazır gezide olan yer boşlukta görünmez; 90 günden eski ve başka şehrin seyahati sayılmaz.
insert into public.il_listeleri (il_slug, il) values ('il-1574g', 'Gezili');
insert into public.sehirler (ad, slug, lat, lng, yayin, place_id, tz, ulke_kodu) values
  ('Gezili', 'il-1574g', 38.4, 42.1, false, 'ChIJ_1574_gezi_sehri', 'Europe/Istanbul', 'TR');
insert into public.il_oneriler (il_slug, sira, ad, kategori, place_id, yer_durumu) values
  ('il-1574g', 1, 'Krater gölü', 'doga', 'ChIJ_1574_gol', 'oneri'),
  ('il-1574g', 2, 'Hizan köyleri', 'doga', 'ChIJ_1574_koy', 'aday'),
  ('il-1574g', 3, 'Az giden', 'tarih', 'ChIJ_1574_az', 'oneri'),
  ('il-1574g', 4, 'Elenen yer', 'tarih', 'ChIJ_1574_elenen', 'elendi');
insert into public.geziler (sehir_id, baslik, slug, gun_sayisi, mekan_sayisi)
  select id, 'Gezili üç gün', 'gezili-1574', 3, 1 from public.sehirler where slug = 'il-1574g';
insert into public.gezi_gunleri (gezi_id, sira) select id, 1 from public.geziler where slug = 'gezili-1574';
insert into public.gezi_duraklari (gezi_gun_id, sira, place_id, ad, lat, lng)
  select gg.id, 1, 'ChIJ_1574_gol', 'Krater gölü', 38.6, 42.2 from public.gezi_gunleri gg join public.geziler g on g.id = gg.gezi_id where g.slug = 'gezili-1574';
-- 4 seyahat bu ilde, 3 ayrı kişiden (E'nin ikisi; biri 2 günlük, üçü 3 günlük), 1'i 120 gün önce, 1'i başka şehirde.
insert into auth.users (id, email, email_confirmed_at) values
  ('15740000-0000-4000-8000-000000000001', 'k1@example.com', now()),
  ('15740000-0000-4000-8000-000000000002', 'k2@example.com', now());
insert into public.trips (owner_id, city_place_id, city_label, lat, lng, tz, created_at)
  select o::uuid, c, 'Gezili ' || n, 38.4, 42.1, 'Europe/Istanbul', now() - make_interval(days => g)
  from (values (1, 'ChIJ_1574_gezi_sehri', 1, :E), (2, 'ChIJ_1574_gezi_sehri', 5, :E),
               (3, 'ChIJ_1574_gezi_sehri', 30, '15740000-0000-4000-8000-000000000001'),
               (4, 'ChIJ_1574_gezi_sehri', 89, '15740000-0000-4000-8000-000000000002'),
               (5, 'ChIJ_1574_gezi_sehri', 120, '15740000-0000-4000-8000-000000000001'),
               (6, 'ChIJ_1574_baska_sehir', 2, '15740000-0000-4000-8000-000000000002')) v(n, c, g, o);
insert into public.days (trip_id, index)
  select t.id, i from public.trips t, generate_series(1, 3) i
   where t.city_label like 'Gezili %' and not (t.city_label = 'Gezili 1' and i = 3)
     and not exists (select 1 from public.days d where d.trip_id = t.id and d.index = i);
-- Göl ve köy 4 seyahatte / 3 kişide (+ eski ve başka şehir), elenen de; az giden 3 seyahatte ama 2 kişide (E'nin ikisi + k1'in
-- eski seyahati sayılmaz): tek kişinin seyahatleri eşiği geçirmez.
insert into public.places (trip_id, place_id, lat, lng, added_by)
  select t.id, p, 38.5, 42.2, :E from public.trips t, (values ('ChIJ_1574_gol'), ('ChIJ_1574_koy'), ('ChIJ_1574_elenen')) v(p)
   where t.city_label like 'Gezili %';
insert into public.places (trip_id, place_id, lat, lng, added_by)
  select t.id, 'ChIJ_1574_az', 38.5, 42.2, :E from public.trips t where t.city_label in ('Gezili 1', 'Gezili 2', 'Gezili 4', 'Gezili 5', 'Gezili 6');
set role anon;
select set_config('request.jwt.claims', '{}', false);
select pg_temp.hata_bekle($$select public.il_gezi_ozeti('il-1574g')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:A);
select pg_temp.hata_bekle($$select public.il_gezi_ozeti('il-1574g')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o jsonb := public.il_gezi_ozeti('il-1574g');
begin
  assert (o ->> 'kurulan') = '4', '#1574 B5: yalnız bu ilin son 90 gündeki seyahatleri sayılır';
  assert (o ->> 'ortalama_gun') = '2.8', '#1574 B5: ortalama gün (2+3+3+3)/4';
  assert (select array_agg(e ->> 'ad' order by n) from jsonb_array_elements(o -> 'en_cok_eklenen') with ordinality x(e, n)) = '{"Krater gölü","Hizan köyleri"}',
    '#1574 B5: en çok eklenen: öneri ve aday, en az 3 kişi (az giden ve elenen düşer)';
  assert (o -> 'en_cok_eklenen' -> 0 ->> 'kisi') = '3', '#1574 B5: yer başına kişi sayısı (aynı kişinin iki seyahati bir)';
  assert jsonb_array_length(o -> 'bosluk') = 1 and (o -> 'bosluk' -> 0 ->> 'ad') = 'Hizan köyleri', '#1574 B5: hazır gezide olan yer boşlukta yok';
  assert o::text not like '%ChIJ%' and o::text not like '%eceeceec%' and o::text not like '%Gezili %',
    '#1574 B5: place_id, kullanıcı ve seyahat bilgisi dönmez';
  assert public.il_gezi_ozeti('yok-1574') -> 'kurulan' = 'null'::jsonb and public.il_gezi_ozeti('yok-1574') -> 'bosluk' = '[]'::jsonb,
    '#1574 B5: şehri olmayan il boş özet';
end $$;
reset role;
-- 3'ten az kişi: sayılar boş, listeler boş (tek kişinin seyahati ortalamadan okunmasın).
update public.trips set owner_id = :E where city_label like 'Gezili %';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  o jsonb := public.il_gezi_ozeti('il-1574g');
begin
  assert o -> 'kurulan' = 'null'::jsonb and o -> 'ortalama_gun' = 'null'::jsonb, '#1574 B5: 3''ten az kişide sayılar boş';
  assert o -> 'en_cok_eklenen' = '[]'::jsonb and o -> 'bosluk' = '[]'::jsonb, '#1574 B5: tek kişinin üç seyahatindeki yer listelenmez';
end $$;
reset role;
do $$ begin
  assert not has_function_privilege('anon', 'public.il_gezi_ozeti(text)', 'execute'), '#1574 B5: anon çalıştıramaz';
end $$;
delete from public.trips where city_label like 'Gezili %';
delete from auth.users where id in ('15740000-0000-4000-8000-000000000001', '15740000-0000-4000-8000-000000000002');
delete from public.geziler where slug = 'gezili-1574';
delete from public.sehirler where slug = 'il-1574g';
delete from public.il_listeleri where il_slug = 'il-1574g';

-- ---------------------------------------------------------------- #1574 B2c: Openverse (Flickr) fotoğraf adayları
-- Aynı tablo, aynı onay (#1318). Yalnız Flickr'ın açık sunucusu + flickr.com fotoğraf sayfası (aynı numara); lisans
-- beyaz listesi Commons'la aynı; NC/ND, Google, başka sunucu reddedilir. Uygulama yalnız onaylıyı görür.
insert into public.il_listeleri (il_slug, il, yayinda) values ('ov-1574', 'Openverse İli', true);
insert into public.il_oneriler (id, il_slug, sira, ad, kategori, osm) values
  ('15740000-0000-4000-8000-0000000000c1', 'ov-1574', 1, 'Krater Gölü', 'doga', 'way/15741');
do $$ declare r jsonb; begin
  r := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'ov-1574', 'yerler', jsonb_build_array(
    jsonb_build_object('osm', 'way/15741', 'ad', 'Krater Gölü', 'oneriler', '[
      {"sira": 1, "yol": "yer/ov-1574/ababababababababababab01.webp", "kaynak": "openverse",
       "kaynak_url": "https://live.staticflickr.com/65535/53000000001_0a1b2c3d4e_b.jpg", "sayfa_url": "https://www.flickr.com/photos/gezgin@N05/53000000001/",
       "lisans": "CC BY 2.0", "yazar": "gezgin", "atif": "Foto: gezgin · CC BY 2.0"},
      {"sira": 2, "yol": "yer/ov-1574/ababababababababababab02.webp", "kaynak": "openverse",
       "kaynak_url": "https://farm8.staticflickr.com/7001/53000000002_ffee.jpg", "sayfa_url": "https://www.flickr.com/photos/anon/53000000002",
       "lisans": "CC0", "yazar": "anonim", "atif": "Foto: anonim · CC0"}]'::jsonb))));
  assert r ->> 'eklenen' = '2', '#1574 B2c: Openverse adayı yazılır ' || r::text;
end $$;
-- NC lisans, Pexels lisansı, başka sunucu, Google, sayfa ile dosyanın numarası farklı: reddedilir.
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://live.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'CC BY-NC 2.0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://live.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'Pexels', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://ornek.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'CC0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://lh3.googleusercontent.com/p/x', 'https://www.flickr.com/photos/x/53000000003/', 'CC0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://live.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000999/', 'CC0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg', 'https://commons.wikimedia.org/wiki/File:G.jpg', 'CC0', 'X', 'Foto: X')$$, '23514');
-- PD (Flickr beyanı), büyük harfli ya da portlu sunucu, Commons kaynağıyla Flickr adresi: reddedilir.
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://live.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'PD', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://LIVE.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'CC0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'openverse',
  'https://live.staticflickr.com:8443/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'CC0', 'X', 'Foto: X')$$, '23514');
select pg_temp.hata_bekle($$insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
  values ('15740000-0000-4000-8000-0000000000c1', 3, 'yer/ov-1574/ababababababababababab03.webp', 'commons',
  'https://live.staticflickr.com/65535/53000000003_aa_b.jpg', 'https://www.flickr.com/photos/x/53000000003/', 'CC0', 'X', 'Foto: X')$$, '23514');
-- Anon ve sıradan hesap Openverse adayını görmez.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.yer_foto_onerileri where kaynak = 'openverse'$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:U1318);
do $$ begin
  assert (select count(*) from public.yer_foto_onerileri where kaynak = 'openverse') = 0, '#1574 B2c: sıradan hesap Openverse adayını görmez';
end $$;
reset role;
-- Admin onaylar: atıfın kaynağı Flickr sayfası olur; diğer aday reddedilir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"iss": "https://xwqeobelyeuzoxyuvauw.supabase.co/auth/v1"}')::text, false);
select public.yer_foto_onayla((select y.id from public.yer_foto_onerileri y where y.yol = 'yer/ov-1574/ababababababababababab01.webp'),
  'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/ov-1574/ababababababababababab01.webp');
reset role;
do $$ begin
  assert (select foto_atif = '{"yazar": "gezgin", "lisans": "CC BY 2.0", "kaynak_url": "https://www.flickr.com/photos/gezgin@N05/53000000001/"}'
          from public.il_oneriler where id = '15740000-0000-4000-8000-0000000000c1'), '#1574 B2c: onaylanan Openverse adayı fotoğraf ve Flickr atfı olur';
  assert (select durum = 'reddedildi' from public.yer_foto_onerileri where yol = 'yer/ov-1574/ababababababababababab02.webp'),
    '#1574 B2c: aynı yerin diğer adayı reddedilir';
end $$;
set role anon;
do $$ begin
  assert (select foto_atif ->> 'kaynak_url' like 'https://www.flickr.com/photos/%' from public.il_oneriler where id = '15740000-0000-4000-8000-0000000000c1'),
    '#1574 B2c: uygulama onaylı fotoğrafın Flickr atfını okur';
end $$;
reset role;
-- Atıfın kaynağı yalnız Commons, Pexels ya da Flickr sayfası (Openverse'ün kendi sayfası ya da başka site değil).
select pg_temp.hata_bekle($$update public.il_oneriler set foto_atif = '{"yazar": "Y", "lisans": "CC0", "kaynak_url": "https://openverse.org/image/x"}'
  where id = '15740000-0000-4000-8000-0000000000c1'$$, '23514');
delete from public.il_listeleri where il_slug = 'ov-1574';

-- ---------------------------------------------------------------- #1574 B2d: "Yeni aday ara" kuyruğu (yer_foto_istekleri)
\set U1574Q '''15740000-0000-4000-8000-0000000000d0'''
insert into auth.users (id, is_anonymous) values (:U1574Q, false);
insert into public.il_listeleri (il_slug, il) values ('kuyruk-1574', 'Kuyruk İli');
insert into public.il_oneriler (id, il_slug, sira, ad, kategori, osm, gorunur) values
  ('15740000-0000-4000-8000-0000000000d1', 'kuyruk-1574', 1, 'Göl Kıyısı', 'doga', 'way/15741', true),
  ('15740000-0000-4000-8000-0000000000d2', 'kuyruk-1574', 2, 'BO''dan eklenen cami', 'tarih', null, false),
  ('15740000-0000-4000-8000-0000000000d3', 'kuyruk-1574', 3, 'Adaylı yer', 'doga', null, true);
insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif) values
  ('15740000-0000-4000-8000-0000000000d3', 1, 'yer/kuyruk-1574/0123456789abcdef01234567.webp', 'commons',
   'https://upload.wikimedia.org/wikipedia/commons/a/ab/Q.jpg', 'https://commons.wikimedia.org/wiki/File:Q.jpg', 'CC0', 'Q', 'Foto: Q · CC0');
-- Anon ve sıradan hesap: tabloyu görmez, istek açamaz; hattın fonksiyonlarını çalıştıramaz.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.yer_foto_istekleri$$, '42501');
select pg_temp.hata_bekle($$select public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_kuyrugu_al(20)$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:U1574Q);
select pg_temp.hata_bekle($$select public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1')$$, '42501');
select pg_temp.hata_bekle($$insert into public.yer_foto_istekleri (oneri_id) values ('15740000-0000-4000-8000-0000000000d1')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_kuyrugu_al(20)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_kuyrugu()$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_yer_foto_istekleri_bitir('[]')$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_yer_foto_kuyrugu_al(20)$$, '42501');
select pg_temp.hata_bekle($$select public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1')$$, '42501');
reset role;
-- Admin: istek açar (gizli yer de); aynı yer ikinci kez kuyruğa girmez; bekleyen adaylı yer istenemez; doğrudan yazamaz.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  a jsonb := public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1');
  b jsonb := public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1');
  c jsonb := public.yer_foto_iste('15740000-0000-4000-8000-0000000000d2');
begin
  assert a ->> 'durum' = 'istendi' and a ->> 'id' = b ->> 'id', '#1574 B2d: aynı yer için ikinci istek kuyruğa girmez';
  assert c ->> 'durum' = 'istendi', '#1574 B2d: gizli (BO''dan eklenen) yer de istenir';
  assert (select count(*) from public.yer_foto_istekleri) = 2, '#1574 B2d: admin istekleri okur';
end $$;
select pg_temp.hata_bekle($$select public.yer_foto_iste('15740000-0000-4000-8000-0000000000d3')$$, 'P0001');
reset role;
insert into public.il_oneriler (id, il_slug, sira, ad, kategori, osm) values
  ('15740000-0000-4000-8000-0000000000d4', 'kuyruk-1574', 4, 'Fotoğraflı yer', 'doga', null),
  ('15740000-0000-4000-8000-0000000000d5', 'kuyruk-1574', 5, 'göl kıyısı', 'doga', 'way/15741');
update public.il_oneriler set foto_url = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/kuyruk-1574/0123456789abcdef01234567.webp',
  foto_atif = '{"yazar": "Q", "lisans": "CC0", "kaynak_url": "https://commons.wikimedia.org/wiki/File:Q.jpg"}'
 where id = '15740000-0000-4000-8000-0000000000d4';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.yer_foto_iste('15740000-0000-4000-8000-0000000000d4')$$, 'P0001');
select pg_temp.hata_bekle($$select public.yer_foto_iste(gen_random_uuid())$$, 'P0002');
select pg_temp.hata_bekle($$insert into public.yer_foto_istekleri (oneri_id) values ('15740000-0000-4000-8000-0000000000d3')$$, '42501');
select pg_temp.hata_bekle($$update public.yer_foto_istekleri set durum = 'bitti'$$, '42501');
reset role;
-- Sıradan hesap admin'in isteklerini görmez.
set role authenticated;
select pg_temp.as_user(:U1574Q);
do $$ begin
  assert (select count(*) from public.yer_foto_istekleri) = 0, '#1574 B2d: sıradan hesap istekleri görmez';
end $$;
reset role;
-- Aynı işlemde açılan iki istek: sırayı belirli kılmak için ikincisi bir saniye sonra sayılır.
update public.yer_foto_istekleri set istendi_at = istendi_at + interval '1 second' where oneri_id = '15740000-0000-4000-8000-0000000000d2';
-- Hat (postgres): en çok N istek alır, yerin ad/OSM/il adını ve fotoğraf durumunu görür; sonuç yazar.
do $$
declare
  k jsonb := public.icerik_yer_foto_kuyrugu_al(1);
  n integer;
begin
  assert jsonb_array_length(k) = 1 and k -> 0 ->> 'ad' = 'Göl Kıyısı' and k -> 0 ->> 'osm' = 'way/15741' and k -> 0 ->> 'il' = 'Kuyruk İli',
    '#1574 B2d: en eski istek alınır, sınır uygulanır ' || k::text;
  assert (k -> 0 ->> 'bekleyen') = '0' and (k -> 0 ->> 'fotolu') = 'false', '#1574 B2d: fotoğraf durumu döner';
  assert (select count(*) from public.yer_foto_istekleri where durum = 'calisiyor') = 1, '#1574 B2d: alınan istek çalışıyor olur';
  k := public.icerik_yer_foto_kuyrugu_al(50);
  assert jsonb_array_length(k) = 2, '#1574 B2d: kalan istek de alınır (çalışan iki istek döner)';
  -- Sıra istendi_at'e göre; aynı anda açılan iki istekte yer kimliğiyle seçilir.
  if k -> 0 ->> 'oneri_id' <> '15740000-0000-4000-8000-0000000000d1' then
    k := jsonb_build_array(k -> 1, k -> 0);
  end if;
  n := public.icerik_yer_foto_istekleri_bitir(jsonb_build_array(
    jsonb_build_object('istek_id', k -> 0 ->> 'istek_id', 'durum', 'bitti', 'aday_sayisi', 2),
    jsonb_build_object('istek_id', k -> 1 ->> 'istek_id', 'durum', 'hata', 'hata', 'arama'),
    jsonb_build_object('istek_id', gen_random_uuid(), 'durum', 'bitti')));
  assert n = 2, '#1574 B2d: yalnız çalışan istekler biter';
  assert (select aday_sayisi = 2 and bitti_at is not null from public.yer_foto_istekleri where oneri_id = '15740000-0000-4000-8000-0000000000d1'),
    '#1574 B2d: bitti ve aday sayısı';
  assert (select hata = 'arama' from public.yer_foto_istekleri where oneri_id = '15740000-0000-4000-8000-0000000000d2'), '#1574 B2d: hata kodu';
  assert public.icerik_yer_foto_kuyrugu_al(20) = '[]'::jsonb, '#1574 B2d: kuyruk boşsa boş döner';
  assert public.icerik_yer_foto_istekleri_bitir(jsonb_build_array(jsonb_build_object('istek_id', k -> 0 ->> 'istek_id', 'durum', 'hata'))) = 0,
    '#1574 B2d: biten istek yeniden yazılmaz';
end $$;
select pg_temp.hata_bekle($$select public.icerik_yer_foto_istekleri_bitir('{}')$$, '22023');
-- Admin: biten istek 24 saat içinde yenilenmez; hatalı istek "Tekrar dene" ile yeniden açılır; 24 saati geçen yenilenir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1') ->> 'durum' = 'bitti', '#1574 B2d: 24 saatte ikinci arama yok';
  assert public.yer_foto_iste('15740000-0000-4000-8000-0000000000d2') ->> 'durum' = 'istendi', '#1574 B2d: hatadan sonra tekrar dene';
end $$;
reset role;
update public.yer_foto_istekleri set istendi_at = now() - interval '25 hours' where oneri_id = '15740000-0000-4000-8000-0000000000d1';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.yer_foto_iste('15740000-0000-4000-8000-0000000000d1') ->> 'durum' = 'istendi', '#1574 B2d: 24 saat sonra yeniden aranır';
end $$;
reset role;
-- Açık istek tektir (yarış); yarıda kalan çalışan istek bir sonraki alışta hata olur.
select pg_temp.hata_bekle($$insert into public.yer_foto_istekleri (oneri_id) values ('15740000-0000-4000-8000-0000000000d1')$$, '23505');
do $$
declare
  k jsonb := public.icerik_yer_foto_kuyrugu_al(20);
begin
  assert jsonb_array_length(k) = 2, '#1574 B2d: iki açık istek alınır';
  update public.yer_foto_istekleri set baslandi_at = now() - interval '3 hours' where durum = 'calisiyor';
  assert public.icerik_yer_foto_kuyrugu_al(20) = '[]'::jsonb, '#1574 B2d: yarıda kalan istek kuyruğa dönmez';
  assert (select count(*) from public.yer_foto_istekleri where hata = 'yarida') = 2, '#1574 B2d: yarıda kalan istek hata olur';
end $$;
-- Hattın yazması kuyrukta yeri kimliğiyle eşler: aynı OSM'li ve aynı adlı ikinci yere (d5) yazar, ilkine (d1) değil.
do $$
declare
  r jsonb := public.icerik_yer_foto_onerisi_yaz(jsonb_build_object('il_slug', 'kuyruk-1574', 'yerler', jsonb_build_array(
    jsonb_build_object('oneri_id', '15740000-0000-4000-8000-0000000000d5', 'osm', 'way/15741', 'ad', 'Göl Kıyısı', 'oneriler', jsonb_build_array(
      '{"sira": 1, "yol": "yer/kuyruk-1574/89abcdef0123456789abcdef.webp", "kaynak": "commons", "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/c/cd/R.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:R.jpg", "lisans": "CC0", "yazar": "R", "atif": "Foto: R · CC0"}'::jsonb)),
    jsonb_build_object('oneri_id', '15740000-0000-4000-8000-0000000000d9', 'ad', 'Göl Kıyısı', 'oneriler', jsonb_build_array(
      '{"sira": 1, "yol": "yer/kuyruk-1574/aaaaaaaaaaaaaaaaaaaaaaaa.webp", "kaynak": "commons", "kaynak_url": "https://upload.wikimedia.org/wikipedia/commons/c/cd/S.jpg", "sayfa_url": "https://commons.wikimedia.org/wiki/File:S.jpg", "lisans": "CC0", "yazar": "S", "atif": "Foto: S · CC0"}'::jsonb)))));
begin
  assert r ->> 'eklenen' = '1' and r ->> 'eslesmeyen' = '1', '#1574 B2d: kimlikle eşler, bilinmeyen kimlik adla eşlenmez ' || r::text;
  assert exists (select 1 from public.yer_foto_onerileri where oneri_id = '15740000-0000-4000-8000-0000000000d5'), '#1574 B2d: aday istenen yere yazılır';
  assert not exists (select 1 from public.yer_foto_onerileri where oneri_id = '15740000-0000-4000-8000-0000000000d1'), '#1574 B2d: aynı adlı ilk yere yazılmaz';
end $$;
-- Çalışan istek sınırı: iptal edilen işin çalışan istekleri dururken yeni alınan sayı sınırı aşmaz.
update public.yer_foto_istekleri set durum = 'calisiyor', baslandi_at = now(), hata = null, bitti_at = null
 where id = (select id from public.yer_foto_istekleri where oneri_id = '15740000-0000-4000-8000-0000000000d1' and hata = 'yarida');
insert into public.yer_foto_istekleri (oneri_id) values ('15740000-0000-4000-8000-0000000000d2');
do $$ begin
  assert jsonb_array_length(public.icerik_yer_foto_kuyrugu_al(1)) = 1, '#1574 B2d: çalışan istek sınırdan düşülür';
  assert (select durum from public.yer_foto_istekleri where oneri_id = '15740000-0000-4000-8000-0000000000d2' and hata is null) = 'istendi',
    '#1574 B2d: sınır doluyken yeni istek beklemede kalır';
end $$;
-- Yer silinince istekleri de gider.
delete from public.il_listeleri where il_slug = 'kuyruk-1574';
do $$ begin
  assert not exists (select 1 from public.yer_foto_istekleri where oneri_id::text like '15740000-0000-4000-8000-0000000000d%'), '#1574 B2d: yer silinince istek gider';
end $$;
delete from auth.users where id = :U1574Q;

-- ---------------------------------------------------------------- #1574 B3a: "Araştırmayı başlat" kuyruğu (il_arastirma_istekleri)
\set U1574R '''15740000-0000-4000-8000-0000000000e0'''
insert into auth.users (id, is_anonymous) values (:U1574R, false);
insert into public.il_listeleri (il_slug, il) values ('arastirma-1574', 'Araştırma İli'), ('arastirma-1574b', 'İkinci İl');
-- Anon, sıradan hesap ve service_role: tabloyu görmez, istek açamaz; çalıştıranın fonksiyonlarını çalıştıramaz.
set role anon;
select pg_temp.hata_bekle($$select count(*) from public.il_arastirma_istekleri$$, '42501');
select pg_temp.hata_bekle($$select public.il_arastirma_iste('arastirma-1574')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_al()$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_user(:U1574R);
select pg_temp.hata_bekle($$select public.il_arastirma_iste('arastirma-1574')$$, '42501');
select pg_temp.hata_bekle($$insert into public.il_arastirma_istekleri (il_slug) values ('arastirma-1574')$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_al()$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_ilerleme(gen_random_uuid(), 2::smallint)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_bitir(gen_random_uuid(), 'bitti')$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_al()$$, '42501');
select pg_temp.hata_bekle($$select public.il_arastirma_iste('arastirma-1574')$$, '42501');
reset role;
-- Admin: tek il için istek açar (odak tekilleşir, boş not kalmaz); aynı il ikinci kez açılmaz; geçersiz odak ve uzun not
-- reddedilir; olmayan il yok; doğrudan yazamaz.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$
declare
  a jsonb := public.il_arastirma_iste('arastirma-1574', array['muze', 'kis', 'muze'], '  Tatvan restoranlarına bak  ');
  b jsonb := public.il_arastirma_iste('arastirma-1574', '{}', null);
  c jsonb := public.il_arastirma_iste('arastirma-1574b', '{}', '   ');
begin
  assert a ->> 'durum' = 'istendi' and (a ->> 'adim')::int = 0 and a ->> 'id' = b ->> 'id', '#1574 B3a: aynı il için ikinci istek açılmaz';
  assert a -> 'odak' = '["kis", "muze"]'::jsonb and a ->> 'odak_notu' = 'Tatvan restoranlarına bak', '#1574 B3a: odak ve not ' || a::text;
  assert c ->> 'odak_notu' is null, '#1574 B3a: boş not yazılmaz';
  assert (select count(*) from public.il_arastirma_istekleri) = 2, '#1574 B3a: admin istekleri okur';
end $$;
select pg_temp.hata_bekle($$select public.il_arastirma_iste('yok-1574')$$, 'P0002');
select pg_temp.hata_bekle($$insert into public.il_arastirma_istekleri (il_slug) values ('arastirma-1574b')$$, '42501');
select pg_temp.hata_bekle($$update public.il_arastirma_istekleri set durum = 'bitti'$$, '42501');
select pg_temp.hata_bekle($$delete from public.il_arastirma_istekleri$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_al()$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_ilerleme(gen_random_uuid(), 2::smallint)$$, '42501');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_bitir(gen_random_uuid(), 'bitti')$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select count(*) from public.il_arastirma_istekleri$$, '42501');
reset role;
-- Sıradan hesap admin'in isteklerini görmez.
set role authenticated;
select pg_temp.as_user(:U1574R);
do $$ begin
  assert (select count(*) from public.il_arastirma_istekleri) = 0, '#1574 B3a: sıradan hesap istekleri görmez';
end $$;
reset role;
-- Kısıtlar: bilinmeyen odak, 300'den uzun not, ilde ikinci açık istek.
select pg_temp.hata_bekle($$insert into public.il_arastirma_istekleri (il_slug, odak) values ('arastirma-1574b', array['google'])$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_arastirma_istekleri (il_slug, odak_notu) values ('arastirma-1574b', repeat('a', 301))$$, '23514');
select pg_temp.hata_bekle($$insert into public.il_arastirma_istekleri (il_slug) values ('arastirma-1574')$$, '23505');
update public.il_arastirma_istekleri set istendi_at = istendi_at + interval '1 second' where il_slug = 'arastirma-1574b';
-- Çalıştıran (postgres): aynı anda tek il alır; ilerleme ileri gider; biter; yarıda kalan hata olur.
do $$
declare
  k jsonb := public.icerik_il_arastirma_al();
  id1 uuid := (k ->> 'istek_id')::uuid;
  k2 jsonb;
begin
  assert k ->> 'il_slug' = 'arastirma-1574' and k ->> 'il' = 'Araştırma İli' and k -> 'odak' = '["kis", "muze"]'::jsonb
     and k ->> 'odak_notu' = 'Tatvan restoranlarına bak', '#1574 B3a: en eski istek alınır ' || k::text;
  assert (select durum = 'calisiyor' and adim = 1 from public.il_arastirma_istekleri where id = id1), '#1574 B3a: alınan istek 1. adımda';
  assert public.icerik_il_arastirma_al() is null, '#1574 B3a: bir il çalışırken ikincisi alınmaz';
  assert public.icerik_il_arastirma_ilerleme(id1, 2::smallint, null, null, 41::smallint), '#1574 B3a: 2. adım';
  assert public.icerik_il_arastirma_ilerleme(id1, 4::smallint, 39::smallint, 41::smallint), '#1574 B3a: 4. adım ilerlemesi';
  assert (select adim = 4 and adim_sayac = 39 and adim_toplam = 41 and aday_sayisi = 41 from public.il_arastirma_istekleri where id = id1),
    '#1574 B3a: ilerleme ve aday sayısı tutulur';
  assert not public.icerik_il_arastirma_ilerleme(id1, 3::smallint), '#1574 B3a: adım geri gitmez';
  assert public.icerik_il_arastirma_bitir(id1, 'bitti'), '#1574 B3a: biter';
  assert (select adim = 6 and adim_sayac is null and bitti_at is not null from public.il_arastirma_istekleri where id = id1), '#1574 B3a: biten 6. adımda';
  assert not public.icerik_il_arastirma_bitir(id1, 'hata'), '#1574 B3a: biten istek yeniden yazılmaz';
  assert not public.icerik_il_arastirma_ilerleme(id1, 6::smallint), '#1574 B3a: biten istekte ilerleme yok';
  k2 := public.icerik_il_arastirma_al();
  assert k2 ->> 'il_slug' = 'arastirma-1574b', '#1574 B3a: sıradaki il alınır';
  update public.il_arastirma_istekleri set baslandi_at = now() - interval '4 hours' where id = (k2 ->> 'istek_id')::uuid;
  assert public.icerik_il_arastirma_al() is null, '#1574 B3a: kuyruk boş';
  assert (select durum = 'hata' and hata = 'yarida' from public.il_arastirma_istekleri where id = (k2 ->> 'istek_id')::uuid),
    '#1574 B3a: yarıda kalan hata olur';
end $$;
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_ilerleme(gen_random_uuid(), 7::smallint)$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_bitir(gen_random_uuid(), 'iptal')$$, '22023');
-- Admin: biten il 24 saat içinde yeniden araştırılmaz; hatalı il "Tekrar dene" ile açılır; 24 saati geçen yenilenir.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.il_arastirma_iste('arastirma-1574') ->> 'durum' = 'bitti', '#1574 B3a: 24 saatte ikinci araştırma yok';
  assert public.il_arastirma_iste('arastirma-1574b') ->> 'durum' = 'istendi', '#1574 B3a: hatadan sonra tekrar dene';
end $$;
reset role;
update public.il_arastirma_istekleri set istendi_at = now() - interval '25 hours' where il_slug = 'arastirma-1574' and durum = 'bitti';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.il_arastirma_iste('arastirma-1574') ->> 'durum' = 'istendi', '#1574 B3a: 24 saat sonra yeniden araştırılır';
end $$;
reset role;
-- İl listesi silinince istekleri de gider.
delete from public.il_listeleri where il_slug in ('arastirma-1574', 'arastirma-1574b');
do $$ begin
  assert not exists (select 1 from public.il_arastirma_istekleri where il_slug like 'arastirma-1574%'), '#1574 B3a: il silinince istek gider';
end $$;
delete from auth.users where id = :U1574R;

-- ---------------------------------------------------------------- #1574 B3b: kuyruğu editör işler (#1592 A)
insert into public.il_listeleri (il_slug, il, yayinda) values ('kuyruk-1574', 'Kuyruk İli', true);
insert into public.il_listeleri (il_slug, il) select 'tavan-1574-' || n, 'Tavan ' || n from generate_series(1, 10) n;
insert into public.il_oneriler (il_slug, sira, ad, kategori, osm, lat, lng, konum_kaynagi, yer_durumu, merkeze_km)
  values ('kuyruk-1574', 1, 'Eski Kale', 'tarih', 'way/1574001', 38.4, 42.1, 'osm', 'oneri', 0.5),
         ('kuyruk-1574', 2, 'Küçük Cami', 'tarih', 'node/1574002', 38.41, 42.11, 'osm', 'aday', 1.2),
         ('kuyruk-1574', 3, 'Elenen Yer', 'doga', null, null, null, null, 'elendi', null);
update public.il_oneriler set place_id = 'ChIJ1574elenen0' where il_slug = 'kuyruk-1574' and ad = 'Elenen Yer';
insert into public.il_tanitim (il_slug, alan, taslak, onayli) values ('kuyruk-1574', 'bolge', '"Eski taslak"', '"Onaylı bölge"');
insert into public.il_ilgi_alanlari (il_slug, sira, ad, durum) values ('kuyruk-1574', 1, 'Tarih', 'onayli');
-- Yazan fonksiyon yalnız postgres'ten.
set role anon;
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz(gen_random_uuid(), '{}')$$, '42501');
reset role;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz(gen_random_uuid(), '{}')$$, '42501');
reset role;
set role service_role;
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz(gen_random_uuid(), '{}')$$, '42501');
reset role;
-- Çalışan istek yokken yazılmaz.
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz(gen_random_uuid(), '{}')$$, 'P0002');
-- Aylık tavan: bu ay 10 il araştırıldıysa 11. il açılmaz; bu ay araştırılmış il ve hata ile biten il tavana takılmaz.
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  for n in 1..10 loop
    perform public.il_arastirma_iste('tavan-1574-' || n);
  end loop;
end $$;
select pg_temp.hata_bekle($$select public.il_arastirma_iste('kuyruk-1574')$$, '54000');
do $$ begin
  assert public.il_arastirma_iste('tavan-1574-3') ->> 'durum' = 'istendi', '#1574 B3b: bu ayki il yeniden istenir (açık istek döner)';
end $$;
reset role;
update public.il_arastirma_istekleri set durum = 'hata', hata = 'kaynak', bitti_at = now() where il_slug = 'tavan-1574-1';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.il_arastirma_iste('kuyruk-1574') ->> 'durum' = 'istendi', '#1574 B3b: hatalı il tavandan düşer';
end $$;
select pg_temp.hata_bekle($$select public.il_arastirma_iste('tavan-1574-1')$$, '54000');
reset role;
-- Geçen aydaki istekler bu ayın tavanına girmez.
update public.il_arastirma_istekleri set istendi_at = now() - interval '40 days' where il_slug like 'tavan-1574-%';
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
do $$ begin
  assert public.il_arastirma_iste('tavan-1574-1') ->> 'durum' = 'istendi', '#1574 B3b: geçen ay sayılmaz';
end $$;
reset role;
delete from public.il_arastirma_istekleri where il_slug like 'tavan-1574-%';
-- Yazım: var olan yerler ve kararlar korunur, yeni yer `yeni` (uygulamada görünmez), tanıtım yalnız taslak, ilgi alanı bekliyor.
do $$
declare
  k jsonb := public.icerik_il_arastirma_al();
  id1 uuid := (k ->> 'istek_id')::uuid;
  r jsonb;
begin
  assert k ->> 'il_slug' = 'kuyruk-1574', '#1574 B3b: kuyruktaki il alınır ' || k::text;
  r := public.icerik_il_arastirma_yaz(id1, jsonb_build_object(
    'yerler', jsonb_build_array(
      jsonb_build_object('ad', 'Kale (yeniden)', 'kategori', 'tarih', 'osm', 'way/1574001', 'lat', 38.4, 'lng', 42.1),
      jsonb_build_object('ad', 'Elenen', 'kategori', 'doga', 'place_id', 'ChIJ1574elenen0'),
      jsonb_build_object('ad', 'Göl Kıyısı', 'kategori', 'doga', 'amaclar', jsonb_build_array('doga'), 'neden', 'Gün batımı',
                         'osm', 'node/1574010', 'place_id', 'ChIJ1574golkiyi', 'lat', 38.5, 'lng', 42.2),
      jsonb_build_object('ad', 'Konumsuz Han', 'kategori', 'tarih', 'place_id', 'ChIJ1574konumsuz')),
    'tanitim', jsonb_build_object('bolge', jsonb_build_object('deger', 'Yeni bölge', 'kaynaklar', jsonb_build_array('https://example.org/il')),
                                  'ideal_sure', jsonb_build_object('deger', jsonb_build_object('gun', 3))),
    'ilgi_alanlari', jsonb_build_array(
      jsonb_build_object('ad', 'tarih', 'aciklama', 'Ezilmez'),
      jsonb_build_object('ad', 'Göller', 'aciklama', 'Kıyı ve manzara', 'yerler', jsonb_build_array(
        jsonb_build_object('osm', 'node/1574010', 'oncelik', 'mutlaka'),
        jsonb_build_object('osm', 'node/1574002', 'oncelik', 'yer_kalirsa'),
        jsonb_build_object('osm', 'node/9999999', 'oncelik', 'tercihen'),
        jsonb_build_object('place_id', 'ChIJ1574elenen0', 'oncelik', 'tercihen'))))));
  assert r = '{"il_slug": "kuyruk-1574", "yer_yeni": 2, "yer_korunan": 2, "yer_konumsuz": 1, "tanitim": 2, "ilgi_yeni": 1,
               "ilgi_korunan": 1, "ilgi_yer": 2, "ilgi_eslesmeyen": 2}'::jsonb, '#1574 B3b: sayılar ' || r::text;
  assert (select string_agg(ad || ':' || durum, ',' order by sira) from public.il_oneriler where il_slug = 'kuyruk-1574')
         = 'Eski Kale:oneri,Küçük Cami:aday,Elenen Yer:elendi,Göl Kıyısı:yeni,Konumsuz Han:yeni', '#1574 B3b: kararlar korunur, yeni sona';
  assert (select not gorunur and konum_kaynagi = 'osm' and not konum_dogrulanamadi and google_fetched_at is null and neden = 'Gün batımı'
                 and merkeze_km is not null
            from public.il_oneriler where osm = 'node/1574010'), '#1574 B3b: yeni yer OSM konumlu, merkeze uzaklığı var, görünmez';
  assert (select konum_dogrulanamadi and lat is null and konum_kaynagi is null from public.il_oneriler where place_id = 'ChIJ1574konumsuz'),
    '#1574 B3b: konumsuz yer işaretli';
  assert (select taslak = '"Yeni bölge"' and onayli = '"Onaylı bölge"' and kaynaklar = array['https://example.org/il']
            from public.il_tanitim where il_slug = 'kuyruk-1574' and alan = 'bolge'), '#1574 B3b: onaylı değer ezilmez';
  assert (select count(*) = 1 from public.il_ilgi_alanlari where il_slug = 'kuyruk-1574' and ad = 'Tarih' and durum = 'onayli' and aciklama is null),
    '#1574 B3b: aynı adlı ilgi alanına dokunulmaz';
  assert (select string_agg(o.ad || ':' || y.oncelik, ',' order by y.sira)
            from public.il_ilgi_alani_yerleri y join public.il_ilgi_alanlari a on a.id = y.ilgi_alani_id join public.il_oneriler o on o.id = y.oneri_id
           where a.il_slug = 'kuyruk-1574' and a.ad = 'Göller' and a.durum = 'bekliyor') = 'Göl Kıyısı:mutlaka,Küçük Cami:yer_kalirsa',
    '#1574 B3b: yeni ilgi alanı bekliyor, yerleri eşlendi';
  r := public.icerik_il_arastirma_yaz(id1, '{"tanitim": {"bolge": {"deger": "Daha yeni bölge"}}}');
  assert (select taslak = '"Daha yeni bölge"' and kaynaklar = array['https://example.org/il'] from public.il_tanitim
           where il_slug = 'kuyruk-1574' and alan = 'bolge'), '#1574 B3b: kaynak verilmeyince var olan bağlantı kalır';
  -- İkinci yazım (ör. adım adım): aynı yerler yeniden eklenmez.
  r := public.icerik_il_arastirma_yaz(id1, jsonb_build_object('yerler', jsonb_build_array(
    jsonb_build_object('ad', 'Göl Kıyısı', 'kategori', 'doga', 'osm', 'node/1574010'))));
  assert (r ->> 'yer_yeni')::int = 0 and (r ->> 'yer_korunan')::int = 1, '#1574 B3b: tekrar yazım ekleme yapmaz';
  assert public.icerik_il_arastirma_bitir(id1, 'bitti'), '#1574 B3b: biter';
end $$;
-- Uygulama (anon) yeni yerleri, taslağı ve bekleyen ilgi alanını görmez.
set role anon;
do $$ begin
  assert (select count(*) from public.il_oneriler where il_slug = 'kuyruk-1574') = 1, '#1574 B3b: anon yalnız öneriyi görür';
  assert public.il_tanitimi_oku('kuyruk-1574') = '{"bolge": "Onaylı bölge"}'::jsonb, '#1574 B3b: uygulama onaylıyı okur';
  assert (select string_agg(e ->> 'ad', ',') from jsonb_array_elements(public.il_ilgi_alanlari_oku('kuyruk-1574')) e) = 'Tarih',
    '#1574 B3b: bekleyen ilgi alanı uygulamada yok';
end $$;
reset role;
-- Biten istekte yazılmaz; geçersiz veri reddedilir.
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'), '{}')$$, 'P0002');
update public.il_arastirma_istekleri set durum = 'calisiyor', bitti_at = null, adim = 3 where il_slug = 'kuyruk-1574';
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'), '{"puan": 4.5}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'),
  '{"yerler": [{"ad": "X", "kategori": "doga", "place_id": "ChIJ1574xxxxxx", "lat": 1, "lng": 1}]}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'),
  '{"yerler": [{"ad": "X", "kategori": "doga", "osm": "node/1", "rating": 4}]}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'),
  '{"tanitim": {"one_cikan": {"deger": []}}}')$$, '22023');
select pg_temp.hata_bekle($$select public.icerik_il_arastirma_yaz((select id from public.il_arastirma_istekleri where il_slug = 'kuyruk-1574'),
  '{"tanitim": {"bolge": {"deger": "x", "kaynaklar": ["http://kopya.example"]}}}')$$, '23514');
delete from public.il_listeleri where il_slug = 'kuyruk-1574' or il_slug like 'tavan-1574-%';

-- #1018 KK5 · KK6: gün ekleme 60 günde durur (22023, `seyahat_tarihleri` ile aynı ileti); eklemenin Geri al'ı bitişi yalnız
-- eklenen gün hâlâ son günken eski haline döndürür, değilse bitişe dokunmaz.
reset role;
\set GU '''aaaaaaaa-1018-0000-0000-000000000001'''
insert into auth.users (id, is_anonymous) values (:GU, false);
insert into public.profiles (id, name, username) values (:GU, 'Gün Sahibi', 'gunsahibi1018');
-- s1: 1 Mart–29 Nisan 2027, 60 gün. s2: 7–8 Ocak 2027, 2 gün.
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('10180000-0000-4000-8000-0000000000f1', :GU, 'ChIJ-gun-1018', 'Uzun', 39.77, 30.52, 'Europe/Istanbul', '2027-03-01', '2027-04-29'),
  ('10180000-0000-4000-8000-0000000000f2', :GU, 'ChIJ-gun-1018', 'Kısa', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-08');
do $$ begin
  assert (select count(*) from public.days where trip_id = '10180000-0000-4000-8000-0000000000f1') = 60, '#1018: 60 günlük gezi kuruldu';
end $$;
set role authenticated;
select pg_temp.as_user(:GU);
-- KK5: 61. gün eklenmez; gün sayısı ve bitiş yerinde.
select pg_temp.hata_bekle($$select public.gun_ekle('10180000-0000-4000-8000-0000000000f1')$$, '22023');
do $$ begin
  assert (select count(*) from public.days where trip_id = '10180000-0000-4000-8000-0000000000f1') = 60, '#1018 KK5: 61. gün eklenmedi';
  assert (select end_date from public.trips where id = '10180000-0000-4000-8000-0000000000f1') = date '2027-04-29', '#1018 KK5: bitiş yerinde';
end $$;
-- KK5: 59 günlük gezide 60. gün eklenir (sınır dahil).
select public.gunu_kaldir(id) from public.days where trip_id = '10180000-0000-4000-8000-0000000000f1' and index = 60;
do $$
declare e jsonb := public.gun_ekle('10180000-0000-4000-8000-0000000000f1');
begin
  assert e ->> 'index' = '60', '#1018 KK5: 60. gün eklenir: ' || e::text;
end $$;
-- KK6: 3. gün eklenir (bitiş 8 → 9 Ocak), sonra 4. gün de (bitiş 10 Ocak). Önce 3. günün eklemesi geri alınır: 3. gün artık son
-- gün değil; gün kaldırılır (4. gün 3. olur, 9 Ocak) ama bitişe dokunulmaz (10 Ocak kalır, eklemeden önceki 8 Ocak'a dönmez).
create temp table gun1018 (ad text primary key, e jsonb);
grant all on gun1018 to authenticated;
insert into gun1018 values ('e3', public.gun_ekle('10180000-0000-4000-8000-0000000000f2'));
insert into gun1018 values ('e4', public.gun_ekle('10180000-0000-4000-8000-0000000000f2'));
select public.gun_eklemeyi_geri_al((e ->> 'id')::uuid, (e ->> 'bitis')::date) from gun1018 where ad = 'e3';
do $$
declare t uuid := '10180000-0000-4000-8000-0000000000f2';
begin
  assert (select count(*) from public.days where trip_id = t) = 3, '#1018 KK6: eklenen gün kaldırıldı';
  assert (select end_date from public.trips where id = t) = date '2027-01-10', '#1018 KK6: son gün olmayan eklemenin Geri al''ı bitişe dokunmadı';
end $$;
-- Son gün olan eklemede Geri al bitişi eski haline döndürür: yeni gezi 7–8 Ocak, ekleme bitişi 9'a uzatır, Geri al 8'e çeker.
reset role;
insert into public.trips (id, owner_id, city_place_id, city_label, lat, lng, tz, start_date, end_date) values
  ('10180000-0000-4000-8000-0000000000f3', :GU, 'ChIJ-gun-1018', 'Kısa 2', 39.77, 30.52, 'Europe/Istanbul', '2027-01-07', '2027-01-08');
set role authenticated;
select pg_temp.as_user(:GU);
insert into gun1018 values ('e5', public.gun_ekle('10180000-0000-4000-8000-0000000000f3'));
do $$ begin
  assert (select end_date from public.trips where id = '10180000-0000-4000-8000-0000000000f3') = date '2027-01-09', '#1018 KK6: ekleme bitişi uzattı';
end $$;
select public.gun_eklemeyi_geri_al((e ->> 'id')::uuid, (e ->> 'bitis')::date) from gun1018 where ad = 'e5';
do $$ begin
  assert (select count(*) from public.days where trip_id = '10180000-0000-4000-8000-0000000000f3') = 2, '#1018 KK6: son gün kaldırıldı';
  assert (select end_date from public.trips where id = '10180000-0000-4000-8000-0000000000f3') = date '2027-01-08', '#1018 KK6: son günde bitiş eski haline';
end $$;
reset role;
delete from public.trips where id in ('10180000-0000-4000-8000-0000000000f1', '10180000-0000-4000-8000-0000000000f2', '10180000-0000-4000-8000-0000000000f3');

-- #1574 B6b (#1599 B): `ada` kovası ve `il_adalari`. Herkes okur (public kova), yalnız admin yazar; uygulama yalnız yayındakini görür.
insert into public.il_listeleri (il_slug, il, yayinda) values ('ada-1574', 'Ada İli', true);
insert into storage.objects (bucket_id, name, metadata) values ('ada', 'ada-1574/mevcut01.html', '{"size": 50}');
do $$ begin
  assert (select public and file_size_limit = 10485760 and allowed_mime_types = array['text/plain'] from storage.buckets where id = 'ada'),
    '#1574 B6b: kova herkese açık, 10 MB, yalnız text/plain';
end $$;
set role authenticated;
select pg_temp.as_user(:B);
-- Sıradan hesap: kovaya yazamaz, kovayı listeleyemez, dosyayı değiştiremez ya da silemez; tabloyu göremez, fonksiyonları çağıramaz.
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('ada', 'ada-1574/kotu00.html')$$, '42501');
update storage.objects set metadata = '{"size": 1}' where bucket_id = 'ada';
delete from storage.objects where bucket_id = 'ada';
select pg_temp.hata_bekle($$insert into public.il_adalari (il_slug) values ('ada-1574')$$, '42501');
select pg_temp.hata_bekle($$select public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/mevcut01.html', 10)$$, '42501');
select pg_temp.hata_bekle($$select public.il_adasi_yayinla('ada-1574')$$, '42501');
do $$ begin
  assert not exists (select 1 from storage.objects where bucket_id = 'ada'), '#1574 B6b: sıradan hesap kovayı listeleyemez';
  assert not exists (select 1 from public.il_adalari), '#1574 B6b: sıradan hesap tabloyu göremez';
end $$;
reset role;
do $$ begin
  assert (select metadata = '{"size": 50}' from storage.objects where bucket_id = 'ada' and name = 'ada-1574/mevcut01.html'),
    '#1574 B6b: sıradan hesap dosyayı değiştiremez ve silemez';
end $$;
set role authenticated;
select pg_temp.as_email(:E, 'yonetici@example.com');
-- Kovada olmayan dosya kaydedilemez.
select pg_temp.hata_bekle($$select public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/hayal01.html', 10)$$, 'P0002');
insert into storage.objects (bucket_id, name, metadata) values
  ('ada', 'ada-1574/ilk001.html', '{"size": 100}'), ('ada', 'ada-1574/iki002.html', '{"size": 200}'),
  ('ada', 'ada-1574/ucc003.html', '{"size": 300}');
do $$
declare v text;
begin
  assert (select count(*) from storage.objects where bucket_id = 'ada' and name like 'ada-1574/%') = 4, '#1574 B6b: admin kovaya yazar ve görür';
  assert public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/mevcut01.html', 50) is null, '#1574 B6b: ilk taslakta eski yol yok';
  assert public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/ilk001.html', 100) = 'ada-1574/mevcut01.html',
    '#1574 B6b: yeni taslak eskisinin yolunu döndürür (üzerine yazılır)';
  assert (select taslak_yol = 'ada-1574/ilk001.html' and yayin_yol is null from public.il_adalari where il_slug = 'ada-1574'), '#1574 B6b: taslak';
  assert public.il_adasi_yayinla('ada-1574') is null, '#1574 B6b: ilk yayında silinecek dosya yok';
  assert public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/iki002.html', 200) is null, '#1574 B6b: taslak yokken eski yol dönmez';
  assert (select yayin_yol = 'ada-1574/ilk001.html' and taslak_yol = 'ada-1574/iki002.html' from public.il_adalari where il_slug = 'ada-1574'),
    '#1574 B6b: yeni taslak yayındakini bozmaz';
  assert public.il_adasi_yayinla('ada-1574') is null, '#1574 B6b: bir önceki yayın dosyası hemen silinmez';
  assert (select yayin_yol = 'ada-1574/iki002.html' and onceki_yol = 'ada-1574/ilk001.html' and taslak_yol is null
            from public.il_adalari where il_slug = 'ada-1574'), '#1574 B6b: yayında, önceki duruyor';
  perform public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/ucc003.html', 300);
  assert public.il_adasi_yayinla('ada-1574') = 'ada-1574/ilk001.html', '#1574 B6b: iki yayın öncesi dosya silinmek üzere döner';
end $$;
update storage.objects set metadata = '{"size": 101}' where bucket_id = 'ada' and name = 'ada-1574/ilk001.html';
delete from storage.objects where bucket_id = 'ada' and name = 'ada-1574/ilk001.html';
do $$ begin
  assert not exists (select 1 from storage.objects where name = 'ada-1574/ilk001.html'), '#1574 B6b: admin eski dosyayı siler';
end $$;
-- Başka ilin klasörü ya da .html dışı ad reddedilir; taslaksız yayın reddedilir.
insert into storage.objects (bucket_id, name) values ('ada', 'bolu/baska01.html'), ('ada', 'ada-1574/x.js'), ('ada', 'ada-1574/buyuk01.html');
select pg_temp.hata_bekle($$select public.il_adasi_taslak_yaz('ada-1574', 'bolu/baska01.html', 10)$$, '23514');
select pg_temp.hata_bekle($$select public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/x.js', 10)$$, '23514');
select pg_temp.hata_bekle($$select public.il_adasi_taslak_yaz('ada-1574', 'ada-1574/buyuk01.html', 10485761)$$, '23514');
select pg_temp.hata_bekle($$select public.il_adasi_yayinla('ada-1574')$$, 'P0002');
reset role;
-- Uygulama: anon tabloyu okuyamaz, kovaya yazamaz; yayındakileri fonksiyonla görür (taslak yolu yok, yayında olmayan il yok).
insert into public.il_listeleri (il_slug, il, yayinda) values ('taslak-1574', 'Taslak İli', true), ('kapali-1574', 'Kapalı İl', false);
insert into public.il_adalari (il_slug, taslak_yol, taslak_boyut, taslak_at) values ('taslak-1574', 'taslak-1574/yalniz1.html', 5, now());
insert into public.il_adalari (il_slug, yayin_yol, yayinlandi_at) values ('kapali-1574', 'kapali-1574/yayin01.html', now());
set role anon;
select pg_temp.hata_bekle($$select * from public.il_adalari$$, '42501');
select pg_temp.hata_bekle($$insert into storage.objects (bucket_id, name) values ('ada', 'ada-1574/anon01.html')$$, '42501');
do $$ begin
  assert (select string_agg(il_slug || ':' || yol, ',') from public.yayindaki_adalar() where il_slug like '%-1574')
    = 'ada-1574:ada-1574/ucc003.html', '#1574 B6b: uygulama yalnız yayındaki ilin yayındaki adasını görür';
end $$;
reset role;
delete from storage.objects where bucket_id = 'ada' and (name like 'ada-1574/%' or name = 'bolu/baska01.html');
delete from public.il_listeleri where il_slug in ('ada-1574', 'taslak-1574', 'kapali-1574');

\echo 'rls_test: TÜM TESTLER GEÇTİ'
