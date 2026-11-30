// #758 Parça 1 (UX önerileri kanvası r36 `YerEkle_v18_Acilis` · `YerEkle_v18_Secili`, not `nYer18`): Yer ekle v18'in saf
// kuralları — bölge hapları (KK3), isimli pin / nokta / küme planı (KK4–KK5) ve satırdaki kuş uçuşu uzaklık (KK6). Hepsi
// eldeki il listesinden ve kendi konum verimizden; Google / Routes isteği yok.
// #758 Parça 2: gün pinleri (KK8), arkadaş rozeti (KK9), "Yakınında" çipleri (KK11) ve pinlerin ekran okuyucu metni (KK13).
import { kisaAd, mesafeM } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import type { OneriCipi } from '@/features/yerler/api';
import { ilkAd } from '@/features/paylasim/baslik';
import { t } from '@/i18n';
import type { Durak, Gun, Mekan, Uye } from '@/lib/tipler';
import { gunRengi, renk, yerEkleV18 } from '@/theme';

// ---------------------------------------------------------------- KK3 bölge hapları

/** KK3: aralarında bu kadar (m) ya da daha az olan yerler aynı bölgede. */
export const BOLGE_ESIGI_M = 8000;
/** KK3: "Tüm {il}" dahil en çok bu kadar hap. */
export const EN_COK_BOLGE_HAPI = 5;

export type BolgeYeri = { place_id: string; ad: string; sira: number; lat: number; lng: number };
export type BolgeHapi = { id: string; metin: string; noktalar: Konum[] };

/** Hap metnindeki kısa ad: adın ilk sözcüğü ("Gölcük Tabiat Parkı" → "Gölcük", "Abant Gölü" → "Abant"). */
export function kisaYerAdi(ad: string): string {
  return ad.trim().split(/\s+/)[0] ?? '';
}

/**
 * KK3: il listesindeki konumlu yerler yakınlıkla gruplanır — aralarında ≤ 8 km olan yerler aynı grupta (zincirleme: A–B ve
 * B–C yakınsa üçü bir grup). Seyahat merkezine (ya da otele) en yakın grup "Merkez"; diğerleri "<grubun en üst sıradaki
 * yerinin kısa adı> çevresi", tek yerlik grupta yalnız ad. İlk hap "Tüm {il}" (bütün yerler); Merkez ondan hemen sonra
 * (kanvas), kalanlar en üst sıradaki yerlerine göre; en çok 5 hap. Tek grup varsa hap satırı yok (boş liste): haplar
 * aynı yerleri gösterirdi.
 */
export function bolgeHaplari(yerler: readonly BolgeYeri[], merkez: Konum | null, ilAdi: string): BolgeHapi[] {
  if (yerler.length === 0) return [];
  const sirali = [...yerler].sort((a, b) => a.sira - b.sira);
  // Birleşim–bul (union-find): her yakın çift aynı köke bağlanır.
  const ana = sirali.map((_, i) => i);
  const kok = (i: number): number => (ana[i] === i ? i : (ana[i] = kok(ana[i])));
  for (let i = 0; i < sirali.length; i++)
    for (let j = i + 1; j < sirali.length; j++) {
      if (mesafeM(sirali[i], sirali[j]) > BOLGE_ESIGI_M) continue;
      const a = kok(i);
      const b = kok(j);
      // Kök her zaman daha üst sıradaki (küçük indeks) yer: grubun en üst sıradaki yeri köktür.
      if (a !== b) ana[Math.max(a, b)] = Math.min(a, b);
    }
  const gruplar = new Map<number, BolgeYeri[]>();
  sirali.forEach((y, i) => {
    const k = kok(i);
    gruplar.set(k, [...(gruplar.get(k) ?? []), y]);
  });
  // Map sırası kök indeksine göre: en üst sıradaki yeri daha üstte olan grup önce.
  const liste = [...gruplar.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g);
  if (liste.length < 2) return [];
  const merkezGrubu = merkez ? enYakinGrup(liste, merkez) : -1;
  const haplar: BolgeHapi[] = [{ id: 'tum', metin: t('kesfet.v18.tumIl', { il: ilAdi }), noktalar: sirali.map(konumu) }];
  if (merkezGrubu >= 0) haplar.push({ id: `bolge:${liste[merkezGrubu][0].place_id}`, metin: t('kesfet.v18.merkez'), noktalar: liste[merkezGrubu].map(konumu) });
  liste.forEach((g, i) => {
    if (i === merkezGrubu) return;
    const ust = g[0];
    haplar.push({ id: `bolge:${ust.place_id}`, metin: g.length > 1 ? t('kesfet.v18.cevresi', { ad: kisaYerAdi(ust.ad) }) : kisaAd(ust.ad), noktalar: g.map(konumu) });
  });
  return haplar.slice(0, EN_COK_BOLGE_HAPI);
}

function konumu(y: Konum): Konum {
  return { lat: y.lat, lng: y.lng };
}

function enYakinGrup(gruplar: BolgeYeri[][], merkez: Konum): number {
  let en = -1;
  let enD = Infinity;
  gruplar.forEach((g, i) => {
    const d = Math.min(...g.map((y) => mesafeM(merkez, y)));
    if (d < enD) {
      enD = d;
      en = i;
    }
  });
  return en;
}

// ---------------------------------------------------------------- KK4–KK5 pin planı

/** KK4: görünen öneri sırasındaki ilk bu kadar yer numaralı ve isimli hap. */
export const ISIMLI_PIN_SAYISI = 8;
/** KK5: ekranda bu kadar pt'den yakın düşen öneri pinleri tek kümede. */
export const KUME_ESIGI_PT = 40;
/**
 * KK5: bu zoom'da ve daha yakında kümeleme kapalı — aynı yerdeki (ya da çok yakın) pinlerin kümesine dokunmak haritayı daha
 * fazla yaklaştıramaz; sonsuz "dokun → yine küme" döngüsü olmasın, pinler ayrı çizilir.
 */
export const KUME_KAPALI_ZOOM = 18;

export type PlanYeri = {
  place_id: string;
  ad: string;
  lat: number;
  lng: number;
  /** Listedeki sıra numarası (1'den). Yok: il listesinde olmayan yer (KK11 "Yakınında" sonucu) — numarasız. */
  no?: number;
};

export type PinPlani = {
  pinler: HaritaPini[];
  /** Küme pin kimliği → içindeki yerlerin konumu (dokununca harita bunlara sığar). */
  kumeler: Map<string, Konum[]>;
};

/**
 * KK4–KK5: il listesindeki önerilerin (listede olmayanların) pinleri. Seçili yer hiçbir zaman kümeye girmez ve hep isimli
 * haptır. Kalanlar sıra numarasına göre dolaşılır: ekranda bir kümenin ilk (en üst sıradaki) pinine 40 pt'den yakın düşen
 * pin o kümeye katılır. İki ve daha çok pinli küme sayılı lacivert balon (kümenin ortası); tek kalanlardan görünür alandaki
 * ilk 8'i (sıra numarasına göre) numaralı isimli hap, diğerleri 14 pt lacivert nokta. Bölge yoksa (harita henüz bildirmedi)
 * kümeleme yok, ilk 8 hap. Zoom ≥ 18'de de kümeleme yok (`KUME_KAPALI_ZOOM`).
 * KK11 (Ürün, PR #769): numarasız yerler ("Yakınında" sonuçları) numaralılardan sonra dolaşılır ve aynı kümeleme kuralına girer;
 * tek kalınca hep 14 pt nokta (ilk 8 isimli hapa sayılmaz), seçiliyken numara rozetsiz lacivert hap.
 */
export function oneriPinPlani(yerler: readonly PlanYeri[], seciliPlaceId: string | null, bolge: HaritaBolgesi | null, ekran: { genislik: number; yukseklik: number }): PinPlani {
  const sirali = [...yerler].sort((a, b) => (a.no ?? Infinity) - (b.no ?? Infinity));
  const kumeler = new Map<string, Konum[]>();
  const pinler: HaritaPini[] = [];
  const hap = (y: PlanYeri): HaritaPini =>
    y.no === undefined
      ? { id: `o:${y.place_id}`, konum: konumu(y), renk: renk.ana, tur: 'hap', hapMetin: y.ad }
      : { id: `o:${y.place_id}`, konum: konumu(y), renk: renk.ana, tur: 'hap', hapRozet: 'numara', etiket: String(y.no), hapMetin: y.ad };
  const nokta = (y: PlanYeri): HaritaPini => ({ id: `o:${y.place_id}`, konum: konumu(y), renk: renk.ana, tur: 'nokta' });
  const gecerli = !!bolge && bolge.latDelta > 0 && bolge.lngDelta > 0;
  const pxLat = gecerli ? ekran.yukseklik / bolge!.latDelta : 0;
  const pxLng = gecerli ? ekran.genislik / bolge!.lngDelta : 0;
  const px = (y: Konum) => ({ x: y.lng * pxLng, y: -y.lat * pxLat });
  const gruplar: { tohum: { x: number; y: number }; uyeler: PlanYeri[] }[] = [];
  for (const y of sirali) {
    if (y.place_id === seciliPlaceId) {
      pinler.push(hap(y));
      continue;
    }
    if (!gecerli || bolge!.zoom >= KUME_KAPALI_ZOOM) {
      gruplar.push({ tohum: { x: 0, y: 0 }, uyeler: [y] });
      continue;
    }
    const p = px(y);
    const g = gruplar.find((k) => Math.hypot(k.tohum.x - p.x, k.tohum.y - p.y) < KUME_ESIGI_PT);
    if (g) g.uyeler.push(y);
    else gruplar.push({ tohum: p, uyeler: [y] });
  }
  const icinde = (y: Konum) => !gecerli || (Math.abs(y.lat - bolge!.merkez.lat) <= bolge!.latDelta / 2 && Math.abs(y.lng - bolge!.merkez.lng) <= bolge!.lngDelta / 2);
  let isimli = 0;
  for (const g of gruplar) {
    if (g.uyeler.length > 1) {
      const id = `kume:${g.uyeler[0].place_id}`;
      const noktalar = g.uyeler.map(konumu);
      kumeler.set(id, noktalar);
      const orta = { lat: noktalar.reduce((s, n) => s + n.lat, 0) / noktalar.length, lng: noktalar.reduce((s, n) => s + n.lng, 0) / noktalar.length };
      pinler.push({ id, konum: orta, renk: renk.ana, tur: 'kume', etiket: String(g.uyeler.length) });
      continue;
    }
    const y = g.uyeler[0];
    if (y.no !== undefined && isimli < ISIMLI_PIN_SAYISI && icinde(y)) {
      isimli += 1;
      pinler.push(hap(y));
    } else pinler.push(nokta(y));
  }
  return { pinler, kumeler };
}

// ---------------------------------------------------------------- KK6 satır uzaklığı

/**
 * KK6: satırın "otele X km" parçası — otele (yoksa seyahat merkezine, "merkeze X km") kuş uçuşu, kendi konum verimizden.
 * En az 1 km yazılır. Yerin ya da hedefin konumu yoksa null.
 */
export function uzaklikMetni(yer: { lat: number | null; lng: number | null }, otel: Konum | null, merkez: Konum | null): string | null {
  if (typeof yer.lat !== 'number' || typeof yer.lng !== 'number') return null;
  const hedef = otel ?? merkez;
  if (!hedef) return null;
  const km = Math.max(1, Math.round(mesafeM(hedef, { lat: yer.lat, lng: yer.lng }) / 1000));
  return t(otel ? 'kesfet.v18.oteleKm' : 'kesfet.v18.merkezeKm', { km });
}

// ---------------------------------------------------------------- KK8 gün pinleri

/** KK8: gün durağı dairesinin opaklığı (öneri pinlerinin altında, arka planda). */
export const GUN_PIN_OPAKLIK = 0.9;

export type GunPini = HaritaPini & { gunNo: number; placeId: string };

/**
 * KK8: günlere atanmış durakların pinleri — gün renginde (`gunRengi`) numaralı daire; numara günün içindeki sıra
 * (`order_key`). Yalnız listede (`havuz`) olan ve konumu olan yerler; kimlik `g:<durak id>`. Bir yer birden çok günde ise
 * her günün dairesi ayrı çizilir. Günü bulunamayan durak atlanır.
 * #776 KK4: `ekleyenler` (place_id → başka üye) verilirse dairenin sağ üstünde avatar (`arkadas`). KK5: ekran okuyucu metni
 * "{N}. gün, {sıra}. durak, {ad}" (`adlar`: place_id → ad; yoksa ad boş).
 */
export function gunDurakPinleri(
  duraklar: readonly Durak[],
  gunler: readonly Gun[],
  havuz: readonly Mekan[],
  ek: { adlar?: (placeId: string) => string | undefined; ekleyenler?: ReadonlyMap<string, Ekleyen> } = {},
): GunPini[] {
  const gunIle = new Map(gunler.map((g) => [g.id, g] as const));
  const mekanIle = new Map(havuz.map((m) => [m.id, m] as const));
  const gunDuraklari = new Map<string, Durak[]>();
  for (const d of duraklar) {
    if (!gunIle.has(d.day_id)) continue;
    gunDuraklari.set(d.day_id, [...(gunDuraklari.get(d.day_id) ?? []), d]);
  }
  const pinler: GunPini[] = [];
  for (const [gunId, liste] of gunDuraklari) {
    const gun = gunIle.get(gunId)!;
    const sirali = [...liste].sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0));
    sirali.forEach((d, i) => {
      const m = mekanIle.get(d.place_ref);
      if (!m || typeof m.lat !== 'number' || typeof m.lng !== 'number') return;
      const arkadas = ek.ekleyenler?.get(m.place_id);
      const erisim = t('kesfet.v18.gunEtiket', { gun: gun.index, n: i + 1, ad: ek.adlar?.(m.place_id) ?? '' }).replace(/, $/, '');
      pinler.push({ id: `g:${d.id}`, konum: { lat: m.lat, lng: m.lng }, renk: gunRengi(gun.index), tur: 'gun', etiket: String(i + 1), opaklik: GUN_PIN_OPAKLIK, erisim, gunNo: gun.index, placeId: m.place_id, ...(arkadas ? { arkadas } : {}) });
    });
  }
  return pinler;
}

/**
 * Android başarımı: gün daireleri görünümlü (bitmap yakalamalı) işaretçidir — yalnız görünür alandakiler (her yanda görünümün
 * `pay` katı kadar taşmayla; kısa kaydırmada kenarda belirme olmasın) çizilir. Harita bölgeyi henüz bildirmediyse hepsi.
 */
export function gorunurGunPinleri<T extends HaritaPini>(pinler: readonly T[], bolge: HaritaBolgesi | null, pay = 0.25): T[] {
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return [...pinler];
  const yLat = bolge.latDelta * (0.5 + pay);
  const yLng = bolge.lngDelta * (0.5 + pay);
  return pinler.filter((p) => Math.abs(p.konum.lat - bolge.merkez.lat) <= yLat && Math.abs(p.konum.lng - bolge.merkez.lng) <= yLng);
}

// ---------------------------------------------------------------- #776 KK1 Listendekiler

/**
 * #776 KK1 (kanvas `YerEkle_v18_Listende`): listedeki her yerin satırdaki günü — yerin durak olduğu en küçük gün sırası
 * (birden çok gündeyse ilki); güne atanmamışsa yok. Anahtar place_id.
 */
export function listedekiGunleri(duraklar: readonly Durak[], gunler: readonly Gun[], havuz: readonly Mekan[]): Map<string, number> {
  const gunIle = new Map(gunler.map((g) => [g.id, g.index] as const));
  const mekanIle = new Map(havuz.map((m) => [m.id, m.place_id] as const));
  const sonuc = new Map<string, number>();
  for (const d of duraklar) {
    const no = gunIle.get(d.day_id);
    const placeId = mekanIle.get(d.place_ref);
    if (no === undefined || !placeId) continue;
    const onceki = sonuc.get(placeId);
    if (onceki === undefined || no < onceki) sonuc.set(placeId, no);
  }
  return sonuc;
}

/**
 * #776 KK1: Listendekiler satırının alt satırı — "N. gün" (ya da "Güne atanmadı") · kategori · "{ad} ekledi"; başka üye
 * eklemediyse kanvastaki gibi "otele X km" (varsa). Boş parçalar atlanır.
 */
export function listendeAltSatir(gunNo: number | null, kategori: string | null, ekleyen: string | null, uzaklik: string | null): string {
  return [gunNo === null ? t('kesfet.v18.guneAtanmadi') : t('kesfet.v18.gunNo', { n: gunNo }), kategori, ekleyen ?? uzaklik].filter(Boolean).join(' · ');
}

/** #776 KK1: satırdaki noktanın rengi — gün rengi; güne atanmamışsa gri #C4C9D4. */
export function listendeNoktaRengi(gunNo: number | null): string {
  return gunNo === null ? yerEkleV18.gunsuz : gunRengi(gunNo);
}

// ---------------------------------------------------------------- KK9 arkadaş rozeti

/** KK9: yeri ekleyen başka üye — avatardaki baş harf (adı gizliyse null: baş harfsiz gri avatar) ve "{ad} ekledi". */
export type Ekleyen = { harf: string | null; metin: string };

/**
 * KK9: yeri başka bir üye eklediyse rozet bilgisi; kendi eklediğin yerde, ekleyen bilinmiyorsa (`added_by` yok) ya da üye listesi
 * henüz gelmediyse null. #510 kararı: adı gizli (boş) üyede — ya da seyahatten ayrılmış üyede — baş harf yok, metin
 * "Bir arkadaşın ekledi". Ad ilk sözcüğüyle ("Ayşe Yılmaz" → "Ayşe").
 */
export function ekleyenBilgisi(addedBy: string | null | undefined, benId: string | null | undefined, uyeler: readonly Pick<Uye, 'user_id' | 'display_name'>[] | undefined): Ekleyen | null {
  if (!addedBy || !uyeler || addedBy === benId) return null;
  const ad = ilkAd(uyeler.find((u) => u.user_id === addedBy)?.display_name);
  if (!ad) return { harf: null, metin: t('kesfet.v18.arkadasinEkledi') };
  return { harf: ad.charAt(0).toLocaleUpperCase('tr'), metin: t('kesfet.v18.ekledi', { ad }) };
}

// ---------------------------------------------------------------- KK10 seçili pin kartın altında kalmasın

/** KK10: pinin kartın üst kenarına en az bu kadar (pt) uzak olması gerekir (nokta 7 pt aşağı taşar). */
export const KART_PIN_PAYI_PT = 8;

/**
 * KK10 (Ürün, PR #769): pine dokununca kamera kural #32 gereği yakınlaşmaz. Pin yüzen kartın alanına (ekranın altından
 * `kartPt` kadar + `KART_PIN_PAYI_PT`) düşüyorsa harita yalnız kaydırılır (zoom aynı): yeni merkez, pini kartın üstündeki
 * alanın ortasına getirir (`kartaOdakla` gibi; boylam aynı kalır, yalnız dikey kayma). Pin kartın üstündeki görünür alandaysa
 * ya da bölge henüz bilinmiyorsa null (kamera kalır).
 */
export function kartaGoreKaydirma(pin: Konum, bolge: HaritaBolgesi | null, ekranYukseklik: number, kartPt: number): Konum | null {
  if (!bolge || !(bolge.latDelta > 0) || !(ekranYukseklik > 0)) return null;
  const ust = bolge.merkez.lat + bolge.latDelta / 2;
  const y = ((ust - pin.lat) / bolge.latDelta) * ekranYukseklik;
  if (y + KART_PIN_PAYI_PT <= ekranYukseklik - kartPt) return null;
  const derecePx = bolge.latDelta / ekranYukseklik;
  return { lat: pin.lat - (kartPt / 2) * derecePx, lng: bolge.merkez.lng };
}

// ---------------------------------------------------------------- KK11 Yakınında

/** KK11 (kanvas `YerEkle_v18_Secili`): yüzen kartın altındaki çipler ve "Bu alanda ara" isteğinin kategorisi. */
export const YAKININDA_CIPLERI: readonly { id: 'yemek' | 'kahve' | 'doga'; cip: OneriCipi }[] = [
  { id: 'yemek', cip: 'yemek' },
  { id: 'kahve', cip: 'kafe' },
  { id: 'doga', cip: 'park' },
];

/** KK11: "aynı yer + çip oturumda bir kez" anahtarı. */
export function yakinindaAnahtari(placeId: string, cip: OneriCipi): string {
  return `${placeId}|${cip}`;
}

/**
 * KK11 (Ürün, PR #769): "Yakınında" aramasının sabit yarıçapı. Zoom'dan bağımsız: aynı yer + çip oturumda tek Google isteği
 * (önbellek anahtarı yalnız yer + çip, `yakinindaAnahtari`).
 */
export const YAKININDA_YARICAP_M = 1500;

/**
 * #776 KK3 (kanvas `YerEkle_v18_Haller` 2): 0 sonuçta kartın altındaki satır — "1,5 km içinde {kategori} yok. Başka bir çip
 * dene." Kategori çipin adıyla: yemek yeri, kahve yeri, doğa alanı. Uzaklık `YAKININDA_YARICAP_M`'den (Türkçe ondalık virgül).
 */
export function yakinindaYokMetni(id: (typeof YAKININDA_CIPLERI)[number]['id']): string {
  const km = String(YAKININDA_YARICAP_M / 1000).replace('.', ',');
  return t('kesfet.v18.yakinindaYok', { km, kategori: t(`kesfet.v18.yakinindaYokKategori.${id}`) });
}

// ---------------------------------------------------------------- KK13 ekran okuyucu

/**
 * KK13 · #776 KK5: v18 pininin ekran okuyucu metni — numaralı hap "3, Yedigöller", listedeki "Gölcük, listende" (+ "Ayşe
 * ekledi"), otel "Otel", küme "4 yer, yakınlaştırmak için dokun", gün dairesi "1. gün, 2. durak, Gölcük". Diğer pinlerde null.
 * Web'de işaretçinin `title`'ı, native'de Marker'ın `accessibilityLabel`'ı (`isaretciErisimi`).
 */
export function pinErisimEtiketi(p: HaritaPini): string | null {
  if (p.tur === 'kume') return t('kesfet.v18.kumeEtiket', { n: p.etiket ?? '' });
  if (p.tur === 'gun') return p.erisim ?? null;
  if (p.tur !== 'hap') return null;
  if (p.hapRozet === 'ev') return t('kesfet.v18.otel');
  const ad = p.hapMetin ?? '';
  // KK11: numarasız (seçili "Yakınında" sonucu) hap yalnız ad.
  if (!p.hapRozet) return ad || null;
  if (p.hapRozet === 'tik') return [t('kesfet.v18.listedeEtiket', { ad }), p.arkadas?.metin].filter(Boolean).join(', ');
  return t('kesfet.v18.numaraEtiket', { n: p.etiket ?? '', ad });
}

/**
 * #776 KK5: native Marker'ın erişilebilirlik özellikleri — metni olan v18 pini (hap, gün dairesi, küme) ekran okuyucuda tek
 * öğe olarak okunur (`accessible` + `accessibilityLabel`); diğer işaretçilerde boş (bugünkü gibi).
 */
export function isaretciErisimi(p: HaritaPini): { accessible?: boolean; accessibilityLabel?: string } {
  const etiket = pinErisimEtiketi(p);
  return etiket ? { accessible: true, accessibilityLabel: etiket } : {};
}
