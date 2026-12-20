// #1570 Gezi yaratıcı · günlerin bölgelere dağıtılması. Üç geçiş, hepsi saf (Google'a ve AI'a istek yok):
//   1. Dağıtım (takvimsiz): gün kaldıkça her bölge için üssünden bir gün kurulur, değeri en yüksek bölge günü seçilir.
//   2. Takvim sırası: seçilen bölge günleri takvime dizilir; önce kapalı güne ve mevsime en az yer kaybettiren, sonra ilk
//      günü üsse yakın, en uzağı ortada bırakan sıra. Üs grupları kalış sırasıyla ve bitişik kalır.
//   3. Kurulum: günler gerçek takvimle (haftanın günü, ay) yeniden kurulur; taşınma günü önceki üsten çıkar, yenisinde biter.
import type { Konum } from '@/components/harita/tipler';
import { haftaGunu, parcala } from '@/lib/takvim';
import { googleGunu } from '@/schedule/acilis';

import { agirlik, gunKur, type Atlama, type GunAdayi, type GunSonucu } from './gunKur';
import {
  ONCELIK_SIRASI,
  TEMPO_AYARI,
  US_CEKIRDEK_DK,
  US_YAKIN_DK,
  YOL_CEZASI_DK,
  YOL_USTU_SAPMA_DK,
  type AdayYer,
  type PlanGunu,
  type Us,
  type YaraticiGirdisi,
  type YaraticiGunu,
  type YaraticiSonucu,
  type Yedek,
  type YedekNedeni,
  type Yol,
  type YolKaynagi,
} from './tipler';
import { kestirimYol, yolu } from './yol';

/** Üs verilmediğinde il merkezinin üs kimliği. */
export const MERKEZ_USSU = 'merkez';

/** Bu kadar sıralamaya kadar hepsi denenir (7 gün = 5040); fazlasında yer değiştirerek iyileştirilir. */
const TAM_ARAMA = 5040;
const EPS = 1e-6;
const HIC: ReadonlySet<string> = new Set();

/** Günün takvimi: ay (1–12) ve Google günü (0 = Pazar); tarihsiz günde null. */
type Takvim = { ay: number | null; gun: number | null };

function takvimi(g: YaraticiGunu): Takvim {
  return g.tarih ? { ay: parcala(g.tarih).ay, gun: googleGunu(haftaGunu(g.tarih)) } : { ay: null, gun: null };
}

const mevsimde = (y: AdayYer, t: Takvim) => t.ay === null || !y.acikAylar || y.acikAylar.includes(t.ay);
const acik = (y: AdayYer, t: Takvim) => t.gun === null || !(y.kapaliGunler ?? []).includes(t.gun);
const uygunGunde = (y: AdayYer, t: Takvim) => mevsimde(y, t) && acik(y, t);

/** 1. geçişte seçilen bölge günü (takvime henüz oturmamış). */
type SoyutGun = { bolge: string; us: Us; yerler: AdayYer[]; uzaklikDk: number; secim: number };
type Secim = { bolge: string; sonuc: GunSonucu; uzaklikDk: number; puan: number };
type Maliyet = [kayip: number, yol: number];

const kucuk = (a: Maliyet, b: Maliyet) => a[0] < b[0] - EPS || (Math.abs(a[0] - b[0]) <= EPS && a[1] < b[1] - EPS);

/** Sözlük sırasıyla bütün sıralamalar. */
function permutasyonlar<T>(a: readonly T[]): T[][] {
  if (a.length <= 1) return [[...a]];
  return a.flatMap((x, i) => permutasyonlar([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}

const faktoriyel = (n: number): number => (n <= 1 ? 1 : n * faktoriyel(n - 1));

/** Grupların (üs başına günler) kendi içinde en az maliyetli sırası; gruplar yer değiştirmez. Eşitlikte seçim sırası. */
function enIyiSira(gruplar: SoyutGun[][], maliyet: (s: SoyutGun[]) => Maliyet): SoyutGun[] {
  if (gruplar.reduce((n, gr) => n * faktoriyel(gr.length), 1) <= TAM_ARAMA) {
    let diziler: SoyutGun[][] = [[]];
    for (const gr of gruplar) diziler = diziler.flatMap((d) => permutasyonlar(gr).map((p) => [...d, ...p]));
    let en = diziler[0];
    let enM = maliyet(en);
    for (const d of diziler.slice(1)) {
      const m = maliyet(d);
      if (kucuk(m, enM)) [en, enM] = [d, m];
    }
    return en;
  }
  const sira = gruplar.flat();
  const grupNo = gruplar.flatMap((gr, i) => gr.map(() => i));
  let m = maliyet(sira);
  for (let iyilesti = true; iyilesti; ) {
    iyilesti = false;
    for (let i = 0; i < sira.length; i++) {
      for (let j = i + 1; j < sira.length && grupNo[j] === grupNo[i]; j++) {
        [sira[i], sira[j]] = [sira[j], sira[i]];
        const m2 = maliyet(sira);
        if (kucuk(m2, m)) {
          m = m2;
          iyilesti = true;
        } else [sira[i], sira[j]] = [sira[j], sira[i]];
      }
    }
  }
  return sira;
}

/**
 * Gezi planını kurar (#1570). Girdi: aday yerler (gezilecek, yemek, mola), günler, tempo, molalar, üsler. Çıktı: saatli
 * günler, plana girmeyenler (nedeniyle) ve öneri. Aynı girdi aynı planı verir.
 */
export function geziYarat(g: YaraticiGirdisi): YaraticiSonucu {
  const ayar = TEMPO_AYARI[g.tempo];
  // Yol, nokta çifti başına bir kez hesaplanır (aynı çift günler denenirken binlerce kez sorulur).
  const kaynak = g.yol ?? kestirimYol;
  const bellek = new Map<Konum, Map<Konum, Yol>>();
  const yol: YolKaynagi = (a, b) => {
    const satir = bellek.get(a) ?? new Map<Konum, Yol>();
    if (!bellek.has(a)) bellek.set(a, satir);
    const y = satir.get(b) ?? yolu(kaynak, a, b);
    if (!satir.has(b)) satir.set(b, y);
    return y;
  };
  const usler: Us[] = g.usler.length > 0 ? g.usler : [{ id: MERKEZ_USSU, konum: g.merkez }];
  const gunler = [...g.gunler].sort((a, b) => a.index - b.index);
  const takvimler = gunler.map(takvimi);
  const yemekler = g.adaylar.filter((y) => y.rol === 'yemek');
  const molaYerleri = g.adaylar.filter((y) => y.rol === 'mola');
  const dk = (a: Konum, b: Konum) => yol(a, b).dk;
  /** Üsten yürünerek ya da en çok `sinir` dk araçla varılan nokta. */
  const erisilir = (us: Us, k: Konum, sinir: number) => !yol(us.konum, k).arac || yol(us.konum, k).dk <= sinir;

  // Baştan elenenler: gezinin hiçbir gününde mevsiminde olmayan ya da açık olmayan yer.
  const yedekNedeni = new Map<string, YedekNedeni>();
  const geziler: AdayYer[] = [];
  for (const y of g.adaylar) {
    if (y.rol !== 'gezi') continue;
    if (gunler.length === 0) yedekNedeni.set(y.id, 'bolge');
    else if (takvimler.every((t) => !mevsimde(y, t))) yedekNedeni.set(y.id, 'mevsim');
    else if (takvimler.every((t) => !uygunGunde(y, t))) yedekNedeni.set(y.id, 'kapali');
    else geziler.push(y);
  }
  const yerler = new Map(g.adaylar.map((y) => [y.id, y]));

  // Bölgeler: merkez = bölgedeki gezilecek yerlerin ortalaması; bölgeye en yakın üs hizmet eder.
  const bolgeYerleri = new Map<string, AdayYer[]>();
  for (const y of geziler) bolgeYerleri.set(y.bolge, [...(bolgeYerleri.get(y.bolge) ?? []), y]);
  const ort = (s: number[]) => s.reduce((a, b) => a + b, 0) / s.length;
  const bolgeMerkezi = new Map<string, Konum>([...bolgeYerleri].map(([b, ys]) => [b, { lat: ort(ys.map((y) => y.konum.lat)), lng: ort(ys.map((y) => y.konum.lng)) }]));
  const merkezi = (b: string) => bolgeMerkezi.get(b)!;
  const bolgeUssu = (b: string): Us => usler.reduce((en, u) => (dk(u.konum, merkezi(b)) < dk(en.konum, merkezi(b)) - EPS ? u : en));

  const havuz = new Set(geziler.map((y) => y.id));
  const kullanilan = new Set<string>();
  const doluBolgeler = () => [...bolgeYerleri.keys()].filter((b) => bolgeYerleri.get(b)!.some((y) => havuz.has(y.id))).sort();

  /**
   * Günün adayları. Ana bölge üsse yakınsa (≤ `US_YAKIN_DK`) üs çevresindeki başka bölge yerleri de adaydır. Uzaksa yalnız
   * yol üstündeki ya da bölgeye yakın yerler, o da bölgeleri `yolUstu`ndeyse (kendi günü olmayan bölgeler: günü olan
   * bölgenin yeri başka güne taşınmaz); şehir içindeki yer uzak güne karışmaz, gece gezilebiliyorsa yalnız akşam yemeğinin
   * ardına aday olur.
   */
  const gunAdaylari = (bolge: string, bas: Us, bit: Us, yolUstu: ReadonlySet<string>): GunAdayi[] => {
    const m = merkezi(bolge);
    const yakin = (k: Konum, sinir: number) => erisilir(bas, k, sinir) || erisilir(bit, k, sinir);
    const yakinBolge = yakin(m, US_YAKIN_DK);
    const sapma = (us: Us, k: Konum) => dk(us.konum, k) + dk(k, m) - dk(us.konum, m);
    const adaylar: GunAdayi[] = [];
    for (const y of geziler) {
      if (!havuz.has(y.id)) continue;
      if (y.bolge === bolge) adaylar.push({ yer: y, neden: 'ana_bolge' });
      else if (yakinBolge) {
        if (yakin(y.konum, US_YAKIN_DK)) adaylar.push({ yer: y, neden: 'us_cevresi' });
      } else if (yakin(y.konum, US_CEKIRDEK_DK)) {
        if (y.gece) adaylar.push({ yer: y, neden: 'us_cevresi', yalnizGece: true });
      } else if (yolUstu.has(y.bolge) && (dk(y.konum, m) <= YOL_USTU_SAPMA_DK || Math.min(sapma(bas, y.konum), sapma(bit, y.konum)) <= YOL_USTU_SAPMA_DK)) adaylar.push({ yer: y, neden: 'yol_ustu' });
    }
    return adaylar;
  };
  const kur = (bolge: string, bas: Us, bit: Us, gunNo: number, uygun: (y: AdayYer) => boolean, yolUstu: ReadonlySet<string>): GunSonucu =>
    gunKur(gunAdaylari(bolge, bas, bit, yolUstu), {
      ayar,
      molalar: g.molalar,
      baslangic: bas,
      bitis: bit,
      gunNo,
      uygun,
      yol,
      yemekler: yemekler.filter((x) => !kullanilan.has(x.id)),
      molaYerleri: molaYerleri.filter((x) => !kullanilan.has(x.id)),
    });
  const isle = (s: GunSonucu) => {
    for (const id of s.geziler) havuz.delete(id);
    for (const id of s.mekanlar) kullanilan.add(id);
  };
  /**
   * Verilen bölgelerden puanı en yüksek gün: günün değeri eksi yol yükü (gidiş-dönüş her `YOL_CEZASI_DK` dk bir puan).
   * Eşitlikte üsse yakın bölge, sonra ad. Hiçbirine yer girmiyorsa null.
   */
  const enIyiGun = (bolgeler: string[], usu: (b: string) => { bas: Us; bit: Us }, gunNo: number, uygun: (y: AdayYer) => boolean, yolUstu: ReadonlySet<string>): Secim | null => {
    let en: Secim | null = null;
    for (const b of bolgeler) {
      const { bas, bit } = usu(b);
      const sonuc = kur(b, bas, bit, gunNo, uygun, yolUstu);
      if (sonuc.geziler.length === 0) continue;
      const uzaklikDk = dk(bit.konum, merkezi(b));
      const puan = sonuc.deger - (dk(bas.konum, merkezi(b)) + uzaklikDk) / YOL_CEZASI_DK;
      if (!en || puan > en.puan + EPS || (Math.abs(puan - en.puan) <= EPS && uzaklikDk < en.uzaklikDk - EPS)) en = { bolge: b, sonuc, uzaklikDk, puan };
    }
    return en;
  };

  // 1. Dağıtım: takvimsiz (yer, gezinin herhangi bir gününde gezilebiliyorsa aday). Bölgeler kendi yerleriyle (ve üs
  // çevresiyle) yarışır; yol üstü yerler hangi bölgelerin gün aldığı belli olunca, 3. geçişte eklenir.
  const herhangiGun = (y: AdayYer) => takvimler.some((t) => uygunGunde(y, t));
  const soyut: SoyutGun[] = [];
  while (soyut.length < gunler.length) {
    let bolgeler = doluBolgeler();
    // Her üs en az bir gün alır: kalan gün sayısı günsüz üs sayısına indiyse yalnız onların bölgeleri.
    const gunsuz = usler.filter((u) => !soyut.some((s) => s.us.id === u.id));
    if (usler.length > 1 && gunler.length - soyut.length <= gunsuz.length) {
      const onlarin = bolgeler.filter((b) => gunsuz.some((u) => u.id === bolgeUssu(b).id));
      if (onlarin.length > 0) bolgeler = onlarin;
    }
    const en = enIyiGun(bolgeler, (b) => ({ bas: bolgeUssu(b), bit: bolgeUssu(b) }), soyut.length, herhangiGun, HIC);
    if (!en) break;
    isle(en.sonuc);
    soyut.push({ bolge: en.bolge, us: bolgeUssu(en.bolge), yerler: en.sonuc.geziler.map((id) => yerler.get(id)!), uzaklikDk: en.uzaklikDk, secim: soyut.length });
  }

  // 2. Takvim sırası.
  const maliyet = (sira: SoyutGun[]): Maliyet => {
    let kayip = 0;
    let yolDk = sira[0].uzaklikDk + 0.5 * sira[sira.length - 1].uzaklikDk;
    sira.forEach((s, i) => {
      for (const y of s.yerler) if (!uygunGunde(y, takvimler[i])) kayip += agirlik(y);
      // Taşınma günü: önceki üsten bu günün bölgesine yol.
      if (i > 0 && sira[i - 1].us.id !== s.us.id) yolDk += dk(sira[i - 1].us.konum, merkezi(s.bolge));
    });
    return [kayip, yolDk];
  };
  const sira = soyut.length > 0 ? enIyiSira(usler.map((u) => soyut.filter((s) => s.us.id === u.id)).filter((gr) => gr.length > 0), maliyet) : [];

  // 3. Kurulum: gerçek takvimle, seçim sırasıyla (en değerli gün ortak yerlerden önce alır).
  havuz.clear();
  for (const y of geziler) havuz.add(y.id);
  kullanilan.clear();
  const gunUssu = gunler.map((_, i) => sira[Math.min(i, sira.length - 1)]?.us ?? usler[0]);
  const baslangicUssu = (i: number) => (i > 0 ? gunUssu[i - 1] : gunUssu[0]);
  const kurulu: ({ bolge: string; sonuc: GunSonucu } | null)[] = gunler.map(() => null);
  const atlamalar = new Map<string, Set<Atlama>>();
  const kaydet = (i: number, bolge: string, sonuc: GunSonucu) => {
    isle(sonuc);
    kurulu[i] = { bolge, sonuc };
    for (const [id, a] of sonuc.atlanan) atlamalar.set(id, (atlamalar.get(id) ?? new Set<Atlama>()).add(a));
  };
  const gunsuzBolgeler = new Set([...bolgeYerleri.keys()].filter((b) => !sira.some((s) => s.bolge === b)));
  for (const i of sira.map((_, n) => n).sort((a, b) => sira[a].secim - sira[b].secim)) {
    kaydet(i, sira[i].bolge, kur(sira[i].bolge, baslangicUssu(i), gunUssu[i], i, (y) => uygunGunde(y, takvimler[i]), gunsuzBolgeler));
  }
  // Kapalılık yüzünden boş kalan güne, kalan yerlerle kurulabilen en değerli bölge günü.
  gunler.forEach((_, i) => {
    if ((kurulu[i]?.sonuc.geziler.length ?? 0) > 0) return;
    const en = enIyiGun(doluBolgeler(), () => ({ bas: baslangicUssu(i), bit: gunUssu[i] }), i, (y) => uygunGunde(y, takvimler[i]), gunsuzBolgeler);
    if (en) kaydet(i, en.bolge, en.sonuc);
  });

  /** Günün ana bölgesi: en çok yeri (eşitlikte en çok değeri) olan bölge; yine eşitse günün etrafında kurulduğu bölge. */
  const anaBolge = (kurulan: string, sonuc: GunSonucu): string => {
    const toplam = new Map<string, [sayi: number, deger: number]>();
    for (const id of sonuc.geziler) {
      const y = yerler.get(id)!;
      const [sayi, deger] = toplam.get(y.bolge) ?? [0, 0];
      toplam.set(y.bolge, [sayi + 1, deger + agirlik(y)]);
    }
    let en = kurulan;
    for (const [b, [sayi, deger]] of toplam) {
      const [enSayi, enDeger] = toplam.get(en) ?? [0, 0];
      if (sayi > enSayi || (sayi === enSayi && deger > enDeger + EPS)) en = b;
    }
    return en;
  };
  const planGunleri: PlanGunu[] = gunler.map((gun, i) => {
    const k = kurulu[i];
    const dolu = !!k && k.sonuc.geziler.length > 0;
    const bolge = dolu ? anaBolge(k.bolge, k.sonuc) : null;
    // Durağın nedeni günün ana bölgesine göre: o bölgedeyse ana bölge; değilse üs çevresi ya da yol üstü.
    const yakinGun = !!bolge && (erisilir(baslangicUssu(i), merkezi(bolge), US_YAKIN_DK) || erisilir(gunUssu[i], merkezi(bolge), US_YAKIN_DK));
    const duraklar = !dolu ? [] : k.sonuc.duraklar.map((d) => (d.neden && d.yerId ? { ...d, neden: yerler.get(d.yerId)!.bolge === bolge ? ('ana_bolge' as const) : d.neden === 'ana_bolge' ? (yakinGun ? ('us_cevresi' as const) : ('yol_ustu' as const)) : d.neden } : d));
    return {
      gunId: gun.id,
      index: gun.index,
      bolge,
      baslangicUs: baslangicUssu(i).id,
      bitisUs: gunUssu[i].id,
      baslangicDk: ayar.baslangicDk,
      bitisDk: dolu ? k.sonuc.bitisDk : ayar.baslangicDk,
      donusYolDk: dolu ? k.sonuc.donusYolDk : 0,
      donusArac: dolu ? k.sonuc.donusArac : false,
      geziSayisi: dolu ? k.sonuc.geziler.length : 0,
      duraklar,
    };
  });

  // Plana girmeyenler: gün içinde denenip girmeyenin nedeni günden; hiçbir güne aday olmayanın bölgesi gün almamıştır.
  for (const y of geziler) {
    if (!havuz.has(y.id)) continue;
    const a = atlamalar.get(y.id);
    yedekNedeni.set(y.id, a?.has('tempo') ? 'tempo' : a?.has('sure') ? 'sure' : a?.has('kapali') ? 'kapali' : 'bolge');
  }
  for (const y of [...yemekler, ...molaYerleri]) if (y.oncelik === 'secili' && !kullanilan.has(y.id)) yedekNedeni.set(y.id, 'ogun');
  const yedekler: Yedek[] = [...yedekNedeni]
    .map(([yerId, neden]) => ({ yerId, neden, yer: yerler.get(yerId)! }))
    .sort((p, q) => ONCELIK_SIRASI.indexOf(p.yer.oncelik) - ONCELIK_SIRASI.indexOf(q.yer.oncelik) || (q.yer.oy ?? 0) - (p.yer.oy ?? 0) || p.yer.sira - q.yer.sira || (p.yerId < q.yerId ? -1 : 1))
    .map(({ yerId, neden }) => ({ yerId, neden }));

  // Öneri: dışarıda kalan en önemli (seçili ya da Mutlaka) yerin nedenine göre.
  const ilkOnemli = yedekler.find((x) => {
    const y = yerler.get(x.yerId)!;
    return y.rol === 'gezi' && (y.oncelik === 'secili' || y.oncelik === 'mutlaka') && (x.neden === 'tempo' || x.neden === 'sure' || x.neden === 'bolge');
  });
  const oneri: YaraticiSonucu['oneri'] = !ilkOnemli ? null : ilkOnemli.neden === 'bolge' || g.tempo === 'yogun' ? 'gun_ekle' : 'tempo_yukselt';

  // Tarihsiz günde plana giren mevsimlik yerler.
  const mevsimUyarilari = [...new Set(planGunleri.flatMap((p, i) => (takvimler[i].ay === null ? p.duraklar : []).flatMap((d) => (d.yerId && yerler.get(d.yerId)?.acikAylar ? [d.yerId] : []))))];

  return { gunler: planGunleri, yedekler, mevsimUyarilari, oneri };
}
