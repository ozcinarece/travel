// #902 / #915: il satırının "+ Ekle" zinciri (adımlar 1–4, açıklama `ilYeriCoz.ts`'te). Ayrı dosya: davet girişi
// (#550 KK2, 500 KB gzip bütçesi) `ilOnerileri` üzerinden yalnız `ilYeriCoz.ts`'i çeker; buradaki kod yalnız Keşfet'te.
import { mesafeM } from '@/components/harita/geo';

import { adHamSozcukleri, BENZER_YER_M } from './benzerYer';
import { dene, durduranHata, ilYeriKonumu, konumGecerli, type Cozucu, type EklenecekYer, type IlSatiri } from './ilYeriCoz';

export { ilYeriKonumu, type Cozucu, type EklenecekYer, type IlSatiri } from './ilYeriCoz';

/** #915 KK7: çözme zincirinin üst süresi; aşılırsa bağlantı hatası gibi ("Bağlantı yok." + "Tekrar dene"). */
export const COZUM_SURESI_MS = 8000;

export class CozumZamanAsimi extends Error {
  constructor() {
    super('cozum zaman asimi');
    this.name = 'CozumZamanAsimi';
  }
}

/** #915 KK7: `is` `ms` içinde bitmezse `CozumZamanAsimi` ile düşer (geç gelen sonuç yok sayılır). */
export function sureyleSinirla<T>(is: Promise<T>, ms = COZUM_SURESI_MS): Promise<T> {
  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  const sure = new Promise<never>((_, red) => {
    zamanlayici = setTimeout(() => red(new CozumZamanAsimi()), ms);
  });
  return Promise.race([is, sure]).finally(() => clearTimeout(zamanlayici));
}

/**
 * #1376 KK4: zaman aşımı zinciri durdurmaz (`sureyleSinirla` yalnız beklemeyi keser). Aynı anahtarın zinciri hâlâ sürüyorsa
 * yenisi başlamaz, sürenin sonucu beklenir (Google'a ikinci istek dizisi gitmez); zincir bitince (başarı ya da hata) silinir.
 */
export function surenZincir<T>(suren: Map<string, Promise<T>>, anahtar: string, baslat: () => Promise<T>): Promise<T> {
  const eski = suren.get(anahtar);
  if (eski) return eski;
  const is = baslat();
  suren.set(anahtar, is);
  const sil = () => {
    if (suren.get(anahtar) === is) suren.delete(anahtar);
  };
  is.then(sil, sil);
  return is;
}

/** IDs Only'nin farklı kimliği için ad doğrulaması: genel ekler atılmadan sözcüklerden biri ötekini kapsar. */
export function adDogrula(a: string, b: string): boolean {
  const x = new Set(adHamSozcukleri(a));
  const y = new Set(adHamSozcukleri(b));
  if (x.size === 0 || y.size === 0) return false;
  return [...x].every((s) => y.has(s)) || [...y].every((s) => x.has(s));
}

/**
 * #915: çözüm kesin sonuçsuz kaldı — bir adım geçici bir Google hatası (502 / 500; bağlantı ve sınır dışında) aldı ya da
 * kimlik aramasının merkezi henüz yok. "Bulunamadı" sayılmaz, not edilmez; çağıran "Eklenemedi." ve "Tekrar dene" gösterir.
 */
export class GeciciCozumHatasi extends Error {
  constructor() {
    super('il yeri gecici cozulemedi');
    this.name = 'GeciciCozumHatasi';
  }
}

/**
 * null: Google bulamadı — kimlik araması cevap verdi (boş da olabilir) ve hiçbir adım hata almadı (eklenmez; çağıran
 * "Bu yer bulunamadı." gösterir). #915 KK6: yalnız bu sonuç `c.bulunamayan`a yazılır. Geçici hata ya da merkez yoksa
 * `GeciciCozumHatasi`.
 */
export async function ilYeriniCoz(y: IlSatiri, c: Cozucu): Promise<EklenecekYer | null> {
  if (y.place_id && c.bulunamayan?.has(y.place_id)) return null;
  const sonuc = await zincir(y, c);
  if (!sonuc && y.place_id) c.bulunamayan?.add(y.place_id);
  return sonuc;
}

async function zincir(y: IlSatiri, c: Cozucu): Promise<EklenecekYer | null> {
  const konum = konumGecerli(y.lat, y.lng) ? { lat: y.lat as number, lng: y.lng as number } : null;
  // Durdurmayan (geçici) bir hata görüldü mü: görüldüyse sonuçsuz zincir "bulunamadı" sayılmaz.
  let gecici = false;
  const izle = <A extends unknown[], T>(is: (...a: A) => Promise<T>) => (...a: A) =>
    is(...a).catch((e: unknown) => {
      if (!durduranHata(e)) gecici = true;
      throw e;
    });
  const sonucsuz = () => {
    if (gecici) throw new GeciciCozumHatasi();
    return null;
  };
  // 1–2: kimlikli satırın konumu (ortak yardımcı, #1151 KK1).
  const kendi = await ilYeriKonumu(y, izle(c.hafif));
  if (kendi) return kendi;

  const merkez = konum ?? c.merkez;
  if (!merkez) throw new GeciciCozumHatasi();
  const metin = c.ilAdi ? `${y.ad.trim()}, ${c.ilAdi}` : y.ad.trim();
  const idler = (await dene(() => izle(c.kimlik)(metin, merkez))) ?? [];
  // Google satırın kendi kimliğini döndürdüyse başka bir yer alınmaz (konumu yukarıda alınamadı: çözülemedi).
  if (y.place_id && idler.includes(y.place_id)) return sonucsuz();
  for (const yeni of idler) {
    const h = await dene(() => izle(c.hafif)(yeni));
    if (!h || !konumGecerli(h.lat, h.lng)) continue;
    const dogru = konum ? mesafeM(konum, { lat: h.lat, lng: h.lng }) <= BENZER_YER_M : adDogrula(y.ad, h.ad);
    if (dogru) return { place_id: yeni, primary_type: y.primary_type ?? h.primary_type, lat: h.lat, lng: h.lng, yol: 'kimlik' };
  }
  return sonucsuz();
}
