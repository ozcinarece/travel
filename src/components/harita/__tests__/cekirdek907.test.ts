// #907: tek harita çekirdeği — çizgi kuralı (KK3), pin türü sınırı (KK4), kadraj ve kart kamerası, ekranların çekirdeği
// kullanması (KK1).
import { describe, expect, it, jest } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { bacakCizgisi, genelBakisCizgisi, kusUcusuBacaklari, yaklasikCizgiVar } from '@/components/harita/cekirdek/cizgiler';
import { kadraj, kadrajImzasi, kartKamerasi } from '@/components/harita/cekirdek/kamera';
import { aramaSonucuPini, durakPini, EN_COK_PIN_TURU, gunDairesiPini, konumPini, listedekiYerPini, oneriPini, otelPini, pinTurleri, pinTurunuSinirla, yerOtelPini, yerPinleri } from '@/components/harita/cekirdek/pinler';
import type { HaritaPini } from '@/components/harita/tipler';
import { ustHaritaVerisi } from '@/features/gezi/ustHarita';
import { hazirGeziPinleri } from '@/features/icerik/gezi';
import { paylasimHaritaVerisi } from '@/features/paylasim/harita';
import { genelHaritaVerisi } from '@/features/plan/genelBakis';
import type { Durak, GeziDetay, Gun, Mekan } from '@/lib/tipler';
import { programPinleri } from '@/features/program/haritaVerisi';
import { gunRenkleri, rotaRengi } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

const A = { lat: 40.73, lng: 31.6 };
const B = { lat: 40.735, lng: 31.61 };
const ara = { lat: 40.7335, lng: 31.603 };
const ara2 = { lat: 40.731, lng: 31.608 };
// Kodlu polyline (Google algoritması) — testte noktaların kendisi gerekli.
function kodla(noktalar: { lat: number; lng: number }[]): string {
  let s = '';
  let pl = 0;
  let pg = 0;
  const sayi = (n: number) => {
    let v = n < 0 ? ~(n << 1) : n << 1;
    let r = '';
    while (v >= 0x20) {
      r += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return r + String.fromCharCode(v + 63);
  };
  for (const n of noktalar) {
    const la = Math.round(n.lat * 1e5);
    const lo = Math.round(n.lng * 1e5);
    s += sayi(la - pl) + sayi(lo - pg);
    pl = la;
    pg = lo;
  }
  return s;
}
const YURUME = kodla([A, ara, B]);
const ARABA = kodla([A, ara2, B]);
const iceriyor = (noktalar: { lat: number; lng: number }[], n: { lat: number; lng: number }) => noktalar.some((x) => Math.abs(x.lat - n.lat) < 1e-5 && Math.abs(x.lng - n.lng) < 1e-5);
const temel = { id: 'b', a: A, z: B, gunIndex: 2 } as const;

describe('#907 KK3 tek çizgi kuralı (#923)', () => {
  it('yürüme bacağı yürüme yolunu düz, rota tonunda çizer', () => {
    const c = bacakCizgisi({ ...temel, mod: 'yuru', rotaVar: true, yurumeYolu: YURUME, arabaYolu: ARABA });
    expect(c).toMatchObject({ renk: rotaRengi(2), kesik: false, arac: false, ince: false });
    expect(c.tahmini).toBeUndefined();
    expect(iceriyor(c.noktalar, ara)).toBe(true);
    expect(iceriyor(c.noktalar, ara2)).toBe(false);
  });

  it('araba bacağı araba yolunu kesik rota tonu (4,5 dp: ince değil) çizer', () => {
    const c = bacakCizgisi({ ...temel, mod: 'araba', rotaVar: true, yurumeYolu: YURUME, arabaYolu: ARABA });
    expect(c).toMatchObject({ renk: rotaRengi(2), kesik: true, arac: true, ince: false });
    expect(c.tahmini).toBeUndefined();
    expect(iceriyor(c.noktalar, ara2)).toBe(true);
  });

  it('araba yolu yoksa aynı araba çizgisi kuş uçuşu ve "yaklaşık" (tahmini)', () => {
    const c = bacakCizgisi({ ...temel, mod: 'araba', rotaVar: true, yurumeYolu: YURUME, arabaYolu: null });
    expect(c).toMatchObject({ noktalar: [A, B], kesik: true, arac: true, ince: false, tahmini: true });
  });

  it('rota hiç yoksa: yürüme gün renginde ince kesik, araba araba çizgisi; ikisi de tahmini', () => {
    expect(bacakCizgisi({ ...temel, mod: 'yuru', rotaVar: false })).toMatchObject({ noktalar: [A, B], renk: gunRenkleri[1], kesik: true, ince: true, tahmini: true, arac: false });
    expect(bacakCizgisi({ ...temel, mod: 'araba', rotaVar: false })).toMatchObject({ noktalar: [A, B], kesik: true, ince: false, tahmini: true, arac: true });
  });

  it('hap: etiket verilince glif moda göre, geçilen bacakta hap yok ve çizgi gri', () => {
    expect(bacakCizgisi({ ...temel, mod: 'araba', rotaVar: false, etiket: '~8 dk' })).toMatchObject({ etiket: '~8 dk', etiketIkon: 'araba', etiketRenk: rotaRengi(2) });
    const g = bacakCizgisi({ ...temel, mod: 'yuru', rotaVar: true, yurumeYolu: YURUME, gecildi: true, etiket: '5 dk' });
    expect(g.etiket).toBeUndefined();
    expect(g.renk).toBe('#b4bbd3');
    // Hazır gezi / paylaşım: etiket girdisi yok → hap alanı yok.
    expect('etiketIkon' in bacakCizgisi({ ...temel, mod: 'yuru', rotaVar: false })).toBe(false);
  });

  it('paylaşım: bacak bacak kuş uçuşu; genel bakış tek düz çizgi; tek noktada çizgi yok', () => {
    const c = kusUcusuBacaklari('pc:1', [A, ara, B], 1);
    expect(c.map((x) => x.id)).toEqual(['pc:1:0', 'pc:1:1']);
    expect(c.every((x) => x.kesik && x.ince && x.tahmini)).toBe(true);
    expect(genelBakisCizgisi('genel:g', [A, B], 1)).toEqual({ id: 'genel:g', noktalar: [A, B], renk: rotaRengi(1), genel: true });
    expect(genelBakisCizgisi('genel:g', [A], 1)).toBeNull();
  });

  it('"yaklaşık" notu yalnız rota istenip yüklenince ve tahmini çizgi varsa', () => {
    const t = [bacakCizgisi({ ...temel, mod: 'yuru', rotaVar: false })];
    expect(yaklasikCizgiVar({ istendi: true, yukleniyor: false, cizgiler: t })).toBe(true);
    expect(yaklasikCizgiVar({ istendi: false, yukleniyor: false, cizgiler: t })).toBe(false);
    expect(yaklasikCizgiVar({ istendi: true, yukleniyor: true, cizgiler: t })).toBe(false);
  });
});

describe('#907 KK4 en çok üç pin türü', () => {
  const dort: HaritaPini[] = [durakPini('d', A, 1, { etiket: '1' }), otelPini('o', B), oneriPini('y', ara), konumPini('k', ara2), { id: 'bacak:x', konum: A, renk: '#000', tur: 'etiket', etiket: '5 dk' }];

  it('tür sayımı: bacak hapı pin türü değil; v24 ev rozeti otel, gün dairesi durak', () => {
    expect(pinTurleri(dort)).toEqual(['durak', 'otel', 'yer', 'konum']);
    expect(pinTurleri([yerOtelPini('o', A, 'daire'), gunDairesiPini('g', B, 1, 1), aramaSonucuPini('a', ara, 'X')])).toEqual(['otel', 'durak', 'yer']);
  });

  it('dört tür varsa öncelikte sondaki (yer) düşer; seçili pin kalır; sınır içindeyse aynı dizi', () => {
    expect(pinTurleri(pinTurunuSinirla(dort))).toEqual(['durak', 'otel', 'konum']);
    expect(pinTurunuSinirla(dort, 'y').map((p) => p.id)).toContain('y');
    const uc = dort.slice(0, 3);
    expect(pinTurunuSinirla(uc)).toBe(uc);
  });

  // Ekranların katmanları sınırın içinde (çekirdekteki sınır yalnız güvence).
  const gun = (id: string, index: number) => ({ id, index }) as Gun;
  const mekan = (id: string, lat: number) => ({ id, place_id: `p${id}`, lat, lng: 30.5 }) as unknown as Mekan;
  const durak = (id: string, day: string, mekanId: string) => ({ id, day_id: day, place_ref: mekanId, order_key: id, skipped: false, completed_at: null }) as unknown as Durak;
  const gunler = [gun('g1', 1), gun('g2', 2)];
  const mekanlar = [mekan('a', 39.7), mekan('b', 39.8)];
  const duraklar = [durak('1', 'g1', 'a'), durak('2', 'g2', 'b')];
  const konum = { lat: 39.75, lng: 30.5 };
  it.each<[string, HaritaPini[]]>([
    ['Gezi sayfası · gezi', ustHaritaVerisi({ hal: 'gezi', gunler, duraklar, mekanlar, bugunGunId: 'g1', konum, otel: konum, oneriler: [{ id: 'x', konum }], bugunCizgileri: [] }).pinler],
    ['Gezi sayfası · boş gün', ustHaritaVerisi({ hal: 'bos', gunler, duraklar, mekanlar, bugunGunId: 'g1', konum, otel: konum, oneriler: [{ id: 'x', konum }], bugunCizgileri: [] }).pinler],
    ['Plan genel bakış', genelHaritaVerisi({ gunler, duraklar, mekanlar }).pinler],
    [
      'Plan günü / gezi günü tam ekran',
      programPinleri({ gunUclari: new Map([['g1', { baslangic: { key: 'o', lat: 39.71, lng: 30.5 }, bitis: null } as never]]), mekanlar, duraklar, gunler, tempolar: new Map(), adlar: undefined, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum }),
    ],
    ['Hazır gezi', hazirGeziPinleri({ gezi_gunleri: [{ id: 'G', sira: 1, gezi_duraklari: [{ id: 'x', ad: 'X', lat: 39.7, lng: 30.5 }] }] } as unknown as GeziDetay, 0)],
    ['Paylaşılan gezi', paylasimHaritaVerisi([{ ad: 'X', tur: null, dakika: null, lat: 39.7, lng: 30.5 }], 1).pinler],
    [
      'Yer ekle (v24)',
      [
        ...yerPinleri([{ place_id: 'p', ad: 'Abant', no: 1, lat: 40.6, lng: 31.3, ilce: null, kategori: null }], 'daire', () => false),
        yerOtelPini('otel:1', A, 'daire'),
        gunDairesiPini('g:1', B, 1, 1),
        listedekiYerPini('m:2', ara, 'Y', 'daire', 'Y'),
        aramaSonucuPini('o:3', ara2, 'Z'),
      ],
    ],
  ])('%s: en çok üç tür', (_ad, pinler) => {
    expect(pinTurleri(pinler).length).toBeLessThanOrEqual(EN_COK_PIN_TURU);
  });
});

describe('#907 kamera', () => {
  it('kadraj: nokta yoksa yok; varsayılan pay 24; imza içerikten', () => {
    expect(kadraj([])).toBeUndefined();
    expect(kadraj([A], { ust: 48 })).toEqual({ noktalar: [A], ust: 48, alt: 24 });
    expect(kadrajImzasi(kadraj([A, B]))).toBe(kadrajImzasi({ noktalar: [{ ...A }, { ...B }], ust: 24, alt: 24 }));
    expect(kadrajImzasi(kadraj([A, B]))).not.toBe(kadrajImzasi(kadraj([A, B], { alt: 30 })));
  });

  it('kart kamerası pini kartın üstünde tutar (merkez güneye) ve zoom 14–17', () => {
    const k = kartKamerasi({ konum: A, zoom: 15, ekranYukseklik: 800, kartYukseklik: 200 });
    expect(k.konum.lat).toBeLessThan(A.lat);
    expect(k.konum.lng).toBe(A.lng);
    expect(kartKamerasi({ konum: A, zoom: 20, ekranYukseklik: 800, kartYukseklik: 200 }).zoom).toBe(17);
  });
});

// KK1: ekranlar haritayı yalnız çekirdekten çizer — `Harita`yı doğrudan içe aktaran tek dosya `HaritaCekirdegi`.
describe('#907 KK1 ekranlar tek harita bileşenini kullanır', () => {
  const kok = join(__dirname, '..', '..', '..');
  const dosyalar: string[] = [];
  const gez = (d: string) => {
    for (const ad of readdirSync(d)) {
      const yol = join(d, ad);
      if (statSync(yol).isDirectory()) {
        if (ad !== '__tests__' && ad !== 'node_modules') gez(yol);
      } else if (/\.tsx?$/.test(ad)) dosyalar.push(yol);
    }
  };
  gez(kok);
  it('Harita bileşenini doğrudan kullanan ekran yok', () => {
    const dogrudan = dosyalar.filter((f) => /from '(@\/components\/harita\/Harita|\.\/Harita|\.\.\/Harita)'/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(kok.length + 1));
    expect(dogrudan).toEqual(['components/harita/cekirdek/HaritaCekirdegi.tsx']);
  });
  it('sekiz ekranın harita dosyaları çekirdeği kullanır', () => {
    const ekranlar = ['components/plan/PlanV13.tsx', 'components/gezi/SeyahatV7.tsx', 'components/haritaListe/HaritaListe.tsx', 'components/icerik/HazirGeziHaritasi.tsx', 'components/paylasim/PaylasimHaritasi.tsx', 'components/paylasim/PaylasimHaritasi.web.tsx', 'components/harita/HaritaEkrani.tsx'];
    for (const e of ekranlar) expect(readFileSync(join(kok, e), 'utf8')).toMatch(/HaritaCekirdegi/);
  });
});
