// #1445 KK2: bir yerin ekranda görünen adı için tek kural. Bizim içeriğimizdeki ad (il listesi, rehber) önce gelir; boşsa ya
// da yalnız boşluksa Google adına, o da yoksa yedeğe ("…") düşülür. Harita etiketi, gün hapı, mekan paneli ve Plan listesi
// aynı kuralı buradan okur.

/** Boş ya da yalnız boşluk olan adı `null` sayar; doluysa kırpılmış halini verir. */
export function doluAd(ad: string | null | undefined): string | null {
  const kirpik = ad?.trim();
  return kirpik ? kirpik : null;
}

/** İçerik adı → Google adı → yedek. Yedek verilmezse "…". */
export function gorunenAd(icerikAdi: string | null | undefined, googleAdi: string | null | undefined, yedek = '…'): string {
  return doluAd(icerikAdi) ?? doluAd(googleAdi) ?? yedek;
}
