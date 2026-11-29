-- #715 KK3 (#432 KK4): paylaşım önizlemesine (`paylasim_onizleme`) yalnız amaç anahtarı (`amac`) eklenir. Kapak yoksa ya
-- da atıf gerektiriyorsa worker `og:image` olarak amaç zemini görselini yazar (`/og/amac-<ton>.png`, scripts/web-paylasim-og.mjs).
--
-- Amaç: seyahat bir hazır geziden geldiyse o gezinin ilk amacı (`geziler.amaclar[1]`, BO'daki sıra; uygulamadaki
-- `kapakTonu` ile aynı kural). "Geldi" bilgisi `olaylar`'daki `gezi_alindi` kaydından okunur (uygulama `olayYaz`: hedef =
-- gezi, meta.seyahat = seyahat): önce "Seyahatime al › Yeni seyahat" ile açılış (`meta.yeni_seyahat`), yoksa seyahate ilk
-- aktarılan gezi. Yalnız seyahatin üyelerinin kayıtları sayılır (`olaylar_user_idx`) ve yalnız yayındaki gezi
-- (`gezi_yayinda`, anon'a zaten açık olan `geziler.amaclar`). Gezi yoksa, amacı boşsa ya da yayında değilse null.
-- Dönen yeni bilgi yalnız bu tek anahtar: gezi kimliği, adı, durak ya da Google verisi eklenmez; olaylar istemciye kapalı kalır.
-- Fonksiyonun geri kalanı 20261225000000_paylasim_onizleme.sql ile aynı. Veri silmez; yeni tablo ya da politika yok.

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
  -- `davet_ozeti`'nin şehir kapağı kuralı (uygulamanın `sehirEslestir`'i): önce adla, yoksa 25 km içindeki ilk şehir.
  select s.kapak_url, s.kapak_atif into sh
    from public.sehirler s
   where s.yayin
     and (lower(s.ad) = lower(trim(t.city_label))
          or (t.lat is not null and t.lng is not null and s.lat is not null and s.lng is not null
              and sqrt(power((s.lat - t.lat) * 111, 2) + power((s.lng - t.lng) * 111 * cos(radians(t.lat)), 2)) <= 25))
   order by (lower(s.ad) = lower(trim(t.city_label))) desc, s.ad
   limit 1;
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
