// #1570 Gezi yaratıcı fikstürü: Bolu, Bitlis ve Eskişehir il listelerinden aday yerler, örnek girdi ve planın okunur metni.
// İl listelerinde (`icerik/iller/*.json`) konum, süre, bölge, mevsim ve öğün bilgisi yok. Buradaki değerler ÖRNEK
// VARSAYIMDIR; gerçekleri il çalışma alanından gelecek (#1574):
// - Konum: yaklaşık nokta (`ilFiksturu`: Bolu elle, öbür illerde merkezden `merkeze_km` × 0,85 uzakta, ilçesinin yönünde);
//   aynı noktaya düşen yerler birkaç yüz metre dağıtılır.
// - Süre: hazır gezilerde (`icerik/geziler`) geçen yerin oradaki `sure_dk`'sı; yoksa `SURE` tablosu; yoksa kategori süresi.
// - Kapalı gün: hazır gezilerdeki `kapali_gunler`.
// - Mevsim ve öğün: il listesindeki `neden` notundan (ör. Nemrut "yol mayıs ortası açılıp ilk karda kapanır").
// - Önem: il sırasından (1–6 Mutlaka, 7–20 Tercihen, sonrası Yer kalırsa); gerçekte ilgi alanı eşlemesinden gelecek.
// - İlgi alanları (`ornekIlgiAlanlari`): il listesinin kategorilerinden (Doğa, Tarihi yapılar, Müzeler, Çarşılar,
//   Aktiviteler); alan içinde il sırasıyla ilk 3 yer Mutlaka, sonraki 4 Tercihen, kalanı Yer kalırsa. İlgi alanı seçilen
//   örnekte (`ilgiler`) yalnız seçilen alanların yerleri adaydır.
// - Bölge: ilçeden; il merkezinde merkeze uzaklıktan.
import type { Konum } from '@/components/harita/tipler';
import { ilgiOnceligi, type EslemeOnceligi, type IlgiEslemesi } from '@/features/yaratici/ilgi';
import type { AdayYer, Mola, MolaTuru, Ogun, Oncelik, PlanDuragi, Tempo, Us, YaraticiGirdisi, YaraticiGunu, YaraticiSonucu, YedekNedeni } from '@/features/yaratici/tipler';
import { tarihEkle } from '@/lib/takvim';
import { dakikaSaat } from '@/schedule/tempo';

import boluIkiGun from '../../icerik/geziler/boluda-iki-gun.json';
import eskisehirUcGun from '../../icerik/geziler/eskisehirde-uc-gun.json';
import goynukSunnet from '../../icerik/geziler/goynuk-ve-sunnet-golu.json';
import odunpazariSazova from '../../icerik/geziler/odunpazarindan-sazovaya-uc-gun.json';
import yedigollerMengen from '../../icerik/geziler/yedigoller-ve-mengen.json';
import bitlisIl from '../../icerik/iller/bitlis.json';
import boluIl from '../../icerik/iller/bolu.json';
import eskisehirIl from '../../icerik/iller/eskisehir.json';

import { BOLU_MERKEZ, BOLU_NOKTA, ILLER, nokta } from './ilFiksturu';

export type YaraticiIli = 'bolu' | 'bitlis' | 'eskisehir';
type Satir = { sira: number; ad: string; kategori: string; amaclar?: string[]; ilce: string | null; merkeze_km: number | null; place_id?: string | null; gorunur?: boolean };
type IlDosyasi = { oneriler: Satir[] };
type HazirGezi = { gunler: { duraklar: { place_id: string; sure_dk: number; kapali_gunler: string[] }[] }[] };

const KATEGORI_DK: Readonly<Record<string, number>> = { doga: 90, tarih: 40, muze: 60, carsi: 45, aktivite: 120, manzara: 25, yemek: 60, tatli_kahve: 30 };
/** Hazır gezilerdeki gün adları → Google günü (0 = Pazar). */
const GUN_NO: Readonly<Record<string, number>> = { pazar: 0, pazartesi: 1, salı: 2, çarşamba: 3, perşembe: 4, cuma: 5, cumartesi: 6 };
const ARALIK = (ilk: number, son: number) => Array.from({ length: son - ilk + 1 }, (_, i) => ilk + i);
const KIS = [12, 1, 2, 3];

/** Hazır gezilerde geçen yerlerin süresi ve kapalı günleri (`place_id` ile). */
const HAZIR = new Map<string, { dakika: number; kapaliGunler: number[] }>();
for (const gezi of [boluIkiGun, yedigollerMengen, goynukSunnet, eskisehirUcGun, odunpazariSazova] as unknown as HazirGezi[]) {
  for (const gun of gezi.gunler) {
    for (const d of gun.duraklar) if (!HAZIR.has(d.place_id)) HAZIR.set(d.place_id, { dakika: d.sure_dk, kapaliGunler: d.kapali_gunler.map((k) => GUN_NO[k]) });
  }
}

type IlTanimi = {
  ad: string;
  satirlar: Satir[];
  merkez: Konum;
  konum: (s: Satir) => Konum;
  bolge: (s: Satir) => string;
  sure: Readonly<Record<number, number>>;
  acikAylar: Readonly<Record<number, number[]>>;
  ogunler: Readonly<Record<number, Ogun[]>>;
  molaTuru: Readonly<Record<number, MolaTuru>>;
};

/** Aynı noktaya düşen yerleri ayırmak için sıraya bağlı (rastgele değil) küçük kayma: en çok ~650 m. */
function dagit(k: Konum, sira: number): Konum {
  return { lat: k.lat + (((sira * 37) % 11) - 5) * 0.0012, lng: k.lng + (((sira * 53) % 11) - 5) * 0.0015 };
}
const yonlu = (merkez: Konum, yon: Readonly<Record<string, number>>, ozel: Readonly<Record<number, number>>) => (s: Satir) =>
  dagit(nokta(merkez, s.merkeze_km ?? 0, ozel[s.sira] ?? yon[s.ilce ?? ''] ?? 0), s.sira);

const BITLIS_MERKEZ: Konum = { lat: 38.4, lng: 42.11 };

const IL: Record<YaraticiIli, IlTanimi> = {
  bolu: {
    ad: 'Bolu',
    satirlar: (boluIl as IlDosyasi).oneriler,
    merkez: BOLU_MERKEZ,
    konum: (s) => ({ lat: BOLU_NOKTA[s.sira][0], lng: BOLU_NOKTA[s.sira][1] }),
    // Merkez ilçesi: çarşı (≤ 3 km) 'merkez'; Kartalkaya ve yolundaki Sarıalan ayrı bölge; Gölcük, Akkaya ve At Yaylası çevre.
    bolge: (s) =>
      s.ilce === 'Merkez'
        ? (s.merkeze_km ?? 0) <= 3
          ? 'merkez'
          : s.sira === 5 || s.sira === 28
            ? 'kartalkaya'
            : 'merkez-cevresi'
        : ({ Mudurnu: 'abant-mudurnu', Mengen: 'yedigoller-mengen', Göynük: 'goynuk', Yeniçağa: 'yenicaga-gerede', Gerede: 'yenicaga-gerede', Seben: 'seben', Kıbrıscık: 'kibriscik' }[s.ilce ?? ''] ?? 'diger'),
    sure: { 4: 60, 5: 180, 7: 120, 13: 90, 22: 60, 29: 180, 30: 120, 46: 45 },
    // Yedigöller "kar ve buzda yol kapanabilir"; Esentepe kayak merkezi.
    acikAylar: { 2: ARALIK(4, 11), 29: KIS },
    // Hacı Şakirler ve Akşemsettinoğlu konakları: "köy kahvaltısı".
    ogunler: { 41: ['kahvalti'], 42: ['kahvalti'] },
    molaTuru: { 43: 'tatli', 44: 'kahve' },
  },
  bitlis: {
    ad: 'Bitlis',
    satirlar: (bitlisIl as IlDosyasi).oneriler,
    merkez: BITLIS_MERKEZ,
    // Yönler (derece, kuzeyden saat yönünde): Tatvan ve göl kuzeydoğuda; Nemrut 25, Nazik Gölü 16, Başhan güneybatıda (220).
    konum: yonlu(BITLIS_MERKEZ, { Merkez: 0, Tatvan: 53, Ahlat: 40, Adilcevaz: 50 }, { 1: 25, 5: 47, 15: 220, 17: 48, 20: 16, 21: 55, 29: 55 }),
    bolge: (s) => (s.ilce === 'Merkez' ? ((s.merkeze_km ?? 0) <= 5 ? 'merkez' : 'merkez-cevresi') : ({ Tatvan: 'tatvan-nemrut', Ahlat: 'ahlat', Adilcevaz: 'adilcevaz' }[s.ilce ?? ''] ?? 'diger')),
    sure: { 1: 150, 2: 75, 5: 480, 8: 120, 28: 180 },
    // Nemrut "yol mayıs ortası açılıp ilk karda kapanır"; Süphan "yazın zirve tırmanışı"; plaj yazın; kayak merkezi kışın.
    acikAylar: { 1: ARALIK(5, 10), 5: ARALIK(6, 9), 8: ARALIK(6, 9), 28: KIS },
    // Büryan Salonu: "sabah avşor çorbası ve büryanla güne başlanan esnaf lokantası".
    ogunler: { 11: ['kahvalti', 'ogle'] },
    molaTuru: {},
  },
  eskisehir: {
    ad: 'Eskişehir',
    satirlar: (eskisehirIl as IlDosyasi).oneriler,
    merkez: ILLER.eskisehir.merkez,
    konum: yonlu(ILLER.eskisehir.merkez, ILLER.eskisehir.yon, ILLER.eskisehir.ozel),
    bolge: (s) =>
      ({ Odunpazarı: 'merkez', Tepebaşı: 'merkez', Han: 'frig-vadisi', Seyitgazi: 'frig-vadisi', Sivrihisar: 'sivrihisar', Mihalıççık: 'mihaliccik', Çifteler: 'cifteler', İnönü: 'inonu' }[s.ilce ?? ''] ?? 'diger'),
    sure: { 3: 120, 4: 120, 5: 45, 14: 75, 15: 90, 16: 45, 25: 60 },
    acikAylar: {},
    ogunler: {},
    molaTuru: { 11: 'tatli', 23: 'tatli', 41: 'tatli' },
  },
};

const BOLGE_ADI: Readonly<Record<string, string>> = {
  merkez: 'Merkez',
  'merkez-cevresi': 'Merkez çevresi',
  kartalkaya: 'Kartalkaya',
  'abant-mudurnu': 'Abant ve Mudurnu',
  'yedigoller-mengen': 'Yedigöller ve Mengen',
  goynuk: 'Göynük',
  'yenicaga-gerede': 'Yeniçağa ve Gerede',
  seben: 'Seben',
  kibriscik: 'Kıbrıscık',
  'tatvan-nemrut': 'Tatvan ve Nemrut',
  ahlat: 'Ahlat',
  adilcevaz: 'Adilcevaz',
  'frig-vadisi': 'Frig Vadisi',
  sivrihisar: 'Sivrihisar',
  mihaliccik: 'Mihalıççık',
  cifteler: 'Çifteler',
  inonu: 'İnönü',
};

const oncelik = (sira: number): Oncelik => (sira <= 6 ? 'mutlaka' : sira <= 20 ? 'tercihen' : 'kalirsa');

export type IlVerisi = { il: YaraticiIli; ad: string; merkez: Konum; adaylar: AdayYer[]; adlar: Map<string, string> };

/** İlin aday yerleri: kimlikli ve görünür satırlar; kimlik `<il>-<sira>`. */
export function ilVerisi(il: YaraticiIli): IlVerisi {
  const t = IL[il];
  const adlar = new Map<string, string>();
  const adaylar = t.satirlar
    .filter((s) => s.place_id && s.gorunur !== false)
    .map((s): AdayYer => {
      const id = `${il}-${s.sira}`;
      adlar.set(id, s.ad);
      const konum = t.konum(s);
      const hazir = HAZIR.get(s.place_id!);
      const rol = s.kategori === 'yemek' ? 'yemek' : s.kategori === 'tatli_kahve' ? 'mola' : 'gezi';
      return {
        id,
        konum,
        bolge: t.bolge(s),
        rol,
        dakika: hazir?.dakika ?? t.sure[s.sira] ?? KATEGORI_DK[s.kategori] ?? 45,
        oncelik: oncelik(s.sira),
        sira: s.sira,
        ...(t.ogunler[s.sira] ? { ogunler: t.ogunler[s.sira] } : {}),
        ...(rol === 'mola' ? { molaTuru: t.molaTuru[s.sira] ?? 'tatli' } : {}),
        ...(t.acikAylar[s.sira] ? { acikAylar: t.acikAylar[s.sira] } : {}),
        ...(hazir && hazir.kapaliGunler.length > 0 ? { kapaliGunler: hazir.kapaliGunler } : {}),
        ...(s.amaclar?.includes('gece') ? { gece: true } : {}),
      };
    });
  return { il, ad: t.ad, merkez: t.merkez, adaylar, adlar };
}

export type OrnekIlgiAlani = IlgiEslemesi & { ad: string };

const MANZARA_DOGA = (s: Satir) => s.kategori === 'manzara' && !!s.amaclar?.includes('doga');
/** Örnek ilgi alanları: il listesinin kategorilerinden (manzara yeri amacına göre doğaya ya da tarihe). */
const ILGI_TANIMI: readonly { id: string; ad: string; uyar: (s: Satir) => boolean }[] = [
  { id: 'doga', ad: 'Doğa', uyar: (s) => s.kategori === 'doga' || MANZARA_DOGA(s) },
  { id: 'tarih', ad: 'Tarihi yapılar', uyar: (s) => s.kategori === 'tarih' || (s.kategori === 'manzara' && !MANZARA_DOGA(s)) },
  { id: 'muze', ad: 'Müzeler', uyar: (s) => s.kategori === 'muze' },
  { id: 'carsi', ad: 'Çarşılar', uyar: (s) => s.kategori === 'carsi' },
  { id: 'aktivite', ad: 'Aktiviteler', uyar: (s) => s.kategori === 'aktivite' },
];
const ESLEME = (i: number): EslemeOnceligi => (i < 3 ? 'mutlaka' : i < 7 ? 'tercihen' : 'yer_kalirsa');

/**
 * İlin örnek ilgi alanları (`il_ilgi_alanlari_oku` biçiminde; yer kimliği `<il>-<sira>`). Alan içinde il sırasıyla ilk 3
 * yer Mutlaka, sonraki 4 Tercihen, kalanı Yer kalırsa. 2'den az yeri olan alan çıkmaz (#1573 KK1).
 */
export function ornekIlgiAlanlari(il: YaraticiIli): OrnekIlgiAlani[] {
  const satirlar = IL[il].satirlar.filter((s) => s.place_id && s.gorunur !== false);
  return ILGI_TANIMI.map((t) => ({
    id: t.id,
    ad: t.ad,
    yerler: satirlar.filter(t.uyar).map((s, i) => ({ oneri_id: `${il}-${s.sira}`, oncelik: ESLEME(i) })),
  })).filter((a) => a.yerler.length >= 2);
}

/** `n` gün; `ilkTarih` verilirse ardışık tarihli, verilmezse tarihsiz. */
export function ornekGunler(n: number, ilkTarih: string | null = null): YaraticiGunu[] {
  return Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, index: i, tarih: ilkTarih ? tarihEkle(ilkTarih, i) : null }));
}

/** `ilgiler`: seçilen ilgi alanları (`ornekIlgiAlanlari` kimlikleri); verilmezse önem il sırasından, bütün yerler aday. */
export type OrnekSecenegi = { tarih?: string | null; tempo?: Tempo; molalar?: Mola[]; usler?: Us[]; ilgiler?: string[] };

/**
 * Örnek girdi: varsayılan dengeli tempo, kahve + çay bahçesi molası (#1573 varsayılanı), üs il merkezi. İlgi alanı
 * seçildiyse gezilecek yerlerden yalnız seçilen alanlardakiler adaydır, önemleri eşlemeden; lokanta ve mola yerleri kalır.
 */
export function ornekGirdi(veri: IlVerisi, gunSayisi: number, s: OrnekSecenegi = {}): YaraticiGirdisi {
  const onem = s.ilgiler?.length ? ilgiOnceligi(ornekIlgiAlanlari(veri.il), s.ilgiler) : null;
  const adaylar = onem ? veri.adaylar.flatMap((y) => (y.rol !== 'gezi' ? [y] : onem.has(y.id) ? [{ ...y, oncelik: onem.get(y.id)! }] : [])) : veri.adaylar;
  return { adaylar, gunler: ornekGunler(gunSayisi, s.tarih ?? null), tempo: s.tempo ?? 'dengeli', molalar: s.molalar ?? ['kahve', 'cay_bahcesi'], usler: s.usler ?? [], merkez: veri.merkez };
}

const MOLA_ADI: Readonly<Record<Mola, string>> = { kahve: 'Kahve molası', tatli: 'Tatlı molası', cay_bahcesi: 'Çay bahçesi molası', uzun_kahvalti: 'Uzun kahvaltı' };
const TEMPO_ADI: Readonly<Record<Tempo, string>> = { sakin: 'sakin', dengeli: 'dengeli', yogun: 'yoğun' };
const NEDEN_ADI: Readonly<Record<YedekNedeni, string>> = {
  mevsim: 'mevsimi değil',
  kapali: 'gezinin günlerinde kapalı',
  bolge: 'bölgesi gün almadı',
  tempo: 'günün yer sayısı doldu',
  sure: 'günün süresine sığmadı',
  ogun: 'öğün yuvasına oturmadı',
};
const GUN_ADI = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function sure(dk: number): string {
  const sa = Math.floor(dk / 60);
  return sa === 0 ? `${dk} dk` : dk % 60 === 0 ? `${sa} sa` : `${sa} sa ${dk % 60} dk`;
}
const yolMetni = (dk: number, arac: boolean) => (dk <= 0 ? '' : ` · ${arac ? 'araçla' : 'yürüyerek'} ${sure(dk)}`);

function durakMetni(d: PlanDuragi, ad: (id: string) => string): string {
  const yer = d.yerId ? ad(d.yerId) : 'yer önerimiz yok';
  const baslik =
    d.tur === 'gezi'
      ? yer
      : d.tur === 'gece'
        ? `${yer} (akşam yemeğinden sonra)`
        : d.tur === 'ogle'
          ? `Öğle yemeği: ${yer}`
          : d.tur === 'aksam'
            ? `Akşam yemeği: ${yer}`
            : `${MOLA_ADI[d.molaTuru ?? 'kahve']}: ${yer}`;
  const ek = d.neden === 'yol_ustu' ? ' · yol üstü' : d.neden === 'us_cevresi' ? ' · üs çevresi' : '';
  return `  ${dakikaSaat(d.varisDk)} ${baslik} · ${sure(d.ayrilisDk - d.varisDk)}${yolMetni(d.yolDk, d.arac)}${ek}`;
}

/** Planın okunur metni (örnek planları göstermek ve testte okumak için). */
export function planMetni(veri: IlVerisi, girdi: YaraticiGirdisi, sonuc: YaraticiSonucu, usAdlari: Readonly<Record<string, string>> = {}): string {
  const ad = (id: string) => veri.adlar.get(id) ?? id;
  const usAdi = (id: string) => usAdlari[id] ?? 'il merkezi';
  const tarihli = girdi.gunler.some((g) => g.tarih);
  const satirlar: string[] = [
    `${veri.ad} · ${girdi.gunler.length} gün · ${TEMPO_ADI[girdi.tempo]} tempo · molalar: ${girdi.molalar.length > 0 ? girdi.molalar.map((m) => MOLA_ADI[m].toLocaleLowerCase('tr')).join(', ') : 'yok'} · ${tarihli ? 'tarihli' : 'tarihsiz'}`,
  ];
  sonuc.gunler.forEach((g, i) => {
    const tarih = girdi.gunler.find((x) => x.id === g.gunId)?.tarih;
    const gun = tarih ? ` · ${tarih} ${GUN_ADI[new Date(`${tarih}T00:00:00Z`).getUTCDay()]}` : '';
    if (g.geziSayisi === 0) {
      satirlar.push(`Gün ${i + 1}${gun} · boş`);
      return;
    }
    const tasinma = g.baslangicUs !== g.bitisUs ? ` · taşınma: ${usAdi(g.baslangicUs)} → ${usAdi(g.bitisUs)}` : ` · üs: ${usAdi(g.bitisUs)}`;
    satirlar.push(`Gün ${i + 1}${gun} · ${BOLGE_ADI[g.bolge ?? ''] ?? g.bolge} · ${g.geziSayisi} yer${tasinma}`);
    satirlar.push(`  ${dakikaSaat(g.baslangicDk)} Üsten çıkış`);
    for (const d of g.duraklar) satirlar.push(durakMetni(d, ad));
    satirlar.push(`  ${dakikaSaat(g.bitisDk)} Üsse varış${yolMetni(g.donusYolDk, g.donusArac)}`);
  });
  for (const neden of Object.keys(NEDEN_ADI) as YedekNedeni[]) {
    const adlar = sonuc.yedekler.filter((y) => y.neden === neden).map((y) => ad(y.yerId));
    if (adlar.length > 0) satirlar.push(`Yedek · ${NEDEN_ADI[neden]}: ${adlar.join(', ')}`);
  }
  if (sonuc.mevsimUyarilari.length > 0) satirlar.push(`Mevsim uyarısı (tarih seçilince kontrol edilir): ${sonuc.mevsimUyarilari.map(ad).join(', ')}`);
  if (sonuc.oneri) satirlar.push(`Öneri: ${sonuc.oneri === 'tempo_yukselt' ? 'tempoyu yükselt' : 'gün ekle'}`);
  return satirlar.join('\n');
}
