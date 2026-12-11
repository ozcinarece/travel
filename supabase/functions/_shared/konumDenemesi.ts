// #1407: Google'a bir place_id'nin konumunu sorma (Place Details Essentials, yalnız `location`) ve sonucun iki çağıranda
// (places-yenile, icerik-google `konum`) nasıl işleneceği. Kalıcı "yer yok" yalnız #1390 KK1 kuralıyla:
// HTTP 404 + gövdede `NOT_FOUND` (`googleBulunamadi`). Başka her hata (gövdesiz ya da başka durumlu 404, 5xx, kota, ağ)
// geçicidir: koordinat boşaltılmaz, kayıt işaretlenmez, sonraki koşuda yeniden denenir.
// Log ve dönen değerde yalnız etiket, hata türü ve HTTP durumu vardır; place_id, koordinat ya da Google metni basılmaz.
import { hataTuru } from './arkaPlan.ts';
import { GoogleHatasi, konumYenile } from './google.ts';
import { bosaltilanToplami, KONUM_MASKESI, konumAyikla, type YenilemeSonucu } from './placesYenile.ts';

type Rpc = (ad: string, arg?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;

/** HTTP durumu; Google'a hiç ulaşılamadıysa (ağ, anahtar eksik) `'ag'`. */
const hataDurumu = (e: unknown): number | 'ag' => (e instanceof GoogleHatasi ? e.durum : 'ag');

/**
 * #1407 KK2: places-yenile'nin tek place_id adımı. `sonuc` sayaçlarını günceller; döner: art arda hata sayacı sıfırlansın
 * mı (`sifirla`) ya da artsın mı, ve bu bir Google hatası mıydı.
 */
export async function yenilemeAdimi(rpc: Rpc, placeId: string, sonuc: YenilemeSonucu): Promise<{ artArda: 'sifirla' | 'artir'; google: boolean }> {
  let cevap: unknown;
  try {
    cevap = await konumYenile(placeId, KONUM_MASKESI);
  } catch (e) {
    sonuc.hatali += 1;
    console.error('places-yenile: google', hataTuru(e), hataDurumu(e));
    return { artArda: 'artir', google: true };
  }
  if (cevap === null) {
    // 404 + NOT_FOUND: place_id artık yok → koordinatı hemen boşalt (satır kalır); listeden de çıkar.
    sonuc.bulunamadi += 1;
    const { data: bos, error: bosHatasi } = await rpc('places_koordinat_bosalt', { p_place_id: placeId });
    if (bosHatasi) sonuc.hatali += 1;
    else sonuc.bosaltilan += bosaltilanToplami(bos);
    // #329 KK6: koordinatı boş satırlar da denendiği için 404 işaretlenir; bir daha denenmez, listede "Konum bulunamadı".
    const { error: isaretHatasi } = await rpc('places_bulunamadi', { p_place_id: placeId });
    if (isaretHatasi) sonuc.hatali += 1;
    return { artArda: 'sifirla', google: false };
  }
  const konum = konumAyikla(cevap);
  if (!konum) {
    sonuc.hatali += 1;
    return { artArda: 'artir', google: false };
  }
  const { data: yazilan, error: yazmaHatasi } = await rpc('places_koordinat_yenile', { p_place_id: placeId, p_lat: konum.lat, p_lng: konum.lng });
  if (yazmaHatasi) {
    sonuc.hatali += 1;
    return { artArda: 'artir', google: false };
  }
  sonuc.yenilenen += 1;
  sonuc.satir += typeof yazilan === 'number' ? yazilan : 0;
  return { artArda: 'sifirla', google: false };
}

export type IcerikKonumu = { place_id: string; lat: number; lng: number } | { place_id: string; hata: number };

/**
 * #1407 KK3: icerik-google `konum` işleminde tek place_id. `hata: 404` yalnız Google kimliği tanımıyorsa (NOT_FOUND);
 * gövdesiz ya da başka durumlu 404 places-light'taki gibi `502` döner, 5xx ve kota kendi durumuyla, ağ hatası `500`.
 * İçerik hattı (`scripts/icerik/il.mjs`) hatalı satıra konum yazmaz; satır ve içerik silinmez.
 */
export async function icerikKonumu(placeId: string): Promise<IcerikKonumu> {
  try {
    const cevap = await konumYenile(placeId, KONUM_MASKESI);
    if (cevap === null) return { place_id: placeId, hata: 404 };
    const konum = konumAyikla(cevap);
    return konum ? { place_id: placeId, ...konum } : { place_id: placeId, hata: 502 };
  } catch (e) {
    const durum = hataDurumu(e);
    console.error('icerik-google konum', hataTuru(e), durum);
    return { place_id: placeId, hata: durum === 'ag' ? 500 : durum === 404 ? 502 : durum };
  }
}
