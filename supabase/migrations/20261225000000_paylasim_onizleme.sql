-- #432 KK4: paylaşım linkinin (/r/g/{token}) WhatsApp ve iMessage önizlemesi (Open Graph). Önizleme tarayıcısı JS
-- çalıştırmaz; Cloudflare Pages `_worker.js` yalnız önizleme botlarının isteğinde bu fonksiyonu anon olarak çağırır ve
-- başlık, açıklama ve kapağı HTML'e yazar (scripts/web-paylasim-og.mjs).
--
-- Neden `paylasim_ozeti` değil: o fonksiyon açılış sayacını artırır ("Link açık · N kez açıldı"); önizleme bir açılış
-- değildir. Bu fonksiyon hiçbir şey yazmaz (stable) ve özetin yalnız önizlemeye gereken alt kümesini döndürür:
--   - paylaşanın ilk adı, şehir, gün/durak/kişi sayısı ve kişi kipi: `paylasim_ozeti_govde` (20261212000000) ile aynı
--     kurallar, ama yalnız sayılar (durak listesi kurulmaz; bot taklidiyle yük çoğaltılamasın);
--   - `kapak_url` / `kapak_atif`: seyahatin şehrinin editör karo kapağı ve onun atfı (Commons ya da kendi fotoğrafımız;
--     `sehirler`, yayında olan ve anon'a zaten açık), `davet_ozeti` (20261221500000) ile aynı eşleştirme kuralıyla.
--     Geniş kapak (`genis_kapak_url`) kullanılmaz: atfı yok, `kapak_atif` karo kapağa aittir. Görsel ile lisans aynı
--     fotoğrafa ait olsun diye yalnız atfı bilinen `kapak_url` döner (#707 öz-inceleme; worker lisansa göre süzer).
-- Durak listesi, seyahat adı, tarih, konum ve Google verisi (ad, puan, foto) dönmez. Kapalı ya da bilinmeyen linkte null.
-- Veri silmez; yeni tablo ya da politika yok.

create function public.paylasim_onizleme(p_token text) returns jsonb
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
    'kapak_atif', sh.kapak_atif
  );
end;
$$;

revoke all on function public.paylasim_onizleme(text) from public, anon, authenticated;
grant execute on function public.paylasim_onizleme(text) to anon, authenticated;
