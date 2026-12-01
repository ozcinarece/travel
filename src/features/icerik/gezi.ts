// #143 KK2 (kanvas 17): önerilen gezinin "Rota & plan" hesapları — duraklar arası yürüyüş ve gün özeti ("5 sa 40 dk · 3,4 km
// yürüyüş"). #192: gerçek yol varsa (gezi_rota_onbellek) süre ve mesafe ondan; yoksa kestirim (kuş uçuşu × 1,3 ÷ 4,5 km/sa) ve özet
// "~" ile. #311: durağın `gelis`'i ("yuru" | "arac") bacak modunu belirler; araç bacağının yolu gelmezse süre araç kestirimiyle
// (kuş uçuşu × 1,4 ÷ 25 km/sa + 3 dk), çizgi araç bacağının kesik düz çizgisi — yürüyüş tahminine düşmez (KK3).
import { gunCizgisi } from '@/components/harita/cekirdek/cizgiler';
import { gunDuragiPini, SOLUK } from '@/components/harita/cekirdek/pinler';
import { mesafeM } from '@/components/harita/geo';
import type { HaritaCizgisi, HaritaPini } from '@/components/harita/tipler';
import type { GeziDetay, GeziDuragi } from '@/lib/tipler';
import { kestirimTaksiSn, kestirimYuruyusSn } from '@/schedule/tempo';

import { bacakAnahtari, type GeziRotaBacagi, type GeziRotalari } from './geziRota';

export type GeziGunOzeti = {
  /** Durak süreleri + bacaklar (dakika, yuvarlamasız toplam). */
  toplamDk: number;
  /** Toplam yürüyüş mesafesi (m; gerçek yol ya da dolambaç payıyla kestirim). */
  yuruyusM: number;
  /** i. durağa gelen bacak, dakika (ilk durak için yok). #205 Parça 1: null = bir ucu konumsuz, yol süresi bilinmiyor (kanvas
   * 24b-A); toplama ve mesafeye katılmaz. */
  bacakDk: (number | null)[];
  /** i. durağa gelen bacağın modu: durağın `gelis`'i (#311), yoksa rota satırının modu (yürüyüşü 40 dk'yı aşan bacak araçla). */
  bacakMod: ('WALK' | 'DRIVE')[];
  /** En az bir bacak kestirim (gerçek yolu henüz yok) → özet "~" ile. */
  kestirim: boolean;
  /** #709 KK1: i. durağa gelen bacak kestirim mi (rotası gelmedi) → satırda süre "~" ile (Program'daki gibi). Süresi bilinmeyen
   * (null) bacakta false: orada süre yok, "Yol süresi bilinmiyor" yazar. */
  bacakKestirim: boolean[];
};

type OzetDuragi = Pick<GeziDuragi, 'lat' | 'lng' | 'sure_dk'> & { id?: string; gelis?: GeziDuragi['gelis'] };

const sayi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** #199 KK2: konumu geçerli durak (haritaya pin / çizgi olarak girer). */
/** #205 Parça 1: gece temizliği 30 günü geçen Google konumunu boşaltır (lat/lng null); böyle durak da burada elenir. */
export const konumGecerli = <T extends { lat: number | null; lng: number | null }>(d: T): d is T & { lat: number; lng: number } =>
  sayi(d.lat) && sayi(d.lng) && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;
/** #199 KK2: bacak satırı kullanılabilir mi (süre / mesafe sayı); değilse o bacak kestirimde / kuş uçuşunda kalır. */
const bacakGecerli = (r: GeziRotaBacagi) => sayi(r.saniye) && r.saniye > 0 && sayi(r.metre);
const aracGecerli = (r: GeziRotaBacagi) => r.mod === 'DRIVE' && sayi(r.arac_saniye) && r.arac_saniye > 0;
/**
 * #311 KK2–KK3: bacağın nasıl gösterileceği. `gelis` doluysa o kazanır (önbellek satırı eski kuralla yazılmış olsa da):
 * - `arac`: araç yolu varsa onun süresi, yoksa araç kestirimi (yürüyüş tahminine düşmez);
 * - `yuru`: yürüyüş yolu (satırın modu DRIVE olsa da);
 * - boş: bugünkü kural (satır DRIVE ve araç yolu varsa araç, değilse yürüyüş).
 */
type BacakGorunumu = { tur: 'aracYol'; r: GeziRotaBacagi } | { tur: 'aracKestirim' } | { tur: 'yuruYol'; r: GeziRotaBacagi } | { tur: 'yuruKestirim' };
function bacakGorunumu(gelis: GeziDuragi['gelis'] | undefined, r: GeziRotaBacagi | undefined): BacakGorunumu {
  const yol = r && bacakGecerli(r) ? r : undefined;
  if (gelis === 'arac') return r && sayi(r.arac_saniye) && r.arac_saniye > 0 ? { tur: 'aracYol', r } : { tur: 'aracKestirim' };
  if (yol && gelis !== 'yuru' && aracGecerli(yol)) return { tur: 'aracYol', r: yol };
  return yol ? { tur: 'yuruYol', r: yol } : { tur: 'yuruKestirim' };
}

export function geziGunOzeti(duraklar: OzetDuragi[], rotalar?: GeziRotalari): GeziGunOzeti {
  const bacakDk: (number | null)[] = [];
  const bacakMod: ('WALK' | 'DRIVE')[] = [];
  const bacakKestirim: boolean[] = [];
  let yuruyusM = 0;
  let kestirim = false;
  for (let i = 1; i < duraklar.length; i++) {
    const a = duraklar[i - 1];
    const b = duraklar[i];
    // #205 Parça 1: konumu bozuk ya da boşalmış uçta süre bilinmez (önbellekte eski yol kalmış olsa da kullanılmaz): bacak
    // "Yol süresi bilinmiyor", toplama ve mesafeye eklenmez; özet "~" ile (eksik).
    if (!konumGecerli(a) || !konumGecerli(b)) {
      kestirim = true;
      bacakDk.push(null);
      bacakMod.push('WALK');
      bacakKestirim.push(false);
      continue;
    }
    const r = a.id && b.id ? rotalar?.get(bacakAnahtari(a.id, b.id)) : undefined;
    const ka = { lat: a.lat, lng: a.lng };
    const kb = { lat: b.lat, lng: b.lng };
    const g = bacakGorunumu(b.gelis, r);
    bacakKestirim.push(g.tur === 'aracKestirim' || g.tur === 'yuruKestirim');
    if (g.tur === 'aracYol') {
      bacakDk.push(Math.max(1, Math.round(g.r.arac_saniye! / 60)));
      bacakMod.push('DRIVE');
    } else if (g.tur === 'aracKestirim') {
      kestirim = true;
      bacakDk.push(Math.max(1, Math.round(kestirimTaksiSn(ka, kb) / 60)));
      bacakMod.push('DRIVE');
    } else if (g.tur === 'yuruYol') {
      bacakDk.push(Math.max(1, Math.round(g.r.saniye / 60)));
      bacakMod.push('WALK');
      yuruyusM += g.r.metre;
    } else {
      kestirim = true;
      bacakMod.push('WALK');
      bacakDk.push(Math.max(1, Math.round(kestirimYuruyusSn(ka, kb) / 60)));
      yuruyusM += mesafeM(ka, kb) * 1.3;
    }
  }
  const toplamDk = duraklar.reduce((n, d) => n + (sayi(d.sure_dk) ? d.sure_dk : 0), 0) + bacakDk.reduce<number>((n, d) => n + (d ?? 0), 0);
  return { toplamDk, yuruyusM, bacakDk, bacakMod, kestirim, bacakKestirim };
}

/**
 * #192 KK3 → #907 KK3: mini haritanın çizgileri, bütün haritalarla aynı kuraldan (`gunCizgisi`, #904 / #923): yürüme bacağı
 * gerçek yürüyüş yolu (düz, rota tonu); araç bacağı (#311 `gelis: "arac"` ya da sunucunun DRIVE satırı) araç yolunu
 * (`arac_polyline`) kesik çizgiyle izler, yolu yoksa — satırı hiç olmasa da — 4,5 dp kuş uçuşu kesik (`tahmini`, #311 KK3);
 * yürüme bacağının satırı hiç yoksa (rota gelmedi) gün renginde ince kesik kuş uçuşu. Kimlik bacak bazlı ve rota gelsin gelmesin aynı (#77: çizgi yeniden kurulmaz, güncellenir).
 *
 * #408: `renk` verilirse (hazır gezi sayfası) çizgi türlerinin hepsi o renkte; pin ve rota aynı ton.
 */
export function geziGunCizgileri(duraklar: (Pick<GeziDuragi, 'id' | 'lat' | 'lng'> & { gelis?: GeziDuragi['gelis'] })[], gunIndex: number, rotalar?: GeziRotalari, renk?: string): HaritaCizgisi[] {
  // #199 KK2: konumu bozuk durağın bacakları çizilmez (harita NaN koordinatla düşmesin); yolu bozuk bacak kuş uçuşuna düşer.
  return duraklar.slice(1).flatMap((d, i): HaritaCizgisi[] => {
    const onceki = duraklar[i];
    if (!konumGecerli(onceki) || !konumGecerli(d)) return [];
    const r = rotalar?.get(bacakAnahtari(onceki.id, d.id));
    const g = bacakGorunumu(d.gelis, r);
    const araba = g.tur === 'aracYol' || g.tur === 'aracKestirim';
    const yuruYolu = g.tur === 'yuruYol' && typeof g.r.polyline === 'string' ? g.r.polyline : null;
    const arabaYolu = g.tur === 'aracYol' && typeof g.r.arac_polyline === 'string' ? g.r.arac_polyline : null;
    return [
      gunCizgisi({
        id: `gc:${onceki.id}>${d.id}`,
        a: { lat: onceki.lat, lng: onceki.lng },
        z: { lat: d.lat, lng: d.lng },
        gunNo: gunIndex,
        mod: araba ? 'araba' : 'yuru',
        // Satırı olmayan yürüme bacağı ince kesik kuş uçuşu; satırı olup yolu kullanılamayan bacak kuş uçuşu tahmini. #907 inceleme
        // (#311 KK3): hazır gezide satırı olmayan araç bacağı (`aracKestirim`) ince çizgiye düşmez — burada hap ve glif yok, satır
        // hiç gelmeyebilir (önbellek boş / Edge Function düştü); yolsuz rota verisiyle 4,5 dp kesik kuş uçuşu (`tahmini`) çizilir.
        rota: r ? { yuruYolu, arabaYolu } : g.tur === 'aracKestirim' ? { yuruYolu: null, arabaYolu: null } : null,
        renk,
      }),
    ];
  });
}

// ---------------------------------------------------------------- #408 KK1: hazır gezi sayfasının üst haritası

/** #408 KK1 (`Sayfa_v6_HazirGezi_Harita`) haritanın pinleri: seçili gün numaralı, diğer günler numarasız soluk nokta. Konumu bozuk durak girmez (#199 KK2). */
export function hazirGeziPinleri(gezi: Pick<GeziDetay, 'gezi_gunleri'>, gunSira: number): HaritaPini[] {
  return gezi.gezi_gunleri.flatMap((g, gi) => {
    const secili = gi === gunSira;
    return g.gezi_duraklari.flatMap((d, i): HaritaPini[] =>
      konumGecerli(d)
        ? [gunDuragiPini({ id: `gd:${d.id}`, konum: { lat: d.lat, lng: d.lng }, gunNo: g.sira, ...(secili ? { sira: i + 1, ad: d.ad } : { opaklik: SOLUK }) })]
        : [],
    );
  });
}
