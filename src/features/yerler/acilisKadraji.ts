// #1057 ek (a) (Ürün, #1056 3 Aralık 10:45; test kullanıcısı koşu 7): Yer ekle ve sihirbazın il haritası ("Tüm {il}") açılış
// kadrajı = o ilin öneri yerlerinin sınır kutusu + her yanda %10 dolgu. İl dışına düşen yer (içerikteki "merkeze_km"den çok uzak:
// yanlış konum) kutuya girmez; pini haritada kalır. Ürün (4 Aralık): kutu ilin bütün önerilerini kapsar ve onlara ortalanır;
// dikey ekranda kenarda komşu ilin görünmesi sorun değil. Saf hesap: eldeki listeden ve kendi konum verimizden; Google isteği yok.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';

/** Sınır kutusunun her yanına eklenen pay (kutu açıklığının oranı). */
export const KADRAJ_DOLGU = 0.1;
/**
 * İl dışı payı: yer, il merkezine içerikteki "merkeze_km"sinden bu kadar (km) ve %50'den fazla uzaksa il dışında sayılır
 * (Bolu'da Göynük 79 km → 125 km'ye kadar il içi; "merkeze_km 0" yer 25 km'ye kadar).
 */
export const IL_DISI_PAY_KM = 25;

/** İl merkezi: içerikte "merkeze_km"si en çok bu kadar (km) olan yerler il merkezindedir. */
export const IL_MERKEZI_KM = 2;

type KadrajYeri = { lat: number | null; lng: number | null; merkeze_km?: number | null };

const ortanca = (x: readonly number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
};

/**
 * #1057 ek (öz-inceleme, Ürün 4 Aralık): il dışı süzgecinin merkezi il merkezidir, gezinin merkezi değil ("merkeze_km" il merkezine
 * uzaklık; "Mudurnu" gezisinde Bolu şehrindeki yerler kutudan çıkmasın). İl merkezi = "merkeze_km"si ≤ 2 olan konumlu yerlerin
 * ortancası (yanlış konumlu tek yer onu kaydırmaz). Böyle yer yoksa `yedek` (gezi merkezi).
 */
export function ilMerkezi(yerler: readonly KadrajYeri[], yedek: Konum | null): Konum | null {
  const merkezde = yerler.filter((y): y is KadrajYeri & Konum => typeof y.lat === 'number' && typeof y.lng === 'number' && typeof y.merkeze_km === 'number' && y.merkeze_km <= IL_MERKEZI_KM);
  if (merkezde.length === 0) return yedek;
  return { lat: ortanca(merkezde.map((y) => y.lat)), lng: ortanca(merkezde.map((y) => y.lng)) };
}

/** Yer il içinde mi (`merkez` il merkezi): merkez ya da "merkeze_km" bilinmiyorsa evet. */
export function ilIcindeMi(y: KadrajYeri & Konum, merkez: Konum | null): boolean {
  if (!merkez || typeof y.merkeze_km !== 'number') return true;
  const km = mesafeM(merkez, y) / 1000;
  return km <= Math.max(y.merkeze_km + IL_DISI_PAY_KM, y.merkeze_km * 1.5);
}

/**
 * Açılış kadrajının noktaları: il içindeki konumlu yerlerin sınır kutusu, her yanda açıklığın %10'u kadar büyütülmüş — güneybatı
 * ve kuzeydoğu köşesi (harita bu iki noktaya sığar, ortası kutunun ortası). Tek konum (ya da hepsi aynı yerde) tek nokta; konumlu
 * yer yoksa boş. İl içi, il merkezine göre (`merkez`: `ilMerkezi` ile ilin bütün listesinden — kategori süzülse de aynı merkez).
 * Hiçbir yer il içinde kalmazsa bütün konumlu yerler kullanılır.
 */
export function acilisNoktalari(yerler: readonly KadrajYeri[], merkez: Konum | null): Konum[] {
  const konumlu = yerler.filter((y): y is KadrajYeri & Konum => typeof y.lat === 'number' && typeof y.lng === 'number');
  const icerde = konumlu.filter((y) => ilIcindeMi(y, merkez));
  const noktalar = icerde.length > 0 ? icerde : konumlu;
  if (noktalar.length === 0) return [];
  const lat = noktalar.map((n) => n.lat);
  const lng = noktalar.map((n) => n.lng);
  const [g, k, b, d] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)];
  if (g === k && b === d) return [{ lat: g, lng: b }];
  const pLat = (k - g) * KADRAJ_DOLGU;
  const pLng = (d - b) * KADRAJ_DOLGU;
  return [
    { lat: g - pLat, lng: b - pLng },
    { lat: k + pLat, lng: d + pLng },
  ];
}
