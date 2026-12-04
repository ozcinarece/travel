// #1071: otomatik planın kapalılık yüzünden başka güne aldığı yerde "neden bu gün" satırı.
// Gerekçe (`PlanSonucu.gerekceler`) "Planı kur" anında hesaplanır ve yalnız bu cihazın belleğinde tutulur (DB'ye yazılmaz;
// açılış saatleri de yalnız bellekte, PRD §7). Kayıt durağın konduğu günü ve o günün durak dizisini ("imza") taşır:
// KK3 — durak elle başka güne taşınırsa ya da gün düzenlenirse (durak eklenir, çıkarılır, sırası değişir) satır kaybolur.
import { useSyncExternalStore } from 'react';

import type { PlanGerekcesi, PlanSonucu } from '@/features/sihirbaz/planKur';

type Kayit = { gerekce: PlanGerekcesi; gunId: string; imza: string };
type GunDuragi = { day_id: string; place_ref: string; order_key: string };

/** seyahat → mekan (places.id) → kayıt */
const depo = new Map<string, Map<string, Kayit>>();
const dinleyiciler = new Set<() => void>();
let surum = 0;

function haberVer() {
  surum++;
  for (const d of dinleyiciler) d();
}

/** Günün durak dizisi (sıra anahtarına göre mekan kimlikleri). Ekleme, çıkarma ya da sıra değişince değişir. */
export function gunImzasi(gunDuraklari: { place_ref: string; order_key: string }[]): string {
  return [...gunDuraklari]
    .sort((a, b) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0))
    .map((d) => d.place_ref)
    .join('|');
}

/**
 * "Planı kur" yazdıktan sonra: her gerekçeli yer için konduğu gün ve günün yeni imzası saklanır. `duraklar` yazılan
 * satırlar dahil o anki durak listesi. Planın dokunduğu günlerdeki eski kayıtlar düşer (gün değişti).
 */
export function gerekceleriKaydet(seyahatId: string, plan: Pick<PlanSonucu, 'gunler' | 'gerekceler'>, duraklar: GunDuragi[]): void {
  const dokunulan = new Set(plan.gunler.filter((g) => g.mekanlar.length > 0).map((g) => g.gunId));
  const onceki = depo.get(seyahatId);
  const yeni = new Map<string, Kayit>();
  if (onceki) for (const [id, k] of onceki) if (!dokunulan.has(k.gunId)) yeni.set(id, k);
  for (const g of plan.gunler) {
    const imza = gunImzasi(duraklar.filter((d) => d.day_id === g.gunId));
    for (const m of g.mekanlar) {
      const gerekce = plan.gerekceler.get(m.id);
      if (gerekce) yeni.set(m.id, { gerekce, gunId: g.gunId, imza });
    }
  }
  if (yeni.size === 0 && !onceki) return;
  if (yeni.size === 0) depo.delete(seyahatId);
  else depo.set(seyahatId, yeni);
  haberVer();
}

/**
 * Yerin bu gündeki gerekçesi: yalnız yer hâlâ planın koyduğu günde ve gün planın bıraktığı gibiyse. Değilse null
 * (KK3: elle taşındı ya da gün düzenlendi). `gunDuraklari` günün şu anki durakları.
 */
export function nedenBuGun(seyahatId: string, mekanId: string, gunId: string, gunDuraklari: { place_ref: string; order_key: string }[]): PlanGerekcesi | null {
  const k = depo.get(seyahatId)?.get(mekanId);
  if (!k || k.gunId !== gunId) return null;
  return k.imza === gunImzasi(gunDuraklari) ? k.gerekce : null;
}

/**
 * T7'nin otomatik sıra yazımı (elle sıralanmamış günde gerçek yürüyüşle) kullanıcı düzenlemesi değildir: gün planın
 * bıraktığı gibiyse kayıtların imzası yeni sıraya taşınır, satır kalır. `onceki` yazımdan önceki, `yeni` sonraki durak dizisi.
 */
export function otomatikSirayiIsle(
  seyahatId: string,
  gunId: string,
  onceki: { place_ref: string; order_key: string }[],
  yeni: { place_ref: string; order_key: string }[],
): void {
  const kayitlar = depo.get(seyahatId);
  if (!kayitlar) return;
  const eski = gunImzasi(onceki);
  const imza = gunImzasi(yeni);
  let degisti = false;
  for (const [id, k] of kayitlar) {
    if (k.gunId === gunId && k.imza === eski && eski !== imza) {
      kayitlar.set(id, { ...k, imza });
      degisti = true;
    }
  }
  if (degisti) haberVer();
}

/**
 * #1184 KK4: otomatik sıra yazımı — `yaz` başarıyla bitince imza yeni sıraya taşınır. Yazım hata verirse imza eski kalır
 * (DB'deki sıra değişmedi, satır düşmez) ve hata çağırana geri atılır.
 */
export async function otomatikSiraYaz(
  yaz: () => Promise<unknown>,
  seyahatId: string,
  gunId: string,
  onceki: { place_ref: string; order_key: string }[],
  yeni: { place_ref: string; order_key: string }[],
): Promise<void> {
  await yaz();
  otomatikSirayiIsle(seyahatId, gunId, onceki, yeni);
}

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => {
    dinleyiciler.delete(d);
  };
}

/** Kayıt değişince yeniden çizmek için sürüm (değeri `nedenBuGun` okur). */
export function useNedenBuGunSurumu(): number {
  return useSyncExternalStore(abone, () => surum, () => surum);
}

/** Testler için. */
export function nedenBuGunTemizle(): void {
  depo.clear();
  haberVer();
}
