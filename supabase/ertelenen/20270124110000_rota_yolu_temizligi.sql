-- #1046 KK2 (#837, #644 Ece kararı C): ERTELENDİ. Otomatik migration akışında çalışmaz; mağaza yayınından önce
-- `supabase-ertelenen` iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`).
-- `rota_yolu_temizle()` (tanım 20270124100000) gece işine ('rota-onbellegi-temizle', 03:29) bağlanır ve bir kez çalışır.
-- VERİ DEĞİŞTİRİR: satır silmez ama 30 günü geçen ya da yaşı bilinmeyen (`yol_fetched_at` null, yani #1046'dan önceki her
-- satır) `polyline` ve bayraksız `drive_*` değerlerini boşaltır. Boşalan yol, gün açılınca route-legs ile bir kez yeniden
-- sorulur. Bekçi (`scripts/veri-silen.mjs`) ilk çalıştırma yüzünden bu dosyayı durdurur (`scripts/veri-silen.test.mjs`).
-- O gidene kadar yalnız temizlik eksik kalır; okuma kuralı zaten geçerli: route-legs ve istemci yedeği eski yolu taze göstermez.
-- Kuru sayım: `scripts/rota-yolu-kuru.sql`.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rota-onbellegi-temizle', '29 3 * * *',
      'select public.rota_onbellegi_temizle(); select public.rota_yok_temizle(); select public.rota_yolu_temizle()');
  end if;
exception when others then
  raise notice 'pg_cron zamanlanamadı: %', sqlerrm;
end;
$$;

-- İlk boşaltma (gece işiyle aynı kural).
select public.rota_yolu_temizle();
