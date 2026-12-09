-- #1268 KK1 (#1263 küçükleri): 7 gün ret beklemesi "birlikte gezdiğin kişi" hatasıyla aynı kodu (42501) veriyordu; istemci
--   ikisini ayıramıyordu. Ret beklemesi artık kendi kodunu (P0002) verir; istemci kodu görünce kendi metnini gösterir,
--   mesaj metnine bakmaz. Gövdenin geri kalanı 20270127100000 ile aynı. Veri silme yok; Google'a istek yok.
-- KK3 · Bilinen sınır (#607, Ürün kararı: kod değişmez): davet satırları seyahatle birlikte silinir (`on delete cascade`);
--   seyahat açıp silerek günlük 50 sınırı sıfırlanabilir. Davet yalnız uygulama içinde ve yalnız birlikte gezilmiş kişilere
--   gittiği için etkisi düşük. Testi `rls_test.sql`'de.

create or replace function public.davet_gonder(p_trip uuid, p_kisiler uuid[]) returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k uuid;
  yazilan integer := 0;
  n integer;
begin
  if auth.uid() is null or public.is_anonymous() then
    raise exception 'oturum gerekli' using errcode = '42501';
  end if;
  if p_trip is null or not public.is_member(p_trip) then
    raise exception 'seyahat yok' using errcode = '42501';
  end if;
  if p_kisiler is null or cardinality(p_kisiler) = 0 then
    return 0;
  end if;
  if cardinality(p_kisiler) > 20 then
    raise exception 'en çok 20 kişi' using errcode = '22023';
  end if;
  -- KK1: günlük sınır gönderen başına sayılır; aynı gönderenin eşzamanlı çağrıları sırayla sayar.
  perform pg_advisory_xact_lock(hashtextextended('davet_gonder:' || auth.uid()::text, 0));
  foreach k in array (select array_agg(distinct x) from unnest(p_kisiler) x) loop
    if k is null or k = auth.uid()
      or exists (select 1 from public.members m where m.trip_id = p_trip and m.user_id = k) then
      continue;
    end if;
    if not exists (select 1 from auth.users u where u.id = k and not coalesce(u.is_anonymous, false))
      or not public.birlikte_gezdik(k) then
      raise exception 'davet yalnız birlikte gezdiğin kişiye' using errcode = '42501';
    end if;
    -- KK1: bu kişi bu gönderenin bu seyahate davetini son 7 günde geri çevirdiyse yeniden davet yok.
    if exists (
      select 1 from public.seyahat_davetleri d
      where d.trip_id = p_trip and d.davet_eden = auth.uid() and d.davet_edilen = k
        and d.durum = 'reddetti' and d.yanitlandi > now() - interval '7 days'
    ) then
      raise exception 'geri çevrilen davet 7 gün yenilenmez' using errcode = 'P0002';
    end if;
    insert into public.seyahat_davetleri (trip_id, davet_eden, davet_edilen)
    values (p_trip, auth.uid(), k)
    on conflict (trip_id, davet_edilen) where durum = 'bekliyor' do nothing;
    get diagnostics n = row_count;
    yazilan := yazilan + n;
  end loop;
  -- KK1: son 24 saatte bu gönderenin yazdığı davetler (bu çağrınınkiler dahil) 50'yi geçerse hiçbiri yazılmaz.
  if yazilan > 0 and (
    select count(*) from public.seyahat_davetleri d
    where d.davet_eden = auth.uid() and d.created_at > now() - interval '24 hours'
  ) > 50 then
    raise exception 'günde en çok 50 davet' using errcode = 'P0001';
  end if;
  return yazilan;
end;
$$;

-- `create or replace` izinleri korur; yine de açıkça (ilk migration ile aynı).
revoke all on function public.davet_gonder(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.davet_gonder(uuid, uuid[]) to authenticated;
