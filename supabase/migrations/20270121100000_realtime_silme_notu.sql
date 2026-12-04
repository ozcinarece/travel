-- #1170 KK1 (#1155, #1168 takibi). Şema değişmez, veri silme yok, Google'a istek yok: yalnız tablo yorumu.
--
-- `useSeyahatCanli` (src/features/mekanlar/sorgular.ts) places, stops ve days silmesini süzgeçsiz dinler. Replica identity
-- varsayılan (`d`) kaldığı sürece süzgeçsiz silme olayı başka gezilerden yalnız birincil anahtarı (rastgele UUID) taşır.
-- `replica identity full` yapılırsa eski satırın bütün sütunları (not, place_id, trip_id, lat/lng) her açık istemciye gider; yapılmaz.
-- supabase/tests/rls_test.sql üç tablonun `relreplident = 'd'` olduğunu doğrular.

comment on table public.places is
  '#1155: süzgeçsiz DELETE aboneliği var; replica identity full başka gezilerin silinen satırlarını her istemciye taşır. Varsayılan kalır.';
comment on table public.stops is
  '#1155: süzgeçsiz DELETE aboneliği var; replica identity full başka gezilerin silinen satırlarını her istemciye taşır. Varsayılan kalır.';
comment on table public.days is
  '#1155: süzgeçsiz DELETE aboneliği var; replica identity full başka gezilerin silinen satırlarını her istemciye taşır. Varsayılan kalır.';
