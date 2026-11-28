-- #664 KK4 kuru sayım: rehber yayınıyla açılmış ve adı editörün bağlantı metninden gelmemiş (Google `displayName`'i, eski
-- `p_adlar` yolu) olabilecek `yerler` satırları. Hiçbir şey değiştirmez (yalnız `select`), yalnız sayı döner (ad, place_id,
-- koordinat yok); sayı #217'ye yazılır. Satırları değiştirmek ayrı karar (Ece).
-- Çalıştırma: node scripts/supabase-sql.mjs "$(cat scripts/rehber-ad-kuru.sql)"
-- "Rehber yayınıyla yazılmış": place_id'si rehber bölümünün mekan listesinde (`icerik_mekanlari`, sahip_tur = 'rehber') olan yer.
-- "Eşleşmeyen": adı, aynı place_id'li hiçbir rehber bağlantı metniyle (`[metin](mekan:id)`, kırpılmış, ilk 120 karakter: yayının
-- yazdığı biçim) aynı değil; yalnız kartta geçen (bağlantı metni olmayan) mekan da eşleşmeyen sayılır.
-- Sütunlar:
-- - `eslesmeyen`: KK4'ün saydığı satırlar;
-- - `eslesmeyen_yalniz_rehberde`: bunlardan gezi ve yer editörünün mekan listesinde de geçmeyenler (daha dar küme, ama kesin
--   değil: yer editöründe "+ Yer" ile doğrudan eklenen yer (`yerSorgulari.ts` `yerOlustur`, Google adıyla) mekan listesinde
--   geçmeden de bu kümeye girebilir);
-- - `rehberde_toplam`: karşılaştırma için, rehberde geçen bütün yerler.
with baglanti as (
  select coalesce(k.m[2], k.m[3]) as place_id, left(trim(k.m[1]), 120) as metin
  from public.sehir_rehberi r
  cross join lateral regexp_matches(r.yazi_md, '\[([^\]]+)\]\(mekan:([A-Za-z0-9_-]{10,255})\)|^::mekan\[([A-Za-z0-9_-]{10,255})\][ \t]*$', 'gn') as k(m)
), rehberde as (
  select y.id, y.ad, y.place_id,
    not exists (select 1 from baglanti b where b.place_id = y.place_id and b.metin = y.ad) as eslesmeyen,
    not exists (select 1 from public.icerik_mekanlari g where g.place_id = y.place_id and g.sahip_tur <> 'rehber') as yalniz_rehberde
  from public.yerler y
  where exists (select 1 from public.icerik_mekanlari m where m.place_id = y.place_id and m.sahip_tur = 'rehber')
)
select count(*) filter (where eslesmeyen) as eslesmeyen,
       count(*) filter (where eslesmeyen and yalniz_rehberde) as eslesmeyen_yalniz_rehberde,
       count(*) as rehberde_toplam
from rehberde;
