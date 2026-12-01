-- #837 (#644 Ece kararı C): ERTELENDİ. Otomatik migration akışında çalışmaz; mağaza yayınından önce `supabase-ertelenen`
-- iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`). Aşağıdaki "supabase-migrate elle" notunun yerine geçer.
-- #663 KK2 · KK6: `sehir_rehberi_taslak.bilinen` içinde 30 günü geçen koordinatların ilk boşaltması ve gece işine bağlama.
-- VERİ DEĞİŞTİRİR, geri alınamaz: damgası 30 günü geçmiş (ya da damgasız) öğenin `lat`/`lng`'si null olur; öğe, kategori ve
-- place_id kalır, taslağın `updated_at`'i değişmez. Kural `bilinen_temizle` (KK1), adım `bilinen_koordinat_bosalt()`; tanımlar
-- 20261220000000. Bu dosya 20261219100000'den (#642 KK4) sonra çalışır.
-- Bekçi (`scripts/veri-silen.mjs`) bu dosyayı durdurur (`scripts/veri-silen.test.mjs` sabitler); Ece'nin #644 kararından sonra
-- `supabase-migrate` `main`'den elle (workflow_dispatch) çalıştırılır. Önce kuru sayım: `scripts/bilinen-suresi-gecen-kuru.sql`
-- (yalnız sayı döner; #217'ye yazılır). Google'a istek yok.

-- Sonraki geceler kendiliğinden: `gece_temizligi()` kaydını yazarken bu BEFORE INSERT tetikleyicisi `bilinen` adımını çalıştırır
-- ve sayıyı aynı kayda koyar (içerik adımıyla aynı düzen; adım düşerse yalnız kendi yazdıkları geri alınır, `bilinen` boş kalır).
create trigger gece_temizligi_bilinen before insert on public.gece_temizligi_kayit
  for each row execute function public.gece_temizligi_bilinen();

-- İlk boşaltma (döner: boşaltılan öğe sayısı). Sonuç kuru sayımın yeniden çalıştırılmasıyla görülür: `suresi_gecen` ve
-- `damgasiz` 0 olmalı.
select public.bilinen_koordinat_bosalt() as bosaltilan_oge;

-- Son kontrol (20261218100000'deki düzen): boşaltmadan sonra süresi geçmiş ya da damgasız koordinatlı öğe kalmamalı; kalırsa
-- migration geri alınır, iş kırmızı biter (yalnız sayı yazılır).
do $$
declare
  v_kalan integer;
begin
  select coalesce(sum(public.bilinen_suresi_gecen_sayi(t.bilinen)), 0) into v_kalan from public.sehir_rehberi_taslak t;
  if v_kalan > 0 then
    raise exception 'bilinen boşaltması eksik: % öğe kaldı', v_kalan;
  end if;
end $$;
