// #908 (UX önerileri kanvası r43 `Harita_v32_Secili`, `Harita_v32_Zoom`, not `nHarita32`; düzen #920 / v33): Yer ekle ve
// sihirbaz haritasının seçili durumu ve yakınlaştıkça ayrıntı kuralları. Saf hesap: seviye (uzak / orta / yakın), bölge
// kümeleri (KK5), seviyeye göre pinler (KK6–KK8), yakında çakışan hapın daireye dönmesi (KK6: "pinler asla anlamsız sayı
// kümelerine birleşmez") ve pinin ikinci satırı (KK1). Hepsi eldeki listeden ve kendi konum verimizden; Google isteği yok.
import { bolgeKumePini, v24YerPini } from '@/components/harita/cekirdek/pinler';
import { pinKutusu } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';

import { gorunumKm, pinErisimMetni, siraZ, sureMetni, type Bolge, type V24Yer } from './haritaV24';

// ---------------------------------------------------------------- seviye

/** KK5–KK7: haritanın ayrıntı seviyesi — uzak (il: bölge kümeleri), orta (bölge: numaralı daire + kısa ad), yakın (sokak). */
export type HaritaSeviyesi = 'uzak' | 'orta' | 'yakin';

/** Gösterilen alanın uzun kenarı bundan genişse (km) uzak (il) seviyesi. Bölgeler en çok ~30 km çaplı (`BOLGE_AYRIM_M`). */
export const UZAK_KM = 40;
/** Gösterilen alan bundan darsa (km) yakın (sokak) seviyesi. */
export const YAKIN_KM = 12;
/** Eşiklerin iki yanında pay (oran): sınırda işaretçiler gidip gelmesin (v24 `BICIM_PAYI_KM` ile aynı amaç). */
export const SEVIYE_PAYI = 0.12;

/**
 * Bölgenin seviyesi. `onceki` verilirse eşik çevresinde seviye korunur (±%12). Bölge bilinmiyorsa önceki ya da orta.
 */
export function haritaSeviyesi(bolge: HaritaBolgesi | null, onceki?: HaritaSeviyesi): HaritaSeviyesi {
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return onceki ?? 'orta';
  const km = gorunumKm(bolge);
  const uzakEsik = onceki === 'uzak' ? UZAK_KM * (1 - SEVIYE_PAYI) : onceki ? UZAK_KM * (1 + SEVIYE_PAYI) : UZAK_KM;
  const yakinEsik = onceki === 'yakin' ? YAKIN_KM * (1 + SEVIYE_PAYI) : onceki ? YAKIN_KM * (1 - SEVIYE_PAYI) : YAKIN_KM;
  if (km > uzakEsik) return 'uzak';
  if (km < yakinEsik) return 'yakin';
  return 'orta';
}

/**
 * Ekranda kullanılan seviye: bölge yoksa (il listesi olmayan yer, tek bölgeli il, Listendekiler) uzak seviye ortaya iner
 * (kümelenecek bölge yok; pinler asla anlamsız sayı kümelerine birleşmez). "Tüm {il}" seçiliyken yakın seviye ortaya iner
 * (v24 KK4 kuralı: tüm il görünümü daireyle).
 */
export function etkinSeviye(o: { ham: HaritaSeviyesi; bolgeVar: boolean; tumIl: boolean; bolgeSecili?: boolean }): HaritaSeviyesi {
  if (o.ham === 'uzak' && !o.bolgeVar) return 'orta';
  // KK5: kümeye (ya da bölge hapına) dokununca o bölgeye sığdırılır; zincirleme bölge 30 km'yi aşsa da görünüm uzak kalıp
  // aynı bölgeyi yine küme olarak göstermesin — bölge seçiliyken (elle gezinme yokken) uzak seviye ortaya iner.
  if (o.ham === 'uzak' && o.bolgeSecili) return 'orta';
  if (o.ham === 'yakin' && o.tumIl) return 'orta';
  return o.ham;
}

/**
 * KK8 (kanvas `Harita_v32_Zoom` · `Harita_v32_Secili`): otel her seviyede ev ikonlu "Otel" hapı. Ek pinlerdeki ev dairesi
 * (`v24OtelPini(…, 'daire')`) hapa çevrilir; değişiklik yoksa aynı dizi.
 */
export function otelHapa(pinler: HaritaPini[]): HaritaPini[] {
  if (!pinler.some((p) => p.tur === 'daire' && p.hapRozet === 'ev')) return pinler;
  return pinler.map((p) => (p.tur === 'daire' && p.hapRozet === 'ev' ? { ...p, tur: 'hap' as const } : p));
}

/** Seviyenin pin biçimi (otel ve ek pinler için): uzak ve orta daire, yakın hap. */
export function seviyeBicimi(s: HaritaSeviyesi): 'daire' | 'hap' {
  return s === 'yakin' ? 'hap' : 'daire';
}

// ---------------------------------------------------------------- KK1 ikinci satır

/**
 * KK1 · KK7 (kanvas: "Çarşı · ~4 dk"): pinin ikinci satırı — kategori · otele süre (satırınkiyle aynı tahmin modeli, km yok).
 * Otel yoksa yalnız kategori; ikisi de yoksa boş (tek satırlı hap).
 */
export function pinAltMetni(kategori: string | null, yer: { lat: number | null; lng: number | null }, otel: Konum | null): string {
  const parcalar: (string | null)[] = [kategori];
  if (otel && typeof yer.lat === 'number' && typeof yer.lng === 'number') parcalar.push(sureMetni(otel, { lat: yer.lat, lng: yer.lng }));
  return parcalar.filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- KK5 bölge kümeleri

/** KK10: küme pininin ekran okuyucu metni — "Merkez, 8 yer, yakınlaştırmak için dokun". */
export function kumeErisimMetni(ad: string, n: number): string {
  return t('kesfet.v32.kumeEtiket', { ad, n });
}

/**
 * KK5: bölge kümeleri — her bölge için bir pin; konum bölgedeki (seçili kategoriden geçen, konumlu) yerlerin ortası, sayı
 * bölge hapındaki sayıyla aynı (`bolgeHapSatiri`). Yeri olmayan bölge çizilmez.
 */
export function bolgeKumeleri(bolgeler: readonly Bolge[], gecenler: readonly V24Yer[]): HaritaPini[] {
  const ile = new Map(gecenler.map((y) => [y.place_id, y] as const));
  return bolgeler.flatMap((b) => {
    const noktalar = b.yerler.flatMap((id) => {
      const y = ile.get(id);
      return y && typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : [];
    });
    if (noktalar.length === 0) return [];
    const konum = { lat: noktalar.reduce((a, n) => a + n.lat, 0) / noktalar.length, lng: noktalar.reduce((a, n) => a + n.lng, 0) / noktalar.length };
    return [bolgeKumePini({ bolgeId: b.id, konum, ad: b.ad, sayi: noktalar.length, erisim: kumeErisimMetni(b.ad, noktalar.length) })];
  });
}

// ---------------------------------------------------------------- KK6–KK8 seviyeye göre pinler

/**
 * KK5–KK8: seviyeye göre yer pinleri (kimlik `o:<place_id>`, satır ↔ pin eşleşmesi tek kimlikle):
 * - uzak: bölge kümeleri; listedeki yer turuncu tikli daire olarak kümeden ayrı kalır (KK8); seçili yer de çizilir (KK3:
 *   harita ve liste hiçbir an farklı yer göstermez);
 * - orta: numaralı daire + sağında kısa ad (`daireAdi`; çakışırsa çekirdek adı gizler, numara kalır);
 * - yakın: iki satırlı hap (ad + kategori · otele süre).
 * Her pin ikinci satırını (`alt`) taşır: seçilince iki satırlı lacivert hap olur (KK1, `seciliGorunum`).
 */
export function seviyePinleri(o: {
  yerler: readonly V24Yer[];
  seviye: HaritaSeviyesi;
  bolgeler: readonly Bolge[];
  listede: (placeId: string) => boolean;
  altMetin: (placeId: string) => string;
  ekleyen?: (placeId: string) => { harf: string | null; metin: string } | null | undefined;
  /** Seçili yerin kimliği (place_id): uzak seviyede de çizilir. */
  secili?: string | null;
}): HaritaPini[] {
  const yerPini = (y: V24Yer & Konum, bicim: 'daire' | 'hap'): HaritaPini => {
    const ekli = o.listede(y.place_id);
    const arkadas = ekli ? (o.ekleyen?.(y.place_id) ?? undefined) : undefined;
    return v24YerPini({ id: `o:${y.place_id}`, konum: { lat: y.lat, lng: y.lng }, bicim, ad: y.ad, no: y.no, listede: ekli, z: siraZ(y.no), erisim: pinErisimMetni(y.no, y.ad, ekli), arkadas, alt: o.altMetin(y.place_id), daireAdi: o.seviye === 'orta' });
  };
  const konumlular = o.yerler.filter((y): y is V24Yer & Konum => typeof y.lat === 'number' && typeof y.lng === 'number');
  if (o.seviye === 'uzak') {
    const tekler = konumlular.filter((y) => o.listede(y.place_id) || y.place_id === o.secili).map((y) => yerPini(y, 'daire'));
    return [...bolgeKumeleri(o.bolgeler, o.yerler), ...tekler];
  }
  return konumlular.map((y) => yerPini(y, seviyeBicimi(o.seviye)));
}

/**
 * KK6 · KK7 (nHarita33: "sığmayan ad gizlenir, numara kalır"): yakın seviyede birbirine binen iki satırlı haplardan önceliği
 * düşük olan numaralı daireye döner (adı da çekirdekteki çakışma kuralına girer). Öncelik: listede (tik) önce, sonra küçük
 * numara. Daireler ve diğer pinler engel sayılır. Ekran pikseli: görünür bölge + harita ölçüsü. Dönen: daireye dönecek kimlikler.
 */
export function yakinCakisanlar(pinler: readonly HaritaPini[], bolge: HaritaBolgesi | null, olcu: { genislik: number; yukseklik: number }): Set<string> {
  const donen = new Set<string>();
  if (!bolge || !(bolge.latDelta > 0) || !(bolge.lngDelta > 0)) return donen;
  const pxLat = olcu.yukseklik / bolge.latDelta;
  const pxLng = olcu.genislik / bolge.lngDelta;
  const nokta = (p: HaritaPini) => ({ cx: (p.konum.lng - bolge.merkez.lng) * pxLng, cy: -(p.konum.lat - bolge.merkez.lat) * pxLat });
  type Kutu = { x1: number; y1: number; x2: number; y2: number };
  const kutu = (p: HaritaPini): Kutu => {
    const { cx, cy } = nokta(p);
    return pinKutusu(p, cx, cy);
  };
  const ikiSatir = (p: HaritaPini) => p.tur === 'hap' && p.hapAlt !== undefined;
  const yerlesen: Kutu[] = pinler.filter((p) => !ikiSatir(p) && p.tur !== 'etiket' && p.tur !== 'konum').map(kutu);
  const oncelik = (p: HaritaPini) => (p.hapRozet === 'tik' ? 2000 : 0) + (p.z ?? 0);
  const sirali = pinler.filter(ikiSatir).sort((a, b) => oncelik(b) - oncelik(a) || a.id.localeCompare(b.id));
  for (const p of sirali) {
    const k = kutu(p);
    if (yerlesen.some((x) => k.x1 < x.x2 && k.x2 > x.x1 && k.y1 < x.y2 && k.y2 > x.y1)) {
      donen.add(p.id);
      // Daireye dönen pin kendi dairesiyle engel olur.
      yerlesen.push(kutu({ ...p, tur: 'daire' }));
    } else yerlesen.push(k);
  }
  return donen;
}

/** KK6: çakışan hapları daireye çevir (ad dairenin yanında, çekirdekte çakışırsa gizlenir). Değişiklik yoksa aynı dizi. */
export function yakinPinleri(pinler: HaritaPini[], donen: ReadonlySet<string>): HaritaPini[] {
  if (donen.size === 0) return pinler;
  return pinler.map((p) => (donen.has(p.id) ? { ...p, tur: 'daire' as const, ad: p.hapMetin } : p));
}
