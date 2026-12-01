-- #891 KK5: `kapak_onerisi_onayla` kapak adresini projenin kendi alt alan adına sabitler. #882'deki kalıp her
-- `<x>.supabase.co`'yu kabul ediyordu (başka bir Supabase projesinin dosyası kapak yapılabilirdi). Proje adı repoya
-- yazılmaz: çağıranın JWT'sindeki `iss` (Supabase Auth imzalı: https://<proje>.supabase.co/auth/v1) projenin adresini
-- verir; kapak adresi tam olarak https://<aynı proje>.supabase.co/storage/v1/object/public/icerik/kapak/oneri/<önerinin
-- yolu> olmalı. `iss` yoksa ya da bu biçimde değilse onay reddedilir (kapalı kalır). `http://` kalıba hiç uymaz.
-- Yalnız fonksiyon yeniden tanımlanır; imza, yetkiler ve davranışın geri kalanı aynı. Veri silen ifade yok
-- (scripts/veri-silen.mjs). supabase/ertelenen/ altında bu fonksiyonun tanımı yok.

create or replace function public.kapak_onerisi_onayla(p_id uuid, p_kapak_url text) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  o public.kapak_onerileri;
  v_atif jsonb;
  v_proje text;
begin
  if not (select public.is_admin()) then
    raise exception 'yalnız admin' using errcode = '42501';
  end if;
  select * into o from public.kapak_onerileri k where k.id = p_id and k.durum = 'bekliyor' for update;
  if o.id is null then
    raise exception 'bekleyen öneri bulunamadı' using errcode = 'P0002';
  end if;
  -- Projenin alt alan adı JWT'nin imzalı `iss`inden: https://<proje>.supabase.co/auth/v1.
  v_proje := substring((select auth.jwt()) ->> 'iss' from '^https://([a-z0-9]+)\.supabase\.co/auth/v1$');
  if v_proje is null or p_kapak_url is null
     or p_kapak_url <> 'https://' || v_proje || '.supabase.co/storage/v1/object/public/icerik/kapak/oneri/' || o.yol then
    raise exception 'kapak adresi önerinin dosyası değil' using errcode = '22023';
  end if;
  v_atif := jsonb_build_object('yazar', btrim(o.yazar), 'lisans', o.lisans, 'kaynak_url', o.sayfa_url);

  if o.gezi_id is not null then
    update public.geziler g set kapak_url = p_kapak_url, kapak_atif = v_atif where g.id = o.gezi_id;
  else
    update public.sehirler s set kapak_url = p_kapak_url, kapak_atif = v_atif where s.id = o.sehir_id;
  end if;
  if not found then
    raise exception 'hedef bulunamadı' using errcode = 'P0002';
  end if;

  update public.kapak_onerileri k set durum = 'onaylandi' where k.id = o.id;
  update public.kapak_onerileri k set durum = 'reddedildi'
    where k.durum = 'bekliyor' and k.id <> o.id
      and (k.gezi_id = o.gezi_id or k.sehir_id = o.sehir_id);
  return jsonb_build_object('kapak_url', p_kapak_url, 'kapak_atif', v_atif);
end;
$$;
revoke execute on function public.kapak_onerisi_onayla(uuid, text) from public, anon;
grant execute on function public.kapak_onerisi_onayla(uuid, text) to authenticated;
