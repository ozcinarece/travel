-- #1331 (#1318 takibi): onaylı yer fotoğrafını kaldırma, aday kovasının temizliği ve hattın tek aday hatasında sürmesi.
-- Veri silen ifade yok (scripts/veri-silen.mjs): DB satırı silinmez. Kova dosyaları istemcide (BO, admin) ya da hatta
-- (service_role) Storage API'siyle silinir; burada yalnız admin'e `kapak-aday` kovasının `yer/` altında silme izni verilir.

-- KK3: reddedilen (ya da onaylanıp `icerik`e kopyalanmış) adayların özel kovadaki dosyaları BO'dan silinir. Yalnız admin,
-- yalnız yer fotoğrafı adayları (`yer/<il>/…`); kapak önerilerinin dosyalarına (gezi/, sehir/) dokunulamaz.
create policy kapak_aday_admin_yer_sil on storage.objects for delete to authenticated
  using (bucket_id = 'kapak-aday' and name like 'yer/%' and (select public.is_admin()));

-- KK2 "Kaldır": onaylı fotoğraf ve atıf öneri satırından çıkar; onaylanmış aday `reddedildi` olur (dosyası `bilinen`de kalır,
-- bir daha önerilmez). Yer bir sonraki `yer-foto-oneri` koşusunda yeni aday alabilir. Döner: kaldırılan adres (istemci
-- herkese açık `icerik` kovasındaki kopyayı bununla siler); kopya başka bir yerde de onaylıysa null. security invoker: yazma admin RLS'iyle; ayrıca açık denetim.
create function public.yer_foto_kaldir(p_oneri_id uuid) returns text
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_url text;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select o.foto_url into v_url from public.il_oneriler o where o.id = p_oneri_id for update;
  if v_url is null then
    raise exception 'onaylı fotoğraf bulunamadı' using errcode = 'P0002';
  end if;
  update public.il_oneriler o set foto_url = null, foto_atif = null where o.id = p_oneri_id;
  update public.yer_foto_onerileri y set durum = 'reddedildi' where y.oneri_id = p_oneri_id and y.durum = 'onaylandi';
  -- Aynı Commons dosyası yakın iki yerde onaylanmış olabilir (yol il + dosyadan türer): kopya başka yerde kullanılıyorsa
  -- null döner, istemci dosyayı silmez.
  if exists (select 1 from public.il_oneriler o where o.foto_url = v_url) then
    return null;
  end if;
  return v_url;
end;
$$;
revoke execute on function public.yer_foto_kaldir(uuid) from public, anon;
grant execute on function public.yer_foto_kaldir(uuid) to authenticated;

-- KK5: tek adayın kısıt hatası bütün koşuyu geri almaz; o aday atlanır, sayısı `hatali` olarak döner (hat loga yazar).
-- Gövde #1318'deki tanımın aynısı; yalnız ekleme kendi alt bloğunda.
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
    if nullif(v_yer ->> 'osm', '') is not null then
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
