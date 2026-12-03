// #970 KK2: birden çok kovadan düşen istekte sınır sırası. Sayaç her kontrolde artar; ilk reddeden kovadan sonra
// gelenler hiç sayılmaz. Sıra places-light ile aynı (#226): önce Photo, sonra Details; Photo'ya sığmayan istek Details
// hakkını boşuna yakmaz. Karşılığında Details doluyken her istek bir Photo hakkı harcar (Details tavanı daha düşük). Saf yardımcı, içe aktarım yok (Jest ve tsc de okur);
// kategori adları `sinir.ts` SinirKategorisi ile aynı (sinirKontrol'e geçerken Deno tipi denetler).

/** places-full: önce Photo (tamDetay'ın ilk fotoğrafı, #226), sonra Details. */
export const PLACES_FULL_SINIRLARI = ['photo', 'details'] as const;

/** Kategorileri sırayla dener; ilk ret cevabını döner (sonrakiler sayılmaz), hepsi sığarsa null. */
export async function siraylaSinir<K extends string, R>(kategoriler: readonly K[], kontrol: (kategori: K) => Promise<R | null>): Promise<R | null> {
  for (const kategori of kategoriler) {
    const red = await kontrol(kategori);
    if (red) return red;
  }
  return null;
}
