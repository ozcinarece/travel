-- #330 (PR #636) şema kısmı. #837 (#644 Ece kararı C, 1 Aralık): bu dosyanın VERİ DEĞİŞTİREN kısmı (ilk
-- `changes_koordinat_bosalt(30)` çalıştırması ve `gece_temizligi()`'ne `changes` adımının eklenmesi, yani gece cron'una
-- bağlanması) `supabase/ertelenen/20261217100000_changes_koordinat_bosalt.sql`'e taşındı; mağaza yayınından önce
-- `supabase-ertelenen` iş akışıyla, Ece onayıyla çalışır (`supabase/ertelenen/README.md`). Burada yalnız şema kalır:
-- ertelenen dosyadaki `gece_temizligi()` sürümü bu sütuna yazar. O gidene kadar gece işi eski sürümüyle (yalnız places)
-- çalışır ve `degisiklik` boş kalır.

-- Gece işi kaydına `changes` sayısı (yalnız sayı). Boş: o gece `changes` adımı hata verdi (1. adım yine de kalır).
alter table public.gece_temizligi_kayit add column degisiklik integer check (degisiklik >= 0);
