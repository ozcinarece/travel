-- #1574 B3b (#1592 kararı A, Ece 21 Aralık): BO araştırma kuyruğunu saatlik editör oturumu işler. Actions'ta API anahtarı
-- yok, yeni ödeme yok. Editör `icerik.yml` › `il-arastirma` ile B3a'nın `icerik_il_arastirma_al / _ilerleme / _bitir`
-- fonksiyonlarını çağırır; sonuçları bu dosyadaki `icerik_il_arastirma_yaz` ile TASLAK olarak yazar. Yönerge:
-- docs/07-icerik-hatti.md › "BO araştırma kuyruğu".
--
-- 1. Aylık tavan (#1592): ayda en çok 10 il (İstanbul ayı; hata ile biten istek sayılmaz). Bu ay araştırılmış ilin yeniden
--    istenmesi tavana takılmaz (aynı il 24 saatte bir kuralı B3a'dan, değişmedi). Tavan dolunca `il_arastirma_iste` 54000.
-- 2. `icerik_il_arastirma_yaz(p_istek, p_veri)`: yalnız ÇALIŞAN isteğin iline, yalnız EKLER. İl listesi yeniden yüklenmez
--    (`icerik_il_taslak_yukle` kullanılmaz): var olan yer (aynı OSM kimliği ya da aynı place_id) olduğu gibi kalır; Ece'nin
--    Öneri / Aday / Ele kararı, fotoğrafları, ilgi alanı eşlemeleri ve BO düzenlemeleri korunur. Yayındaki ilde de çalışır
--    (yeni satır `yeni` durumunda, uygulamada görünmez).
--    - `yerler` (≤ 80): yeni yer `yer_durumu = 'yeni'`; konum yalnız OSM'den (`konum_kaynagi = osm`, `merkeze_km` türetilir),
--      konumsuz yer `konum_dogrulanamadi` (Google konumu istenmez). Sıra listenin sonuna.
--    - `tanitim`: alan başına `taslak` ve `kaynaklar` (yalnız bağlantı; boşsa var olanlar kalır); `onayli`'ya dokunulmaz. `one_cikan` araştırmadan
--      gelmez (Ece seçer).
--    - `ilgi_alanlari` (≤ 12): aynı adda ilgi alanı varsa dokunulmaz; yoksa `bekliyor` açılır ve yerleri (OSM ya da place_id
--      ile, aynı ilden, Elendi yer eşlenmez) eşlenir.
--    Döner yalnız sayılar. Google verisi yok: place_id, OSM kimliği ve konumu, editörün kendi metni.
--
-- Yetki: `icerik_il_arastirma_yaz` yalnız postgres (anon, authenticated, service_role çalıştıramaz). RLS değişmedi. Veri
-- silen ya da var olan satırı güncelleyen ifade yok (migration'da çalışan): fonksiyon (yeniden) tanımı, `grant`/`revoke`, `comment`.

create or replace function public.il_arastirma_iste(p_il text, p_odak text[] default '{}', p_not text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_istek public.il_arastirma_istekleri;
  v_ay timestamptz := date_trunc('month', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız yönetici' using errcode = '42501';
  end if;
  perform 1 from public.il_listeleri l where l.il_slug = p_il for update;
  if not found then
    raise exception 'il bulunamadı' using errcode = 'P0002';
  end if;
  select * into v_istek from public.il_arastirma_istekleri i
   where i.il_slug = p_il
     and (i.durum in ('istendi', 'calisiyor') or (i.durum = 'bitti' and i.istendi_at > now() - interval '24 hours'))
   order by i.istendi_at desc limit 1;
  if not found then
    -- #1592: ayda en çok 10 il. Aynı anda iki admin iki ayrı il isterse sayım tek kilit altında.
    perform pg_advisory_xact_lock(hashtext('il_arastirma_iste_tavan'));
    if not exists (select 1 from public.il_arastirma_istekleri i
                    where i.il_slug = p_il and i.durum <> 'hata' and i.istendi_at >= v_ay)
       and (select count(distinct i.il_slug) from public.il_arastirma_istekleri i
             where i.durum <> 'hata' and i.istendi_at >= v_ay) >= 10 then
      raise exception 'bu ay 10 il araştırıldı' using errcode = '54000';
    end if;
    insert into public.il_arastirma_istekleri (il_slug, odak, odak_notu)
      values (p_il, coalesce((select array_agg(distinct o order by o) from unnest(p_odak) o), '{}'), nullif(btrim(p_not), ''))
      returning * into v_istek;
  end if;
  return to_jsonb(v_istek);
end;
$$;
comment on function public.il_arastirma_iste(text, text[], text) is
  '#1574 B3a/B3b: BO "Araştırmayı başlat". Yalnız admin; tek il; il başına tek açık istek, 24 saatte bir, ayda en çok 10 il (54000).';

create function public.icerik_il_arastirma_yaz(p_istek uuid, p_veri jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_il text;
  v_y jsonb;
  v_t record;
  v_a jsonb;
  v_ay jsonb;
  v_sira integer;
  v_id uuid;
  v_oneri uuid;
  v_yer_yeni integer := 0;
  v_yer_korunan integer := 0;
  v_konumsuz integer := 0;
  v_tanitim integer := 0;
  v_ilgi_yeni integer := 0;
  v_ilgi_korunan integer := 0;
  v_ilgi_yer integer := 0;
  v_eslesmeyen integer := 0;
  v_yer_sira integer;
  v_yeni_idler uuid[] := '{}';
begin
  select i.il_slug into v_il from public.il_arastirma_istekleri i where i.id = p_istek and i.durum = 'calisiyor' for update;
  if not found then
    raise exception 'çalışan istek yok' using errcode = 'P0002';
  end if;
  if p_veri is null or jsonb_typeof(p_veri) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_veri) k where k not in ('yerler', 'tanitim', 'ilgi_alanlari')) then
    raise exception 'veri: yerler, tanitim, ilgi_alanlari' using errcode = '22023';
  end if;
  if (p_veri ? 'yerler' and (jsonb_typeof(p_veri -> 'yerler') <> 'array' or jsonb_array_length(p_veri -> 'yerler') > 80))
     or (p_veri ? 'tanitim' and jsonb_typeof(p_veri -> 'tanitim') <> 'object')
     or (p_veri ? 'ilgi_alanlari' and (jsonb_typeof(p_veri -> 'ilgi_alanlari') <> 'array'
                                       or jsonb_array_length(p_veri -> 'ilgi_alanlari') > 12)) then
    raise exception 'yerler ≤ 80, ilgi_alanlari ≤ 12' using errcode = '22023';
  end if;

  -- Sistem yazımı: BO'nun "son değişiklik" satırı değişmez.
  perform set_config('gezi.il_yukleme', 'evet', true);

  -- ── Yerler: yalnız yeni olanlar eklenir ────────────────────────────────────────────────────────────────────────────
  for v_y in select e from jsonb_array_elements(coalesce(p_veri -> 'yerler', '[]')) e loop
    if jsonb_typeof(v_y) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_y) k
                   where k not in ('ad', 'kategori', 'amaclar', 'ilce', 'neden', 'osm', 'place_id', 'lat', 'lng')) then
      raise exception 'yer: bilinmeyen alan' using errcode = '22023';
    end if;
    if v_y ->> 'osm' is null and v_y ->> 'place_id' is null then
      raise exception 'yer: osm ya da place_id gerekli' using errcode = '22023';
    end if;
    -- Konum yalnız OSM'den (OSM kimlikli satırda).
    if (v_y ? 'lat' or v_y ? 'lng') and v_y ->> 'osm' is null then
      raise exception 'yer: konum yalnız OSM kimlikli satırda' using errcode = '22023';
    end if;
    if exists (select 1 from public.il_oneriler o
                where o.il_slug = v_il
                  and ((v_y ->> 'osm' is not null and o.osm = v_y ->> 'osm')
                       or (v_y ->> 'place_id' is not null and o.place_id = v_y ->> 'place_id'))) then
      v_yer_korunan := v_yer_korunan + 1;
      continue;
    end if;
    select coalesce(max(o.sira), 0) + 1 into v_yer_sira from public.il_oneriler o where o.il_slug = v_il;
    insert into public.il_oneriler (il_slug, sira, ad, kategori, amaclar, ilce, neden, osm, place_id, lat, lng,
                                    konum_kaynagi, yer_durumu, konum_dogrulanamadi)
    values (v_il, v_yer_sira, btrim(v_y ->> 'ad'), v_y ->> 'kategori', public.amac_dizisi(coalesce(v_y -> 'amaclar', '[]')),
            nullif(btrim(v_y ->> 'ilce'), ''), nullif(btrim(v_y ->> 'neden'), ''), v_y ->> 'osm', v_y ->> 'place_id',
            (v_y ->> 'lat')::double precision, (v_y ->> 'lng')::double precision,
            case when v_y ->> 'lat' is not null then 'osm' end, 'yeni', v_y ->> 'lat' is null)
    returning id into v_oneri;
    v_yeni_idler := v_yeni_idler || v_oneri;
    v_yer_yeni := v_yer_yeni + 1;
    if v_y ->> 'lat' is null then
      v_konumsuz := v_konumsuz + 1;
    end if;
  end loop;

  -- Yükleme işaretiyle `il_oneri_merkeze_km` eklemede durur; konumlu yeni yerlerde merkeze uzaklık burada türetilir
  -- (aynı konum yeniden yazılır, tetikleyici hesaplar). Konumsuz place_id'li yer `google_30g` işaretlenmez: Google konumu
  -- istenmez, Ece BO'da haritadan işaretler ya da öneriye alınca `il_google_konum_isaretle` (docs/07).
  update public.il_oneriler o set lat = o.lat where o.id = any (v_yeni_idler) and o.lat is not null;

  -- ── Tanıtım: yalnız taslak ve kaynaklar ────────────────────────────────────────────────────────────────────────────
  for v_t in select k, v from jsonb_each(coalesce(p_veri -> 'tanitim', '{}')) as t(k, v) loop
    if v_t.k = 'one_cikan' or not (v_t.k = any (public.il_tanitim_alanlari())) then
      raise exception 'tanıtım: bilinmeyen alan' using errcode = '22023';
    end if;
    if jsonb_typeof(v_t.v) <> 'object' or not (v_t.v ? 'deger')
       or exists (select 1 from jsonb_object_keys(v_t.v) k where k not in ('deger', 'kaynaklar'))
       or (v_t.v ? 'kaynaklar' and jsonb_typeof(v_t.v -> 'kaynaklar') <> 'array') then
      raise exception 'tanıtım: {deger, kaynaklar}' using errcode = '22023';
    end if;
    insert into public.il_tanitim as t (il_slug, alan, taslak, kaynaklar)
    values (v_il, v_t.k, v_t.v -> 'deger',
            coalesce((select array_agg(e) from jsonb_array_elements_text(v_t.v -> 'kaynaklar') e), '{}'))
    -- Kaynak verilmediyse var olan bağlantılar kalır (onaylı değerin kaynağı silinmez).
    on conflict (il_slug, alan) do update
      set taslak = excluded.taslak,
          kaynaklar = case when cardinality(excluded.kaynaklar) > 0 then excluded.kaynaklar else t.kaynaklar end;
    v_tanitim := v_tanitim + 1;
  end loop;

  -- ── İlgi alanları: var olan (aynı ad) korunur; yeni olan bekliyor ─────────────────────────────────────────────────
  for v_a in select e from jsonb_array_elements(coalesce(p_veri -> 'ilgi_alanlari', '[]')) e loop
    if jsonb_typeof(v_a) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_a) k where k not in ('ad', 'aciklama', 'yerler'))
       or (v_a ? 'yerler' and (jsonb_typeof(v_a -> 'yerler') <> 'array' or jsonb_array_length(v_a -> 'yerler') > 40)) then
      raise exception 'ilgi alanı: {ad, aciklama, yerler ≤ 40}' using errcode = '22023';
    end if;
    if exists (select 1 from public.il_ilgi_alanlari a
                where a.il_slug = v_il and lower(btrim(a.ad)) = lower(btrim(v_a ->> 'ad'))) then
      v_ilgi_korunan := v_ilgi_korunan + 1;
      continue;
    end if;
    select coalesce(max(a.sira), 0) + 1 into v_sira from public.il_ilgi_alanlari a where a.il_slug = v_il;
    insert into public.il_ilgi_alanlari (il_slug, sira, ad, aciklama, durum)
    values (v_il, v_sira, btrim(v_a ->> 'ad'), nullif(btrim(v_a ->> 'aciklama'), ''), 'bekliyor')
    returning id into v_id;
    v_ilgi_yeni := v_ilgi_yeni + 1;
    v_sira := 0;
    for v_ay in select e from jsonb_array_elements(coalesce(v_a -> 'yerler', '[]')) e loop
      if jsonb_typeof(v_ay) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_ay) k where k not in ('osm', 'place_id', 'oncelik'))
         or coalesce(v_ay ->> 'oncelik', '') not in ('mutlaka', 'tercihen', 'yer_kalirsa') then
        raise exception 'ilgi alanı yeri: {osm | place_id, oncelik}' using errcode = '22023';
      end if;
      select o.id into v_oneri from public.il_oneriler o
       where o.il_slug = v_il
         and o.durum <> 'elendi'
         and ((v_ay ->> 'osm' is not null and o.osm = v_ay ->> 'osm')
              or (v_ay ->> 'place_id' is not null and o.place_id = v_ay ->> 'place_id'))
       order by (o.osm is not distinct from v_ay ->> 'osm') desc, o.sira limit 1;
      if v_oneri is null or exists (select 1 from public.il_ilgi_alani_yerleri x where x.ilgi_alani_id = v_id and x.oneri_id = v_oneri) then
        v_eslesmeyen := v_eslesmeyen + 1;
        continue;
      end if;
      v_sira := v_sira + 1;
      insert into public.il_ilgi_alani_yerleri (ilgi_alani_id, oneri_id, oncelik, sira) values (v_id, v_oneri, v_ay ->> 'oncelik', v_sira);
      v_ilgi_yer := v_ilgi_yer + 1;
    end loop;
  end loop;

  perform set_config('gezi.il_yukleme', '', true);
  return jsonb_build_object('il_slug', v_il, 'yer_yeni', v_yer_yeni, 'yer_korunan', v_yer_korunan, 'yer_konumsuz', v_konumsuz,
    'tanitim', v_tanitim, 'ilgi_yeni', v_ilgi_yeni, 'ilgi_korunan', v_ilgi_korunan, 'ilgi_yer', v_ilgi_yer,
    'ilgi_eslesmeyen', v_eslesmeyen);
end;
$$;
revoke execute on function public.icerik_il_arastirma_yaz(uuid, jsonb) from public, anon, authenticated, service_role;
comment on function public.icerik_il_arastirma_yaz(uuid, jsonb) is
  '#1574 B3b: araştırma sonucunu çalışan isteğin iline TASLAK olarak ekler (yeni yer `yeni`, tanıtım taslağı, ilgi alanı bekliyor). Var olan yere ve kararlara dokunmaz. Yalnız postgres.';
