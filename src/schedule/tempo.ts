// PRD §5.3 Tempo + 3.5 KK5 kestirim. 3.5 kuş uçuşu kestirimiyle, 3.7 gerçek matris süresiyle aynı fonksiyonu çağırır.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';

import { varsayilanSira, type Bitis } from './siralama';

/** #318: `konum` null = Google koordinatı boşalmış mekan; süresi sayılır, yol bacağına girmez. */
export type TempoDuragi = { id: string; konum: Konum | null; dakika: number };

export type TempoEtiketi = 'rahat' | 'normal' | 'yogun';

export type TempoSonucu = {
  /** Σ süre + Σ yürüyüş + Σ taksi / gün uzunluğu. */
  doluluk: number;
  etiket: TempoEtiketi;
  durakSayisi: number;
  geziDk: number;
  /** Yalnız yürünen bacaklar (#33: 40 dk'yı aşan bacak araçla). */
  yuruyusDk: number;
  /** Araç bacakları (🚕); yoksa 0. */
  taksiDk: number;
  /** Yürüyüş/taksi süresinin en az biri kestirim mi (matris gelmedi)? */
  kestirim: boolean;
  /** "HH:MM" — gün başlangıcı. */
  baslangic: string;
  /** "HH:MM" — başlangıç + gezi + yürüyüş (gün bitişini aşabilir). */
  bitis: string;
  /** Rahat: kaç durak daha sığar (§5.3); diğerlerinde 0. */
  sigar: number;
  /** Yoğun: süresi en uzun durağın kimliği ve süresi; diğerlerinde null. */
  enUzun: { id: string; dakika: number } | null;
  /** §5.1 sırası (durak kimlikleri). */
  sira: string[];
};

/** #873 KK3: bilinen yol uzunluğundan (metre) yürüme süresi: ÷ 4,5 km/sa → saniye (dolambaç payı yok, yol zaten gerçek). */
export function yolYuruyusSn(m: number): number {
  return m / (4500 / 3600);
}

/** 3.5 KK5: kuş uçuşu × 1,3 dolambaç ÷ 4,5 km/sa → saniye. */
export function kestirimYuruyusSn(a: Konum, b: Konum): number {
  return yolYuruyusSn(mesafeM(a, b) * 1.3);
}

/** #33: bu süreyi aşan yürüyüş bacağı araçla (🚕) alınır. */
export const TAKSI_ESIGI_SN = 40 * 60;

/** #873 KK3: bilinen yol uzunluğundan (metre) araç süresi: ÷ 25 km/sa + 3 dk (bekleme/iniş-biniş). */
export function yolTaksiSn(m: number): number {
  return m / (25_000 / 3600) + 180;
}

/** Araç kestirimi: kuş uçuşu × 1,4 ÷ 25 km/sa + 3 dk (bekleme/iniş-biniş). */
export function kestirimTaksiSn(a: Konum, b: Konum): number {
  return yolTaksiSn(mesafeM(a, b) * 1.4);
}

/** #101 KK1: kullanıcının bacak için elle seçimi; yoksa otomatik (40 dk kuralı). v2: 'toplu'. */
export type BacakSecimi = 'yurume' | 'araba';

/** Bir bacağın gerçek/kestirim süreleri: yürüyüş (sıralama için) + araç (varsa) + elle seçim (#101). */
export type BacakSuresi = { yuruyusSn: number; taksiSn: number | null; kestirim: boolean; secim?: BacakSecimi | null };
export type BacakKaynagi = (a: Konum, b: Konum) => BacakSuresi;

/**
 * Bacak modu: elle seçim varsa o (#101 KK1); yoksa yürüyüş eşiği aşılırsa taksi. Taksi süresi yoksa kestirim.
 * Elle seçilen bacak otomatik değişmez; seçim çift bazlı saklandığından çift bozulunca `secim` gelmez → otomatik.
 */
export function bacakModu(a: Konum, b: Konum, bacak: BacakSuresi): { mod: 'yuruyus' | 'taksi'; sn: number; kestirim: boolean } {
  const taksi = () => (bacak.taksiSn !== null ? { mod: 'taksi' as const, sn: bacak.taksiSn, kestirim: bacak.kestirim } : { mod: 'taksi' as const, sn: kestirimTaksiSn(a, b), kestirim: true });
  if (bacak.secim === 'yurume') return { mod: 'yuruyus', sn: bacak.yuruyusSn, kestirim: bacak.kestirim };
  if (bacak.secim === 'araba') return taksi();
  if (bacak.yuruyusSn <= TAKSI_ESIGI_SN) return { mod: 'yuruyus', sn: bacak.yuruyusSn, kestirim: bacak.kestirim };
  return taksi();
}

export function saatDakika(hhmm: string): number {
  const [s, d] = hhmm.split(':').map(Number);
  return (s || 0) * 60 + (d || 0);
}

export function dakikaSaat(dk: number): string {
  const m = ((Math.round(dk) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function tempoEtiketi(doluluk: number): TempoEtiketi {
  if (doluluk < 0.6) return 'rahat';
  if (doluluk <= 0.85) return 'normal';
  return 'yogun';
}

/**
 * Günün temposu. `bacak` verilmezse kestirim kullanılır (3.5); 3.7 ile aynı matrisi alır (#33).
 * Yürüyüş otel→ilk ve son→otel bacaklarını içerir; otel yoksa ilk duraktan son durağa (T5).
 * `sira` verilirse (elle sıralanmış gün) o sıra kullanılır; yoksa §5.1 (NN + 2-opt) yürüyüş süresiyle.
 * 40 dk'yı aşan bacaklar araç sayılır: `taksiDk` ayrı toplanır, doluluğa dahildir.
 */
export function tempoHesapla(secenek: {
  duraklar: TempoDuragi[];
  /** Günün başlangıç noktası (otel); null = ilk duraktan başla. */
  otel: Konum | null;
  /** #56 günün bitiş noktası; verilmezse başlangıca dönüş (otel varsa). null = son durakta bit. */
  bitisOtel?: Konum | null;
  baslangic: string;
  bitis: string;
  /** Eski imza (testler, kestirim): yalnız yürüyüş saniyesi. */
  yuruyusSn?: (a: Konum, b: Konum) => number;
  /** Gerçek matris: yürüyüş + (varsa) araç süresi; kestirim bayrağıyla. */
  bacak?: BacakKaynagi;
  sira?: string[];
}): TempoSonucu {
  const { duraklar, otel } = secenek;
  const bitisOtel = secenek.bitisOtel === undefined ? otel : secenek.bitisOtel;
  // #56: bitiş başlangıçla aynı konumdaysa dönüş (-1), farklıysa taşınma (-2), yoksa son durak.
  const bitis: Bitis = !bitisOtel ? 'yok' : otel && bitisOtel.lat === otel.lat && bitisOtel.lng === otel.lng ? 'ayni' : 'ayri';
  const bacak: BacakKaynagi =
    secenek.bacak ??
    (secenek.yuruyusSn
      ? (a, b) => ({ yuruyusSn: secenek.yuruyusSn!(a, b), taksiSn: null, kestirim: false })
      : (a, b) => ({ yuruyusSn: kestirimYuruyusSn(a, b), taksiSn: null, kestirim: true }));
  const konum = (i: number): Konum | null => (i === -2 ? bitisOtel! : i < 0 ? otel! : duraklar[i].konum);
  const mesafe = (a: number, b: number) => {
    const ka = konum(a);
    const kb = konum(b);
    return ka && kb ? bacak(ka, kb).yuruyusSn : 0;
  };
  const verilen = secenek.sira?.map((id) => duraklar.findIndex((d) => d.id === id)).filter((i) => i >= 0);
  const siraIdx = verilen && verilen.length === duraklar.length ? verilen : varsayilanSira(duraklar.length, mesafe, !!otel, bitis);
  let yuruyusSn = 0;
  let taksiSn = 0;
  let kestirim = false;
  if (duraklar.length > 0) {
    // #318: koordinatsız durak yolda atlanır; bacak önceki ve sonraki konumlu nokta arasında.
    const yol = [...(otel ? [-1] : []), ...siraIdx, ...(bitis === 'yok' ? [] : [bitis === 'ayri' ? -2 : -1])]
      .map(konum)
      .filter((k): k is Konum => k !== null);
    for (let i = 1; i < yol.length; i++) {
      const a = yol[i - 1];
      const b = yol[i];
      const m = bacakModu(a, b, bacak(a, b));
      if (m.mod === 'taksi') taksiSn += m.sn;
      else yuruyusSn += m.sn;
      if (m.kestirim) kestirim = true;
    }
  }
  const yuruyusDk = Math.round(yuruyusSn / 60);
  const taksiDk = Math.round(taksiSn / 60);
  const geziDk = duraklar.reduce((t, d) => t + d.dakika, 0);
  const gunDk = Math.max(1, saatDakika(secenek.bitis) - saatDakika(secenek.baslangic));
  const doluluk = (geziDk + yuruyusDk + taksiDk) / gunDk;
  const etiket = tempoEtiketi(doluluk);
  const kalanDk = Math.max(0, gunDk - geziDk - yuruyusDk - taksiDk);
  const enUzun = duraklar.reduce<TempoDuragi | null>((e, d) => (!e || d.dakika > e.dakika ? d : e), null);
  return {
    doluluk,
    etiket,
    durakSayisi: duraklar.length,
    geziDk,
    yuruyusDk,
    taksiDk,
    kestirim,
    baslangic: secenek.baslangic,
    bitis: dakikaSaat(saatDakika(secenek.baslangic) + geziDk + yuruyusDk + taksiDk),
    sigar: etiket === 'rahat' ? Math.floor(kalanDk / 75) : 0,
    enUzun: etiket === 'yogun' && enUzun ? { id: enUzun.id, dakika: enUzun.dakika } : null,
    sira: siraIdx.map((i) => duraklar[i].id),
  };
}

/** 3.5 KK6: boştaki bir mekana en yakın gün (o günün duraklarının/otelin en yakını). Gün boşsa aday değil. */
export function enYakinGun(konum: Konum, gunler: { id: string; duraklar: Konum[] }[]): string | null {
  let enIyi: string | null = null;
  let enKisa = Infinity;
  for (const g of gunler) {
    for (const d of g.duraklar) {
      const m = mesafeM(konum, d);
      if (m < enKisa) {
        enKisa = m;
        enIyi = g.id;
      }
    }
  }
  return enIyi;
}
