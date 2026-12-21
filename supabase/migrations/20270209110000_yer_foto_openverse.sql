-- #1574 B2c: yer fotoğrafı adaylarına ikinci kaynak Openverse (scripts/icerik/openverse.mjs). İlk sürümde yalnız Openverse'ün
-- Flickr fotoğrafları: dosya Flickr'ın açık sunucusunda (live|farmN.staticflickr.com), kaynak sayfası flickr.com'daki
-- fotoğraf sayfası. Lisans beyaz listesi Commons'unkinin alt kümesi (CC0, CC BY [sürüm], CC BY-SA [sürüm]; Flickr'da PD
-- beyanı lisans incelemesinden geçmediği için yok); NC/ND burada da reddedilir. Onay mantığı (#1318 `yer_foto_onayla`) değişmez: atıfın `kaynak_url`'i adayın `sayfa_url`'i olur, bu yüzden
-- `il_oneriler.foto_atif` kuralı flickr.com fotoğraf sayfasını da kabul eder. Google adresi hiçbir alanda kabul edilmez.
-- Çok sütunlu kısıtların adları Postgres'in verdiği adlar (`_check`, `_check1`, `_check2`; 20270201100000'deki sırayla);
-- yerlerine okunur adlı kısıtlar gelir.
-- Veri silen ya da var olan satırı değiştiren ifade yok: yalnız kısıtlar genişler (eski satırların hepsi yeni kurala uyar).

alter table public.yer_foto_onerileri drop constraint yer_foto_onerileri_kaynak_check;
alter table public.yer_foto_onerileri add constraint yer_foto_onerileri_kaynak_check
  check (kaynak in ('commons', 'pexels', 'openverse'));

alter table public.yer_foto_onerileri drop constraint yer_foto_onerileri_check;
alter table public.yer_foto_onerileri add constraint yer_foto_onerileri_kaynak_url_check
  check (char_length(kaynak_url) <= 500 and (
    (kaynak = 'commons' and kaynak_url ~ '^https://upload\.wikimedia\.org/')
    or (kaynak = 'pexels' and kaynak_url ~ '^https://images\.pexels\.com/photos/')
    or (kaynak = 'openverse'
        and kaynak_url ~ '^https://(live|farm[0-9]{1,2})\.staticflickr\.com/[0-9]+/[0-9]+_[0-9a-f]+(_[a-z0-9])?\.(jpe?g|png)$')));

-- Openverse: dosya ve sayfa aynı Flickr fotoğraf numarasını taşır.
alter table public.yer_foto_onerileri drop constraint yer_foto_onerileri_check1;
alter table public.yer_foto_onerileri add constraint yer_foto_onerileri_sayfa_url_check
  check (char_length(sayfa_url) <= 500 and (
    (kaynak = 'commons' and sayfa_url ~ '^https://commons\.wikimedia\.org/wiki/File:')
    or (kaynak = 'pexels' and sayfa_url ~ '^https://www\.pexels\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?photo/')
    or (kaynak = 'openverse'
        and sayfa_url ~ '^https://www\.flickr\.com/photos/[A-Za-z0-9@_-]{1,80}/[0-9]+/?$'
        and substring(sayfa_url from '^https://www\.flickr\.com/photos/[^/]+/([0-9]+)')
          = substring(kaynak_url from '^https://[a-z0-9]+\.staticflickr\.com/[0-9]+/([0-9]+)_'))));

alter table public.yer_foto_onerileri drop constraint yer_foto_onerileri_check2;
alter table public.yer_foto_onerileri add constraint yer_foto_onerileri_lisans_check
  check (
    (kaynak = 'commons' and lisans ~ '^(CC0|PD|CC BY(-SA)?( [1-4]\.[05])?)$')
    -- Openverse/Flickr'da PD (`pdm`) yok: Flickr'ın "No known copyright restrictions" beyanını da kapsar.
    or (kaynak = 'openverse' and lisans ~ '^(CC0|CC BY(-SA)?( [1-4]\.[05])?)$')
    or (kaynak = 'pexels' and lisans = 'Pexels'));

alter table public.il_oneriler drop constraint il_oneriler_foto_atif_check;
alter table public.il_oneriler add constraint il_oneriler_foto_atif_check
  check (foto_atif is null or (jsonb_typeof(foto_atif) = 'object'
    and char_length(btrim(foto_atif ->> 'yazar')) between 1 and 200
    and char_length(btrim(foto_atif ->> 'lisans')) between 1 and 60
    and (foto_atif ->> 'kaynak_url') ~ '^https://(commons\.wikimedia\.org/wiki/File:|www\.pexels\.com/|www\.flickr\.com/photos/)'));

comment on table public.yer_foto_onerileri is
  '#1318: il önerilerinin fotoğraf adayları (Commons; #1574 B2c: Openverse/Flickr). Dosya özel kapak-aday kovasında; onaylanınca icerik kovasına kopyalanır. Yalnız admin.';
