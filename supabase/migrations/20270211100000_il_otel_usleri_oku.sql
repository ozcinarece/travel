-- #1574 (B3'ten önce, Ürün 21 Aralık) → Kur P3 (#1573, #1582 açık nokta 1): "Nerede kalmak istersin?" sorusu ilin önerdiği
-- otel üslerini gösterebilsin diye `il_plan_kurallari`'ndaki `otel_ussu` kuralları için herkese açık okuma.
--
--   `il_otel_usleri_oku(p_il)` → [{id, metin, ayrinti}] (`sira`'ya göre; kural yoksa `[]`)
--
-- `il_tanitimi_oku` gibi: yalnız YAYINDAKİ il listesi (`il_listeleri.yayinda`); taslak ya da olmayan ilde `[]`. Yalnız
-- `tur = 'otel_ussu'`; ilçe kümesi, mevsim, yemek ve diğer kurallar bu yoldan dönmez. Tablo yine yalnız admin (RLS değişmez).
-- `ayrinti` biçimini gezi yaratıcı (#1570) tanımlar; bu fonksiyon olduğu gibi döndürür. Herkese açık olduğu için otel üssü
-- kuralının `metin` ve `ayrinti`'sine iç not ya da Google içeriği (otel adı, puanı) yazılmaz; yalnız ilçe/semt gibi kendi verimiz.
-- Plan kurallarında onay adımı yok (B1): admin eklediği an, il yayındaysa uygulamaya geçer.
--
-- Google verisi yok (kendi metnimiz). Yeni Google isteği yok. Yalnız fonksiyon, `grant`/`revoke`, `comment`; veri değişmez.
create function public.il_otel_usleri_oku(p_il text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'metin', k.metin, 'ayrinti', k.ayrinti) order by k.sira), '[]'::jsonb)
    from public.il_plan_kurallari k
    join public.il_listeleri l on l.il_slug = k.il_slug and l.yayinda
   where k.il_slug = p_il and k.tur = 'otel_ussu'
$$;
revoke execute on function public.il_otel_usleri_oku(text) from public;
grant execute on function public.il_otel_usleri_oku(text) to anon, authenticated;
comment on function public.il_otel_usleri_oku(text) is
  '#1574 → Kur P3 (#1573): yayındaki ilin otel üssü kuralları (id, metin, ayrinti) sırayla. Diğer plan kuralları dönmez.';
