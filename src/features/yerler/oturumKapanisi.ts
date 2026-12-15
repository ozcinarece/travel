// #1543: Autocomplete oturumunu kapatan Details isteği ve jetonun yenilenip yenilenmeyeceği (#1541 `finally` kalıbının ortak hali).
import { GunlukSinir } from './api';

/** Seçimin Details isteği oturumu kapattı mı (`detayIstegi` yazar, çağıran `finally`'de okur). */
export type OturumKapanisi = { kapandi: boolean };

/**
 * #1543 KK1–KK2: seçimin Details isteğini (places-light / places-full) gönderir ve oturumun kapanıp kapanmadığını `k.kapandi`ye
 * yazar. İstek Google'a gittiyse (başarılı, hatalı ya da boş sonuçlu) oturum kapandı; çağıran jetonu kendi `finally`'sinde
 * yeniler. Yenileme ekranın diğer durum değişiklikleriyle aynı anda yapılır: ara çizimde aynı metin için fazladan öneri isteği
 * gitmez. İstisna `GunlukSinir` (429): sunucu `sinirKontrol` ile Google'dan önce reddeder, Details gitmez, jeton korunur.
 * Google'ın kendi kota hatası Edge Function'dan 502 döner, buraya düşmez.
 */
export async function detayIstegi<T>(k: OturumKapanisi, istek: () => Promise<T>): Promise<T> {
  try {
    const sonuc = await istek();
    k.kapandi = true;
    return sonuc;
  } catch (e) {
    k.kapandi = !(e instanceof GunlukSinir);
    throw e;
  }
}
