-- #946 KK2: `sehirler.genis_kapak_url` (geniş kapak, 3:2) da karo kapakla aynı adres kuralından geçer
-- (`banner_gorsel_adresi_gecerli`: yalnız Commons ve projenin `icerik` kovası; Google adresi reddedilir, PRD §7).
-- Canlıda kurala uymayan geniş kapak 0 (24 Aralık, `supabase-sql` salt-okur sayım), bu yüzden kısıt doğrudan doğrulanır.
-- Veri değişmez; uyumsuz satır olsaydı `validate` migration'ı durdururdu.
alter table public.sehirler add constraint sehirler_genis_kapak_url_izinli
  check (genis_kapak_url is null or public.banner_gorsel_adresi_gecerli(genis_kapak_url)) not valid;
alter table public.sehirler validate constraint sehirler_genis_kapak_url_izinli;

-- #946 KK3: `sehir_adi_sade` yalnız `seyahat_sehir_kapagi` içinden (tanımlayıcı fonksiyonların altında) çağrılır;
-- varsayılan EXECUTE yetkisi kalkar (20270112100000'da revoke yoktu).
revoke execute on function public.sehir_adi_sade(text) from public, anon, authenticated;
