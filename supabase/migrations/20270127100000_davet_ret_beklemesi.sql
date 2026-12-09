-- #607 (#605 takibi) sunucu maddeleri. Veri silme yok; Google'a istek yok; yalnız iki fonksiyon yeniden tanımlanır.
-- KK1 · Ret sonrası yeniden davet: aynı gönderen aynı kişiyi aynı seyahate, o kişinin bu gönderene son reddinden sonraki
--   7 gün içinde yeniden davet edemez. Gönderen başına 24 saatte en çok 50 davet yazılır. İkisi de `davet_gonder`'de;
--   biri tutmazsa hiçbiri yazılmaz (bugünkü "birlikte gezdiğin kişi" kuralıyla aynı biçim: çağrı hata verir, satır yazılmaz).
--   Sınır, eşzamanlı iki çağrı birlikte 50'yi aşmasın diye gönderen başına işlem kilidiyle sayılır.
-- Ek 1 · `davete_katil`: davet satırı kilitlendikten sonra davet yeniden `davet_gecerli` ile denetlenir (davet eden hâlâ
--   üye, ben henüz üye değilim, durum bekliyor). Link yenilenmesi seyahat kilidiyle zaten engelli; bu denetim çıkarma ile
--   kilit arasındaki pencereyi daraltır (commit edilmemiş bir çıkarma bu kilidi bekliyorsa onu göremez; issue'da kabul).
-- Ek 6 · Kilit yorumu: `rotate_invite_token`'da açık bir `FOR UPDATE` yok. `invite_token` benzersiz dizinli olduğu için
--   onu değiştiren UPDATE satırı FOR UPDATE düzeyinde kilitler; KEY SHARE bununla çakışır. Bu dizin kısmi olursa ya da
--   kalkarsa UPDATE yalnız NO KEY UPDATE alır, KEY SHARE onu beklemez ve kilit sırası koruması kaybolur.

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
      raise exception 'geri çevrilen davet 7 gün yenilenmez' using errcode = '42501';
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

create or replace function public.davete_katil(p_davet uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d public.seyahat_davetleri;
  seyahat uuid;
  sonuc jsonb;
begin
  if auth.uid() is null or public.is_anonymous() then
    raise exception 'oturum gerekli' using errcode = '42501';
  end if;
  -- Kilit sırası seyahat -> davet satırı (#605 öz-inceleme 1), `rotate_invite_token` ile aynı. O fonksiyonda açık bir
  -- satır kilidi yok: `invite_token` benzersiz dizinli olduğundan onu değiştiren UPDATE seyahat satırını tam kilitler,
  -- sonra tetikleyici davet satırlarını günceller. KEY SHARE bu UPDATE ile çakışır (dizin kısmi olursa ya da kalkarsa
  -- çakışmaz ve bu sıra korumasız kalır, #607 ek 6). Seyahat silmeyle ve üyelik insert'ünün yabancı anahtar kilidiyle aynı.
  select x.trip_id into seyahat from public.seyahat_davetleri x where x.id = p_davet and x.davet_edilen = auth.uid();
  if seyahat is null then
    raise exception 'davet yok' using errcode = 'P0002';
  end if;
  perform 1 from public.trips t where t.id = seyahat for key share;
  d := public.davet_gecerli(p_davet);
  if d.id is null then
    raise exception 'davet yok' using errcode = 'P0002';
  end if;
  -- Satırı kilitle: eşzamanlı `daveti_reddet` beklesin; kilit alınca hâlâ bekliyor mu bak.
  perform 1 from public.seyahat_davetleri x where x.id = d.id and x.durum = 'bekliyor' for update;
  if not found then
    raise exception 'davet yok' using errcode = 'P0002';
  end if;
  -- #607 ek 1: kilitten sonra yeniden: davet eden hâlâ üye, ben henüz üye değilim.
  if (public.davet_gecerli(d.id)).id is null then
    raise exception 'davet yok' using errcode = 'P0002';
  end if;
  -- Yalnız hâlâ bekleyen davet `katildi` olur; bu arada reddedildiyse (ya da başka bir istek yanıtladıysa) üyelik hiç
  -- yazılmaz. Önce durum, sonra üyelik: üyelik tetikleyicisi (`davet_uye_oldu`) bu satırı bekliyor bulmasın.
  update public.seyahat_davetleri x set durum = 'katildi', yanitlandi = now() where x.id = d.id and x.durum = 'bekliyor';
  if not found then
    raise exception 'davet yok' using errcode = 'P0002';
  end if;
  sonuc := public.davetle_katil((select t.invite_token from public.trips t where t.id = d.trip_id), 'app');
  return sonuc;
end;
$$;

-- `create or replace` izinleri korur; yine de açıkça (ilk migration ile aynı).
revoke all on function public.davet_gonder(uuid, uuid[]), public.davete_katil(uuid) from public, anon, authenticated;
grant execute on function public.davet_gonder(uuid, uuid[]), public.davete_katil(uuid) to authenticated;
