// #970 KK2: birden çok kovadan düşen istekte sınır sırası. Sayaç her kontrolde artar; ilk reddeden kovadan sonra
// gelenler hiç sayılmaz. Bu yüzden reddedilmesi daha olası / ucuz olan kova önce sorulur (places-light'taki gibi Photo
// önce: Photo'ya sığmayan istek Details hakkını boşuna yakmaz, #226). Saf yardımcı, içe aktarım yok (Jest ve tsc de okur);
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
