-- #869 Çanta v28 (UX önerileri kanvası r39 `Canta_v28_Benim` · `Canta_v28_HizliEkle`, not `nProf28`):
-- - KK9 / KK5: addan kategori tahmini bulunamayınca "Diğer" — öntanımlı kategorilere `diger` eklenir (yalnız genişler; var olan
--   satırların hepsi yeni listede de geçerli). Adı uygulamada (tr.json).
-- - KK8 "↗ Ortak": kişisel maddem tek işlemde ortak listeye geçer, getiren = ben (canta_ortaga_gec). Ad ve öntanımlı kategori
--   korunur; özel kategori (adı başkasına görünmesin) "Diğer" olur. "Çantada" işareti korunur: getiren aynı kişi, eşya zaten çantasında.
--   canta_baskasina_ver kendine vermeyi reddeder (22023); bu ayrı fonksiyon yalnız kendine geçirir. "Geri al" istemcide: işlem
--   bant kapanınca çağrılır (5 sn), Geri al'da hiç çağrılmaz.
--
-- Bekçi (scripts/veri-silen.mjs): migration sırasında hiçbir satır silinmez ya da güncellenmez. `delete from` yalnız fonksiyon
-- gövdesinde; bu dosya fonksiyonu çağırmaz. Google ya da AI isteği yok.

create or replace function public.canta_kategorileri()
returns text[]
language sql immutable set search_path = ''
as $$
  select array['kisisel_bakim', 'kiyafet', 'belgeler', 'elektronik', 'saglik', 'bebek', 'cocuk', 'plaj', 'kamp_ekipmani', 'yiyecek', 'diger']::text[];
$$;

-- Çağıranın yetkisiyle (RLS ve korumalar geçerli): yalnız kendi kişisel maddem; ortak satır benim adıma eklenir (canta_maddeleri_guard
-- getirenin üye olduğunu ve "çantada"yı yalnız getirenin koyduğunu denetler). Dönen: yeni ortak maddenin kimliği.
create function public.canta_ortaga_gec(p_madde uuid)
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
  values (m.trip_id, 'ortak', m.ad, coalesce(m.kategori, 'diger'), ben, m.cantada)
  returning id into yeni;
  delete from public.canta_maddeleri where id = m.id;
  return yeni;
end;
$$;

revoke execute on function public.canta_ortaga_gec(uuid) from public, anon;
grant execute on function public.canta_ortaga_gec(uuid) to authenticated;
