-- #803: hazır gezi paylaş linki (`/r/h/{slug}`). Satır silinmez; Google'a istek yok.
--
-- KK9: `olaylar.tur` kısıtına `hazir_paylasim_acildi` (girişli açılış; hedef_id = gezi). Kısıt yeniden kurulur; satır
-- silinmez (20261231200000_yol_olaylari.sql listesi + 1). `olaylar_yol_meta_check` değişmez.
alter table public.olaylar drop constraint if exists olaylar_tur_check;
alter table public.olaylar add constraint olaylar_tur_check
  check (tur in ('gezi_goruntulendi', 'gezi_alindi', 'yer_eklendi', 'davet_paylasildi', 'davet_acildi', 'davet_katildi', 'sihirbaz_bitti', 'plan_kuruldu',
                 'ana_kart_acildi', 'ana_ara', 'planlamaya_devam', 'plan_hazir_davet', 'sekme_acildi', 'banner_acildi', 'raf_kart_acildi',
                 'paylasim_olustu', 'paylasim_acildi', 'paylasimdan_alindi', 'ana_kur_ac',
                 'yol_acildi', 'yol_oy', 'yol_taslak',
                 'hazir_paylasim_acildi'));

-- KK4 (maliyet): girişsiz alıcı ekranında "Haritada gör" hazır gezi başına günde en çok 200 Maps JS yüklemesi; paylaşılan
-- gezinin kuralıyla aynı (`paylasim_harita_izni`, 20261207000000_gezi_paylasim.sql). Sayaç yalnız bu fonksiyonla yazılır;
-- istemci tabloyu okuyamaz, yazamaz.
create table public.hazir_harita_sayaci (
  gezi_id uuid primary key references public.geziler (id) on delete cascade,
  gun date not null default current_date,
  sayi integer not null default 0 check (sayi >= 0)
);
alter table public.hazir_harita_sayaci enable row level security;
revoke all on public.hazir_harita_sayaci from public, anon, authenticated;

-- Yayındaki hazır gezide (RLS'teki `gezi_yayinda` kuralı) günün 200. yüklemesine kadar true; yayında olmayan, bilinmeyen
-- slug ya da sınır dolmuşsa false (istemci gri "Harita şu an açılamıyor" satırını gösterir).
create function public.hazir_harita_izni(p_slug text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_gezi uuid;
  n integer;
begin
  select g.id into v_gezi from public.geziler g where g.slug = p_slug and public.gezi_yayinda(g.id);
  if v_gezi is null then
    return false;
  end if;
  insert into public.hazir_harita_sayaci as h (gezi_id, gun, sayi) values (v_gezi, current_date, 1)
  on conflict (gezi_id) do update
    set sayi = case when h.gun = current_date then h.sayi + 1 else 1 end,
        gun = current_date
    where not (h.gun = current_date and h.sayi >= 200)
  returning h.sayi into n;
  return n is not null;
end;
$$;
revoke execute on function public.hazir_harita_izni(text) from public;
grant execute on function public.hazir_harita_izni(text) to anon, authenticated;
comment on function public.hazir_harita_izni(text) is
  'Hazır gezi paylaş linki (#803): girişsiz alıcı ekranında "Haritada gör" izni; yayındaki gezi başına günde 200 yükleme.';
