-- #788 (#738 B "gerçek tutarla öğrenme" için veri): yol taslağı kesinleşince ilk tahmin ve şehir çifti kaybolmasın.
-- Veri silme yok: `harcamalar`a iki boş bırakılabilir sütun eklenir (var olan satırlar boş kalır), fonksiyonlar aynı imzayla
-- yeniden tanımlanır, BO için bir okuma fonksiyonu eklenir. Google verisi yok, yeni dış istek yok.
--
-- KK1 · `yol_cifti_id` (`yol_ciftleri.id`, çift silinince boşalır) ve `tahmin_kurus` (taslak eklenirkenki tutar, ₺ kuruş).
-- KK2 · İkisini yalnız `harcama_taslak_ekle` yazar. İmza değişmez (yayındaki uygulama aynı çağrıyı yapar): varış şehri
--   seyahatin şehrinden (`trips.city_label`, "Eskişehir, Türkiye" → "Eskişehir"; uygulamadaki `sehirAdi`), kalkış şehri
--   uygulamanın yazdığı açıklamadan ("Yol · {kalkis} → {varis}", tr.json `yol.taslak.aciklama`) okunur; çift yönsüz
--   aranır (`yol_sehir_anahtari`, uygulamadaki `ciftBul` ile aynı). Bulunamazsa `yol_cifti_id` boş, taslak yine eklenir.
-- KK3 · `harcama_kesinlestir` değişmez (yalnız tutar_kurus, tl_kurus, para_birimi, taslak, updated_at); bu iki sütuna
--   dokunmaz. Koruma tetikleyicisi istemcinin ve başka yolların bu sütunları değiştirmesini de durdurur.
-- KK4–KK5 · BO › Yol fiyatları: `yol_cifti_istatistikleri()` yalnız yöneticiye (is_admin) çift başına kesinleşen sayısı,
--   ortanca gerçek tutar ve ortanca sapma (|gerçek − tahmin| / gerçek, %). Yalnız toplam; kişi ya da seyahat dönmez.
--   N < 3 ise ortancalar boş döner. Sütunlar `harcamalar`ın mevcut RLS'iyle korunur (üye okur).

alter table public.harcamalar
  add column yol_cifti_id uuid references public.yol_ciftleri (id) on delete set null,
  add column tahmin_kurus bigint check (tahmin_kurus > 0);

-- Çift silinirken (on delete set null) ve BO sayımında.
create index harcamalar_yol_cifti on public.harcamalar (yol_cifti_id) where yol_cifti_id is not null;

-- ---------------------------------------------------------------- koruma

-- Gövde 20261228210000_harcama_taslagi.sql ile aynı; #788 ekleri:
--   - İstemci `yol_cifti_id` / `tahmin_kurus` yazamaz (ekleme ve güncelleme); yalnız harcama_taslak_ekle (tanımlayıcı yetki).
--   - Oturumlu hiçbir çağrı (tanımlayıcı yetkili fonksiyonlar dahil) bu iki alanı sonradan değiştiremez; tek istisna çift
--     silinince yabancı anahtarın `yol_cifti_id`'yi boşaltması (taslakta da geçer; BO çift silebilsin). Oturumsuz çağrı
--     (service_role, migration) eskisi gibi denetlenmez.
--   - Silinmiş harcamanın geri alınmasında (degisikligi_geri_al) çift o arada silinmişse bağ boş döner.
create or replace function public.harcamalar_taslak_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.taslak and current_user in ('authenticated', 'anon') then
      raise exception 'taslak yalnız harcama_taslak_ekle ile eklenir' using errcode = '42501';
    end if;
    if (new.yol_cifti_id is not null or new.tahmin_kurus is not null) and current_user in ('authenticated', 'anon') then
      raise exception 'yol tahmini yalnız harcama_taslak_ekle ile yazılır' using errcode = '42501';
    end if;
    if new.yol_cifti_id is not null and not exists (select 1 from public.yol_ciftleri c where c.id = new.yol_cifti_id) then
      new.yol_cifti_id := null;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.taslak and auth.uid() is not null
       and auth.uid() is distinct from old.olusturan and auth.uid() is distinct from old.odeyen_id
       and exists (select 1 from public.trips t where t.id = old.trip_id) then
      raise exception 'taslağı yalnız sürücü ya da ekleyen siler' using errcode = '42501';
    end if;
    return old;
  end if;

  if auth.uid() is null then
    return new;
  end if;
  -- Bağ yalnız çift silinince boşalır (yabancı anahtar); elle boşaltmak da değiştirmek sayılır.
  if new.tahmin_kurus is distinct from old.tahmin_kurus
     or (new.yol_cifti_id is distinct from old.yol_cifti_id
         and (new.yol_cifti_id is not null or exists (select 1 from public.yol_ciftleri c where c.id = old.yol_cifti_id))) then
    raise exception 'yol tahmini değiştirilemez' using errcode = '42501';
  end if;
  if not old.taslak then
    if new.taslak then
      raise exception 'harcama taslağa çevrilemez' using errcode = '42501';
    end if;
    return new;
  end if;
  if coalesce(current_setting('gezi.taslak_kesinlestir', true), '') = 'on' then
    return new;
  end if;
  if (to_jsonb(new) - array['stop_id', 'olusturan', 'yol_cifti_id', 'updated_at'])
       = (to_jsonb(old) - array['stop_id', 'olusturan', 'yol_cifti_id', 'updated_at'])
     and (new.stop_id is null or new.stop_id = old.stop_id)
     and (new.olusturan is null or new.olusturan = old.olusturan)
     and (new.yol_cifti_id is null or new.yol_cifti_id = old.yol_cifti_id) then
    return new;
  end if;
  raise exception 'taslak düzenlenemez; yalnız sürücü kesinleştirir' using errcode = '42501';
end;
$$;
revoke execute on function public.harcamalar_taslak_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------- KK2: taslak

-- Gövde 20261228210000 ile aynı; yalnız şehir çifti bulunur ve iki sütun yazılır.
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

-- KK3: harcama_kesinlestir (20261228210000) değişmez; güncellemesi bu iki sütunu içermez.

-- ---------------------------------------------------------------- KK4–KK5: BO sayıları

-- Yalnız yönetici. Çift başına toplam: kesinleşen yol harcaması sayısı, ortanca gerçek tutar (₺ kuruş) ve ortanca sapma
-- (|gerçek − tahmin| / gerçek, yüzde, tamsayı). N < 3 ise ortancalar boş (BO "—" gösterir). Kişi ya da seyahat dönmez.
create function public.yol_cifti_istatistikleri()
returns table (yol_cifti_id uuid, kesinlesen integer, ortanca_gercek_kurus bigint, ortanca_sapma_yuzde integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  return query
  select s.cift, s.n,
         case when s.n >= 3 then s.gercek end,
         case when s.n >= 3 then s.sapma end
  from (
    select h.yol_cifti_id as cift,
           count(*)::integer as n,
           round(percentile_cont(0.5) within group (order by h.tl_kurus))::bigint as gercek,
           round(percentile_cont(0.5) within group (order by abs(h.tl_kurus - h.tahmin_kurus)::double precision / h.tl_kurus) * 100)::integer as sapma
    from public.harcamalar h
    where not h.taslak and h.kategori = 'ulasim' and h.yol_cifti_id is not null and h.tahmin_kurus is not null and h.tl_kurus > 0
    group by h.yol_cifti_id
  ) s;
end;
$$;
revoke execute on function public.yol_cifti_istatistikleri() from public, anon;
grant execute on function public.yol_cifti_istatistikleri() to authenticated;
