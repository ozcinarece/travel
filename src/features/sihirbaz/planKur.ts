// #139 KK5 "Planı kur": seçilen mekanları yakınlığa göre bölgelere ayırıp gezme sırasıyla günlere dağıtır. #665: her günün
// durak kotası var (mevcut + yeni duraklar günlere eşit bölünür; fark en çok 1), gün kotası ya da kapasitesi dolunca ertesi
// güne geçilir. Gün kapasitesi ≈ 10:00–19:00 (ziyaret + yol). Hiçbir güne sığmayan "Listede, güne atanmamış" kalır.
// Gün içi sıra otelden / ilk duraktan en yakın komşu. Yol kuş uçuşu tahmini (rota isteği yok).
// Saf: ekrandan bağımsız, testli. #141 "Günlere dağıt" aynı fonksiyonu atanmamış mekanlarla çağırır (`mevcut` dolu günler).
// #582: dağıtım sırası önce oy, sonra il listesi sırası, sonra yakınlık; açılış saatine göre kapalı günler atlanır. Oy, sıra ve
// saatleri çağıran verir (planUygula); verilmezse eski davranış. Bu fonksiyon saf; "Planı kur" (planUygula) tarihli seyahatte
// önbellekte saati olmayan mekanlar için ⌈N/25⌉ places-light 'saat' isteği atar (24 sa önbellek, 4 sn süre sınırı).
// #1059: yürüme mesafesindeki (≤ 800 m ya da ≤ 10 dk, `yakinMi`) yerler bir "yakın küme"dir ve aynı güne birlikte girer;
// küme bölünmez, günün kapasitesi yetmezse kümenin en uzak yeri (ilk yerleşene göre) dışarıda kalıp sonraki güne geçer. Bir
// yer kapalı olduğu için başka güne giderse kümesindeki yakınlar da (o gün kapalı değillerse) onunla gider. Gün içi sıra en
// kısa yol (`varsayilanSira`: en yakın komşu + 2-opt). Gün kapasitesi Plan sekmesiyle aynı ölçü: 8 sa (`GUN_KAPASITE_SA`).
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { t } from '@/i18n';
import { konumu, konumVar } from '@/lib/konum';
import { varsayilanSira } from '@/schedule/siralama';
import { BOS_GUN_VARKEN_M, DOLU_GUN_DK, GUN_KAPASITE_SA, kestirimAracSn, kestirimYuruyusSn, planliDk, TAKSI_ESIGI_SN, yakinMi } from '@/schedule/tempo';

export { yakinMi, YAKIN_ESIGI_DK, YAKIN_ESIGI_M } from '@/schedule/tempo';

/**
 * #318: `lat`/`lng` null = Google koordinatı boşalmış mekan; yol hesabına girmez, sıranın sonuna eklenir.
 * #582 KK1: `oy` grubun "ben de isterim" oy sayısı, `ilSira` il listesindeki sırası (1 = en önemli). KK2: `kapaliGunler`
 * açılış saatine göre kapalı olduğu Google hafta günleri (0 = Pazar); verilmezse (saat yok) kural uygulanmaz.
 */
export type PlanMekani = { id: string; lat: number | null; lng: number | null; dakika: number; ad?: string; oy?: number; ilSira?: number | null; kapaliGunler?: number[] };
export type KonumluMekan = PlanMekani & Konum;
/** #200: `kapasiteDk` verilirse o günün penceresi (başlangıç–bitiş); yoksa ortak kapasite. #582: `haftaGunu` Google hafta günü (0 = Pazar); tarihsiz günde yok. */
export type PlanGunu = { id: string; index: number; kapasiteDk?: number; haftaGunu?: number | null };

/** #1059 KK6: Plan sekmesinin gün ölçüsüyle aynı (`GUN_KAPASITE_SA`, 8 sa): Planı kur hiçbir günü bundan fazla doldurmaz. */
export const GUN_KAPASITESI_DK = GUN_KAPASITE_SA * 60;
/** İki mekan arası kuş uçuşu bu kadar ya da azsa aynı bölge (yürüme mesafesi, ~20 dk). */
export const BOLGE_ESIGI_M = 1500;

export type PlanGunSonucu = { gunId: string; index: number; mekanlar: PlanMekani[]; ziyaretDk: number; yolDk: number; arabaBacagi: number };
/**
 * #1059 KK5: "Neden bu gün?" — `kapali`: yer kapalı olduğu için sıradaki gününe değil `gunIndex`. güne kondu; `yakinlar`
 * onunla aynı güne taşınan yakın küme komşuları (kimlik). Yalnız taşınma olduysa yazılır.
 */
export type PlanGerekcesi = { tur: 'kapali'; gunIndex: number; yakinlar: string[] };
export type PlanSonucu = { gunler: PlanGunSonucu[]; atanmamis: PlanMekani[]; bolgeSayisi: number; gerekceler: Map<string, PlanGerekcesi> };

/**
 * #1059 KK5 / #1071: "neden bu gün" satırı — "Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ile". Satır zaten o
 * günün listesinde olduğu için gün numarası yazılmaz (#1071 KK6). `ad` komşunun görünen adını verir (bilinmiyorsa null).
 * #1184 KK2: komşulardan adı bilinen ilki yazılır; adı bilinen komşu yoksa düz "kapalı" metni. Metinler `plan.nedenBuGun`.
 */
export function gerekceMetni(g: PlanGerekcesi, ad: (id: string) => string | null | undefined): string {
  let ilk: string | null = null;
  for (const id of g.yakinlar) {
    const a = ad(id);
    if (a) {
      ilk = a;
      break;
    }
  }
  if (!ilk) return t('plan.nedenBuGun.kapali');
  if (g.yakinlar.length === 1) return t('plan.nedenBuGun.kapaliYakin', { ad: ilk });
  return t('plan.nedenBuGun.kapaliYakinlar', { ad: ilk, k: g.yakinlar.length - 1 });
}

/** Bacak: kuş uçuşu yürüyüş tahmini; 40 dk'yı aşarsa araç tahmini (Program'ın 40 dk kuralı). Dakika kesirli (yuvarlama yok). */
export function bacakDk(a: Konum, b: Konum): { dk: number; araba: boolean } {
  const yuru = kestirimYuruyusSn(a, b);
  if (yuru <= TAKSI_ESIGI_SN) return { dk: yuru / 60, araba: false };
  // #1267 KK1: araç bacağı Plan'ın gün programıyla aynı tahminle (`kestirimAracSn`).
  return { dk: kestirimAracSn(a, b) / 60, araba: true };
}

/** #318: iki uçtan biri koordinatsızsa bacak yok (0 dk). */
export function bacakVarsa(a: PlanMekani | Konum | null, b: PlanMekani): { dk: number; araba: boolean } {
  const ka = konumu(a);
  const kb = konumu(b);
  return ka && kb ? bacakDk(ka, kb) : { dk: 0, araba: false };
}

/** Listedeki son koordinatlı nokta; yoksa `yedek`. */
export function sonKonum(liste: PlanMekani[], yedek: Konum | null): Konum | null {
  for (let i = liste.length - 1; i >= 0; i--) {
    const k = konumu(liste[i]);
    if (k) return k;
  }
  return yedek;
}

/** Tek bağlantılı kümeleme: eşiğin altındaki her çift aynı bölgede (birleşim-bul). Sıra girdiyle kararlı. */
export function bolgeler<T extends KonumluMekan>(mekanlar: T[], esikM = BOLGE_ESIGI_M): T[][] {
  return kumele(mekanlar, (a, b) => mesafeM(a, b) <= esikM);
}

/** #1059 KK1: yakın kümeler — yürüme mesafesindeki (`yakinMi`) her çift aynı kümede (tek bağlantılı). Sıra girdiyle kararlı. */
export function yakinKumeler<T extends KonumluMekan>(mekanlar: T[]): T[][] {
  return kumele(mekanlar, yakinMi);
}

function kumele<T extends KonumluMekan>(mekanlar: T[], bagli: (a: T, b: T) => boolean): T[][] {
  const ata = mekanlar.map((_, i) => i);
  const kok = (i: number): number => (ata[i] === i ? i : (ata[i] = kok(ata[i])));
  for (let i = 0; i < mekanlar.length; i++) {
    for (let j = i + 1; j < mekanlar.length; j++) {
      if (bagli(mekanlar[i], mekanlar[j])) ata[kok(j)] = kok(i);
    }
  }
  const gruplar = new Map<number, T[]>();
  mekanlar.forEach((m, i) => {
    const k = kok(i);
    gruplar.set(k, [...(gruplar.get(k) ?? []), m]);
  });
  return [...gruplar.values()];
}

function merkez(grup: KonumluMekan[]): Konum {
  return { lat: grup.reduce((t, m) => t + m.lat, 0) / grup.length, lng: grup.reduce((t, m) => t + m.lng, 0) / grup.length };
}

/** En yakın komşu sırası; `bas` verilirse ondan, yoksa en batıdaki mekandan başlar (kararlı). */
export function enYakinKomsu<T extends KonumluMekan>(mekanlar: T[], bas: Konum | null): T[] {
  const kalan = [...mekanlar];
  const sira: T[] = [];
  let simdi: Konum | null = bas;
  while (kalan.length) {
    let en = 0;
    if (simdi) {
      let enKisa = Infinity;
      kalan.forEach((m, i) => {
        const d = mesafeM(simdi!, m);
        if (d < enKisa) {
          enKisa = d;
          en = i;
        }
      });
    } else {
      kalan.forEach((m, i) => {
        if (m.lng < kalan[en].lng) en = i;
      });
    }
    const [m] = kalan.splice(en, 1);
    sira.push(m);
    simdi = m;
  }
  return sira;
}

/**
 * Mekanları gezme sırasına dizer: önce en kalabalık bölge (eşitlikte toplam süre), sonra son mekana merkezi en yakın bölge;
 * bölge içi en yakın komşu (ilk bölgede otelden / başlangıçtan).
 */
export function gezmeSirasi(mekanlar: PlanMekani[], baslangic: Konum | null = null): { sira: PlanMekani[]; bolgeSayisi: number } {
  // #318: koordinatsız mekanlar bölgelere girmez; girdi sırasıyla en sona eklenir.
  const konumlu = mekanlar.filter((m): m is KonumluMekan => konumVar(m));
  const konumsuz = mekanlar.filter((m) => !konumVar(m));
  const gruplar = bolgeler(konumlu);
  const sira: PlanMekani[] = [];
  let son: Konum | null = baslangic;
  const kalan = [...gruplar];
  while (kalan.length) {
    let en = 0;
    if (sira.length === 0) {
      kalan.forEach((g, i) => {
        const e = kalan[en];
        const toplam = (x: PlanMekani[]) => x.reduce((t, m) => t + m.dakika, 0);
        if (g.length > e.length || (g.length === e.length && toplam(g) > toplam(e))) en = i;
      });
    } else {
      let enKisa = Infinity;
      kalan.forEach((g, i) => {
        const d = mesafeM(son!, merkez(g));
        if (d < enKisa) {
          enKisa = d;
          en = i;
        }
      });
    }
    const [g] = kalan.splice(en, 1);
    const dizi = enYakinKomsu(g, son);
    sira.push(...dizi);
    son = dizi[dizi.length - 1] ?? son;
  }
  sira.push(...konumsuz);
  return { sira, bolgeSayisi: gruplar.length };
}

/** Alt çubuk özeti (#139 KK4): "N mekan · K bölge · ~S saat" — S tek sırada ziyaret + yol, saate yuvarlanır (≈, en az 1). */
export function secimOzeti(mekanlar: PlanMekani[]): { mekan: number; bolge: number; saat: number } {
  if (mekanlar.length === 0) return { mekan: 0, bolge: 0, saat: 0 };
  const { dk, bolgeSayisi } = secimSuresi(mekanlar);
  return { mekan: mekanlar.length, bolge: bolgeSayisi, saat: Math.max(1, Math.round(dk / 60)) };
}

/** Tek gezme sırasında ziyaret + yol (dk). */
function secimSuresi(mekanlar: PlanMekani[]): { dk: number; bolgeSayisi: number } {
  const { sira, bolgeSayisi } = gezmeSirasi(mekanlar);
  let dk = 0;
  sira.forEach((m, i) => {
    dk += m.dakika + (i > 0 ? bacakVarsa(sira[i - 1], m).dk : 0);
  });
  return { dk, bolgeSayisi };
}

/**
 * #401 (`Ekran07cIlOnerileri` A–B alt çubuğu): seçimin kaç gün doldurduğu (`dolu`, bir ondalıkla; tam dolu / taşma kuralı) ve
 * gün çubuklarının doluluğu (1. gün dolunca 2. gün; her biri 0–1).
 * #1038 KK1: `saat` alt çubuğun "{dolu} / {toplam} sa" metnindeki dolu saat — seçimin süresi (ziyaret + yol) saate yuvarlı, en
 * az 1 (seçim boşsa 0). Gösterim tek ölçüyle: gün = `GUN_KAPASITE_SA` (8 sa, Plan sekmesinin gün kartı ve kanvas
 * `nDoluluk1038`); metin, "dolu" eşiği ve çubuklar bu ölçüden. Metin "{toplam} / {toplam} sa"ya ulaşınca gün sayısı dolu
 * sayılır (çubuklar %100), yani "16 / 16 sa" ya da "17 / 16 sa" görünmez. Taşma ("K yer sığmıyor") Plan kur'un dağıtımından
 * gelir; #1059 KK6'dan beri onun gün kapasitesi de aynı ölçü (`GUN_KAPASITESI_DK` = 8 sa).
 */
export function gunDolulugu(mekanlar: PlanMekani[], gunSayisi: number): { dolu: number; saat: number; cubuklar: number[] } {
  const dk = mekanlar.length ? secimSuresi(mekanlar).dk : 0;
  const kesin = dk / (GUN_KAPASITE_SA * 60);
  const saat = mekanlar.length ? Math.max(1, Math.round(dk / 60)) : 0;
  const gun = Math.max(0, gunSayisi);
  const tam = gun > 0 && saat >= gun * GUN_KAPASITE_SA;
  const dolu = tam ? Math.max(gun, Math.round(kesin * 10) / 10) : Math.round(kesin * 10) / 10;
  return { dolu, saat, cubuklar: Array.from({ length: gun }, (_, i) => (tam ? 1 : Math.min(1, Math.max(0, kesin - i)))) };
}

/** #582 KK2: mekan o gün kapalı mı (saat ya da tarih yoksa hayır). */
export function gundeKapali(m: Pick<PlanMekani, 'kapaliGunler'>, gun: Pick<PlanGunu, 'haftaGunu'>): boolean {
  return gun.haftaGunu != null && !!m.kapaliGunler?.includes(gun.haftaGunu);
}

/**
 * #582 KK1: dağıtım sırası — önce oy (çok → az), sonra il listesi sırası (listede olmayan sonda), eşitlikte gezme sırası
 * (yakınlık). Oy da il sırası da yoksa sıra değişmez (eski davranış).
 */
export function oncelikSirasi(sira: PlanMekani[]): { sira: PlanMekani[]; degisti: boolean } {
  const etkin = sira.some((m) => (m.oy ?? 0) > 0 || m.ilSira != null);
  if (!etkin) return { sira, degisti: false };
  const yer = new Map(sira.map((m, i) => [m.id, i]));
  const il = (m: PlanMekani) => m.ilSira ?? Infinity;
  const yeni = [...sira].sort((a, b) => (b.oy ?? 0) - (a.oy ?? 0) || il(a) - il(b) || yer.get(a.id)! - yer.get(b.id)!);
  return { sira: yeni, degisti: yeni.some((m, i) => m !== sira[i]) };
}

/**
 * KK5: dağıtım. `mevcut`: günlerde zaten olan duraklar (sırasıyla; kapasiteyi doldurur, yeni mekanlar arkalarına eklenir).
 * `baslangic`: günün başladığı otel (yoksa ilk duraktan başlar, ilk bacak yok).
 */
export function planKur(
  mekanlar: PlanMekani[],
  gunler: PlanGunu[],
  secenek: { kapasiteDk?: number; baslangic?: Konum | null; mevcut?: Map<string, PlanMekani[]> } = {},
): PlanSonucu {
  // #665: gün sınırını bölge sınırına kaydırmak bir mekanı atanmamış bırakırsa (kapasite) düz kota bölmesi kullanılır.
  const sinirli = dagit(mekanlar, gunler, secenek, true);
  if (sinirli.atanmamis.length === 0) return sinirli;
  const duz = dagit(mekanlar, gunler, secenek, false);
  return duz.atanmamis.length < sinirli.atanmamis.length ? duz : sinirli;
}

function dagit(
  mekanlar: PlanMekani[],
  gunler: PlanGunu[],
  secenek: { kapasiteDk?: number; baslangic?: Konum | null; mevcut?: Map<string, PlanMekani[]> },
  bolgeSiniri: boolean,
): PlanSonucu {
  const kapasite = secenek.kapasiteDk ?? GUN_KAPASITESI_DK;
  const bas = secenek.baslangic ?? null;
  const sirali = [...gunler].sort((a, b) => a.index - b.index);
  const sonuc: PlanGunSonucu[] = sirali.map((g) => ({ gunId: g.id, index: g.index, mekanlar: [], ziyaretDk: 0, yolDk: 0, arabaBacagi: 0 }));
  // Mevcut duraklar: günün dolu kısmı (yol + ziyaret), sonra yeni mekanlar.
  const dolu = sirali.map((g) => {
    const liste = secenek.mevcut?.get(g.id) ?? [];
    let dk = 0;
    liste.forEach((m, i) => {
      const onceki = sonKonum(liste.slice(0, i), bas);
      dk += m.dakika + (onceki ? bacakVarsa(onceki, m).dk : 0);
    });
    return { dk, son: sonKonum(liste, bas) };
  });
  const gezme = gezmeSirasi(mekanlar, bas);
  const { bolgeSayisi } = gezme;
  const { sira } = oncelikSirasi(gezme.sira);
  const atanmamis: PlanMekani[] = [];
  const gunBasi = dolu.map((d) => d.son);
  const sayi = sirali.map((g) => secenek.mevcut?.get(g.id)?.length ?? 0);
  /** Mekan, mevcut durakların ardına en az bir açık güne sığıyor mu (kapalı gün ve kapasite). */
  const girebilir = (m: PlanMekani) =>
    sirali.some((gun, k) => {
      if (gundeKapali(m, gun)) return false;
      const onceki = dolu[k].son;
      return dolu[k].dk + (onceki ? bacakVarsa(onceki, m).dk : 0) + m.dakika <= (gun.kapasiteDk ?? kapasite);
    });
  // #665: kota yalnız en az bir güne girebilecek mekanları sayar (her gün kapalı ya da hiçbir güne sığmayan atanmamış
  // kalır, başka günden yer kapmaz).
  const yerlesebilir = new Set(sira.filter(girebilir).map((m) => m.id));
  // #903 KK3: "Hangi güne?" önerisiyle aynı kural (`dengeliGun`) — planlı süresi ~7 saati (`DOLU_GUN_DK`) geçen gün yeni kota
  // almaz; yeni yerler boş ve az dolu günlere gider. Her gün doluysa kota eskisi gibi (kota aşımı yolu en az duraklı güne koyar).
  // Planlı süre "Hangi güne?" ve güne yerleştir bildirimiyle aynı ortak hesap (`planliDk`; otel bacağı sayılmaz).
  const doluGun = sirali.map((g) => planliDk((secenek.mevcut?.get(g.id) ?? []).map((x) => ({ dakika: x.dakika, konum: konumu(x) }))) > DOLU_GUN_DK);
  // #903 KK3: boş gün (mevcut durağı yok, ~7 saati geçmemiş) varken yeni yer, durağı olan güne yalnız o günün mevcut
  // duraklarından birine `BOS_GUN_VARKEN_M`'den yakınsa girer (konumsuz yer girmez); yoksa boş günlere dağılır.
  const mevcutKonumlar = sirali.map((g) => (secenek.mevcut?.get(g.id) ?? []).flatMap((x) => konumu(x) ?? []));
  const mevcutVar = sirali.map((g) => (secenek.mevcut?.get(g.id)?.length ?? 0) > 0);
  const bosGunVar = sirali.some((_, k) => !mevcutVar[k] && !doluGun[k]);
  const uzakMevcut = (m: PlanMekani, k: number): boolean => {
    if (!bosGunVar || !mevcutVar[k]) return false;
    const km = konumu(m);
    return !km || !mevcutKonumlar[k].some((x) => mesafeM(x, km) < BOS_GUN_VARKEN_M);
  };
  const kota = doluGun.every(Boolean) ? gunKotalari(sayi, yerlesebilir.size) : gunKotalari(sayi.map((n, k) => (doluGun[k] ? Number.MAX_SAFE_INTEGER : n)), yerlesebilir.size).map((n, k) => (doluGun[k] ? sayi[k] : n));
  // #665: bölge (yakınlık kümesi) numarası ve büyüklüğü — gün sınırı mümkünse bölge sınırına kayar.
  const bolgeNo = new Map<string, number>();
  const bolgeBoyu: number[] = [];
  bolgeler(mekanlar.filter((m): m is KonumluMekan => konumVar(m))).forEach((grup, i) => {
    bolgeBoyu.push(grup.length);
    grup.forEach((x) => bolgeNo.set(x.id, i));
  });
  /**
   * #665: gün, kotasının bir eksiğinde bölge sınırında kapanır mı. Yeni bölge (en az 2 mekanlı) bu günün son durağının
   * bölgesinden farklıysa ve ertesi gün var ve mekana açıksa evet; boşalan yer ertesi günün kotasına geçer (fark ≤ 2 korunur).
   */
  const bolgeSinirindaKapat = (m: PlanMekani, k: number): boolean => {
    if (k + 1 >= sirali.length || sayi[k] !== kota[k] - 1 || gundeKapali(m, sirali[k + 1])) return false;
    const son = sonuc[k].mekanlar[sonuc[k].mekanlar.length - 1];
    const b = bolgeNo.get(m.id);
    const bSon = son ? bolgeNo.get(son.id) : undefined;
    return b != null && bSon != null && b !== bSon && bolgeBoyu[b] >= 2;
  };
  /** Sığıyorsa `k`. güne ekler. */
  const yerlestir = (m: PlanMekani, k: number): boolean => {
    const onceki = dolu[k].son;
    const bacak = onceki ? bacakVarsa(onceki, m) : { dk: 0, araba: false };
    if (dolu[k].dk + bacak.dk + m.dakika > (sirali[k].kapasiteDk ?? kapasite)) return false;
    dolu[k] = { dk: dolu[k].dk + bacak.dk + m.dakika, son: konumu(m) ?? onceki };
    const s = sonuc[k];
    s.mekanlar.push(m);
    s.ziyaretDk += m.dakika;
    s.yolDk += bacak.dk;
    if (bacak.araba) s.arabaBacagi += 1;
    sayi[k] += 1;
    return true;
  };
  // #1059 KK1: yeni yerlerin yakın kümeleri (yürüme mesafesi). Konumsuz yer kümeye girmez. Bir yer güne konunca kümesinin
  // yerleşmemiş üyeleri de (gezme sırasıyla) aynı güne girer. #665: günler yine kotayla dengelenir; küme günün kalan kotasından
  // büyükse yalnız gün sınırı çevresindeki en büyük boşluktan bölünür (`kesim`): doğrudan dip dibe ikililer ancak bütün aday
  // boşluklar dip dibeyse (ör. 600 m arayla zincir) ayrılır, dev küme tek güne yığılmaz.
  const siraNo = new Map(sira.map((x, i) => [x.id, i]));
  const kumeNo = new Map<string, number>();
  const kumeler = yakinKumeler(mekanlar.filter((m): m is KonumluMekan => konumVar(m)));
  kumeler.forEach((k, i) => k.forEach((x) => kumeNo.set(x.id, i)));
  const yerlesen = new Set<string>();
  /** #1059: sırası gelip hiçbir güne giremeyen yerler; sonradan bir komşunun bloğuyla güne girmez (hem planda hem "sığmıyor"da görünmesin). */
  const sigmayan = new Set<string>();
  const gerekceler = new Map<string, PlanGerekcesi>();
  /** `m`'nin henüz yerleşmemiş küme komşuları. */
  const esleri = (m: PlanMekani): KonumluMekan[] => {
    const no = kumeNo.get(m.id);
    return no == null ? [] : kumeler[no].filter((x) => x.id !== m.id && !yerlesen.has(x.id) && !sigmayan.has(x.id));
  };
  /** #1059 KK2: `x`'e doğrudan yürüme mesafesinde olup `k`. gün kapalı olan, yerleşmemiş küme komşuları. */
  const kapaliKomsular = (x: PlanMekani, k: number): KonumluMekan[] => {
    const kx = konumu(x);
    return kx ? esleri(x).filter((y) => gundeKapali(y, sirali[k]) && yakinMi(kx, y)) : [];
  };
  /** `m`, `j`. güne (kapalılık, ~7 saat, kota ve kapasiteyle) girebilir mi. */
  const gunUygun = (m: PlanMekani, j: number): boolean => {
    if (gundeKapali(m, sirali[j]) || doluGun[j] || sayi[j] >= kota[j]) return false;
    const onceki = dolu[j].son;
    return dolu[j].dk + (onceki ? bacakVarsa(onceki, m).dk : 0) + m.dakika <= (sirali[j].kapasiteDk ?? kapasite);
  };
  /**
   * #1059 KK2: `k`. gün `m`'nin doğrudan yakınındaki bir yere kapalıysa ve imleçten sonra ikisinin de açık olduğu, kotası ve
   * kapasitesi uygun bir gün varsa `k` atlanır: kapalı yer taşınırken yakını da onunla taşınır.
   */
  const esKapali = (m: PlanMekani, k: number, g0: number): boolean => {
    const kapalilar = kapaliKomsular(m, k);
    if (kapalilar.length === 0) return false;
    // #1087 KK1: atlama yalnız `k`. günün kalan kotası (bu yerin payı hariç) başka yerlerle dolabiliyorsa: yoğun kümede hemen
    // her yerin kapalı bir komşusu olduğundan gün yoksa boş (ya da tek yerle) kalır, yerler sonraki günlere yığılır. Yerin
    // kendisi `k`. gün kapalıysa imleç döngüsü onu yine her zaman atlar.
    if (!sirali.some((gun, j) => j >= g0 && j !== k && gunUygun(m, j) && kapalilar.every((x) => !gundeKapali(x, gun)))) return false;
    return digerAlabilir(m, k) >= kota[k] - sayi[k] - 1;
  };
  /** #1087: `m` dışında, henüz yerleşmemiş ve `k`. güne kapalılık kuralına (kendisi ya da doğrudan yakını) takılmadan girebilecek, küme eşi olmayan yer sayısı. */
  const digerAlabilir = (m: PlanMekani, k: number): number => {
    // Küme eşleri sayılmaz: atlanırsa `blokUyeleri` ile `m`'yle birlikte gider, `k`. günü doldurmaz.
    const blokta = new Set(esleri(m).map((x) => x.id));
    return sira.filter((x) => x.id !== m.id && !blokta.has(x.id) && yerlesebilir.has(x.id) && !yerlesen.has(x.id) && !sigmayan.has(x.id) && !gundeKapali(x, sirali[k]) && kapaliKomsular(x, k).length === 0).length;
  };
  /** `m` ile `k`. güne birlikte gidecek komşular (gezme sırasıyla): o gün kapalı olanlar ve kapalı bir yerin doğrudan yakınları hariç. */
  const blokUyeleri = (m: PlanMekani, k: number): PlanMekani[] => {
    if (!konumu(m)) return [m];
    const es = esleri(m)
      .filter((x) => !gundeKapali(x, sirali[k]) && kapaliKomsular(x, k).length === 0)
      .sort((a, b) => siraNo.get(a.id)! - siraNo.get(b.id)!);
    return [m, ...es];
  };
  /**
   * #1059 KK1 · KK2: `m`'yi `k`. güne, yerleşmemiş küme komşularından en çok `adet - 1` tanesiyle (gezme sırasıyla) koyar;
   * kapasiteye sığmayan komşu atlanır ve sırası gelince başka güne gider. `dogal`: imlecin günü. KK5: yer, aradaki her günde
   * kendisi kapalı olduğu için `dogal`dan `k`'ya kaydıysa gerekçe yazılır (yakınlar: onunla gelen doğrudan komşular).
   */
  const blokYerlestir = (m: PlanMekani, k: number, dogal: number, adet = Infinity): boolean => {
    if (!yerlestir(m, k)) return false;
    yerlesen.add(m.id);
    const blok: PlanMekani[] = [m];
    for (const x of blokUyeleri(m, k).slice(1)) {
      if (blok.length >= adet) break;
      if (!yerlestir(x, k)) continue;
      yerlesen.add(x.id);
      blok.push(x);
    }
    for (const x of dogal < k ? blok : []) {
      let hepKapali = true;
      for (let d = dogal; d < k; d++) if (!gundeKapali(x, sirali[d])) hepKapali = false;
      const kx = konumu(x);
      if (!hepKapali || !kx) continue;
      const yakinlar = blok.filter((y): y is KonumluMekan => y !== x && konumVar(y) && yakinMi(kx, y) && !gundeKapali(y, sirali[dogal])).map((y) => y.id);
      gerekceler.set(x.id, { tur: 'kapali', gunIndex: sirali[k].index, yakinlar });
    }
    return true;
  };
  /** `k`. günden sonra kalan kotası en çok olan günün boş kotası. */
  const sonrakiBos = (k: number) => Math.max(0, ...kota.map((n, j) => (j > k ? n - sayi[j] : 0)));
  /**
   * #665 · #1059 KK1: `k`. güne `m`'nin bloğundan kaç yer girsin. Blok günün kalan kotasına (r) sığıyorsa hepsi. Bir fazlaysa
   * ve kesim yerleri dip dibeyse kota 1 aşılır (aşım sonraki günlerden düşülür, `kotaDengele`): kapalılık taşımasında (KK2)
   * ve dip dibe ikilide (r = 1) her zaman, yoksa sonraki bir günde en az 3 boş kota varsa (o gün bir ikiliyi yine alabilsin).
   * Değilse gün sınırı r ya da
   * r − 1 yerden sonraya, aradaki boşluğu en büyük olana konur (eşitlikte r). 0: gün `m`'den önce kapanır (son durağı ile `m`
   * arası en büyük boşluk).
   */
  const kesim = (m: PlanMekani, k: number, kapaliTasima = false): number => {
    const r = kota[k] - sayi[k];
    const uyeler = blokUyeleri(m, k);
    if (uyeler.length <= r) return uyeler.length;
    if (uyeler.length === r + 1) {
      const dipDibe = [r - 1, r].every((c) => {
        const a = c === 0 ? null : konumu(uyeler[c - 1]);
        const b = konumu(uyeler[c]);
        return c === 0 || (a && b && yakinMi(a, b));
      });
      if (kapaliTasima || (dipDibe && (r === 1 || sonrakiBos(k) >= 3))) return r + 1;
    }
    const son = sayi[k] > 0 ? dolu[k].son : null;
    // KK1b: zincir en uzun bağından bölünür (aday iki kesim yerinden boşluğu büyük olan; eşitlikte gün kotası kadar dolar).
    const bosluk = (c: number): number => {
      const a = c === 0 ? son : konumu(uyeler[c - 1]);
      const b = konumu(uyeler[c]);
      return a && b ? mesafeM(a, b) : 0;
    };
    let en = r;
    if (r - 1 >= 0 && (r - 1 > 0 || son) && bosluk(r - 1) > bosluk(r)) en = r - 1;
    return en;
  };
  /** #665: `k`. günün kota aşımı, sonraki günlerden boş kotası en çok olandan (eşitlikte en sondakinden) düşülür; toplam korunur. */
  const kotaDengele = (k: number) => {
    for (let fazla = sayi[k] - kota[k]; fazla > 0; fazla--) {
      kota[k] += 1;
      let en = -1;
      // Yalnız en az 2 boş kotası olan günden (o gün boş kalmasın).
      for (let j = k + 1; j < kota.length; j++) if (kota[j] - sayi[j] >= 2 && (en < 0 || kota[j] - sayi[j] >= kota[en] - sayi[en])) en = j;
      if (en < 0) break;
      kota[en] -= 1;
    }
  };
  /** `k`. günü erken kapatır: kalan kotası sonraki günlerden kotası en az olana (eşitlikte erkene) birer birer geçer. */
  const erkenKapat = (k: number) => {
    for (let kalan = kota[k] - sayi[k]; kalan > 0 && k + 1 < kota.length; kalan--) {
      let en = k + 1;
      for (let j = k + 2; j < kota.length; j++) if (kota[j] < kota[en]) en = j;
      kota[en] += 1;
    }
    kota[k] = sayi[k];
  };
  let g = 0;
  for (const m of sira) {
    // #1059 KK1: küme komşusuyla birlikte zaten yerleşti.
    if (yerlesen.has(m.id)) continue;
    let yerlesti = false;
    const km = konumu(m);
    // #1059 KK1: günlerde zaten olan bir durağa yürüme mesafesindeyse önce o güne. #903: ~7 saati geçmiş gün yeni yer almaz;
    // #665: kotası dolan gün de almaz.
    if (km) {
      for (let k = 0; k < sirali.length && !yerlesti; k++) {
        if (doluGun[k] || sayi[k] >= kota[k] || gundeKapali(m, sirali[k]) || !mevcutKonumlar[k].some((x) => yakinMi(x, km))) continue;
        yerlesti = blokYerlestir(m, k, k, Math.max(1, kesim(m, k)));
        if (yerlesti) kotaDengele(k);
      }
    }
    // İmleç yalnız mekan yerleşince ilerler: sığmayan mekan (boş güne bile) önceki günün kalan kapasitesini boşa harcatmaz.
    // #582 KK2: kapalı olduğu gün atlanır ama imleci ilerletmez (o gün başka mekanlara açık kalır).
    // #665: kotası dolan gün atlanır (gezme sırası günlere ardışık bölünür).
    let ilkKapali = -1;
    for (let k = g; k < sonuc.length && !yerlesti; k++) {
      // #903 KK3: boş gün varken uzak dolu gün kapalı gün gibi atlanır (imleç ilerlemez; yakın yerler o güne girebilir).
      // #1059 KK2: doğrudan yakınına kapalı gün de (ikisi açık oldukları güne birlikte gider).
      if (gundeKapali(m, sirali[k]) || uzakMevcut(m, k) || esKapali(m, k, g)) {
        if (ilkKapali < 0) ilkKapali = k;
        continue;
      }
      if (sayi[k] >= kota[k]) continue;
      if (bolgeSiniri && bolgeSinirindaKapat(m, k)) {
        kota[k] -= 1;
        kota[k + 1] += 1;
        continue;
      }
      // #1059: küme günün kalan kotasından büyükse gün sınırı en büyük boşluğa (0: gün burada kapanır).
      const adet = kesim(m, k, ilkKapali >= 0);
      if (adet === 0) {
        erkenKapat(k);
        continue;
      }
      // KK1b: gün sınırı kotadan önceki boşluğa kaydıysa (küme kotadan büyük ve kesim < r) gün kesimden sonra kapanır.
      const kesildi = adet < kota[k] - sayi[k] && adet < blokUyeleri(m, k).length;
      if (blokYerlestir(m, k, g, adet)) {
        kotaDengele(k);
        if (kesildi) erkenKapat(k);
        yerlesti = true;
        g = ilkKapali >= 0 ? ilkKapali : k;
        break;
      }
      // Boş güne bile sığmıyorsa bu mekan hiçbir güne sığmaz → atanmamış.
      if (dolu[k].dk === 0) break;
    }
    // #665: kotalı günlere (kapalı gün ya da kapasite yüzünden) giremediyse kota aşılır: açık ve sığan, en az duraklı gün;
    // eşitlikte son noktası mekana en yakın gün. #1059 KK2: önce komşularının da açık olduğu günler.
    if (!yerlesti && yerlesebilir.has(m.id)) {
      const uzaklik = (k: number) => (km && dolu[k].son ? mesafeM(dolu[k].son!, km) : Infinity);
      const esKapaliSayisi = (k: number) => kapaliKomsular(m, k).length;
      const adaylar = sirali
        .map((_, k) => k)
        .filter((k) => !gundeKapali(m, sirali[k]))
        .sort((a, b) => esKapaliSayisi(a) - esKapaliSayisi(b) || sayi[a] - sayi[b] || uzaklik(a) - uzaklik(b) || a - b);
      // #903 KK3: önce dengeli kurala uyan günler; hiçbirine sığmazsa eskisi gibi.
      // Kota aşımında blok en çok ikili (doğrudan dip dibe komşusuyla); küme kotası olmayan güne yığılmaz.
      const k = adaylar.filter((x) => !uzakMevcut(m, x)).find((x) => blokYerlestir(m, x, g, 2)) ?? adaylar.find((x) => blokYerlestir(m, x, g, 2));
      if (k != null) yerlesti = true;
    }
    if (!yerlesti) {
      atanmamis.push(m);
      sigmayan.add(m.id);
    }
  }
  // #1059 KK3: gün içi sıra en kısa yol (en yakın komşu + 2-opt, `varsayilanSira`); yeni yerler günün mevcut duraklarının
  // ardından, son noktadan (ya da otelden) dizilir. Kapasiteyi aşarsa yerleşme sırası kalır.
  sonuc.forEach((s, k) => gunIciEnKisa(s, gunBasi[k], sirali[k].kapasiteDk ?? kapasite, dolu[k].dk));
  return { gunler: sonuc, atanmamis, bolgeSayisi, gerekceler };
}

/**
 * #665: günlerin durak kotası (mevcut dahil son sayı üst sınırı). `yeni` durak sırayla en az duraklı güne (eşitlikte erken
 * gün) yazılır: 7 / 4 gün → 2-2-2-1, 10 / 3 → 4-3-3. Mevcut durağı çok olan güne yeni kota düşmez.
 */
export function gunKotalari(mevcutSayi: number[], yeni: number): number[] {
  const kota = [...mevcutSayi];
  if (kota.length === 0) return kota;
  for (let i = 0; i < yeni; i++) {
    let en = 0;
    kota.forEach((n, k) => {
      if (n < kota[en]) en = k;
    });
    kota[en] += 1;
  }
  return kota;
}

/**
 * #1059 KK3: yeni mekanları en kısa yol sırasına dizer (`varsayilanSira`: `bas`tan en yakın komşu + 2-opt; `bas` yoksa en
 * batıdaki yer sabit başlangıç). Konumsuzlar sonda. Yol yeniden hesaplanır; toplam `kapasite`yi aşarsa dokunulmaz.
 */
function gunIciEnKisa(s: PlanGunSonucu, bas: Konum | null, kapasite: number, doluDk: number) {
  if (s.mekanlar.length < 2) return;
  const konumlu = enYakinKomsu(
    s.mekanlar.filter((m): m is KonumluMekan => konumVar(m)),
    bas,
  );
  const nokta = (i: number): Konum => (i < 0 ? bas! : konumlu[i]);
  const sira = varsayilanSira(konumlu.length, (a, b) => mesafeM(nokta(a), nokta(b)), bas != null, 'yok').map((i) => konumlu[i]);
  const yeni = [...sira, ...s.mekanlar.filter((m) => !konumVar(m))];
  const yol = (liste: PlanMekani[]) => {
    let dk = 0;
    let araba = 0;
    let onceki: Konum | null = bas;
    for (const m of liste) {
      const b = onceki ? bacakVarsa(onceki, m) : { dk: 0, araba: false };
      dk += b.dk;
      if (b.araba) araba += 1;
      onceki = konumu(m) ?? onceki;
    }
    return { dk, araba };
  };
  const eski = yol(s.mekanlar);
  const y = yol(yeni);
  if (doluDk - eski.dk + y.dk > kapasite) return;
  s.mekanlar = yeni;
  s.yolDk = y.dk;
  s.arabaBacagi = y.araba;
}

/** stops.minutes 15–480 (DB kısıtı); #140: 15'in katına yuvarlanmaz, tam dakika. */
export function durakDakikasi(dk: number): number {
  return Math.min(480, Math.max(15, Math.round(dk)));
}
