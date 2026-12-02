-- #993 KK4 (Maliyet-Güvenlik, #992 incelemesi): başkasının üstlendiği ortak eşyayı yalnız getiren ya da gezi yöneticisi (sahip)
-- siler. Bugün `canta_maddeleri_delete` (20270101000000_canta.sql:208) her üyeye açık; eşyayı silip aynı adla yeniden ekleyerek
-- #968 KK5'teki getiren kuralı (`canta_maddeleri_ustlenen_yetkisi`) aşılabiliyordu.
--
-- Üstlenilmemiş ortak eşya ve kişisel madde bugünkü gibi. Getiren artık o gezinin üyesi değilse (ayrıldı, çıkarıldı ya da hesabı
-- silindi; normalde `canta_uye_cikti` ve `on delete set null` zaten boşaltır) her üye siler: güncellemede de her üye boşaltabildiği
-- için (#968 istisnası) burada kapatmak yalnız iki adım ekler.
--
-- Yalnız politika değişir (aynı adla yeniden kurulur); veri silen ya da var olan satırı değiştiren ifade yok.

alter policy canta_maddeleri_delete on public.canta_maddeleri
  using (
    public.is_member(trip_id)
    and (kapsam = 'ortak' or sahip_id = auth.uid())
    and (
      kapsam <> 'ortak'
      or getiren_id is null
      or getiren_id = auth.uid()
      or public.is_owner(trip_id)
      or not exists (select 1 from public.members m where m.trip_id = canta_maddeleri.trip_id and m.user_id = canta_maddeleri.getiren_id)
    )
  );

comment on policy canta_maddeleri_delete on public.canta_maddeleri is
  'Çanta #993 KK4: başkasının üstlendiği ortak eşyayı yalnız getiren ya da gezi sahibi siler.';
