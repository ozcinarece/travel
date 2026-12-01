// #907 KK3: tek harita çekirdeğinin rota çizgisi kuralı. Bütün ekranlar gün çizgisini buradan kurar (#904 / #923 kuralı):
// - yürüme bacağı gerçek yürüme yolu (`polyline`) — düz çizgi, rota tonu;
// - araba bacağı araba yolu (`drive_polyline`) — kesik, rota tonu, 4,5 dp (docs/05 §3, #136);
// - bacağın yolu yoksa kuş uçuşu ve `tahmini` (ekran "yaklaşık" / gün notunu bundan çıkarır, #904 KK3);
// - rota hiç gelmediyse yürüme bacağı kuş uçuşu ince kesik, gün renginde (docs/05 §3 "Rota gelene kadar"); araba bacağı yine
//   araba çizgisi (#311 KK3: araç bacağı yürüyüş tahminine düşmez).
// Görünüm `Harita.native` / `Harita.web`'de (`HaritaCizgisi` bayrakları). Saf hesap; yeni Routes isteği yok.
import { polylineCoz } from '@/lib/polyline';
import { gunRengi, renk, rotaRengi } from '@/theme';

import { mesafeM } from '../geo';
import type { HaritaCizgisi, Konum } from '../tipler';

/**
 * #61 §5: Google yolu en yakın yola "oturtur" — pin yoldan uzaktaysa polyline pine değmez, dolambaçlıysa (yakın iki
 * POI arasında blok turu) pinlerden kopuk bir çizgi kalır. Çizgi uçlara düz parçayla bağlanır; yol kuş uçuşunun
 * 3 katı ya da kuş uçuşu + 100 m'den (hangisi büyükse) uzunsa, ya da uçları pinlerden 120 m'den uzaksa düz çizgi kullanılır.
 * #88 KK2: kısa bacakta (50 m) eski "3 kat + 150 m" kuralı 300 m'lik dolambaca izin veriyordu; şimdi 150 m.
 */
export const SAPMA_ORANI = 3;
export const SAPMA_PAYI_M = 100;
export const UC_PAYI_M = 120;
export function rotaNoktalari(polyline: string, a: Konum, z: Konum): Konum[] {
  const yol = polylineCoz(polyline).filter((n) => Number.isFinite(n.lat) && Number.isFinite(n.lng));
  if (yol.length < 2) return [a, z];
  let uzunluk = 0;
  for (let i = 1; i < yol.length; i++) uzunluk += mesafeM(yol[i - 1], yol[i]);
  const kus = mesafeM(a, z);
  const basUzak = mesafeM(a, yol[0]);
  const sonUzak = mesafeM(yol[yol.length - 1], z);
  if (uzunluk > Math.max(kus * SAPMA_ORANI, kus + SAPMA_PAYI_M) || basUzak > UC_PAYI_M || sonUzak > UC_PAYI_M) return [a, z];
  return [...(basUzak > 2 ? [a] : []), ...yol, ...(sonUzak > 2 ? [z] : [])];
}

/** #42 KK7 · #140 KK5 (kanvas 12): geçilen bacak gri, hapsız. */
export const GECILEN_RENK = '#b4bbd3';
/** Seçili günün çizgi opaklığı. */
export const CIZGI_OPAKLIK = 0.9;

/** Bir gün bacağının girdisi: uçlar, mod ve (varsa) gerçek yollar. */
export type GunBacagi = {
  /** Çizginin kimliği — bacak bazlı ve rota gelsin gelmesin aynı (#77: çizgi yeniden kurulmaz, güncellenir). */
  id: string;
  a: Konum;
  z: Konum;
  /** Gün numarası (1'den): çizgi rota tonunda (`rotaRengi`), kuş uçuşu gün renginde (`gunRengi`). */
  gunNo: number;
  mod: 'yuru' | 'araba';
  /**
   * Bacağın rota verisi. `null`: rota henüz gelmedi (ince kesik kuş uçuşu). Varsa yürüme bacağı `yuruYolu`'nu, araba bacağı
   * `arabaYolu`'nu izler; yolu yoksa kuş uçuşu (`tahmini`).
   */
  rota: { yuruYolu: string | null; arabaYolu: string | null } | null;
  /** #42 KK7: geçilen bacak gri ve hapsız. */
  gecildi?: boolean;
  /** #95: bacak süre hapı ("~12 dk"); yoksa hap yok. */
  sure?: string;
  /** Rengi doğrudan ver (hazır gezi #408: çizgi türlerinin hepsi aynı ton). Verilmezse gün numarasından. */
  renk?: string;
};

/** KK3: tek gün çizgisi kuralı (yukarıdaki açıklama). */
export function gunCizgisi(b: GunBacagi): HaritaCizgisi {
  const rota = b.renk ?? rotaRengi(b.gunNo);
  const araba = b.mod === 'araba';
  const hap = b.sure !== undefined ? { etiket: b.gecildi ? undefined : b.sure, etiketIkon: (araba ? 'araba' : 'yuru') as 'araba' | 'yuru', etiketRenk: rota } : {};
  if (!b.rota && !araba) {
    // docs/05 §3: yürüme bacağının rotası gelene kadar GÜN renginde 3 dp kesik kuş uçuşu.
    return { id: b.id, noktalar: [b.a, b.z], renk: b.gecildi ? GECILEN_RENK : (b.renk ?? gunRengi(b.gunNo)), opaklik: CIZGI_OPAKLIK, kesik: true, ince: true, tahmini: true, arac: false, ...hap };
  }
  // #311 KK3 · #136: araba bacağı rota gelmese de araba çizgisi (rota tonu 4,5 dp kesik kuş uçuşu, `tahmini`); yürüyüş tahminine düşmez.
  if (!b.rota) return { id: b.id, noktalar: [b.a, b.z], renk: b.gecildi ? GECILEN_RENK : rota, opaklik: CIZGI_OPAKLIK, kesik: true, ince: false, tahmini: true, arac: true, ...hap };
  const yuruYolu = araba ? null : b.rota.yuruYolu || null;
  const arabaYolu = araba ? b.rota.arabaYolu || null : null;
  return {
    id: b.id,
    noktalar: yuruYolu ? rotaNoktalari(yuruYolu, b.a, b.z) : arabaYolu ? rotaNoktalari(arabaYolu, b.a, b.z) : [b.a, b.z],
    renk: b.gecildi ? GECILEN_RENK : rota,
    opaklik: CIZGI_OPAKLIK,
    arac: araba,
    kesik: !yuruYolu,
    // Yürüme bacağının yolu yoksa ince kesik kuş uçuşu; araba bacağı yolu olsun olmasın 4,5 dp kesik (#136).
    ince: !yuruYolu && !araba,
    ...(yuruYolu || arabaYolu ? {} : { tahmini: true }),
    ...hap,
  };
}

/**
 * Bütün günlere genel bakış çizgisi (gerçek yol yok, kuş uçuşu): #667 Plan genel bakış düz 4 dp (`genel`) · #308 Gezi
 * sayfası plan modu 3 dp (`ince`). Rota tonunda, hapsız.
 */
export function genelBakisCizgisi(id: string, gunNo: number, noktalar: Konum[], kalinlik: 'genel' | 'ince'): HaritaCizgisi {
  return kalinlik === 'genel' ? { id, noktalar, renk: rotaRengi(gunNo), genel: true } : { id, noktalar, renk: rotaRengi(gunNo), ince: true };
}

/** #310 KK2 (kanvas `Harita_GeziGunu`): konumdan sıradaki durağa Mandalina 6 dp kesik çizgi, rotanın üstünde. */
export function konumCizgisi(noktalar: Konum[]): HaritaCizgisi {
  return { id: 'konum>siradaki', noktalar, renk: renk.vurgu, kesik: true, konum: true, opaklik: 1 };
}

/**
 * #904 KK3: gün çizgilerinden en az biri gerçek yol yerine kuş uçuşu tahmini mi? Ekran bundan bir kez not çıkarır ("Yol
 * çizgisi alınamadı, tahmini gösteriliyor"). Rota istenmediyse ya da yükleniyorsa not yok.
 */
export function tahminiCizgiVar(secenek: { istendi: boolean; yukleniyor: boolean; cizgiler: readonly HaritaCizgisi[] }): boolean {
  return secenek.istendi && !secenek.yukleniyor && secenek.cizgiler.some((c) => c.tahmini);
}
