-- #928 KK1: `sehirler`, `geziler` ve `yerler` tablolarındaki `kapak_url` için adres kısıtı. Kural banner'la aynı
-- (`banner_gorsel_adresi_gecerli`, 20261208000000): yalnız Commons (`upload.wikimedia.org/wikipedia/commons/`) ve projenin
-- `icerik` kovası; googleusercontent, `maps.googleapis.com`, `places.googleapis.com` ve her başka sunucu reddedilir (PRD §7:
-- Google fotoğrafı saklanmaz). Bugüne kadar adres yalnız kapak önerisi onayında denetleniyordu; BO'dan ya da Yönetim
-- API'sinden yazılan kapak denetlenmiyordu ve #919'dan sonra taslak şehrin kapağı da herkese açılıyor.
--
-- Mevcut satırlar: kurala uymayan satır sayısı NOTICE olarak raporlanır (yalnız sayı; adres yazılmaz). İhlal yoksa CHECK
-- kısıtı eklenir ve doğrulanır. İhlal varsa o tabloya CHECK yerine `before insert or update of kapak_url` tetikleyicisi
-- konur: yalnız yeni yazılan ya da değişen kapak denetlenir. (`not valid` CHECK her UPDATE'te satırı denetler; eski bir
-- uyumsuz satırda gece koordinat temizliği ve BO'nun öteki alan kayıtları da düşerdi.) Migration durmaz, veri silinmez;
-- satırlar panelden düzeltilince sonraki bir migration tetikleyiciyi CHECK'e çevirir.
-- Not: kural (`banner_gorsel_adresi_gecerli`) canlı projenin kovasına sabit; `kapak_onerisi_onayla` da aynı projede çalışır.
-- Veri silen ifade yok (scripts/veri-silen.mjs).
--
-- #928 ek (#919 öz-incelemesi): davet sayfası (`davet_ozeti`) ve paylaşım önizlemesi (`paylasim_onizleme`) şehir
-- kapağını `sehir_kapaklari()` kuralıyla alır: rehberi taslaktaki şehrin atıflı kapağı da gelir (uygulamadaki Plan hazır
-- ve Gezilerim kartıyla aynı fotoğraf). Eşleştirme uygulamanın `kapakSehri`'si: adla (küçük harf), yoksa merkeze 25 km,
-- en son aksansız ad. Atıfsız kapak dönmez. Fonksiyonların geri kalanı aynı.

create or replace function public.kapak_adresi_denetle() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.kapak_url is not null
     and (tg_op = 'INSERT' or new.kapak_url is distinct from old.kapak_url)
     and not public.banner_gorsel_adresi_gecerli(new.kapak_url) then
    raise exception 'kapak adresi izinli değil (Commons ya da icerik kovası)' using errcode = '23514';
  end if;
  return new;
end;
$$;

do $$
declare
  n_sehir bigint;
  n_gezi bigint;
  n_yer bigint;
begin
  select count(*) into n_sehir from public.sehirler where kapak_url is not null and not public.banner_gorsel_adresi_gecerli(kapak_url);
  select count(*) into n_gezi from public.geziler where kapak_url is not null and not public.banner_gorsel_adresi_gecerli(kapak_url);
  select count(*) into n_yer from public.yerler where kapak_url is not null and not public.banner_gorsel_adresi_gecerli(kapak_url);
  raise notice '#928 kapak adresi kuralına uymayan satır: sehirler %, geziler %, yerler %', n_sehir, n_gezi, n_yer;

  if n_sehir = 0 then
    alter table public.sehirler add constraint sehirler_kapak_url_izinli
      check (kapak_url is null or public.banner_gorsel_adresi_gecerli(kapak_url)) not valid;
    alter table public.sehirler validate constraint sehirler_kapak_url_izinli;
  else
    create trigger sehirler_kapak_url_izinli before insert or update of kapak_url on public.sehirler
      for each row execute function public.kapak_adresi_denetle();
    raise warning '#928 sehirler: % uyumsuz satır; CHECK yerine tetikleyici kondu (panelden düzeltin)', n_sehir;
  end if;
  if n_gezi = 0 then
    alter table public.geziler add constraint geziler_kapak_url_izinli
      check (kapak_url is null or public.banner_gorsel_adresi_gecerli(kapak_url)) not valid;
    alter table public.geziler validate constraint geziler_kapak_url_izinli;
  else
    create trigger geziler_kapak_url_izinli before insert or update of kapak_url on public.geziler
      for each row execute function public.kapak_adresi_denetle();
    raise warning '#928 geziler: % uyumsuz satır; CHECK yerine tetikleyici kondu (panelden düzeltin)', n_gezi;
  end if;
  if n_yer = 0 then
    alter table public.yerler add constraint yerler_kapak_url_izinli
      check (kapak_url is null or public.banner_gorsel_adresi_gecerli(kapak_url)) not valid;
    alter table public.yerler validate constraint yerler_kapak_url_izinli;
  else
    create trigger yerler_kapak_url_izinli before insert or update of kapak_url on public.yerler
      for each row execute function public.kapak_adresi_denetle();
    raise warning '#928 yerler: % uyumsuz satır; CHECK yerine tetikleyici kondu (panelden düzeltin)', n_yer;
  end if;
end $$;

-- Ad karşılaştırması için uygulamanın `sade`'si (sehirKapaklari.ts): Türkçe harfler ve şapkalı harfler sade karşılığına,
-- sonra küçük harf ("Eskisehir" = "Eskişehir", "Istanbul" = "İstanbul").
create or replace function public.sehir_adi_sade(p text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select lower(translate(btrim(coalesce(p, '')), 'İIıÇçĞğÖöŞşÜüÂâÎîÛû', 'iiiccggoossuuaaiiuu'))
$$;

-- Seyahatin şehir kapağı: `sehir_kapaklari()` kuralı (taslak şehir dahil, yalnız atıflı kapak, atfın izinli alanları) ve
-- uygulamanın `kapakSehri` sırası. Yalnız tanımlayıcı (security definer) fonksiyonların içinden çağrılır; herkese kapalı.
create or replace function public.seyahat_sehir_kapagi(p_ad text, p_lat double precision, p_lng double precision)
returns table (kapak_url text, kapak_atif jsonb)
language sql stable set search_path = ''
as $$
  select s.kapak_url,
    jsonb_strip_nulls(jsonb_build_object(
      'yazar', s.kapak_atif -> 'yazar',
      'lisans', s.kapak_atif -> 'lisans',
      'kaynak_url', s.kapak_atif -> 'kaynak_url'
    ))
  from public.sehirler s
  where s.kapak_url is not null and btrim(s.kapak_url) <> '' and s.kapak_atif is not null
    and public.banner_gorsel_adresi_gecerli(s.kapak_url)
    and (lower(s.ad) = lower(btrim(p_ad))
         or (p_lat is not null and p_lng is not null and s.lat is not null and s.lng is not null
             and sqrt(power((s.lat - p_lat) * 111, 2) + power((s.lng - p_lng) * 111 * cos(radians(p_lat)), 2)) <= 25)
         or public.sehir_adi_sade(s.ad) = public.sehir_adi_sade(p_ad))
  order by
    case
      when lower(s.ad) = lower(btrim(p_ad)) then 0
      when p_lat is not null and p_lng is not null and s.lat is not null and s.lng is not null
           and sqrt(power((s.lat - p_lat) * 111, 2) + power((s.lng - p_lng) * 111 * cos(radians(p_lat)), 2)) <= 25 then 1
      else 2
    end,
    s.ad
  limit 1
$$;

revoke execute on function public.seyahat_sehir_kapagi(text, double precision, double precision) from public, anon, authenticated;

-- #940 Ürün değişiklik 1: okuma tarafında da adres süzgeci. Tetikleyici yedeğinde (canlıda uyumsuz eski satır varsa)
-- eski adres tabloda kalabilir; kurala uymayan kapak `sehir_kapaklari()`'ndan ve `seyahat_sehir_kapagi`'ndan dönmez.
-- 20270111100000_sehir_kapaklari.sql ile aynı tanım, yalnız `banner_gorsel_adresi_gecerli` koşulu eklendi.
create or replace function public.sehir_kapaklari()
returns table (id uuid, ad text, slug text, lat double precision, lng double precision, kapak_url text, kapak_atif jsonb)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.ad, s.slug, s.lat, s.lng, s.kapak_url,
    jsonb_strip_nulls(jsonb_build_object(
      'yazar', s.kapak_atif -> 'yazar',
      'lisans', s.kapak_atif -> 'lisans',
      'kaynak_url', s.kapak_atif -> 'kaynak_url'
    ))
  from public.sehirler s
  -- Atıfsız kapak dönmez (KK4, lisans); izinli olmayan adres (Google vb.) dönmez (#928, PRD §7).
  where s.kapak_url is not null and btrim(s.kapak_url) <> '' and s.kapak_atif is not null
    and public.banner_gorsel_adresi_gecerli(s.kapak_url)
  order by s.ad;
$$;

revoke execute on function public.sehir_kapaklari() from public;
grant execute on function public.sehir_kapaklari() to anon, authenticated;

-- Davet özeti: yalnız şehir kapağı kaynağı değişir (20261221500000_davetiye_karti.sql ile aynı alanlar ve yetkiler).
create or replace function public.davet_ozeti(token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'trip_id', t.id,
    'name', t.name,
    'city_label', t.city_label,
    'start_date', t.start_date,
    'end_date', t.end_date,
    'member_count', (select count(*) from public.members m where m.trip_id = t.id),
    'place_count', (select count(*) from public.places p where p.trip_id = t.id),
    'day_count', (select count(*) from public.days d where d.trip_id = t.id),
    'inviter_name', (select m.display_name from public.members m where m.trip_id = t.id and m.role = 'owner'),
    'inviter_photo', (select p.photo_url from public.members m join public.profiles p on p.id = m.user_id
                      where m.trip_id = t.id and m.role = 'owner'),
    'uye', coalesce((select true from public.members m where m.trip_id = t.id and m.user_id = auth.uid()), false),
    'gunler', coalesce((
      select jsonb_agg(jsonb_build_object('index', d.index, 'date', d.date,
        'durak', (select count(*) from public.stops s where s.day_id = d.id),
        'etkin', (select count(*) from public.stops s where s.day_id = d.id and not s.skipped),
        'dakika', (select coalesce(sum(s.minutes), 0) from public.stops s where s.day_id = d.id and not s.skipped)) order by d.index)
      from public.days d where d.trip_id = t.id), '[]'::jsonb),
    'kart', (select k.gunler from public.davetiye_kartlari k where k.trip_id = t.id),
    'kapak_url', sh.kapak_url,
    'kapak_atif', sh.kapak_atif
  )
  from public.trips t
  left join lateral public.seyahat_sehir_kapagi(t.city_label, t.lat, t.lng) sh on true
  where t.invite_token = token;
$$;

revoke execute on function public.davet_ozeti(text) from public, anon;
grant execute on function public.davet_ozeti(text) to anon, authenticated;

-- Paylaşım önizlemesi: yalnız şehir kapağı kaynağı değişir (20261227000000_paylasim_onizleme_amac.sql ile aynı).
create or replace function public.paylasim_onizleme(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.gezi_paylasim;
  t public.trips;
  bugun date;
  sh record;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  g := public.paylasim_gecerli(p_token);
  if g.id is null then
    return null;
  end if;
  select * into t from public.trips x where x.id = g.trip_id;
  bugun := (now() at time zone coalesce(t.tz, 'Europe/Istanbul'))::date;
  -- #928: `sehir_kapaklari()` kuralı (taslak şehir dahil, yalnız atıflı kapak); eşleştirme uygulamanın `kapakSehri`'si.
  select k.kapak_url, k.kapak_atif into sh from public.seyahat_sehir_kapagi(t.city_label, t.lat, t.lng) k;
  return jsonb_build_object(
    'paylasan', public.ilk_kelime((select m.display_name from public.members m where m.trip_id = t.id and m.user_id = g.olusturan)),
    'sehir', t.city_label,
    'gun_sayisi', (select count(*) from public.days d where d.trip_id = t.id),
    'durak_sayisi', (select count(*) from public.stops s where s.trip_id = t.id),
    'kisi_sayisi', (select count(*) from public.members m where m.trip_id = t.id),
    'kisi_kip', case
      when t.start_date is null or t.end_date is null or t.start_date > bugun then 'gidiyor'
      when t.end_date < bugun then 'gezdi'
      else 'geziyor' end,
    'kapak_url', sh.kapak_url,
    'kapak_atif', sh.kapak_atif,
    -- #715 KK3: hazır geziden gelen seyahatin o gezisinin ilk amacı (yoksa null; worker `yok` tonunu seçer).
    'amac', (select ge.amaclar[1]
               from public.olaylar o
               join public.geziler ge on ge.id = o.hedef_id
              where o.tur = 'gezi_alindi'
                and o.user_id in (select m.user_id from public.members m where m.trip_id = t.id)
                and o.meta ->> 'seyahat' = t.id::text
                and public.gezi_yayinda(ge.id)
              order by (o.meta ->> 'yeni_seyahat') is not distinct from 'true' desc, o.created_at, o.id
              limit 1)
  );
end;
$$;

revoke all on function public.paylasim_onizleme(text) from public, anon, authenticated;
grant execute on function public.paylasim_onizleme(text) to anon, authenticated;

comment on function public.sehir_kapaklari() is
  '#895: kapağı olan bütün şehirlerin (taslak dahil) yalnız kapak alanları; gezi kartlarında yedek kapak için. #940: yalnız atıflı ve izinli adresli (Commons ya da icerik kovası) kapaklar.';
