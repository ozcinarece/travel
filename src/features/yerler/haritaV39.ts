// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39` HARİTA): Yer ekle ve sihirbaz haritasında çakışan
// pinlerin yana ayrılması (KK1) ve küçük kartın satırları (KK3). Saf hesap: ekran ölçeği görünen bölgeden, kayma pt cinsinden;
// eldeki listeden ve kendi konum verimizden. Google isteği yok, saklanan bir şey yok.
import { KUYRUK_PIN_ON, kuyrukNoktasiPini, kuyrukPini, yiginPini } from '@/components/harita/cekirdek/pinler';
import { BOLGE_KUME_YUKSEKLIK, bolgeKumeGenisligi, KATEGORI_PIN, KATEGORI_SECILI, kategoriSeciliKutusu, pinKutusu } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { sureMetni, varsayilanDakika } from '@/lib/kategori';

// ---------------------------------------------------------------- KK1 çakışan pinler yana ayrılır

/** KK1: pin en çok bu kadar yana kayar (pt; kanvas: Mengen Aşçısı ve Kökez Çarşısı gerçek konumlarından 26 pt). */
export const AYRISMA_KAYMA = 26;
/** KK1: üç ve dört pinlik grup yelpaze gibi açılır; daha kalabalık grup bölge hapına ("Merkez · 8") döner. */
export const YELPAZE_EN_COK = 4;
/** İki pinin daireleri bu uzaklıktan (pt, merkezden merkeze) yakınsa çakışır: 26 pt daireler birbirine değiyor. */
export const CAKISMA_PX = KATEGORI_PIN.cap;

/**
 * Ölçek basamağı (oktavın 1/16'sı): ekran ölçeği (pt / boylam derecesi) bu basamağa yuvarlanır. Kaydırma (zoom aynı) ölçeği
 * değiştirmez → ayrışma yeniden hesaplanmaz, pinler titremez; yalnız yakınlaştırma / uzaklaştırma bitince yeniden hesaplanır.
 */
const OLCEK_BASAMAGI = 16;

/**
 * KK1: ayrışmanın ölçeği — görünen bölgenin boylam açıklığından 1 derecenin ekrandaki pt'si (basamağa yuvarlı). Boylam açıklığı
 * kaydırmada değişmez (Mercator); yalnız zoom değişince değişir. Bölge yoksa null (ayrışma yok).
 */
export function ayrismaOlcegi(bolge: HaritaBolgesi | null, ekranGenisligi: number): number | null {
  if (!bolge || !(bolge.lngDelta > 0) || !(ekranGenisligi > 0)) return null;
  const ham = ekranGenisligi / bolge.lngDelta;
  return 2 ** (Math.round(Math.log2(ham) * OLCEK_BASAMAGI) / OLCEK_BASAMAGI);
}

/**
 * Yelpaze yön takımları (ekran derecesi, y aşağı), denenme sırasıyla. 2: sol · sağ, olmazsa üst · alt; 3: sol · üst · sağ, olmazsa
 * sol · alt · sağ; 4: sol · üst · alt · sağ. Her yöne o yönde en dışta kalan pin gider.
 */
const YON_TAKIMLARI: Record<number, readonly (readonly number[])[]> = {
  2: [
    [180, 0],
    [270, 90],
  ],
  3: [
    [180, 270, 0],
    [180, 90, 0],
  ],
  4: [[180, 270, 90, 0]],
};

type Nokta = { x: number; y: number };
type Kutu = { x1: number; y1: number; x2: number; y2: number };
type Kayma = { dx: number; dy: number };

export type Ayrisma = {
  /** Haritaya giden pinler: ayrılanlar kaymış konumda, kuyrukları (`k:`) ve yığın hapları (`y:`) dahil. */
  pinler: HaritaPini[];
  /** Yığın hapının kimliği → yığındaki yerlerin gerçek konumları (dokununca bunlara yakınlaşılır). */
  yiginlar: ReadonlyMap<string, readonly Konum[]>;
  /** Seçim adımı için: yığın hapı → içindeki pinler (gerçek konumlarında) ve ölçek. */
  uyeler: ReadonlyMap<string, readonly HaritaPini[]>;
  /** #1077 KK3: bölge ve ilçe adı olmayan yığın haplarının kimlikleri (hapta "yer"; ekran okuyucu yalnız sayıyla). */
  adsizlar?: ReadonlySet<string>;
  pxLng: number;
  pxLat: number;
};

const kutuCakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
const daireKutusu = (n: Nokta, r = KATEGORI_PIN.cap / 2): Kutu => ({ x1: n.x - r, y1: n.y - r, x2: n.x + r, y2: n.y + r });
const hapKutusu = (n: Nokta, ad: string): Kutu => {
  const en = bolgeKumeGenisligi({ hapMetin: ad });
  return { x1: n.x - en / 2, y1: n.y - BOLGE_KUME_YUKSEKLIK / 2, x2: n.x + en / 2, y2: n.y + BOLGE_KUME_YUKSEKLIK / 2 };
};
/**
 * #1077 KK4: komşu pinin dairesi (26 pt, merkezi `m`) seçili görünüme biniyor mu — seçili pin 34 pt daire (merkezi `n`) + sağında
 * 6 pt aralıkla 26 pt boyunda ad hapı (`kategoriSeciliKutusu` `s`: sağ kenar). Daire–daire merkez uzaklığından, daire–hap en yakın
 * noktadan; 0,5 pt pay (`CAKISMA_PX` ile aynı).
 */
export function komsuSeciliyeBiner(n: { x: number; y: number }, s: { sag: number }, m: { x: number; y: number }): boolean {
  const r = KATEGORI_PIN.cap / 2;
  if (Math.hypot(m.x - n.x, m.y - n.y) < KATEGORI_SECILI.cap / 2 + r - 0.5) return true;
  const x1 = n.x + KATEGORI_SECILI.cap / 2 + KATEGORI_SECILI.aralik;
  const x2 = n.x + s.sag;
  if (x2 <= x1) return false;
  const dx = Math.max(x1 - m.x, 0, m.x - x2);
  const dy = Math.max(Math.abs(m.y - n.y) - KATEGORI_SECILI.hapBoy / 2, 0);
  return Math.hypot(dx, dy) < r - 0.5;
}
/** Yığın hapı başka bir şeye biniyorsa denenecek kaymalar (pt): önce yerinde, sonra aşağı / yukarı / yana; yakından uzağa. */
const HAP_KAYMALARI: readonly Nokta[] = [
  { x: 0, y: 0 },
  { x: 0, y: 30 },
  { x: 0, y: -30 },
  { x: 0, y: 45 },
  { x: 0, y: -45 },
  { x: 60, y: 0 },
  { x: -60, y: 0 },
  { x: 0, y: 60 },
  { x: 0, y: -60 },
  { x: 0, y: 75 },
  { x: 0, y: -75 },
  { x: 60, y: 45 },
  { x: -60, y: 45 },
  { x: 60, y: -45 },
  { x: -60, y: -45 },
  { x: 0, y: 90 },
  { x: 0, y: -90 },
  { x: 100, y: 0 },
  { x: -100, y: 0 },
];

/**
 * #1093 KK4: seçimde hapın denenecek yerleri — önce `HAP_KAYMALARI`, sonra 100 pt içinde 10 pt ızgara (yakından uzağa). Hap en çok
 * 100 pt kayar (D3).
 */
const SECIM_HAP_KAYMALARI: readonly Nokta[] = [
  ...HAP_KAYMALARI,
  ...Array.from({ length: 21 * 21 }, (_, i) => ({ x: (i % 21) * 10 - 100, y: Math.floor(i / 21) * 10 - 100 }))
    .filter((n) => Math.hypot(n.x, n.y) <= 100 && !HAP_KAYMALARI.some((h) => h.x === n.x && h.y === n.y))
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || a.y - b.y || a.x - b.x),
];
/** #1093 KK4: iki kutunun örtüşme derinliği (pt): kesişimin dar kenarı; binmiyorsa 0. */
const ortusmeDerinligi = (a: Kutu, b: Kutu) => Math.max(0, Math.min(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)));

/** Kayma tam pt'ye yakın (kaydırmada aynı sayı; −0 yok). */
function yuvarla(n: number): number {
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r;
}
const yonKaymasi = (aci: number): Kayma => ({ dx: yuvarla(AYRISMA_KAYMA * Math.cos((aci * Math.PI) / 180)), dy: yuvarla(AYRISMA_KAYMA * Math.sin((aci * Math.PI) / 180)) });
/**
 * Yelpaze tutmayınca tek tek pin için denenecek kaymalar: önce yerinde, sonra 26 pt sol · sağ · üst · alt, çaprazlar ve ara yönler,
 * en son aynı yönlerde 13 pt (en çok 26 pt; KK1).
 */
/** Tek tek yerleşimde yer bulamayan pin başa alınarak en çok bu kadar yeniden denenir. */
const TEKRAR_EN_COK = 3;
const TEK_YONLER = [180, 0, 270, 90, 225, 315, 135, 45, 202.5, 337.5, 157.5, 22.5, 247.5, 292.5, 112.5, 67.5];
const TEK_KAYMALAR: readonly Kayma[] = [
  { dx: 0, dy: 0 },
  ...TEK_YONLER.map(yonKaymasi),
  ...TEK_YONLER.map((aci) => ({ dx: yuvarla(13 * Math.cos((aci * Math.PI) / 180)), dy: yuvarla(13 * Math.sin((aci * Math.PI) / 180)) })),
];

/**
 * #1093 KK1–KK2: 26 pt içinde boş yer yoksa yığından çıkan pin için halkanın 2. katına kadar (39 ve 52 pt) aynı yönler. Seçim
 * komşuları kaydırmaz (D3); çıkan pin daha uzağa gider.
 */
const GENIS_KAYMALAR: readonly Kayma[] = [39, 52].flatMap((r) => TEK_YONLER.map((aci) => ({ dx: yuvarla(r * Math.cos((aci * Math.PI) / 180)), dy: yuvarla(r * Math.sin((aci * Math.PI) / 180)) })));

/** #1093 KK1: halkanın yarıçap adımı (pt): 1. kat 26 pt, 2. kat 52 pt — halkada komşu iki konum da birbirinden ≥ 26 pt. */
export const HALKA_ADIM = AYRISMA_KAYMA;
/**
 * #1093 KK1 · KK2: halka konumları (pt, merkeze göre): 0. kat merkez; k. kat k × 26 pt yarıçapta 6k konum (1. katta 60°, 2. katta
 * 30° arayla; sol · sağ önce). Komşu konumlar arası ≥ 26 pt (1. kat tam 26, 2. kat 26,9, kat arası 26).
 */
function halkaKati(kat: number): Nokta[] {
  if (kat === 0) return [{ x: 0, y: 0 }];
  const adim = 360 / (6 * kat);
  const acilar = Array.from({ length: 6 * kat }, (_, i) => (180 + i * adim) % 360).sort((a, b) => Number(a % 180 !== 0) - Number(b % 180 !== 0) || a - b);
  return acilar.map((aci) => ({ x: yuvarla(HALKA_ADIM * kat * Math.cos((aci * Math.PI) / 180)), y: yuvarla(HALKA_ADIM * kat * Math.sin((aci * Math.PI) / 180)) }));
}
/** #1093 KK2: halka en çok 2 kat (52 pt); pin gerçek konumundan en çok 52 pt kayar. */
const HALKA_EN_COK_KAT = 2;
export const HALKA_EN_COK_KAYMA = HALKA_EN_COK_KAT * HALKA_ADIM;
/**
 * #1093 (Ürün kararı, PR #1099): 52 pt içine sığmayan, birleşecek grubu da olmayan kalabalıkta kayma en çok 104 pt (4 × 26); orada
 * da yer yoksa kalan pinler gerçek konumlarında (en yakın konum, kayma 0) üst üste biner.
 */
export const KAYMA_EN_COK = 4 * HALKA_ADIM;
/** Tek tek yerleşen serbest pinin kaymaları: önce en çok 26 pt (`TEK_KAYMALAR`), sonra 39 ve 52 pt (`GENIS_KAYMALAR`). */
const SERBEST_KAYMALAR: readonly Kayma[] = [...TEK_KAYMALAR, ...GENIS_KAYMALAR];
/**
 * #1101 KK1 · KK4: yığından çıkan seçili pin 52 pt içinde komşulardan ≥ 26 pt uzak yer bulamazsa 13 pt'lik adımlarla 104 pt'ye
 * (`KAYMA_EN_COK`) kadar aynı yönler; yakından uzağa. Seçim komşuları kaydırmaz (D3), yalnız seçili pin uzağa gider.
 */
const UZAK_KAYMALAR: readonly Kayma[] = [65, 78, 91, 104].flatMap((r) => TEK_YONLER.map((aci) => ({ dx: yuvarla(r * Math.cos((aci * Math.PI) / 180)), dy: yuvarla(r * Math.sin((aci * Math.PI) / 180)) })));
/** #1101 KK3: otel pini (v18 kare, v24 ev rozetli daire / hap): seçili pin buna binmez. */
const otelMi = (p: HaritaPini) => p.tur === 'otel' || p.hapRozet === 'ev';
/** #1093: `orta` çevresinde `yaricap` içindeki 26 pt'lik altıgen ızgara (komşu noktalar tam 26 pt), ortaya yakından uzağa. */
function altigenIzgara(orta: Nokta, yaricap: number): Nokta[] {
  const h = (HALKA_ADIM * Math.sqrt(3)) / 2;
  const sat = Math.ceil(yaricap / h);
  const noktalar: Nokta[] = [];
  for (let j = -sat; j <= sat; j += 1) {
    const kay = (j & 1) * (HALKA_ADIM / 2);
    const sut = Math.ceil(yaricap / HALKA_ADIM) + 1;
    for (let i = -sut; i <= sut; i += 1) {
      const n = { x: i * HALKA_ADIM + kay, y: j * h };
      if (Math.hypot(n.x, n.y) <= yaricap) noktalar.push(n);
    }
  }
  noktalar.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || a.y - b.y || a.x - b.x);
  return noktalar.map((n) => ({ x: orta.x + n.x, y: orta.y + n.y }));
}
/** #1093 KK1 · KK2: n pine yeten en küçük kat: 2–7 pin merkez + 26 pt halka (6 konum), 8–19 pin 52 pt'lik 2. kata taşar. */
function halkaKatSayisi(n: number): number {
  let kat = 1;
  while (1 + 3 * kat * (kat + 1) < n) kat += 1;
  return kat;
}

/**
 * KK1 (kanvas r50 `Harita_v39_Kart`): ekranda daireleri çakışan kategori pinleri yana ayrılır — gerçek konumda 6 pt koyu nokta +
 * ince çizgi (`kuyrukPini`) kalır, pin gerçek konumundan en çok 26 pt kayar: iki pin sola ve sağa (olmazsa üst / alt), üç ve dört
 * pin yelpaze gibi. Yelpaze bir komşuya biniyorsa grup o komşuyla birleşir ve yeniden yerleşir; yalnız dörtten kalabalık grup
 * v32 bölge hapına ("Merkez · 8", `yiginPini`) döner. Hap da engeldir: hapa binen pin hapa katılır, hap başka hapa ya da
 * katılamayan pine biniyorsa biraz kayar. Bu ekranda eklenen (tikli) pin hapa girmez (#964 · #1056: "sessizce gizlenmez"):
 * kalabalıkta tikliler yelpaze ya da tek tek boş yere açılır; birbirine 26 pt'den yakın küme kendi ortasında merkez + 26 pt halkaya,
 * 8 ve üstünde 52 pt'lik 2. kata (#1093 KK1–KK2), kayma en çok 52 pt; yer yoksa grup çarptığı grupla birleşir. Birleşecek grup da
 * yoksa (52 pt içine sığmayacak kalabalık) üst üste binmesinler diye altıgen ızgara 26 pt'lik adımlarla 104 pt'ye kadar büyür;
 * orada da yer yoksa kalan pin gerçek konumunda kalır.
 * Seçim burada YOK (D3: seçim yığını ve hapı yeniden dağıtmaz): seçili pin `seciliyiAyir` ile ayrıca yığından çıkarılır.
 * Yalnız `kategori` pinleri ayrışır; otel, Google yeri, bölge kümesi ve konum olduğu gibi geçer.
 * Ölçek (`olcek`, pt / boylam derecesi) yalnız zoom değişince değişir; aynı ölçekte aynı sonuç (kaydırmada titreme yok).
 */
export function pinleriAyristir(o: {
  pinler: readonly HaritaPini[];
  olcek: number | null;
  /** Yığın hapının adı ("Merkez") — gruptaki pinlerin kimliklerinden; boş olabilir. */
  yiginAdi: (pinIdleri: readonly string[]) => string;
}): Ayrisma {
  const bos = (pxLng = 0, pxLat = 0): Ayrisma => ({ pinler: [...o.pinler], yiginlar: new Map(), uyeler: new Map(), pxLng, pxLat });
  if (!o.olcek) return bos();
  const pxLng = o.olcek;
  const adaylar = o.pinler.filter((p) => p.tur === 'kategori');
  if (adaylar.length < 2) return bos();
  // Ekran koordinatı (pt): boylam doğrusal; enlem Mercator'un yerel ölçeğiyle (1 / cos enlem).
  const latRef = adaylar[0].konum.lat;
  const pxLat = pxLng / Math.max(0.01, Math.cos((latRef * Math.PI) / 180));
  const gercek = new Map(adaylar.map((p) => [p.id, { x: p.konum.lng * pxLng, y: -p.konum.lat * pxLat }] as const));
  const tikli = (p: HaritaPini) => p.hapRozet === 'tik';

  // Gruplar: gerçek konumda çakışanlar (birleşim-bul); yerleşim sırasında çakışan gruplar birleşir.
  const ata = new Map(adaylar.map((p) => [p.id, p.id] as const));
  const kok = (id: string): string => {
    let k = id;
    while (ata.get(k) !== k) k = ata.get(k)!;
    ata.set(id, k);
    return k;
  };
  const birles = (a: string, b: string) => ata.set(kok(a), kok(b));
  for (let i = 0; i < adaylar.length; i += 1) {
    for (let j = i + 1; j < adaylar.length; j += 1) {
      const a = gercek.get(adaylar[i].id)!;
      const b = gercek.get(adaylar[j].id)!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < CAKISMA_PX) birles(adaylar[i].id, adaylar[j].id);
    }
  }

  type Yigin = { kimlik: string; uyeler: HaritaPini[]; merkez: Nokta; ad: string; adsiz: boolean };
  let kayma = new Map<string, Kayma>();
  let yiginlar: Yigin[] = [];
  // Her turda gruplar sırayla yerleşir; yerleşemeyen grup çakıştığı grupla birleşir ve baştan başlanır (en çok n tur).
  for (let tur = 0; tur <= adaylar.length; tur += 1) {
    kayma = new Map();
    yiginlar = [];
    // Engelin `grup`u her zaman bir birleşim-bul kökü (birleşmeye girebilir); `tik`: kalabalık grubun hapa girmeyen pini — kendi
    // grubunun hapına da engel.
    // `merkez`: pin dairesi (daire–daire çakışması merkez uzaklığından; kutu çaprazda gereğinden katı).
    const engeller: { kutu: Kutu; grup: string; tik?: boolean; merkez?: Nokta }[] = [];
    const daireCarpar = (n: Nokta, e: (typeof engeller)[number]) => (e.merkez ? Math.hypot(n.x - e.merkez.x, n.y - e.merkez.y) < CAKISMA_PX - 0.5 : kutuCakisir(daireKutusu(n), e.kutu));
    const engelVar = (k: Kutu, haric: string) => engeller.find((e) => e.grup !== haric && kutuCakisir(k, e.kutu));
    const gruplar = new Map<string, HaritaPini[]>();
    for (const p of adaylar) gruplar.set(kok(p.id), [...(gruplar.get(kok(p.id)) ?? []), p]);
    const sirali = [...gruplar.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    let birlesti = false;
    const yerlesim = (grup: readonly HaritaPini[], takim: readonly number[]) => {
      // Her yöne, o yönde en dışta kalan (henüz atanmamış) pin.
      const orta = grup.reduce((a, p) => ({ x: a.x + gercek.get(p.id)!.x / grup.length, y: a.y + gercek.get(p.id)!.y / grup.length }), { x: 0, y: 0 });
      const kalan = [...grup].sort((a, b) => a.id.localeCompare(b.id));
      const sonuc = new Map<string, Kayma>();
      // Önce yatay yönler (sol / sağ uçtaki pinler), sonra üst / alt ortadakilere.
      const sira = [...takim].sort((a, b) => Number(a % 180 !== 0) - Number(b % 180 !== 0));
      for (const aci of sira) {
        const v = { x: Math.cos((aci * Math.PI) / 180), y: Math.sin((aci * Math.PI) / 180) };
        let en = 0;
        for (let i = 1; i < kalan.length; i += 1) {
          const izdusum = (p: HaritaPini) => (gercek.get(p.id)!.x - orta.x) * v.x + (gercek.get(p.id)!.y - orta.y) * v.y;
          if (izdusum(kalan[i]) > izdusum(kalan[en]) + 1e-9) en = i;
        }
        sonuc.set(kalan[en].id, yonKaymasi(aci));
        kalan.splice(en, 1);
      }
      return sonuc;
    };
    const son = (p: HaritaPini, k?: Kayma): Nokta => {
      const n = gercek.get(p.id)!;
      return k ? { x: n.x + k.dx, y: n.y + k.dy } : n;
    };
    /**
     * Yelpaze tutmayınca (#1093 KK1–KK2): birbirine 26 pt'den yakın her küme kendi ortasında merkez + 26 pt halkaya (6 konum), 8 ve
     * üstünde 52 pt'lik 2. kata; kalanlar tek tek boş yere (önce 26, sonra 39 / 52 pt), o da tutmazsa kümenin altıgen ızgarasına.
     * Kayma en çok 52 pt; sığmayınca çarptığı grup döner (birleşilir), birleşecek grup yoksa ızgara 26 pt'lik adımlarla 104 pt'ye
     * kadar büyür.
     */
    const tekTekYaDaHalka = (serbest: readonly HaritaPini[], id: string): { yer: Map<string, Kayma>; carpan: string | null } => {
      const uzak = (a: HaritaPini, b: HaritaPini) => Math.hypot(gercek.get(a.id)!.x - gercek.get(b.id)!.x, gercek.get(a.id)!.y - gercek.get(b.id)!.y);
      const yer = new Map<string, Kayma>();
      const konan: Nokta[] = [];
      const bos = (n: Nokta, ek: readonly Nokta[] = konan) => !ek.some((d) => Math.hypot(d.x - n.x, d.y - n.y) < CAKISMA_PX - 0.5) && !engeller.some((e) => daireCarpar(n, e));
      // Birbirine 26 pt'den yakın pinlerin kümeleri (bağlı bileşenler).
      const kumeler: HaritaPini[][] = [];
      const kumede = new Set<string>();
      for (const p of [...serbest].sort((a, b) => a.id.localeCompare(b.id))) {
        if (kumede.has(p.id)) continue;
        const kume = [p];
        kumede.add(p.id);
        for (let i = 0; i < kume.length; i += 1) {
          for (const q of serbest) {
            if (kumede.has(q.id) || uzak(kume[i], q) >= CAKISMA_PX) continue;
            kume.push(q);
            kumede.add(q.id);
          }
        }
        kumeler.push(kume);
      }
      // KK1–KK2: hepsi birbirine 26 pt'den yakın küme kendi ortasında merkez + 26 pt halkaya (8+ pinde 52 pt 2. kat; en çok 2 kat,
      // kayma ≤ 52 pt). Halkaya sığmayan ve zincir gibi yayılmış kümeler tek tek yerleşir.
      const tekler: HaritaPini[] = [];
      for (const kume of kumeler) {
        const sik = kume.length >= 2 && kume.every((a, i) => kume.every((b, j) => j <= i || uzak(a, b) < CAKISMA_PX));
        const halka = sik ? halkaya(kume, bos) : null;
        if (!halka) {
          tekler.push(...kume);
          continue;
        }
        for (const [pid, k] of halka) {
          yer.set(pid, k);
          konan.push(son(kume.find((p) => p.id === pid)!, k));
        }
      }
      // Tek tek: her pine ilk boş kayma (önce en çok 26 pt, sonra 39 / 52 pt); biri yer bulamazsa o pin başa alınıp yeniden denenir
      // (en çok 3 kez; çok kalabalıkta hız).
      const tekTek = (sira: readonly HaritaPini[]) => {
        const ara = new Map<string, Kayma>();
        const ek = [...konan];
        let yersiz: HaritaPini | null = null;
        for (const p of sira) {
          const bulunan = SERBEST_KAYMALAR.find((k) => bos(son(p, k), ek));
          yersiz ??= bulunan ? null : p;
          ara.set(p.id, bulunan ?? { dx: 0, dy: 0 });
          ek.push(son(p, ara.get(p.id)));
        }
        return { ara, yersiz };
      };
      let sira = [...tekler].sort((a, b) => a.id.localeCompare(b.id));
      let sonuc = tekTek(sira);
      for (let i = 1; i < Math.min(tekler.length, TEKRAR_EN_COK + 1) && sonuc.yersiz; i += 1) {
        const ilk = sonuc.yersiz;
        sira = [ilk, ...sira.filter((p) => p !== ilk)];
        sonuc = tekTek(sira);
      }
      // Tek tek sığmadı: her küme kendi ortasındaki 26 pt'lik altıgen ızgaraya (noktalar birbirinden ≥ 26 pt; kayma ≤ `sinir`),
      // ızgaraya düşmeyen pin yine tek tek.
      const izgara = (sinir: number) => {
        const ara = new Map<string, Kayma>();
        const ek = [...konan];
        let yersiz: HaritaPini | null = null;
        const disarida: HaritaPini[] = [];
        for (const kume of kumeler.filter((k) => tekler.includes(k[0])).sort((a, b) => b.length - a.length)) {
          const orta = kume.reduce((a, p) => ({ x: a.x + gercek.get(p.id)!.x / kume.length, y: a.y + gercek.get(p.id)!.y / kume.length }), { x: 0, y: 0 });
          const yaricap = Math.max(...kume.map((p) => Math.hypot(gercek.get(p.id)!.x - orta.x, gercek.get(p.id)!.y - orta.y))) + sinir;
          const atanan = halkayaAta(kume, altigenIzgara(orta, yaricap).filter((n) => bos(n, ek)), sinir);
          for (const p of kume) {
            const k = atanan.get(p.id);
            if (!k) disarida.push(p);
            else {
              ara.set(p.id, k);
              ek.push(son(p, k));
            }
          }
        }
        for (const p of disarida) {
          const bulunan = SERBEST_KAYMALAR.find((k) => bos(son(p, k), ek));
          yersiz ??= bulunan ? null : p;
          ara.set(p.id, bulunan ?? { dx: 0, dy: 0 });
          ek.push(son(p, ara.get(p.id)));
        }
        return { ara, yersiz };
      };
      if (sonuc.yersiz) {
        const iz = izgara(HALKA_EN_COK_KAYMA);
        if (!iz.yersiz) sonuc = iz;
      }
      const yersiz = sonuc.yersiz;
      if (!yersiz) {
        for (const [pid, k] of sonuc.ara) yer.set(pid, k);
        return { yer, carpan: null };
      }
      // 52 pt içinde yer yok: yerini kapatan başka grupla birleşilir (onun pinleri hapa girer, yer açılır).
      const carpan = engeller.find((e) => e.grup !== id && SERBEST_KAYMALAR.some((k) => daireCarpar(son(yersiz, k), e)))?.grup ?? null;
      if (carpan) return { yer, carpan };
      // Birleşecek grup da yok (52 pt içine sığmayacak kadar kalabalık): pinler üst üste binmesin diye ızgara 26 pt'lik adımlarla
      // büyür (#1057: tikliler gizlenmez, hapa girmez), en çok 104 pt'ye kadar (`KAYMA_EN_COK`); yine yer kalmayan pin gerçek
      // konumunda üst üste biner.
      let iz = sonuc;
      for (let sinir = HALKA_EN_COK_KAYMA + HALKA_ADIM; iz.yersiz && sinir <= KAYMA_EN_COK; sinir += HALKA_ADIM) iz = izgara(sinir);
      for (const [pid, k] of iz.ara) yer.set(pid, k);
      return { yer, carpan: null };
    };
    /**
     * #1093 KK1–KK2: kümeyi ortasındaki halkaya yerleştir — önce gereken kat (2–7 pin: merkez + 26 pt, 8+: 52 pt'ye kadar), boş
     * konum yetmezse 2. kat; her pin en yakın boş konuma, kayma en çok 52 pt. Sığmıyorsa null.
     */
    const halkaya = (kume: readonly HaritaPini[], bos: (n: Nokta) => boolean): Map<string, Kayma> | null => {
      const orta = kume.reduce((a, p) => ({ x: a.x + gercek.get(p.id)!.x / kume.length, y: a.y + gercek.get(p.id)!.y / kume.length }), { x: 0, y: 0 });
      const tum: Nokta[] = [];
      for (let kat = 0; kat <= HALKA_EN_COK_KAT; kat += 1) {
        tum.push(...halkaKati(kat).map((o) => ({ x: orta.x + o.x, y: orta.y + o.y })));
        if (kat < Math.min(HALKA_EN_COK_KAT, halkaKatSayisi(kume.length))) continue;
        const yer = halkayaAta(kume, tum.filter((n) => bos(n)));
        if (yer.size === kume.length) return yer;
      }
      return null;
    };
    /** Halka konumlarını pinlere dağıt: en kısa kayma önce (pin–konum çiftleri uzaklığa göre; eşitse konum sırası, kimlik). */
    const halkayaAta = (serbest: readonly HaritaPini[], bos: readonly Nokta[], sinir = HALKA_EN_COK_KAYMA) => {
      const ciftler = serbest.flatMap((p) => bos.map((n, i) => ({ p, n, i, d: Math.hypot(n.x - gercek.get(p.id)!.x, n.y - gercek.get(p.id)!.y) })));
      ciftler.sort((a, b) => a.d - b.d || a.i - b.i || a.p.id.localeCompare(b.p.id));
      const yer = new Map<string, Kayma>();
      const dolu = new Set<number>();
      for (const c of ciftler) {
        if (c.d > sinir + 0.05 || yer.has(c.p.id) || dolu.has(c.i)) continue;
        yer.set(c.p.id, { dx: yuvarla(c.n.x - gercek.get(c.p.id)!.x), dy: yuvarla(c.n.y - gercek.get(c.p.id)!.y) });
        dolu.add(c.i);
      }
      return yer;
    };
    for (const [id, grup] of sirali) {
      if (grup.length === 1 || (grup.length <= YELPAZE_EN_COK && grup.length >= 2)) {
        const takimlar = grup.length === 1 ? [[]] : YON_TAKIMLARI[grup.length];
        let secilen: Map<string, Kayma> | null = null;
        let carpan: string | null = null;
        for (const takim of takimlar) {
          const y = grup.length === 1 ? new Map<string, Kayma>() : yerlesim(grup, takim);
          const merkezler = grup.map((p) => son(p, y.get(p.id)));
          const kutular = merkezler.map((n) => daireKutusu(n));
          // Grubun kendi içi de ayrık olmalı (gerçek konumlar uzaksa yelpaze kendine binebilir).
          const icCakisma = merkezler.some((a, i) => merkezler.some((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) < CAKISMA_PX - 0.5));
          const carpisan = kutular.map((k) => engelVar(k, id)).find(Boolean);
          if (!icCakisma && !carpisan) {
            secilen = y;
            break;
          }
          if (carpisan && carpan === null) carpan = carpisan.grup;
        }
        if (secilen) {
          for (const [pid, k] of secilen) kayma.set(pid, k);
          for (const p of grup) engeller.push({ kutu: daireKutusu(son(p, secilen.get(p.id))), grup: id });
          continue;
        }
        if (carpan) {
          birles(id, carpan);
          birlesti = true;
          break;
        }
        // Grup kendi içinde ayrışamıyor (gerçek konumlar yelpazeye göre geniş) ve bir komşuya da binmiyor: tek tek boş yere, olmazsa
        // halkaya (#1093 KK1); yer yoksa çarptığı grupla birleşir.
        const { yer: tekYer, carpan: tekCarpan } = tekTekYaDaHalka(grup, id);
        if (tekCarpan) {
          birles(id, tekCarpan);
          birlesti = true;
          break;
        }
        for (const p of grup) {
          const k = tekYer.get(p.id);
          if (k && (k.dx !== 0 || k.dy !== 0)) kayma.set(p.id, k);
          engeller.push({ kutu: daireKutusu(son(p, k)), grup: id, merkez: son(p, k) });
        }
        continue;
      }
      // Kalabalık: tikli pinler yığına girmez; geri kalanı bölge hapı. Hapa en az iki pin kalmıyorsa hap yok, hepsi tek tek.
      const girenler = grup.filter((p) => !tikli(p));
      const hapVar = girenler.length >= 2;
      const serbest = hapVar ? grup.filter(tikli) : grup;
      // Serbest pinler: önce yelpaze (dörde kadar), tutmazsa her pin kendi boş yerine (en çok 26 pt), o da tutmazsa halka (#1093).
      // Kendi aralarında da, öbür gruplarla da çakışmazlar; halkada yer yoksa çarptıkları grupla birleşilir.
      let serbestYer: Map<string, Kayma> | null = null;
      for (const takim of YON_TAKIMLARI[serbest.length] ?? []) {
        const y = yerlesim(serbest, takim);
        const merkezler = serbest.map((p) => son(p, y.get(p.id)));
        const icCakisma = merkezler.some((a, i) => merkezler.some((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) < CAKISMA_PX - 0.5));
        if (!icCakisma && !serbest.some((p) => engeller.some((e) => daireCarpar(son(p, y.get(p.id)), e)))) {
          serbestYer = y;
          break;
        }
      }
      let serbestCarpan: string | null = null;
      if (!serbestYer) ({ yer: serbestYer, carpan: serbestCarpan } = tekTekYaDaHalka(serbest, id));
      if (serbestCarpan) {
        birles(id, serbestCarpan);
        birlesti = true;
        break;
      }
      for (const p of serbest) {
        const k = serbestYer.get(p.id);
        if (k && (k.dx !== 0 || k.dy !== 0)) kayma.set(p.id, k);
        engeller.push({ kutu: daireKutusu(son(p, k)), grup: id, tik: true, merkez: son(p, k) });
      }
      if (!hapVar) continue;
      const merkez = girenler.reduce((a, p) => ({ x: a.x + gercek.get(p.id)!.x / girenler.length, y: a.y + gercek.get(p.id)!.y / girenler.length }), { x: 0, y: 0 });
      // #1077 KK3: bölge ve ilçe adı yoksa hapta "yer" (sayı dairesiyle "6 yer"); kutu da bu metinle ölçülür.
      const ozelAd = o.yiginAdi(girenler.map((p) => p.id)).trim();
      const adsiz = !ozelAd;
      const ad = ozelAd || yiginAdsizMetni();
      const bos = HAP_KAYMALARI.map((k) => ({ x: merkez.x + k.x, y: merkez.y + k.y })).find((n) => !engeller.some((e) => (e.grup !== id || e.tik) && kutuCakisir(hapKutusu(n, ad), e.kutu)));
      let hapOnce = false;
      if (!bos) {
        // Hapın gidecek boş yeri yok: üstüne bindiği yerleşmiş grup hapa katılır (tiklileri serbest kalır), baştan yerleşilir.
        const engel = engeller.find((e) => e.grup !== id && kutuCakisir(hapKutusu(merkez, ad), e.kutu));
        if (engel) {
          birles(id, engel.grup);
          birlesti = true;
          break;
        }
        // #1093: yalnız grubun kendi tiklileri yer bırakmıyor: hap ortada kalır, tikliler hapa binmeyen yere yeniden yerleşir.
        for (let i = engeller.length - 1; i >= 0; i -= 1) if (engeller[i].grup === id && engeller[i].tik) engeller.splice(i, 1);
        engeller.push({ kutu: hapKutusu(merkez, ad), grup: id });
        hapOnce = true;
        const yeniden = tekTekYaDaHalka(serbest, id);
        if (yeniden.carpan) {
          birles(id, yeniden.carpan);
          birlesti = true;
          break;
        }
        for (const p of serbest) {
          const k = yeniden.yer.get(p.id);
          if (k && (k.dx !== 0 || k.dy !== 0)) kayma.set(p.id, k);
          else kayma.delete(p.id);
          engeller.push({ kutu: daireKutusu(son(p, k)), grup: id, tik: true, merkez: son(p, k) });
        }
      }
      const yer = bos ?? merkez;
      // Hapa binen (henüz yerleşmemiş) pinler hapa katılsın: hap kutusuna binen her grup bu grupla birleşir.
      const kutu = hapKutusu(yer, ad);
      const binen = adaylar.find((p) => kok(p.id) !== id && !tikli(p) && !engeller.some((e) => e.grup === kok(p.id)) && kutuCakisir(kutu, daireKutusu(gercek.get(p.id)!)));
      if (binen) {
        birles(id, binen.id);
        birlesti = true;
        break;
      }
      if (!hapOnce) engeller.push({ kutu, grup: id });
      yiginlar.push({ kimlik: [...girenler].map((p) => p.id).sort()[0], uyeler: girenler, merkez: yer, ad, adsiz });
    }
    if (!birlesti) break;
  }

  const yiginda = new Set(yiginlar.flatMap((y) => y.uyeler.map((p) => p.id)));
  const cikti: HaritaPini[] = [];
  const kuyruklar: HaritaPini[] = [];
  const yiginPinleri: HaritaPini[] = [];
  const yiginKonumlari = new Map<string, Konum[]>();
  const uyeler = new Map<string, HaritaPini[]>();
  const adsizlar = new Set<string>();
  const konumu = (n: Nokta): Konum => ({ lat: -n.y / pxLat, lng: n.x / pxLng });
  for (const y of yiginlar) {
    const pin = yiginPin(y.kimlik, konumu(y.merkez), y.ad, y.uyeler.length, y.adsiz);
    if (y.adsiz) adsizlar.add(pin.id);
    yiginKonumlari.set(pin.id, y.uyeler.map((p) => p.konum));
    uyeler.set(pin.id, y.uyeler);
    yiginPinleri.push(pin);
  }
  for (const p of o.pinler) {
    if (yiginda.has(p.id)) continue;
    const k = kayma.get(p.id);
    if (!k || (k.dx === 0 && k.dy === 0)) {
      cikti.push(p);
      continue;
    }
    cikti.push({ ...p, konum: { lat: p.konum.lat - k.dy / pxLat, lng: p.konum.lng + k.dx / pxLng } });
    kuyruklar.push(kuyrukPini(p.id, p.konum, k));
  }
  // Kuyruklar en altta (pinZ 0), yığınlar bölge hapı sırasında.
  return { pinler: [...kuyruklar, ...cikti, ...yiginPinleri], yiginlar: yiginKonumlari, uyeler, adsizlar, pxLng, pxLat };
}

/** #1077 KK3: adsız yığın hapının metni ("· 6" değil; sayı dairesinin yanında "yer" → "6 yer"). */
export const yiginAdsizMetni = () => t('kesfet.v39.yiginAdsiz');

/**
 * #1141: yığın hapının adı ("Merkez"), yığındaki yerlerin bulunduğu bölgeden. Yığındaki her yer bir oy verir: bir bölgedeyse o
 * bölgenin adına, hiçbir bölgede değilse (#975 ince grup, "Tüm {il}"de kalan yer) kendi ilçesine; ilçesiz yer oy vermez. En çok
 * oy alan ad seçilir; eşitlikte önce şehir merkezi ("Merkez" adı: Merkez bölgesi ya da bölgesiz Merkez ilçesi), sonra bölge sırası
 * (`bolgeler`), sonra en önemli yer (`no`). Hiç ad yoksa boş (#1077 KK3: "N yer").
 * Önceden yalnız bölgedeki yerler sayılıyor, hiçbiri bölgede değilse yığının İLK pininin ilçesi alınıyordu (pin sırası `no`).
 * Merkezdeki yığına sırası önde olan başka ilçeli bir il satırı girince (ör. bolu.json #6 "Mengen", kanvasta merkezde) hap o
 * ilçenin adını alıyordu; yer listeye eklenince (tikli) yığından çıktığı için ad, gezide o yerin olup olmamasına göre
 * değişiyordu ("5 Merkez" ↔ "6 Mengen"). Artık her yer sayılır; tek bir yer çoğunluğu çevirmez, sıra adı belirlemez.
 */
export function yiginAdiSec(
  yerIdleri: readonly string[],
  bolgeler: readonly { ad: string; yerler: readonly string[] }[],
  yerler: readonly { place_id: string; ilce: string | null; no: number }[],
): string {
  const bolgesi = new Map<string, number>();
  bolgeler.forEach((b, i) => {
    for (const id of b.yerler) if (!bolgesi.has(id)) bolgesi.set(id, i);
  });
  const yerIle = new Map(yerler.map((y) => [y.place_id, y] as const));
  type Oy = { ad: string; n: number; sira: number; no: number };
  const oylar = new Map<string, Oy>();
  for (const id of yerIdleri) {
    const bi = bolgesi.get(id);
    const y = yerIle.get(id);
    const ad = bi !== undefined ? bolgeler[bi].ad : (y?.ilce ?? '').trim();
    if (!ad) continue;
    const anahtar = ad.toLocaleLowerCase('tr');
    const sira = bi ?? Number.POSITIVE_INFINITY;
    const no = y?.no ?? Number.POSITIVE_INFINITY;
    const o = oylar.get(anahtar);
    if (!o) oylar.set(anahtar, { ad, n: 1, sira, no });
    else {
      o.n += 1;
      // Bölge adıyla ilçe adı aynıysa ("Merkez") bölgenin yazımı kalır.
      if (bi !== undefined && sira < o.sira) o.ad = ad;
      o.sira = Math.min(o.sira, sira);
      o.no = Math.min(o.no, no);
    }
  }
  const once = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
  const merkezAnahtari = t('kesfet.v24.merkez').toLocaleLowerCase('tr');
  const merkezde = (o: Oy) => (o.ad.toLocaleLowerCase('tr') === merkezAnahtari ? 0 : 1);
  const [ilk] = [...oylar.values()].sort((a, b) => b.n - a.n || merkezde(a) - merkezde(b) || once(a.sira, b.sira) || once(a.no, b.no));
  return ilk?.ad ?? '';
}

function yiginPin(kimlik: string, konum: Konum, ad: string, n: number, adsiz: boolean): HaritaPini {
  // Adsız hap ekran okuyucuda yalnız sayıyla ("6 yer, yakınlaştırmak için dokun"); "yer, 6 yer" değil.
  return yiginPini({ kimlik, konum, ad: adsiz ? yiginAdsizMetni() : ad, sayi: n, erisim: adsiz ? t('kesfet.v18.kumeEtiket', { n }) : t('kesfet.v32.kumeEtiket', { ad, n }) });
}

/**
 * KK1 · KK2 · D3: seçim yığını ve hapı yeniden dağıtmaz — yalnız seçilen pin yığındaysa yığından çıkar; gerisi yerinde. Çıkan pin
 * gerçek konumundan 26 pt (yukarı, olmazsa aşağı / sola / sağa, sonra ara yönler ve 13 pt) kuyrukla, komşu pinlerden ≥ 26 pt uzağa
 * kayar (26 pt içinde yoksa 52 pt'ye kadar; #1093); seçili görünümün kutusu (`kategoriSeciliKutusu`, 34 pt daire + ad hapı) hapa
 * biniyorsa hap 100 pt içinde kayar. Hapta tek yer kalırsa hap kalkar, iki pin sola / sağa (olmazsa üst / alt ya da ayrı boş
 * yerlere) ayrılır. Boş yer hiç yoksa (komşular kaymaz) en az binen yer seçilir; seçili kutu hapa en çok 4 pt biner (KK4).
 * Seçili pin yığında değilse kaymaz (#1093, Ürün kararı: dokunulan pin parmağın altında kalır); yalnız ona binen hap 100 pt içinde
 * kayar, yer yoksa hap seçili kutunun altında kalır (seçili pin en üstte). Değişiklik yoksa aynı sonuç döner (yeni nesne yok).
 */
export function seciliyiAyir(a: Ayrisma, seciliId: string | null | undefined): Ayrisma {
  if (!seciliId || a.uyeler.size === 0) return a;
  const hapId = [...a.uyeler.entries()].find(([, u]) => u.some((p) => p.id === seciliId))?.[0];
  if (!hapId) return haplariSeciliden(a, seciliId, false);
  const uyeler = a.uyeler.get(hapId)!;
  const secili = uyeler.find((p) => p.id === seciliId)!;
  const kalan = uyeler.filter((p) => p.id !== seciliId);
  const hap = a.pinler.find((p) => p.id === hapId)!;
  const xy = (k: Konum): Nokta => ({ x: k.lng * a.pxLng, y: -k.lat * a.pxLat });
  const konumu = (n: Nokta): Konum => ({ lat: -n.y / a.pxLat, lng: n.x / a.pxLng });
  const g = xy(secili.konum);
  const s = kategoriSeciliKutusu(secili);
  const seciliKutu = (k: Kayma): Kutu => ({ x1: g.x + k.dx - s.sol, y1: g.y + k.dy - s.yari, x2: g.x + k.dx + s.sag, y2: g.y + k.dy + s.yari });
  const ad = hap.hapMetin ?? '';
  const ilkYer = xy(hap.konum);
  // Hapın yeni yeri: seçili görünüme, öbür pinlere ve haplara binmeyen ilk aday (önce yerinde, sonra aşağı / yukarı / yana).
  const digerKutular = a.pinler.filter((p) => p.id !== hapId && (p.tur === 'kategori' || p.tur === 'bolge')).map((p) => (p.tur === 'bolge' ? hapKutusu(xy(p.konum), p.hapMetin ?? '') : daireKutusu(xy(p.konum))));
  // KK1: yığından çıkan pin de komşu pinlerden ≥ 26 pt uzakta, öbür haplara binmeden durur.
  const komsular = a.pinler.filter((p) => p.tur === 'kategori').map((p) => xy(p.konum));
  const digerHaplar = a.pinler.filter((p) => p.id !== hapId && p.tur === 'bolge').map((p) => hapKutusu(xy(p.konum), p.hapMetin ?? ''));
  // #1101 KK1 · KK3: öbür haplar (v32 bölge hapları dahil) ve otel pini engel; seçili pin bunlara binmez.
  // Sabit engeller (seçimde kaymazlar): v32 bölge hapları (yığın hapı olmayan) ve otel pini.
  const otelKutulari = a.pinler.filter(otelMi).map((p) => {
    const n = xy(p.konum);
    return pinKutusu(p, n.x, n.y);
  });
  const sabitKutular = [...a.pinler.filter((p) => p.tur === 'bolge' && !a.uyeler.has(p.id)).map((p) => hapKutusu(xy(p.konum), p.hapMetin ?? '')), ...otelKutulari];
  // `digerHaplar` v32 bölge haplarını zaten içerir; otel bir kez eklenir.
  const engelKutulari = [...digerHaplar, ...otelKutulari];
  const bosMu = (n: Nokta) => komsular.every((m) => Math.hypot(m.x - n.x, m.y - n.y) >= CAKISMA_PX) && !engelKutulari.some((h) => kutuCakisir(h, daireKutusu(n)));
  // #1077 KK4: seçili pin 34 pt daire + ad hapıyla ölçülür — hiçbir komşu daire seçili görünümün altında kalmayan adaylar önce
  // denenir (aynı sırada); yoksa eski kural (daireler ≥ 26 pt). 52 pt sınırı ve sabit engeller (#1101) önceliğini korur.
  const altindaKalmaz = (n: Nokta) => !komsular.some((m) => komsuSeciliyeBiner(n, s, m));
  const seciliOnce = (kaymalar: readonly Kayma[]) => [...kaymalar.filter((y) => altindaKalmaz(yer(secili, y))), ...kaymalar.filter((y) => !altindaKalmaz(yer(secili, y)))];
  const enYakin = (n: Nokta) => Math.min(Infinity, ...komsular.map((m) => Math.hypot(m.x - n.x, m.y - n.y)));
  const yer = (p: HaritaPini, k: Kayma): Nokta => ({ x: xy(p.konum).x + k.dx, y: xy(p.konum).y + k.dy });
  // Önce yukarı (olmazsa aşağı / sola / sağa), sonra öbür yönler; en son yerinde.
  const yonler = [...[270, 90, 180, 0, 225, 315, 135, 45, 202.5, 337.5, 157.5, 22.5, 247.5, 292.5, 112.5, 67.5].map(yonKaymasi), ...TEK_KAYMALAR.slice(TEK_YONLER.length + 1), TEK_KAYMALAR[0]];
  let k: Kayma = yonler[0];
  let hapYeri = ilkYer;
  /** Hapta tek yer kalınca iki pinin kayması (seçili, öbürü). */
  let ikili: [Kayma, Kayma] | null = null;
  // #1093 KK4 · #1101 KK1: önce seçili kutusu öbür haplara (v32 bölge hapları dahil) ve otele de binmeyen yer.
  const kutuTemiz = (y: Kayma) => !engelKutulari.some((h) => kutuCakisir(seciliKutu(y), h));
  // Seçili kutu sabit engellere (v32 bölge hapı, otel) binmiyor; yığın hapları seçimde kayabilir (`haplariSeciliden`).
  const sabitTemiz = (y: Kayma) => !sabitKutular.some((h) => kutuCakisir(seciliKutu(y), h));
  if (kalan.length >= 2) {
    const hapAdaylari = new Map<Kayma, Nokta | undefined>();
    const hapAdayi = (y: Kayma) => {
      if (!hapAdaylari.has(y))
        hapAdaylari.set(
          y,
          SECIM_HAP_KAYMALARI.map((h) => ({ x: ilkYer.x + h.x, y: ilkYer.y + h.y })).find((n) => {
            const hk = hapKutusu(n, ad);
            return !kutuCakisir(seciliKutu(y), hk) && !digerKutular.some((d) => kutuCakisir(d, hk));
          }),
        );
      return hapAdaylari.get(y);
    };
    // #1118 KK1: hap seçili kutuya binmeden yer bulamıyorsa, seçili kutuya en çok 4 pt (`SECILI_HAP_ORTUSME_EN_COK`, #1099)
    // binen, öbür pinlere ve haplara binmeyen en az örtüşen yeri (eşitse hapın en kısa kayması).
    const payliHapAdaylari = new Map<Kayma, Nokta | undefined>();
    const payliHapAdayi = (y: Kayma) => {
      if (!payliHapAdaylari.has(y)) {
        let en: Nokta | undefined;
        let enD = Infinity;
        let enKayma = Infinity;
        for (const h of SECIM_HAP_KAYMALARI) {
          const n = { x: ilkYer.x + h.x, y: ilkYer.y + h.y };
          const hk = hapKutusu(n, ad);
          const d = ortusmeDerinligi(seciliKutu(y), hk);
          const kayma = Math.hypot(h.x, h.y);
          if (d > SECILI_HAP_ORTUSME_EN_COK || d > enD || (d === enD && kayma >= enKayma) || digerKutular.some((x) => kutuCakisir(x, hk))) continue;
          en = n;
          enD = d;
          enKayma = kayma;
        }
        payliHapAdaylari.set(y, en);
      }
      return payliHapAdaylari.get(y);
    };
    // Komşulardan 26 pt uzak yer yoksa (seçim öbür pinleri kaydırmaz, D3) en az binen aday: en yakın komşusu en uzak olan.
    const enIyi = (adaylar: readonly Kayma[]) => adaylar.reduce<Kayma | undefined>((en, y) => (en && enYakin(yer(secili, en)) >= enYakin(yer(secili, y)) ? en : y), undefined);
    const hapsiz = (y: Kayma) => !engelKutulari.some((h) => kutuCakisir(h, daireKutusu(yer(secili, y))));
    // #1101 KK1 · KK4: yakından uzağa — 26 pt, 39 / 52 pt, sonra 65–104 pt (`KAYMA_EN_COK`).
    const yakin = seciliOnce([...yonler, ...GENIS_KAYMALAR]);
    const tum = [...yakin, ...UZAK_KAYMALAR];
    const ilk = (kaymalar: readonly Kayma[], kosul: (y: Kayma) => boolean, hapi: (y: Kayma) => Nokta | undefined = hapAdayi) =>
      kaymalar.find((x) => bosMu(yer(secili, x)) && kosul(x) && hapi(x));
    // #1118 KK1 — sıra (komşulardan ≥ 26 pt uzak adaylar; otel ve v32 bölge hapı her adımda engel, `sabitTemiz`):
    // 1. 52 pt içinde temiz yer: kalan yığın hapı seçili kutuya binmeden yer bulur (önce hiçbir hapa binmeyen, sonra yalnız öbür
    //    yığın haplarına binen; onlar `haplariSeciliden` ile kayar).
    // 2. 52 pt içinde kalan yığın hapı seçili kutuya en çok 4 pt binen yer (#1099 payı; seçili pin üstte).
    // 3. 65–104 pt halkası (aynı iki koşul). En son (yalnız yığın hapına binen) herhangi bir boş yer.
    const secim =
      ilk(yakin, kutuTemiz) ??
      ilk(yakin, sabitTemiz) ??
      ilk(yakin, kutuTemiz, payliHapAdayi) ??
      ilk(yakin, sabitTemiz, payliHapAdayi) ??
      ilk(UZAK_KAYMALAR, kutuTemiz) ??
      ilk(UZAK_KAYMALAR, sabitTemiz) ??
      ilk(tum, () => true);
    if (secim) {
      k = secim;
      hapYeri = hapAdayi(secim) ?? payliHapAdayi(secim)!;
    } else {
      // D3: hap seçili kutuya binmeyen bir yer bulamıyorsa yerinde kalır; seçili pin ona binmeyen, komşulardan ≥ 26 pt uzak bir yön
      // arar (#1101: 104 pt'ye kadar). O da yoksa en az binen aday (hap kayarak ya da yerinde).
      const hk = hapKutusu(ilkYer, ad);
      const hapaBinmez = (y: Kayma) => !kutuCakisir(seciliKutu(y), hk);
      // Hiçbir yön hapa binmeden olmuyorsa haplarla en az örtüşen (derinlik; eşitse en yakın komşusu en uzak) yön; seçili pin üstte.
      const derinlik = (y: Kayma) => Math.max(ortusmeDerinligi(seciliKutu(y), hk), ...digerHaplar.map((h) => ortusmeDerinligi(seciliKutu(y), h)));
      const yerindeHapla = tum.find((y) => hapaBinmez(y) && kutuTemiz(y) && bosMu(yer(secili, y))) ?? tum.find((y) => hapaBinmez(y) && bosMu(yer(secili, y)));
      const kayanHapla = yerindeHapla ? undefined : enIyi(tum.filter((y) => hapAdayi(y) && hapsiz(y)));
      if (kayanHapla) hapYeri = hapAdayi(kayanHapla)!;
      k =
        yerindeHapla ??
        kayanHapla ??
        enIyi(tum.filter((y) => hapaBinmez(y) && hapsiz(y))) ??
        tum.reduce((en, y) => (derinlik(y) < derinlik(en) || (derinlik(y) === derinlik(en) && enYakin(yer(secili, y)) > enYakin(yer(secili, en))) ? y : en));
    }
  } else {
    // Hapta tek yer kaldı: hap kalkar, iki pin sola / sağa (olmazsa üst / alta, olmazsa ayrı ayrı boş yere) ayrılır.
    const obur = kalan[0];
    const ikisiBos = (ks: Kayma, ko: Kayma) => {
      const n1 = yer(secili, ks);
      const n2 = yer(obur, ko);
      return Math.hypot(n1.x - n2.x, n1.y - n2.y) >= CAKISMA_PX && bosMu(n1) && bosMu(n2);
    };
    const soldaSecili = xy(secili.konum).x < xy(obur.konum).x || (xy(secili.konum).x === xy(obur.konum).x && secili.id.localeCompare(obur.id) < 0);
    const ciftler: [Kayma, Kayma][] = [
      [yonKaymasi(soldaSecili ? 180 : 0), yonKaymasi(soldaSecili ? 0 : 180)],
      [yonKaymasi(270), yonKaymasi(90)],
      [yonKaymasi(90), yonKaymasi(270)],
    ];
    // #1093: 26 pt içinde iki boş yer yoksa halkanın 2. katına kadar (52 pt).
    const tumKaymalar = [...TEK_KAYMALAR, ...GENIS_KAYMALAR];
    const ikinci = (kaymalar: readonly Kayma[], uygun: (ks: Kayma, ko: Kayma) => boolean): [Kayma, Kayma] | undefined => {
      for (const ks of kaymalar) {
        const ko = kaymalar.find((y) => uygun(ks, y));
        if (ko) return [ks, ko];
      }
      return undefined;
    };
    // #1101 KK1: ikisi de boş çiftler arasında önce seçili kutusu haplara ve otele binmeyen, sonra sabit engellere binmeyen.
    // #1077 KK4: `siki` — öbür pin ve komşular seçili görünümün (34 pt daire + ad hapı) altında kalmaz.
    const ikiliAra = (secTemiz: (y: Kayma) => boolean, siki = false) => {
      const uygun = (ks: Kayma, ko: Kayma) => secTemiz(ks) && ikisiBos(ks, ko) && (!siki || (altindaKalmaz(yer(secili, ks)) && !komsuSeciliyeBiner(yer(secili, ks), s, yer(obur, ko))));
      return ciftler.find(([x, y]) => uygun(x, y)) ?? ikinci(TEK_KAYMALAR, uygun) ?? ikinci(tumKaymalar, uygun);
    };
    ikili = ikiliAra(kutuTemiz, true) ?? ikiliAra(kutuTemiz) ?? ikiliAra(sabitTemiz, true) ?? ikiliAra(sabitTemiz) ?? ikiliAra(() => true) ?? null;
    // Boş yer yoksa en az binen çift (en yakın komşu / birbirine uzaklık en büyük).
    if (!ikili) {
      const pay = ([ks, ko]: [Kayma, Kayma]) => {
        const n1 = yer(secili, ks);
        const n2 = yer(obur, ko);
        const hapa = [n1, n2].some((n) => engelKutulari.some((h) => kutuCakisir(h, daireKutusu(n))));
        return Math.min(Math.hypot(n1.x - n2.x, n1.y - n2.y), enYakin(n1), enYakin(n2)) - (hapa ? 1000 : 0);
      };
      ikili = ciftler[0];
      for (const ks of tumKaymalar) for (const ko of tumKaymalar) if (pay([ks, ko]) > pay(ikili)) ikili = [ks, ko];
    }
  }
  const yeniPinler: HaritaPini[] = [];
  const yiginlar = new Map(a.yiginlar);
  const yeniUyeler = new Map(a.uyeler);
  yeniUyeler.delete(hapId);
  yiginlar.delete(hapId);
  const kaydir = (p: HaritaPini, ky: Kayma) => {
    yeniPinler.unshift(kuyrukPini(p.id, p.konum, ky));
    yeniPinler.push({ ...p, konum: { lat: p.konum.lat - ky.dy / a.pxLat, lng: p.konum.lng + ky.dx / a.pxLng } });
  };
  for (const p of a.pinler) {
    if (p.id !== hapId) {
      yeniPinler.push(p);
      continue;
    }
    if (kalan.length >= 2) {
      yeniPinler.push({ ...yiginPin(hapId.slice(2), konumu(hapYeri), ad, kalan.length, !!a.adsizlar?.has(hapId)), id: hapId });
      yiginlar.set(hapId, kalan.map((x) => x.konum));
      yeniUyeler.set(hapId, kalan);
    }
  }
  if (kalan.length >= 2) kaydir(secili, k);
  else if (ikili) {
    for (const [p, ky] of [
      [secili, ikili[0]],
      [kalan[0], ikili[1]],
    ] as const) {
      if (ky.dx === 0 && ky.dy === 0) yeniPinler.push(p);
      else kaydir(p, ky);
    }
  }
  return haplariSeciliden({ ...a, pinler: yeniPinler, yiginlar, uyeler: yeniUyeler }, seciliId, true, new Map([[hapId, ilkYer]]));
}

/**
 * D2: seçili görünümün kutusu (34 pt daire + ad hapı) bir yığın hapına biniyorsa hap boş bir yere kayar (üyeleri değişmez; D3).
 * Değişiklik yoksa aynı sonuç. `yigindan`: seçili pin bu seçimde yığından çıktı mı (çıkmadıysa seçili pin kaymaz, yalnız haplar).
 */
function haplariSeciliden(a: Ayrisma, seciliId: string, yigindan: boolean, kokenler: ReadonlyMap<string, Nokta> = new Map()): Ayrisma {
  const secili = a.pinler.find((p) => p.id === seciliId && p.tur === 'kategori');
  if (!secili) return a;
  const xy = (k: Konum): Nokta => ({ x: k.lng * a.pxLng, y: -k.lat * a.pxLat });
  /** Hapın seçimden önceki yeri: kayma buradan en çok 100 pt (D3). */
  const koken = (hap: HaritaPini) => kokenler.get(hap.id) ?? xy(hap.konum);
  const g = xy(secili.konum);
  const s = kategoriSeciliKutusu(secili);
  const seciliKutu: Kutu = { x1: g.x - s.sol, y1: g.y - s.yari, x2: g.x + s.sag, y2: g.y + s.yari };
  let pinler = a.pinler;
  for (const hap of a.pinler.filter((p) => p.tur === 'bolge' && a.uyeler.has(p.id))) {
    const ad = hap.hapMetin ?? '';
    const yer = xy(hap.konum);
    if (!kutuCakisir(seciliKutu, hapKutusu(yer, ad))) continue;
    const digerleri = pinler.filter((p) => p.id !== hap.id && p.id !== seciliId && (p.tur === 'kategori' || p.tur === 'bolge')).map((p) => (p.tur === 'bolge' ? hapKutusu(xy(p.konum), p.hapMetin ?? '') : daireKutusu(xy(p.konum))));
    const k0 = koken(hap);
    const adaylar = SECIM_HAP_KAYMALARI.map((h) => ({ x: k0.x + h.x, y: k0.y + h.y })).filter((n) => !digerleri.some((d) => kutuCakisir(d, hapKutusu(n, ad))));
    // Binmeyen yer yoksa (#1093 KK4) seçili kutuyla en az örtüşen yer; seçili pin üstte kalır.
    const derinlik = (n: Nokta) => ortusmeDerinligi(seciliKutu, hapKutusu(n, ad));
    const bos = adaylar.find((n) => !kutuCakisir(seciliKutu, hapKutusu(n, ad))) ?? adaylar.reduce<Nokta | undefined>((en, n) => (en && derinlik(en) <= derinlik(n) ? en : n), undefined);
    if (!bos || derinlik(bos) >= derinlik(yer)) continue;
    pinler = pinler.map((p) => (p.id === hap.id ? { ...p, konum: { lat: -bos.y / a.pxLat, lng: bos.x / a.pxLng } } : p));
  }
  pinler = seciliyiHaptanCek(a, pinler, secili, koken, yigindan);
  return pinler === a.pinler ? a : { ...a, pinler };
}

/** #1093 KK4: seçili kutu bir yığın hapına bu kadardan (pt, örtüşme derinliği) çok binmez; seçili pin üstte kalır. */
export const SECILI_HAP_ORTUSME_EN_COK = 4;

/**
 * #1093 KK4: haplar tek başına kayıp yer açamadıysa ve seçili kutu bir hapa hâlâ 4 pt'den çok biniyorsa seçili pin ile haplar birlikte
 * aranır: seçili pin gerçek konumundan kuyrukla (yerinde, 26 pt, olmazsa 39 / 52 pt) komşulardan ≥ 26 pt uzağa geçer; ona binen her
 * hap kendi yerinden en çok 100 pt (D3) öbür pinlere ve haplara binmeyen, seçili kutuyla en az örtüşen yere kayar. Örtüşmesi 0 olan
 * ilk (en kısa kayma) seçilir; yoksa en az örtüşen. Öbür pinler yerinde. Daha iyisi yoksa olduğu gibi.
 * Yalnız yığından çıkan seçili pin kayar (`yigindan`); yığında olmayan seçili pin yerinde kalır, yalnız haplar aranır (#1093: bu
 * durumda hap seçili kutunun altında kalabilir, 4 pt sınırı yok).
 */
function seciliyiHaptanCek(a: Ayrisma, pinler: HaritaPini[], secili: HaritaPini, koken: (hap: HaritaPini) => Nokta, yigindan: boolean): HaritaPini[] {
  const xy = (k: Konum): Nokta => ({ x: k.lng * a.pxLng, y: -k.lat * a.pxLat });
  const konumu = (n: Nokta): Konum => ({ lat: -n.y / a.pxLat, lng: n.x / a.pxLng });
  const s = kategoriSeciliKutusu(secili);
  const kutusu = (n: Nokta): Kutu => ({ x1: n.x - s.sol, y1: n.y - s.yari, x2: n.x + s.sag, y2: n.y + s.yari });
  const haplar = pinler.filter((p) => p.tur === 'bolge' && a.uyeler.has(p.id));
  const hapKutusuP = (p: HaritaPini, n: Nokta = xy(p.konum)) => hapKutusu(n, p.hapMetin ?? '');
  const simdi = xy(pinlerdeki(pinler, secili.id).konum);
  const simdiDerinlik = Math.max(0, ...haplar.map((h) => ortusmeDerinligi(kutusu(simdi), hapKutusuP(h))));
  if (simdiDerinlik <= SECILI_HAP_ORTUSME_EN_COK) return pinler;
  const kuyrukId = `${KUYRUK_PIN_ON}${secili.id}`;
  const kuyruk = pinler.find((p) => p.id === kuyrukId);
  const gercekKonum = kuyruk ? kuyruk.konum : secili.konum;
  const gercek = xy(gercekKonum);
  const komsuPinler = pinler.filter((p) => p.tur === 'kategori' && p.id !== secili.id);
  const komsular = komsuPinler.map((p) => xy(p.konum));
  const komsuKutulari = komsular.map((n) => daireKutusu(n));
  const ozel = pinler.filter((p) => p.tur === 'bolge' && !a.uyeler.has(p.id)).map((p) => hapKutusuP(p));
  /** Seçili pin `n`'deyken binen hapları kaydır; sonuç: en büyük örtüşme ve hapların yeni yerleri. */
  const dene = (n: Nokta): { derinlik: number; yerler: Map<string, Nokta> } => {
    const sk = kutusu(n);
    const yerler = new Map(haplar.map((h) => [h.id, xy(h.konum)] as const));
    let enDerin = 0;
    for (const h of haplar) {
      const once = ortusmeDerinligi(sk, hapKutusuP(h));
      if (once === 0) continue;
      const engel = [...komsuKutulari, daireKutusu(n), ...ozel, ...haplar.filter((x) => x.id !== h.id).map((x) => hapKutusuP(x, yerler.get(x.id)))];
      const k0 = koken(h);
      let en: Nokta | null = null;
      let enD = once;
      for (const o of SECIM_HAP_KAYMALARI) {
        const m = { x: k0.x + o.x, y: k0.y + o.y };
        const hk = hapKutusuP(h, m);
        const d = ortusmeDerinligi(sk, hk);
        if (d >= enD || engel.some((e) => kutuCakisir(e, hk))) continue;
        en = m;
        enD = d;
        if (d === 0) break;
      }
      if (en) yerler.set(h.id, en);
      enDerin = Math.max(enDerin, enD);
    }
    return { derinlik: enDerin, yerler };
  };
  // #1101 KK1 · KK3: seçili kutu v32 bölge hapına (`ozel`) ve otel pinine binmeyen aday önce gelir; bunlara binen aday binmeyenin
  // yerini hiç almaz (örtüşme derinliği daha az olsa da). Binmeyenler arasında en az örtüşen seçilir.
  const sabit = [
    ...ozel,
    ...pinler.filter(otelMi).map((p) => {
      const n = xy(p.konum);
      return pinKutusu(p, n.x, n.y);
    }),
  ];
  const sabitCarpar = (n: Nokta) => sabit.some((e) => kutuCakisir(kutusu(n), e));
  const adaylar = (yigindan ? [{ dx: 0, dy: 0 }, ...SERBEST_KAYMALAR] : [])
    .filter((k) => komsular.every((m) => Math.hypot(m.x - gercek.x - k.dx, m.y - gercek.y - k.dy) >= CAKISMA_PX))
    .map((k) => ({ k, carpar: sabitCarpar({ x: gercek.x + k.dx, y: gercek.y + k.dy }) }))
    // #1077 KK4: aynı sınıfta komşu daireyi seçili görünümün (34 pt daire + ad hapı) altında bırakmayan aday önce.
    .map((o) => ({ ...o, alt: komsular.some((m) => komsuSeciliyeBiner({ x: gercek.x + o.k.dx, y: gercek.y + o.k.dy }, s, m)) }))
    .sort((x, y) => Number(x.carpar) - Number(y.carpar) || Number(x.alt) - Number(y.alt));
  let en: { k: Kayma | null; derinlik: number; yerler: Map<string, Nokta>; carpar: boolean } = { k: null, ...dene(simdi), carpar: sabitCarpar(simdi) };
  for (const { k, carpar } of adaylar) {
    // Adaylar binmeyenler önce sıralı: elde binmeyen bir yer varken binen adaylara geçilmez.
    if (carpar && !en.carpar) break;
    if (en.derinlik === 0 && en.carpar === carpar) break;
    const r = dene({ x: gercek.x + k.dx, y: gercek.y + k.dy });
    if ((en.carpar && !carpar) || r.derinlik < en.derinlik) en = { k, ...r, carpar };
  }
  if (en.derinlik >= simdiDerinlik) return pinler;
  const secim = en.k;
  let yeni = pinler.map((p) => {
    const hy = en.yerler.get(p.id);
    if (hy && p.tur === 'bolge') return { ...p, konum: konumu(hy) };
    if (secim && p.id === secili.id) return { ...p, konum: { lat: gercekKonum.lat - secim.dy / a.pxLat, lng: gercekKonum.lng + secim.dx / a.pxLng } };
    return p;
  });
  if (!secim) return yeni;
  yeni = yeni.filter((p) => p.id !== kuyrukId);
  return secim.dx === 0 && secim.dy === 0 ? yeni : [kuyrukPini(secili.id, gercekKonum, secim), ...yeni];
}
const pinlerdeki = (pinler: readonly HaritaPini[], id: string) => pinler.find((p) => p.id === id)!;

/** #1118: seçili pinin kuyruğu 52 pt'yi (`HALKA_EN_COK_KAYMA`) aşıyorsa o kuyruk (uzak kayma); değilse null. */
export function seciliUzakKuyrugu(a: Ayrisma, seciliId: string | null | undefined): HaritaPini | null {
  if (!seciliId) return null;
  const k = a.pinler.find((p) => p.id === `${KUYRUK_PIN_ON}${seciliId}`);
  return k?.kuyruk && Math.hypot(k.kuyruk.dx, k.kuyruk.dy) > HALKA_EN_COK_KAYMA + 0.05 ? k : null;
}

/**
 * #1118 KK3: uzak kaymada seçili pinin gerçek konum noktası (`kuyrukNoktasiPini`, yığın hapının üstünde). Kayma ≤ 52 pt ise null:
 * nokta pinin yanında, kuyruk olduğu gibi.
 */
export function seciliGercekNoktasi(a: Ayrisma, seciliId: string | null | undefined): HaritaPini | null {
  const k = seciliUzakKuyrugu(a, seciliId);
  return k && seciliId ? kuyrukNoktasiPini(seciliId, k.konum) : null;
}

/** #1118 KK4: kamera ortalanınca seçili görünüm ekran kenarlarından en az bu kadar (pt) içeride kalır (#1006 ile aynı pay). */
export const KAMERA_KENAR_PAYI = 16;

/**
 * #1118 KK4: bir eksende kameranın gerçek konumdan farkı (pt). `d`: pinin kayması; `once` / `sonra`: kutunun pine göre iki yanı
 * (sol / sağ ya da üst / alt); `r`: dairenin yarıçapı; `az`..`cok`: kameranın merkezine göre görünür aralık (kenar payı içeride).
 * Önce tam gerçek konum (0); kutu sığmıyorsa en az kayma; gerçek konum ve daire her durumda aralıkta.
 */
function eksenFarki(d: number, once: number, sonra: number, r: number, az: number, cok: number): number {
  const kutuAz = d + sonra - cok;
  const kutuCok = d - once - az;
  const hedef = kutuAz <= kutuCok ? Math.min(Math.max(0, kutuAz), kutuCok) : d + (sonra - once) / 2 - (az + cok) / 2;
  const enAz = Math.max(-cok, d + r - cok);
  const enCok = Math.min(-az, d - r - az);
  if (enAz > enCok) return (enAz + enCok) / 2;
  return Math.min(Math.max(hedef, enAz), enCok);
}

/**
 * #1118 KK4: uzak kaymada kamera yerin gerçek konumuna ortalanır (kaymış pine değil). Sonuç: merkezin gerçek konumdan farkı (pt;
 * `dx` doğu +, `dy` güney +); 0 = tam gerçek konum. Seçili görünüm (`kategoriSeciliKutusu`: daire + ad hapı) görünür alana
 * (kenarlarda 16 pt) sığmıyorsa merkez en az kadar kayar; gerçek konum ve pinin dairesi her durumda görünür alanda kalır (ikisiyle
 * birlikte sığmayan uzun adın ucu kenardan taşabilir; ad kartta yazılı). Görünür alan: yatayda ekran eni; dikeyde kameranın
 * ortaladığı harita alanı (`yukseklik`, alt dolgu = kart düşülmüş) eksi üstte haritayı örten arama + çip katmanı (`ust`).
 */
export function uzakKaymaKameraFarki(
  kayma: { dx: number; dy: number },
  kutu: { sol: number; sag: number; yari: number },
  gorunur: { genislik: number; yukseklik?: number; ust?: number },
): { dx: number; dy: number } {
  const yariEn = gorunur.genislik / 2 - KAMERA_KENAR_PAYI;
  const dx = eksenFarki(kayma.dx, kutu.sol, kutu.sag, kutu.sol, -yariEn, yariEn);
  if (!gorunur.yukseklik || gorunur.yukseklik <= 0) return { dx, dy: 0 };
  const yariBoy = gorunur.yukseklik / 2;
  const dy = eksenFarki(kayma.dy, kutu.yari, kutu.yari, kutu.yari, (gorunur.ust ?? 0) - yariBoy + KAMERA_KENAR_PAYI, yariBoy - KAMERA_KENAR_PAYI);
  return { dx, dy };
}

// ---------------------------------------------------------------- KK3 dolu küçük kart

/**
 * KK3 (kanvas: "Açık · 18.00'e kadar · ~1 sa gezilir"): yerin gezilme süresi — listeye eklenince yazılan süreyle aynı tahmin
 * (`varsayilanDakika`, birincil tipe göre; bilinmiyorsa 45 dk). "~1 sa gezilir".
 */
export function gezmeSuresiMetni(primaryType: string | null | undefined): string {
  return t('kesfet.v39.gezilir', { sure: sureMetni(varsayilanDakika(primaryType)) });
}
