-- #1614 KK5 (Bavul v55, Ece 22 Aralık): "Ortak listeye taşı" eşyayı ortak listeye BOŞTA (getiren_id = null) taşır; önceden
-- getiren = ben yazılıyordu (#869 KK8). Getiren boş olduğundan "bavulda" işareti de taşınmaz (getirenin işareti; boşta eşyada
-- anlamı yok). Yalnız fonksiyon yeniden tanımlanır: mevcut satırlara dokunulmaz, yetki aynı (çağıranın yetkisiyle, yalnız kendi
-- kişisel maddem; canta_maddeleri_guard ve RLS geçerli).
create or replace function public.canta_ortaga_gec(p_madde uuid)
returns uuid
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  ben uuid := auth.uid();
  m public.canta_maddeleri;
  yeni uuid;
begin
  if ben is null then
    raise exception 'oturum gerekli' using errcode = '42501';
  end if;
  select * into m from public.canta_maddeleri
   where id = p_madde and kapsam = 'kisisel' and sahip_id = ben
   for update;
  if not found then
    raise exception 'madde bulunamadı' using errcode = 'P0002';
  end if;
  insert into public.canta_maddeleri (trip_id, kapsam, ad, kategori, getiren_id, cantada)
  values (m.trip_id, 'ortak', m.ad, coalesce(m.kategori, 'diger'), null, false)
  returning id into yeni;
  delete from public.canta_maddeleri where id = m.id;
  return yeni;
end;
$$;

revoke execute on function public.canta_ortaga_gec(uuid) from public, anon;
grant execute on function public.canta_ortaga_gec(uuid) to authenticated;
