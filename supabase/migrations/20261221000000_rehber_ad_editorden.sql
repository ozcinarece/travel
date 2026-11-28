-- #664 (#658 incelemesi): rehber yayınında yeni yerin adı (`yerler.ad`) yalnız editörün yazdığı metinden (PRD §7). Google'a
-- yeni istek yok.
--
-- Bu dosya YALNIZ TANIM: var olan satırlara dokunmaz (`create or replace function`, yeni fonksiyon). Google adıyla açılmış
-- var olan yerlerin sayısı `scripts/rehber-ad-kuru.sql` ile alınır; değiştirmek ayrı karar (KK4).
--
-- KK1: `rehber_yayinla` yeni yerin adını yalnız satır içi bağlantı metninden (`[ad](mekan:id)`) alır. `p_adlar` (editörün bu
--   oturumda seçtiği mekanın Google `displayName`'i) artık okunmaz; imza aynı kalır (eski BO üç argümanla çağırabilir).
--   Kart (`::mekan[id]`) metin taşımaz: aynı mekan yazının bir yerinde adlı bağlantı olarak da geçmiyorsa yer açılmaz.
-- KK3: `rehber_adsiz_mekan_sayisi` yayından sonra adı olmadığı için yer olarak açılmayan mekan sayısını verir (BO yayın sonucu
--   mesajı). Ayrı fonksiyon: `rehber_yayinla`'nın dönüş tipi değişirse eski BO bozulurdu, tip değiştirmek de `drop` isterdi.

-- ---------------------------------------------------------------- KK1 (20261219000000 sürümü; ad yalnız bağlantı metninden)
create or replace function public.rehber_yayinla(p_sehir uuid, p_beklenen timestamptz, p_adlar jsonb default '{}'::jsonb) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  v_taslak public.sehir_rehberi_taslak;
  b record;
  v_md text;
  v_satir integer;
  v_mekanlar jsonb;
  v_acilan integer := 0;
begin
  -- #664 KK1: `p_adlar` geriye uyum için imzada; okunmaz.
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select * into v_taslak from public.sehir_rehberi_taslak where sehir_id = p_sehir for update;
  if v_taslak.sehir_id is null then
    raise exception 'taslak yok' using errcode = 'P0002';
  end if;
  if p_beklenen is distinct from v_taslak.updated_at then
    raise exception 'taslak değişti' using errcode = '40001';
  end if;
  -- Eski biçimdeki öğe (ad, damgasız koordinat) yayında da yeni kuralla okunur; öğedeki ad atılır.
  v_taslak.bilinen := public.bilinen_temizle(v_taslak.bilinen, null);
  set constraints public.sehir_rehberi_sira_tekil deferred;

  delete from public.icerik_mekanlari m
    where m.sahip_tur = 'rehber'
      and m.sahip_id in (select r.id from public.sehir_rehberi r where r.sehir_id = p_sehir)
      and m.sahip_id::text not in (select e ->> 'id' from jsonb_array_elements(v_taslak.bolumler) e);
  delete from public.sehir_rehberi r
    where r.sehir_id = p_sehir and r.id::text not in (select e ->> 'id' from jsonb_array_elements(v_taslak.bolumler) e);

  for b in select e, i from jsonb_array_elements(v_taslak.bolumler) with ordinality as x(e, i) loop
    v_md := '# ' || regexp_replace(trim(b.e ->> 'baslik'), '\s*\n\s*', ' ', 'g')
      || case when nullif(trim(coalesce(b.e ->> 'govde', '')), '') is null then '' else E'\n\n' || trim(b.e ->> 'govde') end;
    insert into public.sehir_rehberi (id, sehir_id, bolum, baslik, ozet, yazi_md, sira, gizli)
      values ((b.e ->> 'id')::uuid, p_sehir, nullif(b.e ->> 'bolum', ''), trim(b.e ->> 'baslik'), nullif(trim(coalesce(b.e ->> 'ozet', '')), ''),
              v_md, b.i::integer, coalesce((b.e ->> 'gizli')::boolean, false))
    on conflict (id) do update
      set bolum = excluded.bolum, baslik = excluded.baslik, ozet = excluded.ozet, yazi_md = excluded.yazi_md,
          sira = excluded.sira, gizli = excluded.gizli
      where public.sehir_rehberi.sehir_id = p_sehir;
    get diagnostics v_satir = row_count;
    if v_satir = 0 then
      raise exception 'bölüm başka şehrin: %', b.e ->> 'id' using errcode = '42501';
    end if;

    -- Yazıdaki mekanlar (satır içi `[ad](mekan:id)` ve satır başında `::mekan[id]`); bilinen öğeden kategori, konum ve damgası.
    -- #664 KK1: ad yalnız bağlantı metni (kartta yok: kart yer açmaz, `rehber_adsiz_mekan_sayisi` sayar).
    select coalesce(jsonb_agg(
      jsonb_build_object('place_id', p.place_id, 'bicim', p.bicim)
        || case when v_taslak.bilinen ? p.place_id
             then (v_taslak.bilinen -> p.place_id) || jsonb_build_object('ad', nullif(p.ad, ''))
             else '{}'::jsonb end
      order by p.sira), '[]'::jsonb)
    into v_mekanlar
    from (
      select k.sira,
        coalesce(k.m[2], k.m[3]) as place_id,
        case when k.m[3] is not null then 'kart' else 'satir' end as bicim,
        trim(k.m[1]) as ad
      from regexp_matches(v_md, '\[([^\]]+)\]\(mekan:([A-Za-z0-9_-]{10,255})\)|^::mekan\[([A-Za-z0-9_-]{10,255})\][ \t]*$', 'gn')
        with ordinality as k(m, sira)
    ) p;
    v_acilan := v_acilan + public.icerik_mekanlari_yaz('rehber', (b.e ->> 'id')::uuid, v_mekanlar);
  end loop;

  -- Yayın damgası taslağınkinden önce olamaz ("Taslak değişiklik var" = updated_at > yayinlandi_at).
  update public.sehir_rehberi_taslak set yayinlandi_at = greatest(now(), updated_at) where sehir_id = p_sehir;
  insert into public.sehir_rehberi_surum (sehir_id, bolumler, neden) values (p_sehir, v_taslak.bolumler, 'yayin');
  delete from public.sehir_rehberi_surum
    where sehir_id = p_sehir
      and id not in (select id from public.sehir_rehberi_surum where sehir_id = p_sehir order by created_at desc, id desc limit 20);
  return v_acilan;
end;
$$;
revoke execute on function public.rehber_yayinla(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.rehber_yayinla(uuid, timestamptz, jsonb) to authenticated;

-- ---------------------------------------------------------------- KK3: adsız mekan sayısı
-- Şehrin yayındaki rehber bölümlerinde (gizliler de; yayın hepsini işler) geçen, taslağın bildiği (yayın onu yer olarak
-- açabilirdi) ama `yerler`'de olmayan tekil mekan sayısı: yayında adı olmadığı için açılmayanlar (kart, ya da boş bağlantı
-- metni). Yalnız sayı döner (ad, place_id yok). Yalnız admin; okuma RLS ile (security invoker).
create function public.rehber_adsiz_mekan_sayisi(p_sehir uuid) returns integer
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  return (
    select count(distinct coalesce(k.m[2], k.m[3]))::integer
    from public.sehir_rehberi r
    cross join lateral regexp_matches(r.yazi_md, '\[([^\]]+)\]\(mekan:([A-Za-z0-9_-]{10,255})\)|^::mekan\[([A-Za-z0-9_-]{10,255})\][ \t]*$', 'gn') as k(m)
    join public.sehir_rehberi_taslak t on t.sehir_id = r.sehir_id
    where r.sehir_id = p_sehir
      and jsonb_typeof(t.bilinen -> coalesce(k.m[2], k.m[3])) = 'object'
      and not exists (select 1 from public.yerler y where y.place_id = coalesce(k.m[2], k.m[3]))
  );
end;
$$;
revoke execute on function public.rehber_adsiz_mekan_sayisi(uuid) from public, anon;
grant execute on function public.rehber_adsiz_mekan_sayisi(uuid) to authenticated;
