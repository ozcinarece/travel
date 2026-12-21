-- #1574 B1 (BO v53/v54 İl çalışma alanı): il kimliği (Tanıtım), yer durumu, ilgi alanları + yer eşlemesi, il plan kuralları.
-- Kanvas: UX önerileri r56 `BO_v53_Tanitim`, `BO_v53_IlgiAlanlari`, not `nBO53`; r57 `BO_v54_Yerler`, `BO_v54_Onaylar`, not
-- `nBO54`. Ekranlar sonraki parçalarda (B2a/B2b); bu dosya yalnız veri, yetki ve iki okuma fonksiyonu.
--
-- 1. Yer durumu (`il_oneriler`). Bugünkü `gorunur` ikiye ayrılır: Öneri (uygulamada önerilir), Aday (önerilmez; ilgi alanı
--    seçilince plana girebilir, ör. Bitlis'in küçük camileri), Yeni (araştırmadan geldi, karar bekliyor), Elendi (kullanılmaz,
--    kayıt durur).
--    - Yazılan alan `yer_durumu` (oneri | aday | yeni | elendi). Okunan alan `durum` (üretilen sütun):
--      `coalesce(yer_durumu, gorunur ? 'oneri' : 'aday')`. Var olan satırlara UPDATE yazılmaz (bekçi, scripts/veri-silen.mjs):
--      bugün gizli olan satır `aday` okunur (Bitlis'in 4 camisi dahil), görünür olan `oneri`.
--    - `gorunur` kalır ve hep `durum = 'oneri'` ile aynıdır: uygulamanın okuması (RLS `il_oneriler_oku`), `places-yenile`,
--      foto hattı ve bugünkü BO "Gizle" anahtarı değişmeden çalışır. `il_oneri_durum_esle` tetikleyicisi iki yönü eşler:
--      `yer_durumu` yazılırsa `gorunur` ondan türer; yalnız `gorunur` yazılırsa (eski BO anahtarı) `yer_durumu`
--      oneri ↔ aday olur. Yeni, aday ve elendi yer uygulamada görünmez.
--    - Konumu doğrulanamayan ayrı işaret: `konum_dogrulanamadi` (araştırmanın 4. adımı OSM/Google kimliğinde eşleşme
--      bulamadı). Durumdan bağımsız; BO süzgeci ve uyarısı için.
-- 2. Tanıtım (`il_tanitim`): il başına alan alan, her biri ayrı onaylanır. `taslak` araştırmanın (ya da BO'nun) önerisi,
--    `onayli` Ece'nin onayladığı değer; uygulama yalnız `onayli`'yı okur. Onay bekleyen alan: taslak dolu ve onaylıdan farklı.
--    Yeniden araştırma `taslak`'ı yazar, onaylı değeri ezmez. `kaynaklar`: yalnız bağlantı (metin kopyalanmaz).
--    Sınır: içerik hattının `icerik_il_taslak_yukle`'si TASLAK ilin yerlerini silip yeniden yazar (#401; bu dosya değiştirmez).
--    O yüklemede yer durumu kararları, `konum_dogrulanamadi` ve ilgi alanı eşlemeleri (yer silinince cascade) gider; il
--    satırına bağlı tanıtım, ilgi alanları ve plan kuralları kalır, `one_cikan`'daki eski kimlikler okumada düşer. Yüklemenin
--    kararları koruması B3'te (araştırma) ele alınır.
--    Alanlar ve değer biçimi (`il_tanitim_degeri_gecerli`):
--      tema        dizi, 1–6 kısa etiket (≤ 40)            ["Doğa ve göller", "Tarih"]
--      ideal_sure  {gun: 1–14, not?: ≤ 120}                 {"gun": 3, "not": "merkez · Ahlat-Adilcevaz · Tatvan-Nemrut"}
--      bolge       metin ≤ 120                              "Doğu Anadolu · Van Gölü'nün batı kıyısı"
--      havalimani  metin ≤ 160                              "Yok · en yakın Muş Sultan Alparslan (~1 sa)"
--      iyi_aylar   12 öğeli dizi (ocak → aralık): kis | ilkbahar | sonbahar | yok (kanvastaki dört renk)
--      mevsim_notu metin ≤ 200
--      one_cikan   1–3 `il_oneriler.id` (aynı ilin; okumada yalnız öneri durumundakiler döner)
--    Kapak burada değil: şehir kapağı (#882/#895, `sehirler.kapak_url`) kullanılır.
-- 3. İlgi alanları (`il_ilgi_alanlari`): Kur Soru 1 seçenekleri, ilde sıralı; `acik` anahtarı; `durum` bekliyor | onayli
--    (araştırmadan geleni Ece onaylar; Onaylar sekmesi). Yer eşlemesi (`il_ilgi_alani_yerleri`): her seçenek yer tutar,
--    öncelik mutlaka | tercihen | yer_kalirsa, sıralı. Yalnız aynı ilin yeri eşlenir (tetikleyici).
-- 4. Plan kuralları (`il_plan_kurallari`): il başına sıralı kural; tür ilce_kumesi | mevsim_kapanisi | yemek | otel_ussu |
--    diger, `metin` (BO'da görünen) ve gezi yaratıcının (#1570) okuyacağı isteğe bağlı `ayrinti` (nesne).
--
-- Yetki: dört yeni tablo yalnız admin (RLS `is_admin`); anon hiç okumaz. Uygulama (Kur P2/P3, #1572/#1573) iki fonksiyondan
-- okur, yalnız YAYINDAKİ il listesi için ve yalnız onaylı veriyi:
--   `il_tanitimi_oku(p_il)`        → {tema, ideal_sure, bolge, havalimani, iyi_aylar, mevsim_notu, one_cikan:[{id, ad}]}
--   `il_ilgi_alanlari_oku(p_il)`   → [{id, ad, aciklama, yer_sayisi, yerler:[{oneri_id, ad, kategori, ilce, oncelik, osm,
--                                      place_id, primary_type, lat, lng, google_fetched_at}]}] (açık + onaylı; yerler öneri ya
--                                      da aday, yeni/elendi değil)
-- Taslak değer, kaynak bağlantıları ve onay bekleyen kayıt bu yoldan dönmez.
--
-- Yayın: onaylı değer, il listesi yayındaysa hemen uygulamaya geçer (bugünkü il önerileri gibi); taslak ilde "Uygulamada
-- yayınla" (`il_listeleri.yayinda`) ile birlikte. Yer süresi, mevsimi ve kaynakları (BO_v54_Yerler paneli) araştırmayla (B3) gelir.
--
-- Google verisi (PRD §7): yeni sütunlarda Google içeriği yok; konum `il_oneriler`'deki mevcut kurallarla (≤ 30 gün) döner.
-- Yeni Google isteği yok. Veri silen ya da var olan satırı güncelleyen ifade yok: yeni tablo, varsayılanlı yeni sütun,
-- üretilen sütun, kısıt, fonksiyon, tetikleyici, politika, `grant`/`revoke`, `comment`.

-- ── 1. Yer durumu ────────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.il_oneriler
  add column yer_durumu text check (yer_durumu is null or yer_durumu in ('oneri', 'aday', 'yeni', 'elendi')),
  add column konum_dogrulanamadi boolean not null default false;
alter table public.il_oneriler
  add column durum text generated always as (coalesce(yer_durumu, case when gorunur then 'oneri' else 'aday' end)) stored;
alter table public.il_oneriler
  add constraint il_oneriler_durum_gorunur check (yer_durumu is null or gorunur = (yer_durumu = 'oneri'));
create index il_oneriler_il_durum on public.il_oneriler (il_slug, durum);

comment on column public.il_oneriler.yer_durumu is
  '#1574 B1: yazılan yer durumu (oneri | aday | yeni | elendi). Boşsa gorunur''dan türer. Okumak için `durum`.';
comment on column public.il_oneriler.durum is
  '#1574 B1: yerin durumu (üretilen): oneri uygulamada önerilir; aday önerilmez, ilgi alanıyla plana girebilir; yeni araştırmadan, karar bekliyor; elendi kullanılmaz.';
comment on column public.il_oneriler.konum_dogrulanamadi is
  '#1574 B1: araştırma konumu (OSM/Google kimliği) doğrulayamadı; BO''da ayrı süzgeç.';

create function public.il_oneri_durum_esle() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.yer_durumu is not distinct from old.yer_durumu and new.gorunur is distinct from old.gorunur then
    -- Eski BO "Gizle" anahtarı: öneri ↔ aday.
    new.yer_durumu := case when new.gorunur then 'oneri' else 'aday' end;
  elsif new.yer_durumu is not null then
    new.gorunur := new.yer_durumu = 'oneri';
  else
    new.yer_durumu := case when new.gorunur then 'oneri' else 'aday' end;
  end if;
  return new;
end $$;
revoke execute on function public.il_oneri_durum_esle() from public, anon, authenticated;
create trigger il_oneri_durum_esle before insert or update on public.il_oneriler
  for each row execute function public.il_oneri_durum_esle();

-- ── 2. Tanıtım ───────────────────────────────────────────────────────────────────────────────────────────────────────────
create function public.il_tanitim_alanlari() returns text[]
language sql immutable parallel safe set search_path = ''
as $$ select array['tema', 'ideal_sure', 'bolge', 'havalimani', 'iyi_aylar', 'mevsim_notu', 'one_cikan']::text[] $$;

create function public.il_tanitim_degeri_gecerli(p_alan text, d jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select case p_alan
    when 'tema' then jsonb_typeof(d) = 'array' and jsonb_array_length(d) between 1 and 6
      and not exists (select 1 from jsonb_array_elements(d) e
                       where jsonb_typeof(e) <> 'string' or char_length(btrim(e #>> '{}')) not between 1 and 40)
    when 'ideal_sure' then jsonb_typeof(d) = 'object'
      and jsonb_typeof(d -> 'gun') = 'number' and (d ->> 'gun') ~ '^[0-9]{1,2}$' and (d ->> 'gun')::integer between 1 and 14
      and (d -> 'not' is null or (jsonb_typeof(d -> 'not') = 'string' and char_length(d ->> 'not') <= 120))
      and (select count(*) from jsonb_object_keys(d) k where k not in ('gun', 'not')) = 0
    when 'bolge' then jsonb_typeof(d) = 'string' and char_length(btrim(d #>> '{}')) between 1 and 120
    when 'havalimani' then jsonb_typeof(d) = 'string' and char_length(btrim(d #>> '{}')) between 1 and 160
    when 'mevsim_notu' then jsonb_typeof(d) = 'string' and char_length(btrim(d #>> '{}')) between 1 and 200
    when 'iyi_aylar' then jsonb_typeof(d) = 'array' and jsonb_array_length(d) = 12
      and not exists (select 1 from jsonb_array_elements(d) e
                       where jsonb_typeof(e) <> 'string' or (e #>> '{}') not in ('kis', 'ilkbahar', 'sonbahar', 'yok'))
    when 'one_cikan' then jsonb_typeof(d) = 'array' and jsonb_array_length(d) between 1 and 3
      and not exists (select 1 from jsonb_array_elements(d) e
                       where jsonb_typeof(e) <> 'string'
                          or (e #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    else false
  end
$$;

create function public.il_tanitim_kaynaklari_gecerli(k text[]) returns boolean
language sql immutable parallel safe set search_path = ''
as $$ select not exists (select 1 from unnest(k) u where u is null or char_length(u) > 500 or u !~ '^https://[^\s]+$') $$;

create table public.il_tanitim (
  il_slug text not null references public.il_listeleri (il_slug) on delete cascade,
  alan text not null check (alan = any (public.il_tanitim_alanlari())),
  taslak jsonb check (taslak is null or public.il_tanitim_degeri_gecerli(alan, taslak)),
  onayli jsonb check (onayli is null or public.il_tanitim_degeri_gecerli(alan, onayli)),
  -- Yalnız bağlantı; metin kopyalanmaz.
  kaynaklar text[] not null default '{}' check (cardinality(kaynaklar) <= 10
    and public.il_tanitim_kaynaklari_gecerli(kaynaklar)),
  taslak_at timestamptz,
  onaylandi_at timestamptz,
  primary key (il_slug, alan),
  constraint il_tanitim_onay_damgasi check ((onayli is null) = (onaylandi_at is null))
);

comment on table public.il_tanitim is
  '#1574 B1: il kimliği (BO › İl çalışma alanı › Tanıtım), alan alan. taslak araştırma/BO önerisi, onayli Ece''nin onayı; uygulama yalnız onayli''yı il_tanitimi_oku ile okur. Yalnız admin.';

-- Damgalar kendiliğinden: taslak değişince taslak_at, onaylı değer değişince onaylandi_at (boşalınca boş).
create function public.il_tanitim_damga() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.taslak is distinct from old.taslak then
    new.taslak_at := case when new.taslak is null then null else now() end;
  end if;
  if tg_op = 'INSERT' or new.onayli is distinct from old.onayli then
    new.onaylandi_at := case when new.onayli is null then null else now() end;
  end if;
  return new;
end $$;
revoke execute on function public.il_tanitim_damga() from public, anon, authenticated;
create trigger il_tanitim_damga before insert or update on public.il_tanitim
  for each row execute function public.il_tanitim_damga();

-- ── 3. İlgi alanları ve yer eşlemesi ─────────────────────────────────────────────────────────────────────────────────────
create table public.il_ilgi_alanlari (
  id uuid primary key default gen_random_uuid(),
  il_slug text not null references public.il_listeleri (il_slug) on delete cascade,
  sira integer not null check (sira > 0),
  ad text not null check (char_length(btrim(ad)) between 1 and 40),
  -- Kısa açıklama: "Kale, medrese, kervansaray".
  aciklama text check (aciklama is null or char_length(btrim(aciklama)) between 1 and 80),
  acik boolean not null default true,
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onayli')),
  created_at timestamptz not null default now(),
  constraint il_ilgi_alanlari_sira_tekil unique (il_slug, sira) deferrable initially immediate
);
create unique index il_ilgi_alanlari_ad_tekil on public.il_ilgi_alanlari (il_slug, lower(btrim(ad)));

comment on table public.il_ilgi_alanlari is
  '#1574 B1: Kur Soru 1 seçenekleri (ilde sıralı). acik anahtarı; durum bekliyor (araştırmadan) | onayli. Yalnız admin; uygulama il_ilgi_alanlari_oku ile.';

create table public.il_ilgi_alani_yerleri (
  ilgi_alani_id uuid not null references public.il_ilgi_alanlari (id) on delete cascade,
  oneri_id uuid not null references public.il_oneriler (id) on delete cascade,
  -- Mutlaka: seçilince plana kesin girer. Tercihen: gün izin verirse. Yer kalırsa: gün boşsa doldurur.
  oncelik text not null check (oncelik in ('mutlaka', 'tercihen', 'yer_kalirsa')),
  sira integer not null check (sira > 0),
  primary key (ilgi_alani_id, oneri_id),
  constraint il_ilgi_alani_yerleri_sira_tekil unique (ilgi_alani_id, sira) deferrable initially immediate
);
create index il_ilgi_alani_yerleri_oneri on public.il_ilgi_alani_yerleri (oneri_id);

comment on table public.il_ilgi_alani_yerleri is
  '#1574 B1: ilgi alanının plana soktuğu yerler (mutlaka | tercihen | yer_kalirsa), sıralı. Yalnız aynı ilin yeri. Yalnız admin.';

-- Başka ilin yeri eşlenmez.
create function public.il_ilgi_alani_yeri_denetle() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.il_ilgi_alanlari a join public.il_oneriler o on o.il_slug = a.il_slug
     where a.id = new.ilgi_alani_id and o.id = new.oneri_id
  ) then
    raise exception 'yer ilgi alanıyla aynı ilde değil' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.il_ilgi_alani_yeri_denetle() from public, anon, authenticated;
create trigger il_ilgi_alani_yeri_denetle before insert or update of ilgi_alani_id, oneri_id on public.il_ilgi_alani_yerleri
  for each row execute function public.il_ilgi_alani_yeri_denetle();

-- ── 4. Plan kuralları ────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.il_plan_kurallari (
  id uuid primary key default gen_random_uuid(),
  il_slug text not null references public.il_listeleri (il_slug) on delete cascade,
  sira integer not null check (sira > 0),
  tur text not null check (tur in ('ilce_kumesi', 'mevsim_kapanisi', 'yemek', 'otel_ussu', 'diger')),
  metin text not null check (char_length(btrim(metin)) between 1 and 200),
  -- Gezi yaratıcının (#1570) okuyacağı yapı; biçimi o iş tanımlar. Yalnız nesne, ≤ 4 KB.
  ayrinti jsonb check (ayrinti is null or (jsonb_typeof(ayrinti) = 'object' and octet_length(ayrinti::text) <= 4096)),
  created_at timestamptz not null default now(),
  constraint il_plan_kurallari_sira_tekil unique (il_slug, sira) deferrable initially immediate
);

comment on table public.il_plan_kurallari is
  '#1574 B1: ilin plan kuralları (ilçe kümeleri, mevsim kapanışı, yemek, otel üssü). Gezi yaratıcı (#1570) okur. Yalnız admin.';

-- ── Yetki ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.il_tanitim enable row level security;
alter table public.il_ilgi_alanlari enable row level security;
alter table public.il_ilgi_alani_yerleri enable row level security;
alter table public.il_plan_kurallari enable row level security;

revoke all on public.il_tanitim, public.il_ilgi_alanlari, public.il_ilgi_alani_yerleri, public.il_plan_kurallari from anon;
grant select, insert, update, delete
  on public.il_tanitim, public.il_ilgi_alanlari, public.il_ilgi_alani_yerleri, public.il_plan_kurallari to authenticated;

create policy il_tanitim_admin on public.il_tanitim for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy il_ilgi_alanlari_admin on public.il_ilgi_alanlari for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy il_ilgi_alani_yerleri_admin on public.il_ilgi_alani_yerleri for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy il_plan_kurallari_admin on public.il_plan_kurallari for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Uygulamanın okuması (Kur P2/P3) ──────────────────────────────────────────────────────────────────────────────────────
-- Yalnız yayındaki il listesi ve yalnız onaylı değer. Liste yoksa ya da taslaksa boş nesne. `one_cikan` yalnız öneri
-- durumundaki yerleri, verilen sırayla {id, ad} olarak döndürür (silinen ya da gizlenen yer düşer).
create function public.il_tanitimi_oku(p_il text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(t.alan,
      case when t.alan = 'one_cikan' then (
        select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'ad', o.ad) order by e.i), '[]'::jsonb)
          from jsonb_array_elements_text(t.onayli) with ordinality e(id, i)
          join public.il_oneriler o on o.id = e.id::uuid and o.il_slug = t.il_slug and o.durum = 'oneri')
      else t.onayli end), '{}'::jsonb)
    from public.il_tanitim t
    join public.il_listeleri l on l.il_slug = t.il_slug and l.yayinda
   where t.il_slug = p_il and t.onayli is not null
$$;
revoke execute on function public.il_tanitimi_oku(text) from public;
grant execute on function public.il_tanitimi_oku(text) to anon, authenticated;
comment on function public.il_tanitimi_oku(text) is
  '#1574 B1 → Kur P2 (#1572): yayındaki ilin onaylı tanıtım alanları. Taslak, kaynak ve onay bekleyen değer dönmez.';

-- Açık ve onaylı ilgi alanları sırayla; her birinde öneri ya da aday durumundaki eşlenen yerler (öncelik, sıra). Yeni ve
-- elendi yer dönmez. `yer_sayisi` dönen yerlerin sayısı (Kur Soru 1'deki sayı ve "2'den az yeri olan çıkmaz" süzgeci istemcide).
create function public.il_ilgi_alanlari_oku(p_il text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'ad', a.ad, 'aciklama', a.aciklama, 'yer_sayisi', jsonb_array_length(y.yerler), 'yerler', y.yerler
    ) order by a.sira), '[]'::jsonb)
    from public.il_ilgi_alanlari a
    join public.il_listeleri l on l.il_slug = a.il_slug and l.yayinda
    cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object(
          'oneri_id', o.id, 'ad', o.ad, 'kategori', o.kategori, 'ilce', o.ilce, 'oncelik', e.oncelik,
          'osm', o.osm, 'place_id', o.place_id, 'primary_type', o.primary_type,
          'lat', o.lat, 'lng', o.lng, 'google_fetched_at', o.google_fetched_at
        ) order by e.sira), '[]'::jsonb) as yerler
        from public.il_ilgi_alani_yerleri e
        join public.il_oneriler o on o.id = e.oneri_id and o.durum in ('oneri', 'aday')
       where e.ilgi_alani_id = a.id
    ) y
   where a.il_slug = p_il and a.acik and a.durum = 'onayli'
$$;
revoke execute on function public.il_ilgi_alanlari_oku(text) from public;
grant execute on function public.il_ilgi_alanlari_oku(text) to anon, authenticated;
comment on function public.il_ilgi_alanlari_oku(text) is
  '#1574 B1 → Kur P3 (#1573): yayındaki ilin açık ve onaylı ilgi alanları, eşlenen öneri/aday yerleriyle (öncelik, sıra).';
