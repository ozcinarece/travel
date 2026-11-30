// #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI": `YerEkle_v24_TumIl`, `YerEkle_v24_BolgeKategori`,
// `Sihirbaz_v24_AltCubuk`, not `nHarita24`): bölünmüş harita–liste düzeninin saf kuralları — bölge türetme (KK2), görünen alana
// süzme (KK3), kategori süzme (KK5), pin biçimi ve çakışma sırası (KK4), satır metni (KK6). Hepsi eldeki il listesinden ya da
// eldeki Google önerilerinden (KK10) ve kendi konum verimizden; Google / Routes isteği yok.
import { kisaAd, mesafeM } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { renk } from '@/theme';
import { bacakModu, kestirimYuruyusSn } from '@/schedule/tempo';

// ---------------------------------------------------------------- KK2 bölge türetme

/** KK2: aynı ilçede birbirinden bu kadar (m) uzak yer grupları ayrı bölge (zincirleme: A–B ve B–C yakınsa üçü bir grup). */
export const BOLGE_AYRIM_M = 15_000;
/** KK2: "Tüm {il}" dışında en çok bu kadar bölge hapı. */
export const EN_COK_BOLGE = 6;

/** Düzenin bir yeri: liste numarası `no` (1'den, seçili kategorideki sıra değil: il listesinin `sira` sırası). */
export type V24Yer = { place_id: string; ad: string; no: number; lat: number | null; lng: number | null; ilce: string | null; kategori: string | null };

/** KK2: bir bölge — kimlik, ad ve içindeki yerlerin kimlikleri (en önemli yer başta). */
export type Bolge = { id: string; ad: string; yerler: readonly string[] };

const konumlu = <T extends { lat: number | null; lng: number | null }>(y: T): y is T & Konum => typeof y.lat === 'number' && typeof y.lng === 'number';

/**
 * KK2: il listesinin konumlu yerlerinden bölgeler. Önce `ilce` alanı (boş ilçe kendi başına bir grup); aynı ilçede yerler
 * ≤ 15 km zincirleme gruplanır. İlçede tek grup varsa adı ilçe; birden çok grup varsa adı ilçe adını içeren yeri olan grup
 * (yoksa en önemli yeri en önde olan grup) ilçe adını alır, diğerleri en önemli yerlerinin kısa adıyla (ilk sözcük, "Abant
 * Gölü" → "Abant"). İlçesiz grup en önemli yerinin kısa adıyla. "Merkez": otel ya da seyahat merkezine (`merkez`) en yakın yeri 15 km içinde olan grup — en
 * yakın tek grup. Sıra: Merkez önde (kanvas), kalanlar en önemli yerlerine göre; en çok 6. Tek grup varsa bölge yok (boş).
 */
export function bolgeleriTuret(yerler: readonly V24Yer[], merkez: Konum | null): Bolge[] {
  const sirali = yerler.filter(konumlu).sort((a, b) => a.no - b.no);
  const ilceler = new Map<string, (V24Yer & Konum)[]>();
  for (const y of sirali) {
    const k = (y.ilce ?? '').trim();
    ilceler.set(k, [...(ilceler.get(k) ?? []), y]);
  }
  type Grup = { ad: string; uyeler: (V24Yer & Konum)[] };
  const gruplar: Grup[] = [];
  for (const [ilce, liste] of ilceler) {
    const parcalar = yakinlikGruplari(liste);
    // İlçe adını alan grup: adı ilçe adını içeren bir yeri olan ilk grup ("Mudurnu Tarihi Evleri" → Mudurnu); yoksa en önemli
    // yeri en önde olan grup (`yakinlikGruplari` onu önce verir). Diğerleri en önemli yerlerinin kısa adıyla ("Abant").
    const kucuk = ilce.toLocaleLowerCase('tr');
    const adli = ilce ? parcalar.findIndex((g) => g.some((y) => y.ad.toLocaleLowerCase('tr').includes(kucuk))) : -1;
    const ilceGrubu = ilce ? (adli >= 0 ? adli : 0) : -1;
    parcalar.forEach((g, i) => gruplar.push({ ad: i === ilceGrubu ? ilce : kisaYerAdi(g[0].ad), uyeler: g }));
  }
  if (gruplar.length < 2) return [];
  let merkezGrubu = -1;
  if (merkez) {
    let enD = BOLGE_AYRIM_M;
    gruplar.forEach((g, i) => {
      const d = Math.min(...g.uyeler.map((y) => mesafeM(merkez, y)));
      if (d <= enD) {
        enD = d;
        merkezGrubu = i;
      }
    });
  }
  const bolgeler = gruplar.map((g, i): Bolge & { ust: number; merkez: boolean } => ({
    id: `bolge:${g.uyeler[0].place_id}`,
    ad: i === merkezGrubu ? t('kesfet.v24.merkez') : g.ad,
    yerler: g.uyeler.map((y) => y.place_id),
    ust: g.uyeler[0].no,
    merkez: i === merkezGrubu,
  }));
  bolgeler.sort((a, b) => (a.merkez === b.merkez ? a.ust - b.ust : a.merkez ? -1 : 1));
  return bolgeler.slice(0, EN_COK_BOLGE).map(({ id, ad, yerler: y }) => ({ id, ad, yerler: y }));
}

/** Zincirleme (≤ 15 km) gruplar; her grup `no` sırasıyla, gruplar en önemli yerlerine göre. */
function yakinlikGruplari<T extends Konum & { no: number }>(liste: readonly T[]): T[][] {
  const ana = liste.map((_, i) => i);
  const kok = (i: number): number => (ana[i] === i ? i : (ana[i] = kok(ana[i])));
  for (let i = 0; i < liste.length; i++)
    for (let j = i + 1; j < liste.length; j++) {
      if (mesafeM(liste[i], liste[j]) > BOLGE_AYRIM_M) continue;
      const a = kok(i);
      const b = kok(j);
      if (a !== b) ana[Math.max(a, b)] = Math.min(a, b);
    }
  const gruplar = new Map<number, T[]>();
  liste.forEach((y, i) => {
    const k = kok(i);
    gruplar.set(k, [...(gruplar.get(k) ?? []), y]);
  });
  return [...gruplar.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g);
}

/** Hap adındaki kısa ad: adın ilk sözcüğü ("Gölcük Tabiat Parkı" → "Gölcük"). */
export function kisaYerAdi(ad: string): string {
  return ad.trim().split(/\s+/)[0] ?? '';
}

/** KK2 · KK3 · KK5: bölge hapı — `tum` (Tüm {il}), `alan` (Bu alanda) ya da bölge; sayı seçili kategoriye göre. */
export type BolgeHapi24 = { id: string; metin: string; sayi: number; noktalar: Konum[] };

/**
 * KK2 · KK3 · KK5: hap satırı. İlk hap elle gezinmede "Bu alanda · N" (N = görünen alandaki yer sayısı, `alanSayisi`), değilse
 * "Tüm {il} · N". `ilAdi` yoksa (KK10: il listesi olmayan yer) yalnız "Bu alanda · N" ve bölge yok. Bölge sayıları seçili
 * kategoriden geçen yerlerle (`gecenler`); sayısı 0 olan bölge gösterilmez.
 */
export function bolgeHapSatiri(p: { bolgeler: readonly Bolge[]; gecenler: readonly V24Yer[]; ilAdi: string | null; elle: boolean; alanSayisi: number }): BolgeHapi24[] {
  const ile = new Map(p.gecenler.map((y) => [y.place_id, y] as const));
  const noktalar = (ids: readonly string[]) => ids.flatMap((id) => {
    const y = ile.get(id);
    return y && konumlu(y) ? [{ lat: y.lat, lng: y.lng }] : [];
  });
  const ilk: BolgeHapi24 =
    p.elle || !p.ilAdi
      ? { id: 'alan', metin: t('kesfet.v24.buAlanda', { n: p.alanSayisi }), sayi: p.alanSayisi, noktalar: [] }
      : { id: 'tum', metin: t('kesfet.v24.tumIl', { il: p.ilAdi, n: p.gecenler.length }), sayi: p.gecenler.length, noktalar: noktalar(p.gecenler.map((y) => y.place_id)) };
  if (!p.ilAdi) return [ilk];
  const bolgeler = p.bolgeler.flatMap((b): BolgeHapi24[] => {
    const sayi = b.yerler.filter((id) => ile.has(id)).length;
    return sayi > 0 ? [{ id: b.id, metin: t('kesfet.v24.bolge', { ad: b.ad, n: sayi }), sayi, noktalar: noktalar(b.yerler) }] : [];
  });
  // Elle gezinmede "Tüm {il}"e dönüş hapı ikinci sırada kalır (KK3: "Tüm {il}"e basınca geri döner).
  const tum: BolgeHapi24[] = p.elle ? [{ id: 'tum', metin: t('kesfet.v24.tumIl', { il: p.ilAdi, n: p.gecenler.length }), sayi: p.gecenler.length, noktalar: noktalar(p.gecenler.map((y) => y.place_id)) }] : [];
  return [ilk, ...tum, ...bolgeler];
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

/** KK4: tüm il görünümü (seçili hap "Tüm {il}") ya da gösterilen alan > ~25 km ise daire; bölge ya da yakın görünümde hap. */
export function pinBicimi(tumIl: boolean, bolge: HaritaBolgesi | null): 'daire' | 'hap' {
  if (tumIl) return 'daire';
  if (!bolge) return 'daire';
  return gorunumKm(bolge) > YAKIN_GORUNUM_KM ? 'daire' : 'hap';
}

/**
 * KK4: kümeleme yok; çakışmada sıra numarası küçük olan üstte. Haritanın çizim sırası (`pinZ`) bu değeri kullanır: 5 ile 6
 * arasında, numara küçüldükçe büyür (seçili pin, otel ve konum yine üstte; gün daireleri altta).
 */
export function siraZ(no: number): number {
  return 5 + 1 / (1 + Math.max(0, no));
}

/**
 * KK4: öneri pinleri. Daire: numaralı beyaz daire (listede: turuncu tik). Hap: "5 Kökez Çarşısı" (ad en çok 18 karakter,
 * `kisaAd`; listede: turuncu tik rozeti). Kimlik `o:<place_id>` (listede olsa da: satır ↔ pin eşleşmesi tek kimlikle).
 * `ekleyen`: başka üyenin eklediği yerde avatar rozeti (#769). Ekran okuyucu metni ad ve sırayla.
 */
export function oneriPinleri(
  yerler: readonly V24Yer[],
  bicim: 'daire' | 'hap',
  listede: (placeId: string) => boolean,
  ekleyen?: (placeId: string) => { harf: string | null; metin: string } | null | undefined,
): HaritaPini[] {
  return yerler.filter(konumlu).map((y): HaritaPini => {
    const ekli = listede(y.place_id);
    const arkadas = ekli ? (ekleyen?.(y.place_id) ?? undefined) : undefined;
    return {
      id: `o:${y.place_id}`,
      konum: { lat: y.lat, lng: y.lng },
      renk: renk.ana,
      tur: bicim,
      hapRozet: ekli ? 'tik' : 'numara',
      etiket: String(y.no),
      hapMetin: y.ad,
      z: siraZ(y.no),
      erisim: pinErisimMetni(y.no, y.ad, ekli),
      ...(arkadas ? { arkadas } : {}),
    };
  });
}

/** KK11: pinin ekran okuyucu metni — "3, Yedigöller" / "3, Yedigöller, listende". */
export function pinErisimMetni(no: number | null, ad: string, ekli: boolean): string {
  if (no === null) return t('kesfet.v24.pinListedeNumarasiz', { ad });
  return t(ekli ? 'kesfet.v24.pinListede' : 'kesfet.v24.pinNumara', { n: no, ad });
}

/** KK4: otel — uzakta ev ikonlu lacivert daire, yakında "Otel" hapı. */
export function otelPini(id: string, konum: Konum, bicim: 'daire' | 'hap'): HaritaPini {
  return { id, konum, renk: renk.ana, tur: bicim, hapRozet: 'ev', hapMetin: t('kesfet.v18.otel'), erisim: t('kesfet.v18.otel') };
}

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
      const km = Math.max(1, Math.round(mesafeM(hedef, yer) / 1000));
      parcalar.push(t(otel ? 'kesfet.v18.oteleKm' : 'kesfet.v18.merkezeKm', { km }));
      if (otel) parcalar.push(sureMetni(otel, { lat: yer.lat, lng: yer.lng }));
    }
  }
  return parcalar.filter(Boolean).join(' · ');
}

/** KK4: hap adı kısaltması (en çok 18 karakter) — `kisaAd` ile aynı (test ve erişim için dışa açık). */
export const pinAdi = kisaAd;

// ---------------------------------------------------------------- il listesi → düzen yerleri

/**
 * İl listesinin eklenebilir (kimlikli) yerleri düzen yerine: `no` il listesindeki sıra (`sira` sırasında 1'den; kategori
 * değişse de aynı numara — kanvas `YerEkle_v24_BolgeKategori`: Yemek sekmesinde 9, 12, 14).
 */
export function ilListesiYerleri<T extends { place_id: string | null; ad: string; sira: number; lat: number | null; lng: number | null; ilce: string | null; kategori: string; primary_type: string | null }>(
  liste: readonly T[],
  kategoriAdi: (k: string) => string,
): (V24Yer & { kategoriAdi: string; primary_type: string | null })[] {
  return [...liste]
    .sort((a, b) => a.sira - b.sira)
    .flatMap((y, i) => (y.place_id ? [{ place_id: y.place_id, ad: y.ad, no: i + 1, lat: y.lat, lng: y.lng, ilce: y.ilce, kategori: y.kategori, kategoriAdi: kategoriAdi(y.kategori), primary_type: y.primary_type }] : []));
}
