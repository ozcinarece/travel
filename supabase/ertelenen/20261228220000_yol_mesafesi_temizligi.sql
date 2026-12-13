-- #837 (#644 Ece kararı C): ERTELENDİ. Otomatik migration akışında çalışmaz; mağaza yayınından önce `supabase-ertelenen`
-- iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`). Aşağıdaki "supabase-migrate elle" notunun yerine geçer.
-- #737 Ö2: `yol_mesafeleri` de gece rota temizliğine girer — 31 günü aşan satır silinir (walk_cache ve gezi_rota_onbellek ile
-- aynı kural; okumada 30 günü geçen satır zaten kullanılmaz, Google'a yeniden sorulur). Tanımlar 20261228200000'de.
-- Bu dosya ayrı ve VERİ SİLER: tanımdan sonra temizliği bir kez çalıştırır; bekçi (`scripts/veri-silen.mjs`) bu çağrı yüzünden
-- dosyayı durdurur (`scripts/veri-silen.test.mjs` sabitler), Ece'nin #644 kararıyla `main`'den elle (workflow_dispatch) gider.
-- O gidene kadar yalnız temizlik eksik kalır; okuma kuralı (≤ 30 gün) zaten geçerli. Tanım dosyaları bekçiden geçer.
-- Zamanlama değişmez (cron 'rota-onbellegi-temizle', 20261109000000).
-- #312 KK6: rota önbelleği (`gezi_rota_onbellek`) ve `walk_cache` 31 değil 30 günü aşınca silinir (Google 30 gün kuralı;
-- 20261109000000'deki 31 günlük tanımın yerine geçer). Canlıda bu dosya çalışana kadar eski tanım (31 gün) geçerli kalır.
create or replace function public.rota_onbellegi_temizle()
returns void
language sql security definer set search_path = ''
as $$
  delete from public.gezi_rota_onbellek where fetched_at < now() - interval '30 days';
  delete from public.walk_cache where fetched_at < now() - interval '30 days';
  delete from public.yol_mesafeleri where fetched_at < now() - interval '31 days';
$$;
revoke execute on function public.rota_onbellegi_temizle() from public, anon, authenticated;

-- İlk temizlik (aynı kural; yeni tabloda henüz eski satır yoksa hiçbir şey silmez).
select public.rota_onbellegi_temizle();
