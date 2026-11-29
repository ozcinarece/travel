-- #737 KK14–KK15 (kanvas `Yol_v15_Taslak`): taslak harcama. "Taslağı ekle" araba yolunu harcamalara taslak olarak ekler
-- (kategori `ulasim`, ödeyen = sürücü, arabadakilere eşit pay). Taslak bakiyelere ve hesaplaşmaya girmez (seyahat_net,
-- seyahat_hesabinda; uygulamada netBakiyeler). Kuralları:
--   - Taslak yalnız `harcama_taslak_ekle` ile açılır; istemci doğrudan `taslak = true` yazamaz, kesin harcamayı taslağa çeviremez.
--   - Kimse taslağı düzenleyemez (harcama_kaydet ve doğrudan güncelleme dahil). Yalnız sürücü (ödeyen) `harcama_kesinlestir` ile
--     gerçek tutarı yazar; paylar aynı kişilere yeniden eşit bölünür ve harcama kesinleşir.
--   - Taslağı yalnız sürücü ve ekleyen siler (seyahat sahibi de silemez; seyahat silinince taslak da gider).
-- Veri silme yok: var olan harcamalar `taslak = false` ile kalır.

alter table public.harcamalar add column taslak boolean not null default false;

-- ---------------------------------------------------------------- bakiyeler: taslak girmez

-- Gövdeler 20261117010000_bakiye_uyelik.sql ile aynı; yalnız taslak harcama ve payları dışarıda (yetkiler korunur).
create or replace function public.seyahat_net(t uuid, u uuid)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select case when public.is_member(t) then
    coalesce((select sum(h.tl_kurus) from public.harcamalar h where h.trip_id = t and h.odeyen_id = u and not h.taslak), 0)
    - coalesce((select sum(p.pay_kurus) from public.harcama_paylari p join public.harcamalar h on h.id = p.harcama_id
                where p.trip_id = t and p.user_id = u and not h.taslak), 0)
    + coalesce((select sum(o.tl_kurus) from public.odesmeler o where o.trip_id = t and o.kimden = u), 0)
    - coalesce((select sum(o.tl_kurus) from public.odesmeler o where o.trip_id = t and o.kime = u), 0)
  end;
$$;

create or replace function public.seyahat_hesabinda(t uuid, u uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_member(t) and (
    exists (select 1 from public.harcamalar h where h.trip_id = t and h.odeyen_id = u and not h.taslak)
    or exists (select 1 from public.harcama_paylari p join public.harcamalar h on h.id = p.harcama_id
               where p.trip_id = t and p.user_id = u and not h.taslak)
    or exists (select 1 from public.odesmeler o where o.trip_id = t and u in (o.kimden, o.kime)));
$$;

-- ---------------------------------------------------------------- koruma

-- İstemci (ve istemci adına çalışan tanımlayıcı yetkili fonksiyonlar: harcama_kaydet, degisikligi_geri_al) taslağı değiştiremez.
-- İzinli tek değişiklik: harcama_kesinlestir'in işlem içi işareti açıkken. Yabancı anahtarın boşalttığı durak / ekleyen bağı da
-- geçer (durak ya da hesap silinince). Oturumsuz çağrı (service_role, migration) denetlenmez.
create function public.harcamalar_taslak_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.taslak and current_user in ('authenticated', 'anon') then
      raise exception 'taslak yalnız harcama_taslak_ekle ile eklenir' using errcode = '42501';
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
  if not old.taslak then
    if new.taslak then
      raise exception 'harcama taslağa çevrilemez' using errcode = '42501';
    end if;
    return new;
  end if;
  if coalesce(current_setting('gezi.taslak_kesinlestir', true), '') = 'on' then
    return new;
  end if;
  if (to_jsonb(new) - array['stop_id', 'olusturan', 'updated_at']) = (to_jsonb(old) - array['stop_id', 'olusturan', 'updated_at'])
     and (new.stop_id is null or new.stop_id = old.stop_id)
     and (new.olusturan is null or new.olusturan = old.olusturan) then
    return new;
  end if;
  raise exception 'taslak düzenlenemez; yalnız sürücü kesinleştirir' using errcode = '42501';
end;
$$;
revoke execute on function public.harcamalar_taslak_guard() from public, anon, authenticated;

create trigger harcamalar_taslak_guard
before insert or update or delete on public.harcamalar
for each row execute function public.harcamalar_taslak_guard();

-- Sürücü (ödeyen) kendi payı olmasa da taslağı silebilir; sahip yalnız eski kuralla (ekleyen ya da sahip) gelir, tetikleyici
-- taslakta onu durdurur.
create policy harcamalar_taslak_delete on public.harcamalar for delete to authenticated
  using (taslak and odeyen_id = auth.uid() and public.is_member(trip_id));

-- ---------------------------------------------------------------- RPC'ler

-- Eşit bölüşüm: kişiler sıralanır, kalan kuruş ödeyene (bölüşümde yoksa ilk kişiye) — uygulamadaki paylariHesapla('esit') kuralı.
create function public.harcama_esit_paylar(p_tl_kurus bigint, p_kisiler uuid[], p_odeyen uuid)
returns table (user_id uuid, pay_kurus bigint)
language sql immutable set search_path = ''
as $$
  with k as (select array(select distinct x from unnest(p_kisiler) x where x is not null order by x) as liste),
  b as (
    select liste, cardinality(liste) as n,
           case when p_odeyen = any (liste) then p_odeyen else liste[1] end as sahip
    from k
  )
  select u, (p_tl_kurus / b.n) + case when u = b.sahip then p_tl_kurus - (p_tl_kurus / b.n) * b.n else 0 end
  from b, unnest(b.liste) u
  where b.n > 0;
$$;
revoke execute on function public.harcama_esit_paylar(bigint, uuid[], uuid) from public, anon;

-- KK14: taslak ekler. Çağıran üye; sürücü ve arabadakiler o an üye; tutar ₺ kuruş (TRY). Döner: harcama kimliği.
create function public.harcama_taslak_ekle(p_trip_id uuid, p_aciklama text, p_tl_kurus bigint, p_odeyen uuid, p_kisiler uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  kimlik uuid;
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

  insert into public.harcamalar (trip_id, aciklama, tutar_kurus, para_birimi, tl_kurus, kategori, odeyen_id, olusturan, taslak)
  values (p_trip_id, left(trim(coalesce(p_aciklama, '')), 80), p_tl_kurus, 'TRY', p_tl_kurus, 'ulasim', p_odeyen, auth.uid(), true)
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

-- KK15: yalnız sürücü (ödeyen) gerçek tutarı yazar; paylar aynı kişilere eşit bölünür, harcama kesinleşir (bakiyeye girer).
create function public.harcama_kesinlestir(p_id uuid, p_tl_kurus bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h public.harcamalar;
  kisiler uuid[];
begin
  select * into h from public.harcamalar where id = p_id;
  if h.id is null or auth.uid() is null or not public.is_member(h.trip_id) then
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
