// #189 Ek 2 (#66 karo yükleyicisinin yerine): Keşfet öneri yükleyicisi. Şehir istekleri (şehir merkezi + çip) oturumda bir kez
// atılır ve sunucuda 24 sa önbellekte kalır (aynı şehre bakan ikinci kullanıcı yeni istek doğurmaz); harita kaydırılıp
// yakınlaştırılınca istek yok; "Bu alanda ara" tek istek (+ az sonuçta bir genişletme). Birikim ve aranan alanlar seyahate göre
// ayrı, oturum boyu modül belleğinde (ekran yeniden açılsa da yerinde). Oturum başına istek sayacı (tanı şeridi + Sentry izi).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { HaritaBolgesi, Konum } from '@/components/harita/tipler';
import { izBirak } from '@/lib/hataRaporu';
import { konaklamaMi } from '@/lib/pinIkonu';

import { GunlukSinir, kesfetYerleri, type HafifYer, type OneriCipi } from './api';
import { YAKININDA_YARICAP_M } from './yerEkleV18';
import { birikimeEkle, birikimListesi, genisAlan, genisletilmeli, gorunumAlani, VARSAYILAN_SEHIR_YARICAPI_M, type Alan } from './sehirListesi';

type Durum = 'yolda' | 'tamam';
/** `cip|lat,lng` (şehir isteği) → durum. Hatalı istek silinir: sıradaki çip / filtre değişiminde yeniden denenir. */
const sehirIstekleri = new Map<string, Durum>();
/** Şehir merkezi → sunucunun kullandığı yarıçap. */
const sehirYaricaplari = new Map<string, number>();
/**
 * #758 KK11: `yakininda` — yüzen kartın "Yakınında" çiplerinin sonuçları (il listesi olan şehirde şehir isteği yapılmadığı için
 * ayrı tutulur; harita bunları il listesinin yanında gösterir); `yakinindaArananlar` — oturumda aranmış "yer|çip" anahtarları
 * (`yakinindaIstegi`; zoom'dan bağımsız).
 */
/**
 * #776 KK2–KK3: `yakinindaSonuclari` — her "yer|çip" isteğinin (süzgeçten geçen) sonuç kimlikleri (0 sonuç da kaydedilir);
 * `yakinindaSecili` — seçili çipler (haritada yalnız bunların sonuçları; oturum boyu, ekran yeniden açılsa da).
 */
type Birikim = {
  yerler: Map<string, HafifYer>;
  surum: number;
  arananlar: Alan[];
  yakininda: Map<string, HafifYer>;
  yakinindaArananlar: Set<string>;
  yakinindaSonuclari: Map<string, string[]>;
  yakinindaSecili: Set<string>;
};
const birikimler = new Map<string, Birikim>();
/** Oturum başına Nearby isteği sayısı (KK10 ölçümü, tanı şeridi). */
export const kesfetSayaci = { istek: 0, hata: 0 };

/** Testler için: önbellek, birikim ve sayaç sıfırlanır. */
export function kesfetBelleginiSifirla() {
  sehirIstekleri.clear();
  sehirYaricaplari.clear();
  birikimler.clear();
  kesfetSayaci.istek = 0;
  kesfetSayaci.hata = 0;
}

export function birikimiAl(seyahatId: string): Birikim {
  let b = birikimler.get(seyahatId);
  if (!b) {
    b = { yerler: new Map(), surum: 0, arananlar: [], yakininda: new Map(), yakinindaArananlar: new Set(), yakinindaSonuclari: new Map(), yakinindaSecili: new Set() };
    birikimler.set(seyahatId, b);
  }
  return b;
}

const merkezAnahtari = (m: Konum) => `${m.lat.toFixed(4)},${m.lng.toFixed(4)}`;

/** Bir Nearby isteği; konaklama birincil tipli sonuç süzülür (#164 KK2), birikime eklenir. Gelen (süzgeçten geçen) sayıyı döner. */
async function iste(seyahatId: string, cip: OneriCipi, merkez: Konum & { yaricapM?: number }, sehir: boolean, hedef: 'yerler' | 'yakininda' = 'yerler'): Promise<{ gelen: number; yaricapM: number; idler: string[] }> {
  kesfetSayaci.istek += 1;
  try {
    const { yerler, yaricapM } = await kesfetYerleri({ cip, merkez, sehir });
    const b = birikimiAl(seyahatId);
    const uygun = yerler.filter((y) => !konaklamaMi(y.primary_type));
    if (birikimeEkle(b[hedef], uygun) > 0) b.surum += 1;
    return { gelen: uygun.length, yaricapM, idler: uygun.map((y) => y.place_id) };
  } catch (e) {
    kesfetSayaci.hata += 1;
    throw e;
  }
}

/** KK7: şehir listesi — bu şehir için henüz istenmemiş çipler (paralel). Hata olursa false. */
export async function sehirListesiniYukle(seyahatId: string, merkez: Konum, cipler: OneriCipi[]): Promise<{ istenen: number; hata: boolean; sinir: boolean }> {
  const eksik = cipler.filter((c) => !sehirIstekleri.has(`${c}|${merkezAnahtari(merkez)}`));
  for (const c of eksik) sehirIstekleri.set(`${c}|${merkezAnahtari(merkez)}`, 'yolda');
  const sonuclar = await Promise.allSettled(
    eksik.map(async (c) => {
      const anahtar = `${c}|${merkezAnahtari(merkez)}`;
      try {
        const { yaricapM } = await iste(seyahatId, c, merkez, true);
        sehirIstekleri.set(anahtar, 'tamam');
        if (yaricapM > 0) sehirYaricaplari.set(merkezAnahtari(merkez), yaricapM);
      } catch (e) {
        sehirIstekleri.delete(anahtar);
        throw e;
      }
    }),
  );
  const hata = sonuclar.some((s) => s.status === 'rejected');
  if (eksik.length) izBirak('kesfet.sehir', `${eksik.join('+')} ${eksik.length} istek${hata ? ', hata var' : ''} (oturum ${kesfetSayaci.istek})`, hata ? 'error' : 'info');
  const sinir = sonuclar.some((s) => s.status === 'rejected' && s.reason instanceof GunlukSinir);
  return { istenen: eksik.length, hata, sinir };
}

/** `sinir`: #226 günlük Places sınırı doldu (hata da true). */
export type AlanSonucu = { istek: number; genisletildi: boolean; alan: Alan; hata: boolean; sinir?: boolean };

/**
 * KK9: "Bu alanda ara" — görünüm için tek istek (merkez = görünüm merkezi, yarıçap = yarı köşegen). Süzgeçten 5'ten az yer
 * geçerse bir kez 3 kat yarıçapla yeniden istenir (en çok 2 istek). Aranan alan(lar) kaydedilir: aynı alan için hap çıkmaz.
 */
export async function alandaAra(seyahatId: string, bolge: HaritaBolgesi, cip: OneriCipi): Promise<AlanSonucu> {
  const b = birikimiAl(seyahatId);
  let alan = gorunumAlani(bolge);
  let istek = 0;
  try {
    istek += 1;
    const ilk = await iste(seyahatId, cip, { ...alan.merkez, yaricapM: alan.yaricapM }, false);
    // #317 KK2: alan çipiyle kaydedilir.
    b.arananlar.push({ ...alan, cip });
    if (!genisletilmeli(ilk.gelen)) return { istek, genisletildi: false, alan, hata: false };
    alan = genisAlan(alan);
    istek += 1;
    await iste(seyahatId, cip, { ...alan.merkez, yaricapM: alan.yaricapM }, false);
    b.arananlar.push({ ...alan, cip });
    return { istek, genisletildi: true, alan, hata: false };
  } catch (e) {
    return { istek, genisletildi: false, alan, hata: true, sinir: e instanceof GunlukSinir };
  } finally {
    izBirak('kesfet.alan', `${cip} ${istek} istek (oturum ${kesfetSayaci.istek})`);
  }
}

/**
 * #758 KK11: "Yakınında" isteğinin alanı ve önbellek anahtarı — merkez yer (4 ondalığa yuvarlı, ~11 m), yarıçap sabit
 * `YAKININDA_YARICAP_M` (1500 m; zoom'dan bağımsız). Önbellek anahtarı yalnız yer + çip: aynı yer + çip oturumda bir kez.
 */
export function yakinindaIstegi(anahtar: string, yer: Konum): { alan: Alan; onbellek: string } {
  const merkez = { lat: Number(yer.lat.toFixed(4)), lng: Number(yer.lng.toFixed(4)) };
  return { alan: { merkez, yaricapM: YAKININDA_YARICAP_M }, onbellek: anahtar };
}

/**
 * #758 KK11: "Yakınında" — kartta açık yerin çevresinde "Bu alanda ara"nın isteği (merkez = yer, yarıçap 1500 m, kategori = çip).
 * Tek istek: az sonuçta genişletme yok. Aynı yer + çip oturumda bir kez; istek düşerse anahtar bırakılır (yeniden denenebilir).
 */
export async function yakinindaAra(seyahatId: string, anahtar: string, yer: Konum, cip: OneriCipi): Promise<AlanSonucu & { tekrar: boolean }> {
  const b = birikimiAl(seyahatId);
  const { alan, onbellek } = yakinindaIstegi(anahtar, yer);
  if (b.yakinindaArananlar.has(onbellek)) return { istek: 0, genisletildi: false, alan, hata: false, tekrar: true };
  b.yakinindaArananlar.add(onbellek);
  try {
    const { idler } = await iste(seyahatId, cip, { ...alan.merkez, yaricapM: alan.yaricapM }, false, 'yakininda');
    b.yakinindaSonuclari.set(onbellek, idler);
    return { istek: 1, genisletildi: false, alan, hata: false, tekrar: false };
  } catch (e) {
    b.yakinindaArananlar.delete(onbellek);
    return { istek: 1, genisletildi: false, alan, hata: true, sinir: e instanceof GunlukSinir, tekrar: false };
  } finally {
    izBirak('kesfet.yakininda', `${cip} ${alan.yaricapM} m (oturum ${kesfetSayaci.istek})`);
  }
}

/** #758 KK11: bu yer + çip oturumda arandı mı (ya da istek yolda mı)? */
export function yakinindaArandi(seyahatId: string, anahtar: string): boolean {
  return birikimiAl(seyahatId).yakinindaArananlar.has(anahtar);
}

export type KesfetOnerileri = {
  yerler: HafifYer[];
  yukleniyor: boolean;
  hata: boolean;
  /** #226 KK4: hata günlük Places sınırından (429). */
  sinir: boolean;
  /** Şehir dairesi (merkez + sunucunun yarıçapı); şehir merkezi yoksa null. */
  sehirAlani: Alan | null;
  /** Bu seyahatte "Bu alanda ara" ile aranmış alanlar. */
  arananlar: Alan[];
  /** Son "Bu alanda ara" genişletildiyse onun alanı (çekmece satırı); değilse null. */
  genisAlan: Alan | null;
  /** "Bu alanda ara" isteği yolda. */
  alanAraniyor: boolean;
  alandaAra: (bolge: HaritaBolgesi, cip: OneriCipi) => void;
  /** #758 KK11 · #776 KK2: seçili "Yakınında" çiplerinin sonuçları (seçimi kaldırılan çipin pinleri gizlenir). */
  yakinindaYerleri: HafifYer[];
  /** #776 KK2: seçili çiplerin anahtarları (yer + çip). */
  yakinindaSecili: ReadonlySet<string>;
  /** #758 KK11: "Yakınında" isteği yolda olan anahtarlar (yer + çip). */
  yakinindaYolda: ReadonlySet<string>;
  /** #776 KK3: biten isteklerin sonuç sayısı (anahtar → sayı; 0 dahil). */
  yakinindaSayilari: ReadonlyMap<string, number>;
  /**
   * #776 KK2: çipe dokunma — seçili değilse seçer (oturumda aranmamışsa tek istek; arandıysa önbellekten, istek yok), seçiliyse
   * seçimi kaldırır. `yer`: kartta açık yerin konumu (aramanın merkezi).
   */
  yakinindaDegistir: (anahtar: string, yer: Konum, cip: OneriCipi) => void;
  /**
   * #758 KK11: son düşen "Yakınında" isteğinin hatası (hangi anahtar) — ortak öneri hatasından (`hata` / `sinir`) ayrı: başarılı
   * bir "Yakınında" isteği şehir / "Bu alanda ara" hatasını (429 dahil) silmez. `sinir`: günlük Places sınırı. Düşen çipin seçimi
   * kalkar; yeniden dokunmak yeniden dener. Hata yoksa null.
   */
  yakinindaHata: { anahtar: string; sinir: boolean } | null;
  /**
   * #850 KK1: düşen şehir isteklerini yeniden dener (düşen istek önbellekten silinmiştir; başarılı çipler yeniden istenmez).
   * Hepsi istenmişse bir şey yapmaz. Bağlantı dönünce ya da hata varken seçili sekmeye yeniden dokununca. "Bu alanda ara"
   * hatası kapsanmaz (o istek yalnız kullanıcı dokunuşuyla; hap yeniden dokunmayla dener).
   */
  yenidenDene: () => void;
};

/**
 * KK7–KK9: `merkez` gelince (ve `cipler` değişince) bu şehrin eksik çip istekleri atılır — çip seçmek istek doğurur, kaydırmak
 * ve yakınlaştırmak doğurmaz. `alandaAra` yalnız kullanıcı dokunuşuyla.
 */
export function useKesfetOnerileri(seyahatId: string, merkez: Konum | null, cipler: OneriCipi[]): KesfetOnerileri {
  const [surum, setSurum] = useState(() => birikimiAl(seyahatId).surum);
  const [yolda, setYolda] = useState(0);
  const [hata, setHata] = useState(false);
  const [sinir, setSinir] = useState(false);
  const [yaricap, setYaricap] = useState<number | null>(() => (merkez ? (sehirYaricaplari.get(merkezAnahtari(merkez)) ?? null) : null));
  const [genis, setGenis] = useState<Alan | null>(null);
  const [alanYolda, setAlanYolda] = useState(0);
  const canli = useRef(true);
  useEffect(() => {
    canli.current = true;
    return () => {
      canli.current = false;
    };
  }, []);

  const yukle = useCallback(
    (m: Konum, c: OneriCipi[]) => {
      // Hepsi istenmişse (oturum belleği) bekleme durumu da açılmaz. Bekleme durumu istek başlarken (etkinin gövdesinde değil) açılır.
      if (!c.some((x) => !sehirIstekleri.has(`${x}|${merkezAnahtari(m)}`))) return;
      Promise.resolve()
        .then(() => {
          if (canli.current) setYolda((n) => n + 1);
          return sehirListesiniYukle(seyahatId, m, c);
        })
        .then((s) => {
          if (!canli.current) return;
          setHata(s.hata);
          setSinir(s.sinir);
          setYaricap(sehirYaricaplari.get(merkezAnahtari(m)) ?? null);
          setSurum(birikimiAl(seyahatId).surum);
        })
        .finally(() => {
          if (canli.current) setYolda((n) => n - 1);
        });
    },
    [seyahatId],
  );
  const ciplerAnahtari = cipler.join('+');
  const lat = merkez?.lat;
  const lng = merkez?.lng;
  useEffect(() => {
    if (lat == null || lng == null) return;
    yukle({ lat, lng }, ciplerAnahtari.split('+') as OneriCipi[]);
  }, [yukle, lat, lng, ciplerAnahtari]);

  const yenidenDene = useCallback(() => {
    if (lat == null || lng == null) return;
    yukle({ lat, lng }, ciplerAnahtari.split('+') as OneriCipi[]);
  }, [yukle, lat, lng, ciplerAnahtari]);

  const ara = useCallback(
    (bolge: HaritaBolgesi, cip: OneriCipi) => {
      setAlanYolda((n) => n + 1);
      alandaAra(seyahatId, bolge, cip)
        .then((s) => {
          if (!canli.current) return;
          setHata(s.hata);
          setSinir(s.sinir === true);
          setGenis(s.genisletildi ? s.alan : null);
          setSurum(birikimiAl(seyahatId).surum);
        })
        .finally(() => {
          if (canli.current) setAlanYolda((n) => n - 1);
        });
    },
    [seyahatId],
  );

  // #758 KK11: "Yakınında" — tek istek; aynı anahtar oturumda bir kez (`yakinindaAra` kendisi de korur).
  // #776 KK2: çip seçimi aç / kapa; seçim birikimde (oturum boyu), `secimSurum` ekranı tazeler.
  const [yakinindaYolda, setYakinindaYolda] = useState<ReadonlySet<string>>(() => new Set());
  const [yakinindaHata, setYakinindaHata] = useState<{ anahtar: string; sinir: boolean } | null>(null);
  const [secimSurum, setSecimSurum] = useState(0);
  const yakinindaDegistir = useCallback(
    (anahtar: string, yer: Konum, cip: OneriCipi) => {
      const b = birikimiAl(seyahatId);
      setSecimSurum((n) => n + 1);
      if (b.yakinindaSecili.has(anahtar)) {
        b.yakinindaSecili.delete(anahtar);
        return;
      }
      b.yakinindaSecili.add(anahtar);
      setYakinindaHata((o) => (o?.anahtar === anahtar ? null : o));
      // Oturumda arandı (ya da istek yolda): önbellekten, yeni istek yok.
      if (yakinindaArandi(seyahatId, anahtar)) return;
      setYakinindaYolda((o) => new Set(o).add(anahtar));
      yakinindaAra(seyahatId, anahtar, yer, cip)
        .then((s) => {
          if (s.tekrar) return;
          if (s.hata) b.yakinindaSecili.delete(anahtar);
          if (!canli.current) return;
          setYakinindaHata((o) => (s.hata ? { anahtar, sinir: s.sinir === true } : o?.anahtar === anahtar ? null : o));
          setSurum(birikimiAl(seyahatId).surum);
          setSecimSurum((n) => n + 1);
        })
        .finally(() => {
          if (!canli.current) return;
          setYakinindaYolda((o) => {
            if (!o.has(anahtar)) return o;
            const y = new Set(o);
            y.delete(anahtar);
            return y;
          });
        });
    },
    [seyahatId],
  );

  // Liste yalnız sürüm değişince yeniden sıralanır (#68 🔴2). Aranan alanlar da sürümle (ve yükleme bitince) tazelenir.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const yerler = useMemo(() => birikimListesi(birikimiAl(seyahatId).yerler), [seyahatId, surum]);
  // #776 KK2: yalnız seçili çiplerin sonuçları.
  const yakinindaSecimi = useMemo(() => {
    const b = birikimiAl(seyahatId);
    const secili = new Set(b.yakinindaSecili);
    const sayilar = new Map([...b.yakinindaSonuclari].map(([k, v]) => [k, v.length] as const));
    const idler = new Set([...secili].flatMap((k) => b.yakinindaSonuclari.get(k) ?? []));
    const yerler = birikimListesi(b.yakininda).filter((y) => idler.has(y.place_id));
    return { secili, sayilar, yerler };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seyahatId, surum, secimSurum]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const arananlar = useMemo(() => [...birikimiAl(seyahatId).arananlar], [seyahatId, surum, alanYolda]);
  const sehirAlani = useMemo(() => (lat == null || lng == null ? null : { merkez: { lat, lng }, yaricapM: yaricap ?? VARSAYILAN_SEHIR_YARICAPI_M }), [lat, lng, yaricap]);
  return { yerler, yukleniyor: yolda > 0 || alanYolda > 0, hata, sinir, sehirAlani, arananlar, genisAlan: genis, alanAraniyor: alanYolda > 0, alandaAra: ara, yakinindaYerleri: yakinindaSecimi.yerler, yakinindaSecili: yakinindaSecimi.secili, yakinindaYolda, yakinindaSayilari: yakinindaSecimi.sayilar, yakinindaDegistir, yakinindaHata, yenidenDene };
}
