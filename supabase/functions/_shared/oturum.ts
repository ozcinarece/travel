// #347: Autocomplete oturumu. Saf yardımcılar burada (Jest de sınar); Google çağrısı fonksiyonda.
//
// Kural: aramadan gelen seçim `sessionToken` ile tek bir Details isteğine bağlanır ve o istek oturumu kapatır. #321: sunucu
// önbelleği kalktı (Google içeriği istekler arasında tutulmaz); token'lı seçim artık her zaman Google'a gider ve oturumu kapatır.
// Eskiden önbellekteki bir yer seçilince Details gitmez, yalnız tuşlar faturalanırdı (≈5 tuşta ≈ $0,014); şimdi o seçim de
// kapanan oturum + Details'tır (≈ $0,025). Fiyat notu (#349):
//   - Essentials alanıyla (`id,location`) kapanan oturumda ilk 12 Autocomplete isteği yine "Autocomplete Requests" olarak
//     faturalanır; kapatan çağrı ayrıca "Place Details Essentials" sayılır.
//   - IDs Only ile kapatılırsa Autocomplete istekleri istek başı fiyata döner (oturum yokmuş gibi).
//   - Pro/Enterprise alanıyla kapatmak Autocomplete'i ücretsiz yapar ama kapatan çağrı "Place Details Enterprise +
//     Atmosphere" olarak faturalanır.
//   ≈5 tuşlu bir seçimde: kapatmamak ≈ $0,014; `id,location` ile ≈ $0,019; Pro/Enterprise maskeyle ≈ $0,025.
//   Kaynak: https://developers.google.com/maps/documentation/places/web-service/session-pricing ve
//   https://developers.google.com/maps/billing-and-pricing/pricing (0–100k dilimi).
//   (Teyit #353, session-pricing sayfası: Pro, Enterprise ya da Enterprise + Atmosphere alanıyla kapatan Details istenen
//   alanlardan bağımsız "Place Details Enterprise + Atmosphere" faturalanır; Essentials ile kapatan "Place Details Essentials".)

/** Google Places (New) oturum anahtarı en çok 36 ASCII karakter (places-autocomplete ile aynı kural). */
export function oturumAnahtari(x: unknown): string | undefined {
  return typeof x === 'string' && /^[A-Za-z0-9_-]{8,36}$/.test(x) ? x : undefined;
}

/**
 * #321 KK1: Google içeriği (ad, puan, saat, yorum, fotoğraf) istekler arasında sunucuda tutulmaz. Bu yardımcılar durumsuzdur:
 * her çağrı yalnız kendi isteğinin kimliklerini Google'a sorar ve sonucu çağırana verir; hiçbir şey saklanmaz.
 * Oturum token'ı Google'a giden ilk (seçilen) kayda bağlanır ve oturumu kapatır.
 */
export async function topluOku<T>(tekil: string[], oturum: string | undefined, detay: (id: string, oturum: string | undefined) => Promise<T>): Promise<T[]> {
  return Promise.all(tekil.map((id, i) => detay(id, i === 0 ? oturum : undefined)));
}

/**
 * #1379 KK1: `topluOku` gibi; ama `bulunamadi(e)` doğru olan hata (Google 404 / NOT_FOUND) bütün isteği düşürmez: o kimliğin
 * yeri null olur (sıra kimliklerle aynı kalır) ve kimlik `bulunamayan`a yazılır. Başka hatalar fırlatılır (çağıran 502 döner).
 * İstek sayısı `topluOku` ile aynı: her tekil kimlik bir istek, yeniden deneme yok.
 */
export async function topluOkuAyir<T>(
  tekil: string[],
  oturum: string | undefined,
  detay: (id: string, oturum: string | undefined) => Promise<T>,
  bulunamadi: (e: unknown) => boolean,
): Promise<{ yerler: (T | null)[]; bulunamayan: string[] }> {
  const yerler = await topluOku(tekil, oturum, async (id, o): Promise<T | null> => {
    try {
      return await detay(id, o);
    } catch (e) {
      if (!bulunamadi(e)) throw e;
      return null;
    }
  });
  return { yerler, bulunamayan: tekil.filter((_, i) => yerler[i] === null) };
}

/**
 * #353 → #321: tek kayıtlık okuma (places-full). Önce sınır denetimi (`sinir`; bir sonuç dönerse istek reddedilir, Google'a
 * gidilmez), sonra token'lı `detay` gider. Önbellek yok: her çağrı bir Google isteğidir ve öyle sayılır.
 */
export async function tekOku<T, R>(p: { oturum: string | undefined; sinir: () => Promise<R | null>; detay: (oturum: string | undefined) => Promise<T> }): Promise<{ deger: T } | { red: R }> {
  const red = await p.sinir();
  if (red) return { red };
  return { deger: await p.detay(p.oturum) };
}
