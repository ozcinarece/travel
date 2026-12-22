import { ekstraGenislik } from '@/lib/figtreeEkstraGenislik';

import type { HaritaBolgesi, HaritaPini, Konum } from './tipler';

const DUNYA_YARICAPI_M = 6_371_000;
const ENLEM_DERECE_M = 111_320;

/** Haversine; metre. */
export function mesafeM(a: Konum, b: Konum): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * DUNYA_YARICAPI_M * Math.asin(Math.sqrt(h));
}

/** Enlem/boylam aralığından görünür bölge: kısa kenarın yarısı kadar yarıçap. */
export function bolgeHesapla(merkez: Konum, latDelta: number, lngDelta: number, zoom?: number): HaritaBolgesi {
  const yukseklik = latDelta * ENLEM_DERECE_M;
  const genislik = lngDelta * ENLEM_DERECE_M * Math.cos((merkez.lat * Math.PI) / 180);
  return { merkez, yaricapM: Math.max(50, Math.min(yukseklik, genislik) / 2), latDelta, lngDelta, zoom: zoom ?? deltaZoom(latDelta) };
}

/** Enlem aralığı → yaklaşık Google zoom'u (zoomDelta'nın tersi). */
export function deltaZoom(latDelta: number): number {
  return latDelta > 0 ? Math.log2(360 / latDelta) : 20;
}

// ---------------------------------------------------------------- #30 puan satırı

/** Puan + yorum satırının göründüğü yakınlık (Google zoom). #66 (docs/05 §2): 15 (sokak); #40'ta 14'tü. */
export const DETAY_ZOOM = 15;
/** #66 (docs/05 §2, kanvas KesfetZoom7): bu zoom'un altında öneri pini 20 px küçük pin, adsız. */
export const KUCUK_ZOOM = 13;
/** Pinin küçük (20 px, adsız) çizileceği durum: seçili ve öne çıkan (#69) olmayan öneri, zoom < 13. */
export function kucukPin(p: HaritaPini, zoom: number): boolean {
  return p.tur === 'oneri' && !p.secili && !p.oneCikan && zoom < KUCUK_ZOOM;
}
/**
 * #73 A (docs/05 1.7): yakınlaşınca pin büyür — zoom 16'da 28 px, 18'de 34 px, arası kademesiz hissi için 0,5 zoom adımıyla
 * dört PNG kademesi (28 / 30 / 32 / 34; Android `image` işaretçisi ölçeklenemez). Küçük pin (20) kademesi aynen.
 */
export type PinBoyu = 28 | 30 | 32 | 34;
export const PIN_BOYLARI: PinBoyu[] = [28, 30, 32, 34];
export function pinBoyu(zoom: number): PinBoyu {
  if (zoom < 16.5) return 28;
  if (zoom < 17) return 30;
  if (zoom < 17.5) return 32;
  return 34;
}
/** Boyu zoom'la değişen pin türleri (öneri, listede, atanmamış, durak, otel); rota hapı / konum / aday değil. */
export function boyutlanir(p: HaritaPini): boolean {
  return p.tur === 'oneri' || p.tur === 'listede' || p.tur === 'bos' || p.tur === 'durak' || p.tur === 'otel';
}
/** Zoom'a göre pinleri küçültür (`kucuk`; ad ve puan düşer, #66) ya da büyütür (`boy`, #73). Diğer türler olduğu gibi. */
export function zoomaGorePinler(pinler: HaritaPini[], zoom: number): HaritaPini[] {
  const boy = pinBoyu(zoom);
  return pinler.map((p) => {
    if (kucukPin(p, zoom)) return { ...p, kucuk: true, ad: undefined, puan: null };
    if (boy !== 28 && boyutlanir(p)) return { ...p, boy };
    return p;
  });
}

/** "★ 4,8 · 312K" satırı: yalnız seçili pinde ya da zoom ≥ 14'te (#30, #40). Ad yoksa ya da puan yoksa yok. */
export function detayGoster(p: HaritaPini, zoom: number): boolean {
  if (!p.ad || p.puan === null || p.puan === undefined) return false;
  if (p.tur === 'aday' || p.tur === 'otel' || p.tur === 'etiket') return false;
  // #69: öne çıkan pinin altında ★ puan her zoom'da.
  return !!p.secili || !!p.oneCikan || zoom >= DETAY_ZOOM;
}

// ---------------------------------------------------------------- #30 pin etiketleri

export const ETIKET_EN_FAZLA = 18;

/** Pin altı etiketi: ≤ 18 karakter, aşarsa "…". */
export function kisaAd(ad: string, enFazla: number = ETIKET_EN_FAZLA): string {
  const t = ad.trim();
  return t.length <= enFazla ? t : `${t.slice(0, enFazla - 1).trimEnd()}…`;
}

/**
 * #55 §A2 çakışma önceliği: seçili > seçili günün durakları (sıra no küçük önce) > listede (Keşfet) > diğer günler >
 * atanmamış > öneri > rota bacağı hapı. Seçili gün = tam opak durak pini.
 */
export function etiketOnceligi(p: HaritaPini): number {
  // #95: haplar en sonda; kendi aralarında uzun bacak önce (çakışırsa kısa bacağın hapı gizlenir).
  if (p.tur === 'etiket') return Math.min(0.9, (p.bacakM ?? 0) / 1e6);
  if (p.secili) return 100;
  // #1285: v40 adı yerleşimde (`v40Yerlesim`) kararlaştırılmış; diğer adlar ondan sonra yerleşir.
  if (p.tur === 'v40') return 95;
  if (p.tur === 'durak') {
    if ((p.opaklik ?? 1) < 1) return 50;
    const sira = Number(p.etiket);
    return 80 - (Number.isFinite(sira) ? Math.min(sira, 99) * 0.1 : 9.9);
  }
  if (p.tur === 'listede') return 70;
  if (p.tur === 'otel') return 60;
  // #758: ev hapı otel, tikli hap listede önceliğinde.
  if (p.tur === 'hap' && p.hapRozet === 'tik') return 70;
  if (p.tur === 'hap' && p.hapRozet === 'ev') return 60;
  if (p.tur === 'bos') return 40;
  // #908 KK6: orta seviyede dairenin kısa adı — tikli (listede) önce, sonra küçük numara (`z` = 1000 − no).
  if (p.tur === 'daire') return p.hapRozet === 'tik' ? 70 : 20 + (p.z ?? 0) / 1000;
  // #964 KK2: kategori pininin adı — bu ekranda eklenen (tik) önce, sonra liste sırası (`z` = 1000 − no).
  if (p.tur === 'kategori') return p.hapRozet === 'tik' ? 70 : 20 + (p.z ?? 0) / 1000;
  // #69: öne çıkan önerinin adı sıradan öneriyi yener.
  if (p.tur === 'oneri') return p.oneCikan ? 35 : 30;
  return 20;
}

/**
 * Daire çapı (px) — PinIcerigi ile aynı sayılar. #59 §A2: 28 px; #65: seçili iğne 38 px baş (IGNE).
 * #61 §5: seçili gün dışındaki (soluk) durak pini numarasız küçük nokta, 20 px.
 */
export function pinCapi(p: HaritaPini): number {
  // #136: seçili durak büyük kare (38), çapa merkez; iğne yalnız Keşfet pinlerinde (öneri / listede / tamamlandı PNG).
  if (p.secili && p.tur === 'durak' && !p.tamam) return SECILI_DURAK;
  if (p.secili) return igneOlcusu(p).en;
  if (p.kucuk) return KUCUK_PIN;
  if (p.tur === 'durak' && (p.opaklik ?? 1) < 1) return 20;
  if (p.tur === 'durak') return DURAK_KARE;
  return p.boy ?? 28;
}
/** #136 (kanvas Temel · harita dili): durak pini köşeli kare 30 px (köşe 9); seçili / sıradaki 38 px Mandalina (köşe 11). */
export const DURAK_KARE = 30;
export const SECILI_DURAK = 38;
/** Seçili durak kare biçiminde mi (iğne yerine)? */
export function seciliKareMi(p: Pick<HaritaPini, 'secili' | 'tur' | 'tamam'>): boolean {
  return !!p.secili && p.tur === 'durak' && !p.tamam;
}
/**
 * #65 (docs/05 §2): seçili pin iğne (damla) biçimi 38 × 46 px; çapa iğnenin UCU (konum), gövde ucun üstünde; ad etiketi
 * ucun 4 px altında. Öneri / listede / tamamlandı PNG, numaralı durak görünüm.
 */
export const IGNE = { en: 38, boy: 46, etiketPayi: 4, halka: 3.25 } as const;
/** #73 A: zoom ≥ 17,5'te (pin 34) seçili iğne 44 × 53 (oranlar aynı). */
export const IGNE_34 = { en: 44, boy: 53, etiketPayi: 4, halka: 3.25 } as const;
export type IgneOlcusu = { en: number; boy: number; etiketPayi: number; halka: number };
/** Pinin iğne ölçüsü: 34 kademesinde büyük iğne, diğer kademelerde 38 × 46. */
export function igneOlcusu(p: Pick<HaritaPini, 'boy'>): IgneOlcusu {
  return p.boy === 34 ? IGNE_34 : IGNE;
}
/** İğnenin görünen yüksekliği (yol + dış halkanın uçtan taşması). */
export function igneGorunenBoy(o: IgneOlcusu): number {
  return o.boy + o.halka;
}
export const IGNE_GORUNEN_BOY = igneGorunenBoy(IGNE);
/** #66: küçük öneri pini (zoom < 13): 20 px, 1,5 px kategori kenarı, 11 px glif, adsız. */
export const KUCUK_PIN = 20;
/** Pinin ekran kutusu (engel): daire konumun ortasında; seçili iğne konumun üstünde. */
/** #1479 KK3: `fontScale` (sistem yazı büyütmesi) bölge adının kutusuna girer (`v40GovdeKutusu`, 1,3'te durur); öteki kutular yazıyla büyümez. */
export function pinKutusu(p: HaritaPini, cx: number, cy: number, fontScale = 1): { x1: number; y1: number; x2: number; y2: number } {
  // #909 KK2: Google yeri işareti konumun üstünde (sapın ucu konumda).
  // #964 KK6–KK7: yanındaki ad da engel.
  // #1285 KK7: dokunulan Google yeri de seçili kırmızı damla (ad sağda, başın hizasında).
  if (p.tur === 'google') {
    const g = { secili: true, hapMetin: p.hapMetin };
    const d = v40GovdeKutusu(g, cx, cy);
    if (!p.hapMetin) return d;
    const a = v40AdKutusu(g, cx, cy, false);
    return { x1: d.x1, y1: d.y1, x2: Math.max(d.x2, a.x2), y2: d.y2 };
  }
  // #1285: v40 gövdesi (ad ayrı kutu); bölge adı da engel.
  if (p.tur === 'v40') return v40GovdeKutusu(p, cx, cy, fontScale);
  // #758: hap konumun üstünde (ucu konumda), nokta 14 pt, küme 34 pt.
  if (p.tur === 'hap' && p.hapAlt !== undefined) {
    const o = ikiSatirHapOlcusu(p);
    return { x1: cx - o.en / 2, y1: cy - o.boy, x2: cx + o.en / 2, y2: cy };
  }
  if (p.tur === 'hap') {
    const en = 36 + Math.min(kisaAd(p.hapMetin ?? '').length, ETIKET_EN_FAZLA) * HARF_PX;
    return { x1: cx - en / 2, y1: cy - V18_HAP_YUKSEKLIK, x2: cx + en / 2, y2: cy };
  }
  if (p.tur === 'kategori') {
    // #964: daire konumun ortasında; seçiliyken lacivert hap daireden sağa uzanır (daire yerinde kalır).
    if (p.secili) {
      // #1057 KK2: 34 pt daire + sağında ad hapı.
      const k = kategoriSeciliKutusu(p);
      return { x1: cx - k.sol, y1: cy - k.yari, x2: cx + k.sag, y2: cy + k.yari };
    }
    const r = KATEGORI_PIN.cap / 2;
    return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
  }
  if (p.tur === 'bolge') {
    const en = bolgeKumeGenisligi(p);
    return { x1: cx - en / 2, y1: cy - BOLGE_KUME_YUKSEKLIK / 2, x2: cx + en / 2, y2: cy + BOLGE_KUME_YUKSEKLIK / 2 };
  }
  if (p.tur === 'nokta' || p.tur === 'kume' || p.tur === 'gun' || p.tur === 'daire' || p.tur === 'genelDurak') {
    const r = p.tur === 'nokta' ? 7 : p.tur === 'gun' ? GUN_PIN_CAP / 2 : p.tur === 'genelDurak' ? GENEL_DURAK.cap / 2 : p.tur === 'daire' ? V24_DAIRE / 2 : 17;
    return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
  }
  if (p.secili && p.tur !== 'etiket' && p.tur !== 'konum' && p.tur !== 'aday' && !seciliKareMi(p)) {
    const o = igneOlcusu(p);
    return { x1: cx - o.en / 2, y1: cy - igneGorunenBoy(o), x2: cx + o.en / 2, y2: cy };
  }
  const r = (p.tur === 'otel' ? OTEL_KARE : p.tur === 'konum' ? KONUM_HALKA : pinCapi(p)) / 2;
  return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
}
/** Ad etiketinin üst kenarı (px, konuma göre): daire altı + 2; seçili iğnede uç + 4. */
export function etiketUstu(p: HaritaPini): number {
  return p.secili && !seciliKareMi(p) ? IGNE.etiketPayi : pinCapi(p) / 2 + 2;
}
/** #59 §A2: otel karesi ve konum noktası (px) — PinIcerigi ile aynı. */
export const OTEL_KARE = 28;
export const KONUM_HALKA = 22;
/**
 * #310 KK4 (kanvas `Harita_GeziGunu`): kullanıcının konum noktası Gece (#0E1430) — 22 px nokta (3,5 px beyaz kenar), çevresinde
 * 44 px Gece %14 hale. Etiket engeli (`pinKutusu`) noktanın kendisi (`KONUM_HALKA`); hale yazıyı gizlemez.
 */
export const KONUM_RENGI = '#0e1430';
export const KONUM_HALE = 44;

/**
 * #59 §B: etiket çakışması yalnız yakınlığa bağlıdır (kaydırmada pinlerin piksel uzaklığı değişmez). Hesap, zoom'u
 * 0,25 adıma yuvarlanmış bölgeyle yapılır; saf kaydırma aynı bölgeyi döndürür → hiçbir işaretçi değişmez.
 */
export const ETIKET_ZOOM_ADIMI = 0.25;
export function etiketZoomu(zoom: number): number {
  return Math.round(zoom / ETIKET_ZOOM_ADIMI) * ETIKET_ZOOM_ADIMI;
}
export function etiketBolgesi(onceki: HaritaBolgesi | null, yeni: HaritaBolgesi): HaritaBolgesi {
  return onceki && etiketZoomu(onceki.zoom) === etiketZoomu(yeni.zoom) ? onceki : yeni;
}

/** #758 KK10: kaydırma sayılan en küçük merkez kayması (ekran px) ve kaydırma sayılmayan zoom değişimi (iki parmakla yakınlaştırma). */
export const KAYDIRMA_ESIGI_PX = 24;
export const KAYDIRMA_ZOOM_ESIGI = 0.25;
/**
 * #758 KK10: parmak hareketi kaydırma mı — merkez, başlangıç görünümünde `KAYDIRMA_ESIGI_PX`'ten çok kaydı ve zoom
 * (neredeyse) aynı kaldı. İki parmakla yakınlaştırma (odak noktası merkezi biraz kaydırsa da) kaydırma sayılmaz.
 */
export function kaydirmaMi(bas: HaritaBolgesi, son: HaritaBolgesi, olcu: { genislik: number; yukseklik: number }): boolean {
  if (Math.abs(son.zoom - bas.zoom) >= KAYDIRMA_ZOOM_ESIGI) return false;
  if (!(bas.latDelta > 0) || !(bas.lngDelta > 0)) return false;
  const dx = ((son.merkez.lng - bas.merkez.lng) / bas.lngDelta) * olcu.genislik;
  const dy = ((son.merkez.lat - bas.merkez.lat) / bas.latDelta) * olcu.yukseklik;
  return Math.hypot(dx, dy) >= KAYDIRMA_ESIGI_PX;
}

/**
 * #835 KK3: parmak hareketi "elle gezinme" mi — zoom en az `KAYDIRMA_ZOOM_ESIGI` değiştiyse ya da merkez en az
 * `KAYDIRMA_ESIGI_PX` kaydıysa. Küçük kıpırdama (dokunuşta titreme) seçili bölgeyi bozmaz.
 */
export function elleMi(bas: HaritaBolgesi, son: HaritaBolgesi, olcu: { genislik: number; yukseklik: number }): boolean {
  if (Math.abs(son.zoom - bas.zoom) >= KAYDIRMA_ZOOM_ESIGI) return true;
  if (!(bas.latDelta > 0) || !(bas.lngDelta > 0)) return false;
  const dx = ((son.merkez.lng - bas.merkez.lng) / bas.lngDelta) * olcu.genislik;
  const dy = ((son.merkez.lat - bas.merkez.lat) / bas.latDelta) * olcu.yukseklik;
  return Math.hypot(dx, dy) >= KAYDIRMA_ESIGI_PX;
}

const ETIKET_YUKSEKLIK = 16;
/** İkinci satır (★ puan · yorum) ile etiket yüksekliği. */
const DETAY_YUKSEKLIK = 30;
const HARF_PX = 6.5;
/** Bacak etiketi hapı ("🚶 12 dk"): yükseklik ve karakter genişliği. */
/** #95 (docs/05 §4): bacak süre hapı — 22 px; solda 12 px glif yuvası (8 px dolgu + 12 glif + 4 boşluk), metin ~7 px/harf, sağda 8 px. */
export const HAP_YUKSEKLIK = 22;
export const HAP_HARF_PX = 7;
export const HAP_GLIF_PX = 12;
export const HAP_DOLGU_PX = 8;
export const HAP_GLIF_BOSLUK_PX = 4;
/** Glif yuvasının merkezi, hapın sol kenarından (px): hap işaretçisinin çapası buradadır — glif PNG işaretçisiyle aynı noktaya oturur. */
export const HAP_GLIF_MERKEZ_PX = HAP_DOLGU_PX + HAP_GLIF_PX / 2;
/** Hapın SABİT genişliği (px) — metin uzunluğundan; görünüm bu genişlikte çizilir ki çapa ve çakışma kutusu ölçümsüz bilinsin. */
export function hapGenisligi(etiket: string): number {
  return HAP_DOLGU_PX + HAP_GLIF_PX + HAP_GLIF_BOSLUK_PX + etiket.length * HAP_HARF_PX + HAP_DOLGU_PX;
}
/** Hap işaretçisinin çapası: x = glif yuvası merkezi (bacağın ortası oraya düşer), y = orta. */
export function bacakHapCapasi(etiket: string): { x: number; y: number } {
  return { x: HAP_GLIF_MERKEZ_PX / hapGenisligi(etiket), y: 0.5 };
}

export function etiketYuksekligi(detay: boolean): number {
  return detay ? DETAY_YUKSEKLIK : ETIKET_YUKSEKLIK;
}

/**
 * #1321: durak pininin konumun ALTINA taşan kısmı (px). Çapa dairenin / karenin ortasında (`pinCapasi`); altında yarım kare,
 * 2 px ve ad + puan satırı kalır. En büyük hal alınır: seçili kare (38) ve iki satırlı etiket (zoom ≥ 15). Sığdırmanın alt payı
 * bundan küçükse nokta payın içinde kalsa da işaretçinin alt kenarı alt sayfanın arkasına düşer.
 */
export const DURAK_PIN_ALT_TASMA = SECILI_DURAK / 2 + 2 + DETAY_YUKSEKLIK;
/** #1321: durak pininin konumun ÜSTÜNE taşan kısmı (px): en büyük hal, seçili karenin yarısı. */
export const DURAK_PIN_UST_TASMA = SECILI_DURAK / 2;
/**
 * #1321: haritanın üst payı (başlık / düğme satırının altından) — seçili karenin yarısı + 4 (eskisi düz 16; seçili kare 19 px
 * taşıyordu). #1373 KK3: tek kaynak; Plan gün haritası (`gunSigdirmasi`) ve Gezi sayfası üst haritası (`ustHaritaUstPayi`) bunu
 * kullanır. Burada (saf geometri) durur ki Gezi sayfası Program sorgularını içe aktarmasın; `haritaVerisi` yeniden dışa verir.
 */
export const GUN_SIGDIRMA_UST = DURAK_PIN_UST_TASMA + 4;

export type GizliEtiketler = {
  /** Etiketi (ad + puan) tamamen gizlenen pinler; `etiket` türünde hapın kendisi. */
  etiket: Set<string>;
  /** #40: yalnız puan satırı gizlenen pinler (ad kalır). */
  detay: Set<string>;
  /** #964 KK2: adı sağa sığmayıp dairenin SOLUNA yazılan kategori pinleri (kanvas `Harita_v37_Isimli`: "Kadı Camii"). */
  sol?: Set<string>;
};

/**
 * Hangi pinlerin etiketi gizlenmeli? Etiket kutuları ekran pikseline çevrilir (görünür bölge + ekran boyutu),
 * yüksek öncelikli olandan başlanır, önceden yerleşen bir kutuyla çakışan etiket gizlenir (kutu-çakışma; kümeleme v2).
 * Yakınlaşınca aralık büyür, gizlenenler kendiliğinden geri gelir. Zoom ≥ 14'te (ya da seçili pinde) kutu iki satırdır
 * (ad + ★ puan · yorum); çakışırsa #40 gereği önce puan satırı düşer (tek satır dener), hâlâ çakışıyorsa ad da gizlenir.
 * `etiket` türü pinler (rota bacağı hapları) en düşük önceliklidir ve hapın kendisi kutudur.
 */
export function gizliEtiketler(
  pinler: HaritaPini[],
  bolge: HaritaBolgesi | null,
  ekran: { genislik: number; yukseklik: number },
  /** #55 §A6 / #71 KK5: ekranın üstünden bu kadar px (başlık, arama, çipler) içine düşen rota hapları VE ad etiketleri gizlenir. */
  ustBosluk = 0,
  /** #1479 KK3: sistem yazı büyütmesi; bölge adının engel kutusu onunla büyür (`pinKutusu`). Web'de 1. */
  fontScale = 1,
): GizliEtiketler {
  const gizli: GizliEtiketler = { etiket: new Set(), detay: new Set(), sol: new Set() };
  if (!bolge || bolge.latDelta <= 0 || bolge.lngDelta <= 0) return gizli;
  const pxLat = ekran.yukseklik / bolge.latDelta;
  const pxLng = ekran.genislik / bolge.lngDelta;
  type Kutu = { x1: number; y1: number; x2: number; y2: number; pin?: string };
  // #55 §A2: pin daireleri de engeldir — bir etiket başka bir pinin dairesinin üstüne binemez.
  // #1057 KK1: ayrılan pinin kuyruğu (6 pt nokta + ince çizgi) engel değildir.
  const yerlesen: Kutu[] = pinler
    .filter((p) => p.tur !== 'etiket' && p.tur !== 'kuyruk')
    .map((p) => {
      const cx = (p.konum.lng - bolge.merkez.lng) * pxLng;
      const cy = -(p.konum.lat - bolge.merkez.lat) * pxLat;
      return { ...pinKutusu(p, cx, cy, fontScale), pin: p.id };
    });
  const cakisiyor = (kutu: Kutu, sahip?: string) => yerlesen.some((k) => k.pin !== sahip && kutu.x1 < k.x2 && kutu.x2 > k.x1 && kutu.y1 < k.y2 && kutu.y2 > k.y1);
  const sirali = pinler
    .filter((p) => (p.tur === 'etiket' ? !!p.etiket : !!p.ad))
    .map((p) => ({ p, oncelik: etiketOnceligi(p) }))
    .sort((a, b) => b.oncelik - a.oncelik || a.p.id.localeCompare(b.p.id));
  for (const { p } of sirali) {
    const cx = (p.konum.lng - bolge.merkez.lng) * pxLng;
    const cy = -(p.konum.lat - bolge.merkez.lat) * pxLat;
    if (p.tur === 'etiket') {
      // #95: hapın glif yuvası bacağın ortasındadır; hap oradan sağa uzanır.
      const en = hapGenisligi(p.etiket ?? '');
      const kutu: Kutu = { x1: cx - HAP_GLIF_MERKEZ_PX, y1: cy - HAP_YUKSEKLIK / 2, x2: cx - HAP_GLIF_MERKEZ_PX + en, y2: cy + HAP_YUKSEKLIK / 2 };
      const basliktaKalir = kutu.y1 + ekran.yukseklik / 2 < ustBosluk;
      if (basliktaKalir || cakisiyor(kutu)) gizli.etiket.add(p.id);
      else yerlesen.push(kutu);
      continue;
    }
    const adEn = Math.min(kisaAd(p.ad!).length, ETIKET_EN_FAZLA);
    if (p.tur === 'v40') {
      // #1285 KK4: ad (sağda ya da solda) ve gizlenecek adlar `v40Yerlesim`'de kararlaştırıldı (adı sığmayan noktaya indi, adsız);
      // burada yalnız kutu engel olarak yerleşir. Üst katmanın (arama + çipler) altında kalan ad çizilmez.
      const kutu = v40AdKutusu(p, cx, cy, !!p.adSolda);
      if (kutu.y1 + ekran.yukseklik / 2 < ustBosluk) gizli.etiket.add(p.id);
      else {
        if (p.adSolda) gizli.sol!.add(p.id);
        yerlesen.push(kutu);
      }
      continue;
    }
    if (p.tur === 'kategori') {
      // #964 KK2 (kanvas `Harita_v37_Isimli`): ad dairenin SAĞINDA; sağda sığmazsa (başka pin / ad ya da ekran kenarı) SOLUNDA;
      // ikisinde de sığmazsa ad gizlenir, pin kalır. Seçili pinin adı hiç gizlenmez (lacivert hap sağa uzanır).
      const w = daireAdGenisligi(p.ad!);
      const y1 = cy - DAIRE_AD_YUKSEKLIK / 2;
      const y2 = cy + DAIRE_AD_YUKSEKLIK / 2;
      const sag: Kutu = { x1: cx + KATEGORI_PIN.cap / 2 + KATEGORI_PIN.bosluk, y1, x2: cx + KATEGORI_PIN.cap / 2 + KATEGORI_PIN.bosluk + w, y2 };
      const sol: Kutu = { x1: cx - KATEGORI_PIN.cap / 2 - KATEGORI_PIN.bosluk - w, y1, x2: cx - KATEGORI_PIN.cap / 2 - KATEGORI_PIN.bosluk, y2 };
      const yarimEn = ekran.genislik / 2;
      const ekranda = (k: Kutu) => k.x1 >= -yarimEn && k.x2 <= yarimEn;
      if (p.secili) {
        yerlesen.push(pinKutusu(p, cx, cy));
        continue;
      }
      if (y1 + ekran.yukseklik / 2 < ustBosluk) gizli.etiket.add(p.id);
      else if (ekranda(sag) && !cakisiyor(sag, p.id)) yerlesen.push(sag);
      else if (ekranda(sol) && !cakisiyor(sol, p.id)) {
        gizli.sol!.add(p.id);
        yerlesen.push(sol);
      } else gizli.etiket.add(p.id);
      continue;
    }
    if (p.tur === 'daire') {
      // #908 KK6 (kanvas `Harita_v32_Zoom` orta): kısa ad dairenin SAĞINDA; sığmazsa ad gizlenir, numara (daire) kalır.
      const x1 = cx + V24_DAIRE / 2 + DAIRE_AD_BOSLUK;
      const kutu: Kutu = { x1, y1: cy - DAIRE_AD_YUKSEKLIK / 2, x2: x1 + daireAdGenisligi(p.ad!), y2: cy + DAIRE_AD_YUKSEKLIK / 2 };
      if (kutu.y1 + ekran.yukseklik / 2 < ustBosluk || cakisiyor(kutu, p.id)) gizli.etiket.add(p.id);
      else yerlesen.push(kutu);
      continue;
    }
    const ust = cy + etiketUstu(p);
    const kutuYap = (detay: boolean): Kutu => {
      const en = Math.max(adEn, detay ? 11 : 0) * HARF_PX + 12;
      return { x1: cx - en / 2, y1: ust, x2: cx + en / 2, y2: ust + etiketYuksekligi(detay) };
    };
    const detayli = detayGoster(p, bolge.zoom);
    const tam = kutuYap(detayli);
    // #71 KK5: üst katmanın (arama + çipler + hap) altında kalan ad çizilmez (seçili pin dahil).
    if (tam.y1 + ekran.yukseklik / 2 < ustBosluk) {
      gizli.etiket.add(p.id);
      continue;
    }
    // #65: seçili iğnenin adı ucun hemen altında — komşu pin dairesine binse de gizlenmez (en üstte çizilir, pinZ 40).
    if (p.secili || !cakisiyor(tam, p.id)) {
      yerlesen.push(tam);
      continue;
    }
    if (detayli) {
      const sade = kutuYap(false);
      if (!cakisiyor(sade, p.id)) {
        gizli.detay.add(p.id);
        yerlesen.push(sade);
        continue;
      }
    }
    gizli.etiket.add(p.id);
  }
  return gizli;
}

/**
 * Pinlerin üst üste binme sırası (#59 §A3): konum > seçili > otel > seçili günün durakları (sıra no küçük üstte, #61 §5:
 * üst üste binen duraklarda görünen numara ve altındaki ad aynı pine ait olsun) > listede / diğer gün durağı > diğer > hap.
 * #835 KK4: değerler TAMSAYI — react-native-maps zIndex'i Android'de `Math.round`, iOS'ta `(int)` ile yuvarlar; kesirli sıra
 * cihazda kaybolur. Numaralı v24 pini (`z`) 1–999 aralığında (`1000 - no`), gün daireleri (0) altta, otel / seçili üstte.
 */
export function pinZ(p: HaritaPini): number {
  if (p.tur === 'konum') return 5000;
  // #909 KK2: dokunulan Google yeri seçili gibi en önde.
  if (p.tur === 'google') return 4000;
  if (p.secili) return 4000;
  if (p.tur === 'v40') return v40Z(p);
  if (p.tur === 'otel') return 3000;
  // #835 KK4: ev dairesi otel gibi; numaralı daire / hap sıra numarasına göre (`z`, küçük numara üstte).
  if (p.tur === 'daire' && p.hapRozet === 'ev') return 3000;
  if (p.z !== undefined) return Math.round(p.z);
  if (p.tur === 'durak' && (p.opaklik ?? 1) >= 1) {
    const sira = Number(p.etiket);
    return 2900 - (Number.isFinite(sira) && sira > 0 ? Math.min(sira, 19) : 19) * 10;
  }
  if (p.tur === 'durak' || p.tur === 'listede') return 900;
  // #758 KK4–KK5: ev hapı otel gibi; listede (tik) hapı listede gibi; küme numaralı hapların, haplar noktaların üstünde.
  // #835: tikli daire (il listesinde olmayan listedeki yer, `z`'siz) tikli hapla aynı.
  if (p.tur === 'hap' || p.tur === 'daire') return p.hapRozet === 'ev' ? 3000 : p.hapRozet === 'tik' ? 900 : 500;
  if (p.tur === 'kume') return 700;
  // #908 KK5: bölge kümesi numaralı dairelerin (1–999) ve tikli yerlerin üstünde, otelin altında.
  if (p.tur === 'bolge') return 1500;
  // #758 KK8: gün daireleri arka planda — öneri noktalarının (100) altında.
  // #1057 KK1: ayrılan pinin kuyruğu (nokta + çizgi) bütün pinlerin altında.
  if (p.tur === 'etiket' || p.tur === 'gun' || p.tur === 'kuyruk') return 0;
  return p.oneCikan ? 500 : 100;
}

/**
 * Görünümlü işaretçinin çapası: daire merkezi (etiket dairenin altında: daire + 2 px + etiket kutusu); seçili iğnede
 * ucu (iğne + 4 px + etiket kutusu).
 */
export function pinCapasi(p: HaritaPini, detay = false): { x: number; y: number } {
  if (p.secili && !seciliKareMi(p)) {
    const gorunen = igneGorunenBoy(igneOlcusu(p));
    return { x: 0.5, y: gorunen / (gorunen + IGNE.etiketPayi + etiketYuksekligi(detay)) };
  }
  const d = pinCapi(p);
  return { x: 0.5, y: d / 2 / (d + 2 + etiketYuksekligi(detay)) };
}

/** #758 KK4: hap pininin gölge payı (px) — Android işaretçi bitmap'i görünüm sınırında kesilir; gölge pay içinde kalır. */
export const V18_HAP_PAY = 4;
export const V18_HAP_YUKSEKLIK = 30;
/**
 * #758 KK9 (kanvas `YerEkle_v18_Acilis` · `_Secili`): hapın sağ üst köşesindeki avatar dıştan 24 pt (2 pt beyaz kenar
 * dahil), hapın üstünden 2 pt taşar.
 */
export const V18_AVATAR_CAP = 24;
/**
 * KK9: avatar hapın sağ kenarından bu kadar taşar (avatarın solu kenarın 4 pt içinde). Avatarlı hapta yatay pay iki yanda da
 * bu kadar büyür, çapa ortada kalır.
 */
export const V18_AVATAR_TASMA = V18_AVATAR_CAP - 4;
/** #835 KK4 (kanvas `YerEkle_v24_TumIl`): numaralı daire 30 pt. */
export const V24_DAIRE = 30;
/** #758 KK8 → #835 (kanvas `YerEkle_v24_TumIl`): gün durağı dairesi 24 pt (yalnız Yer ekle v24 haritası kullanır). */
export const GUN_PIN_CAP = 24;
/** #1373 KK1 (kanvas `Plan_v13_Genel`): Plan genel bakış durağı 24 pt daire; görünüm her yanda `pay` kadar gölge payı taşır. */
export const GENEL_DURAK = { cap: 24, pay: 4 } as const;
/**
 * #909 KK2 (kanvas `Harita_v32_Haritadan`): Google yeri işareti — 34 pt lacivert daire (3 pt beyaz kenar), altında 3 × 8 sap; görünüm
 * her yanda `pay` kadar gölge payı taşır (Android bitmap'i görünüm sınırında keser).
 */
export const GOOGLE_PIN = { cap: 34, sap: 8, pay: 4, adBosluk: 5 } as const;
/** Google yeri işaretinin dairesinin merkezi konumun (sapın ucunun) bu kadar px üstünde. */
export const GOOGLE_PIN_MERKEZ = GOOGLE_PIN.sap + GOOGLE_PIN.cap / 2;
/**
 * #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): işaretin yanındaki ad (`hapMetin`) — daireden 5 pt sağda, 12/800 Gece,
 * beyaz hale, dairenin ortasıyla aynı hizada; sabit genişlikte kutu (`daireAdGenisligi`). Ad yoksa 0.
 */
export function googleAdGenisligi(p: Partial<Pick<HaritaPini, 'hapMetin'>>): number {
  return p.hapMetin ? GOOGLE_PIN.adBosluk + daireAdGenisligi(p.hapMetin) : 0;
}
/**
 * #964 KK6–KK7: Google dokunuş olayındaki yer adı (Android'de satır sonu içerebilir) tek satıra; boşsa null. Yalnız ekranda.
 */
export function poiAdi(ham: string | null | undefined): string | null {
  const ad = (ham ?? '').replace(/\s+/g, ' ').trim();
  return ad || null;
}

/**
 * #758 KK4–KK5: v18 pinlerinin çapası — hap ucu konumda (kanvas: translate(-50%, -100%), altta pay kadar boşluk), nokta,
 * küme ve gün dairesi (KK8) merkezde. Diğer türlerde null.
 */
export function v18Capasi(p: Pick<HaritaPini, 'tur'> & Partial<Pick<HaritaPini, 'hapAlt' | 'hapMetin' | 'secili' | 'ad' | 'arkadas' | 'adSolda' | 'kuyruk'>>, adGorunur = false): { x: number; y: number } | null {
  if (p.tur === 'kategori') return kategoriCapasi(p, adGorunur);
  if (p.tur === 'v40') return v40Capasi(p, adGorunur);
  // #909 KK2: çapa sapın ucu (görünümün altındaki gölge payının üstü).
  // #964 KK6–KK7: yanında ad varsa görünüm sağa uzar; çapa yine dairenin altındaki sapın ucu.
  // #1285 KK7: Google yeri seçili damla — çapa damlanın ucu.
  if (p.tur === 'google') return v40Capasi({ secili: true, hapMetin: p.hapMetin }, true);
  if (p.tur === 'daire' && p.ad && adGorunur) {
    // #908 KK6: kısa ad dairenin sağında, sabit genişlikte kutuda — çapa dairenin merkezi (soldan pay + yarıçap).
    const pay = p.arkadas ? V24_AVATAR_PAY : V24_DAIRE_PAY;
    const en = 2 * pay + V24_DAIRE + DAIRE_AD_BOSLUK + daireAdGenisligi(p.ad);
    return { x: (pay + V24_DAIRE / 2) / en, y: 0.5 };
  }
  if (p.tur === 'hap' && p.hapAlt !== undefined) {
    // #908: iki satırlı hapın ucu (alt orta) konumda; gölge payı her yanda IKI_SATIR_PAY.
    const { boy } = ikiSatirHapOlcusu(p);
    return { x: 0.5, y: (boy + IKI_SATIR_PAY) / (boy + 2 * IKI_SATIR_PAY) };
  }
  if (p.tur === 'hap') return { x: 0.5, y: (V18_HAP_YUKSEKLIK + V18_HAP_PAY) / (V18_HAP_YUKSEKLIK + 2 * V18_HAP_PAY) };
  // #1057 KK1: kuyruğun çapası gerçek konumdaki noktanın merkezi (görünümün ortası).
  if (p.tur === 'kuyruk') {
    const g = kuyrukGeometrisi(p.kuyruk);
    return { x: g.nokta.x / g.en, y: g.nokta.y / g.boy };
  }
  // #1373: genel bakış durağı merkezde (gölge payı her yanda eşit).
  if (p.tur === 'nokta' || p.tur === 'kume' || p.tur === 'gun' || p.tur === 'daire' || p.tur === 'bolge' || p.tur === 'genelDurak') return { x: 0.5, y: 0.5 };
  return null;
}

// ---------------------------------------------------------------- #908 seçili durum ve yakınlığa göre pinler

/**
 * #908 KK1 · KK7 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom` yakın): iki satırlı hap — dolgu 5 / 11 / 5 / 5, köşe 16, 22 pt
 * rozet, aralık 7; ad 13/800 (satır 15), alt satır 11/600 (satır 13). Seçili %12 büyük (`SECILI_OLCEK`).
 */
export const IKI_SATIR = { dolguDikey: 5, dolguSol: 5, dolguSag: 11, rozet: 22, aralik: 7, adSatir: 15, altSatir: 13, kose: 16 } as const;
/** #908 KK1: seçili pin %12 büyür. */
export const SECILI_OLCEK = 1.12;
/** İki satırlı hapın gölge payı (px): gölge 0 2 8 bitmap sınırında kesilmesin. */
export const IKI_SATIR_PAY = 8;
/** Ad ve alt satırın ortalama harf genişliği (px; 13/800 ve 11/600). */
const IKI_SATIR_AD_HARF = 7.4;
const IKI_SATIR_ALT_HARF = 6;

/** İki satırlı hapın görünen ölçüsü (pay hariç; seçiliyse %12 büyük). Alt satırı boşsa tek satır yüksekliği. */
export function ikiSatirHapOlcusu(p: Pick<HaritaPini, 'hapMetin' | 'hapAlt'> & Partial<Pick<HaritaPini, 'secili'>>): { en: number; boy: number; olcek: number } {
  const k = p.secili ? SECILI_OLCEK : 1;
  const alt = p.hapAlt ?? '';
  const icerik = Math.max(IKI_SATIR.rozet, IKI_SATIR.adSatir + (alt ? IKI_SATIR.altSatir : 0));
  const metin = Math.max(Math.min(kisaAd(p.hapMetin ?? '').length, ETIKET_EN_FAZLA) * IKI_SATIR_AD_HARF, alt.length * IKI_SATIR_ALT_HARF);
  return { en: (IKI_SATIR.dolguSol + IKI_SATIR.rozet + IKI_SATIR.aralik + metin + IKI_SATIR.dolguSag) * k, boy: (2 * IKI_SATIR.dolguDikey + icerik) * k, olcek: k };
}

/**
 * #908 KK5 / #955 KK1 (kanvas `Harita_v32_Zoom` uzak): bölge kümesi hapı 32 pt içerik (dolgu 4 + 24 pt sayı dairesi + 4)
 * + 2 pt beyaz kenar = toplam 36 pt. Çapa (orta) ve dokunma / çakışma kutusu bu yükseklikle.
 */
export const BOLGE_KUME_YUKSEKLIK = 36;
/** Bölge kümesinin gölge payı (px). */
export const BOLGE_KUME_PAY = 6;
export function bolgeKumeGenisligi(p: Pick<HaritaPini, 'hapMetin'>): number {
  return 4 + 24 + 7 + Math.min(kisaAd(p.hapMetin ?? '').length, ETIKET_EN_FAZLA) * IKI_SATIR_AD_HARF + 12 + 4;
}

/** #908 KK6 (kanvas `Harita_v32_Zoom` orta): dairenin sağındaki kısa ad — daireden 3 pt, 12/800, satır 16. */
export const DAIRE_AD_BOSLUK = 3;
export const DAIRE_AD_YUKSEKLIK = 16;
const DAIRE_AD_HARF_PX = 7;
/**
 * Kısa ad kutusunun genişliği (px): işaretçi görünümü bu genişlikte çizilir, çapa ve çakışma aynı sayıyla hesaplanır.
 * #1324 KK2: `yazi` `'gri'` → gri Google pininin adı (11/600; harf genişliği iki satırlı hapın 11/600 alt satırıyla aynı).
 * Varsayılan 12 pt ad.
 */
export function daireAdGenisligi(ad: string, yazi: 'ad' | 'gri' = 'ad'): number {
  return Math.round(Math.min(kisaAd(ad).length, ETIKET_EN_FAZLA) * (yazi === 'gri' ? IKI_SATIR_ALT_HARF : DAIRE_AD_HARF_PX) + 4);
}
// ---------------------------------------------------------------- #964 kategori pini (Harita v37)

/**
 * #964 KK1 (kanvas `Harita_v37_Isimli`): kategori pini — 26 pt kategori renginde daire, 2 pt beyaz kenar, 13 pt beyaz glif
 * (2,2 çizgi), gölge 0 1 4 %30; ad daireden 5 pt ötede, 12/800 Gece, beyaz hale (sabit genişlikte kutu: `daireAdGenisligi`).
 * `pay`: görünümün her yandaki gölge payı (Android bitmap'i görünüm sınırında keser).
 */
export const KATEGORI_PIN = { cap: 26, glif: 13, bosluk: 5, pay: 4 } as const;
/**
 * #1057 KK2 seçili kategori pini (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39`; #964'teki v37 hapın yerine): pin
 * 34 pt kategori renginde daire (3 pt beyaz kenar, 16 pt beyaz glif, gölge 0 2 8 %40) + 6 pt sağında Lacivert ad hapı (26 pt,
 * köşe 13, yatay dolgu 10, ad 13/800 beyaz); numara yok, ikinci satır yok, büyüme yok. Çapa dairenin merkezi (konumun üstüne
 * ayrı bir işaret binmez). `pay`: görünümün her yandaki gölge payı.
 */
export const KATEGORI_SECILI = { cap: 34, kenar: 3, glif: 16, aralik: 6, hapBoy: 26, hapDolgu: 10, kose: 13, pay: 8 } as const;

/**
 * #985 KK-ek3 → #1057: seçili hapta ad tam yazılır; kısaltma yalnız pin en dar telefona (360 pt, iki yanda 16 pt) sığmadığında:
 * daire + aralık + hap ≤ 328 pt → metin ≤ 328 − (34 + 6 + 2 × 10) − 4 = 264 pt → 13/800'de (7,4 pt/harf) en çok 35 harf.
 */
export const SECILI_AD_EN_FAZLA = Math.floor((360 - 2 * 16 - (KATEGORI_SECILI.cap + KATEGORI_SECILI.aralik + 2 * KATEGORI_SECILI.hapDolgu) - 4) / IKI_SATIR_AD_HARF);
export function seciliHapAdi(ad: string): string {
  return kisaAd(ad, SECILI_AD_EN_FAZLA);
}

/** Seçili kategori pininin ad hapındaki metin genişliği (px; sabit genişlikte kutu). v39'da ikinci satır yok. */
export function kategoriSeciliMetinGenisligi(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt'>>): number {
  const ad = seciliHapAdi(p.hapMetin ?? p.ad ?? '');
  return Math.round(ad.length * IKI_SATIR_AD_HARF + 4);
}

/**
 * #1065 KK10: seçili kategori pininde ad hapı var mı — adı olmayan (listedeki adsız) pinde hap yok, yalnız 34 pt seçili daire
 * (kanvasta adsız seçili hal yok: ad yoksa hap da yok).
 */
export function kategoriSeciliHapVar(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad'>>): boolean {
  return seciliHapAdi(p.hapMetin ?? p.ad ?? '') !== '';
}

/** Seçili kategori pininin ölçüsü (pay hariç): daire + aralık + ad hapı; `daireX` dairenin merkezinin soldan uzaklığı. */
export function kategoriSeciliOlcusu(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt'>>): { en: number; boy: number; daireX: number } {
  const k = KATEGORI_SECILI;
  // #1065 KK10: adsız pinde yalnız daire.
  if (!kategoriSeciliHapVar(p)) return { en: k.cap, boy: k.cap, daireX: k.cap / 2 };
  return { en: k.cap + k.aralik + 2 * k.hapDolgu + kategoriSeciliMetinGenisligi(p), boy: k.cap, daireX: k.cap / 2 };
}

/** Seçili kategori pini görünümünün her yandaki payı (px): gölge payı (Android bitmap'i görünüm sınırında keser). */
export function kategoriSeciliPaylari(): { sol: number; sag: number; dikey: number } {
  const k = KATEGORI_SECILI;
  return { sol: k.pay, sag: k.pay, dikey: k.pay };
}

/** Seçili kategori pininin kutusu (px), dairenin merkezine göre — çakışma hesabı bunu kullanır. */
export function kategoriSeciliKutusu(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt'>>): { sol: number; sag: number; yari: number } {
  const { en, boy, daireX } = kategoriSeciliOlcusu(p);
  return { sol: daireX, sag: en - daireX, yari: boy / 2 };
}

/**
 * #1006 KK1: seçili hap ekrana sığsın — kamera pini değil, seçili görünümün ortasını ortalar. Ortası dairenin merkezinden
 * bu kadar sağdadır (px; `kategoriSeciliKutusu`). Ortalanınca sağ kenar ekranın ortasından en çok 328 / 2 pt ötede kalır
 * (`SECILI_AD_EN_FAZLA`): 360 pt'de de iki yanda 16 pt boşluk.
 */
export function seciliHapOrtaKaymasi(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt'>>): number {
  const { sol, sag } = kategoriSeciliKutusu(p);
  return (sag - sol) / 2;
}

/** Seçili hapın kamera merkezi: pin kadar kuzey-güney, hapın ortası kadar doğu. `derecePx`: haritada 1 px'in boylam açıklığı. */
export function seciliHapMerkezi(konum: Konum, p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt'>>, derecePx: number): Konum {
  return { lat: konum.lat, lng: konum.lng + seciliHapOrtaKaymasi(p) * derecePx };
}

/** #964: kategori pininin çapası — her halde dairenin merkezi (ad sağda, solda ya da gizli; seçili hapta da). */
export function kategoriCapasi(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad' | 'hapAlt' | 'secili' | 'adSolda'>>, adGorunur: boolean): { x: number; y: number } {
  if (p.secili) {
    const { en, daireX } = kategoriSeciliOlcusu(p);
    const { sol, sag } = kategoriSeciliPaylari();
    return { x: (sol + daireX) / (sol + en + sag), y: 0.5 };
  }
  if (!p.ad || !adGorunur) return { x: 0.5, y: 0.5 };
  const pay = KATEGORI_PIN.pay;
  const en = 2 * pay + KATEGORI_PIN.cap + KATEGORI_PIN.bosluk + daireAdGenisligi(p.ad);
  const r = KATEGORI_PIN.cap / 2;
  return { x: (p.adSolda ? en - pay - r : pay + r) / en, y: 0.5 };
}

// ---------------------------------------------------------------- #1285 Harita v40 (Google tarzı pin dili)

/**
 * #1285 (UX önerileri kanvası r52 `Harita_v40_PinDili` · `Harita_v40_Genel` · `Harita_v40_Secili`): v40 ölçüleri (pt).
 * - öneri pini 24 daire, 2 beyaz kenar, 12 glif (2,3 çizgi); ad daireden 4 ötede, 12/700, satır 14;
 * - küçük nokta 12 (2 beyaz kenar);
 * - listende 26 turuncu daire + 13 Gece tik (3,2 çizgi); ad 12/800 Gece;
 * - otel 28 Lacivert kare (köşe 8, 2 beyaz kenar) + 15 yatak; ad "Otelin" 12/800 Lacivert;
 * - en sevilen rozeti 11 (1,5 beyaz kenar), dairenin sağ üstünden 3 taşar;
 * - seçili damla 38 × 50 (baş çemberi merkezi uçtan 32 yukarıda), 16 beyaz glif; ad 13/800 kırmızı, damlanın ortasından 22 sağda,
 *   başın hizasında; çapa damlanın ucu.
 * `pay`: görünümün her yandaki gölge payı (Android bitmap'i görünüm sınırında keser).
 */
export const V40 = {
  pin: 24,
  pinGlif: 12,
  nokta: 12,
  listende: 26,
  listendeGlif: 13,
  otel: 28,
  otelGlif: 15,
  rozet: 11,
  rozetTasma: 3,
  adBosluk: 4,
  adSatir: 14,
  damla: { en: 38, boy: 50, basY: 18, glif: 16, glifUst: 9, adX: 22, adSatir: 16 },
  // KK5 (kanvas `Harita_v40_Uzak`): bölge adı büyük gri harf 13/800, harf aralığı 0,06 em (0,78 pt).
  bolgeAdiPunto: 13,
  bolgeAdiAralik: 0.78,
  bolgeAdiSatir: 16,
  pay: 4,
  // #1285 KK9b (kanvas `Harita_v40_Kategori` · `_PinDili` "Google'ın yeri"): gri Google pini 16 pt, 9 pt glif, ad 3 pt ötede
  // (11/600); adı sığmayanın noktası 12 pt.
  google: 16,
  googleGlif: 9,
  googleAdBosluk: 3,
  googleNokta: 12,
} as const;

const V40_DAMLA_AD_HARF = 7.4;

/** v40 pininin gövde yarıçapı (pt): öneri 12, nokta 6, listende 13, otel 14; bölge adının gövdesi yok. */
export function v40Yaricap(p: Pick<HaritaPini, 'v40Bicim'>): number {
  switch (p.v40Bicim) {
    case 'nokta':
      return V40.nokta / 2;
    case 'listende':
      return V40.listende / 2;
    case 'otel':
      return V40.otel / 2;
    case 'bolgeAdi':
      return 0;
    case 'google':
      return V40.google / 2;
    case 'googleNokta':
      return V40.googleNokta / 2;
    default:
      return V40.pin / 2;
  }
}

/** Seçili damlanın adı (13/800): seçili kategori pininin kısaltma kuralı (en dar telefona sığsın). */
export function v40DamlaAdi(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad'>>): string {
  return kisaAd(p.hapMetin ?? p.ad ?? '', SECILI_AD_EN_FAZLA);
}
export function v40DamlaAdGenisligi(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad'>>): number {
  const ad = v40DamlaAdi(p);
  return ad ? Math.round(ad.length * V40_DAMLA_AD_HARF + 4) : 0;
}
/**
 * #1285 KK5b: uzakta bölge adının (BÜYÜK HARF, 13/800, harf aralığı 0,06 em) ölçülen genişliği: Figtree 800'ün harf genişlik
 * tablosu (fontun `hmtx`'i) + her harfin ardındaki aralık (iOS, Android ve web aralığı son harften sonra da ekler). Kerning
 * eklenmez; bu adlarda kerning yalnız daraltır, ölçü sığmayacak tarafta yanılmaz. Hem çakışma kutusu hem de çizilen yazının en
 * küçük genişliği bu değer: ad kesilmez, kutu çizimle aynı.
 * #1469 KK2: bölge adının `Text`'i sistem yazı büyütmesiyle büyür (punto, harf aralığı ve satır yüksekliği aynı çarpanla).
 * Çakışma kutusu da `fontScale` ile büyür (#1462'deki gibi); web'de `fontScale` 1. Çizilen yazının en küçük genişliği
 * (`minWidth`) 1'deki ölçü kalır: büyüyen yazı kendi genişliğini alır.
 * #1479 KK4: büyüme raf başlığındaki gibi sınırlı: `Text` `maxFontSizeMultiplier={V40_BOLGE_ADI_YAZI_CARPANI}` (1,3) ile
 * durur, kutu da aynı çarpanda (`v40BolgeAdiOlcegi`); 1,3'ün üstünde kutu 1,3'teki kutudur.
 */
export function v40BolgeAdGenisligi(ad: string, fontScale = 1): number {
  if (!ad) return 0;
  return Math.ceil((ekstraGenislik(ad, V40.bolgeAdiPunto) + Array.from(ad).length * V40.bolgeAdiAralik) * v40BolgeAdiOlcegi(fontScale));
}
/** #1479 KK4: haritadaki bölge adının en çok büyüdüğü sistem yazı çarpanı (raf başlığındaki kural: `Text` ve kutu aynı sınırda). */
export const V40_BOLGE_ADI_YAZI_CARPANI = 1.3;
/** #1479 KK4: bölge adının ekranda çizildiği çarpan: `min(fontScale, 1,3)` (Text `maxFontSizeMultiplier`'da durur). */
export function v40BolgeAdiOlcegi(fontScale = 1): number {
  return Math.min(fontScale, V40_BOLGE_ADI_YAZI_CARPANI);
}

/**
 * v40 pininin gövde kutusu (adsız), konumun ekran noktasına göre. Damlada baş + gövde ucun üstünde. #1469 KK2: bölge adının
 * kutusu sistem yazı büyütmesiyle (`fontScale`) büyür; diğer gövdeler (daire, nokta, damla) yazı değil, büyümez.
 */
export function v40GovdeKutusu(p: Pick<HaritaPini, 'v40Bicim' | 'secili' | 'hapMetin'>, cx: number, cy: number, fontScale = 1): { x1: number; y1: number; x2: number; y2: number } {
  if (p.secili) return { x1: cx - V40.damla.en / 2, y1: cy - V40.damla.boy, x2: cx + V40.damla.en / 2, y2: cy };
  if (p.v40Bicim === 'bolgeAdi') {
    const en = v40BolgeAdGenisligi(p.hapMetin ?? '', fontScale);
    const boy = V40.bolgeAdiSatir * v40BolgeAdiOlcegi(fontScale);
    return { x1: cx - en / 2, y1: cy - boy / 2, x2: cx + en / 2, y2: cy + boy / 2 };
  }
  const r = v40Yaricap(p);
  return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
}

/** Gövde ile ad arası (pt): öneri 4, gri Google pini 3 (kanvas). */
export function v40AdBoslugu(p: Pick<HaritaPini, 'v40Bicim'>): number {
  return p.v40Bicim === 'google' ? V40.googleAdBosluk : V40.adBosluk;
}

/** #1324 KK2: v40 pininin ad kutusu genişliği — gri Google pininde 11/600, diğerlerinde 12 pt ad. */
export function v40AdGenisligi(p: Pick<HaritaPini, 'v40Bicim'>, ad: string): number {
  return daireAdGenisligi(ad, p.v40Bicim === 'google' ? 'gri' : 'ad');
}

/** v40 pininin ad kutusu: dairenin sağında (ya da solunda) 4 pt ötede; seçili damlada başın hizasında, 22 pt sağda. */
export function v40AdKutusu(p: Pick<HaritaPini, 'v40Bicim' | 'secili' | 'hapMetin' | 'ad'>, cx: number, cy: number, solda: boolean): { x1: number; y1: number; x2: number; y2: number } {
  if (p.secili) {
    const y = cy - (V40.damla.boy - V40.damla.basY);
    const x1 = cx + V40.damla.adX;
    return { x1, y1: y - V40.damla.adSatir / 2, x2: x1 + v40DamlaAdGenisligi(p), y2: y + V40.damla.adSatir / 2 };
  }
  const w = v40AdGenisligi(p, p.ad ?? '');
  const r = v40Yaricap(p);
  const b = v40AdBoslugu(p);
  const y1 = cy - V40.adSatir / 2;
  const y2 = cy + V40.adSatir / 2;
  return solda ? { x1: cx - r - b - w, y1, x2: cx - r - b, y2 } : { x1: cx + r + b, y1, x2: cx + r + b + w, y2 };
}

/** v40 işaretçisinin çapası: daire merkezi (ad sağda, solda ya da yok); seçili damlada ucu; bölge adında orta. */
export function v40Capasi(p: Pick<HaritaPini, 'v40Bicim' | 'secili' | 'hapMetin' | 'ad' | 'adSolda'>, adGorunur: boolean): { x: number; y: number } {
  const pay = V40.pay;
  if (p.secili) {
    const adEn = v40DamlaAdGenisligi(p);
    const en = 2 * pay + V40.damla.en + (adEn ? V40.damla.adX - V40.damla.en / 2 + adEn : 0);
    return { x: (pay + V40.damla.en / 2) / en, y: (pay + V40.damla.boy) / (2 * pay + V40.damla.boy) };
  }
  if (p.v40Bicim === 'bolgeAdi' || p.v40Bicim === 'nokta' || p.v40Bicim === 'googleNokta' || !p.ad || !adGorunur) return { x: 0.5, y: 0.5 };
  const r = v40Yaricap(p);
  const w = v40AdGenisligi(p, p.ad);
  const en = 2 * pay + 2 * r + v40AdBoslugu(p) + w;
  return { x: (p.adSolda ? en - pay - r : pay + r) / en, y: 0.5 };
}

/**
 * #1285 KK7 (#1006 KK1 kuralı): seçili damla + adının kutusu, konuma (damlanın ucuna) göre — solda damlanın yarısı, sağda adın
 * sonu, üstte damlanın boyu. Ortalanınca 35 harflik ad 360 pt'de de iki yanda 16 pt içinde kalır.
 */
export function v40SeciliKutusu(p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad'>>): { sol: number; sag: number; ust: number } {
  const adEn = v40DamlaAdGenisligi(p);
  return { sol: V40.damla.en / 2, sag: adEn ? V40.damla.adX + adEn : V40.damla.en / 2, ust: V40.damla.boy };
}

/** Seçili damlanın kamera merkezi: kutunun ortası (doğuya adın yarısı, kuzeye damlanın yarısı). `derecePx`: 1 px'in boylamı. */
export function v40SeciliMerkezi(konum: Konum, p: Partial<Pick<HaritaPini, 'hapMetin' | 'ad'>>, derecePx: number): Konum {
  const k = v40SeciliKutusu(p);
  // Mercator: enlemin pikseli boylamınkinin cos(enlem) katı.
  return { lat: konum.lat + (k.ust / 2) * derecePx * Math.cos((konum.lat * Math.PI) / 180), lng: konum.lng + ((k.sag - k.sol) / 2) * derecePx };
}

/**
 * v40 pininin çizim sırası (seçili ve konum çekirdekte): otel > listende > en sevilen > öneri > bölge adı > nokta > Google yeri.
 * #1285 KK6c (kanvas `Harita_v40_Uzak`): uzakta bölge adı (beyaz haleli) noktaların üstünde, pinlerin altında (100 < z < 500); ada
 * değen nokta gizlenmez, altında kalır (dokunuşu `bolgeAdiDokunusu`).
 */
export function v40Z(p: Pick<HaritaPini, 'v40Bicim' | 'enSevilen'>): number {
  switch (p.v40Bicim) {
    case 'otel':
      return 3000;
    case 'listende':
      return 1000;
    case 'nokta':
      return 100;
    // #1285 KK9b: Google yerleri önerilerin (noktalar dahil) altında (kanvas `Harita_v40_Kategori`).
    case 'google':
      return 80;
    case 'googleNokta':
      return 70;
    case 'bolgeAdi':
      return 400;
    default:
      return p.enSevilen ? 600 : 500;
  }
}

/** v24 dairesinin işaretçi payı (px; `PinIcerigi` `v18Pay` 3, avatarlıda 10). */
export const V24_DAIRE_PAY = 3;
export const V24_AVATAR_PAY = 10;

/** Google zoom → enlem aralığı (yaklaşık): 360 / 2^zoom. */
export function zoomDelta(zoom: number) {
  return 360 / 2 ** zoom;
}

/**
 * #17: harita, son aramanın yapıldığı bölgeden belirgin uzaklaştı mı?
 * Merkez yarıçapın %30'undan fazla kaydıysa ya da ölçek %40'tan fazla değiştiyse evet.
 */
export function bolgedenUzaklasti(simdi: HaritaBolgesi, arama: HaritaBolgesi): boolean {
  if (mesafeM(simdi.merkez, arama.merkez) > arama.yaricapM * 0.3) return true;
  const oran = simdi.yaricapM / arama.yaricapM;
  return oran > 1.4 || oran < 1 / 1.4;
}

/** Harita dolgusu (mapPadding, dp). Sabit nesne: hazır değilken prop hiç değişmez, native taraf çağrılmaz. */
export const SIFIR_DOLGU = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

/**
 * #49: Android'de mapPadding, GoogleMap hazır olmadan değişirse native çöküş (NullPointerException) olur.
 * Harita hazır değilken ya da alt boşluk geçersizken hep aynı sıfır nesnesi döner.
 */
export function haritaDolgusu(hazir: boolean, altBosluk: number) {
  if (!hazir || !Number.isFinite(altBosluk) || altBosluk <= 0) return SIFIR_DOLGU;
  return { top: 0, right: 0, bottom: Math.round(altBosluk), left: 0 };
}

/**
 * #53 §5: noktaları görünür alana sığdıran kamera (merkez + Google zoom). `alan`: haritanın panel ve başlık dışında
 * kalan görünür kısmı (px). Web Mercator yaklaşımı; kenarlarda pay bırakılır, 11–16 arası sınırlanır.
 */
export function sigdir(noktalar: Konum[], alan: { genislik: number; yukseklik: number }, pay = 0.35): { konum: Konum; zoom: number } | null {
  if (noktalar.length === 0) return null;
  const latlar = noktalar.map((n) => n.lat);
  const lnglar = noktalar.map((n) => n.lng);
  const [g, k] = [Math.min(...latlar), Math.max(...latlar)];
  const [b, d] = [Math.min(...lnglar), Math.max(...lnglar)];
  const konum = { lat: (g + k) / 2, lng: (b + d) / 2 };
  if (noktalar.length === 1) return { konum, zoom: 15 };
  const cos = Math.cos((konum.lat * Math.PI) / 180);
  const zLng = d - b > 0 ? Math.log2((alan.genislik * 360) / ((d - b) * 256)) : 20;
  const zLat = k - g > 0 ? Math.log2((alan.yukseklik * 360 * cos) / ((k - g) * 256)) : 20;
  const zoom = Math.max(11, Math.min(16, Math.min(zLng, zLat) - pay));
  return { konum, zoom };
}

/**
 * #59 §B: Android bitmap izlemesi (tracksViewChanges) açık kalmalı mı? Görünüm imzası henüz yakalanmadıysa ya da pinin
 * beklediği PNG ikon (varsa) henüz yüklenmediyse. Yüklenme PNG anahtarına bağlıdır, imzaya değil: imza değişip PNG aynı
 * kalınca Image yeniden yüklenmez; yalnız 350 ms'lik yakalama turu çalışır.
 */
export function izlemeGerekli(imza: string, yakalanan: string | null, beklenenPng: string | null, yuklenenPng: string | null): boolean {
  return yakalanan !== imza || (beklenenPng !== null && yuklenenPng !== beklenenPng);
}

/**
 * #59 §B: işaretçinin görünümünü belirleyen her şey — değişince Android bitmap'i yeniden alınır (işaretçi yeniden
 * KURULMAZ; anahtar yalnız pin kimliğidir). Konum, opaklık ve z-sırası native özelliktir, imzaya girmez.
 */
export function isaretciImzasi(p: HaritaPini, etiketGizli: boolean, detay: boolean): string {
  return [p.tur ?? '', p.renk, p.etiket ?? '', p.hapRozet ?? '', p.hapMetin ?? '', p.hapAlt ?? '', p.arkadas ? `a${p.arkadas.harf ?? ''}` : '', p.ikon ?? '', p.kategoriRenk ?? '', p.etiketIkon ?? '', p.secili ? 1 : 0, p.kucuk ? 1 : 0, p.oneCikan ? 1 : 0, p.tamam ? 1 : 0, p.ad && !etiketGizli ? p.ad : '', detay ? 1 : 0, p.puan ?? '', p.yorumSayisi ?? '', p.glif ?? '', p.adSolda ? 'L' : '', p.kuyruk ? `${p.kuyruk.dx},${p.kuyruk.dy}` : '', p.v40Bicim ?? '', p.enSevilen ? 'E' : ''].join('|');
}

/**
 * #1057 KK1 · D1: kuyruğun görünümü yalnız nokta ile çizginin kutusu kadar (6 pt nokta + pine uzanan 1,5 pt çizgi): gerçek konumun
 * çevresinde fazladan dokunuş alanı yutmaz. `nokta`: noktanın merkezi (çapa), `cizgi`: çizginin döndürülmeden önceki kutusu (pt,
 * görünümün içinde; ortası noktayla pin merkezinin ortası) ve `aci` (derece, −90…90): #1093 her açıda noktadan pin merkezine tek düz
 * çizgi (halka ve geniş kaymalar çapraz; 0° kanvastaki `Harita_v39_Kart` yatay örneği).
 * #1118 KK3 (UX önerileri kanvası r50 `Harita_v39_KuyrukNoktasi`): noktanın çevresinde her durumda 2 pt beyaz halka (toplam 10 pt),
 * çizginin altında 3,5 pt beyaz hale (uçları yuvarlak: hale çizgiden her uçta 1,75 pt taşar). Kutu her yanda halka kadar (5 pt) pay
 * bırakır; `hale`: halenin döndürülmeden önceki kutusu (ortası ve açısı çizgininkiyle aynı).
 */
export const KUYRUK_NOKTA = 6;
export const KUYRUK_CIZGI = 1.5;
/** #1118 KK3: noktanın çevresindeki beyaz halkanın kalınlığı (pt). */
export const KUYRUK_HALKA = 2;
/** #1118 KK3: çizginin altındaki beyaz halenin kalınlığı (pt). */
export const KUYRUK_HALE = 3.5;
type KuyrukCizgisi = { x: number; y: number; en: number; boy: number; aci: number };
export function kuyrukGeometrisi(k: { dx: number; dy: number } | undefined): { en: number; boy: number; nokta: { x: number; y: number }; cizgi: KuyrukCizgisi; hale: KuyrukCizgisi } {
  const dx = k?.dx ?? 0;
  const dy = k?.dy ?? 0;
  // Pay: halkalı noktanın yarıçapı (5 pt); halenin yuvarlak ucu (1,75 pt) bunun içinde kalır.
  const r = Math.max(KUYRUK_NOKTA / 2 + KUYRUK_HALKA, KUYRUK_HALE / 2);
  const nokta = { x: r + Math.max(0, -dx), y: r + Math.max(0, -dy) };
  const uzunluk = Math.hypot(dx, dy);
  // Çizgi döndürmede ortasının çevresinde döner; 180° farklı açı aynı çizgi (−90…90'a indirgenir, yatayda 0).
  let aci = uzunluk > 0 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
  if (aci > 90) aci -= 180;
  if (aci <= -90) aci += 180;
  aci = Math.round(aci * 1000) / 1000 || 0;
  const orta = { x: nokta.x + dx / 2, y: nokta.y + dy / 2 };
  const cizgi = { x: orta.x - uzunluk / 2, y: orta.y - KUYRUK_CIZGI / 2, en: uzunluk, boy: KUYRUK_CIZGI, aci };
  const haleEn = uzunluk > 0 ? uzunluk + KUYRUK_HALE : 0;
  const hale = { x: orta.x - haleEn / 2, y: orta.y - KUYRUK_HALE / 2, en: haleEn, boy: KUYRUK_HALE, aci };
  return { en: Math.abs(dx) + 2 * r, boy: Math.abs(dy) + 2 * r, nokta, cizgi, hale };
}

/** #1057 KK1: kuyruk pininin kimlik öneki. */
export const KUYRUK_PIN_ON = 'k:';
/** #1118 KK3: seçili pinin gerçek konum noktasının (çizgisiz kuyruk) kimlik öneki. Dokunulmaz (`dokunusuIletir`). */
export const KUYRUK_NOKTA_PIN_ON = 'kn:';

/**
 * #1057 D1: kimliksiz işaretçi dokunuşunun koordinatı bir `k:` kuyruğunun noktasıysa (Android'de işaretçi dokunuşunun koordinatı işaretçinin
 * konumudur) kuyruğun sahibi pin; değilse null. Kuyruğa dokunuş sahibi pine gider, gerçek konumun çevresi ölü alan olmaz.
 */
export function kuyrukSahibi(pinler: readonly HaritaPini[], konum: Konum): string | null {
  const k = pinler.find((p) => p.tur === 'kuyruk' && p.id.startsWith(KUYRUK_PIN_ON) && Math.abs(p.konum.lat - konum.lat) < 1e-9 && Math.abs(p.konum.lng - konum.lng) < 1e-9);
  return k ? kuyrukSahibiId(k.id) : null;
}
/** `k:<pin>` → `<pin>`; kuyruk kimliği değilse aynı kimlik. */
export function kuyrukSahibiId(id: string): string {
  return id.startsWith(KUYRUK_PIN_ON) ? id.slice(KUYRUK_PIN_ON.length) : id;
}

/** #1118 KK3: bu koordinatta seçili pinin gerçek konum noktası (`kn:<pin>`, dokunulmaz) var mı? */
export function kuyrukNoktasiMi(pinler: readonly HaritaPini[], konum: Konum): boolean {
  return pinler.some((p) => p.id.startsWith(KUYRUK_NOKTA_PIN_ON) && Math.abs(p.konum.lat - konum.lat) < 1e-9 && Math.abs(p.konum.lng - konum.lng) < 1e-9);
}

/**
 * #1118 KK3: Android'de dokunulmaz işaretçi dokunuşu alttakine geçirmez (`tappable` yalnız iOS); gerçek konum noktasına dokunuş
 * (koordinat = nokta) altındaki yığın / bölge hapına çevrilir. Hap yoksa null (`Harita.native` dokunuşu kuyruğun sahibine verir).
 */
export function noktaninAltindakiHap(pinler: readonly HaritaPini[], bolge: HaritaBolgesi | null, ekran: { genislik: number; yukseklik: number }, konum: Konum): string | null {
  if (!bolge || bolge.latDelta <= 0 || bolge.lngDelta <= 0) return null;
  const pxLat = ekran.yukseklik / bolge.latDelta;
  const pxLng = ekran.genislik / bolge.lngDelta;
  const altta = pinler
    .filter((p) => p.tur === 'bolge')
    .filter((p) => {
      const k = pinKutusu(p, (p.konum.lng - konum.lng) * pxLng, (konum.lat - p.konum.lat) * pxLat);
      return k.x1 <= 0 && k.x2 >= 0 && k.y1 <= 0 && k.y2 >= 0;
    });
  return altta.sort((a, b) => pinZ(b) - pinZ(a))[0]?.id ?? null;
}

/**
 * #1285 KK6c: bölge adının kutusuna değen ve adın ALTINDA çizilen v40 işaretleri (nokta, gri Google yeri). Adın üstündeki pinler
 * (otel, listende, adlı öneri, seçili; #1506 Ürün madde 2: `pinZ(p) < v40Z(ad)`) dokunuşu zaten kendileri alır, aday sayılmaz.
 * Bölge bilinmiyorsa ya da kimlik bölge adı değilse boş.
 */
export function bolgeAdiAdaylari(
  pinler: readonly HaritaPini[],
  adId: string,
  bolge: HaritaBolgesi | null,
  ekran: { genislik: number; yukseklik: number },
  fontScale = 1,
): { p: HaritaPini; n: { x: number; y: number } }[] {
  const ad = pinler.find((p) => p.id === adId && p.v40Bicim === 'bolgeAdi');
  if (!ad || !bolge || bolge.latDelta <= 0 || bolge.lngDelta <= 0) return [];
  const pxLat = ekran.yukseklik / bolge.latDelta;
  const pxLng = ekran.genislik / bolge.lngDelta;
  const adZ = v40Z(ad);
  // Adın merkezine göre ekran noktası (px; y aşağı).
  const xy = (k: Konum) => ({ x: (k.lng - ad.konum.lng) * pxLng, y: -(k.lat - ad.konum.lat) * pxLat });
  const kutu = v40GovdeKutusu(ad, 0, 0, fontScale);
  return pinler.flatMap((p) => {
    if (p.tur !== 'v40' || p.v40Bicim === 'bolgeAdi' || p.id === adId || pinZ(p) >= adZ) return [];
    const n = xy(p.konum);
    const r = v40Yaricap(p);
    return n.x + r > kutu.x1 && n.x - r < kutu.x2 && n.y + r > kutu.y1 && n.y - r < kutu.y2 ? [{ p, n }] : [];
  });
}

/**
 * #1506 Ürün madde 1: Android'de adın altında birden çok aday varken dokunuş hangisine olduğunu söylemez; kamera adayların
 * kutusuna yakınlaşır (Google Haritalar gibi), noktalar ayrışınca tek dokunuşla seçilir. Açıklık: adayların kutusu her yanda kendi
 * boyu kadar payla (adaylar ekranın ortasındaki üçte birde), en az zoom 18 açıklığı ve en az şimdiki açıklığın 1/8'i (tek
 * dokunuşta en çok 3 zoom seviyesi; uzaktan zoom 18'e sıçramaz); sonra en çok şimdiki açıklığın yarısı (en az 1 seviye: hep
 * yakınlaşır, son sınır bu). Zoom 18'de bile ayrışmayan adaylar burada değil, `bolgeAdiDokunusu`nda doğrudan seçilir.
 */
export function bolgeAdiAdayBolgesi(adaylar: readonly Konum[], simdi: HaritaBolgesi): { merkez: Konum; latDelta: number; lngDelta: number } | null {
  if (adaylar.length < 2) return null;
  const lat = adaylar.map((k) => k.lat);
  const lng = adaylar.map((k) => k.lng);
  const [lat1, lat2, lng1, lng2] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)];
  const enAz = zoomDelta(18);
  const delta = (aralik: number, simdiki: number) => Math.min(simdiki / 2, Math.max(enAz, simdiki / 8, aralik * 3));
  return { merkez: { lat: (lat1 + lat2) / 2, lng: (lng1 + lng2) / 2 }, latDelta: delta(lat2 - lat1, simdi.latDelta), lngDelta: delta(lng2 - lng1, simdi.lngDelta) };
}

/**
 * #1285 KK6c: bölge adı noktaların üstünde. Android'de işaretçinin `tappable`'ı yok: adın altındaki noktaya dokunuş adın
 * işaretçisine (`identifier` = adın kimliği) düşer. Hedef, adın kutusuna değen v40 işaretlerinden (nokta, pin, gri Google yeri)
 * seçilir:
 * - dokunuşun gerçek koordinatı varsa (adın konumundan farklı) ona en yakın olan (eşitlikte pinZ yüksek olan);
 * - koordinat adın konumuysa (Android onMarkerClick işaretçinin konumunu verir, dokunuş noktasını değil) yalnız tek aday varsa o;
 *   birden çok aday varsa hangisine dokunulduğu bilinemez: seçim yok (`Harita.native` kamerayı adayların kutusuna yakınlaştırır,
 *   `bolgeAdiAdayBolgesi`). Adaylar zoom 18'de bile 1 px'ten az ayrışıyorsa (aynı / çok yakın koordinat) yakınlaşma işe yaramaz:
 *   pinZ'si en yüksek aday seçilir.
 * Ada değen işaret yoksa ya da bölge bilinmiyorsa seçim yok (`null`).
 */
export function bolgeAdiDokunusu(
  pinler: readonly HaritaPini[],
  adId: string,
  bolge: HaritaBolgesi | null,
  ekran: { genislik: number; yukseklik: number },
  dokunus: Konum | null,
  fontScale = 1,
): string | null {
  const ad = pinler.find((p) => p.id === adId && p.v40Bicim === 'bolgeAdi');
  if (!ad || !bolge || bolge.latDelta <= 0 || bolge.lngDelta <= 0) return null;
  const adaylar = bolgeAdiAdaylari(pinler, adId, bolge, ekran, fontScale);
  if (adaylar.length === 0) return null;
  const gercek = !!dokunus && (Math.abs(dokunus.lat - ad.konum.lat) > 1e-9 || Math.abs(dokunus.lng - ad.konum.lng) > 1e-9);
  if (!gercek || !dokunus) {
    if (adaylar.length === 1) return adaylar[0].p.id;
    // Şimdiki px aralığı zoom 18 ölçeğine çevrilir (açıklık oranı kadar büyür).
    const olcek = bolge.latDelta / zoomDelta(18);
    const xs = adaylar.map((a) => a.n.x);
    const ys = adaylar.map((a) => a.n.y);
    const aralik = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * olcek;
    if (aralik >= 1) return null;
    return adaylar.reduce((a, b) => (pinZ(b.p) > pinZ(a.p) ? b : a)).p.id;
  }
  const pxLat = ekran.yukseklik / bolge.latDelta;
  const pxLng = ekran.genislik / bolge.lngDelta;
  const t = { x: (dokunus.lng - ad.konum.lng) * pxLng, y: -(dokunus.lat - ad.konum.lat) * pxLat };
  let enYakin: { id: string; d: number; z: number } | null = null;
  for (const { p, n } of adaylar) {
    const d = Math.hypot(n.x - t.x, n.y - t.y);
    const z = pinZ(p);
    if (!enYakin || d < enYakin.d - 1e-6 || (Math.abs(d - enYakin.d) <= 1e-6 && z > enYakin.z)) enYakin = { id: p.id, d, z };
  }
  return enYakin?.id ?? null;
}

/** #73 B: dokunma hedefi — pin merkezine en çok bu kadar px (≥ 44 px kutu). Uzun basmada 28 (eski kural). */
export const DOKUNMA_ESIGI_PX = 22;
/**
 * #73 B: harita / işaretçi dokunuşunun koordinatından en yakın pin (merkeze ≤ esik px); eşitlikte pinZ yüksek olan.
 * Daire pinde merkez koordinatta; seçili iğnede baş merkezi ucun (koordinatın) üstünde (iğne boyu − baş yarıçapı).
 * Rota hapı, konum ve (uzun basmada) otel sayılmaz. Android `image` işaretçisinde onMarkerClick koordinatı işaretçinin
 * konumudur (dokunuş noktası değil) → o pin 0 px'te bulunur; ad işaretçisi de pinin konumunda olduğundan aynı pine düşer.
 */
export function enYakinPin(
  pinler: HaritaPini[],
  bolge: HaritaBolgesi | null,
  ekran: { genislik: number; yukseklik: number },
  konum: Konum,
  esikPx = DOKUNMA_ESIGI_PX,
  haric: (p: HaritaPini) => boolean = (p) => p.tur === 'etiket' || p.tur === 'konum',
): string | null {
  // #1057 KK1: ayrılan pinin kuyruğu hiçbir zaman dokunuş hedefi değildir (dokunuş ayrılmış pine düşer).
  // #1285 KK5: uzaktaki bölge adı yalnız yazı (dokunulmaz).
  const disla = (p: HaritaPini) => p.tur === 'kuyruk' || p.v40Bicim === 'bolgeAdi' || haric(p);
  if (!bolge || bolge.latDelta <= 0 || bolge.lngDelta <= 0) return null;
  const pxLat = ekran.yukseklik / bolge.latDelta;
  const pxLng = ekran.genislik / bolge.lngDelta;
  let enYakin: { id: string; d: number; z: number } | null = null;
  for (const p of pinler) {
    if (disla(p)) continue;
    // #909 KK2: Google yeri işaretinin dairesi de ucun üstünde.
    const basY = p.tur === 'google' || (p.tur === 'v40' && p.secili) ? V40.damla.boy - V40.damla.basY : p.secili && !v18Capasi(p) ? (() => { const o = igneOlcusu(p); return o.boy - o.en / 2; })() : 0;
    const d = Math.hypot((p.konum.lng - konum.lng) * pxLng, (p.konum.lat - konum.lat) * pxLat + basY);
    if (d > esikPx) continue;
    const z = pinZ(p);
    if (!enYakin || d < enYakin.d - 1e-6 || (Math.abs(d - enYakin.d) <= 1e-6 && z > enYakin.z)) enYakin = { id: p.id, d, z };
  }
  return enYakin?.id ?? null;
}

// ---------------------------------------------------------------- #955 KK4 animasyonsuz sığdırma (web)

const EN_YAKIN_ZOOM = 21;
/** Tek noktaya sığdırmada zoom (web ve native aynı). */
export const TEK_NOKTA_ZOOM = 15;
const dunyaX = (lng: number) => (lng + 180) / 360;
/** #1029 KK2: Web Mercator'un gerçek enlem sınırı (atan(sinh(π)) derece). */
export const MERCATOR_ENLEM_SINIRI = 85.0511;
const dunyaY = (lat: number) => {
  const s = Math.sin((Math.max(-MERCATOR_ENLEM_SINIRI, Math.min(MERCATOR_ENLEM_SINIRI, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const enlem = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * #1374: sığdırma `enCokZoom`'u aşacaksa noktaların sınır kutusu, ortası yerinde, o zoomda sığdırma alanını dolduracak kadar
 * büyütülür (iki köşe döner); aşmayacaksa noktalar aynen. Web ve native aynı kutuyu `fitBounds` / `fitToCoordinates`'e verir.
 * `olcu` ve `kenar` sığdırmanın ölçüsü ve payları (px); haritanın gerçek alanı bundan dar olursa (native dolgusu) zoom yalnız
 * daha düşük çıkar, tavanı yine aşmaz. Bütün noktalar aynı yerdeyse de kutu büyür (sıfır genişlikli kutu en yakın zooma atlardı).
 */
export function zoomTavaniNoktalari(noktalar: readonly Konum[], olcu: { genislik: number; yukseklik: number }, kenar: { top: number; bottom: number; left: number; right: number }, enCokZoom: number): Konum[] {
  if (noktalar.length === 0) return [];
  const xs = noktalar.map((n) => dunyaX(n.lng));
  const ys = noktalar.map((n) => dunyaY(n.lat));
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const olcek = 256 * 2 ** enCokZoom;
  const en = Math.max(1, olcu.genislik - kenar.left - kenar.right) / olcek;
  const boy = Math.max(1, olcu.yukseklik - kenar.top - kenar.bottom) / olcek;
  // Bir eksen bile tavandaki alanı dolduruyorsa sığdırma zoomu tavanı aşmaz.
  if (x2 - x1 >= en || y2 - y1 >= boy) return [...noktalar];
  const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
  return [
    { lat: enlem(my + boy / 2), lng: (mx - en / 2) * 360 - 180 },
    { lat: enlem(my - boy / 2), lng: (mx + en / 2) * 360 - 180 },
  ];
}

/**
 * #955 KK4: noktaları sığdıran kamera (Web Mercator, 256 px karo), animasyonsuz `moveCamera` için. Kenar boşlukları (px)
 * noktaların sığacağı alanı daraltır; üst/alt farklıysa merkez o kadar kayar. #1029 KK2: zoom tam sayıya yuvarlandığı için
 * vektör `mapId`'li haritada sonuç `fitBounds`'un kendi kamerasından en çok 1 zoom seviyesi uzak kalabilir.
 * Zoom: varsayılan tam sayı (kesirli zoomu kapalı Maps JS'in `fitBounds`'u gibi, aşağı yuvarlanır). `kesirli`: yuvarlanmaz —
 * #1057 ek Karar 3 (Ürün, 4 Aralık 11:10): web haritası kesirli zoomla (`isFractionalZoomEnabled`) native ile aynı ölçeğe gelir.
 */
export function sigdirmaKamerasi(
  noktalar: Konum[],
  olcu: { genislik: number; yukseklik: number },
  kenar: { top: number; bottom: number; left: number; right: number },
  secenek: { kesirli?: boolean } = {},
): { merkez: Konum; zoom: number } {
  const xs = noktalar.map((n) => dunyaX(n.lng));
  const ys = noktalar.map((n) => dunyaY(n.lat));
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const en = Math.max(1, olcu.genislik - kenar.left - kenar.right);
  const boy = Math.max(1, olcu.yukseklik - kenar.top - kenar.bottom);
  const zx = x2 > x1 ? Math.log2(en / ((x2 - x1) * 256)) : EN_YAKIN_ZOOM;
  const zy = y2 > y1 ? Math.log2(boy / ((y2 - y1) * 256)) : EN_YAKIN_ZOOM;
  // Hepsi aynı konumdaysa tek nokta yolu gibi 15 (21'e atlamasın).
  const zoom = x2 === x1 && y2 === y1 ? TEK_NOKTA_ZOOM : Math.max(0, Math.min(EN_YAKIN_ZOOM, secenek.kesirli ? Math.min(zx, zy) : Math.floor(Math.min(zx, zy))));
  const olcek = 256 * 2 ** zoom;
  const mx = (x1 + x2) / 2 - (kenar.left - kenar.right) / 2 / olcek;
  const my = (y1 + y2) / 2 - (kenar.top - kenar.bottom) / 2 / olcek;
  return { merkez: { lat: enlem(my), lng: mx * 360 - 180 }, zoom };
}
