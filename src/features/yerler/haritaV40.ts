// #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_Genel` · `_Uzak` · `_Kategori` · `_Secili` · `_PinDili`, not
// `nHarita40`): Yer ekle ve sihirbaz haritasında Google Haritalar tarzı yer gösterimi. v37 / v39 pin dilinin (kategori pini,
// yana ayrışma, bölge kümesi, yığın hapı) yerine geçer. Saf hesap: kategori görünümü (KK2), en sevilenler (KK2), ad ya da nokta
// yerleşimi ve ad önceliği (KK3–KK4), uzakta bölge adları (KK5), listende / otel (KK6). Hepsi eldeki listeden ve kendi konum
// verimizden; Google isteği yok, saklanan bir şey yok.
import { v40BolgeAdiPini, v40GooglePini, v40OtelPini, v40Pini } from '@/components/harita/cekirdek/pinler';
import { mesafeM, V40, v40AdKutusu, v40GovdeKutusu, v40Yaricap } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, HaritaProps, Konum } from '@/components/harita/tipler';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { bacakModu, kestirimYuruyusSn } from '@/schedule/tempo';
import { haritaV37, haritaV40 } from '@/theme';

import type { DigerYer } from './api';
import { ILCE_GRUP_M, type Bolge, type V24Yer } from './haritaV24';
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
/**
 * #1565 KK4 (Ece 20 Aralık, kanvas r54 `Harita_v41_YerEkleYemek`): Google katmanı kategori ve bölge seçiliyken de açık; aynı yerler
 * zeminde Google'ın kendi ikonuyla göründüğü için haritaya ayrıca gri pin çizilmez (`HaritaListe`). Liste bölümü aynen kalır.
 */
export const DIGER_PINLERI_KAPALI = true;
export const digerPinKimligi = (placeId: string) => `${DIGER_PIN_ONEKI}${placeId}`;
/** Gri pinin yeri (`place_id`); gri pin değilse null. */
export const digerPiniYeri = (pinId: string): string | null => (pinId.startsWith(DIGER_PIN_ONEKI) ? pinId.slice(DIGER_PIN_ONEKI.length) : null);

/**
 * KK9b · #1332: zeminin Google yer etiketleri (`poi`) kapalı mı — bir kategori seçiliyken (KK9b, kanvas `Harita_v40_Kategori`) ya
 * da bir bölge seçiliyken (#1332 KK1: bölge seçici satırı, bölge hapı ya da bölge kümesi; "Tüm {il}" ve elle gezinme seçim
 * değildir). O sırada Google yerleri yalnız listede zaten çekilmiş "Yakındaki diğer yerler"den gri pin olarak çizilir (yeni istek
 * yok); taban haritada tek bir Google yerini gizlemenin yolu olmadığı için aynı yer iki kez görünmesin diye zemin kapanır.
 */
export function v40GriKip(kategori: IlSekmesi, bolgeSecili: boolean): boolean {
  // #1565: gri kip artık yalnız "Yakındaki diğer yerler" listesinin hemen kurulmasını (#1285 KK6a) ve başlık sayısını yönetir;
  // zemin kapanmaz (`v40HaritaStili`) ve haritaya gri pin çizilmez (`v40DigerPinleri`).
  return kategori !== null || bolgeSecili;
}

/**
 * KK9b · #1332 KK1 · KK3: gri kipte (`v40GriKip`) zeminin Google yer etiketleri kapalı (`haritadanKategori`); değilse ("Hepsi" ve
 * "Tüm {il}" ya da elle gezinme) bugünkü `haritadan` (#909 haritadan dokunup ekleme). Haritadan ekleme olmayan ekranda (`haritadan`
 * yok) açık stil.
 */
export function v40HaritaStili(haritadan: boolean, kategori: IlSekmesi): HaritaProps['stil'] {
  if (!haritadan) return undefined;
  // #1565 KK3: kategori seçiliyken katman açık; o kategorinin Google türleri öne, diğerleri soluk (`haritaStili.haritadanKategoriStili`).
  return kategori ? `haritadan:${kategori}` : 'haritadan';
}

/**
 * KK9b · #1332 KK2: haritadaki gri Google pinleri — listedeki "Yakındaki diğer yerler" satırlarının aynısı, aynı sırada (liste =
 * harita). Satırlar önerilerimizle aynı `place_id`'yi zaten içermez (`haritaV38.digerSatirlari`, `oneriIdleri`). Yalnız gri kipte;
 * değilse Google yerleri zeminde, pin yok. `haric`: haritada başka biçimde gösterilen yer (dokunulup kırmızı damlayla seçilen
 * Google yeri). Ad ve konum yalnız ekranda (PRD §7).
 */
export function v40DigerPinleri(satirlar: readonly DigerYer[], griKip: boolean, haric: string | null = null): HaritaPini[] {
  if (!griKip) return [];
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
/** #1326: kenarın en yakın yeri bir noktayla doluysa kenar boyunca denenecek kaymalar (pt). */
const KENAR_KAYDIRMALARI = [4, -4, 8, -8];
/**
 * #1326: kenara iğnelemede başka bir noktaya 3 pt'den yakın aday bu kadar pt daha uzak sayılır: aynı yerde iki nokta yerine biraz
 * ötedeki boş kenar seçilir, ama nokta gerçek konumundan çok uzağa gitmez.
 */
const NOKTA_USTU_CEZASI = 12;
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
 * yalnız ölçekten (pt / boylam derecesi; `ayrismaOlcegi`, oktavın 1/16'sına yuvarlı) — aynı ölçek ve aynı `ekran` kenarıyla
 * sonuç aynı, pinler titremez; yakınlaşınca yeniden hesaplanır ve daha çok ad çıkar. #1323'ten beri `ekran` kenarı her kaydırma
 * sonunda değişir ve yerleşimi yeniden hesaplatır (ekran: `HaritaListe`; değişmeyen pin aynı nesne kalır, `useKararliPinler`).
 * - Öncelik sırasıyla (`v40Onceligi`) yerleşir. Seçili damla + adı, otel ve listende her zoomda adlıdır (ad sağda, sığmazsa solda;
 *   ikisi de doluysa yine sağda: bunlar hiç gizlenmez).
 * - Öneri: dairesi ve adı (sağda, olmazsa solda) yerleşmiş hiçbir şeye ve henüz yerleşmemiş başka bir yerin noktasına binmiyorsa
 *   ad + pin; binmiyor yeri yoksa 12 pt nokta (adsız). Uzakta (`uzak`) yalnız en sevilenler ad dener; diğer her öneri nokta.
 * - Bölge adı (uzakta) yerleşmiş bir şeye binerse düşer (öneri değil).
 * - HİÇBİR ÖNERİ GİZLENMEZ: her öneri ya ad + pin ya da nokta olarak döner (KK3). Noktalar adlara ve pinlere binmez; #1391:
 *   uzakta değilken 20 pt içinde yer varsa başka bir noktaya da binmez (Mudurnu). Yer yoksa ya da uzaktaysa noktalar birbirine
 *   binebilir (aynı konumda değil).
 * v40 olmayan pinler (konum, dokunulan Google yeri) olduğu gibi geçer. `olcek` yoksa (bölge henüz bilinmiyor) öneriler nokta.
 * - #1323 `ekran` (görünen alanın batı / doğu boylamı ve haritanın eni, px): dairesi ekranda olan pinin adı ekranın kenarından
 *   taşmaz. Öneri: sağa sığmayan ad sola döner, sola da sığmazsa yer noktaya iner. Otel / listende (hiç nokta olmaz): ekrana
 *   sığan yan seçilir. Dairesi ekranın dışındaki pin (kaydırınca girecek) eski kurala göre. Verilmezse kenar bilinmez.
 */
export function v40Yerlesim(o: { pinler: readonly HaritaPini[]; olcek: number | null; uzak: boolean; seciliId?: string | null; ekran?: V40Ekran | null; fontScale?: number }): HaritaPini[] {
  // #1469 KK2: sistem yazı büyütmesi; bölge adının kutusu çizilen yazıyla birlikte büyür.
  const fontScale = o.fontScale ?? 1;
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
  const zorunluKutular = new Set<Kutu>();
  const noktalar = new NoktaIzgarasi();
  const koy = (...k: Kutu[]) => {
    yerlesen.push(...k);
    yaziGovde.push(...k);
  };
  const zorunluKoy = (...k: Kutu[]) => {
    koy(...k);
    for (const z of k) zorunluKutular.add(z);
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
      const dy = BOLGE_ADI_KAYMALARI.find((d) => bos(v40GovdeKutusu(p, n.x, n.y + d, fontScale), p.id));
      if (dy === undefined) sonuc.set(p.id, null);
      else {
        koy(v40GovdeKutusu(p, n.x, n.y + dy, fontScale));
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
    // Başarım (#1326): adaylar gerçek konumun en çok 32 pt ötesinde; yalnız o alandaki kutulara bakılır (noktalar ızgarada).
    const ilk = v40GovdeKutusu({ v40Bicim: 'nokta' }, n.x, n.y);
    const alan = genislet(ilk, ZORUNLU_NOKTA_KAYMA_SINIRI);
    const yerelYazi = yaziGovde.filter((y) => cakisir(alan, y));
    const serbest = (d: readonly [number, number]) => {
      const k = kaydir(ilk, d[0], d[1]);
      return !yerelYazi.some((y) => cakisir(k, y)) && !noktalar.yakinVar(n, d[0], d[1]);
    };
    // #1391: uzakta değilken (bölge, şehir) önce başka bir noktaya da binmeyen kayma (kanvas `Harita_v39`: "hiçbir zoomda üst
    // üste binmez"; Mudurnu). 20 pt içinde yoksa ya da uzaktaysa (il görünümü, her öneri nokta) eski kural: aynı konumda değil (3 pt).
    const ayrik = (d: readonly [number, number]) => serbest(d) && !noktalar.yakinVar(n, d[0], d[1], V40.nokta);
    // #1326: 20 pt'de yer yoksa yalnız zorunlu kutunun altındaki nokta için 32 pt ve kenara iğneleme.
    const [dx, dy] = (o.uzak ? undefined : NOKTA_KAYMALARI.find(ayrik)) ?? NOKTA_KAYMALARI.find(serbest) ?? zorunluKayma(n, ilk, serbest, yerelYazi, zorunluKutular, yaziGovde, noktalar);
    const ham = noktaya(p);
    const nokta = dx || dy ? { ...ham, konum: { lat: ham.konum.lat - dy / pxLat, lng: ham.konum.lng + dx / pxLng } } : ham;
    yerlesen.push(v40GovdeKutusu(nokta, n.x + dx, n.y + dy));
    noktalar.ekle({ x: n.x + dx, y: n.y + dy });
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
  n: { x: number; y: number },
  ilk: Kutu,
  serbest: (k: readonly [number, number]) => boolean,
  yerelYazi: readonly Kutu[],
  zorunluKutular: ReadonlySet<Kutu>,
  yaziGovde: readonly Kutu[],
  noktalar: NoktaIzgarasi,
): readonly [number, number] {
  // `yerelYazi`: gerçek konumun 32 pt çevresindeki ad / gövde kutuları (yakındaki zorunlu kutular da bunların içinde).
  const yakin: Kutu[] = [];
  const altinda: Kutu[] = [];
  for (const z of yerelYazi) {
    if (!zorunluKutular.has(z)) continue;
    yakin.push(z);
    if (cakisir(ilk, z)) altinda.push(z);
  }
  if (altinda.length === 0) return [0, 0];
  const r = (ilk.x2 - ilk.x1) / 2 + ZORUNLU_KENAR_PAYI;
  const S = ZORUNLU_NOKTA_KAYMA_SINIRI + 1e-9;
  // KK1: en yakın boş aday (eşit uzaklıkta önce gelen). Kenar adayları hep dikey ya da yatay: boşluk, eksen aralıklarında ikili
  // aramayla bakılır (sıralama yok); halkaların çaprazı kutu kutu denenir.
  const yerelEksen = eksenAraliklari(ilk, yerelYazi);
  const bulunan: { k: readonly [number, number] | null; d: number } = { k: null, d: Infinity };
  const dene = (dx: number, dy: number) => {
    const d = dx === 0 ? Math.abs(dy) : dy === 0 ? Math.abs(dx) : Math.hypot(dx, dy);
    if (d > S || d >= bulunan.d) return;
    const bos = dx === 0 || dy === 0 ? eksendeBiner(yerelEksen, dx, dy) === 0 && !noktalar.yakinVar(n, dx, dy) : serbest([dx, dy]);
    if (!bos) return;
    bulunan.k = [dx, dy];
    bulunan.d = d;
  };
  // Kalabalıkta iki eksen de ±32 pt boyunca doluysa hiçbir dikey / yatay aday boş değildir: kenarlar hiç denenmez.
  const dikeyBos = eksendeBosVar(yerelEksen.dikeyA, yerelEksen.dikeyB, S);
  const yatayBos = eksendeBosVar(yerelEksen.yatayA, yerelEksen.yatayB, S);
  if (dikeyBos || yatayBos) {
    for (const z of yakin) {
      if (dikeyBos) {
        dene(0, z.y1 - r - n.y);
        dene(0, z.y2 + r - n.y);
      }
      if (yatayBos) {
        dene(z.x1 - r - n.x, 0);
        dene(z.x2 + r - n.x, 0);
      }
    }
  }
  for (const k of ZORUNLU_HALKALAR) if ((k[0] === 0 ? dikeyBos : k[1] === 0 ? yatayBos : true)) dene(k[0], k[1]);
  if (bulunan.k) return bulunan.k;
  // KK2: kenara iğnele — çakıştığı zorunlu kutuların kenarlarından, hiçbir adı örtmeyen (öneri adına / pinine hiç binmeyen,
  // en az zorunlu kutuya binen) ve gerçek konuma en yakın olanı. Hiçbiri daha iyi değilse nokta yerinde kalır.
  // Adaylar hep dikey ya da yatay: yalnız noktanın sütunundaki / satırındaki kutular binebilir (eksen aralıkları).
  const yedekOneri: Kutu[] = [];
  const yedekZorunlu: Kutu[] = [];
  for (const y of yaziGovde) {
    if ((ilk.x1 < y.x2 && ilk.x2 > y.x1) || (ilk.y1 < y.y2 && ilk.y2 > y.y1)) (zorunluKutular.has(y) ? yedekZorunlu : yedekOneri).push(y);
  }
  const oneriEksen = eksenAraliklari(ilk, yedekOneri);
  const zorunluEksen = eksenAraliklari(ilk, yedekZorunlu);
  // Sıra: en az zorunlu kutuya binen, sonra gerçek konuma en yakın; başka bir noktaya 3 pt'den yakın aday (aynı konumdaki iki
  // nokta tek nokta gibi görünür) `NOKTA_USTU_CEZASI` kadar uzak sayılır. Yerinde kalmak da bir aday (uzaklık 0).
  const enIyi: { k: readonly [number, number]; biner: number; yakin: number; d: number } = { k: [0, 0], biner: altinda.length, yakin: noktalar.yakinVar(n, 0, 0) ? 1 : 0, d: 0 };
  const iyi = (biner: number, yakin: number, d: number) => biner < enIyi.biner || (biner === enIyi.biner && d + yakin * NOKTA_USTU_CEZASI < enIyi.d + enIyi.yakin * NOKTA_USTU_CEZASI);
  // Kenar boyunca kaydırılmış aday (yalnız en yakın yeri bir noktayla dolu kenarda): kutu kutu sayılır; öneriye binerse -1.
  const zorunluSayisi = (dx: number, dy: number) => {
    const k = kaydir(ilk, dx, dy);
    let sayi = 0;
    for (const y of yaziGovde) {
      if (!cakisir(k, y)) continue;
      if (!zorunluKutular.has(y)) return -1;
      sayi += 1;
    }
    return sayi;
  };
  const igneDene = (dx: number, dy: number) => {
    const d = Math.abs(dx + dy);
    const biner = eksendeBiner(zorunluEksen, dx, dy);
    if (!iyi(biner, 0, d)) return;
    if (eksendeBiner(oneriEksen, dx, dy) > 0) return;
    let yakin = noktalar.yakinVar(n, dx, dy) ? 1 : 0;
    let kx = dx;
    let ky = dy;
    let kd = d;
    let kb = biner;
    if (yakin) {
      // Kenarın o yeri bir noktayla dolu: kenar boyunca 4 · 8 pt kayarak boş yer aranır (aynı konumda iki nokta olmasın).
      for (const s of KENAR_KAYDIRMALARI) {
        const sx = dx === 0 ? s : dx;
        const sy = dx === 0 ? dy : s;
        const sd = Math.hypot(sx, sy);
        if (!iyi(biner, 0, sd) || noktalar.yakinVar(n, sx, sy)) continue;
        const sb = zorunluSayisi(sx, sy);
        if (sb < 0 || !iyi(sb, 0, sd)) continue;
        kx = sx;
        ky = sy;
        kd = sd;
        kb = sb;
        yakin = 0;
        break;
      }
    }
    if (!iyi(kb, yakin, kd)) return;
    enIyi.k = [kx, ky];
    enIyi.biner = kb;
    enIyi.yakin = yakin;
    enIyi.d = kd;
  };
  for (const z of altinda) {
    igneDene(0, z.y1 - r - n.y);
    igneDene(0, z.y2 + r - n.y);
    igneDene(z.x1 - r - n.x, 0);
    igneDene(z.x2 + r - n.x, 0);
  }
  return enIyi.k;
}

/**
 * Noktanın yalnız dikey (dx = 0) ya da yalnız yatay (dy = 0) kaymaları için engel aralıkları: kutu `ilk` ile aynı sütundaysa
 * dy ∈ (a, b) açık aralığında, aynı satırdaysa dx ∈ (a, b) aralığında noktaya biner. Başlar ve sonlar ayrı sıralı (ikili arama).
 */
type EksenAraliklari = { dikeyA: Float64Array; dikeyB: Float64Array; yatayA: Float64Array; yatayB: Float64Array };
function eksenAraliklari(ilk: Kutu, kutular: readonly Kutu[]): EksenAraliklari {
  const dA: number[] = [];
  const dB: number[] = [];
  const yA: number[] = [];
  const yB: number[] = [];
  for (const y of kutular) {
    if (ilk.x1 < y.x2 && ilk.x2 > y.x1) {
      dA.push(y.y1 - ilk.y2);
      dB.push(y.y2 - ilk.y1);
    }
    if (ilk.y1 < y.y2 && ilk.y2 > y.y1) {
      yA.push(y.x1 - ilk.x2);
      yB.push(y.x2 - ilk.x1);
    }
  }
  return { dikeyA: Float64Array.from(dA).sort(), dikeyB: Float64Array.from(dB).sort(), yatayA: Float64Array.from(yA).sort(), yatayB: Float64Array.from(yB).sort() };
}
/** Sıralı dizide `v`'den küçük (`esit`: küçük ya da eşit) öğe sayısı. */
function kucukSayisi(l: Float64Array, v: number, esit: boolean): number {
  let alt = 0;
  let ust = l.length;
  while (alt < ust) {
    const o = (alt + ust) >> 1;
    if (l[o] < v || (esit && l[o] === v)) alt = o + 1;
    else ust = o;
  }
  return alt;
}
/**
 * [−sinir, sinir] içinde hiçbir aralığın örtmediği bir nokta var mı. Örtü yalnız bir aralığın sonunda (ya da −sinir'de) sıfıra
 * inebilir: o noktalara bakmak yeter.
 */
function eksendeBosVar(a: Float64Array, b: Float64Array, sinir: number): boolean {
  if (kucukSayisi(a, -sinir, false) - kucukSayisi(b, -sinir, true) === 0) return true;
  for (let i = kucukSayisi(b, -sinir, true); i < b.length && b[i] <= sinir; i += 1) {
    if (kucukSayisi(a, b[i], false) - kucukSayisi(b, b[i], true) === 0) return true;
  }
  return false;
}
/** Dikey ya da yatay kayma ile noktanın bindiği kutu sayısı: başı < v olanlar − sonu ≤ v olanlar (açık aralık). */
function eksendeBiner(e: EksenAraliklari, dx: number, dy: number): number {
  return dx === 0 ? kucukSayisi(e.dikeyA, dy, false) - kucukSayisi(e.dikeyB, dy, true) : kucukSayisi(e.yatayA, dx, false) - kucukSayisi(e.yatayB, dx, true);
}
/**
 * Yerleşmiş noktaların merkezleri, 3 pt'lik hücrelerde: "başka bir noktaya 3 pt'den yakın mı" sorusu yalnız komşu 9 hücreye
 * bakar (aynı konumdaki iki nokta tek nokta gibi görünmesin).
 */
class NoktaIzgarasi {
  private readonly hucreler = new Map<number, { x: number; y: number }[]>();
  /** Hücre anahtarı (sayı). Çok uzak iki hücre aynı anahtara düşse de sonuç değişmez: uzaklık her noktada ayrıca ölçülür. */
  private static anahtar(i: number, j: number): number {
    return i * 16_777_216 + j;
  }
  ekle(m: { x: number; y: number }) {
    const a = NoktaIzgarasi.anahtar(Math.floor(m.x / 3), Math.floor(m.y / 3));
    const h = this.hucreler.get(a);
    if (h) h.push(m);
    else this.hucreler.set(a, [m]);
  }
  /** `n` + (dx, dy) kaymasındaki nokta yerleşmiş bir noktaya `esik` pt'den (varsayılan 3) yakın mı. */
  yakinVar(n: { x: number; y: number }, dx: number, dy: number, esik = 3): boolean {
    const hx = Math.floor((n.x + dx) / 3);
    const hy = Math.floor((n.y + dy) / 3);
    const r = Math.ceil(esik / 3);
    for (let i = hx - r; i <= hx + r; i += 1) {
      for (let j = hy - r; j <= hy + r; j += 1) {
        const h = this.hucreler.get(NoktaIzgarasi.anahtar(i, j));
        if (h && h.some((m) => Math.hypot(m.x - n.x - dx, m.y - n.y - dy) < esik)) return true;
      }
    }
    return false;
  }
}

/** Kutuyu her yandan `p` pt büyütür. */
function genislet(k: Kutu, p: number): Kutu {
  return { x1: k.x1 - p, y1: k.y1 - p, x2: k.x2 + p, y2: k.y2 + p };
}
/** Kutuyu (dx, dy) pt kaydırır. */
function kaydir(k: Kutu, dx: number, dy: number): Kutu {
  return { x1: k.x1 + dx, y1: k.y1 + dy, x2: k.x2 + dx, y2: k.y2 + dy };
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
 * #1323: bölge seçilince kadrajın noktaları. Kamera bölgenin ortasına (yerlerin enlem ve boylam ortancası) gelir, yerler (#1374:
 * çekirdeğin dışındaki en çok 2 yer hariç) kadrajın içinde kalır: ortancanın çevresinde her eksende en uzak yere kadar simetrik iki köşe. Sınır kutusunun ortası değil:
 * bölgenin yerlerinin çoğu bir kasabada, biri birkaç km ötedeyse kutunun ortası boş araziye düşer, kasabadakiler kadrajın bir
 * köşesine, alt sayfanın hemen üstüne sıkışırdı (koşu 21, Mudurnu). Ortanca kutunun ortasıysa (tek küme, iki yer) noktalar
 * olduğu gibi döner. #1374: bölgenin çekirdeğinden çok uzaktaki az sayıdaki yer kadrajı genişletmez (`bolgeCekirdegi`); zoom en
 * çok `BOLGE_KADRAJ_EN_COK_ZOOM` (istekte `enCokZoom`, harita uygular).
 */
export function bolgeKadrajNoktalari(noktalar: readonly Konum[]): Konum[] {
  return ortancaKadraji(bolgeCekirdegi(noktalar));
}

/**
 * #1374: bölgenin çekirdeğinden (yerlerin ortancası) bundan (m) uzak yer kadrajı genişletmez. Bölge gruplarının yarıçapıyla aynı
 * (`ILCE_GRUP_M`): bu kadar uzaktaki yer bölgeye kendi grubundan değil, küçük grup birleşimiyle (#1057 ek c) katılmıştır.
 */
export const BOLGE_CEKIRDEK_M = ILCE_GRUP_M;

/**
 * #1374 (Ürün, 11 Aralık): kadrajın dışında kalabilecek uzak yer sayısı — en çok 2 ve bölgenin en çok dörtte biri (aşağı
 * yuvarlı; Bolu Merkez: 12 yerin 1'i). Daha çok yer uzaktaysa bölgenin tek bir çekirdeği yoktur (Nevşehir Merkez: ortanca Göreme
 * tarafına düşer, şehrin kendi merkezi 6 "uzak" yerden biri olurdu; iki kasaba: 4 + 3 yer); bütün yerler kadraja girer (#1323).
 */
const CEKIRDEK_DISI_EN_COK = 2;
const cekirdekDisiSiniri = (n: number) => Math.min(CEKIRDEK_DISI_EN_COK, Math.floor(n / 4));

/**
 * #1374 (Ürün, 11 Aralık): bölge kadrajının zoom tavanı (web ve native). Çekirdek birkaç yakın yerse (Göynük: 8 yerin 2'si
 * dışarıda, kalan 6'sı kasabada) ya da bölge iki-üç yakın yerse sığdırma sokak seviyesine (17–20) çıkmasın; tek nokta
 * yolundaki zoomla (`TEK_NOKTA_ZOOM`) aynı.
 */
export const BOLGE_KADRAJ_EN_COK_ZOOM = 15;

/**
 * #1374 (koşu 27, Bolu Merkez): bölgenin çekirdeği — kadrajın sığacağı yerler. Merkez'in yerlerinin çoğu şehirde, biri ~10 km
 * ötede (Akkaya). Hepsine sığan kadraj ortancanın çevresinde simetrik olduğundan 20 km'yi aşıyor, görünüm il (uzak) seviyesine
 * düşüyor; şehirdeki yerler ekranın ortasında birkaç pt'lik bir yumak oluyordu (kanvas `Harita_v40_BolgeSecici`: "Seçince …
 * harita o bölgeye yakınlaşır"). Ortancadan `BOLGE_CEKIRDEK_M`'den uzak yerler, en çok 2 ve bölgenin en çok dörtte biriyse kadraja girmez;
 * listede ve haritada kalırlar (satıra dokununca harita oraya kayar). Uzak yer yoksa ya da çoksa noktalar olduğu gibi döner.
 */
export function bolgeCekirdegi(noktalar: readonly Konum[]): Konum[] {
  if (noktalar.length < 3) return [...noktalar];
  const m = { lat: ortanca(noktalar.map((n) => n.lat)), lng: ortanca(noktalar.map((n) => n.lng)) };
  const cekirdek = noktalar.filter((n) => mesafeM(m, n) <= BOLGE_CEKIRDEK_M);
  const disari = noktalar.length - cekirdek.length;
  if (disari === 0 || disari > cekirdekDisiSiniri(noktalar.length)) return [...noktalar];
  return cekirdek;
}

/** #1323: ortancanın çevresinde, en uzak yere kadar simetrik iki köşe (açıklama `bolgeKadrajNoktalari`'nda). */
function ortancaKadraji(noktalar: readonly Konum[]): Konum[] {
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
 * göre çoktan aza (eşitlikte hap sırası). Bölgede listede yer varsa "· 2 yer listende" (#1410). "Bu alanda" (elle gezinme) bilgisi satır değil.
 * #1421 KK1: `etiket` ekran okuyucu metni; görünen `alt`tan bölünerek değil, kendi anahtarından ve sayılardan kurulur.
 */
export type BolgeSeciciSatiri = { id: string; ad: string; alt: string; etiket: string; noktalar: Konum[] };

export function bolgeSeciciSatirlari(p: {
  haplar: readonly { id: string; sayi: number; noktalar: Konum[] }[];
  bolgeler: readonly Bolge[];
  ilAdi: string;
  listede: (placeId: string) => boolean;
}): { tum: BolgeSeciciSatiri | null; bolgeler: BolgeSeciciSatiri[] } {
  const adlar = new Map(p.bolgeler.map((b) => [b.id, b] as const));
  const bolgeHaplari = p.haplar.filter((h) => adlar.has(h.id));
  const tumHap = p.haplar.find((h) => h.id === 'tum');
  const tumAdi = t('kesfet.v40.secici.tum', { il: p.ilAdi });
  const tum = tumHap
    ? {
        id: 'tum',
        ad: tumAdi,
        alt: t('kesfet.v40.secici.tumAlt', { n: tumHap.sayi, b: bolgeHaplari.length }),
        etiket: t('kesfet.v40.secici.tumEtiket', { ad: tumAdi, n: tumHap.sayi, b: bolgeHaplari.length }),
        noktalar: tumHap.noktalar,
      }
    : null;
  const bolgeler = bolgeHaplari
    .map((h, i) => ({ h, i }))
    .sort((a, b) => b.h.sayi - a.h.sayi || a.i - b.i)
    .map(({ h }) => {
      const b = adlar.get(h.id)!;
      const listedeki = b.yerler.filter((id) => p.listede(id)).length;
      // #1416 KK3: `{n}` listedeki yer sayısı; `{oneri}` "N öneri" (`bolgeAlt`).
      const oneri = t('kesfet.v40.secici.bolgeAlt', { n: h.sayi });
      const alt = listedeki > 0 ? t('kesfet.v40.secici.bolgeAltListede', { oneri, n: listedeki }) : oneri;
      const ad = v40BolgeAdi(b.ad, p.ilAdi);
      const etiket =
        listedeki > 0 ? t('kesfet.v40.secici.bolgeEtiketListede', { ad, n: h.sayi, listede: listedeki }) : t('kesfet.v40.secici.bolgeEtiket', { ad, n: h.sayi });
      return { id: h.id, ad, alt, etiket, noktalar: h.noktalar };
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
