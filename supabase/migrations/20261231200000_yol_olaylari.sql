-- #795 ölçüm (#233): "Nasıl gidelim?" olayları ve ilk açılıştan plana süre.
--
-- KK2: `olaylar.tur` kısıtına `yol_acildi` (ekran açıldı), `yol_oy` (kartta oy), `yol_taslak` (harcama taslağı eklendi).
-- Kısıt yeniden kurulur; satır silinmez (20261231000000_ana_kur_ac_olayi.sql listesi + 3).
alter table public.olaylar drop constraint if exists olaylar_tur_check;
alter table public.olaylar add constraint olaylar_tur_check
  check (tur in ('gezi_goruntulendi', 'gezi_alindi', 'yer_eklendi', 'davet_paylasildi', 'davet_acildi', 'davet_katildi', 'sihirbaz_bitti', 'plan_kuruldu',
                 'ana_kart_acildi', 'ana_ara', 'planlamaya_devam', 'plan_hazir_davet', 'sekme_acildi', 'banner_acildi', 'raf_kart_acildi',
                 'paylasim_olustu', 'paylasim_acildi', 'paylasimdan_alindi', 'ana_kur_ac',
                 'yol_acildi', 'yol_oy', 'yol_taslak'));

-- KK3: `yol_*` meta'sı yalnız { tur: araba|tren|otobus|ucak, kisi: 1–12 tam sayı }; başka alan (ad, tutar, şehir, konum) yazılamaz.
-- meta istemciden gelir, kural veritabanında. Meta yoksa da reddedilir (kontrol NULL'da geçmesin diye coalesce).
-- Tabloda henüz `yol_*` satırı yok: kısıt doğrudan geçerli kurulur.
alter table public.olaylar add constraint olaylar_yol_meta_check
  check (tur not in ('yol_acildi', 'yol_oy', 'yol_taslak') or coalesce(
    case when jsonb_typeof(meta) = 'object' and jsonb_typeof(meta -> 'kisi') = 'number' and jsonb_typeof(meta -> 'tur') = 'string' then
      (meta - 'tur' - 'kisi') = '{}'::jsonb
      and meta ->> 'tur' in ('araba', 'tren', 'otobus', 'ucak')
      and (meta ->> 'kisi')::numeric between 1 and 12
      and (meta ->> 'kisi')::numeric % 1 = 0
    end, false));

-- KK4: BO Genel bakış huni satırları. Yalnız toplam; kişi ya da seyahat dönmez. Dönem `yonetim_paylasim_hunisi` ile aynı
-- (Bugün = Türkiye günü başından şimdiye, 7 / 30 gün = son N gün).
-- - ilk_acilis: kullanıcının ilk `plan_kuruldu` olayı (kullanıcı başına bir kez) dönemdeyse ve `meta.ilk_acilistan_sn` taşıyorsa
--   (istemci yalnız cihazdaki ilk plana yazar, KK1). n, ortanca sn, 3 dk (180 sn) altı sayısı; oranı panel hesaplar.
-- - yol: dönemdeki `yol_acildi` → `yol_oy` → `yol_taslak` olay sayıları.
create function public.yonetim_olcum_hunisi(p_gun integer default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'Europe/Istanbul';
  v_bugun date := (now() at time zone v_tz)::date;
  v_bas timestamptz := case when p_gun = 1 then v_bugun::timestamp at time zone v_tz else now() - make_interval(days => p_gun) end;
  sonuc jsonb;
begin
  if not public.is_admin() then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  if p_gun not in (1, 7, 30) then
    raise exception 'dönem 1, 7 ya da 30 gün' using errcode = '22023';
  end if;

  with
  ilk_plan as (
    select distinct on (o.user_id) o.created_at,
      case when jsonb_typeof(o.meta -> 'ilk_acilistan_sn') = 'number' then (o.meta ->> 'ilk_acilistan_sn')::numeric end as sn
    from public.olaylar o where o.tur = 'plan_kuruldu'
    order by o.user_id, o.created_at
  ),
  donem_ilk as (select sn from ilk_plan where created_at > v_bas and sn >= 0),
  yol as (select o.tur from public.olaylar o where o.tur in ('yol_acildi', 'yol_oy', 'yol_taslak') and o.created_at > v_bas)
  select jsonb_build_object(
    'donem', p_gun,
    'ilk_acilis', jsonb_build_object(
      'olay_var', exists (select 1 from public.olaylar o where o.tur = 'plan_kuruldu' and o.meta ? 'ilk_acilistan_sn'),
      'n', (select count(*) from donem_ilk),
      'medyan_sn', (select round(percentile_cont(0.5) within group (order by sn))::integer from donem_ilk),
      'alti', (select count(*) from donem_ilk where sn < 180)),
    'yol', jsonb_build_object(
      'olay_var', exists (select 1 from public.olaylar o where o.tur in ('yol_acildi', 'yol_oy', 'yol_taslak')),
      'acildi', (select count(*) from yol where tur = 'yol_acildi'),
      'oy', (select count(*) from yol where tur = 'yol_oy'),
      'taslak', (select count(*) from yol where tur = 'yol_taslak'))
  ) into sonuc;
  return sonuc;
end;
$$;
revoke execute on function public.yonetim_olcum_hunisi(integer) from public, anon;
grant execute on function public.yonetim_olcum_hunisi(integer) to authenticated;
comment on function public.yonetim_olcum_hunisi(integer) is
  'BO Genel bakış ölçüm satırları (#795): ilk açılıştan ilk plana (n, ortanca sn, 3 dk altı) ve yol açıldı → oy → taslak sayıları; yalnız toplam, yalnız yönetici.';
