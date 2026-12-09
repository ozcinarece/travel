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

/** Araç kestirimi: kuş uçuşu × 1,4 ÷ 25 km/sa + 3 dk. #1267: yalnız hazır gezi içeriğinin bacakları (`features/icerik/gezi.ts`); gün programı ve gezi modu `kestirimAracSn`. */
export function kestirimTaksiSn(a: Konum, b: Konum): number {
  return yolTaksiSn(mesafeM(a, b) * 1.4);
}

/** #1254: gün programındaki araç tahmininde şehir içi sayılan yol uzunluğu (metre); bu kadarı ÷ 25 km/sa, kalanı ÷ 60 km/sa. */
export const SEHIR_ICI_YOL_M = 5_000;
const SEHIR_DISI_KMSA = 60;

/**
 * #1267: bilinen yol uzunluğundan (metre) araç süresi — ilk 5 km ÷ 25 km/sa, kalanı ÷ 60 km/sa + 3 dk. `kestirimAracSn`in yolu;
 * gezi modunda konumdan durağa önbellekteki yolun uzunluğu bilindiğinde de aynı hız (`geziKarti.ts`).
 */
export function yolAracSn(m: number): number {
  const ici = Math.min(m, SEHIR_ICI_YOL_M);
  const disi = Math.max(0, m - SEHIR_ICI_YOL_M);
  return ici / (25_000 / 3600) + disi / ((SEHIR_DISI_KMSA * 1000) / 3600) + 180;
}

/**
 * #1254: gün programında (Plan gün kartı, gün ekranının saatleri, bacak hapı ve seçicisi) gerçek araç süresi gelmeden kullanılan
 * yedek: kuş uçuşu × 1,4 yol; ilk 5 km ÷ 25 km/sa, kalanı ÷ 60 km/sa + 3 dk. `kestirimTaksiSn` yolun tamamını şehir içi hızla
 * sayıyor; şehir dışı günde (Bolu: Gölcük, Abant) gün iki katı uzun görünüyordu (Plan "9 / 8 sa", gün ekranı 16:11 → gerçek
 * yol gelince 13:31). Şehir içi (≤ 5 km yol) bacakta ikisi aynı. #1267 KK1: "Planı kur"un gün bölüşümü (`planliDk`, `bacakDk`),
 * Güne yerleştir ve gezi modunun kalan yol süreleri de bu tahmini kullanır (tek araç tahmini).
 */
export function kestirimAracSn(a: Konum, b: Konum): number {
  return yolAracSn(mesafeM(a, b) * 1.4);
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
  const taksi = () => (bacak.taksiSn !== null ? { mod: 'taksi' as const, sn: bacak.taksiSn, kestirim: bacak.kestirim } : { mod: 'taksi' as const, sn: kestirimAracSn(a, b), kestirim: true });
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
  // #1267 KK4: gece yarısını aşan gün penceresi (23:00 – 01:00) dakika üzerinden: bitiş başlangıçtan önceyse ertesi gün.
  const pencere = saatDakika(secenek.bitis) - saatDakika(secenek.baslangic);
  const gunDk = Math.max(1, pencere < 0 ? pencere + 1440 : pencere);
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

/** #903 KK2: planlı süresi bunu geçen gün önerilmez (~7 saat). */
export const DOLU_GUN_DK = 7 * 60;
/** #903 KK2: yer mevcut günlerin hepsine bundan uzaksa boş gün önerilir. */
export const UZAK_GUN_M = 15_000;
/** #903 KK2: boş gün varken dolu gün yalnız bu mesafenin altındaysa önerilir. */
export const BOS_GUN_VARKEN_M = 3_000;

/** #1059 KK1: yürüme mesafesi — kuş uçuşu bu kadar ya da azsa iki yer "dip dibe" sayılır (aynı güne düşer). */
export const YAKIN_ESIGI_M = 800;
/** #1059 KK1: ya da yürüyüş tahmini (`kestirimYuruyusSn`) bu kadar dakika ya da azsa. */
export const YAKIN_ESIGI_DK = 10;

/**
 * #1059 KK1: iki yer yürüme mesafesinde mi (≤ 800 m kuş uçuşu ya da ≤ 10 dk yürüyüş tahmini). İstek yok (haversine).
 * Not: yürüyüş tahmini kuş uçuşu × 1,3 ÷ 4,5 km/sa olduğundan 10 dk ≈ 577 m kuş uçuşuna denk gelir; yani bugünkü
 * hızlarla ≤ 10 dk koşulu 800 m'nin içinde kalır ve pratikte belirleyici olan 800 m'dir (hız değişirse koşul anlam kazanır).
 */
export function yakinMi(a: Konum, b: Konum): boolean {
  return mesafeM(a, b) <= YAKIN_ESIGI_M || kestirimYuruyusSn(a, b) <= YAKIN_ESIGI_DK * 60;
}

/**
 * #903 KK2: öneri için gün — konumlu durakların konumları, (konumsuzlar dahil) gerçek durak sayısı ve planlı süresi
 * (dk; `planliDk`).
 */
export type OneriGunu = { id: string; index: number; duraklar: Konum[]; durakSayisi: number; planliDk: number };

/**
 * #903 KK2 · KK3: günün planlı süresi (dk) — tek ortak hesap ("Hangi güne?" rozeti, güne yerleştir bildirimi, Planı kur).
 * Durak süreleri + ardışık konumlu duraklar arası kuş uçuşu kestirim (yürüyüş; 40 dk'yı aşan bacak araç, #1267 KK1 `kestirimAracSn`). Konumsuz durağın
 * yalnız süresi sayılır. Otel bacakları ve açılış boşlukları sayılmaz.
 */
export function planliDk(duraklar: { dakika: number; konum: Konum | null }[]): number {
  let dk = 0;
  let onceki: Konum | null = null;
  for (const d of duraklar) {
    dk += d.dakika;
    if (!d.konum) continue;
    if (onceki) {
      const yuru = kestirimYuruyusSn(onceki, d.konum);
      dk += (yuru <= TAKSI_ESIGI_SN ? yuru : kestirimAracSn(onceki, d.konum)) / 60;
    }
    onceki = d.konum;
  }
  return dk;
}

/**
 * #903 KK2: puan (küçük = iyi) — yakınlık (en yakın durağa km) + doluluk (planlı saat). 1 saatlik yük ≈ 1 km uzaklık.
 * Konumsuz yerde yakınlık yok (yalnız doluluk).
 */
export function gunPuani(konum: Konum | null, g: OneriGunu): number {
  const m = konum && g.duraklar.length ? Math.min(...g.duraklar.map((d) => mesafeM(konum, d))) : 0;
  return m / 1000 + g.planliDk / 60;
}

/**
 * #903 KK2 (`tempo.enYakinGun`un yerine): dengeli gün önerisi. Kurallar: planlı süresi `DOLU_GUN_DK`'yı geçen gün önerilmez;
 * yer durağı olan günlerin hepsine `UZAK_GUN_M`'den uzaksa ilk boş gün; boş gün varken durağı olan gün yalnız en yakın durağı
 * `BOS_GUN_VARKEN_M`'den yakınsa (yoksa ilk boş gün); kalan adaylardan `gunPuani` en küçük olan (eşitlikte erken gün).
 * #1059 KK1: bunlardan önce, yerin yürüme mesafesinde (`yakinMi`) durağı olan aday gün varsa öneri onlardan biridir.
 * Uygun gün yoksa null.
 */
export function dengeliGun(konum: Konum | null, gunler: OneriGunu[]): string | null {
  const adaylar = [...gunler].sort((a, b) => a.index - b.index).filter((g) => g.planliDk <= DOLU_GUN_DK);
  // Boş gün gerçek durak sayısıyla: yalnız konumsuz durakları olan gün boş sayılmaz (yakınlığı bilinmez, uzak sayılır).
  const bos = adaylar.filter((g) => g.durakSayisi === 0);
  const dolu = adaylar.filter((g) => g.durakSayisi > 0);
  const enYakin = (g: OneriGunu) => (konum && g.duraklar.length ? Math.min(...g.duraklar.map((d) => mesafeM(konum, d))) : Infinity);
  const enIyi = (liste: OneriGunu[]) => liste.reduce<OneriGunu | null>((e, g) => (!e || gunPuani(konum, g) < gunPuani(konum, e) ? g : e), null)?.id ?? null;
  // #1059 KK1: yer, bir günün durağına yürüme mesafesindeyse (`yakinMi`) o gün(ler)den biri önerilir; dip dibe iki yer
  // farklı günlere düşmez. Planlı süresi ~7 saati geçen gün zaten aday değil (kapasite).
  const dipDibe = konum ? dolu.filter((g) => g.duraklar.some((d) => yakinMi(konum, d))) : [];
  if (dipDibe.length) return enIyi(dipDibe);
  if (bos.length === 0) return enIyi(dolu);
  if (dolu.length === 0 || dolu.every((g) => enYakin(g) > UZAK_GUN_M)) return bos[0].id;
  const yakin = dolu.filter((g) => enYakin(g) < BOS_GUN_VARKEN_M);
  return yakin.length ? enIyi(yakin) : bos[0].id;
}

/** Gösterimde bir günün saati (Plan sekmesinin gün kartı, sihirbaz alt çubuğu #1049). `features/plan/genelBakis` yeniden dışa aktarır. */
export const GUN_KAPASITE_SA = 8;
