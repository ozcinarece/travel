// #931 (Ece onayı 3 Aralık, kanvas r45 `Acilis_v35_V1Kareler`): açılış logo animasyonu V1 "İki Geçiş"in saf hesapları.
// Değerler issue'daki parametrelerle birebir. React Native'e ve Reanimated'e bağlı değil. Rota uzunluğu, nokta anları ve kesik
// hizası sabit olarak yazılı (`ROTA`; KK3: her karede aranmaz, soğuk açılışta da hesaplanmaz); test sabitlerin
// `rotayiHesapla()` ile aynı olduğunu doğrular. Kare başına çalışan tek iş `pencereDizileri` (UI iş parçacığında, worklet) ve o
// da yalnız birkaç toplama yapar.

import { ACILIS_SURE } from './acilisSuresi';

/** Logo koordinatları (viewBox `0 0 80 48`); son kare bugünkü `Logo` ile birebir. */
export const LOGO_KUTUSU = { genislik: 80, yukseklik: 48 } as const;

/** Giriş yolu: ekranın sağından girer, iki noktanın yerinden geçer, sol kenardan çıkıp kıvrılarak geri döner. */
export const GIRIS_YOLU =
  'M 182 4 C 142 -6, 104 4, 56 14 C 41.6 17, 34 21, 24 14 C 4 0, -65 -2, -115 16 C -140 25, -140 44, -115 48 C -85 52.8, -62 42, -32 26 C -12 15.3, 4 15.6, 20 30';
/** Gülücük (bugünkü `Logo`daki `M20 30 Q40 48 60 30`), giriş yolunun ucundan devam eder. */
export const GULUCUK_YOLU = ' Q 40 48, 60 30';
/** Gülücük, bugünkü `Logo`daki yazımıyla: ekranda ayrı yol olarak çizilir (KK1). */
export const LOGO_GULUCUK_YOLU = 'M20 30 Q40 48 60 30';
/** Rota yolu = giriş + gülücük (tek alt yol: kesik deseni yol boyunca kesintisiz akar). */
export const ROTA_YOLU = GIRIS_YOLU + GULUCUK_YOLU;

/** V1 parametreleri (issue #931 "Parametreler (V1)"). Süreler ms, uzunluklar viewBox birimi. */
export const ACILIS = {
  /** Çizimin süresi; doğrusal (`acilisSuresi.ts`). */
  sure: ACILIS_SURE,
  /** Maske penceresinin uzunluğu. */
  pencere: 75,
  /** Kesik deseni: 7 dolu, 4,5 boş (bugünkü `Logo`). */
  kesikDolu: 7,
  kesikBos: 4.5,
  /** Çizgi kalınlığı ve nokta yarıçapı (bugünkü `Logo`). */
  kalinlik: 7,
  noktaYaricap: 7,
  /** Nokta girişi: 430 ms, ölçek 2,6 → 1, opaklık 0 → 1, sekmesiz eğri. */
  noktaSure: 430,
  noktaIlkOlcek: 2.6,
  noktaEgri: [0.22, 1, 0.36, 1] as const,
  /** Hareketi azalt: animasyon yok, son kare 300 ms'de solarak belirir. */
  azaltSure: 300,
  azaltEgri: [0, 0, 0.2, 1] as const,
  /** KK2: logo genişliği (pt) = 80 birimlik kutu; 128–152 pt aralığının ortası. */
  logoGenislik: 140,
} as const;

/** Kesik deseninin bir turu (7 + 4,5). */
export const KESIK_TURU = ACILIS.kesikDolu + ACILIS.kesikBos;

type Nokta = { x: number; y: number };
type Parca = { tip: 'C'; p: [Nokta, Nokta, Nokta, Nokta] } | { tip: 'Q'; p: [Nokta, Nokta, Nokta] };

/** Yalnız mutlak `M`, `C`, `Q` komutlarını okur (rota yolu yalnız bunları kullanır). */
export function yoluAyristir(d: string): Parca[] {
  const belirtecler = d.match(/[MCQ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const parcalar: Parca[] = [];
  let i = 0;
  let konum: Nokta | null = null;
  let komut = '';
  const sayi = () => {
    const v = Number(belirtecler[i++]);
    if (!Number.isFinite(v)) throw new Error(`Rota yolu okunamadı: ${d}`);
    return v;
  };
  const nokta = (): Nokta => ({ x: sayi(), y: sayi() });
  while (i < belirtecler.length) {
    if (/^[MCQ]$/.test(belirtecler[i])) komut = belirtecler[i++];
    if (komut === 'M') {
      konum = nokta();
    } else if (komut === 'C' && konum) {
      const p: [Nokta, Nokta, Nokta, Nokta] = [konum, nokta(), nokta(), nokta()];
      parcalar.push({ tip: 'C', p });
      konum = p[3];
    } else if (komut === 'Q' && konum) {
      const p: [Nokta, Nokta, Nokta] = [konum, nokta(), nokta()];
      parcalar.push({ tip: 'Q', p });
      konum = p[2];
    } else {
      throw new Error(`Rota yolunda desteklenmeyen komut: ${komut || belirtecler[i]}`);
    }
  }
  return parcalar;
}

function parcaNoktasi(parca: Parca, t: number): Nokta {
  const u = 1 - t;
  if (parca.tip === 'Q') {
    const [a, b, c] = parca.p;
    return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y };
  }
  const [a, b, c, e] = parca.p;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return { x: k0 * a.x + k1 * b.x + k2 * c.x + k3 * e.x, y: k0 * a.y + k1 * b.y + k2 * c.y + k3 * e.y };
}

/** Parça başına örnek sayısı: kiriş toplamının hatası 1e-4 biriminin altında (kesik hizası için fazlasıyla yeter). */
const ORNEK = 4096;

/** Yolu sabit adımlarla örnekler: her örnekte konum ve yol başından uzunluk. */
function ornekle(parcalar: Parca[]): { n: Nokta; s: number }[] {
  const sonuc: { n: Nokta; s: number }[] = [];
  let s = 0;
  let onceki: Nokta | null = null;
  for (const parca of parcalar) {
    for (let j = onceki ? 1 : 0; j <= ORNEK; j++) {
      const n = parcaNoktasi(parca, j / ORNEK);
      if (onceki) s += Math.hypot(n.x - onceki.x, n.y - onceki.y);
      sonuc.push({ n, s });
      onceki = n;
    }
  }
  return sonuc;
}

/** Yolun uzunluğu (viewBox birimi). */
export function yolUzunlugu(d: string): number {
  const ornekler = ornekle(yoluAyristir(d));
  return ornekler[ornekler.length - 1].s;
}

/** Yolun bir noktaya en yakın geçtiği yerin yol başından uzunluğu (ilk en yakın geçiş). */
export function enYakinUzunluk(d: string, hedef: Nokta): number {
  let enIyi = Infinity;
  let enIyiS = 0;
  for (const { n, s } of ornekle(yoluAyristir(d))) {
    const uzaklik = Math.hypot(n.x - hedef.x, n.y - hedef.y);
    if (uzaklik < enIyi - 1e-9) {
      enIyi = uzaklik;
      enIyiS = s;
    }
  }
  return enIyiS;
}

/** Kesik hizası: `dashoffset = (11,5 − (L_giriş mod 11,5)) mod 11,5` → son karede gülücüğün kesikleri bugünkü logoyla aynı yerde. */
export function kesikKaymasi(girisUzunlugu: number): number {
  return (KESIK_TURU - (girisUzunlugu % KESIK_TURU)) % KESIK_TURU;
}

export type NoktaRengi = 'beyaz' | 'mandalina';
export type AcilisNoktasi = { cx: number; cy: number; renk: NoktaRengi; uzunluk: number; an: number };

/** Rota değerlerini yoldan hesaplar (testte `ROTA` sabitlerini doğrulamak için; uygulama çalışırken çağrılmaz). */
export function rotayiHesapla(): { girisUzunlugu: number; toplamUzunluk: number; kesikKaymasi: number; noktalar: AcilisNoktasi[] } {
  const girisUzunlugu = yolUzunlugu(GIRIS_YOLU);
  const toplamUzunluk = yolUzunlugu(ROTA_YOLU);
  // Geçiş anı = (yolun o noktaya en yakın uzunluğu / toplam yol) × süre (issue: "Noktalar").
  const noktalar: AcilisNoktasi[] = (
    [
      { cx: 24, cy: 14, renk: 'mandalina' },
      { cx: 56, cy: 14, renk: 'beyaz' },
    ] as const
  )
    .map((n) => {
      const uzunluk = enYakinUzunluk(ROTA_YOLU, { x: n.cx, y: n.cy });
      return { ...n, uzunluk, an: (uzunluk / toplamUzunluk) * ACILIS.sure };
    })
    .sort((a, b) => a.an - b.an);
  return { girisUzunlugu, toplamUzunluk, kesikKaymasi: kesikKaymasi(girisUzunlugu), noktalar };
}

/**
 * Rota değerleri, `rotayiHesapla()`'nın sonucu sabit olarak (KK3). Yol ya da parametre değişirse test kırılır; yeni değerler
 * `rotayiHesapla()`'dan alınır.
 */
const GIRIS_UZUNLUGU = 499.93793093333693;
const TOPLAM_UZUNLUK = 544.8199995805257;
export const ROTA: { girisUzunlugu: number; toplamUzunluk: number; kesikKaymasi: number; noktalar: AcilisNoktasi[] } = {
  girisUzunlugu: GIRIS_UZUNLUGU,
  toplamUzunluk: TOPLAM_UZUNLUK,
  kesikKaymasi: kesikKaymasi(GIRIS_UZUNLUGU),
  // Önce beyaz (56,14), sonra Mandalina (24,14): an = (uzunluk / toplam) × 2050.
  noktalar: [
    { cx: 56, cy: 14, renk: 'beyaz', uzunluk: 127.59844981714194, an: (127.59844981714194 / TOPLAM_UZUNLUK) * ACILIS.sure },
    { cx: 24, cy: 14, renk: 'mandalina', uzunluk: 160.84783455144614, an: (160.84783455144614 / TOPLAM_UZUNLUK) * ACILIS.sure },
  ],
};

/** Pencerenin ötesini kapatan boşluk: toplam yoldan uzun olsun ki desen tekrar etmesin. */
const SON_BOSLUK = 100000;

/**
 * Maske penceresi `[kuyruk, bas]`: `cursor = ilerleme × (L_giriş + 75)`, `bas = min(cursor, L_toplam)`,
 * `kuyruk = clamp(cursor − 75, 0, L_giriş)`. Pencere yol boyunca sabit hızla ilerler; son karede gülücüğün tamamıdır.
 */
export function pencere(ilerleme: number, girisUzunlugu: number = ROTA.girisUzunlugu, toplamUzunluk: number = ROTA.toplamUzunluk) {
  'worklet';
  const cursor = ilerleme * (girisUzunlugu + ACILIS.pencere);
  const bas = Math.min(cursor, toplamUzunluk);
  const kuyruk = Math.min(Math.max(cursor - ACILIS.pencere, 0), girisUzunlugu);
  return { kuyruk, bas };
}

/**
 * Bir yolun `[bas, son]` aralığında görünen kesikleri, tek bir `strokeDasharray` olarak. Yol yerinde sabit durur: desen
 * `kayma` ile hizalı (yolun `s` uzunluğundaki faz = (s + kayma) mod 11,5) ve aralığın dışı boş. Maske katmanıyla aynı görüntü
 * (butt uçlar, aynı kesikler), ama Android/iOS'ta animasyonlu maske yerine yolun tek özelliği değişir. Dizi dolu ile başlar,
 * boş ile biter (çift uzunluk). Karede birkaç toplama: pencere 75 birim ≈ 7 kesik.
 */
export function kesikDizisi(bas: number, son: number, kayma: number): number[] {
  'worklet';
  const tur = ACILIS.kesikDolu + ACILIS.kesikBos;
  // Çift indisler dolu, tek indisler boş; ilk dolu 0 uzunlukta (yol başı aralığın dışında).
  const dizi: number[] = [0];
  const ekle = (dolu: boolean, uzunluk: number) => {
    if (uzunluk <= 0) return;
    const sonDolu = (dizi.length - 1) % 2 === 0;
    if (sonDolu === dolu) dizi[dizi.length - 1] += uzunluk;
    else dizi.push(uzunluk);
  };
  let konum = 0;
  if (son > bas) {
    // Desenin k. turu yolda `k × 11,5 − kayma`da başlar: [başlangıç, +7] dolu. Mutlak sınırlar: birikimli kayan nokta hatası yok.
    for (let k = Math.floor((bas + kayma) / tur); k * tur - kayma < son; k++) {
      const x = k * tur - kayma;
      const doluBas = Math.max(x, bas);
      const doluSon = Math.min(x + ACILIS.kesikDolu, son);
      if (doluSon > doluBas) {
        ekle(false, doluBas - konum);
        ekle(true, doluSon - doluBas);
        konum = doluSon;
      }
    }
  }
  ekle(false, SON_BOSLUK);
  return dizi;
}

/**
 * Pencere iki ayrı yola bölünür (KK1: son karenin bugünkü `Logo` ile aynılığı JS'teki uzunluk hesabına bağlı kalmasın):
 * - giriş yolu (`GIRIS_YOLU`), kayma `kesikKaymasi`, aralık `[kuyruk, min(bas, L_giriş)]`. Son karede kuyruk = L_giriş: boş.
 * - gülücük (bugünkü `Logo`nun yolu `M20 30 Q40 48 60 30`), kayma 0, aralık `[max(0, kuyruk − L_giriş), bas − L_giriş]`.
 *   Baş rotanın sonuna varınca gülücüğün tamamı görünür ve dizi bugünkü `Logo`nunki (`7 4.5`) olur: tanım gereği aynı.
 */
export function pencereDizileri(
  ilerleme: number,
  girisUzunlugu: number = ROTA.girisUzunlugu,
  toplamUzunluk: number = ROTA.toplamUzunluk,
  kayma: number = ROTA.kesikKaymasi,
): { giris: number[]; gulucuk: number[] } {
  'worklet';
  const { kuyruk, bas } = pencere(ilerleme, girisUzunlugu, toplamUzunluk);
  const giris = kesikDizisi(kuyruk, Math.min(bas, girisUzunlugu), kayma);
  const gulucukBas = Math.max(0, kuyruk - girisUzunlugu);
  const gulucuk =
    bas >= toplamUzunluk && gulucukBas <= 0 ? [ACILIS.kesikDolu, ACILIS.kesikBos] : kesikDizisi(gulucukBas, bas - girisUzunlugu, 0);
  return { giris, gulucuk };
}

/** Hareketin bitişi: çizim süresi ile son noktanın girişinin bitişinin büyüğü (V1'de çizim süresi). */
export const ANIMASYON_SURESI = Math.max(ACILIS.sure, ...ROTA.noktalar.map((n) => n.an + ACILIS.noktaSure));

/**
 * KK2: tam ekran SVG'nin viewBox'ı. Logo kutusu (80 × 48) ekranın ortasında `logoGenislik` pt genişlikte; rota kenarlardan
 * taşar ve ekran kenarında kırpılır.
 */
export function ekranViewBox(genislik: number, yukseklik: number, logoGenislik: number = ACILIS.logoGenislik): string {
  const olcek = logoGenislik / LOGO_KUTUSU.genislik;
  const vw = genislik / olcek;
  const vh = yukseklik / olcek;
  return `${LOGO_KUTUSU.genislik / 2 - vw / 2} ${LOGO_KUTUSU.yukseklik / 2 - vh / 2} ${vw} ${vh}`;
}
