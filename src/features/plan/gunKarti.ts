// #667 Plan v13 gün kartı (`Plan_v13_Genel`): "K durak · X / 8 sa" ve dolgu çubuğunun sayıları. #1378 KK1: davetiye kartı
// (davet girişi) da bunları kullanıyor; `genelBakis.ts`'ten okununca harita, program ve liste hesapları da davet paketine
// giriyordu. `genelBakis.ts` buradan yeniden dışa verir.
import type { Gun } from '@/lib/tipler';
import { GUN_KAPASITE_SA, saatDakika } from '@/schedule/tempo';

/** KK3: gün kartındaki dolgu çubuğunun ölçüsü — günün süresi / 8 saat (kanvas notu "dolgu = süre / 8 sa"). */
export { GUN_KAPASITE_SA };

export type GunKartiOzeti = {
  gunId: string;
  index: number;
  /** Atlanmamış durak sayısı. */
  durak: number;
  /** Günün süresi (ilk çıkıştan son durağın bitişine), yarım saate yuvarlı. */
  saat: number;
  /** 0–1: `saat / GUN_KAPASITE_SA` (8 saati aşan gün dolu). */
  oran: number;
  /** Günde hiç durak yok: kesik çerçeve + "Boş gün" + "Doldur". */
  bos: boolean;
  /** Durak var ama hepsi atlandı: kart dolu biçimde, alt satır "Hepsi atlandı" (gün detayındaki özetle aynı), çubuk boş. */
  hepsiAtlandi: boolean;
  /** #1254: süre gerçek yol gelmeden tahminle (bir bacak yedek tahminde) — alt satır "~" önekli ("3 durak · ~5 / 8 sa"). */
  tahmini?: boolean;
};

/** Kartın girdisi: durak sayısı ve süre. #1254: `sureDk` varsa süre odur (gece yarısını geçen gün "HH:MM"de başa sarar). */
export type KartGirdisi = { durakSayisi: number; baslangic: string; bitis: string; sureDk?: number; kestirim?: boolean };

/**
 * KK3: gün kartının sayıları. Durak sayısı atlanmamış duraklar (tempo hesabı; gün detayındaki numaralı satırlarla aynı). Süre
 * tempo hesabının başlangıç–bitiş aralığı (yürüyüş ve araç dahil; kanvasta 09:30–14:25 → "5 / 8 sa", çubuk %62). `toplamDurak`
 * atlananlar dahil günün bütün durakları: hiç yoksa boş gün; var ama hepsi atlandıysa "Hepsi atlandı" (boş gün değil).
 */
export function gunKartiOzeti(
  gun: Pick<Gun, 'id' | 'index'>,
  tempo: KartGirdisi | undefined,
  toplamDurak: number = tempo?.durakSayisi ?? 0,
): GunKartiOzeti {
  const durak = tempo?.durakSayisi ?? 0;
  const temel = { gunId: gun.id, index: gun.index };
  if (!tempo || durak === 0) return { ...temel, durak: 0, saat: 0, oran: 0, bos: toplamDurak === 0, hepsiAtlandi: toplamDurak > 0 };
  // #1267 KK4: süre dakika üzerinden; "HH:MM" farkı eksiye düşerse (gece yarısını aşan gün, 23:00 – 01:00) ertesi gün sayılır.
  const fark = saatDakika(tempo.bitis) - saatDakika(tempo.baslangic);
  const dk = Math.max(0, tempo.sureDk ?? (fark < 0 ? fark + 1440 : fark));
  const saat = Math.round(dk / 30) / 2;
  return { ...temel, durak, saat, oran: Math.min(1, saat / GUN_KAPASITE_SA), bos: false, hepsiAtlandi: false, ...(tempo.kestirim ? { tahmini: true } : {}) };
}

/** "5" · "3,5" (Türkçe ondalık). */
export function saatSayisi(saat: number): string {
  return String(saat).replace('.', ',');
}
