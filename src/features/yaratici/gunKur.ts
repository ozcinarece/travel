// #1570 Gezi yaratıcı · tek günün kurulması. Günün adayları (ana bölge + üs çevresi / yol üstü) önem sırasıyla denenir;
// her denemede gün saatli iskeletiyle baştan çizilir (üsten çıkış → sabah → öğle → mola → öğleden sonra → ikindi molası →
// akşam yemeği → gece yeri → üsse dönüş) ve akşam yemeğine vaktinde dönülüyorsa yer güne girer. Saf.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { varsayilanSira } from '@/schedule/siralama';
import { yakinMi } from '@/schedule/tempo';

import {
  AGIRLIK,
  AKSAM_BAS_DK,
  AKSAM_US_DK,
  GECE_YURUYUS_DK,
  GUNDE_YARIM_GUN,
  IKINDI_ARA_DK,
  IKINDI_BAS_DK,
  IKINDI_SON_DK,
  MEKAN_YURUYUS_DK,
  MOLA_SAPMA_DK,
  OGLE_BAS_DK,
  OGLE_ERKEN_DK,
  OGLE_SON_DK,
  OGUN_SAPMA_DK,
  ONCELIK_SIRASI,
  OY_AGIRLIGI,
  SECILI_SAPMA_DK,
  TAM_GUN_DK,
  YARIM_GUN_DK,
  type AdayYer,
  type DurakNedeni,
  type Mola,
  type MolaTuru,
  type Ogun,
  type PlanDuragi,
  type TempoAyari,
  type Us,
  type YolKaynagi,
} from './tipler';
import { ayniNokta, yolu } from './yol';

export type GunBaglami = {
  ayar: TempoAyari;
  molalar: readonly Mola[];
  /** Günün çıktığı üs ve gecelenen üs (taşınma gününde farklı). */
  baslangic: Us;
  bitis: Us;
  /** Günün sırası (0'dan); ikindi molasının türü günden güne döner. */
  gunNo: number;
  /** Yer bu gün gezilebilir mi (mevsim ve kapalı gün). */
  uygun: (y: AdayYer) => boolean;
  yol: YolKaynagi;
  /** Başka güne konmamış yemek ve mola yerleri. */
  yemekler: readonly AdayYer[];
  molaYerleri: readonly AdayYer[];
};

/** `yalnizGece`: yer bu güne yalnız akşam yemeğinden sonraki durak olarak girebilir (uzak bölge gününde şehir içi yer). */
export type GunAdayi = { yer: AdayYer; neden: DurakNedeni; yalnizGece?: boolean };
/** Aday bu güne neden girmedi. */
export type Atlama = 'tempo' | 'sure' | 'kapali';

export type GunSonucu = {
  duraklar: PlanDuragi[];
  /** Güne giren gezilecek yerler (gece yeri dahil). */
  geziler: string[];
  /** Güne giren yemek ve mola yerleri. */
  mekanlar: string[];
  /** Günün değeri: giren yerlerin ağırlık toplamı (bölge günleri bununla seçilir). */
  deger: number;
  baslangicDk: number;
  bitisDk: number;
  donusYolDk: number;
  donusArac: boolean;
  atlanan: Map<string, Atlama>;
};

/** Ziyaret süresi: yerin süresi × tempo çarpanı, 5 dk'ya yuvarlı, 15–480 dk. */
export function ziyaretDk(y: Pick<AdayYer, 'dakika'>, ayar: Pick<TempoAyari, 'sureCarpani'>): number {
  return Math.min(480, Math.max(15, Math.round((y.dakika * ayar.sureCarpani) / 5) * 5));
}

/** Yarım gün yükü: yarım günlük yer 1, tam günlük yer 2. */
export function yarimGunYuku(yerler: readonly Pick<AdayYer, 'dakika'>[]): number {
  return yerler.reduce((n, y) => n + (y.dakika >= TAM_GUN_DK ? 2 : y.dakika >= YARIM_GUN_DK ? 1 : 0), 0);
}

const ogunUyar = (y: AdayYer, ogun: Ogun) => (y.ogunler ?? ['ogle', 'aksam']).includes(ogun);
/** Eşitlik bozucu: il sırası, sonra kimlik (girdi sırasından bağımsız, hep aynı sonuç). */
const once = (a: AdayYer, b: AdayYer) => a.sira < b.sira || (a.sira === b.sira && a.id < b.id);
/** Yerin değeri: önem ağırlığı + oylar. */
export const agirlik = (y: Pick<AdayYer, 'oncelik' | 'oy'>) => AGIRLIK[y.oncelik] + OY_AGIRLIGI * (y.oy ?? 0);

/**
 * Günün molaları (#1573): seçilen her tür günde en çok bir kez, toplam `molaSayisi` kadar. Kahve (yoksa tatlı) öğle
 * yemeğinin ardından; çay bahçesi / tatlı / kahve ikindide (birden çoksa günden güne döner). Tek mola hakkı varsa ikindi.
 */
export function molaPlani(molalar: readonly Mola[], ayar: Pick<TempoAyari, 'molaSayisi'>, gunNo: number): { ogleSonrasi: MolaTuru | null; ikindi: MolaTuru | null } {
  const sec = new Set(molalar);
  const ogleAdayi: MolaTuru | null = sec.has('kahve') ? 'kahve' : sec.has('tatli') ? 'tatli' : null;
  const ikindiAdaylari = (['cay_bahcesi', 'tatli', 'kahve'] as const).filter((m) => sec.has(m) && m !== ogleAdayi);
  const ikindiAdayi: MolaTuru | null = ikindiAdaylari.length ? ikindiAdaylari[gunNo % ikindiAdaylari.length] : null;
  if (ayar.molaSayisi <= 0) return { ogleSonrasi: null, ikindi: null };
  if (ayar.molaSayisi === 1) return ikindiAdayi ? { ogleSonrasi: null, ikindi: ikindiAdayi } : { ogleSonrasi: null, ikindi: ogleAdayi };
  // Tek tür seçildiyse ikindiye konur (günün ortasında tek mola).
  return ikindiAdayi ? { ogleSonrasi: ogleAdayi, ikindi: ikindiAdayi } : { ogleSonrasi: null, ikindi: ogleAdayi };
}

type Cizelge = {
  duraklar: PlanDuragi[];
  mekanlar: string[];
  /** Akşam yemeğinin yerine (ya da üsse) varış: günün sığıp sığmadığı bununla ölçülür. */
  donusDk: number;
  bitisDk: number;
  donusYolDk: number;
  donusArac: boolean;
  /** Yeri bulunamayan öğün yuvası sayısı. */
  bosOgun: number;
  /** Öğle yemeği saat aralığının (`OGLE_ERKEN_DK`–`OGLE_SON_DK`) dışında başladı. */
  ogleDisi: boolean;
  /** Öğle yemeğine yer bulunamadı. */
  ogleBos: boolean;
  /** Öğle yemeği istenen sıraya (`ogleOnce`) konamadı: o noktada saat aralıktan erken ya da geç. */
  gecersiz?: 'erken' | 'gec';
};

/**
 * Verilen sırayla günün saatleri. `gezi` boşsa gün boştur (öğün de yok). `ogleOnce` verilirse öğle yemeği saat kuralıyla
 * değil, o sıradaki yerden hemen önce (`gezi.length` ise son yerden sonra) yenir; o noktada saat öğle aralığında değilse
 * sonuç `gecersiz`dir.
 */
function zamanla(gezi: readonly AdayYer[], gece: AdayYer | null, nedenler: ReadonlyMap<string, DurakNedeni>, b: GunBaglami, ogleOnce: number | null = null): Cizelge {
  const { ayar, yol } = b;
  const duraklar: PlanDuragi[] = [];
  const mekanlar: string[] = [];
  const bos: Cizelge = { duraklar, mekanlar, donusDk: ayar.baslangicDk, bitisDk: ayar.baslangicDk, donusYolDk: 0, donusArac: false, bosOgun: 0, ogleDisi: false, ogleBos: false };
  if (gezi.length === 0) return bos;
  /** Bulunulan saat öğle yemeğine başlamak için erken mi, geç mi (`ogleOnce` için). */
  const ogleSaati = (t: number): 'erken' | 'gec' | null => (t < OGLE_ERKEN_DK - 1e-6 ? 'erken' : t > OGLE_SON_DK + 1e-6 ? 'gec' : null);
  const plan = molaPlani(b.molalar, ayar, b.gunNo);
  // Durum tek nesnede: iç fonksiyonlar değiştirir.
  const d = { t: ayar.baslangicDk, konum: b.baslangic.konum as Konum, ogleBas: 0, ogleBitis: null as number | null, ikindi: false, bosOgun: 0, ogleBos: false };
  const dk = (a: Konum, c: Konum) => yolu(yol, a, c).dk;

  /** Durağı ekler; `yer` yoksa boş yuva (`bosKonum`da, verilmezse bulunulan yerde). `enErken`: bundan önce başlamaz. */
  const durakEkle = (tur: PlanDuragi['tur'], yer: AdayYer | null, sure: number, ek: Partial<PlanDuragi> = {}, enErken = 0, bosKonum: Konum = d.konum) => {
    const hedef = yer ? yer.konum : bosKonum;
    const y = yolu(yol, d.konum, hedef);
    const varis = Math.max(d.t + y.dk, enErken);
    duraklar.push({ tur, yerId: yer?.id ?? null, varisDk: varis, ayrilisDk: varis + sure, yolDk: y.dk, arac: y.arac, ...ek });
    d.t = varis + sure;
    d.konum = hedef;
  };
  /** Güzergâhta (bulunulan yer → `sonraki`) ya da bulunulan yere yürüme mesafesinde, en önemli ve en az saptıran yer; yoksa null. */
  const mekanSec = (liste: readonly AdayYer[], sonraki: Konum, sinir: number): AdayYer | null => {
    let en: { yer: AdayYer; sapma: number } | null = null;
    for (const x of liste) {
      if (mekanlar.includes(x.id) || !b.uygun(x)) continue;
      const sapma = dk(d.konum, x.konum) + dk(x.konum, sonraki) - dk(d.konum, sonraki);
      const git = yolu(yol, d.konum, x.konum);
      const yurunur = !git.arac && git.dk <= MEKAN_YURUYUS_DK;
      if (!yurunur && sapma > (x.oncelik === 'secili' ? SECILI_SAPMA_DK : sinir)) continue;
      if (!en || agirlik(x) > agirlik(en.yer) || (agirlik(x) === agirlik(en.yer) && (sapma < en.sapma - 1e-6 || (Math.abs(sapma - en.sapma) <= 1e-6 && once(x, en.yer))))) en = { yer: x, sapma };
    }
    return en?.yer ?? null;
  };
  const molaEkle = (tur: MolaTuru, sonraki: Konum, enErken = 0) => {
    const v = mekanSec(b.molaYerleri.filter((x) => x.molaTuru === tur), sonraki, MOLA_SAPMA_DK);
    if (v) mekanlar.push(v.id);
    durakEkle('mola', v, ayar.molaDk, { molaTuru: tur }, enErken);
  };
  /**
   * Öğle yemeği, sıradaki noktaya (`sonraki`) giderken. `varinca`: yola çıkmak için erken, varınca tam vakti; yemek
   * `sonraki`nin yanında yenir (yer, `OGLE_ERKEN_DK`'dan önce varılmayanlardan seçilir; yoksa boş yuva `sonraki`nde).
   */
  const ogleEkle = (sonraki: Konum, varinca = false, enErken = 0) => {
    // Yer, öğle aralığı bitmeden varılanlardan seçilir (saat zaten geçtiyse `OGUN_SAPMA_DK` içindekilerden): dönüş
    // yolundaki uzak lokanta yüzünden yemek ikindiye kalmaz.
    const enGec = Math.max(OGLE_SON_DK, d.t + OGUN_SAPMA_DK) + 1e-6;
    const varisi = (x: AdayYer) => d.t + dk(d.konum, x.konum);
    const liste = b.yemekler.filter((x) => ogunUyar(x, 'ogle') && varisi(x) <= enGec && (!varinca || varisi(x) >= OGLE_ERKEN_DK - 1e-6));
    const v = mekanSec(liste, sonraki, OGUN_SAPMA_DK);
    if (v) mekanlar.push(v.id);
    else {
      d.bosOgun += 1;
      d.ogleBos = true;
    }
    durakEkle('ogle', v, ayar.ogleDk, {}, enErken, varinca ? sonraki : d.konum);
    d.ogleBas = d.t - ayar.ogleDk;
    d.ogleBitis = d.t;
    if (plan.ogleSonrasi) molaEkle(plan.ogleSonrasi, sonraki);
  };
  /** İkindi molası zamanı mı. `bitis`: sıradaki yer bitince saat. */
  const ikindiZamani = (bitis: number): boolean =>
    !!plan.ikindi && !d.ikindi && d.ogleBitis !== null && d.t - d.ogleBitis >= IKINDI_ARA_DK && (d.t >= IKINDI_BAS_DK || (bitis > IKINDI_SON_DK && d.t >= IKINDI_BAS_DK - 30));

  // Uzun kahvaltı: günün ilk durağı (üsle ilk yer arasında bir kahvaltı yeri; yoksa üste, boş yuva).
  if (b.molalar.includes('uzun_kahvalti')) {
    const v = mekanSec(b.yemekler.filter((x) => ogunUyar(x, 'kahvalti')), gezi[0].konum, OGUN_SAPMA_DK);
    if (v) mekanlar.push(v.id);
    durakEkle('kahvalti', v, ayar.kahvaltiDk, { molaTuru: 'uzun_kahvalti' });
  }
  for (const [i, y] of gezi.entries()) {
    const sure = ziyaretDk(y, ayar);
    const varis = () => d.t + dk(d.konum, y.konum);
    const bitis = () => varis() + sure;
    // Öğle: vakti geldiyse önce yemek. Bu yere varış ya da yerin bitişi öğle aralığını aşacaksa: yola çıkmadan (vakit
    // erken değilse) ya da varınca yenir. Sabah erken başlayıp aralığı aşan uzun yerde yemek yerden sonraya kalır.
    if (ogleOnce !== null) {
      if (i === ogleOnce) {
        const saat = ogleSaati(d.t);
        if (saat) return { ...bos, gecersiz: saat };
        ogleEkle(y.konum);
      }
    } else if (d.ogleBitis === null) {
      if (d.t >= OGLE_BAS_DK) ogleEkle(y.konum);
      else if (varis() >= OGLE_BAS_DK || bitis() > OGLE_SON_DK) {
        if (d.t >= OGLE_ERKEN_DK) ogleEkle(y.konum);
        else if (varis() >= OGLE_ERKEN_DK) ogleEkle(y.konum, true);
      }
    }
    if (ikindiZamani(bitis())) {
      molaEkle(plan.ikindi!, y.konum);
      d.ikindi = true;
    }
    durakEkle('gezi', y, sure, { neden: nedenler.get(y.id) });
  }
  // Gün öğleden önce bittiyse de öğle yemeği vardır (en erken saatinde).
  if (d.ogleBitis === null) {
    const saat = ogleOnce !== null ? ogleSaati(d.t) : null;
    if (saat) return { ...bos, gecersiz: saat };
    ogleEkle(b.bitis.konum, false, OGLE_ERKEN_DK);
  }
  // Yerler ikindiden önce bittiyse mola yine vardır: dönüş yolunda, öğle yemeğinden en az `IKINDI_ARA_DK` sonra.
  // Öğle sonrası molasından beri yer gezilmediyse ikinci mola konmaz (art arda iki mola olmaz).
  if (plan.ikindi && !d.ikindi && duraklar[duraklar.length - 1].tur !== 'mola') {
    molaEkle(plan.ikindi, b.bitis.konum, d.ogleBitis! + IKINDI_ARA_DK);
    d.ikindi = true;
  }
  // Akşam yemeği: üsse yakın, en önemli yer; aynı önemde yolu en az uzatan (yemekten sonra gece yeri varsa ona, yoksa
  // üsse giderken). Yoksa üste boş yuva. Erken dönülürse yemek `AKSAM_BAS_DK`'da başlar.
  const yemektenSonra = gece ? gece.konum : b.bitis.konum;
  let aksam: { yer: AdayYer; toplam: number } | null = null;
  for (const x of b.yemekler) {
    if (!ogunUyar(x, 'aksam') || mekanlar.includes(x.id) || !b.uygun(x)) continue;
    const useYol = yolu(yol, x.konum, b.bitis.konum);
    if (useYol.arac && useYol.dk > (x.oncelik === 'secili' ? SECILI_SAPMA_DK : AKSAM_US_DK)) continue;
    const toplam = dk(d.konum, x.konum) + dk(x.konum, yemektenSonra);
    if (!aksam || agirlik(x) > agirlik(aksam.yer) || (agirlik(x) === agirlik(aksam.yer) && (toplam < aksam.toplam - 1e-6 || (Math.abs(toplam - aksam.toplam) <= 1e-6 && once(x, aksam.yer))))) aksam = { yer: x, toplam };
  }
  const aksamKonumu = aksam ? aksam.yer.konum : b.bitis.konum;
  const aksamYolu = yolu(yol, d.konum, aksamKonumu);
  const donusDk = d.t + aksamYolu.dk;
  if (aksam) mekanlar.push(aksam.yer.id);
  else d.bosOgun += 1;
  const aksamBas = Math.max(donusDk, AKSAM_BAS_DK);
  duraklar.push({ tur: 'aksam', yerId: aksam?.yer.id ?? null, varisDk: aksamBas, ayrilisDk: aksamBas + ayar.aksamDk, yolDk: aksamYolu.dk, arac: aksamYolu.arac });
  d.t = aksamBas + ayar.aksamDk;
  d.konum = aksamKonumu;
  // Gece yeri: akşam yemeğinden sonra, üsse yürüme mesafesinde (akşam yemeği son durak olmak zorunda değil).
  if (gece) durakEkle('gece', gece, ziyaretDk(gece, ayar), { neden: nedenler.get(gece.id) });
  const donus = yolu(yol, d.konum, b.bitis.konum);
  const ogleDisi = d.ogleBas < OGLE_ERKEN_DK - 1e-6 || d.ogleBas > OGLE_SON_DK + 1e-6;
  return { duraklar, mekanlar, donusDk, bitisDk: d.t + donus.dk, donusYolDk: donus.dk, donusArac: donus.arac, bosOgun: d.bosOgun, ogleDisi, ogleBos: d.ogleBos };
}

/** `yerler`in `bas`tan çıkıp `bit`te biten en kısa sırası (en yakın komşu + 2-opt, kuş uçuşu). */
function sirala(yerler: readonly AdayYer[], bas: Konum, bit: Konum): AdayYer[] {
  const nokta = (i: number): Konum => (i === -1 ? bas : i === -2 ? bit : yerler[i].konum);
  return varsayilanSira(yerler.length, (i, j) => mesafeM(nokta(i), nokta(j)), true, ayniNokta(bas, bit) ? 'ayni' : 'ayri').map((i) => yerler[i]);
}

/**
 * Günün sırası ve saatleri. Temel sıra üsten çıkıp üsse dönen en kısa döngüdür; döngü iki yönde de aynı uzunlukta olduğundan
 * iki yön de denenir. Üsse yürüme mesafesindeki yerler (şehir içi) varsa döngü onları sabah ve akşamüstü diye ikiye
 * bölebilir; bu yüzden "önce şehir içi, sonra dışarısı" ve tersi de denenir. Seçim sırasıyla: akşam yemeğine vaktinde
 * dönülen, öğle yemeği saatinde olan, öğün yeri bulunan, şehir içini bölmeyen, erken dönen. Taşınma gününde yön tektir.
 * Seçilen sırada öğle yemeğine yer bulunamadıysa yemek, saat aralığında kalan başka bir sıraya kaydırılarak yeniden denenir.
 */
function cizelgele(gezi: readonly AdayYer[], gece: AdayYer | null, nedenler: ReadonlyMap<string, DurakNedeni>, b: GunBaglami): Cizelge {
  const us = b.baslangic.konum;
  const temel = gezi.length <= 1 ? [...gezi] : sirala(gezi, us, b.bitis.konum);
  const diziler: AdayYer[][] = [temel];
  const ic = new Set<string>();
  if (gezi.length > 1 && ayniNokta(us, b.bitis.konum)) {
    diziler.push([...temel].reverse());
    for (const y of gezi) if (!yolu(b.yol, us, y.konum).arac) ic.add(y.id);
    if (ic.size > 0 && ic.size < gezi.length) {
      const icYerler = gezi.filter((y) => ic.has(y.id));
      const dis = sirala(gezi.filter((y) => !ic.has(y.id)), us, us);
      for (const d of [dis, [...dis].reverse()]) {
        diziler.push([...sirala(icYerler, us, d[0].konum), ...d], [...d, ...sirala(icYerler, d[d.length - 1].konum, us)]);
      }
    }
  }
  /** Şehir içi yerlerin kaç parçaya bölündüğü. */
  const parca = (dizi: readonly AdayYer[]) => dizi.filter((y, i) => ic.has(y.id) && (i === 0 || !ic.has(dizi[i - 1].id))).length;
  const puan = (dizi: readonly AdayYer[], c: Cizelge) => [c.donusDk <= b.ayar.enGecDonusDk ? 0 : 1, c.ogleDisi ? 1 : 0, c.bosOgun, parca(dizi), c.donusDk];
  let en: { c: Cizelge; p: number[] } | null = null;
  const dene = (dizi: readonly AdayYer[], c: Cizelge) => {
    const p = puan(dizi, c);
    const fark = en ? p.map((x, i) => x - en!.p[i]).find((x) => Math.abs(x) > 1e-6) ?? 0 : -1;
    if (fark < 0) en = { c, p };
  };
  for (const dizi of diziler) dene(dizi, zamanla(dizi, gece, nedenler, b));
  // Seçilen günde öğle yemeğine yer bulunamadıysa (saat kuralının koyduğu noktada lokanta yok): yemek, saat aralığında
  // kalan başka bir sıraya kaydırılarak yeniden denenir. Yer bulunan günlerin sırası bundan etkilenmez.
  if (en!.c.ogleBos) {
    for (const dizi of diziler) {
      for (let k = 0; k <= dizi.length; k++) {
        const a = zamanla(dizi, gece, nedenler, b, k);
        if (a.gecersiz === 'gec') break;
        if (!a.gecersiz) dene(dizi, a);
      }
    }
  }
  return en!.c;
}

/**
 * Günü kurar. Adaylar önem sırasıyla denenir (seçili → Mutlaka → Tercihen → Yer kalırsa); aynı önemde önce güne girmiş bir
 * yere yürüme mesafesindeki aday (#1059: dip dibe yerler aynı güne), sonra ana bölge, oy, il sırası; üs çevresinden gelen
 * yer bir basamak geride. Yer, günün yer sayısı (`enCok`) ve yarım gün sınırı aşılmıyor ve akşam yemeğine vaktinde
 * dönülüyorsa girer. Akşam gezilebilen ve bitiş üssüne yürüme mesafesindeki yer gündüz sırasına değil akşam yemeğinin
 * ardına konur.
 */
export function gunKur(adaylar: readonly GunAdayi[], b: GunBaglami): GunSonucu {
  const atlanan = new Map<string, Atlama>();
  const nedenler = new Map<string, DurakNedeni>();
  const kalan: GunAdayi[] = [];
  const geceAdaylari: GunAdayi[] = [];
  for (const a of adaylar) {
    if (!b.uygun(a.yer)) atlanan.set(a.yer.id, 'kapali');
    else if (a.yalnizGece) geceAdaylari.push(a);
    else kalan.push(a);
  }
  let gezi: AdayYer[] = [];
  let gece: AdayYer | null = null;
  let cizelge = zamanla([], null, nedenler, b);

  /** Güne girmiş bir yere yürüme mesafesinde mi (#1059: aynı önemde, dip dibe yer önce denenir). */
  const komsu = (y: AdayYer) => gezi.some((x) => yakinMi(x.konum, y.konum)) || (!!gece && yakinMi(gece.konum, y.konum));
  /**
   * Önem basamağı (0 = en önemli). Üs çevresinden gelen yer bir basamak geride sayılır (kullanıcının seçtiği hariç): şehir
   * günü önce şehrin kendi yerleriyle dolar, çevredeki "Mutlaka" şehirdeki "Tercihen"den sonra denenir. Yol üstü yer
   * geride sayılmaz (zaten güzergâhta).
   */
  const basamak = (a: GunAdayi) => {
    const i = ONCELIK_SIRASI.indexOf(a.yer.oncelik);
    return a.neden === 'us_cevresi' && i > 0 ? i + 1 : i;
  };
  const geceYakin = (y: AdayYer) => {
    const yuru = yolu(b.yol, y.konum, b.bitis.konum);
    return !yuru.arac && yuru.dk <= GECE_YURUYUS_DK;
  };
  /** Günün çizelgesi; günde gece yerinden başka yer yoksa o yer gündüz gezilir. */
  const ciz = (g: readonly AdayYer[], gc: AdayYer | null): Cizelge => (g.length === 0 && gc ? cizelgele([gc], null, nedenler, b) : cizelgele(g, gc, nedenler, b));

  while (kalan.length > 0 && gezi.length + (gece ? 1 : 0) < b.ayar.enCok) {
    const anahtar = new Map(kalan.map((a) => [a.yer.id, { basamak: basamak(a), komsu: komsu(a.yer) ? 0 : 1, ana: a.neden === 'ana_bolge' ? 0 : 1 }] as const));
    kalan.sort((p, q) => {
      const x = anahtar.get(p.yer.id)!;
      const y = anahtar.get(q.yer.id)!;
      return x.basamak - y.basamak || x.komsu - y.komsu || x.ana - y.ana || (q.yer.oy ?? 0) - (p.yer.oy ?? 0) || p.yer.sira - q.yer.sira || (p.yer.id < q.yer.id ? -1 : 1);
    });
    const a = kalan.shift()!;
    const y = a.yer;
    const geceOlur: boolean = !gece && !!y.gece && geceYakin(y);
    const dGezi: AdayYer[] = geceOlur ? gezi : [...gezi, y];
    const dGece: AdayYer | null = geceOlur ? y : gece;
    if (yarimGunYuku(dGezi) > GUNDE_YARIM_GUN) {
      atlanan.set(y.id, 'sure');
      continue;
    }
    nedenler.set(y.id, a.neden);
    const c = ciz(dGezi, dGece);
    if (c.donusDk <= b.ayar.enGecDonusDk) {
      gezi = dGezi;
      gece = dGece;
      cizelge = c;
    } else {
      nedenler.delete(y.id);
      atlanan.set(y.id, 'sure');
    }
  }
  for (const a of kalan) atlanan.set(a.yer.id, 'tempo');
  // Uzak bölge günü: şehir içindeki gece yeri yalnız akşam yemeğinin ardına girer (günde yer varsa ve sayı dolmadıysa).
  if (!gece && gezi.length > 0 && gezi.length < b.ayar.enCok) {
    const a = geceAdaylari
      .filter((x) => !!x.yer.gece && geceYakin(x.yer))
      .sort((p, q) => ONCELIK_SIRASI.indexOf(p.yer.oncelik) - ONCELIK_SIRASI.indexOf(q.yer.oncelik) || (q.yer.oy ?? 0) - (p.yer.oy ?? 0) || p.yer.sira - q.yer.sira || (p.yer.id < q.yer.id ? -1 : 1))[0];
    if (a) {
      gece = a.yer;
      nedenler.set(a.yer.id, a.neden);
      cizelge = ciz(gezi, gece);
    }
  }

  const yerler = gece ? [...gezi, gece] : gezi;
  const seciliMekan = [...b.yemekler, ...b.molaYerleri].filter((x) => x.oncelik === 'secili' && cizelge.mekanlar.includes(x.id));
  const yuvarla = (x: PlanDuragi): PlanDuragi => ({ ...x, varisDk: Math.round(x.varisDk), ayrilisDk: Math.round(x.ayrilisDk), yolDk: Math.round(x.yolDk) });
  return {
    duraklar: cizelge.duraklar.map(yuvarla),
    geziler: yerler.map((x) => x.id),
    mekanlar: cizelge.mekanlar,
    deger: [...yerler, ...seciliMekan].reduce((n, x) => n + agirlik(x), 0),
    baslangicDk: b.ayar.baslangicDk,
    bitisDk: Math.round(cizelge.bitisDk),
    donusYolDk: Math.round(cizelge.donusYolDk),
    donusArac: cizelge.donusArac,
    atlanan,
  };
}
