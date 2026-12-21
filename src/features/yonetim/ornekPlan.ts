// #1574 B4 (kanvas UX önerileri r56 `BO_v53_IlgiAlanlari`, not `nBO53`): BO › İl çalışma alanı › İlgi alanları — "Bu seçimle
// örnek plan (3 gün)". Ece ilgi alanını açıp kapatınca ya da yer eşlemesini değiştirince plan anında yeniden hesaplanır; ağ
// isteği ve Google çağrısı yok, yalnız BO'da zaten yüklü il verisi. Bu, gezi yaratıcının (#1570) yerini tutmaz: yalnız
// ilgi alanı eşlemesinin plana ne soktuğunu gösteren kararlı bir önizlemedir. Yaratıcı gelince aynı kutu onu çağırır.
import { aramaMetni, type YerDurumu } from './ilCalisma';

export type Oncelik = 'mutlaka' | 'tercihen' | 'yer_kalirsa';
export const ONCELIKLER: readonly Oncelik[] = ['mutlaka', 'tercihen', 'yer_kalirsa'];

export type IlgiEslemesi = { oneri_id: string; oncelik: Oncelik; sira: number };
export type IlgiAlaniEslemeli = {
  id: string;
  sira: number;
  ad: string;
  aciklama: string | null;
  acik: boolean;
  durum: 'bekliyor' | 'onayli';
  yerler: IlgiEslemesi[];
};
export type PlanYeri = { id: string; ad: string; ilce: string | null; merkeze_km: number | null; durum: YerDurumu };

export type OrnekGun = { yerler: { id: string; ad: string }[] };
export type OrnekPlan = { gunler: OrnekGun[]; sigmayan: number };

/** Gün başına en çok durak (gezi editörünün "dolu gün"ü; yemek dahil). */
export const GUN_KAPASITESI = 5;
export const ORNEK_GUN = 3;

/** Plana girebilen yer: öneri ya da aday (uygulamanın `il_ilgi_alanlari_oku` süzgeciyle aynı). */
export const plandaKullanilir = (d: YerDurumu) => d === 'oneri' || d === 'aday';

/** Bir ilgi alanının plana girebilen yerleri, eşleme sırasıyla. */
export function ilgiYerleri(alan: IlgiAlaniEslemeli, yerler: ReadonlyMap<string, PlanYeri>): (IlgiEslemesi & { yer: PlanYeri })[] {
  return [...alan.yerler]
    .sort((a, b) => a.sira - b.sira)
    .flatMap((e) => {
      const yer = yerler.get(e.oneri_id);
      return yer && plandaKullanilir(yer.durum) ? [{ ...e, yer }] : [];
    });
}

/** İlçesi yazılmamış yer il merkezinde sayılır: boş ilçe ve "Merkez" aynı anahtar; büyük/küçük harf ayrılmaz. */
const ilceAnahtari = (y: PlanYeri) => {
  const k = aramaMetni(y.ilce ?? '');
  return k === 'merkez' ? '' : k;
};

/** Kur Soru 1'de en az bu kadar yeri olan alan görünür (uygulamanın istemci süzgeci, `il_ilgi_alanlari_oku` yorumu). */
export const SORU1_EN_AZ_YER = 2;

/** Alanın Soru 1 hali: görünür ya da neden görünmediği (kapalı, onay bekliyor, yeri az). */
export type Soru1Hali = 'gorunur' | 'kapali' | 'bekliyor' | 'az_yer';
export function soru1Hali(a: IlgiAlaniEslemeli, yerler: ReadonlyMap<string, PlanYeri>): Soru1Hali {
  if (!a.acik) return 'kapali';
  if (a.durum !== 'onayli') return 'bekliyor';
  return ilgiYerleri(a, yerler).length < SORU1_EN_AZ_YER ? 'az_yer' : 'gorunur';
}

/** Uygulamada Soru 1'de görünen alanlar, sırayla: açık, onaylı ve en az iki öneri/aday yeri olan. */
export function soru1Alanlari(alanlar: readonly IlgiAlaniEslemeli[], yerler: ReadonlyMap<string, PlanYeri>): IlgiAlaniEslemeli[] {
  return [...alanlar].filter((a) => soru1Hali(a, yerler) === 'gorunur').sort((a, b) => a.sira - b.sira);
}

/**
 * Soru 1'de görünen ilgi alanlarının (`soru1Alanlari`) yerlerinden `gun` günlük örnek plan. Plan kuralları (ör. ilçe
 * kümeleri, mevsim kapanışı) burada uygulanmaz: biçimlerini gezi yaratıcı (#1570) tanımlar; bu yalnız eşleme önizlemesidir.
 * 1. Yerler öncelikle sıralanır: Mutlaka → Tercihen → Yer kalırsa; aynı öncelikte Soru 1 sırası, sonra eşleme sırası. Bir yer
 *    birden çok alanda varsa en yüksek önceliği geçerli.
 * 2. Günler ilçeye göre kurulur (yakın yerler aynı güne, #1059): yerin ilçesinin günü varsa ve doluysa değilse oraya; yoksa boş
 *    gün açılır. Boş gün kalmadıysa yalnız Mutlaka yer en az dolu güne girer; Tercihen ve Yer kalırsa girmez (sığmayan).
 * 3. Gün içi sıra merkeze uzaklığa göre (bilinmeyen sonda).
 * Kararlı: aynı girdi hep aynı planı verir.
 */
export function ornekPlan(alanlar: readonly IlgiAlaniEslemeli[], yerListesi: readonly PlanYeri[], gun = ORNEK_GUN): OrnekPlan {
  const yerler = new Map(yerListesi.map((y) => [y.id, y] as const));
  const acik = soru1Alanlari(alanlar, yerler);
  const en = new Map<string, { yer: PlanYeri; oncelik: number; alan: number; sira: number }>();
  acik.forEach((a, ai) => {
    for (const e of ilgiYerleri(a, yerler)) {
      const o = ONCELIKLER.indexOf(e.oncelik);
      const var_ = en.get(e.oneri_id);
      if (!var_ || o < var_.oncelik) en.set(e.oneri_id, { yer: e.yer, oncelik: o, alan: ai, sira: e.sira });
    }
  });
  const sirali = [...en.values()].sort((a, b) => a.oncelik - b.oncelik || a.alan - b.alan || a.sira - b.sira);

  const gunler: { ilce: string[]; yerler: PlanYeri[] }[] = Array.from({ length: gun }, () => ({ ilce: [], yerler: [] }));
  let sigmayan = 0;
  for (const { yer, oncelik } of sirali) {
    const ilce = ilceAnahtari(yer);
    const hedef =
      gunler.find((g) => g.ilce.includes(ilce) && g.yerler.length < GUN_KAPASITESI) ??
      gunler.find((g) => g.yerler.length === 0) ??
      (oncelik === 0 ? [...gunler].sort((a, b) => a.yerler.length - b.yerler.length)[0] : undefined);
    if (!hedef || (oncelik !== 0 && hedef.yerler.length >= GUN_KAPASITESI)) {
      sigmayan++;
      continue;
    }
    if (!hedef.ilce.includes(ilce)) hedef.ilce.push(ilce);
    hedef.yerler.push(yer);
  }

  return {
    gunler: gunler
      .filter((g) => g.yerler.length)
      .map((g) => ({
        yerler: [...g.yerler]
          .sort((a, b) => (a.merkeze_km ?? Number.POSITIVE_INFINITY) - (b.merkeze_km ?? Number.POSITIVE_INFINITY))
          .map((y) => ({ id: y.id, ad: y.ad })),
      })),
    sigmayan,
  };
}

/** Soru 1'deki sıra: görünen alanlar arasında 1'den; görünmeyen alan için null. */
export function soruSirasi(alanlar: readonly IlgiAlaniEslemeli[], yerler: ReadonlyMap<string, PlanYeri>, id: string): number | null {
  const i = soru1Alanlari(alanlar, yerler).findIndex((a) => a.id === id);
  return i < 0 ? null : i + 1;
}
