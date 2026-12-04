// #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI": `YerEkle_v24_TumIl`, `YerEkle_v24_BolgeKategori`,
// `Sihirbaz_v24_AltCubuk`, not `nHarita24`): bölünmüş harita–liste düzeninin saf kuralları — bölge türetme (KK2), görünen alana
// süzme (KK3), kategori süzme (KK5), pin biçimi ve çakışma sırası (KK4), satır metni (KK6). Hepsi eldeki il listesinden ya da
// eldeki Google önerilerinden (KK10) ve kendi konum verimizden; Google / Routes isteği yok.
import { kisaAd, mesafeM } from '@/components/harita/geo';
import type { HaritaBolgesi, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { mesafeMetni } from '@/lib/mesafe';
import { bacakModu, kestirimYuruyusSn } from '@/schedule/tempo';

import { hizliCipBas, hizliCipSecili, type Filtre, type HizliCip } from './filtre';

// ---------------------------------------------------------------- KK2 bölge türetme

/** KK2: aynı ilçede birbirinden bu kadar (m) uzak yer grupları ayrı bölge (zincirleme: A–B ve B–C yakınsa üçü bir grup). */
export const BOLGE_AYRIM_M = 15_000;
/** KK2: "Tüm {il}" dışında en çok bu kadar bölge hapı. */
export const EN_COK_BOLGE = 6;
/** #975 KK1: bölge hapı olmak için en az bu kadar konumlu yer; daha ince grubun yerleri yalnız "Tüm {il}"de kalır. */
export const EN_AZ_BOLGE_YERI = 6;

/** Düzenin bir yeri: liste numarası `no` (1'den, seçili kategorideki sıra değil: il listesinin `sira` sırası). */
export type V24Yer = {
  place_id: string;
  ad: string;
  no: number;
  lat: number | null;
  lng: number | null;
  ilce: string | null;
  kategori: string | null;
  /** #964: kategori görünümü (il listesi olmayan yerde Google birincil tipinden tahmin); yalnız eldeki veri. */
  primary_type?: string | null;
};

/** KK2: bir bölge — kimlik, ad ve içindeki yerlerin kimlikleri (en önemli yer başta). */
export type Bolge = { id: string; ad: string; yerler: readonly string[] };

const konumlu = <T extends { lat: number | null; lng: number | null }>(y: T): y is T & Konum => typeof y.lat === 'number' && typeof y.lng === 'number';

/**
 * KK2: il listesinin konumlu yerlerinden bölgeler. Önce `ilce` alanı (boş ilçe kendi başına bir grup); aynı ilçede her yer, en
 * önemli yeri (tohum) kendisine ≤ 15 km olan ilk gruba girer, yoksa yeni grup açar — zincirleme yok, grup çapı en çok 30 km.
 * İlçe adını alan parça: adı ilçe adını içeren yeri olan parça (#1011 KK8: ilçe "Merkez" iken bu alt dize eşleşmesi yapılmaz —
 * "Kayak Merkezi", "Kültür Merkezi" ad vermez); ilçe "Merkez" ise tohumu merkeze en yakın parça (KK9: en yakın üye
 * değil, tohum); yoksa en önemli parça. Diğer parçalar en önemli yerlerinin adıyla (en çok 18 karakter, `kisaYerAdi`).
 * #1011 KK1 (karar A): `merkez` (seyahat / il merkezi; #1135 KK2: otel değil, `bolgeMerkezi`) varsa, tohumu `merkez`'e ≤ 15 km
 * ve `enAz`'dan az yerli (ince) gruplar — #1135 KK1: aynı ilçede tohumu merkeze ≤ 15 km kalın grup varsa önce ona —, yoksa ilçe
 * farkı gözetmeksizin tohumu merkeze en yakın gruba katılır (KK9: tohum mesafesi; "Merkez" ilçe adlı grup ≤ 15 km
 * ise o, yoksa önce kalın gruplar arasından, yoksa ince olanlardan). Bu hedef grubun adı "Merkez" olur; birleşen grupta tohum ve sıra birleşenlerin en önemli yeri. 6 ve
 * daha çok yerli gruplar ayrı kalır (Nevşehir: Merkez · Ürgüp · Avanos). KK2: `merkez` yoksa birleşim yok. Listede "Merkez"
 * adını ilçe adı olarak taşıyan başka bir grup varsa (merkez başka ilçede) hedef grup ad çakışmasın diye kendi adını korur.
 * #975 / #1011 KK3: `enAz` (varsayılan `EN_AZ_BOLGE_YERI`) konumlu yerden ince grup birleşimden SONRA, 6 sınırından ÖNCE
 * düşer; yerleri "Tüm {il}"de ve haritada kalır (bölgeler yalnız hap; yer listesi buradan süzülmez).
 * #1011 KK5: ilçe adını alan parça elenir (ya da birleşime girer) ise ad, aynı ilçenin kalan parçalarından tohumu `merkez`'e
 * ≤ 15 km olana (en yakını) geçer; yoksa (ya da `merkez` yoksa) kalan parçalar en önemli yerlerinin adını alır ("Merkez" adı
 * 40 km ötedeki parçaya geçmez). Aynı ad iki grupta çıkarsa sonrakiler en önemli yerlerinin adıyla. Sıra: Merkez önde
 * (kanvas), kalanlar en önemli yerlerine göre; en çok 6. Tek grup kalırsa bölge yok (boş).
 */
/**
 * #1135 KK2: bölgelerin merkezi ("Merkez" adı ve 15 km birleşimi) — seyahat / il merkezi; otel bu hesaba girmez (otel yalnız
 * uzaklık metinlerinde: `satirAltMetni`, `digerAltMetni`). Merkez yoksa birleşim yok (#1011 KK2).
 */
export function bolgeMerkezi(p: { otel: Konum | null; merkez: Konum | null }): Konum | null {
  return p.merkez;
}

export function bolgeleriTuret(yerler: readonly V24Yer[], merkez: Konum | null, enAz: number = EN_AZ_BOLGE_YERI): Bolge[] {
  const sirali = yerler.filter(konumlu).sort((a, b) => a.no - b.no);
  const ilceler = new Map<string, (V24Yer & Konum)[]>();
  for (const y of sirali) {
    const k = (y.ilce ?? '').trim();
    ilceler.set(k, [...(ilceler.get(k) ?? []), y]);
  }
  const MERKEZ_AD = t('kesfet.v24.merkez');
  const kucukHarf = (x: string) => x.toLocaleLowerCase('tr');
  const merkezAdi = (x: string) => kucukHarf(x) === kucukHarf(MERKEZ_AD);
  type Grup = { ilce: string; uyeler: (V24Yer & Konum)[]; ilceAdli: boolean; merkez: boolean };
  /** KK9: grubun merkeze uzaklığı tohumundan (en önemli yer); `merkez` yoksa sonsuz. */
  const tohumUzakligi = (g: Grup) => (merkez ? mesafeM(merkez, g.uyeler[0]) : Infinity);
  /** Tohumu merkeze en yakın grup (eşitlikte önce gelen); liste boşsa `undefined`. */
  const enYakin = (gs: readonly Grup[]) => gs.reduce<Grup | undefined>((a, g) => (a === undefined || tohumUzakligi(g) < tohumUzakligi(a) ? g : a), undefined);
  const gruplar: Grup[] = [];
  for (const [ilce, liste] of ilceler) {
    const parcalar = tohumGruplari(liste).map((uyeler): Grup => ({ ilce, uyeler, ilceAdli: false, merkez: false }));
    if (ilce) {
      // KK8: "Merkez" ilçesinde yer adında alt dize aranmaz; tohumu merkeze en yakın parça (KK9), merkez yoksa en önemlisi.
      const adli = merkezAdi(ilce) ? undefined : parcalar.find((g) => g.uyeler.some((y) => kucukHarf(y.ad).includes(kucukHarf(ilce))));
      const secilen = adli ?? (merkezAdi(ilce) && merkez ? enYakin(parcalar) : undefined) ?? parcalar[0];
      secilen.ilceAdli = true;
    }
    gruplar.push(...parcalar);
  }
  // KK1 · KK9: tohumu merkeze ≤ 15 km gruplardan hedef = tohumu en yakın kalın grup, yoksa en yakın ince grup; yakın ince
  // gruplar ilçe farkı gözetmeksizin hedefe katılır. Kalın gruplar ayrı kalır. KK2: merkez yoksa `yakinlar` boş.
  const yakinlar = gruplar.filter((g) => tohumUzakligi(g) <= BOLGE_AYRIM_M);
  // Öz-inceleme: "Merkez" ilçe adını taşıyan grup yakındaysa hedef odur (ince gruplar başka ilçenin adı altına girmesin).
  const merkezIlcesi = yakinlar.find((g) => g.ilceAdli && merkezAdi(g.ilce));
  const hedef = merkezIlcesi ?? enYakin(yakinlar.filter((g) => g.uyeler.length >= enAz)) ?? enYakin(yakinlar);
  if (hedef) {
    const katilanlar = yakinlar.filter((g) => g !== hedef && g.uyeler.length < enAz);
    // #1135 KK1: ince parça, aynı ilçede tohumu merkeze ≤ 15 km kalın grup varsa önce ona (tohumu merkeze en yakını) katılır.
    const kalinlar = yakinlar.filter((g) => g.uyeler.length >= enAz);
    const yeri = new Map(katilanlar.map((g) => [g, (g.ilce && enYakin(kalinlar.filter((k) => k.ilce === g.ilce))) || hedef] as const));
    for (const k of new Set(yeri.values())) k.uyeler = [k, ...katilanlar.filter((g) => yeri.get(g) === k)].flatMap((g) => g.uyeler).sort((a, b) => a.no - b.no);
    hedef.merkez = true;
    for (const g of katilanlar) gruplar.splice(gruplar.indexOf(g), 1);
  }
  // KK3: ince grup birleşimden SONRA düşer.
  const kalanlar = gruplar.filter((g) => g.uyeler.length >= enAz);
  // KK5: ilçe adını alan parça kalmadıysa ad, aynı ilçede tohumu merkeze ≤ 15 km kalan parçaya geçer (yoksa kimseye).
  for (const ilce of ilceler.keys()) {
    if (!ilce || kalanlar.some((g) => g.ilce === ilce && g.ilceAdli)) continue;
    const yeni = enYakin(kalanlar.filter((g) => g.ilce === ilce && tohumUzakligi(g) <= BOLGE_AYRIM_M));
    if (yeni) yeni.ilceAdli = true;
  }
  if (kalanlar.length < 2) return [];
  const ad = (g: Grup) => (g.ilceAdli ? g.ilce : kisaYerAdi(g.uyeler[0].ad));
  // (a) Başka bir grup zaten "Merkez" adını (ilçe adı) taşıyorsa hedef grup yeniden adlandırılmaz.
  const cakisma = kalanlar.some((g) => !g.merkez && merkezAdi(ad(g)));
  const bolgeler = kalanlar.map((g): Bolge & { ust: number; merkez: boolean } => {
    const merkezde = g.merkez && (!cakisma || merkezAdi(ad(g)));
    return { id: `bolge:${g.uyeler[0].place_id}`, ad: merkezde ? MERKEZ_AD : ad(g), yerler: g.uyeler.map((y) => y.place_id), ust: g.uyeler[0].no, merkez: merkezde };
  });
  bolgeler.sort((a, b) => (a.merkez === b.merkez ? a.ust - b.ust : a.merkez ? -1 : 1));
  // Aynı ad iki kez: sonraki grup en önemli yerinin adıyla.
  const goruldu = new Set<string>();
  for (const b of bolgeler) {
    if (goruldu.has(kucukHarf(b.ad))) {
      // Sırayla grubun yerlerinin adları denenir; hepsi çakışırsa ad kalır.
      const adaylar = b.yerler.flatMap((id) => sirali.filter((y) => y.place_id === id).map((y) => kisaYerAdi(y.ad)));
      const bos = adaylar.find((a) => !goruldu.has(kucukHarf(a)));
      if (bos) b.ad = bos;
    }
    goruldu.add(kucukHarf(b.ad));
  }
  return bolgeler.slice(0, EN_COK_BOLGE).map(({ id, ad, yerler: y }) => ({ id, ad, yerler: y }));
}

/**
 * Tohumlu gruplar: yerler `no` sırasıyla dolaşılır; her yer tohumu (grubun en önemli yeri) kendisine ≤ 15 km olan ilk gruba
 * girer, yoksa yeni grubun tohumu olur. Zincirleme yok (60 km'lik tek bölge olmaz).
 */
function tohumGruplari<T extends Konum & { no: number }>(liste: readonly T[]): T[][] {
  const gruplar: T[][] = [];
  for (const y of [...liste].sort((a, b) => a.no - b.no)) {
    const g = gruplar.find((x) => mesafeM(x[0], y) <= BOLGE_AYRIM_M);
    if (g) g.push(y);
    else gruplar.push([y]);
  }
  return gruplar;
}

/** Hap adındaki yer adı: tam ad, en çok 18 karakter ("Tarihi Çarşı", "Yedigöller Milli …"). */
export function kisaYerAdi(ad: string): string {
  return kisaAd(ad);
}

/** KK2 · KK3 · KK5: bölge hapı — `tum` (Tüm {il}), `alan` (Bu alanda) ya da bölge; sayı seçili kategoriye göre. */
export type BolgeHapi24 = { id: string; metin: string; sayi: number; noktalar: Konum[] };

/**
 * #1038 KK2 · KK3: bir hap seçiliyken listede görünen öneri sayısı — hapın satırlarından listede olmayanlar ("Eklendi" satırı
 * öneri sayılmaz; konumsuz yer pin olmasa da sayılır). Hap sayıları ("Tüm Bolu · N", "Merkez · N", "Bu alanda · N") ve liste
 * başlığı ("Bolu'da N öneri") bu tek fonksiyondan; sihirbaz 3. adım ve Yer ekle aynı hesabı kullanır (`HaritaListe`).
 */
export function oneriSayisi(satirlar: readonly { place_id: string }[], listede: (placeId: string) => boolean): number {
  return satirlar.reduce((n, y) => (listede(y.place_id) ? n : n + 1), 0);
}

/**
 * KK2 · KK3 · KK5: hap satırı. İlk hap elle gezinmede "Bu alanda · N" (N = görünen alanın öneri sayısı, `alanSayisi`), değilse
 * "Tüm {il} · N". `ilAdi` yoksa (KK10: il listesi olmayan yer) yalnız "Bu alanda · N" ve bölge yok. Bölgeler seçili kategoriden
 * geçen yerlerle (`gecenler`); geçen yeri olmayan bölge gösterilmez. #1038 KK2: sayı, o hap seçiliyken listedeki öneri sayısı
 * (`oneriSayisi`: listede olan düşer, konumsuz yer de sayılır). #1051 KK1: önerisi kalmayan (sayı 0, ör. bütün yerleri eklendi)
 * bölge hapı gösterilmez; "Tüm {il}" ve "Bu alanda" 0'da da kalır. #1100 KK1 · KK2: seçili bölgenin (`secili`) hapı ise yerleri
 * eklenip 0'a düşse de "{Bölge} · 0" olarak kalır (seçim ve kadraj değişmez); başka hapa geçilince gizlenir. Bölgede geçen yer hiç
 * yoksa (kategori değişti) seçili de olsa gösterilmez.
 */
export function bolgeHapSatiri(p: {
  bolgeler: readonly Bolge[];
  gecenler: readonly V24Yer[];
  ilAdi: string | null;
  elle: boolean;
  alanSayisi: number;
  listede?: (placeId: string) => boolean;
  /** #1100: seçili bölge hapının kimliği (elle gezinmede verilmez) — önerisi 0'a düşse de hap satırında kalır. */
  secili?: string | null;
}): BolgeHapi24[] {
  const listede = p.listede ?? (() => false);
  const ile = new Map(p.gecenler.map((y) => [y.place_id, y] as const));
  const noktalar = (ids: readonly string[]) => ids.flatMap((id) => {
    const y = ile.get(id);
    return y && konumlu(y) ? [{ lat: y.lat, lng: y.lng }] : [];
  });
  const tumNoktalar = noktalar(p.gecenler.map((y) => y.place_id));
  const tumSayi = oneriSayisi(p.gecenler, listede);
  const tumHap = (il: string): BolgeHapi24 => ({ id: 'tum', metin: t('kesfet.v24.tumIl', { il, n: tumSayi }), sayi: tumSayi, noktalar: tumNoktalar });
  const ilk: BolgeHapi24 = p.elle || !p.ilAdi ? { id: 'alan', metin: t('kesfet.v24.buAlanda', { n: p.alanSayisi }), sayi: p.alanSayisi, noktalar: [] } : tumHap(p.ilAdi);
  if (!p.ilAdi) return [ilk];
  const bolgeler = p.bolgeler.flatMap((b): BolgeHapi24[] => {
    const satirlar = bolgedekiler(p.gecenler, [b], b.id);
    const sayi = oneriSayisi(satirlar, listede);
    if (satirlar.length === 0 || (sayi === 0 && b.id !== p.secili)) return [];
    return [{ id: b.id, metin: t('kesfet.v24.bolge', { ad: b.ad, n: sayi }), sayi, noktalar: noktalar(b.yerler) }];
  });
  // Elle gezinmede "Tüm {il}"e dönüş hapı ikinci sırada kalır (KK3: "Tüm {il}"e basınca geri döner).
  const tum: BolgeHapi24[] = p.elle ? [tumHap(p.ilAdi)] : [];
  return [ilk, ...tum, ...bolgeler];
}

/**
 * KK2 · KK5: seçili bölge hap satırında yoksa (kategori değişti, bölgede geçen yer kalmadı) seçim "Tüm {il}"e döner. #1100: bütün
 * yerleri eklenen seçili bölgenin hapı satırda kaldığından (`bolgeHapSatiri` `secili`) seçim de kalır.
 */
export function gecerliBolge(secili: string, haplar: readonly Pick<BolgeHapi24, 'id'>[]): string {
  return secili === 'tum' || haplar.some((h) => h.id === secili) ? secili : 'tum';
}

// ---------------------------------------------------------------- KK3 alan süzme · KK5 kategori süzme

/** KK3: görünen alanın içindeki yerler (sıra korunur). Konumsuz yer alanda sayılmaz; bölge bilinmiyorsa hepsi. */
export function alandakiler<T extends { lat: number | null; lng: number | null }>(yerler: readonly T[], bolge: HaritaBolgesi | null): T[] {
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return [...yerler];
  return yerler.filter((y) => konumlu(y) && Math.abs(y.lat - bolge.merkez.lat) <= bolge.latDelta / 2 && Math.abs(y.lng - bolge.merkez.lng) <= bolge.lngDelta / 2);
}

/** KK2: seçili bölgenin yerleri (`tum` / `alan` / bilinmeyen bölge: hepsi). */
export function bolgedekiler<T extends { place_id: string }>(yerler: readonly T[], bolgeler: readonly Bolge[], seciliBolge: string): T[] {
  const b = bolgeler.find((x) => x.id === seciliBolge);
  if (!b) return [...yerler];
  const ids = new Set(b.yerler);
  return yerler.filter((y) => ids.has(y.place_id));
}

/** KK5: seçili kategori (`null` = Hepsi) — hem listeyi hem pinleri süzer. */
export function kategoriyeGore<T extends { kategori: string | null }>(yerler: readonly T[], kategori: string | null): T[] {
  return kategori === null ? [...yerler] : yerler.filter((y) => y.kategori === kategori);
}

// ---------------------------------------------------------------- KK4 pinler

/** KK4: gösterilen alan bundan genişse (km) numaralı daire, değilse isimli hap. */
export const YAKIN_GORUNUM_KM = 25;

/** Görünen alanın uzun kenarı (km). */
export function gorunumKm(bolge: HaritaBolgesi): number {
  const enlemKm = bolge.latDelta * 111.32;
  const boylamKm = bolge.lngDelta * 111.32 * Math.cos((bolge.merkez.lat * Math.PI) / 180);
  return Math.max(enlemKm, boylamKm);
}

/** KK4: geçişte gidip gelme olmasın diye eşiğin iki yanında pay (km): daireden hapa 22 km altında, haptan daireye 28 km üstünde. */
export const BICIM_PAYI_KM = 3;

/**
 * KK4: tüm il görünümü (seçili hap "Tüm {il}") ya da gösterilen alan > ~25 km ise daire; bölge ya da yakın görünümde hap.
 * `onceki` verilirse eşik çevresinde biçim korunur (±3 km): işaretçiler sınırda gereksiz yere yeniden çizilmez.
 */
export function pinBicimi(tumIl: boolean, bolge: HaritaBolgesi | null, onceki?: 'daire' | 'hap'): 'daire' | 'hap' {
  if (tumIl) return 'daire';
  if (!bolge) return onceki ?? 'daire';
  const km = gorunumKm(bolge);
  if (onceki === 'hap') return km > YAKIN_GORUNUM_KM + BICIM_PAYI_KM ? 'daire' : 'hap';
  if (onceki === 'daire') return km < YAKIN_GORUNUM_KM - BICIM_PAYI_KM ? 'hap' : 'daire';
  return km > YAKIN_GORUNUM_KM ? 'daire' : 'hap';
}

/** Görünen alanın her yanında `pay` katı taşmayla içerideki pinler (Android görünümlü işaretçi sayısı az kalsın). */
export function gorunurPinler<T extends { id: string; konum: Konum }>(pinler: readonly T[], bolge: HaritaBolgesi | null, korunan: ReadonlySet<string>, pay = 0.5): T[] {
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return [...pinler];
  const yLat = bolge.latDelta * (0.5 + pay);
  const yLng = bolge.lngDelta * (0.5 + pay);
  return pinler.filter((p) => korunan.has(p.id) || (Math.abs(p.konum.lat - bolge.merkez.lat) <= yLat && Math.abs(p.konum.lng - bolge.merkez.lng) <= yLng));
}

/**
 * KK4: kümeleme yok; çakışmada sıra numarası küçük olan üstte. Haritanın çizim sırası (`pinZ`) bu TAMSAYIYI kullanır
 * (react-native-maps zIndex'i yuvarlar): 1000 − no (1–999); seçili pin, otel ve konum yine üstte, gün daireleri (0) altta.
 */
export function siraZ(no: number): number {
  return 1000 - Math.min(Math.max(1, Math.round(no)), 999);
}

/** KK4: otel — uzakta ev ikonlu lacivert daire, yakında "Otel" hapı. #907: tek harita çekirdeğinde. */
export { v24OtelPini as otelPini } from '@/components/harita/cekirdek/pinler';

/** Pin kimliğinden yer kimliği (`o:` / `m:`); başka pin (otel, gün) için null. */
export function pinYeri(pinId: string): string | null {
  return pinId.startsWith('o:') || pinId.startsWith('m:') ? pinId.slice(2) : null;
}

// ---------------------------------------------------------------- KK6 satır

/**
 * KK6: süre metni — "~40 dk", "~1 sa", "~1 sa 10 dk" (en az 1 dk). Bizim tahmin modelimiz (`tempo`): yürüyüş kestirimi 40 dk'yı
 * aşarsa araç kestirimi (`bacakModu`).
 */
export function sureMetni(a: Konum, b: Konum): string {
  const { sn } = bacakModu(a, b, { yuruyusSn: kestirimYuruyusSn(a, b), taksiSn: null, kestirim: true });
  const dk = Math.max(1, Math.round(sn / 60));
  if (dk < 60) return t('kesfet.v24.sureDk', { dk });
  const sa = Math.floor(dk / 60);
  const kalan = dk % 60;
  return kalan === 0 ? t('kesfet.v24.sureSa', { sa }) : t('kesfet.v24.sureSaDk', { sa, dk: kalan });
}

/**
 * KK6: satırın alt metni — "kategori · otele X km · ~Y dk". X kuş uçuşu (en az 1 km); Y tahmin modeliyle. Otel yoksa
 * "merkeze X km", süre yok. Konum ya da hedef yoksa yalnız kategori. Boş parçalar atlanır.
 */
export function satirAltMetni(kategori: string | null, yer: { lat: number | null; lng: number | null }, otel: Konum | null, merkez: Konum | null): string {
  const parcalar: (string | null)[] = [kategori];
  if (konumlu(yer)) {
    const hedef = otel ?? merkez;
    if (hedef) {
      const m = mesafeM(hedef, yer);
      // 1 km altı uygulamanın mesafe biçimiyle ("450 m"); üstü tam km (kanvas).
      if (m < 950) parcalar.push(t(otel ? 'kesfet.v24.oteleMesafe' : 'kesfet.v24.merkezeMesafe', { mesafe: mesafeMetni(m) }));
      else parcalar.push(t(otel ? 'kesfet.v18.oteleKm' : 'kesfet.v18.merkezeKm', { km: Math.round(m / 1000) }));
      if (otel) parcalar.push(sureMetni(otel, { lat: yer.lat, lng: yer.lng }));
    }
  }
  return parcalar.filter(Boolean).join(' · ');
}

/**
 * #846 KK2: "Tüm {il}" hapı için seyahat etiketinden il adı — virgülden önceki kısım ("Bolu, Türkiye" → "Bolu"; Keşfet'teki
 * yedekle aynı). Boş kalırsa null.
 */
export function etiketIlAdi(etiket: string | null | undefined): string | null {
  const ad = (etiket ?? '').split(',')[0].trim();
  return ad || null;
}

/** KK4: hap adı kısaltması (en çok 18 karakter) — `kisaAd` ile aynı (test ve erişim için dışa açık). */
export const pinAdi = kisaAd;

// ---------------------------------------------------------------- il listesi → düzen yerleri

/**
 * İl listesinin eklenebilir (kimlikli) yerleri düzen yerine: `no` kimlikli yerler arasındaki sıra (`sira` sırasında 1'den; kategori
 * değişse de aynı numara — kanvas `YerEkle_v24_BolgeKategori`: Yemek sekmesinde 9, 12, 14).
 */
export function ilListesiYerleri<T extends { place_id: string | null; ad: string; sira: number; lat: number | null; lng: number | null; ilce: string | null; kategori: string; primary_type: string | null; neden?: string | null }>(
  liste: readonly T[],
  kategoriAdi: (k: string) => string,
): (V24Yer & { kategoriAdi: string; primary_type: string | null; neden: string | null })[] {
  // #846 KK6: kimliksiz yer numara tüketmez (listede 1, 2, 4 atlaması olmasın).
  return [...liste]
    .sort((a, b) => a.sira - b.sira)
    .flatMap((y) => (y.place_id ? [{ ...y, place_id: y.place_id }] : []))
    // #1057 KK3: il listesinin "neden" cümlesi küçük kartta (yalnız bizim içeriğimiz).
    .map((y, i) => ({ place_id: y.place_id, ad: y.ad, no: i + 1, lat: y.lat, lng: y.lng, ilce: y.ilce, kategori: y.kategori, kategoriAdi: kategoriAdi(y.kategori), primary_type: y.primary_type, neden: y.neden ?? null }));
}

// ---------------------------------------------------------------- KK10 il listesi olmayan yer: Google önerileri

/**
 * KK10: il listesi yayında olmayan yerde eldeki Google önerileri (Keşfet şehir listesi, sihirbaz çip listesi) aynı satır ve
 * pin biçimiyle. `numara` verilirse yerin numarası ondan (Keşfet: oturum boyu sabit, `numaraAta`) ve liste numara sırasında;
 * verilmezse verilen sıradaki yer (1'den; sihirbaz çip listesinin sırası). Konumsuz yer, numarasız yer ve tekrar eden kimlik
 * düşer (sıra numarası tüketmez). Kategori adı Google birincil tipinden; ilçe yok (bölge türetilmez, hap yalnız
 * "Bu alanda · N"). Saklanan bir şey yok, Google isteği yok: yalnız eldeki liste.
 */
export function oneriYerleri<T extends { place_id: string; ad: string; lat: number | null; lng: number | null; primary_type: string | null }>(
  liste: readonly T[],
  kategoriAdi: (tip: string | null) => string,
  numara?: ReadonlyMap<string, number>,
): (V24Yer & { kategoriAdi: string; primary_type: string | null })[] {
  const goruldu = new Set<string>();
  const sonuc: (V24Yer & { kategoriAdi: string; primary_type: string | null })[] = [];
  for (const y of liste) {
    if (!konumlu(y) || goruldu.has(y.place_id)) continue;
    const no = numara ? numara.get(y.place_id) : sonuc.length + 1;
    if (no === undefined) continue;
    goruldu.add(y.place_id);
    sonuc.push({ place_id: y.place_id, ad: y.ad, no, lat: y.lat, lng: y.lng, ilce: null, kategori: null, kategoriAdi: kategoriAdi(y.primary_type), primary_type: y.primary_type });
  }
  return numara ? sonuc.sort((a, b) => a.no - b.no) : sonuc;
}

/** #850 KK2: haritada pini olan (numara alan) yer; konumsuz yer numara almaz, numaralarda boşluk kalmaz. */
export const konumluYer = konumlu;

/**
 * KK10 (kanvas `YerEkle_v24_BolgeKategori`: sekmede numaralar değişmez — Yemek'te 9, 12, 14): Google önerilerinin numarası
 * oturum boyu ilk görülme sırasıyla. Eldeki numaralar korunur; yeni gelen yerler (verilen sırayla, ör. puan × yorum) sona eklenir.
 * Değişiklik yoksa aynı nesne döner (gereksiz yeniden çizim olmasın).
 */
export function numaraAta(onceki: ReadonlyMap<string, number>, yerler: readonly { place_id: string }[]): ReadonlyMap<string, number> {
  let sonraki: Map<string, number> | null = null;
  for (const y of yerler) {
    if ((sonraki ?? onceki).has(y.place_id)) continue;
    sonraki ??= new Map(onceki);
    sonraki.set(y.place_id, sonraki.size + 1);
  }
  return sonraki ?? onceki;
}

/**
 * KK10: sekmeye dokunma — sekme seçiliyse bir şey değişmez (hızlı çipteki gibi Turistik'e dönmez); değilse o sekmenin
 * kategorileri (`hizliCipBas`). Seçim Keşfet'in mevcut çip isteğini kullanır (çip başına bir istek, oturumda önbellekte).
 */
export function oneriSekmesiSec(f: Filtre, c: HizliCip): Filtre {
  return hizliCipSecili(f, c) ? f : hizliCipBas(f, c);
}
