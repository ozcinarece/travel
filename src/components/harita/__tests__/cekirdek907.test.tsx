// #907: tek harita çekirdeği — KK1 (sekiz ekran aynı bileşen, ekrana özel harita kodu yok), KK2 (gün rengi tek kaynak), KK3 (tek
// çizgi kuralı), KK4 (en çok üç pin türü), kamera ve kadraj.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import type { HaritaProps } from '../tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));
const haritaCizimleri: HaritaProps[] = [];
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaProps) => {
    haritaCizimleri.push(p);
    return null;
  },
}));

/* eslint-disable import/first */
import { gunCizgisi, tahminiCizgiVar } from '../cekirdek/cizgiler';
import { kadraj, kadrajImzasi, kartKamerasi, odakIstegi } from '../cekirdek/kamera';
import { EN_COK_PIN_TURU, gunDuragiPini, konumPini, oneriPini, otelPini, pinTurleri, pinTuru, SOLUK, v24GunDairesi, v24OtelPini } from '../cekirdek/pinler';
import { HaritaCekirdegi } from '../HaritaCekirdegi';
import { genelHaritaVerisi } from '@/features/plan/genelBakis';
import { ustHaritaVerisi } from '@/features/gezi/ustHarita';
import { geziGunCizgileri, hazirGeziPinleri } from '@/features/icerik/gezi';
import { rotaHaritasi } from '@/features/icerik/geziRota';
import { programCizgileri, programPinleri } from '@/features/program/haritaVerisi';
import { oneriPinleri } from '@/features/yerler/haritaV24';
import { gunDurakPinleri } from '@/features/yerler/yerEkleV18';
import { gunRengi, renk, rotaRengi } from '@/theme';
/* eslint-enable import/first */

function kodla(noktalar: { lat: number; lng: number }[]): string {
  let s = '';
  let lat = 0;
  let lng = 0;
  const sayi = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let c = '';
    while (n >= 0x20) {
      c += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return c + String.fromCharCode(n + 63);
  };
  for (const p of noktalar) {
    const la = Math.round(p.lat * 1e5);
    const ln = Math.round(p.lng * 1e5);
    s += sayi(la - lat) + sayi(ln - lng);
    lat = la;
    lng = ln;
  }
  return s;
}

const K = (lat: number, lng: number) => ({ lat, lng });
const A = K(39.7667, 30.5256);
const B = K(39.7702, 30.5199);
const ARA = K(39.7689, 30.5228);
const YOL = kodla([A, ARA, B]);
const iceriyor = (noktalar: { lat: number; lng: number }[], n: { lat: number; lng: number }) => noktalar.some((x) => Math.abs(x.lat - n.lat) < 1e-5 && Math.abs(x.lng - n.lng) < 1e-5);

describe('#907 KK3: tek gün çizgisi kuralı (#904 / #923)', () => {
  it('yürüme bacağı yürüme yolunu düz çizgiyle izler', () => {
    const c = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 2, mod: 'yuru', rota: { yuruYolu: YOL, arabaYolu: null } });
    expect(iceriyor(c.noktalar, ARA)).toBe(true);
    expect(c).toMatchObject({ kesik: false, ince: false, arac: false, renk: rotaRengi(2) });
    expect(c.tahmini).toBeUndefined();
  });

  it('araba bacağı araba yolunu kesik, rota tonunda ve kalın (ince değil) izler', () => {
    const c = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'araba', rota: { yuruYolu: null, arabaYolu: YOL } });
    expect(iceriyor(c.noktalar, ARA)).toBe(true);
    expect(c).toMatchObject({ kesik: true, ince: false, arac: true, renk: rotaRengi(1) });
    expect(c.tahmini).toBeUndefined();
  });

  it('bacağın yolu yoksa kuş uçuşu ve tahmini; araba bacağı 4,5 dp kesik kalır', () => {
    const y = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'yuru', rota: { yuruYolu: null, arabaYolu: YOL } });
    expect(y).toMatchObject({ noktalar: [A, B], kesik: true, ince: true, tahmini: true });
    const a = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'araba', rota: { yuruYolu: YOL, arabaYolu: null } });
    expect(a).toMatchObject({ noktalar: [A, B], kesik: true, ince: false, arac: true, tahmini: true });
  });

  it('rota hiç gelmediyse yürüme ve araba bacağı gün renginde ince (3 dp) kesik kuş uçuşu; araba glifi kalır', () => {
    const y = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 3, mod: 'yuru', rota: null });
    expect(y).toMatchObject({ noktalar: [A, B], kesik: true, ince: true, tahmini: true, arac: false, renk: gunRengi(3) });
    const a = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 3, mod: 'araba', rota: null, sure: '~9 dk' });
    expect(a).toMatchObject({ noktalar: [A, B], kesik: true, ince: true, tahmini: true, arac: true, renk: gunRengi(3), etiketIkon: 'araba' });
  });

  it('geçilen bacak gri ve hapsız; geçilmeyen bacakta süre hapı', () => {
    expect(gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'yuru', rota: null, gecildi: true, sure: '~5 dk' })).toMatchObject({ renk: '#b4bbd3', etiket: undefined });
    expect(gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'araba', rota: null, sure: '~5 dk' })).toMatchObject({ etiket: '~5 dk', etiketIkon: 'araba', etiketRenk: rotaRengi(1) });
  });

  it('Program (tam ekran / Plan günü) ve hazır gezi aynı veride aynı çizgiyi çizer', () => {
    // Program: yürüme bacağı yolu var.
    const program = programCizgileri({
      gunler: [{ id: 'g1', index: 1 } as never],
      tempolar: new Map([['g1', { sira: ['a', 'b'] }]]) as never,
      seciliGunId: 'g1',
      seciliNoktalar: [
        { key: 'A', ...A },
        { key: 'B', ...B },
      ],
      rotalar: { 'A>B': { from_key: 'A', to_key: 'B', seconds: 600, meters: 700, mode: 'WALK', polyline: YOL, drive_seconds: null, drive_meters: null, drive_polyline: null } },
      bacak: () => ({ yuruyusSn: 600, taksiSn: null, kestirim: true, secim: null }),
      gecilenBacak: 0,
    })[0];
    const hazir = geziGunCizgileri(
      [
        { id: 'h0', ...A },
        { id: 'h1', ...B },
      ],
      1,
      rotaHaritasi([{ kimden_durak_id: 'h0', kime_durak_id: 'h1', mod: 'WALK', polyline: YOL, saniye: 600, metre: 700, arac_saniye: null, arac_metre: null, arac_polyline: null, fetched_at: '2027-01-01T00:00:00Z' }]),
    )[0];
    const gorunum = ({ noktalar, renk: r, kesik, ince, arac, tahmini }: typeof program) => ({ noktalar, renk: r, kesik, ince, arac, tahmini });
    expect(gorunum(hazir)).toEqual(gorunum(program));
  });

  it('hazır gezide araba bacağı artık araba yolunu izler (#923 kuralı)', () => {
    const [c] = geziGunCizgileri(
      [
        { id: 'h0', ...A },
        { id: 'h1', ...B, gelis: 'arac' },
      ],
      1,
      rotaHaritasi([{ kimden_durak_id: 'h0', kime_durak_id: 'h1', mod: 'DRIVE', polyline: YOL, saniye: 300, metre: 1500, arac_saniye: 300, arac_metre: 1500, arac_polyline: YOL, fetched_at: '2027-01-01T00:00:00Z' }]),
    );
    expect(iceriyor(c.noktalar, ARA)).toBe(true);
    expect(c).toMatchObject({ kesik: true, arac: true, ince: false });
  });

  it('tahmini çizgi notu yalnız rota istenip yüklendikten sonra', () => {
    const t = gunCizgisi({ id: 'b', a: A, z: B, gunNo: 1, mod: 'yuru', rota: null });
    expect(tahminiCizgiVar({ istendi: true, yukleniyor: false, cizgiler: [t] })).toBe(true);
    expect(tahminiCizgiVar({ istendi: true, yukleniyor: true, cizgiler: [t] })).toBe(false);
    expect(tahminiCizgiVar({ istendi: false, yukleniyor: false, cizgiler: [t] })).toBe(false);
  });
});

describe('#907 KK2: pin üreticileri ve gün rengi tek kaynaktan', () => {
  it('gün durağı: gün renginde numaralı; soluk olanı %45 numarasız', () => {
    expect(gunDuragiPini({ id: 'd', konum: A, gunNo: 4, sira: 2 })).toEqual({ id: 'd', tur: 'durak', konum: A, renk: gunRengi(4), etiket: '2' });
    expect(gunDuragiPini({ id: 'd', konum: A, gunNo: 4, soluk: true })).toMatchObject({ etiket: '', opaklik: SOLUK });
  });

  it('hazır gezi, Gezi sayfası, Plan ve tam ekran aynı gün için aynı pin türü ve rengi', () => {
    const gunler = [{ id: 'g1', index: 2 }] as never[];
    const mekanlar = [{ id: 'm0', place_id: 'p0', lat: A.lat, lng: A.lng }] as never[];
    const duraklar = [{ id: 'd0', day_id: 'g1', place_ref: 'm0', order_key: 'a', skipped: false, completed_at: null }] as never[];
    const hazir = hazirGeziPinleri({ gezi_gunleri: [{ id: 'hg', sira: 2, gezi_duraklari: [{ id: 'h0', ad: 'X', lat: A.lat, lng: A.lng }] }] } as never, 0)[0];
    const gezi = ustHaritaVerisi({ hal: 'plan', gunler, duraklar, mekanlar, bugunGunId: null, konum: null, otel: null, oneriler: [], bugunCizgileri: [] }).pinler[0];
    const plan = genelHaritaVerisi({ gunler, duraklar, mekanlar }).pinler[0];
    const tam = programPinleri({ gunUclari: new Map(), mekanlar, duraklar, gunler, tempolar: new Map([['g1', { sira: ['m0'] }]]) as never, adlar: undefined, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null })[0];
    for (const p of [hazir, gezi, plan, tam]) expect(p).toMatchObject({ tur: 'durak', renk: gunRengi(2) });
  });

  it('v24 gün dairesi ve otel Yer ekle dilinde', () => {
    expect(v24GunDairesi({ id: 'g', konum: A, gunNo: 1, sira: 3, erisim: 'e' })).toMatchObject({ tur: 'gun', renk: gunRengi(1), etiket: '3', opaklik: 0.9 });
    expect(v24OtelPini('o', A, 'daire')).toMatchObject({ tur: 'daire', hapRozet: 'ev', renk: renk.ana });
    expect(otelPini('o', A, { soluk: true })).toMatchObject({ tur: 'otel', opaklik: SOLUK });
  });
});

describe('#907 KK4: bir ekranda en çok üç pin türü', () => {
  it('anlam türü: v24 gün dairesi durak, evli hap otel, bacak hapı pin değil', () => {
    expect(pinTuru(v24GunDairesi({ id: 'g', konum: A, gunNo: 1, sira: 1, erisim: '' }))).toBe('durak');
    expect(pinTuru(v24OtelPini('o', A, 'hap'))).toBe('otel');
    expect(pinTuru({ id: 'e', tur: 'etiket', konum: A, renk: '#000' })).toBeNull();
    expect(pinTurleri([konumPini('k', A), oneriPini('o', A), otelPini('t', A), gunDuragiPini({ id: 'd', konum: A, gunNo: 1 })])).toHaveLength(4);
  });

  const gunler = [
    { id: 'g1', index: 1 },
    { id: 'g2', index: 2 },
  ] as never[];
  const mekanlar = [
    { id: 'm0', place_id: 'p0', lat: A.lat, lng: A.lng },
    { id: 'm1', place_id: 'p1', lat: B.lat, lng: B.lng },
  ] as never[];
  const duraklar = [
    { id: 'd0', day_id: 'g1', place_ref: 'm0', order_key: 'a', skipped: false, completed_at: null },
    { id: 'd1', day_id: 'g2', place_ref: 'm1', order_key: 'a', skipped: false, completed_at: null },
  ] as never[];
  const ortak = { gunler, duraklar, mekanlar, bugunGunId: 'g1', konum: K(39.77, 30.52), otel: K(39.771, 30.529), oneriler: [{ id: 'x', konum: ARA }], bugunCizgileri: [] };

  it.each([
    ['Gezi sayfası · plan', () => ustHaritaVerisi({ ...ortak, hal: 'plan' }).pinler],
    ['Gezi sayfası · gezi', () => ustHaritaVerisi({ ...ortak, hal: 'gezi' }).pinler],
    ['Gezi sayfası · boş gün', () => ustHaritaVerisi({ ...ortak, hal: 'bos' }).pinler],
    ['Plan genel bakış', () => genelHaritaVerisi({ gunler, duraklar, mekanlar }).pinler],
    [
      'Tam ekran',
      () =>
        programPinleri({
          gunUclari: new Map([['g1', { baslangic: { key: 'stay:o', lat: 39.771, lng: 30.529 }, bitis: null }]]) as never,
          mekanlar,
          duraklar,
          gunler,
          tempolar: new Map([
            ['g1', { sira: ['m0'] }],
            ['g2', { sira: ['m1'] }],
          ]) as never,
          adlar: undefined,
          seciliGunId: 'g1',
          seciliMekanId: null,
          siradakiMekanId: 'm0',
          tamamlananMekanIds: new Set(),
          konum: K(39.77, 30.52),
        }),
    ],
    ['Hazır gezi', () => hazirGeziPinleri({ gezi_gunleri: [{ id: 'a', sira: 1, gezi_duraklari: [{ id: 'h0', ad: 'X', lat: A.lat, lng: A.lng }] }, { id: 'b', sira: 2, gezi_duraklari: [{ id: 'h1', ad: 'Y', lat: B.lat, lng: B.lng }] }] } as never, 0)],
    [
      'Yer ekle',
      () => [
        v24OtelPini('otel:o', K(39.771, 30.529), 'daire'),
        ...gunDurakPinleri(duraklar, gunler, mekanlar),
        ...oneriPinleri([{ place_id: 'p9', ad: 'Z', no: 1, lat: ARA.lat, lng: ARA.lng, ilce: null, kategori: null }], 'hap', () => false),
      ],
    ],
  ])('%s', (_ad, pinler) => {
    expect(pinTurleri(pinler()).length).toBeLessThanOrEqual(EN_COK_PIN_TURU);
  });
});

describe('#907 kamera', () => {
  it('her istek sayacı bir artırır; yalnız kaydırma bayrağı taşınır', () => {
    const o1 = odakIstegi(undefined, A, 14);
    const o2 = odakIstegi(o1, A, 14, { yalnizKaydir: true });
    expect([o1.sayac, o2.sayac, o2.yalnizKaydir]).toEqual([1, 2, true]);
  });

  it('kadraj: nokta yoksa istek yok; imza içerikten', () => {
    expect(kadraj([], 10, 10)).toBeUndefined();
    expect(kadrajImzasi(kadraj([A, B], 24, 24))).toBe(kadrajImzasi(kadraj([A, B], 24, 24)));
    expect(kadrajImzasi(kadraj([A, B], 24, 24))).not.toBe(kadrajImzasi(kadraj([A, B], 48, 24)));
  });

  it('kart kamerası pini kartın üstünde tutar (merkez güneye) ve zoomu 14–17 tutar', () => {
    const k = kartKamerasi({ konum: A, zoom: 19, ekranYukseklik: 800, kartYukseklik: 300 });
    expect(k.zoom).toBe(17);
    expect(k.konum.lat).toBeLessThan(A.lat);
    expect(k.konum.lng).toBe(A.lng);
  });
});

describe('#907 HaritaCekirdegi', () => {
  it('katmanları birleştirir, kapalı katmanı atlar; kadraj içerik aynıysa aynı istek', () => {
    haritaCizimleri.length = 0;
    const pin = gunDuragiPini({ id: 'd', konum: A, gunNo: 1, sira: 1 });
    const cizgi = gunCizgisi({ id: 'c', a: A, z: B, gunNo: 1, mod: 'yuru', rota: null });
    const pinler = [pin];
    const ciz = (ust: number) => (
      <HaritaCekirdegi merkez={A} katmanlar={[{ ad: 'gun', pinler }, null, { ad: 'cizgi', cizgiler: [cizgi] }]} kadraj={kadraj([A, B], ust, 24)} />
    );
    const r = render(ciz(24));
    r.rerender(ciz(24));
    r.rerender(ciz(48));
    const [ilk, ikinci, ucuncu] = haritaCizimleri.slice(-3);
    expect(ilk.pinler).toBe(pinler);
    expect(ilk.cizgiler).toEqual([cizgi]);
    expect(ikinci.sigdir).toBe(ilk.sigdir);
    expect(ucuncu.sigdir).not.toBe(ilk.sigdir);
  });

  it('`sigdir` verilirse (Konumum) kadrajın önüne geçer', () => {
    haritaCizimleri.length = 0;
    const sigdir = { noktalar: [A], ust: 1, alt: 1 };
    render(<HaritaCekirdegi merkez={A} katmanlar={[]} kadraj={kadraj([A, B], 24, 24)} sigdir={sigdir} />);
    expect(haritaCizimleri[haritaCizimleri.length - 1].sigdir).toBe(sigdir);
  });

  it('KK4: üçten çok pin türünde geliştirici uyarısı', () => {
    const uyari = jest.spyOn(console, 'warn').mockImplementation(() => {});
    render(<HaritaCekirdegi merkez={A} katmanlar={[{ ad: 'hepsi', pinler: [konumPini('k', A), oneriPini('o', A), otelPini('t', A), gunDuragiPini({ id: 'd', konum: A, gunNo: 1 })] }]} />);
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining('4 pin türü'));
    uyari.mockRestore();
  });
});

describe('#907 KK1: sekiz harita ekranı aynı çekirdeği kullanır', () => {
  const kok = join(__dirname, '..', '..', '..');
  const dosyalar = (dizin: string): string[] =>
    readdirSync(dizin).flatMap((ad) => {
      const yol = join(dizin, ad);
      if (statSync(yol).isDirectory()) return ad === '__tests__' ? [] : dosyalar(yol);
      return /\.tsx?$/.test(ad) ? [yol] : [];
    });

  it('platform haritasını (`Harita`) yalnız çekirdek içe aktarır', () => {
    const disarida = dosyalar(kok)
      .filter((f) => !f.includes(join('components', 'harita', 'HaritaCekirdegi')))
      // Statik ve dinamik içe aktarma (`import('…/Harita')`, web paylaşım parçası gibi).
      .filter((f) => /(from |import\()'(@\/components\/harita\/Harita|\.\/Harita)'/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(kok, f));
    expect(disarida).toEqual([]);
  });

  it('harita pinini çekirdek dışında elle kuran ekran yok (konum + renk + tür / rozet aynı nesnede)', () => {
    const elle = dosyalar(kok)
      .filter((f) => !f.includes(join('components', 'harita')))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .filter((satir) => /\bkonum: /.test(satir) && /\brenk: /.test(satir) && /\b(tur|hapRozet): /.test(satir))
          .map((satir) => `${relative(kok, f)}: ${satir.trim().slice(0, 80)}`),
      );
    expect(elle).toEqual([]);
  });

  it.each([
    ['Plan günü / genel bakış', 'components/plan/PlanV13.tsx'],
    ['Gezi sayfası', 'components/gezi/SeyahatV7.tsx'],
    ['Yer ekle ve sihirbaz', 'components/haritaListe/HaritaListe.tsx'],
    ['Hazır gezi', 'components/icerik/HazirGeziHaritasi.tsx'],
    ['Paylaşılan gezi', 'components/paylasim/PaylasimHaritasi.tsx'],
    ['Paylaşılan gezi (web)', 'components/paylasim/PaylasimHaritasi.web.tsx'],
    ['Tam ekran', 'components/harita/HaritaEkrani.tsx'],
  ])('%s `HaritaCekirdegi` ile çizer', (_ad, dosya) => {
    expect(readFileSync(join(kok, dosya), 'utf8')).toMatch(/HaritaCekirdegi/);
  });
});
