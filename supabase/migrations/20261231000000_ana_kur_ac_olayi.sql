-- #753 KK3: ana sayfadaki "Nereye gitmek istersin?" kutusu artık Kur'u açar; olay `ana_kur_ac`. `ana_ara` istemciden kalktı,
-- ama eski satırlar dursun diye listede kalır. Kısıt yeniden kurulur; satır silinmez (20261207000000_gezi_paylasim.sql listesi + 1).
alter table public.olaylar drop constraint if exists olaylar_tur_check;
alter table public.olaylar add constraint olaylar_tur_check
  check (tur in ('gezi_goruntulendi', 'gezi_alindi', 'yer_eklendi', 'davet_paylasildi', 'davet_acildi', 'davet_katildi', 'sihirbaz_bitti', 'plan_kuruldu',
                 'ana_kart_acildi', 'ana_ara', 'planlamaya_devam', 'plan_hazir_davet', 'sekme_acildi', 'banner_acildi', 'raf_kart_acildi',
                 'paylasim_olustu', 'paylasim_acildi', 'paylasimdan_alindi', 'ana_kur_ac'));
