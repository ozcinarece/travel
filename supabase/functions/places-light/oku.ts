// places-light'ın Google okuması (index.ts'ten ayrı: Deno testi `Deno.serve` açmadan sınar, bkz. oku_test.ts).
// #1379 KK1: bir kimlik için Google 404 + NOT_FOUND (#1390 KK1) bütün isteği düşürmez; o kimliğin yeri null, kimliği `bulunamayan`da.
// Başka Google hataları (5xx, kota 429) fırlatılır ve index.ts bugünkü gibi 502 döner. KK3: istek sayısı değişmez (her tekil
// kimlik bir Details isteği; 404'te fotoğraf isteği zaten gitmez), maske / SKU aynı.
import { googleBulunamadi, hafifDetay, type HafifYer } from '../_shared/google.ts';
import { topluOkuAyir } from '../_shared/oturum.ts';

export type LightSecenek = { sehir: boolean; saatler: boolean; foto: boolean; ozet: boolean; puansiz: boolean };

/**
 * `yerler` istenen tekil kimliklerle aynı sırada; bulunamayan kimliğin yeri null. `bulunamayan` o kimlikler (boş olabilir;
 * yalnız index.ts'in sayı logu için, #1390 KK3: cevaba girmez). İstemci: önbellek null kimliği oturum boyunca bellekte
 * hatırlar (#1390 KK2), tek kimlikli çağıranlar `if (!yer)` ile ele alır.
 */
export function lightOku(tekil: string[], oturum: string | undefined, s: LightSecenek): Promise<{ yerler: (HafifYer | null)[]; bulunamayan: string[] }> {
  // Oturum token'ı yalnızca ilk (seçilen) kayda bağlanır; oturumu kapatır.
  return topluOkuAyir(tekil, oturum, (id, o) => hafifDetay(id, { ...s, oturum: o }), googleBulunamadi);
}
