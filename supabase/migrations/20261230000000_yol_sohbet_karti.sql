-- #737 Parça 2 KK10 (UX önerileri kanvası `Yol_v15_Karsilastir`, not `nYol15`): gezideki ilk yol oyu sohbete "Nasıl gidelim?"
-- kartı düşürür; karta dokununca yol ekranı açılır. Kart bir mesajdır (`mesajlar.tur = 'yol'`, metni "Nasıl gidelim?"); seyahat
-- başına EN ÇOK BİR tane olur (kısmi tekil dizin). Silinen kart da yerini korur (yeniden düşmez).
-- Kartı yalnız sunucu yazar: `yol_oylari` ekleme tetikleyicisi (definer, sabit içerik, search_path sabit). İstemcinin
-- `tur = 'yol'` eklemesi RLS ile reddedilir (sahte ya da metni değiştirilmiş kart, oy vermeden kart düşürme olmaz). İki üye aynı
-- anda ilk oyu verse de `on conflict do nothing` ile kart bir kez düşer; oy taşımak (upsert'in update kolu) kart düşürmez.
-- Eski uygulama sürümleri bilinmeyen türü düz metin balonu olarak gösterir (metin dolu olduğu için boş balon çıkmaz).
-- Veri silme yok: yalnız iki CHECK kısıtı genişler (eski satırların hepsi yeni kısıtı da geçer), bir dizin, bir politika
-- daralması ve bir tetikleyici eklenir.

alter table public.mesajlar drop constraint mesajlar_tur_check;
alter table public.mesajlar add constraint mesajlar_tur_check check (tur in ('metin', 'mekan', 'oylama', 'foto', 'yol'));

alter table public.mesajlar drop constraint tur_icerigi;
alter table public.mesajlar add constraint tur_icerigi check (
  silindi_at is not null
  or (tur = 'metin' and char_length(trim(metin)) > 0)
  or (tur = 'mekan' and place_id is not null)
  or (tur = 'oylama' and oylama_id is not null)
  or (tur = 'foto' and foto_yolu is not null)
  or (tur = 'yol' and char_length(trim(metin)) > 0 and place_id is null and oylama_id is null and foto_yolu is null)
);

create unique index mesajlar_yol_tek on public.mesajlar (trip_id) where tur = 'yol';

-- İstemci 'yol' kartı ekleyemez (yalnız aşağıdaki tetikleyici).
alter policy mesajlar_insert on public.mesajlar
  with check (public.is_member(trip_id) and user_id = auth.uid() and tur <> 'yol');

-- Kart, oyu veren üyenin adına düşer (önceki istemci davranışıyla aynı: kendi kartını silebilir, okunmamış rozeti başkalarında).
create or replace function public.yol_sohbet_karti()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.mesajlar (trip_id, user_id, tur, metin)
  values (new.trip_id, new.user_id, 'yol', 'Nasıl gidelim?')
  on conflict (trip_id) where tur = 'yol' do nothing;
  return null;
end;
$$;

revoke all on function public.yol_sohbet_karti() from public, anon, authenticated;

create trigger yol_sohbet_karti
after insert on public.yol_oylari
for each row execute function public.yol_sohbet_karti();
