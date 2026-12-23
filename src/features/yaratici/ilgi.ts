// #1570 Gezi yaratıcı · ilgi alanı seçiminden yerin önemi. Kullanıcı "{İl}'de neler görmek istersin?" sorusunda ilgi
// alanlarını seçer (#1573 Soru 1); her alanın yerleri ve önemleri il çalışma alanındaki eşlemeden gelir (#1574:
// Mutlaka / Tercihen / Yer kalırsa). Saf.
import type { Oncelik } from './tipler';

/** Eşlemedeki önem (`il_ilgi_alani_yerleri.oncelik`). */
export type EslemeOnceligi = 'mutlaka' | 'tercihen' | 'yer_kalirsa';
/** `il_ilgi_alanlari_oku` satırının motorun okuduğu kısmı (Kur'un `IlgiAlani` tipi buna uyar). */
export type IlgiEslemesi = { id: string; yerler: readonly { oneri_id: string; oncelik: EslemeOnceligi }[] };
/** İlgi alanından gelen önem (`secili` yalnız kullanıcının tek tek seçtiği yerdir). */
export type IlgiOnceligi = Exclude<Oncelik, 'secili'>;

const KARSILIK: Record<EslemeOnceligi, IlgiOnceligi> = { mutlaka: 'mutlaka', tercihen: 'tercihen', yer_kalirsa: 'kalirsa' };
const SIRA: readonly IlgiOnceligi[] = ['mutlaka', 'tercihen', 'kalirsa'];

/**
 * Seçilen ilgi alanlarına göre yerlerin önemi (yer kimliği → önem). Yalnız seçilen alanların yerleri döner: seçilmeyen
 * alanın yeri aday değildir. Birden çok seçili alanda geçen yer en yüksek önemini alır. Seçim yoksa bütün alanlar seçili
 * sayılır (Kur'daki örnek gün kutusuyla aynı).
 */
export function ilgiOnceligi(alanlar: readonly IlgiEslemesi[], secilen: readonly string[]): Map<string, IlgiOnceligi> {
  const kaynak = secilen.length > 0 ? alanlar.filter((a) => secilen.includes(a.id)) : alanlar;
  const sonuc = new Map<string, IlgiOnceligi>();
  for (const a of kaynak) {
    for (const y of a.yerler) {
      const yeni = KARSILIK[y.oncelik];
      const eski = sonuc.get(y.oneri_id);
      if (!eski || SIRA.indexOf(yeni) < SIRA.indexOf(eski)) sonuc.set(y.oneri_id, yeni);
    }
  }
  return sonuc;
}
