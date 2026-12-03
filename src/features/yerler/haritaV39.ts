// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39` HARİTA): Yer ekle ve sihirbaz haritasında çakışan
// pinlerin yana ayrılması (KK1) ve küçük kartın satırları (KK3). Saf hesap: ekran ölçeği görünen bölgeden, kayma pt cinsinden;
// eldeki listeden ve kendi konum verimizden. Google isteği yok, saklanan bir şey yok.
import { kuyrukPini, yiginPini } from '@/components/harita/cekirdek/pinler';
import { KATEGORI_PIN } from '@/components/harita/geo';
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

/** Yelpaze yönleri (ekran derecesi, y aşağı): soldan sağa sıralı pinlere. 3: sol · üst · sağ; 4: sol · üst · alt · sağ. */
const YONLER: Record<number, readonly number[]> = { 2: [180, 0], 3: [180, 270, 0], 4: [180, 270, 90, 0] };

export type Ayrisma = {
  /** Haritaya giden pinler: ayrılanlar kaymış konumda, kuyrukları (`k:`) ve yığınlar (`y:`) dahil. */
  pinler: HaritaPini[];
  /** Yığın pininin kimliği → yığındaki yerlerin gerçek konumları (dokununca bunlara yakınlaşılır). */
  yiginlar: ReadonlyMap<string, readonly Konum[]>;
};

/**
 * KK1 (kanvas r50 `Harita_v39_Kart`): ekranda daireleri çakışan kategori pinleri yana ayrılır — gerçek konumda 6 pt koyu nokta +
 * ince çizgi (`kuyrukPini`) kalır, pin gerçek konumundan en çok 26 pt kayar: iki pin sola ve sağa, üç ve dört pin yelpaze gibi
 * (sol · üst · [alt] · sağ). Yelpaze de çakışırsa ya da grup dörtten kalabalıksa grup v32 bölge hapına ("Merkez · 8", `yiginPini`)
 * döner; seçili ve bu ekranda eklenen (tikli) pin yığına girmez, kendi yerinde kalır (#964 · #1056: "sessizce gizlenmez").
 * Yalnız `kategori` pinleri ayrışır; otel, Google yeri, bölge kümesi ve konum olduğu gibi geçer.
 * Ölçek (`olcek`, pt / boylam derecesi) yalnız zoom değişince değişir; aynı ölçekte aynı sonuç (kaydırmada titreme yok).
 */
export function pinleriAyristir(o: {
  pinler: readonly HaritaPini[];
  olcek: number | null;
  /** Yığına girmeyecek pin (seçili). Tikli (`hapRozet` 'tik') pinler zaten girmez. */
  korunan?: string | null;
  /** Yığın hapının adı ("Merkez") — gruptaki pinlerin kimliklerinden; boş olabilir. */
  yiginAdi: (pinIdleri: readonly string[]) => string;
}): Ayrisma {
  const yiginlar = new Map<string, Konum[]>();
  if (!o.olcek || o.pinler.length < 2) return { pinler: [...o.pinler], yiginlar };
  const pxLng = o.olcek;
  const adaylar = o.pinler.filter((p) => p.tur === 'kategori');
  if (adaylar.length < 2) return { pinler: [...o.pinler], yiginlar };
  // Ekran koordinatı (pt): boylam doğrusal; enlem Mercator'un yerel ölçeğiyle (1 / cos enlem).
  const latRef = adaylar[0].konum.lat;
  const pxLat = pxLng / Math.max(0.01, Math.cos((latRef * Math.PI) / 180));
  const xy = (k: Konum) => ({ x: k.lng * pxLng, y: -k.lat * pxLat });
  const nokta = new Map(adaylar.map((p) => [p.id, xy(p.konum)] as const));
  // Çakışan pinlerin bağlı grupları (birleşim-bul).
  const ata = new Map(adaylar.map((p) => [p.id, p.id] as const));
  const kok = (id: string): string => {
    let k = id;
    while (ata.get(k) !== k) k = ata.get(k)!;
    ata.set(id, k);
    return k;
  };
  for (let i = 0; i < adaylar.length; i += 1) {
    for (let j = i + 1; j < adaylar.length; j += 1) {
      const a = nokta.get(adaylar[i].id)!;
      const b = nokta.get(adaylar[j].id)!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < CAKISMA_PX) ata.set(kok(adaylar[i].id), kok(adaylar[j].id));
    }
  }
  const gruplar = new Map<string, HaritaPini[]>();
  for (const p of adaylar) {
    const k = kok(p.id);
    gruplar.set(k, [...(gruplar.get(k) ?? []), p]);
  }
  const korunanMi = (p: HaritaPini) => p.id === o.korunan || p.hapRozet === 'tik';
  // Pinin yeni ekran konumu (kayma) ve yığına girenler.
  const kayma = new Map<string, { dx: number; dy: number }>();
  const yigin: HaritaPini[][] = [];
  const yelpaze = (grup: readonly HaritaPini[]) => {
    const yonler = YONLER[grup.length];
    if (!yonler) return false;
    // Soldan sağa; ortadakiler (yelpazede üst / alt) yukarıdan aşağı; eşitlikte kimlik.
    const sirali = [...grup].sort((a, b) => nokta.get(a.id)!.x - nokta.get(b.id)!.x || a.id.localeCompare(b.id));
    if (sirali.length === 4) {
      const orta = sirali.slice(1, 3).sort((a, b) => nokta.get(a.id)!.y - nokta.get(b.id)!.y || a.id.localeCompare(b.id));
      sirali.splice(1, 2, ...orta);
    }
    sirali.forEach((p, i) => {
      const aci = (yonler[i] * Math.PI) / 180;
      kayma.set(p.id, { dx: yuvarla(AYRISMA_KAYMA * Math.cos(aci)), dy: yuvarla(AYRISMA_KAYMA * Math.sin(aci)) });
    });
    return true;
  };
  const ayir = (grup: readonly HaritaPini[]) => {
    if (grup.length < 2) return;
    if (grup.length <= YELPAZE_EN_COK) {
      yelpaze(grup);
      return;
    }
    const kalan = grup.filter(korunanMi);
    const girenler = grup.filter((p) => !korunanMi(p));
    // Tek pinlik "yığın" olmaz: kalabalığın çoğu korunansa pinler yerinde kalır.
    if (girenler.length >= 2) yigin.push(girenler);
    if (kalan.length >= 2) yelpaze(kalan.slice(0, YELPAZE_EN_COK));
  };
  for (const grup of gruplar.values()) ayir(grup);
  // Yelpaze de çakışıyorsa (gerçek konumlar birbirinden uzak, yelpaze komşuya biniyor) o grup yığına döner.
  const yiginda = new Set(yigin.flat().map((p) => p.id));
  const son = (p: HaritaPini) => {
    const n = nokta.get(p.id)!;
    const k = kayma.get(p.id);
    return k ? { x: n.x + k.dx, y: n.y + k.dy } : n;
  };
  for (const grup of gruplar.values()) {
    const kayan = grup.filter((p) => kayma.has(p.id) && !yiginda.has(p.id));
    if (kayan.length === 0) continue;
    const cakisiyor = kayan.some((p) => {
      const a = son(p);
      return adaylar.some((q) => q.id !== p.id && !yiginda.has(q.id) && Math.hypot(a.x - son(q).x, a.y - son(q).y) < CAKISMA_PX - 0.5);
    });
    if (!cakisiyor) continue;
    const girenler = grup.filter((p) => !korunanMi(p) && !yiginda.has(p.id));
    if (girenler.length < 2) continue;
    yigin.push(girenler);
    for (const p of girenler) {
      yiginda.add(p.id);
      kayma.delete(p.id);
    }
  }
  const cikti: HaritaPini[] = [];
  const kuyruklar: HaritaPini[] = [];
  const yiginPinleri: HaritaPini[] = [];
  for (const g of yigin) {
    if (g.length === 0) continue;
    const noktalar = g.map((p) => p.konum);
    const konum = { lat: noktalar.reduce((a, n) => a + n.lat, 0) / noktalar.length, lng: noktalar.reduce((a, n) => a + n.lng, 0) / noktalar.length };
    const kimlik = [...g].map((p) => p.id).sort()[0];
    const ad = o.yiginAdi(g.map((p) => p.id));
    const pin = yiginPini({ kimlik, konum, ad, sayi: g.length, erisim: ad ? t('kesfet.v32.kumeEtiket', { ad, n: g.length }) : t('kesfet.v18.kumeEtiket', { n: g.length }) });
    yiginlar.set(pin.id, noktalar);
    yiginPinleri.push(pin);
  }
  for (const p of o.pinler) {
    if (yiginda.has(p.id)) continue;
    const k = kayma.get(p.id);
    if (!k) {
      cikti.push(p);
      continue;
    }
    cikti.push({ ...p, konum: { lat: p.konum.lat - k.dy / pxLat, lng: p.konum.lng + k.dx / pxLng } });
    kuyruklar.push(kuyrukPini(p.id, p.konum, k));
  }
  // Kuyruklar en altta (pinZ 0), yığınlar bölge hapı sırasında.
  return { pinler: [...kuyruklar, ...cikti, ...yiginPinleri], yiginlar };
}

/** Kayma tam pt (kaydırmada aynı sayı; −0 yok). */
function yuvarla(n: number): number {
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r;
}

// ---------------------------------------------------------------- KK3 dolu küçük kart

/**
 * KK3 (kanvas: "Açık · 18.00'e kadar · ~1 sa gezilir"): yerin gezilme süresi — listeye eklenince yazılan süreyle aynı tahmin
 * (`varsayilanDakika`, birincil tipe göre; bilinmiyorsa 45 dk). "~1 sa gezilir".
 */
export function gezmeSuresiMetni(primaryType: string | null | undefined): string {
  return t('kesfet.v39.gezilir', { sure: sureMetni(varsayilanDakika(primaryType)) });
}
