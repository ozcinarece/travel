-- #800 Çanta v20 Parça 2 (UX önerileri kanvası r37 `Canta_v20_Ortak` · `Canta_v20_KimGetirecek`, not `nCanta20`): ortak liste,
-- başkasına ver ve ayrılan üyenin çanta maddeleri. Şema (kapsam, getiren_id, "çantada"yı yalnız getiren koyar) Parça 1'de
-- (20270101000000_canta.sql); burada yalnız iki fonksiyon ve bir tetikleyici var.
--
-- - KK9 "Başkasına ver": kişisel madde o kişi adına ortak listeye geçer. Yeni ortak satır + kişisel satırın silinmesi tek
--   işlemde (canta_baskasina_ver). Ortak maddenin devri doğrudan getiren_id güncellemesiyle olur (Parça 1 politikaları).
-- - KK+P2a: üye geziden ayrılınca ya da çıkarılınca o gezideki kişisel çanta maddeleri silinir (görünmeyen ve silinemeyen
--   kişisel veri kalmaz).
-- - KK+P2b: ayrılan üyenin üstlendiği ortak maddelerde getiren boşalır, madde "Üstlenilmedi"ye döner (koruma "çantada"yı da
--   kaldırır).
-- - KK10: canta_maddeleri'ne log_change bağlı değil; ortak listeye ekleme ve atama sohbete ve "Son değişiklikler"e düşmez.
-- - Ortak liste canlı: canta_maddeleri Realtime yayınına girer. postgres_changes RLS'e uyar: ekleme ve güncelleme yalnız satırı
--   görebilene gider (kişisel madde yalnız sahibine); silmede yalnız birincil anahtar gider (replica identity varsayılan), metin
--   gitmez. Uygulama olayda yalnız sorguyu yeniler.
--
-- Bekçi (scripts/veri-silen.mjs): migration sırasında hiçbir satır silinmez ya da güncellenmez. `delete from` ve `update`
-- yalnız fonksiyon gövdelerinde; bu dosya ne bu fonksiyonları çağırır ne de members'a yazar. Google ya da AI isteği yok.

-- KK9: kişisel maddemi gezinin bir üyesine ver. Madde ortak listeye o kişi adına geçer (ad ve öntanımlı kategori korunur; özel
-- kategori başkasına görünmesin diye boşalır; "çantada" işareti kalkar: yeni getiren henüz çantasına koymadı). Kişisel satır
-- silinir. Çağıranın yetkisiyle çalışır (RLS ve korumalar geçerli). Dönen: yeni ortak maddenin kimliği.
create function public.canta_baskasina_ver(p_madde uuid, p_getiren uuid)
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
  if p_getiren is null or p_getiren = ben then
    raise exception 'başka bir üye seçilmeli' using errcode = '22023';
  end if;
  select * into m from public.canta_maddeleri
   where id = p_madde and kapsam = 'kisisel' and sahip_id = ben
   for update;
  if not found then
    raise exception 'madde bulunamadı' using errcode = 'P0002';
  end if;
  insert into public.canta_maddeleri (trip_id, kapsam, ad, kategori, getiren_id)
  values (m.trip_id, 'ortak', m.ad, m.kategori, p_getiren)
  returning id into yeni;
  delete from public.canta_maddeleri where id = m.id;
  return yeni;
end;
$$;

revoke execute on function public.canta_baskasina_ver(uuid, uuid) from public, anon;
grant execute on function public.canta_baskasina_ver(uuid, uuid) to authenticated;

-- KK+P2a ve KK+P2b: üyelik silinince (ayrılma, çıkarılma, seyahatin silinmesi) o gezideki kişisel maddeleri silinir, üstlendiği
-- ortak maddelerin getireni boşalır. Ayrılan kişi artık üye olmadığı için RLS dışında çalışır (security definer). Seyahat
-- silinirken maddeler zaten zincirle gider; satır kalmadıysa iki ifade de bir şey yapmaz.
create function public.canta_uye_cikti()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.canta_maddeleri
   where trip_id = old.trip_id and kapsam = 'kisisel' and sahip_id = old.user_id;
  update public.canta_maddeleri set getiren_id = null
   where trip_id = old.trip_id and kapsam = 'ortak' and getiren_id = old.user_id;
  return old;
end;
$$;

create trigger canta_uye_cikti after delete on public.members
  for each row execute function public.canta_uye_cikti();

revoke execute on function public.canta_uye_cikti() from public, anon, authenticated;

-- Ortak liste canlı (öz-inceleme 1): "Ben getiririm" çakışmasında diğer üyenin ekranı da hemen yenilenir.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.canta_maddeleri;
  end if;
end;
$$;

comment on function public.canta_baskasina_ver(uuid, uuid) is
  'Başkasına ver (#800 KK9): kişisel madde, seçilen üye adına ortak listeye geçer; kişisel satır silinir (tek işlem).';
comment on function public.canta_uye_cikti() is
  'Üye çıkınca (#800 KK+P2a, KK+P2b): o gezideki kişisel çanta maddeleri silinir, üstlendiği ortak maddelerin getireni boşalır.';
comment on table public.canta_maddeleri is
  'Gezi çantası (#800): kişisel madde yalnız sahibine, ortak madde üyelere görünür. log_change yok (sohbete düşmez); Realtime var (RLS''e uyar, kişisel madde olayı yalnız sahibine).';
