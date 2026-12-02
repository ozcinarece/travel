-- #990 (#988 incelemesi): görünmeyen il satırı aylık Google yenilemesinden çıkar.
--
-- `places_yenilenecekler` (20270113100000 sürümü): il grupları (`il_dolu`, `il_bos`) yalnız `gorunur` olan ve YAYINDAKİ
-- listede (`il_listeleri.yayinda`) duran il satırlarını seçer. BO'da gizlenen satır ya da taslağa dönen listenin satırı
-- kimseye gösterilmediği için Google'a gidilmez; konumu 30. günde gece temizliğinde boşalır (`il_konum_bosalt`, değişmedi).
-- Satır yeniden görünür olur ya da liste yeniden yayına girerse bir sonraki turda yine seçilir (işaret, `konum_kaynagi`
-- ve place_id kalır). Taslak liste konumunu yeniden yüklemeyle alır (#984 kuralı). Kullanıcı tabloları, sıra, 404 kuralı
-- (#329), 20 saat kuralı, `il` sütunu ve yetkiler aynı. Google'a etki: istek sayısı yalnız azalır.
--
-- Veri silen ifade yok: yalnız `create or replace function` (dönüş tipi aynı), `revoke`, `grant`. Bu dosya fonksiyonu çağırmaz.

create or replace function public.places_yenilenecekler(p_adet integer)
returns table (place_id text, il boolean)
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
    ), il_gorunen as (
      select o.place_id, o.lat, o.google_fetched_at
      from public.il_oneriler o
      join public.il_listeleri l on l.il_slug = o.il_slug and l.yayinda
      where o.konum_kaynagi = 'google_30g' and o.place_id is not null and o.gorunur
    ), il_dolu as (
      select o.place_id as pid, min(o.google_fetched_at) as damga
      from il_gorunen o
      left join public.places_yenileme_deneme d on d.place_id = o.place_id
      where o.lat is not null
        and o.google_fetched_at < public.places_yenileme_esigi()
        and (d.bulunamadi is null or o.google_fetched_at > d.bulunamadi)
      group by o.place_id
    ), il_bos as (
      select o.place_id as pid, min(o.google_fetched_at) as damga
      from il_gorunen o
      left join public.places_yenileme_deneme d on d.place_id = o.place_id
      where o.lat is null
        and (d.bulunamadi is null or (o.google_fetched_at is not null and o.google_fetched_at > d.bulunamadi))
      group by o.place_id
    ), kullanici as (
      select x.pid, x.damga, 0 as grup from dolu x
      union all
      select y.pid, y.damga, 1 from bos y where not exists (select 1 from dolu z where z.pid = y.pid)
    ), aday as (
      select k.pid, k.damga, k.grup from kullanici k
      union all
      select i.pid, i.damga, 2 from il_dolu i where not exists (select 1 from kullanici k where k.pid = i.pid)
      union all
      select j.pid, j.damga, 3 from il_bos j
       where not exists (select 1 from kullanici k where k.pid = j.pid)
         and not exists (select 1 from il_dolu i where i.pid = j.pid)
    ), secilen as (
      select a.pid, a.grup >= 2 as il,
             row_number() over (order by a.grup, (d.son_deneme is not null), a.damga nulls first, a.pid) as sira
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
    select s.pid, s.il from secilen s order by s.sira;
end;
$$;
revoke execute on function public.places_yenilenecekler(integer) from public, anon, authenticated;
grant execute on function public.places_yenilenecekler(integer) to service_role;
