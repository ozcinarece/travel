-- #1573 Kur v52 P3 (kanvas r55 `Kur_v52_Soru1`, `Kur_v52_SoruTempo`, `Kur_v52_Soru3`; not `nKur52`): "Tripmate hazırlasın"
-- sorularının cevapları seyahate yazılır; gezi yaratıcı (#1570) okur.
--
-- Biçim (istemci `src/features/geziKur/kurTercihleri.ts`):
--   {"il": "bitlis", "ilgi_alanlari": ["<il_ilgi_alanlari.id>", …], "tempo": "sakin|dengeli|yogun",
--    "molalar": ["kahve"|"tatli"|"cay_bahcesi"|"uzun_kahvalti", …], "otel": ["butce_dostu", …], "us": "merkez|otelim_var|…"}
-- Yalnız kendi verimiz (kimlikler ve seçenek anahtarları); Google verisi yok. Yazma yetkisi seyahatin kendi politikası
-- (`trips_update`: üye). Yalnız sütun ekler, veri silmez.
alter table public.trips add column kur_tercihleri jsonb;

alter table public.trips add constraint trips_kur_tercihleri_gecerli check (
  kur_tercihleri is null or (
    jsonb_typeof(kur_tercihleri) = 'object'
    and pg_column_size(kur_tercihleri) <= 4096
    and coalesce(kur_tercihleri ->> 'tempo', 'dengeli') in ('sakin', 'dengeli', 'yogun')
    and jsonb_typeof(coalesce(kur_tercihleri -> 'ilgi_alanlari', '[]'::jsonb)) = 'array'
    and jsonb_typeof(coalesce(kur_tercihleri -> 'molalar', '[]'::jsonb)) = 'array'
    and jsonb_typeof(coalesce(kur_tercihleri -> 'otel', '[]'::jsonb)) = 'array'
  )
);

comment on column public.trips.kur_tercihleri is
  '#1573 Kur P3: Tripmate hazırlasın cevapları (ilgi alanları, tempo, molalar, otel tercihi, üs). Gezi yaratıcı (#1570) okur.';
