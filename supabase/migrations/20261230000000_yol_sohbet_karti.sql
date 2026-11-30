-- #737 Parça 2 KK10 (UX önerileri kanvası `Yol_v15_Karsilastir`, not `nYol15`): gezideki ilk yol oyu sohbete "Nasıl gidelim?"
-- kartı düşürür; karta dokununca yol ekranı açılır. Kart bir mesajdır (`mesajlar.tur = 'yol'`, metni "Nasıl gidelim?"); seyahat
-- başına EN ÇOK BİR tane olur (kısmi tekil dizin): iki üye aynı anda ilk oyu verse de ikinci ekleme 23505 ile düşer, istemci
-- bunu yok sayar. Silinen kart da yerini korur (yeniden düşmez).
-- Eski uygulama sürümleri bilinmeyen türü düz metin balonu olarak gösterir (metin dolu olduğu için boş balon çıkmaz).
-- Veri silme yok: yalnız iki CHECK kısıtı genişler (eski satırların hepsi yeni kısıtı da geçer) ve bir dizin eklenir.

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
