// #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_Genel` · `_Uzak` · `_Kategori` · `_Secili` · `_PinDili`, not
// `nHarita40`): Yer ekle ve sihirbaz haritasında Google Haritalar tarzı yer gösterimi. v37 / v39 pin dilinin (kategori pini,
// yana ayrışma, bölge kümesi, yığın hapı) yerine geçer. Saf hesap: kategori görünümü (KK2), en sevilenler (KK2), ad ya da nokta
// yerleşimi ve ad önceliği (KK3–KK4), uzakta bölge adları (KK5), listende / otel (KK6). Hepsi eldeki listeden ve kendi konum
// verimizden; Google isteği yok, saklanan bir şey yok.
import { v40BolgeAdiPini, v40GooglePini, v40OtelPini, v40Pini } from '@/components/harita/cekirdek/pinler';
import { V40, v40AdKutusu, v40GovdeKutusu, v40Yaricap } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, HaritaProps, Konum } from '@/components/harita/tipler';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { bulunmaEkli, iyelikEkli } from '@/lib/ek';
import { bacakModu, kestirimYuruyusSn } from '@/schedule/tempo';
import { haritaV37, haritaV40 } from '@/theme';

import type { DigerYer } from './api';
import type { Bolge, V24Yer } from './haritaV24';
import { ilKategorisi, v37ErisimMetni, type V37Glif } from './haritaV37';

// ---------------------------------------------------------------- KK2 kategori görünümü

/** v40 pininin rengi ve beyaz glifi (glifler v37 ile aynı yollar: kanvas `Harita_v40_PinDili`). */
export type V40Gorunum = { renk: string; glif: V37Glif };

const IL_GORUNUMU: Record<IlKategori, V40Gorunum> = {
  doga: { renk: haritaV40.doga, glif: 'doga' },
  yemek: { renk: haritaV40.yemek, glif: 'yemek' },
  tatli_kahve: { renk: haritaV40.tatliKahve, glif: 'tatli_kahve' },
  tarih: { renk: haritaV40.tarih, glif: 'tarih' },
  // KK2: "Tarih ve Müze" aynı renk; Müze'nin çerçeve glifi (kanvas r48) kalır.
  muze: { renk: haritaV40.tarih, glif: 'muze' },
  carsi: { renk: haritaV40.carsi, glif: 'carsi' },
  // Kanvasta v40 rengi yok (tasarım bekliyor): v37 renkleri.
  aktivite: { renk: haritaV37.aktivite, glif: 'aktivite' },
  manzara: { renk: haritaV37.manzara, glif: 'manzara' },
};

/** Tanınmayan tür ("Diğer"): v37'deki gibi Lacivert + konum ikonu (kanvasta v40 karşılığı yok). */
export const V40_YEDEK: V40Gorunum = { renk: haritaV37.diger, glif: 'diger' };

/** KK2: yerin v40 görünümü — il kategorisi (yoksa birincil tipten tahmin; v37 `ilKategorisi` ile aynı kural). */
export function v40Gorunumu(kategori: string | null | undefined, primaryType?: string | null): V40Gorunum {
  const k = ilKategorisi(kategori, primaryType);
  return k ? IL_GORUNUMU[k] : V40_YEDEK;
}

/** Glif → v40 rengi (ekranların hazır v37 kategori pinlerini çevirmek için). */
const GLIF_RENGI: Record<V37Glif, string> = {
  doga: haritaV40.doga,
  yemek: haritaV40.yemek,
  tatli_kahve: haritaV40.tatliKahve,
  tarih: haritaV40.tarih,
  muze: haritaV40.tarih,
  carsi: haritaV40.carsi,
  aktivite: haritaV37.aktivite,
  manzara: haritaV37.manzara,
  diger: haritaV37.diger,
};

// ---------------------------------------------------------------- KK2 en sevilenler

/** KK2: il listesinde en üst sıradaki bu oran "en sevilen" (ilk ~%20). */
export const EN_SEVILEN_ORANI = 0.2;

/**
 * KK2: il listesinin en üst sıradaki ~%20'si (liste numarası `no` küçük olan; en az 1). Yalnız il listesinde (Google önerilerinde
 * sıra "sevilme" değil): `ilListesi` false ise boş. Kategori sekmesinden bağımsız (bütün il listesi üzerinden).
 */
export function enSevilenler(yerler: readonly Pick<V24Yer, 'place_id' | 'no'>[], ilListesi: boolean): ReadonlySet<string> {
  if (!ilListesi || yerler.length === 0) return new Set();
  const n = Math.max(1, Math.ceil(yerler.length * EN_SEVILEN_ORANI));
  return new Set([...yerler].sort((a, b) => a.no - b.no).slice(0, n).map((y) => y.place_id));
}

// ---------------------------------------------------------------- pin üreticileri

/** Öneri pini (kimlik `o:<place_id>`): başlangıçta `pin`; ad mı nokta mı `v40Yerlesim` karar verir. */
export function v40OneriPini(y: V24Yer & Konum, o: { enSevilen: boolean; listende?: boolean; z?: number }): HaritaPini {
  const g = v40Gorunumu(y.kategori, y.primary_type);
  const listende = !!o.listende;
  return v40Pini({ id: `o:${y.place_id}`, konum: { lat: y.lat, lng: y.lng }, renk: g.renk, glif: g.glif, ad: y.ad, bicim: listende ? 'listende' : 'pin', erisim: v37ErisimMetni(y.ad, listende), enSevilen: o.enSevilen, z: o.z });
}

/**
 * Ekranın hazır pinlerini (v24 otel daire / hapı, v37 kategori pini; arama sonucu, listedeki yerler) v40 diline çevirir: ev
 * rozetli → otel ("Otelin"), tikli kategori → listende, kategori → öneri pini (v40 rengi). Diğerleri (konum, Google yeri) aynen.
 */
export function v40eCevir(p: HaritaPini): HaritaPini {
  if ((p.tur === 'daire' || p.tur === 'hap') && p.hapRozet === 'ev') return v40OtelPini(p.id, p.konum, t('kesfet.v40.otelin'));
  if (p.tur !== 'kategori') return p;
  const glif = p.glif ?? 'diger';
  return v40Pini({ id: p.id, konum: p.konum, renk: GLIF_RENGI[glif], glif, ad: p.hapMetin ?? p.ad ?? '', bicim: p.hapRozet === 'tik' ? 'listende' : 'pin', erisim: p.erisim, z: p.z });
}

// ---------------------------------------------------------------- KK9b kategori seçiliyken Google yerleri

/** "Yakındaki diğer yerler"in haritadaki gri pininin kimlik öneki (`d:<place_id>`). */
export const DIGER_PIN_ONEKI = 'd:';
export const digerPinKimligi = (placeId: string) => `${DIGER_PIN_ONEKI}${placeId}`;
/** Gri pinin yeri (`place_id`); gri pin değilse null. */
export const digerPiniYeri = (pinId: string): string | null => (pinId.startsWith(DIGER_PIN_ONEKI) ? pinId.slice(DIGER_PIN_ONEKI.length) : null);

/**
 * KK9b (kanvas `Harita_v40_Kategori`): kategori seçiliyken zeminin Google yer etiketleri (`poi`) kapanır — o kategorinin Google
 * yerleri yalnız listede zaten çekilmiş "Yakındaki diğer yerler"den gri pin olarak çizilir (yeni istek yok). "Hepsi"de (`null`)
 * zemin bugünkü gibi. Haritadan ekleme olmayan ekranda (`haritadan` yok) açık stil.
 */
export function v40HaritaStili(haritadan: boolean, kategori: IlSekmesi): HaritaProps['stil'] {
  if (!haritadan) return undefined;
  return kategori === null ? 'haritadan' : 'haritadanKategori';
}

/**
 * KK9b: haritadaki gri Google pinleri — listedeki "Yakındaki diğer yerler" satırlarının aynısı, aynı sırada (liste = harita).
 * Yalnız kategori seçiliyken (`kategori` null değil); "Hepsi"de Google yerleri zeminde, pin yok. `haric`: haritada başka biçimde
 * gösterilen yer (dokunulup kırmızı damlayla seçilen Google yeri). Ad ve konum yalnız ekranda (PRD §7).
 */
export function v40DigerPinleri(satirlar: readonly DigerYer[], kategori: IlSekmesi, haric: string | null = null): HaritaPini[] {
  if (kategori === null) return [];
  return satirlar
    .filter((y) => y.place_id !== haric && Number.isFinite(y.lat) && Number.isFinite(y.lng))
    .map((y) => v40GooglePini(digerPinKimligi(y.place_id), { lat: y.lat, lng: y.lng }, y.ad, t('kesfet.v40.googleYeriEtiket', { ad: y.ad })));
}

/** KK9b: haritadaki gri Google işaretleri (ad + gri pin ya da gri nokta) — `d:` kimlikli. */
export function v40GoogleIsaretleri(pinler: readonly HaritaPini[]): HaritaPini[] {
  return pinler.filter((p) => p.tur === 'v40' && p.id.startsWith(DIGER_PIN_ONEKI) && (p.v40Bicim === 'google' || p.v40Bicim === 'googleNokta'));
}

// ---------------------------------------------------------------- KK5 bölge adları

/** Bölge adı pininin kimlik öneki (dokunulmaz). */
export const BOLGE_ADI_ON = 'ba:';

/**
 * KK5 (kanvas `Harita_v40_Uzak`): uzakta bölgelerin adı büyük gri harfle ("ABANT"), bölgenin konumlu yerlerinin ortasında. Sayı
 * balonu ve küme yok; bölge adı engel olur, sığmazsa (öncelikli bir ada ya da pine biniyorsa) yerleşimde düşer.
 */
export function bolgeAdiPinleri(bolgeler: readonly Bolge[], yerler: readonly V24Yer[]): HaritaPini[] {
  const ile = new Map(yerler.map((y) => [y.place_id, y] as const));
  return bolgeler.flatMap((b) => {
    const noktalar = b.yerler.flatMap((id) => {
      const y = ile.get(id);
      return y && typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : [];
    });
    if (noktalar.length === 0) return [];
    const konum = { lat: noktalar.reduce((a, n) => a + n.lat, 0) / noktalar.length, lng: noktalar.reduce((a, n) => a + n.lng, 0) / noktalar.length };
    return [v40BolgeAdiPini(`${BOLGE_ADI_ON}${b.id}`, konum, b.ad.toLocaleUpperCase('tr'))];
  });
}

// ---------------------------------------------------------------- KK3 · KK4 · KK5 yerleşim

type Kutu = { x1: number; y1: number; x2: number; y2: number };
/** #1291 KK4: noktanın gerçek konumundan en çok bu kadar kayar (pt; kayma vektörünün uzunluğu). */
export const NOKTA_KAYMA_SINIRI = 20;
/**
 * Noktanın denenecek kaymaları (pt; y aşağı): yerinde, sonra adın / pinin dışına ve aynı konumdaki noktadan ayrı. #1291 KK4:
 * hiçbiri `NOKTA_KAYMA_SINIRI`nı geçmez (14 pt'lik çapraz 19,8 pt; 20 pt'de yalnız dikey / yatay). Yer yoksa nokta yerinde kalır
 * ve adların / pinlerin altında çizilir (`v40Z`: nokta 100, ad + pin 500 ve üstü). #1326: zorunlu adın / gövdenin altındaki
 * nokta için `zorunluKayma` (32 pt, sonra kutunun kenarı).
 */
const KAYMA_ADAYLARI: [number, number][] = [
  [0, 0],
  [7, 0],
  [-7, 0],
  // Halkalar: önce dikey (ad satırının dışı), sonra yatay ve çapraz.
  ...[14, 20].flatMap((r) => [[0, r], [0, -r], [r, 0], [-r, 0], [r, r], [-r, r], [r, -r], [-r, -r]] as [number, number][]),
];
export const NOKTA_KAYMALARI: readonly (readonly [number, number])[] = KAYMA_ADAYLARI.filter(([dx, dy]) => Math.hypot(dx, dy) <= NOKTA_KAYMA_SINIRI);
/**
 * #1326 KK1: zorunlu bir öğenin (seçili, otel, listende) adı ya da gövdesiyle çakışan nokta için kayma sınırı (pt). Öteki
 * noktalar için `NOKTA_KAYMA_SINIRI` (20 pt) aynen kalır.
 */
export const ZORUNLU_NOKTA_KAYMA_SINIRI = 32;
/** #1326 KK1: nokta zorunlu kutunun kenarının bu kadar dışına taşınır (pt). */
const ZORUNLU_KENAR_PAYI = 2;
/** #1326 KK1: 20 pt'de yer yoksa denenecek geniş halkalar (pt; hepsi `ZORUNLU_NOKTA_KAYMA_SINIRI` içinde). */
const ZORUNLU_HALKALAR: [number, number][] = [24, 28, 32].flatMap((r) => {
  const c = Math.floor(r / Math.SQRT2);
  return [[0, r], [0, -r], [r, 0], [-r, 0], [c, c], [-c, c], [c, -c], [-c, -c]] as [number, number][];
});
/** Bölge adının denenecek dikey kaymaları (pt; y aşağı): ortası, sonra yukarı / aşağı. */
const BOLGE_ADI_KAYMALARI = [0, -20, 20, -36, 36];
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

/**
 * KK4: ad önceliği — seçili > otel > listende > (uzakta bölge adı) > en sevilen > öneri. Aynı sınıfta liste sırası (`z` büyük =
 * listede önde), sonra kimlik. Google'ın kendi yerleri taban haritada, hepsinin altında (öncelik en düşük); KK9b'nin gri Google
 * pinleri de en sonda.
 */
export function v40Onceligi(p: HaritaPini, seciliId: string | null): number {
  if (p.id === seciliId) return 100;
  switch (p.v40Bicim) {
    case 'otel':
      return 90;
    case 'listende':
      return 80;
    case 'bolgeAdi':
      return 70;
    // KK9b: Google yerleri en sonda (adları önerilerin adını ve noktasını hiç kapatmaz).
    case 'google':
      return 20;
    default:
      return p.enSevilen ? 60 : 40;
  }
}

/** #1323: görünen alanın batı ve doğu boylamı ve haritanın eni (px): `v40Yerlesim`'de ad ekranın kenarından taşmasın. */
export type V40Ekran = { bati: number; dogu: number; en: number };

/** #1323: görünen bölgeden (merkez ± boylam açıklığının yarısı) `V40Ekran`; bölge ya da en bilinmiyorsa yok. */
export function v40Ekrani(bolge: Pick<HaritaBolgesi, 'merkez' | 'lngDelta'> | null, en: number): V40Ekran | null {
  if (!bolge || !(bolge.lngDelta > 0) || !(en > 0)) return null;
  return { bati: bolge.merkez.lng - bolge.lngDelta / 2, dogu: bolge.merkez.lng + bolge.lngDelta / 2, en };
}

/**
 * KK3 · KK4 · KK5 (kanvas `Harita_v40_Genel` · `_Uzak` · `_PinDili`): v40 pinlerinin ad ya da nokta kararı. Ekran koordinatı
 * yalnız ölçekten (pt / boylam derecesi; `ayrismaOlcegi`, oktavın 1/16'sına yuvarlı) — kaydırmada yeniden hesap yok, pinler
 * titremez; yakınlaşınca yeniden hesaplanır ve daha çok ad çıkar.
 * - Öncelik sırasıyla (`v40Onceligi`) yerleşir. Seçili damla + adı, otel ve listende her zoomda adlıdır (ad sağda, sığmazsa solda;
 *   ikisi de doluysa yine sağda: bunlar hiç gizlenmez).
 * - Öneri: dairesi ve adı (sağda, olmazsa solda) yerleşmiş hiçbir şeye ve henüz yerleşmemiş başka bir yerin noktasına binmiyorsa
 *   ad + pin; binmiyor yeri yoksa 12 pt nokta (adsız). Uzakta (`uzak`) yalnız en sevilenler ad dener; diğer her öneri nokta.
 * - Bölge adı (uzakta) yerleşmiş bir şeye binerse düşer (öneri değil).
 * - HİÇBİR ÖNERİ GİZLENMEZ: her öneri ya ad + pin ya da nokta olarak döner (KK3). Noktalar birbirine binebilir (12 pt, aynı
 *   konumda iki yer), adlara ve pinlere binmez.
 * v40 olmayan pinler (konum, dokunulan Google yeri) olduğu gibi geçer. `olcek` yoksa (bölge henüz bilinmiyor) öneriler nokta.
 * - #1323 `ekran` (görünen alanın batı / doğu boylamı ve haritanın eni, px): dairesi ekranda olan pinin adı ekranın kenarından
 *   taşmaz. Öneri: sağa sığmayan ad sola döner, sola da sığmazsa yer noktaya iner. Otel / listende (hiç nokta olmaz): ekrana
 *   sığan yan seçilir. Dairesi ekranın dışındaki pin (kaydırınca girecek) eski kurala göre. Verilmezse kenar bilinmez.
 */
export function v40Yerlesim(o: { pinler: readonly HaritaPini[]; olcek: number | null; uzak: boolean; seciliId?: string | null; ekran?: V40Ekran | null }): HaritaPini[] {
  const seciliId = o.seciliId ?? null;
  const v40 = o.pinler.filter((p) => p.tur === 'v40');
  if (v40.length === 0) return [...o.pinler];
  const olcek = o.olcek;
  if (!olcek) {
    return o.pinler.map((p) => (p.tur === 'v40' && (p.v40Bicim === 'pin' || p.v40Bicim === 'google') && p.id !== seciliId ? noktaya(p) : p));
  }
  const pxLng = olcek;
  const pxLat = pxLng / Math.max(0.01, Math.cos((v40[0].konum.lat * Math.PI) / 180));
  const xy = (p: HaritaPini) => ({ x: p.konum.lng * pxLng, y: -p.konum.lat * pxLat });
  // #1323: ad ekranın kenarından taşmıyor mu (ekranın gerçek ölçeğiyle; yerleşim ölçeği 1/16 oktava yuvarlı).
  const ekran = o.ekran && o.ekran.en > 0 && o.ekran.dogu > o.ekran.bati ? o.ekran : null;
  const ekranda = (g: HaritaPini, solda: boolean) => {
    if (!ekran) return true;
    const sx = ((g.konum.lng - ekran.bati) / (ekran.dogu - ekran.bati)) * ekran.en;
    if (sx < 0 || sx > ekran.en) return true;
    const k = v40AdKutusu(g, sx, 0, solda);
    return k.x1 >= 0 && k.x2 <= ekran.en;
  };
  const sirali = v40
    .map((p, i) => ({ p, i, oncelik: v40Onceligi(p, seciliId) }))
    .sort((a, b) => b.oncelik - a.oncelik || (b.p.z ?? 0) - (a.p.z ?? 0) || a.p.id.localeCompare(b.p.id));
  // Yerleşmemiş yerlerin noktası (12 pt) da engel: bir ad başka bir yerin üstüne binmez.
  const bekleyenNokta = new Map<string, Kutu>();
  for (const { p } of sirali) {
    // KK9b: gri Google pinleri önerilerin adına engel değil (öncelik en düşük; öneriler önce yerleşir).
    if (p.v40Bicim === 'bolgeAdi' || p.v40Bicim === 'google') continue;
    const n = xy(p);
    bekleyenNokta.set(p.id, v40GovdeKutusu({ v40Bicim: 'nokta' }, n.x, n.y));
  }
  const yerlesen: Kutu[] = [];
  // Nokta olmayan yerleşmiş kutular (ad, pin, damla, bölge adı) ve yerleşmiş noktaların merkezi.
  const yaziGovde: Kutu[] = [];
  // #1326: zorunlu öğelerin (seçili, otel, listende) ad ve gövde kutuları; altlarındaki nokta 32 pt'ye kadar kayar.
  const zorunluKutular: Kutu[] = [];
  const noktalar: { x: number; y: number }[] = [];
  const koy = (...k: Kutu[]) => {
    yerlesen.push(...k);
    yaziGovde.push(...k);
  };
  const zorunluKoy = (...k: Kutu[]) => {
    koy(...k);
    zorunluKutular.push(...k);
  };
  const binen = (k: Kutu, kendi: string) => [...bekleyenNokta].filter(([id, y]) => id !== kendi && cakisir(k, y)).length + yerlesen.filter((y) => cakisir(k, y)).length;
  const bos = (k: Kutu, kendi: string) => !yerlesen.some((y) => cakisir(k, y)) && ![...bekleyenNokta].some(([id, y]) => id !== kendi && cakisir(k, y));
  const sonuc = new Map<string, HaritaPini | null>();
  for (const { p } of sirali) {
    const n = xy(p);
    bekleyenNokta.delete(p.id);
    const secili = p.id === seciliId;
    if (secili) {
      // KK7: damla ve kırmızı adı her zaman.
      const g = { ...p, secili: true };
      zorunluKoy(v40GovdeKutusu(g, n.x, n.y));
      if (g.hapMetin) zorunluKoy(v40AdKutusu(g, n.x, n.y, false));
      sonuc.set(p.id, p.ad || p.v40Bicim !== 'pin' ? p : { ...p, ad: p.hapMetin });
      continue;
    }
    if (p.v40Bicim === 'bolgeAdi') {
      // Bölgenin ortası çoğu zaman kendi yerlerinin üstünde: önce ortası, sonra biraz yukarısı / aşağısı (yazı bir yere binmesin).
      const dy = BOLGE_ADI_KAYMALARI.find((d) => bos(v40GovdeKutusu(p, n.x, n.y + d), p.id));
      if (dy === undefined) sonuc.set(p.id, null);
      else {
        koy(v40GovdeKutusu(p, n.x, n.y + dy));
        sonuc.set(p.id, dy === 0 ? p : { ...p, konum: { lat: p.konum.lat - dy / pxLat, lng: p.konum.lng } });
      }
      continue;
    }
    const zorunlu = p.v40Bicim === 'otel' || p.v40Bicim === 'listende';
    const govde = v40GovdeKutusu(p, n.x, n.y);
    const ad = p.ad ?? p.hapMetin ?? '';
    if (zorunlu) {
      zorunluKoy(govde);
      if (!ad) {
        sonuc.set(p.id, p);
        continue;
      }
      const g = { ...p, ad };
      const sag = v40AdKutusu(g, n.x, n.y, false);
      const sol = v40AdKutusu(g, n.x, n.y, true);
      // Her iki yan doluysa (zorunlu ad) daha az yere binen yan; altında kalan nokta sonra adın dışına kaydırılır. #1323: yalnız
      // bir yan ekrana sığıyorsa o yan.
      const sagda = ekranda(g, false);
      const solEkranda = ekranda(g, true);
      const solda =
        sagda !== solEkranda ? solEkranda : bos(sag, p.id) ? false : bos(sol, p.id) ? true : binen(sol, p.id) < binen(sag, p.id);
      zorunluKoy(solda ? sol : sag);
      sonuc.set(p.id, adli(g, solda));
      continue;
    }
    // Öneri: uzakta yalnız en sevilenler ad dener (KK5).
    const dener = !!ad && (!o.uzak || !!p.enSevilen);
    if (dener && bos(govde, p.id)) {
      const g = { ...p, ad };
      const sag = v40AdKutusu(g, n.x, n.y, false);
      const sol = v40AdKutusu(g, n.x, n.y, true);
      // #1323: ekranın kenarından taşan yan da dolu sayılır (sağa sığmayan ad sola, sola da sığmazsa nokta).
      const yer = bos(sag, p.id) && ekranda(g, false) ? 'sag' : bos(sol, p.id) && ekranda(g, true) ? 'sol' : null;
      if (yer) {
        koy(govde, yer === 'sag' ? sag : sol);
        sonuc.set(p.id, adli(g, yer === 'sol'));
        continue;
      }
    }
    // Nokta: bir ada / pine binerse ya da başka bir noktayla aynı yerdeyse biraz kaydırılır (iki yer tek nokta gibi görünmesin).
    const noktaKutusu = (dx: number, dy: number) => v40GovdeKutusu({ v40Bicim: 'nokta' }, n.x + dx, n.y + dy);
    const serbest = ([dx, dy]: readonly [number, number]) => {
      const k = noktaKutusu(dx, dy);
      return !yaziGovde.some((y) => cakisir(k, y)) && !noktalar.some((m) => Math.hypot(m.x - n.x - dx, m.y - n.y - dy) < 3);
    };
    // #1326: 20 pt'de yer yoksa yalnız zorunlu kutunun altındaki nokta için 32 pt ve kenara iğneleme.
    const [dx, dy] = NOKTA_KAYMALARI.find(serbest) ?? zorunluKayma(noktaKutusu, serbest, zorunluKutular, yaziGovde);
    const ham = noktaya(p);
    const nokta = dx || dy ? { ...ham, konum: { lat: ham.konum.lat - dy / pxLat, lng: ham.konum.lng + dx / pxLng } } : ham;
    yerlesen.push(v40GovdeKutusu(nokta, n.x + dx, n.y + dy));
    noktalar.push({ x: n.x + dx, y: n.y + dy });
    sonuc.set(p.id, nokta);
  }
  return o.pinler.flatMap((p) => {
    if (p.tur !== 'v40') return [p];
    const s = sonuc.get(p.id);
    return s ? [s] : [];
  });
}

/**
 * #1326 KK1 · KK2: 20 pt içinde boş yer bulamayan nokta. Zorunlu bir öğenin (seçili, otel, listende) adı ya da gövdesiyle
 * çakışmıyorsa yerinde kalır (#1291 kuralı). Çakışıyorsa:
 * - KK1: 32 pt içinde boş yer aranır — yakındaki zorunlu kutuların kenarlarının 2 pt dışı (gerçek konum hizasında) ve 24 · 28 ·
 *   32 pt'lik halkalar; en yakın boş aday seçilir.
 * - KK2: yoksa nokta çakıştığı zorunlu kutunun gerçek konuma en yakın kenarına yapışık çizilir (kutunun dışında, adı örtmeden).
 *   Öneri adına / pinine binen kenar seçilmez; hiçbiri olmazsa nokta yerinde kalır. Nokta hiçbir zaman gizlenmez.
 */
function zorunluKayma(
  noktaKutusu: (dx: number, dy: number) => Kutu,
  serbest: (k: readonly [number, number]) => boolean,
  zorunluKutular: readonly Kutu[],
  yaziGovde: readonly Kutu[],
): readonly [number, number] {
  const ilk = noktaKutusu(0, 0);
  const altinda = zorunluKutular.filter((z) => cakisir(ilk, z));
  if (altinda.length === 0) return [0, 0];
  const cx = (ilk.x1 + ilk.x2) / 2;
  const cy = (ilk.y1 + ilk.y2) / 2;
  const r = (ilk.x2 - ilk.x1) / 2 + ZORUNLU_KENAR_PAYI;
  // Kutunun dört kenarının dışı (noktanın merkezi kenardan yarıçap + 2 pt ötede), gerçek konum hizasında.
  const kenarlari = (z: Kutu): [number, number][] => [
    [0, z.y1 - r - cy],
    [0, z.y2 + r - cy],
    [z.x1 - r - cx, 0],
    [z.x2 + r - cx, 0],
  ];
  const uzaklik = ([dx, dy]: readonly [number, number]) => Math.hypot(dx, dy);
  const S = ZORUNLU_NOKTA_KAYMA_SINIRI;
  const yakin = zorunluKutular.filter((z) => cakisir(ilk, { x1: z.x1 - S, y1: z.y1 - S, x2: z.x2 + S, y2: z.y2 + S }));
  const adaylar = [...yakin.flatMap(kenarlari), ...ZORUNLU_HALKALAR].filter((k) => uzaklik(k) <= S + 1e-9).sort((a, b) => uzaklik(a) - uzaklik(b));
  const bulunan = adaylar.find(serbest);
  if (bulunan) return bulunan;
  // KK2: kenara iğnele — çakıştığı zorunlu kutuların kenarlarından, hiçbir adı örtmeyen (öneri adına / pinine hiç binmeyen,
  // en az zorunlu kutuya binen) ve gerçek konuma en yakın olanı. Hiçbiri daha iyi değilse nokta yerinde kalır.
  const zorunluSet = new Set(zorunluKutular);
  let enIyi: { k: readonly [number, number]; biner: number; d: number } = { k: [0, 0], biner: altinda.length, d: 0 };
  for (const k of altinda.flatMap(kenarlari)) {
    const kutu = noktaKutusu(k[0], k[1]);
    if (yaziGovde.some((y) => !zorunluSet.has(y) && cakisir(kutu, y))) continue;
    const biner = zorunluKutular.filter((z) => cakisir(kutu, z)).length;
    const d = uzaklik(k);
    if (biner < enIyi.biner || (biner === enIyi.biner && d < enIyi.d)) enIyi = { k, biner, d };
  }
  return enIyi.k;
}

/** Ad + pin hali: adın yanı açıkça yazılır (çekirdek v40 adını gizlemez, yalnız yerleştirir). */
function adli(p: HaritaPini, solda: boolean): HaritaPini {
  const { adSolda: _a, ...kalan } = p;
  return solda ? { ...kalan, adSolda: true } : kalan;
}

/** Öneri noktası: aynı renk, adsız (`hapMetin` kalır: seçilince damlanın adı). KK9b: gri Google pini gri noktaya iner. */
function noktaya(p: HaritaPini): HaritaPini {
  const { ad: _ad, adSolda: _a, ...kalan } = p;
  return p.v40Bicim === 'google' ? { ...kalan, v40Bicim: 'googleNokta', renk: haritaV40.googleNokta } : { ...kalan, v40Bicim: 'nokta' };
}

// ---------------------------------------------------------------- KK3 sayım

/** KK3: haritadaki öneri işaretleri (ad + pin, nokta ya da bu ekranda eklenen listende; seçili de) — `o:` kimlikli v40 pinleri; otel ve bölge adı hariç. */
export function v40OneriIsaretleri(pinler: readonly HaritaPini[]): HaritaPini[] {
  // Listedeki satır (bu ekranda eklenen, `listende`) ve seçili öneri de satırdır: ikisi de sayılır.
  return pinler.filter((p) => p.tur === 'v40' && p.id.startsWith('o:') && (p.v40Bicim === 'pin' || p.v40Bicim === 'nokta' || p.v40Bicim === 'listende'));
}

/** Yer kartı ve liste satırında "● En sevilen" (KK9 · KK10). */
export function enSevilenEtiketi(): string {
  return t('kesfet.v40.enSevilen');
}

// ---------------------------------------------------------------- #1291 KK2 yol tarifi modu

/**
 * #1291 KK2: yer kartının "Yol tarifi" linkindeki `travelmode`. Plan ve Gezi'deki bacak kuralıyla aynı (`bacakModu`): kartın
 * uzaklık metnindeki noktadan (otel, yoksa seyahat merkezi) yürüme kestirimi 40 dk'yı aşarsa `driving`, değilse `walking`.
 * Referans yoksa `walking` (yalnız kendi konum verimiz; Google isteği yok).
 */
export function yolTarifiModu(referans: Konum | null | undefined, yer: Konum): 'walking' | 'driving' {
  if (!referans) return 'walking';
  return bacakModu(referans, yer, { yuruyusSn: kestirimYuruyusSn(referans, yer), taksiSn: null, kestirim: true }).mod === 'taksi' ? 'driving' : 'walking';
}

/** v40 sabitleri dışa (testler ve görünüm aynı sayıları kullanır). */
export { V40 };

// ---------------------------------------------------------------- KK8 üst alan: bölge seçici · kategori çipleri

// ---------------------------------------------------------------- #1323 bölge kadrajı

const ortanca = (x: readonly number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
};

/**
 * #1323: bölge seçilince kadrajın noktaları. Kamera bölgenin ortasına (yerlerin enlem ve boylam ortancası) gelir, bütün yerler
 * kadrajın içinde kalır: ortancanın çevresinde her eksende en uzak yere kadar simetrik iki köşe. Sınır kutusunun ortası değil:
 * bölgenin yerlerinin çoğu bir kasabada, biri birkaç km ötedeyse kutunun ortası boş araziye düşer, kasabadakiler kadrajın bir
 * köşesine, alt sayfanın hemen üstüne sıkışırdı (koşu 21, Mudurnu). Ortanca kutunun ortasıysa (tek küme, iki yer) noktalar
 * olduğu gibi döner.
 */
export function bolgeKadrajNoktalari(noktalar: readonly Konum[]): Konum[] {
  if (noktalar.length < 3) return [...noktalar];
  const lat = noktalar.map((n) => n.lat);
  const lng = noktalar.map((n) => n.lng);
  const m = { lat: ortanca(lat), lng: ortanca(lng) };
  const [g, k, b, d] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)];
  const ESIK = 1e-9;
  if (Math.abs(m.lat - (g + k) / 2) < ESIK && Math.abs(m.lng - (b + d) / 2) < ESIK) return [...noktalar];
  const yLat = Math.max(m.lat - g, k - m.lat);
  const yLng = Math.max(m.lng - b, d - m.lng);
  return [
    { lat: m.lat - yLat, lng: m.lng - yLng },
    { lat: m.lat + yLat, lng: m.lng + yLng },
  ];
}

/** #1323: kenardaki pin dairesinin ekranın kenarına en az uzaklığı (px). */
export const KADRAJ_KENARI = 16;

/**
 * #1323: bölge kadrajının yan payı (px; solda ve sağda aynı): bölgedeki pinlerin en büyük dairesinin yarıçapı + 16 pt — ada göre
 * değil, sabit (öneri pini 28, listende 29). Kenardaki yerin adı payla değil yerleşimle ekranda kalır: sağa sığmayan ad sola
 * döner, sola da sığmazsa yer noktaya iner (`v40Yerlesim` `ekran`). Ada göre pay (162'ye kadar) dar telefonda yatay sığdırma
 * alanını 80 px'e indiriyor, bölge il görünümüne düşüyordu. İki yan eşit: bölgenin ortası kadrajın ortasında.
 */
export function bolgeKadrajYanPayi(pinler: readonly Pick<HaritaPini, 'v40Bicim'>[]): number {
  return KADRAJ_KENARI + pinler.reduce((m, p) => Math.max(m, v40Yaricap(p)), V40.pin / 2);
}

/**
 * KK8 · KK8b (kanvas `Harita_v40_BolgeSecici`, not `nHarita40b`): bölge seçicinin satırları — bugünkü bölge haplarıyla aynı kaynak
 * (`bolgeHapSatiri`, #1049): sayılar hapınkiyle aynı. İlk satır "Tüm {il}" ("N öneri · N bölge"), sonra bölgeler öneri sayısına
 * göre çoktan aza (eşitlikte hap sırası). Bölgede listede yer varsa "· 2'si listende". "Bu alanda" (elle gezinme) bilgisi satır değil.
 */
export type BolgeSeciciSatiri = { id: string; ad: string; alt: string; noktalar: Konum[] };

export function bolgeSeciciSatirlari(p: {
  haplar: readonly { id: string; sayi: number; noktalar: Konum[] }[];
  bolgeler: readonly Bolge[];
  ilAdi: string;
  listede: (placeId: string) => boolean;
}): { tum: BolgeSeciciSatiri | null; bolgeler: BolgeSeciciSatiri[] } {
  const adlar = new Map(p.bolgeler.map((b) => [b.id, b] as const));
  const bolgeHaplari = p.haplar.filter((h) => adlar.has(h.id));
  const tumHap = p.haplar.find((h) => h.id === 'tum');
  const tum = tumHap
    ? { id: 'tum', ad: t('kesfet.v40.secici.tum', { il: p.ilAdi }), alt: t('kesfet.v40.secici.tumAlt', { n: tumHap.sayi, b: bolgeHaplari.length }), noktalar: tumHap.noktalar }
    : null;
  const bolgeler = bolgeHaplari
    .map((h, i) => ({ h, i }))
    .sort((a, b) => b.h.sayi - a.h.sayi || a.i - b.i)
    .map(({ h }) => {
      const b = adlar.get(h.id)!;
      const listedeki = b.yerler.filter((id) => p.listede(id)).length;
      const alt = listedeki > 0 ? t('kesfet.v40.secici.bolgeAltListede', { n: h.sayi, listede: iyelikEkli(listedeki) }) : t('kesfet.v40.secici.bolgeAlt', { n: h.sayi });
      return { id: h.id, ad: v40BolgeAdi(b.ad, p.ilAdi), alt, noktalar: h.noktalar };
    });
  return { tum, bolgeler };
}

/**
 * KK8 · not `nHarita40b` ("Ad: satırda ve hapta aynı"): seçicide ve hapta merkez bölge "{il} Merkez" (Bolu Merkez), diğerleri
 * yalnız bölge adı (Abant). Haritadaki bölge adları (KK5) bu işten etkilenmez.
 */
export function v40BolgeAdi(ad: string, ilAdi: string): string {
  const merkez = t('kesfet.v24.merkez');
  return ad.toLocaleLowerCase('tr') === merkez.toLocaleLowerCase('tr') && ilAdi ? t('kesfet.v40.secici.merkez', { il: ilAdi }) : ad;
}

/** KK8 · KK8d: arama kutusunun metni — "Bolu Merkez'de ara", "Abant'ta ara"; ek kurulamazsa (harfle bitmeyen ad) eksiz. */
export function v40AramaMetni(bolgeAdi: string): string {
  return t('kesfet.v40.ara', { yer: bulunmaEkli(bolgeAdi) ?? bolgeAdi });
}

/**
 * KK8 (kanvas `Harita_v40_Genel`): üst alandaki kategori çiplerinin sırası — Hepsi, Yemek, Kahve, Tarih, Doğa, Çarşı. Yalnız dolu
 * kategoriler (bugünkü sekmelerle aynı kural). Ürün kararı 3: çipi olmayan kategoriler (Müze, Aktivite, Manzara) yalnız "Hepsi"de
 * görünür; yeni çip eklenmez (tasarım bekliyor).
 */
export type V40CipKategori = 'yemek' | 'tatli_kahve' | 'tarih' | 'doga' | 'carsi';
const CIP_SIRASI: readonly V40CipKategori[] = ['yemek', 'tatli_kahve', 'tarih', 'doga', 'carsi'];
export function v40CipSirasi(dolu: readonly IlKategori[]): V40CipKategori[] {
  return CIP_SIRASI.filter((k) => dolu.includes(k));
}
