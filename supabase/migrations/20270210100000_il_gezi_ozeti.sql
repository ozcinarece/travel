-- #1574 B5 (kanvas UX önerileri r56 `BO_v53_Geziler`, not `nBO53`): BO › İl çalışma alanı › Geziler sekmesinin sağ sütunu.
--
-- `il_gezi_ozeti(p_il_slug)`: kullanıcıların bu ilde son 90 günde kurduğu seyahatlerin YALNIZ TOPLU özeti.
-- - Seyahat ile il eşleşmesi: `trips.city_place_id = sehirler.place_id` (`sehirler.slug = il_slug`, #1504 ile aynı anahtar).
--   Şehrin `place_id`'si yoksa bütün sayılar 0 / boş döner.
-- - `kurulan`: seyahat sayısı. `ortalama_gun`: o seyahatlerin gün sayısı ortalaması (`days`; günü olmayan seyahat sayılmaz).
-- - `en_cok_eklenen`: kullanıcıların seyahatine en çok eklediği bu ilin yerleri (en çok 3), `il_oneriler.place_id` eşleşmesiyle.
--   Ad bizim içerik metnimizdir (`il_oneriler.ad`); Google'dan ad dönmez. Yalnız öneri ve aday durumundaki yerler.
-- - `bosluk`: aynı yerlerden ilin hiçbir hazır gezisinin duraklarında olmayanlar (en çok 3).
-- - Gizlilik: kimin seyahati olduğu, seyahat kimliği, tarih, otel, üye ya da kullanıcı kimliği DÖNMEZ. Eşik KİŞİ sayar
--   (seyahat sahibi; sahibi silinmişse seyahatin kendisi), seyahat değil: aynı kişinin üç seyahati tek kişidir.
--   - İlde son 90 günde 3'ten az kişi seyahat kurduysa `kurulan` ve `ortalama_gun` boş (null), listeler boş döner (tek seyahatin
--     gün sayısı ortalamadan okunmasın).
--   - Bir yer ancak en az 3 ayrı kişinin seyahatinde geçiyorsa listelenir; `kisi` o yeri ekleyen kişi sayısıdır.
-- - Aynı `place_id` ilde iki satırda varsa bir kez sayılır (ilk sıradaki satırın adıyla).
-- - `trips (city_place_id, created_at)` indeksi: özet her çağrıda tabloyu baştan taramasın.
-- - Yalnız admin (`is_admin()`), başkası 42501 alır. `security definer` (seyahat tablolarını RLS'siz sayar), `search_path = ''`,
--   tam nitelikli adlar; `execute` yalnız authenticated.
--
-- Yalnız okuma: veri yazan ya da silen ifade yok (`create index`, `create function`, `revoke`, `grant`, `comment`). Yeni veri toplanmaz.
-- "Tripmate hazırlasın" sayısı ve en çok seçilen ilgi alanı Kur P3'ün `trips.kur_tercihleri`'ni (#1573, #1582) bekler; o birleşince
-- bu fonksiyona eklenir.

create index if not exists trips_city_created_idx on public.trips (city_place_id, created_at);

create function public.il_gezi_ozeti(p_il_slug text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_place text;
  v_sehir uuid;
begin
  if not public.is_admin() then
    raise exception 'il_gezi_ozeti: yalnız yönetici' using errcode = '42501';
  end if;
  select s.place_id, s.id into v_place, v_sehir from public.sehirler s where s.slug = p_il_slug;

  return (
    with seyahat as (
      select t.id, coalesce(t.owner_id, t.id) as kisi
      from public.trips t
      where v_place is not null
        and t.city_place_id = v_place
        and t.created_at > pg_catalog.now() - interval '90 days'
    ),
    gun as (
      select pg_catalog.count(*)::numeric as n
      from public.days d
      join seyahat sy on sy.id = d.trip_id
      group by d.trip_id
    ),
    yeterli as (
      select pg_catalog.count(distinct kisi) >= 3 as tamam from seyahat
    ),
    ilin_yerleri as (
      select distinct on (o.place_id) o.id, o.ad, o.sira, o.place_id
      from public.il_oneriler o
      where o.il_slug = p_il_slug
        and o.place_id is not null
        and o.durum in ('oneri', 'aday')
      order by o.place_id, o.sira
    ),
    eklenen as (
      select o.id, o.ad, o.sira, o.place_id, pg_catalog.count(distinct sy.kisi) as n
      from ilin_yerleri o
      join public.places p on p.place_id = o.place_id
      join seyahat sy on sy.id = p.trip_id
      where (select tamam from yeterli)
      group by o.id, o.ad, o.sira, o.place_id
      having pg_catalog.count(distinct sy.kisi) >= 3
    ),
    hazir as (
      select distinct d.place_id
      from public.gezi_duraklari d
      join public.gezi_gunleri gg on gg.id = d.gezi_gun_id
      join public.geziler g on g.id = gg.gezi_id
      where g.sehir_id = v_sehir
        and d.place_id is not null
    )
    select pg_catalog.jsonb_build_object(
      'gun', 90,
      'kurulan', case when (select tamam from yeterli) then (select pg_catalog.count(*) from seyahat) end,
      'ortalama_gun', case when (select tamam from yeterli) then (select pg_catalog.round(pg_catalog.avg(n), 1) from gun) end,
      'en_cok_eklenen', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'ad', x.ad, 'kisi', x.n) order by x.n desc, x.sira)
        from (select * from eklenen order by n desc, sira limit 3) x
      ), '[]'::jsonb),
      'bosluk', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'ad', x.ad, 'kisi', x.n) order by x.n desc, x.sira)
        from (
          select * from eklenen e
          where not exists (select 1 from hazir h where h.place_id = e.place_id)
          order by n desc, sira
          limit 3
        ) x
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.il_gezi_ozeti(text) from public, anon;
grant execute on function public.il_gezi_ozeti(text) to authenticated;

comment on function public.il_gezi_ozeti(text) is
  '#1574 B5: ilde son 90 günde kurulan kullanıcı seyahatlerinin toplu özeti (sayı, ortalama gün, en çok eklenen ve hazır gezide '
  'olmayan yerler). Eşik kişi sayar: 3''ten az kişide sayılar boş, yer en az 3 kişinin seyahatinde geçiyorsa listelenir. Kimin seyahati olduğu dönmez. Yalnız admin.';
