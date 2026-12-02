-- #968 KK5 (Çanta v37, UX önerileri kanvası r47 `Canta_v37_KimGetirecek`): başkasının üstlendiği ortak eşyanın getirenini yalnız
-- o kişi ya da gezi yöneticisi (sahip) değiştirir. Üstlenilmemiş eşyayı her üye üstlenir ya da birine atar (#800 KK7/KK8 aynen).
-- Diğer üye ortak maddenin getirenini değiştiremez, bırakamaz (üstlenilmedi yapamaz); 42501.
--
-- Politika eski ve yeni satırı karşılaştıramadığı için kural `before update of getiren_id` tetikleyicisinde. Tetikleyici adı
-- `canta_maddeleri_guard`'dan sonra gelir (aynı olayda ad sırasıyla): getirenin üyeliği (23514) önce denetlenir.
--
-- Oturumsuz bağlam (auth.uid() boş: hesap silinince yabancı anahtarın `on delete set null`'u, sunucu işleri) etkilenmez. Üye
-- ayrılınca ya da çıkarılınca `canta_uye_cikti` getireni boşaltır: ayrılan kendisi getirendir, çıkaran sahiptir; ikisi de geçer.
-- Getiren artık o gezinin üyesi değilse (ayrıldı, çıkarıldı ya da hesabı silindi) boşaltma her zaman geçer; yönetim panelinde
-- hesap silen admin (`yonetim_hesap_sil`, `is_admin()`) da geçer (silinen kişinin üstlendiği eşyalar "Üstlenilmedi"ye döner,
-- silme geri alınmaz).
-- Yalnız yeni fonksiyon ve tetikleyici; veri silen ya da var olan satırı değiştiren ifade yok.

create function public.canta_maddeleri_ustlenen_yetkisi()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kapsam = 'ortak'
     and old.getiren_id is not null
     and new.getiren_id is distinct from old.getiren_id
     and auth.uid() is not null
     and old.getiren_id is distinct from auth.uid()
     and not public.is_owner(new.trip_id)
     and not public.is_admin()
     and not (new.getiren_id is null
              and not exists (select 1 from public.members m where m.trip_id = new.trip_id and m.user_id = old.getiren_id)) then
    raise exception 'başkasının üstlendiği eşyayı yalnız o kişi ya da gezi yöneticisi değiştirir' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger canta_maddeleri_ustlenen_yetkisi before update of getiren_id on public.canta_maddeleri
  for each row execute function public.canta_maddeleri_ustlenen_yetkisi();

revoke execute on function public.canta_maddeleri_ustlenen_yetkisi() from public, anon, authenticated;

comment on function public.canta_maddeleri_ustlenen_yetkisi() is
  'Çanta #968 KK5: üstlenilmiş ortak maddenin getirenini yalnız getiren ya da gezi sahibi değiştirir (42501).';
