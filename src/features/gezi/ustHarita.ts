// #308 KK1 (kanvas `Sayfa_v7_Seyahat_*`): seyahat sayfasının üstündeki 260 pt haritanın pinleri ve çizgileri. Saf hesap; Google'a
// istek yok. Gezi modunda bugünün yürüme çizgisi çağırandan gelir (`programCizgileri`, önbellekteki `walk_cache`); plan
// modunda her günün durakları gün renginde, aralarında kuş uçuşu çizgi (rota tonu).
import { genelBakisCizgisi } from '@/components/harita/cekirdek/cizgiler';
import { gunDuragiPini, konumPini, oneriPini, otelPini } from '@/components/harita/cekirdek/pinler';
import { GUN_SIGDIRMA_UST } from '@/components/harita/geo';
import type { HaritaCizgisi, HaritaPini, Konum } from '@/components/harita/tipler';
import { konumu } from '@/lib/konum';
import type { Durak, Gun, Mekan } from '@/lib/tipler';

import { geziKadraji } from './yakinda';

export type UstHaritaHali = 'plan' | 'gezi' | 'bos';

/** Haritanın üstündeki geri / Paylaş / ⋯ düğmeleri: 40 pt daire, güvenli alanın (en az 12) 8 pt altında (kanvas: üstten 52 pt = 44 + 8, 40 pt daire). */
export const UST_DUGME_BOY = 40;
export const ustDugmeUstu = (ust: number) => Math.max(ust, 12) + 8;

/**
 * #1373: kadrajın üst payı — düğme satırının alt kenarı + Plan gün haritasıyla aynı üst pay (`GUN_SIGDIRMA_UST`: durak pininin
 * konumun üstüne taşan kısmı + 4 pt, tek kaynak). En üstteki durak (numarası dahil) Paylaş ve ⋯ düğmelerinin altında kalmaz
 * (eskisi `ust + 56`; web'de pin merkezi düğmelerin içine düşüyordu).
 */
export function ustHaritaUstPayi(ust: number): number {
  return ustDugmeUstu(ust) + UST_DUGME_BOY + GUN_SIGDIRMA_UST;
}

const sirayla = (a: Durak, b: Durak) => (a.order_key < b.order_key ? -1 : a.order_key > b.order_key ? 1 : 0);

function gununPinleri(g: Gun, duraklar: Durak[], mekanIle: Map<string, Mekan>): { pinler: HaritaPini[]; noktalar: Konum[] } {
  const pinler: HaritaPini[] = [];
  const noktalar: Konum[] = [];
  duraklar
    .filter((d) => d.day_id === g.id && !d.skipped)
    .sort(sirayla)
    .forEach((d, i) => {
      const k = konumu(mekanIle.get(d.place_ref));
      if (!k) return;
      noktalar.push(k);
      pinler.push(gunDuragiPini({ id: `durak:${d.id}`, konum: k, gunNo: g.index, sira: i + 1, tamam: !!d.completed_at }));
    });
  return { pinler, noktalar };
}

export function ustHaritaVerisi(p: {
  hal: UstHaritaHali;
  gunler: Gun[];
  duraklar: Durak[];
  mekanlar: Mekan[];
  bugunGunId: string | null;
  konum: Konum | null;
  otel: Konum | null;
  /** Öneri pinleri (beyaz, lacivert kenarlı): boş gün ve #532 "Yakında, bugüne ekle". */
  oneriler: { id: string; konum: Konum }[];
  /** Gezi modunda bugünün yürüme çizgileri (önbellekten). */
  bugunCizgileri: HaritaCizgisi[];
}): { pinler: HaritaPini[]; cizgiler: HaritaCizgisi[]; /** #532 KK1: kadraja sığdırılacak noktalar; boşsa şehir merkezi. */ sigdir: Konum[] } {
  const mekanIle = new Map(p.mekanlar.map((m) => [m.id, m]));
  const pinler: HaritaPini[] = [];
  const cizgiler: HaritaCizgisi[] = [];
  if (p.hal === 'plan') {
    for (const g of [...p.gunler].sort((a, b) => a.index - b.index)) {
      const gun = gununPinleri(g, p.duraklar, mekanIle);
      pinler.push(...gun.pinler);
      // #674 KK7: Plan genel bakışıyla aynı kuş uçuşu çizgi: 4 dp, tek katman, gölgesiz (`genel`, kanvas `Plan_v13_Genel`).
      if (gun.noktalar.length > 1) cizgiler.push(genelBakisCizgisi(`ust:${g.id}`, g.index, gun.noktalar));
    }
  } else if (p.hal === 'gezi') {
    const bugun = p.gunler.find((g) => g.id === p.bugunGunId);
    if (bugun) pinler.push(...gununPinleri(bugun, p.duraklar, mekanIle).pinler);
    for (const o of p.oneriler) pinler.push(oneriPini(`ust:oneri:${o.id}`, o.konum));
    cizgiler.push(...p.bugunCizgileri);
  } else {
    if (p.otel) pinler.push(otelPini('ust:otel', p.otel));
    for (const o of p.oneriler) pinler.push(oneriPini(`ust:oneri:${o.id}`, o.konum));
  }
  // KK1: konum izni yoksa konum noktası çizilmez (çağıran null verir).
  if (p.konum && p.hal !== 'plan') pinler.push(konumPini('ust:konum', p.konum));
  // #532 KK1: plan modu değişmez (bütün pinler); gezi ve boş günde kadraj bugüne odaklanır, uzaktaki konum kadrajı bozmaz.
  const sigdir =
    p.hal === 'plan'
      ? pinler.map((x) => x.konum)
      : geziKadraji({
          duraklar: pinler.filter((x) => x.tur === 'durak').map((x) => x.konum),
          oneriler: p.oneriler.map((o) => o.konum),
          otel: p.hal === 'bos' ? p.otel : null,
          konum: p.konum,
        });
  return { pinler, cizgiler, sigdir };
}
