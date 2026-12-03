// #908 (UX önerileri kanvası r43 `Harita_v32_Secili`, `Harita_v32_Zoom`, not `nHarita32`; düzen #920 / v33): Yer ekle ve
// sihirbaz haritasının seçili durumu ve yakınlaştıkça ayrıntı kuralları. Saf hesap: seviye (uzak / orta / yakın), bölge
// kümeleri (KK5), seviyeye göre pinler (#964: numarasız kategori pinleri; "pinler asla anlamsız sayı kümelerine birleşmez")
// ve pinin ikinci satırı (KK1). Hepsi eldeki listeden ve kendi konum verimizden; Google isteği yok.
import { bolgeKumePini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';

import { gorunumKm, siraZ, sureMetni, type Bolge, type V24Yer } from './haritaV24';
import { kategoriGorunumu, v37ErisimMetni } from './haritaV37';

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
 * bu konumlu yerler. (#1038: bölge hapının sayısı ise listedeki öneri sayısı, `oneriSayisi`.) Yeri olmayan bölge çizilmez.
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
 * #908 KK5 → #964 KK1–KK2 (kanvas r47 `Harita_v37_Isimli`): seviyeye göre yer pinleri (kimlik `o:<place_id>`, satır ↔ pin
 * eşleşmesi tek kimlikle). Numara YOK: her pin kategori renginde daire + beyaz glif + yanında ad (`v37KategoriPini`; ad
 * çakışırsa gizlenir, pin kalır). Pin hiçbir zoomda sayıya dönüşmez:
 * - uzak: bölge kümeleri (v32 "Merkez · 8" hapı, dokununca o bölgeye yakınlaşır); bu ekranda eklenen yer (turuncu tik) ve
 *   seçili yer kümeden ayrı çizilir; hiçbir bölgeye girmeyen yer (#975 ince grup) de kendi pininde (harita ve liste hiçbir
 *   an farklı yer göstermez);
 * - orta ve yakın: kategori pinleri.
 * Her pin ikinci satırını (`alt`) taşır: seçilince daire yerinde kalır, arkasında Lacivert hap ad + "kategori · otele süre".
 */
export function seviyePinleri(o: {
  yerler: readonly V24Yer[];
  seviye: HaritaSeviyesi;
  bolgeler: readonly Bolge[];
  /** KK4: bu ekranda listeye eklenen yer (turuncu tikli pin). */
  eklendi: (placeId: string) => boolean;
  altMetin: (placeId: string) => string;
  /** Seçili yerin kimliği (place_id): uzak seviyede de çizilir. */
  secili?: string | null;
}): HaritaPini[] {
  const yerPini = (y: V24Yer & Konum): HaritaPini => {
    const ekli = o.eklendi(y.place_id);
    const g = kategoriGorunumu(y.kategori, y.primary_type);
    return v37KategoriPini({ id: `o:${y.place_id}`, konum: { lat: y.lat, lng: y.lng }, ad: y.ad, renk: g.renk, glif: g.glif, eklendi: ekli, z: siraZ(y.no), erisim: v37ErisimMetni(y.ad, ekli), alt: o.altMetin(y.place_id) });
  };
  const konumlular = o.yerler.filter((y): y is V24Yer & Konum => typeof y.lat === 'number' && typeof y.lng === 'number');
  if (o.seviye === 'uzak') {
    // #975 KK2: hiçbir bölge hapına girmeyen yer (ince grup, 6 sınırının dışı) kümesiz kalmasın: kendi pininde çizilir.
    const kumede = new Set(o.bolgeler.flatMap((b) => b.yerler));
    const tekler = konumlular.filter((y) => !kumede.has(y.place_id) || o.eklendi(y.place_id) || y.place_id === o.secili).map(yerPini);
    return [...bolgeKumeleri(o.bolgeler, o.yerler), ...tekler];
  }
  return konumlular.map(yerPini);
}
