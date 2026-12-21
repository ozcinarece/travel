-- #1574 B2d (Ece 21 Aralık, #1580 kararı B · Kuyruk): BO › İl çalışma alanı › Yerler panelindeki "↻ Yeni aday ara" bir
-- istek satırı yazar; saatlik Actions işi (`.github/workflows/yer-foto-kuyruk.yml`) kuyruğu okur ve o yerler için #1318
-- yer fotoğrafı hattını (Commons + Openverse) çalıştırır. GitHub token'ı BO'ya ya da Edge Function'a girmez: iş Actions'ın
-- kendi ortamında, mevcut `SUPABASE_ACCESS_TOKEN` gizli değeriyle çalışır.
--
-- Durum: istendi → calisiyor → bitti | hata. Sınırlar (Ece):
--   - Aynı yer için 24 saat içinde ikinci istek kuyruğa girmez (`yer_foto_iste` var olanı döndürür; hata olan istek
--     sayılmaz, "Tekrar dene" yeni istek açar). Bir yerde aynı anda tek açık (istendi | calisiyor) istek (tekil indeks).
--   - Tek çalıştırmada en çok 20 yer (`icerik_yer_foto_kuyrugu_al`).
--   - Fotoğrafı onaylı ya da bekleyen adayı olan yer istenemez (hat onlara aday yazmaz; önce adaylara karar verilir).
--   - Yer il dosyasında olmasa da (BO'dan eklenen) aranır: veritabanındaki ad ve OSM kimliğiyle; Google kullanılmaz.
--     Durumu ne olursa olsun (öneri, aday, yeni, elendi) yer istenebilir.
--   - 2 saattir `calisiyor` kalan istek (iş yarıda kesildi) bir sonraki çalıştırmada `hata` (yarida) olur.
--
-- Yetki: tabloyu yalnız admin okur (RLS); istemci doğrudan yazmaz, yalnız `yer_foto_iste` (admin denetimli) yazar. Hattın
-- üç fonksiyonu yalnız Yönetim API'sinden (postgres) çağrılır; anon, authenticated ve service_role çalıştıramaz.
-- Hattın yazması kuyruk yolunda yeri kimliğiyle eşler (`icerik_yer_foto_onerisi_yaz`'a `oneri_id`; aynı adlı ya da aynı OSM'li
-- iki yerde adaylar yanlış yere gitmesin). Google verisi yok (yer kimliği, zaman, durum, sayı). Veri silen ifade yok: yeni tablo, indeks, fonksiyon, politika,
-- `grant`/`revoke`, `comment`. Yer silinince istekleri de gider (yabancı anahtar).
create table public.yer_foto_istekleri (
  id uuid primary key default gen_random_uuid(),
  oneri_id uuid not null references public.il_oneriler (id) on delete cascade,
  durum text not null default 'istendi' check (durum in ('istendi', 'calisiyor', 'bitti', 'hata')),
  istendi_at timestamptz not null default now(),
  baslandi_at timestamptz,
  bitti_at timestamptz,
  -- bitti: kaç yeni aday yazıldı (0 = bulunamadı). hata: kısa kod; BO metni `yonetim.json` `ilCalisma.panel.istek.hata.<kod>`.
  aday_sayisi smallint check (aday_sayisi is null or aday_sayisi between 0 and 3),
  hata text check (hata is null or hata in ('yarida', 'arama', 'kova', 'eslesmedi', 'bilinmiyor'))
);
create unique index yer_foto_istekleri_acik on public.yer_foto_istekleri (oneri_id) where durum in ('istendi', 'calisiyor');
create index yer_foto_istekleri_sira on public.yer_foto_istekleri (istendi_at) where durum = 'istendi';
create index yer_foto_istekleri_yer on public.yer_foto_istekleri (oneri_id, istendi_at desc);

comment on table public.yer_foto_istekleri is
  '#1574 B2d: BO "Yeni aday ara" kuyruğu. Saatlik Actions işi (yer-foto-kuyruk.yml) okur. Yalnız admin; yazma yer_foto_iste ile.';

alter table public.yer_foto_istekleri enable row level security;
revoke all on public.yer_foto_istekleri from anon, authenticated;
grant select on public.yer_foto_istekleri to authenticated;
create policy yer_foto_istekleri_admin_oku on public.yer_foto_istekleri for select to authenticated
  using ((select public.is_admin()));

-- BO'nun tek yazma yolu. Döner: isteğin satırı (yeni ya da son 24 saatteki var olan). Hata: admin değil (42501), yer yok
-- (P0002), fotoğrafı onaylı (P0001 'fotolu'), bekleyen adayı var (P0001 'bekleyen').
create function public.yer_foto_iste(p_oneri_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_oneri public.il_oneriler;
  v_istek public.yer_foto_istekleri;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız yönetici' using errcode = '42501';
  end if;
  select * into v_oneri from public.il_oneriler o where o.id = p_oneri_id for update;
  if not found then
    raise exception 'yer bulunamadı' using errcode = 'P0002';
  end if;
  if v_oneri.foto_url is not null then
    raise exception 'fotolu' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.yer_foto_onerileri y where y.oneri_id = p_oneri_id and y.durum = 'bekliyor') then
    raise exception 'bekleyen' using errcode = 'P0001';
  end if;
  -- Açık istek ya da son 24 saatte biten istek: yenisi açılmaz (hata olan sayılmaz).
  select * into v_istek from public.yer_foto_istekleri i
   where i.oneri_id = p_oneri_id
     and (i.durum in ('istendi', 'calisiyor') or (i.durum = 'bitti' and i.istendi_at > now() - interval '24 hours'))
   order by i.istendi_at desc limit 1;
  if not found then
    insert into public.yer_foto_istekleri (oneri_id) values (p_oneri_id) returning * into v_istek;
  end if;
  return to_jsonb(v_istek);
end;
$$;
revoke execute on function public.yer_foto_iste(uuid) from public, anon;
grant execute on function public.yer_foto_iste(uuid) to authenticated;
comment on function public.yer_foto_iste(uuid) is
  '#1574 B2d: BO "Yeni aday ara". Yalnız admin; 24 saatte bir istek; fotoğraflı ya da bekleyen adaylı yer istenemez.';

-- Hattın okuması: `calisiyor` isteklerin yerleri ve fotoğraf durumu (`icerik_yer_foto_durumu` biçiminde; gizli yer de).
-- Hat bunu kuyruk dosyasına değil veritabanına bakarak kullanır (secret'sız adımın yazdığı dosyaya güvenmez).
create function public.icerik_yer_foto_kuyrugu() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'istek_id', i.id,
      'oneri_id', o.id,
      'il_slug', o.il_slug,
      'il', l.il,
      'sira', o.sira,
      'ad', o.ad,
      'osm', o.osm,
      'kategori', o.kategori,
      'fotolu', o.foto_url is not null,
      'bekleyen', (select count(*) from public.yer_foto_onerileri y where y.oneri_id = o.id and y.durum = 'bekliyor'),
      'bilinen', coalesce((select jsonb_agg(y.kaynak_url) from public.yer_foto_onerileri y where y.oneri_id = o.id), '[]'::jsonb)
    ) order by i.istendi_at, i.id), '[]'::jsonb)
  from public.yer_foto_istekleri i
  join public.il_oneriler o on o.id = i.oneri_id
  join public.il_listeleri l on l.il_slug = o.il_slug
  where i.durum = 'calisiyor'
$$;
revoke execute on function public.icerik_yer_foto_kuyrugu() from public, anon, authenticated, service_role;

-- Hattın ilk adımı: yarıda kalanları `hata` yapar, en eski istekleri `calisiyor` yapar (hâlâ çalışanlarla birlikte en çok
-- `p_en_cok` ≤ 20; iptal edilen bir işin istekleri 2 saat dolana dek yer tutar), kuyruğu döndürür. Boşsa `[]` (iş orada biter).
create function public.icerik_yer_foto_kuyrugu_al(p_en_cok integer default 20) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
begin
  update public.yer_foto_istekleri i set durum = 'hata', hata = 'yarida', bitti_at = now()
   where i.durum = 'calisiyor' and i.baslandi_at < now() - interval '2 hours';
  update public.yer_foto_istekleri i set durum = 'calisiyor', baslandi_at = now()
   where i.id in (select s.id from public.yer_foto_istekleri s where s.durum = 'istendi'
                   order by s.istendi_at
                   limit greatest(least(greatest(coalesce(p_en_cok, 20), 1), 20)
                                  - (select count(*) from public.yer_foto_istekleri c where c.durum = 'calisiyor'), 0)
                   for update skip locked);
  return public.icerik_yer_foto_kuyrugu();
end;
$$;
revoke execute on function public.icerik_yer_foto_kuyrugu_al(integer) from public, anon, authenticated, service_role;

-- Hattın son adımı: [{istek_id, durum: bitti|hata, aday_sayisi?, hata?}]. Yalnız `calisiyor` istek değişir. Döner güncellenen sayı.
create function public.icerik_yer_foto_istekleri_bitir(p_sonuc jsonb) returns integer
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_n integer;
begin
  if jsonb_typeof(p_sonuc) is distinct from 'array' then
    raise exception 'sonuç dizi olmalı' using errcode = '22023';
  end if;
  update public.yer_foto_istekleri i
     set durum = s.durum,
         bitti_at = now(),
         aday_sayisi = case when s.durum = 'bitti' then coalesce(s.aday_sayisi, 0) end,
         hata = case when s.durum = 'hata' then coalesce(s.hata, 'bilinmiyor') end
    from jsonb_to_recordset(p_sonuc) as s(istek_id uuid, durum text, aday_sayisi smallint, hata text)
   where i.id = s.istek_id and i.durum = 'calisiyor' and s.durum in ('bitti', 'hata');
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.icerik_yer_foto_istekleri_bitir(jsonb) from public, anon, authenticated, service_role;

-- #1318 hattının yazması (son tanımı 20270202100000_yer_foto_kaldir), tek fark: yer nesnesinde isteğe bağlı `oneri_id`.
create or replace function public.icerik_yer_foto_onerisi_yaz(p_veri jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_il text := p_veri ->> 'il_slug';
  v_yer jsonb;
  v_oneri public.il_oneriler;
  a jsonb;
  v_n integer;
  v_eklenen integer := 0;
  v_var integer := 0;
  v_eslesmeyen integer := 0;
  v_atlanan integer := 0;
  v_hatali integer := 0;
begin
  if v_il is null or jsonb_typeof(p_veri -> 'yerler') is distinct from 'array' then
    raise exception 'veri {il_slug, yerler[]} olmalı' using errcode = '22023';
  end if;
  for v_yer in select * from jsonb_array_elements(p_veri -> 'yerler') loop
    if jsonb_typeof(v_yer -> 'oneriler') is distinct from 'array' or jsonb_array_length(v_yer -> 'oneriler') not between 1 and 3 then
      raise exception 'yer başına 1–3 aday' using errcode = '22023';
    end if;
    v_oneri := null;
    -- #1574 B2d: kuyruk yolu yeri kimliğiyle verir (yalnız bu ilde); verilmişse OSM ya da adla aranmaz.
    if nullif(v_yer ->> 'oneri_id', '') is not null then
      select * into v_oneri from public.il_oneriler o where o.il_slug = v_il and o.id::text = v_yer ->> 'oneri_id';
      if v_oneri.id is null then
        v_eslesmeyen := v_eslesmeyen + 1;
        continue;
      end if;
    end if;
    if v_oneri.id is null and nullif(v_yer ->> 'osm', '') is not null then
      select * into v_oneri from public.il_oneriler o where o.il_slug = v_il and o.osm = v_yer ->> 'osm' order by o.sira limit 1;
    end if;
    if v_oneri.id is null then
      select * into v_oneri from public.il_oneriler o
        where o.il_slug = v_il and lower(btrim(o.ad)) = lower(btrim(v_yer ->> 'ad')) order by o.sira limit 1;
    end if;
    if v_oneri.id is null then
      v_eslesmeyen := v_eslesmeyen + 1;
      continue;
    end if;
    if v_oneri.foto_url is not null
       or exists (select 1 from public.yer_foto_onerileri y where y.oneri_id = v_oneri.id and y.durum = 'bekliyor') then
      v_atlanan := v_atlanan + 1;
      continue;
    end if;
    for a in select * from jsonb_array_elements(v_yer -> 'oneriler') loop
      begin
        insert into public.yer_foto_onerileri (oneri_id, sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif)
          values (v_oneri.id, (a ->> 'sira')::smallint, a ->> 'yol', a ->> 'kaynak', a ->> 'kaynak_url', a ->> 'sayfa_url',
            a ->> 'lisans', a ->> 'yazar', a ->> 'atif')
          on conflict do nothing;
        get diagnostics v_n = row_count;
        v_eklenen := v_eklenen + v_n;
        v_var := v_var + 1 - v_n;
      exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
        v_hatali := v_hatali + 1;
      end;
    end loop;
  end loop;
  return jsonb_build_object('eklenen', v_eklenen, 'var_olan', v_var, 'eslesmeyen', v_eslesmeyen, 'atlanan', v_atlanan,
    'hatali', v_hatali);
end;
$$;
revoke execute on function public.icerik_yer_foto_onerisi_yaz(jsonb) from public, anon, authenticated, service_role;
