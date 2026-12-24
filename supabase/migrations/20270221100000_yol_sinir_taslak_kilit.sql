-- #759 KK5–KK6 (#750 sonrası maliyet ve yetki küçükleri). Satır değiştirmez, silmez; yalnız fonksiyon ve kısıt.
--   - KK5a: route-legs `yol` işlemi (kalkış şehrinden seyahatin şehrine araç yolu) kendi küçük günlük sınırından geçer:
--     yeni sayaç kategorisi `yol` (sınırlar supabase/functions/_shared/sinir.ts'te). Kalkış serbest bir şehir olduğu için
--     (KalkisSecici, Autocomplete) `sehirler` listesiyle sınırlamak yerine ayrı sınır seçildi.
--   - KK5b: `harcama_kesinlestir` taslak satırını `for update` ile kilitleyerek okur. Gövdenin geri kalanı 20261228210000 ile aynı.
--   - KK6: `harcama_taslak_ekle` misafire (anonim oturum) kapalı. Gövdenin geri kalanı 20261231100000 ile aynı.

alter table public.places_gunluk_sayac drop constraint places_gunluk_sayac_kategori_check;
alter table public.places_gunluk_sayac add constraint places_gunluk_sayac_kategori_check
  check (kategori in ('details', 'photo', 'nearby', 'autocomplete', 'metin', 'link', 'rota', 'yol'));

create or replace function public.harcama_kesinlestir(p_id uuid, p_tl_kurus bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h public.harcamalar;
  kisiler uuid[];
begin
  if auth.uid() is null then
    raise exception 'harcama bulunamadı' using errcode = '42501';
  end if;
  -- #759 KK5: satır kilitlenir; eşzamanlı ikinci çağrı ilkini bekler, sonra taslağı kesin görür (22023).
  select * into h from public.harcamalar where id = p_id for update;
  if h.id is null or not public.is_member(h.trip_id) then
    raise exception 'harcama bulunamadı' using errcode = '42501';
  end if;
  if not h.taslak then
    raise exception 'harcama taslak değil' using errcode = '22023';
  end if;
  if auth.uid() is distinct from h.odeyen_id then
    raise exception 'taslağı yalnız sürücü kesinleştirir' using errcode = '42501';
  end if;
  if p_tl_kurus is null or p_tl_kurus <= 0 then
    raise exception 'tutar sıfırdan büyük olmalı' using errcode = '22023';
  end if;
  select array_agg(p.user_id) into kisiler from public.harcama_paylari p where p.harcama_id = p_id;

  perform set_config('gezi.taslak_kesinlestir', 'on', true);
  update public.harcamalar
  set tutar_kurus = p_tl_kurus, tl_kurus = p_tl_kurus, para_birimi = 'TRY', taslak = false, updated_at = now()
  where id = p_id;
  perform set_config('gezi.taslak_kesinlestir', 'off', true);

  insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus)
  select p_id, h.trip_id, e.user_id, e.pay_kurus from public.harcama_esit_paylar(p_tl_kurus, kisiler, h.odeyen_id) e
  on conflict (harcama_id, user_id) do update set pay_kurus = excluded.pay_kurus
    where public.harcama_paylari.pay_kurus <> excluded.pay_kurus;

  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam immediate;
  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam deferred;
end;
$$;
revoke execute on function public.harcama_kesinlestir(uuid, bigint) from public, anon;
grant execute on function public.harcama_kesinlestir(uuid, bigint) to authenticated;

create or replace function public.harcama_taslak_ekle(p_trip_id uuid, p_aciklama text, p_tl_kurus bigint, p_odeyen uuid, p_kisiler uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  kimlik uuid;
  kalkis text;
  varis text;
  cift uuid;
begin
  if auth.uid() is null or not public.is_member(p_trip_id) then
    raise exception 'seyahat bulunamadı' using errcode = '42501';
  end if;
  -- #759 KK6: misafir (anonim oturum) taslak açamaz.
  if public.is_anonymous() then
    raise exception 'misafir taslak ekleyemez' using errcode = '42501';
  end if;
  if p_tl_kurus is null or p_tl_kurus <= 0 then
    raise exception 'tutar sıfırdan büyük olmalı' using errcode = '22023';
  end if;
  if not public.seyahat_uyesi_mi(p_trip_id, p_odeyen) then
    raise exception 'sürücü seyahatte değil' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_kisiler), 0) = 0 then
    raise exception 'harcama en az bir kişiye bölünür' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_kisiler) x where x is null or not public.seyahat_uyesi_mi(p_trip_id, x)) then
    raise exception 'pay sahibi seyahatte değil' using errcode = '22023';
  end if;

  -- #788 KK2: "Yol · İstanbul → Eskişehir" → kalkış "İstanbul"; varış seyahatin şehri. Eşleşmezse bağ boş.
  kalkis := public.yol_sehir_anahtari((regexp_match(coalesce(p_aciklama, ''), '·\s*(.+?)\s*→'))[1]);
  select public.yol_sehir_anahtari(split_part(t.city_label, ',', 1)) into varis from public.trips t where t.id = p_trip_id;
  if kalkis is not null and varis is not null and kalkis <> varis then
    select c.id into cift from public.yol_ciftleri c
    where c.sehir_a = least(kalkis collate "C", varis collate "C") and c.sehir_b = greatest(kalkis collate "C", varis collate "C");
  end if;

  insert into public.harcamalar (trip_id, aciklama, tutar_kurus, para_birimi, tl_kurus, kategori, odeyen_id, olusturan, taslak,
                                 yol_cifti_id, tahmin_kurus)
  values (p_trip_id, left(trim(coalesce(p_aciklama, '')), 80), p_tl_kurus, 'TRY', p_tl_kurus, 'ulasim', p_odeyen, auth.uid(), true,
          cift, p_tl_kurus)
  returning id into kimlik;
  insert into public.harcama_paylari (harcama_id, trip_id, user_id, pay_kurus)
  select kimlik, p_trip_id, e.user_id, e.pay_kurus from public.harcama_esit_paylar(p_tl_kurus, p_kisiler, p_odeyen) e where e.pay_kurus > 0;

  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam immediate;
  set constraints public.harcamalar_toplam, public.harcama_paylari_toplam deferred;
  return kimlik;
end;
$$;
revoke execute on function public.harcama_taslak_ekle(uuid, text, bigint, uuid, uuid[]) from public, anon;
grant execute on function public.harcama_taslak_ekle(uuid, text, bigint, uuid, uuid[]) to authenticated;
