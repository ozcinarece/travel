-- #1574 B3a (kanvas UX önerileri r56 `BO_v53_Arastirma`, not `nBO53`): BO › İl çalışma alanı › Araştırma. "Araştırmayı başlat"
-- bir istek satırı yazar; ilerleme (6 adım) satırda tutulur ve sekmede görünür. Kuyruğu kimin çalıştıracağı (zamanlanmış editör
-- oturumu ya da Actions içinde API) #1592'de Ece kararı bekliyor; bu parçada isteği çalıştıran bir iş yok. GitHub token'ı BO'ya
-- ya da Edge Function'a girmez (#1580 kuyruk düzeni): çalıştıran taraf aşağıdaki `icerik_*` fonksiyonlarını Yönetim API'sinden
-- (postgres) çağırır.
--
-- Adımlar (nBO53): 1 İl kimliği · 2 Aday yerler · 3 Yer ayrıntıları · 4 Konum eşleme · 5 İlgi alanları · 6 Örnek planlar.
-- Sonuç hep taslak (B1 tabloları: il_tanitim, il_oneriler durum 'yeni', il_ilgi_alanlari ...); bu tablo yalnız isteği ve
-- ilerlemeyi tutar.
--
-- Kurallar:
--   - Bir il için aynı anda tek açık (istendi | calisiyor) istek (tekil indeks); aynı il için 24 saat içinde ikinci araştırma
--     açılmaz (`il_arastirma_iste` var olanı döndürür; hata olan sayılmaz, "Tekrar dene" yeni istek açar).
--   - İstek tek il içindir; 81 il birden istenemez (fonksiyon tek slug alır). Aylık tavan #1592 kararıyla gelir.
--   - Odak: sabit anahtarlar (kanvastaki dört çip) + Ece'nin kısa notu (≤ 300). Not yalnız admin'e ve çalıştırana görünür;
--     herkese açık Actions loguna yazılmaz.
--   - 3 saattir `calisiyor` kalan istek (iş yarıda kesildi) bir sonraki alışta `hata` (yarida) olur (~25 dk'lık iş).
--
-- Yetki: tabloyu yalnız admin okur (RLS); istemci doğrudan yazmaz, yalnız `il_arastirma_iste` (admin denetimli) yazar.
-- Çalıştıranın üç fonksiyonu yalnız postgres'ten; anon, authenticated ve service_role çalıştıramaz. Google verisi yok (il slug'ı,
-- zaman, durum, adım, sayı, Ece'nin notu). Veri silen ifade yok: yeni tablo, indeks, fonksiyon, politika, `grant`/`revoke`,
-- `comment`. İl listesi silinince istekleri de gider (yabancı anahtar).
create table public.il_arastirma_istekleri (
  id uuid primary key default gen_random_uuid(),
  il_slug text not null references public.il_listeleri (il_slug) on delete cascade,
  odak text[] not null default '{}'
    check (odak <@ array['yemek', 'ilceler', 'muze', 'kis']::text[] and cardinality(odak) <= 4),
  odak_notu text check (odak_notu is null or char_length(odak_notu) between 1 and 300),
  durum text not null default 'istendi' check (durum in ('istendi', 'calisiyor', 'bitti', 'hata')),
  -- Şu anki adım (1–6); istendi iken 0. Biten istekte 6.
  adim smallint not null default 0 check (adim between 0 and 6),
  -- Adımın ilerlemesi (kanvas "Konum eşleme · 39/41"); adım değişince boşalır.
  adim_sayac smallint check (adim_sayac is null or adim_sayac >= 0),
  adim_toplam smallint check (adim_toplam is null or adim_toplam >= 0),
  -- 2. adımın sonucu (başlıktaki "41 aday yer").
  aday_sayisi smallint check (aday_sayisi is null or aday_sayisi between 0 and 500),
  istendi_at timestamptz not null default now(),
  baslandi_at timestamptz,
  bitti_at timestamptz,
  -- BO metni `yonetim.json` `ilCalisma.arastirma.hata.<kod>`.
  hata text check (hata is null or hata in ('yarida', 'kaynak', 'konum', 'yukleme', 'bilinmiyor')),
  check (adim_sayac is null or adim_toplam is null or adim_sayac <= adim_toplam)
);
create unique index il_arastirma_istekleri_acik on public.il_arastirma_istekleri (il_slug) where durum in ('istendi', 'calisiyor');
create index il_arastirma_istekleri_sira on public.il_arastirma_istekleri (istendi_at) where durum = 'istendi';
create index il_arastirma_istekleri_il on public.il_arastirma_istekleri (il_slug, istendi_at desc);

comment on table public.il_arastirma_istekleri is
  '#1574 B3a: BO "Araştırmayı başlat" kuyruğu ve 6 adımlı ilerleme. Yalnız admin okur; yazma il_arastirma_iste ile. Çalıştıran: #1592.';

alter table public.il_arastirma_istekleri enable row level security;
revoke all on public.il_arastirma_istekleri from anon, authenticated, service_role;
grant select on public.il_arastirma_istekleri to authenticated;
create policy il_arastirma_istekleri_admin_oku on public.il_arastirma_istekleri for select to authenticated
  using ((select public.is_admin()));

-- BO'nun tek yazma yolu. Döner: isteğin satırı (yeni ya da açık / son 24 saatte biten). Hata: admin değil (42501), il yok
-- (P0002), geçersiz odak ya da not (23514).
create function public.il_arastirma_iste(p_il text, p_odak text[] default '{}', p_not text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_istek public.il_arastirma_istekleri;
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
    insert into public.il_arastirma_istekleri (il_slug, odak, odak_notu)
      values (p_il, coalesce((select array_agg(distinct o order by o) from unnest(p_odak) o), '{}'), nullif(btrim(p_not), ''))
      returning * into v_istek;
  end if;
  return to_jsonb(v_istek);
end;
$$;
revoke execute on function public.il_arastirma_iste(text, text[], text) from public, anon;
grant execute on function public.il_arastirma_iste(text, text[], text) to authenticated;
comment on function public.il_arastirma_iste(text, text[], text) is
  '#1574 B3a: BO "Araştırmayı başlat". Yalnız admin; tek il; il başına tek açık istek ve 24 saatte bir araştırma.';

-- Çalıştıranın ilk adımı: yarıda kalanı `hata` yapar; hiç çalışan yoksa en eski isteği alır (aynı anda tek il). Döner
-- {istek_id, il_slug, il, odak, odak_notu} ya da null.
create function public.icerik_il_arastirma_al() returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_istek public.il_arastirma_istekleri;
begin
  -- Aynı anda iki çalıştıran iki ayrı il almasın: denetim ve alış tek kilit altında (işlem sonunda bırakılır).
  perform pg_advisory_xact_lock(hashtext('icerik_il_arastirma_al'));
  update public.il_arastirma_istekleri i set durum = 'hata', hata = 'yarida', bitti_at = now()
   where i.durum = 'calisiyor' and i.baslandi_at < now() - interval '3 hours';
  if exists (select 1 from public.il_arastirma_istekleri c where c.durum = 'calisiyor') then
    return null;
  end if;
  update public.il_arastirma_istekleri i set durum = 'calisiyor', baslandi_at = now(), adim = 1
   where i.id = (select s.id from public.il_arastirma_istekleri s where s.durum = 'istendi'
                  order by s.istendi_at, s.id limit 1 for update skip locked)
  returning * into v_istek;
  if v_istek.id is null then
    return null;
  end if;
  return jsonb_build_object('istek_id', v_istek.id, 'il_slug', v_istek.il_slug,
    'il', (select l.il from public.il_listeleri l where l.il_slug = v_istek.il_slug),
    'odak', to_jsonb(v_istek.odak), 'odak_notu', v_istek.odak_notu);
end;
$$;
revoke execute on function public.icerik_il_arastirma_al() from public, anon, authenticated, service_role;

-- İlerleme: yalnız çalışan istek; adım geri gitmez. Döner güncellendi mi.
create function public.icerik_il_arastirma_ilerleme(p_istek uuid, p_adim smallint, p_sayac smallint default null,
  p_toplam smallint default null, p_aday smallint default null) returns boolean
language plpgsql volatile security invoker set search_path = ''
as $$
begin
  if p_adim is null or p_adim not between 1 and 6 then
    raise exception 'adım 1–6' using errcode = '22023';
  end if;
  update public.il_arastirma_istekleri i
     set adim = p_adim,
         adim_sayac = p_sayac,
         adim_toplam = p_toplam,
         aday_sayisi = coalesce(p_aday, i.aday_sayisi)
   where i.id = p_istek and i.durum = 'calisiyor' and i.adim <= p_adim;
  return found;
end;
$$;
revoke execute on function public.icerik_il_arastirma_ilerleme(uuid, smallint, smallint, smallint, smallint)
  from public, anon, authenticated, service_role;

-- Son adım: bitti (adım 6) ya da hata (kod). Yalnız çalışan istek. Döner güncellendi mi.
create function public.icerik_il_arastirma_bitir(p_istek uuid, p_durum text, p_hata text default null) returns boolean
language plpgsql volatile security invoker set search_path = ''
as $$
begin
  if p_durum is null or p_durum not in ('bitti', 'hata') then
    raise exception 'durum bitti ya da hata' using errcode = '22023';
  end if;
  update public.il_arastirma_istekleri i
     set durum = p_durum,
         bitti_at = now(),
         adim = case when p_durum = 'bitti' then 6 else i.adim end,
         adim_sayac = case when p_durum = 'bitti' then null else i.adim_sayac end,
         adim_toplam = case when p_durum = 'bitti' then null else i.adim_toplam end,
         hata = case when p_durum = 'hata' then coalesce(p_hata, 'bilinmiyor') end
   where i.id = p_istek and i.durum = 'calisiyor';
  return found;
end;
$$;
revoke execute on function public.icerik_il_arastirma_bitir(uuid, text, text) from public, anon, authenticated, service_role;
