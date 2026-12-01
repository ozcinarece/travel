// #907 KK3: rota çizgisinin TEK kaynağı. Bütün haritalar (Plan günü, gezi günü, tam ekran, hazır gezi, paylaşılan gezi, Gezi
// sayfası üst haritası, Plan genel bakış) çizgilerini buradan alır; çizgi kuralı yalnız burada yazılır.
//
// Gün çizgisi (#904 / #923 kuralı, docs/05 §3):
// - yürüme bacağı: yürüme yolu (`polyline`) — rota tonu, düz, katmanlı (gölge · beyaz kenar · renk), yön oklu;
// - araba bacağı: araba yolu (`drive_polyline`) — rota tonu 4,5 dp KESİK, oksuz; araba yolu yoksa aynı stil kuş uçuşu (`tahmini`);
// - yürüme yolu yoksa (rota gelmedi, alınamadı): gün renginde 3 dp kesik kuş uçuşu (`tahmini`).
// `tahmini` çizgi varsa ekran gün başlığında bir kez "Yol çizgisi alınamadı, tahmini gösteriliyor" notunu gösterir
// (`yaklasikCizgiVar`). Genel bakış çizgisi (#667, bütün günler): her günün durakları arasında düz 4 dp tek katman.
import { mesafeM } from '@/components/harita/geo';
import type { HaritaCizgisi, Konum } from '@/components/harita/tipler';
import { polylineCoz } from '@/lib/polyline';
import { gunRengi, rotaRengi } from '@/theme';

/** #42 KK7 / #140 KK5 (kanvas 12): geçilen bacak gri, hapsız. */
export const GECILEN_RENK = '#b4bbd3';
/** Seçili günün çizgi opaklığı. */
export const CIZGI_OPAKLIK = 0.9;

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

/** Bir gün bacağının çizgi girdisi — ekran kendi rota verisinden (walk_cache, gezi_rota_onbellek ya da hiç) doldurur. */
export type BacakCizgiGirdisi = {
  /** Kararlı kimlik (#77: rota gelsin gelmesin aynı; çizgi yerinde güncellenir). */
  id: string;
  a: Konum;
  z: Konum;
  /** Gün sırası (1'den): rota tonu ve kuş uçuşu rengi `gunRengi`/`rotaRengi`'nden. */
  gunIndex: number;
  /** Bacak modu (#101 elle seçim / 40 dk önerisi; hazır gezide #311 `gelis`). */
  mod: 'yuru' | 'araba';
  /** Bu bacağın rota satırı var mı (Routes cevabı geldi). Yoksa kuş uçuşu ince kesik. */
  rotaVar: boolean;
  /** Yürüme yolu (kodlu polyline). */
  yurumeYolu?: string | null;
  /** Araba yolu (kodlu polyline, `drive_polyline` / `arac_polyline`). */
  arabaYolu?: string | null;
  /** Geçilen bacak (gezi günü): gri, hapsız. */
  gecildi?: boolean;
  /** Bacak ortasındaki süre hapı ("12 dk", "~8 dk"); yoksa hap yok. Geçilen bacakta yok sayılır. */
  etiket?: string;
};

/**
 * #923 kuralıyla tek bacağın çizgisi. Etiket girdisi verilirse (Plan günü, tam ekran) hap alanları (`etiket`, `etiketIkon`,
 * `etiketRenk`) da doldurulur; verilmezse (hazır gezi, paylaşım) hapsız çizgi.
 */
export function bacakCizgisi(g: BacakCizgiGirdisi): HaritaCizgisi {
  const rota = rotaRengi(g.gunIndex);
  const araba = g.mod === 'araba';
  const hap = 'etiket' in g ? { etiket: g.gecildi ? undefined : g.etiket, etiketIkon: araba ? ('araba' as const) : ('yuru' as const), etiketRenk: rota } : {};
  if (!g.rotaVar) {
    // docs/05 §3: rota gelene kadar kuş uçuşu kesik — yürüme bacağı GÜN renginde 3 dp; araba bacağı her durumda araba çizgisi
    // (rota tonu 4,5 dp kesik; #311 KK3: araç bacağı yürüyüş tahminine düşmez).
    return { id: g.id, noktalar: [g.a, g.z], renk: g.gecildi ? GECILEN_RENK : araba ? rota : gunRengi(g.gunIndex), opaklik: CIZGI_OPAKLIK, kesik: true, ince: !araba, tahmini: true, arac: araba, ...hap };
  }
  const yol = araba ? null : g.yurumeYolu || null;
  const arabaYolu = araba ? g.arabaYolu || null : null;
  return {
    id: g.id,
    noktalar: yol ? rotaNoktalari(yol, g.a, g.z) : arabaYolu ? rotaNoktalari(arabaYolu, g.a, g.z) : [g.a, g.z],
    renk: g.gecildi ? GECILEN_RENK : rota,
    opaklik: CIZGI_OPAKLIK,
    arac: araba,
    kesik: !yol,
    ince: !yol && !araba,
    ...(yol || arabaYolu ? {} : { tahmini: true }),
    ...hap,
  };
}

/**
 * Rota verisi olmayan ekranlar (paylaşılan gezi): ardışık durakların bacakları kuş uçuşu (`bacakCizgisi`, `rotaVar: false`).
 * Kimlik `<onek>:<i>` (i. bacak).
 */
export function kusUcusuBacaklari(onek: string, noktalar: Konum[], gunIndex: number): HaritaCizgisi[] {
  return noktalar.slice(1).map((z, i) => bacakCizgisi({ id: `${onek}:${i}`, a: noktalar[i], z, gunIndex, mod: 'yuru', rotaVar: false }));
}

/** #667 (kanvas `Plan_v13_Genel`): genel bakışta bir günün çizgisi — duraklar arası düz 4 dp tek renk, rota tonunda. */
export function genelBakisCizgisi(id: string, noktalar: Konum[], gunIndex: number): HaritaCizgisi | null {
  return noktalar.length > 1 ? { id, noktalar, renk: rotaRengi(gunIndex), genel: true } : null;
}

/**
 * #904 KK3: gün çizgilerinden en az biri gerçek yol yerine kuş uçuşu tahmini mi (rota istendi ve yüklenmesi bitti; hata
 * verdiyse walk_cache'ten gelenler gerçek yol sayılır)? Gün başlığında bir kez "Yol çizgisi alınamadı, tahmini gösteriliyor"
 * notu bundan çıkar; sessiz düşüş yok. Rota hiç istenmediyse (ağ kapalı ekran) not yok.
 */
export function yaklasikCizgiVar(secenek: { istendi: boolean; yukleniyor: boolean; cizgiler: HaritaCizgisi[] }): boolean {
  const { istendi, yukleniyor, cizgiler } = secenek;
  return istendi && !yukleniyor && cizgiler.some((c) => c.tahmini);
}
