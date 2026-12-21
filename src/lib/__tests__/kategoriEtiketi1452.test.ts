// #1452 KK2: kategori adları tr.json'a taşındı (`kategoriAdi`). Tablo, taşımadan önceki kodun çıktısıdır: her tip için
// `kategoriEtiketi` ve `bilinenKategori` birebir aynı kalmalı.
import { describe, expect, it } from '@jest/globals';

import tr from '@/i18n/tr.json';
import { bilinenKategori, kategoriEtiketi } from '@/lib/kategori';

// [tip, kategoriEtiketi, bilinenKategori]
const ONCEKI: [string, string, string | null][] = [
  ["museum", "Müze", "Müze"],
  ["art_museum", "Müze", "Müze"],
  ["history_museum", "Müze", "Müze"],
  ["art_gallery", "Galeri", "Galeri"],
  ["tourist_attraction", "Gezilecek yer", "Gezilecek yer"],
  ["historical_landmark", "Tarihî yer", "Tarihî yer"],
  ["historical_place", "Tarihî yer", "Tarihî yer"],
  ["cultural_landmark", "Kültürel yer", "Kültürel yer"],
  ["monument", "Anıt", "Anıt"],
  ["sculpture", "Heykel", "Heykel"],
  ["castle", "Kale", "Kale"],
  ["fountain", "Çeşme", "Çeşme"],
  ["church", "Kilise", "Kilise"],
  ["mosque", "Cami", "Cami"],
  ["synagogue", "Sinagog", "Sinagog"],
  ["hindu_temple", "Tapınak", "Tapınak"],
  ["place_of_worship", "İbadet yeri", "İbadet yeri"],
  ["park", "Park", "Park"],
  ["garden", "Bahçe", "Bahçe"],
  ["viewpoint", "Manzara", "Manzara"],
  ["scenic_point", "Manzara", "Manzara"],
  ["observation_deck", "Manzara", "Manzara"],
  ["botanical_garden", "Botanik bahçesi", "Botanik bahçesi"],
  ["national_park", "Milli park", "Milli park"],
  ["state_park", "Tabiat parkı", "Tabiat parkı"],
  ["city_park", "Park", "Park"],
  ["hiking_area", "Yürüyüş alanı", "Yürüyüş alanı"],
  ["beach", "Plaj", "Plaj"],
  ["restaurant", "Restoran", "Restoran"],
  ["cafeteria", "Lokanta", "Lokanta"],
  ["turkish_restaurant", "Türk restoranı", "Türk restoranı"],
  ["italian_restaurant", "İtalyan restoranı", "İtalyan restoranı"],
  ["pizza_restaurant", "Pizzacı", "Pizzacı"],
  ["seafood_restaurant", "Balık restoranı", "Balık restoranı"],
  ["fast_food_restaurant", "Fast food", "Fast food"],
  ["steak_house", "Et lokantası", "Et lokantası"],
  ["kebab_shop", "Kebapçı", "Kebapçı"],
  ["meal_takeaway", "Paket yemek", "Paket yemek"],
  ["cafe", "Kafe", "Kafe"],
  ["coffee_shop", "Kahveci", "Kahveci"],
  ["tea_house", "Çay evi", "Çay evi"],
  ["bar", "Bar", "Bar"],
  ["bakery", "Fırın", "Fırın"],
  ["dessert_shop", "Tatlıcı", "Tatlıcı"],
  ["confectionery", "Şekerci", "Şekerci"],
  ["ice_cream_shop", "Dondurmacı", "Dondurmacı"],
  ["shopping_mall", "AVM", "AVM"],
  ["market", "Pazar", "Pazar"],
  ["farmers_market", "Pazar", "Pazar"],
  ["department_store", "Mağaza", "Mağaza"],
  ["store", "Mağaza", "Mağaza"],
  ["zoo", "Hayvanat bahçesi", "Hayvanat bahçesi"],
  ["aquarium", "Akvaryum", "Akvaryum"],
  ["amusement_park", "Lunapark", "Lunapark"],
  ["plaza", "Meydan", "Meydan"],
  ["neighborhood", "Mahalle", "Mahalle"],
  ["lodging", "Konaklama", "Konaklama"],
  ["hotel", "Otel", "Otel"],
  ["tourist_attraction_x", "Gezilecek yer", null],
  ["hostel", "Konaklama", null],
  ["resort_hotel", "Konaklama", null],
  ["fast_food", "Yemek", null],
  ["vegan_restaurant", "Yemek", null],
  ["shrine", "İbadet yeri", null],
  ["xyz", "Mekan", null],
  ["", "Mekan", null],
  ["night_club", "Mekan", null],
  ["book_store", "Alışveriş", null],
  ["hiking_trail", "Park", null],
];

describe("#1452 KK2 kategori adları tr.json'da", () => {
  it.each(ONCEKI)('%s → %s / %s', (tip, etiket, bilinen) => {
    expect(kategoriEtiketi(tip)).toBe(etiket);
    expect(bilinenKategori(tip)).toBe(bilinen);
  });

  it("tip yoksa 'Mekan'; metinler tr.json'dan gelir", () => {
    expect(kategoriEtiketi(null)).toBe("Mekan");
    expect(bilinenKategori(null)).toBeNull();
    expect(kategoriEtiketi(null)).toBe(tr.kategoriAdi.mekan);
    expect(kategoriEtiketi('museum')).toBe(tr.kategoriAdi.tip.museum);
  });
});
