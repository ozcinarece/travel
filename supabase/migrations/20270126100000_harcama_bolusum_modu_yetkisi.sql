-- #1226 KK2: harcamanın bölüşüm modu (`bolusum_modu`, #1199) yalnız `harcama_kaydet` ile yazılır. Mod paylarla birlikte anlamlı
-- (pay modunda pay sayıları, öbür modlarda boş); `harcamalar_update` politikasıyla doğrudan UPDATE payları değiştirmeden modu
-- değiştirebiliyordu. Artık istemci (authenticated · anon) doğrudan yazımda modu değiştiremez, yeni harcamayı da modla ekleyemez.
--   - Yöntem: `harcamalar_guard` tetikleyicisi (sütun yetkisi değil). Tablo düzeyindeki UPDATE yetkisinden tek sütun geri
--     alınamaz; sütun listesine geçmek sonradan eklenen her sütunu da yetki listesine yazmayı gerektirirdi.
--   - `harcama_kaydet`, `degisikligi_geri_al` ve `harcama_taslak_ekle` tanımlayıcı yetkiyle çalışır (current_user tablo sahibi);
--     bekçinin istemci dalına girmezler, modu yazmaya devam ederler (#737 `harcamalar_taslak_guard` ile aynı ayrım).
--   - Öbür alanların doğrudan düzenlemesi (ekleyen ya da sahip; modu aynı bırakan UPDATE) değişmez.
-- Veri silme yok: yalnız tetikleyici fonksiyonunun gövdesi değişir; satırlara dokunulmaz.

-- Gövde 20261105000000_harcamalar.sql ile aynı; ek: istemci yazımında `bolusum_modu` değişmez (UPDATE) ve dolu gelemez (INSERT).
create or replace function public.harcamalar_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if not public.is_member(new.trip_id) then
      raise exception 'seyahat bulunamadı' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.trip_id <> old.trip_id or new.olusturan is distinct from old.olusturan) then
      raise exception 'trip_id ve olusturan değiştirilemez' using errcode = '42501';
    end if;
    -- #1226 KK2: bölüşüm modu yalnız harcama_kaydet ile (paylarla aynı işlemde) yazılır.
    if (tg_op = 'INSERT' and new.bolusum_modu is not null)
       or (tg_op = 'UPDATE' and new.bolusum_modu is distinct from old.bolusum_modu) then
      raise exception 'bölüşüm modu yalnız harcama_kaydet ile değişir' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      new.updated_at := now();
    end if;
    if (tg_op = 'INSERT' or new.odeyen_id <> old.odeyen_id) and not public.seyahat_uyesi_mi(new.trip_id, new.odeyen_id) then
      raise exception 'ödeyen seyahatte değil' using errcode = '22023';
    end if;
    if new.stop_id is not null and (tg_op = 'INSERT' or new.stop_id is distinct from old.stop_id)
       and not exists (select 1 from public.stops s where s.id = new.stop_id and s.trip_id = new.trip_id) then
      raise exception 'durak bu seyahatte değil' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
