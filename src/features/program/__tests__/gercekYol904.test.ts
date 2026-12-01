// #904: gün çizgileri gerçek yolu izler (yürüme `polyline`, araba `drive_polyline`, seçilen bacak moduna göre); yol yoksa kuş
// uçuşu kesik çizgi `tahmini` işaretlenir ve gün başlığında bir kez not çıkar.
import { describe, expect, it, jest } from '@jest/globals';

import type { Gun } from '@/lib/tipler';
import type { BacakKaynagi, TempoSonucu } from '@/schedule/tempo';

import { programCizgileri, yolCizgisiAlinamadi } from '../haritaVerisi';
import type { MatrisNoktasi, RotaBacagi, RotaHaritasi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
const B: MatrisNoktasi = { key: 'B', lat: 40.735, lng: 31.61 };
const gun = { id: 'g1', index: 1 } as unknown as Gun;
const tempolar = new Map<string, TempoSonucu>([['g1', { sira: ['a', 'b'] } as unknown as TempoSonucu]]);
const ara = { lat: 40.7335, lng: 31.603 };
const ara2 = { lat: 40.731, lng: 31.608 };
const YURUME = kodla([A, ara, B]);
const ARABA = kodla([A, ara2, B]);

const bacak =
  (secim: 'yurume' | 'araba' | null = null): BacakKaynagi =>
  () => ({ yuruyusSn: 600, taksiSn: null, kestirim: true, secim });
const rota = (r: Partial<RotaBacagi> = {}): RotaBacagi => ({ from_key: 'A', to_key: 'B', seconds: 900, meters: 1100, mode: 'WALK', polyline: YURUME, drive_seconds: null, drive_meters: null, drive_polyline: null, ...r });

function cizgi(rotalar: RotaHaritasi, secim: 'yurume' | 'araba' | null = null) {
  const c = programCizgileri({ gunler: [gun], tempolar, seciliGunId: 'g1', seciliNoktalar: [A, B], rotalar, bacak: bacak(secim), gecilenBacak: 0 });
  expect(c).toHaveLength(1);
  return c[0];
}
const iceriyor = (noktalar: { lat: number; lng: number }[], n: { lat: number; lng: number }) => noktalar.some((x) => Math.abs(x.lat - n.lat) < 1e-5 && Math.abs(x.lng - n.lng) < 1e-5);

describe('#904 KK2: bacak moduna göre gerçek yol', () => {
  it('yürüme bacağı yürüme yolunu (polyline) düz çizgiyle çizer; tahmini değil', () => {
    const c = cizgi({ 'A>B': rota({ drive_polyline: ARABA, drive_seconds: 300, drive_meters: 1500 }) });
    expect(c.kesik).toBeFalsy();
    expect(c.arac).toBe(false);
    expect(c.tahmini).toBeUndefined();
    expect(iceriyor(c.noktalar, ara)).toBe(true);
    expect(iceriyor(c.noktalar, ara2)).toBe(false);
  });

  it('araba seçili bacak araba yolunu (drive_polyline) izler; kanvas stili (kesik, araba) aynı', () => {
    const c = cizgi({ 'A>B': rota({ drive_polyline: ARABA, drive_seconds: 300, drive_meters: 1500 }) }, 'araba');
    expect(c.arac).toBe(true);
    expect(c.kesik).toBe(true);
    expect(c.ince).toBe(false);
    expect(c.tahmini).toBeUndefined();
    expect(iceriyor(c.noktalar, ara2)).toBe(true);
    expect(iceriyor(c.noktalar, ara)).toBe(false);
  });

  it('sunucunun 40 dk önerisi (mode DRIVE) elle seçim yokken araba yolunu çizer', () => {
    const c = cizgi({ 'A>B': rota({ seconds: 3000, mode: 'DRIVE', drive_polyline: ARABA, drive_seconds: 400, drive_meters: 4000 }) });
    expect(c.arac).toBe(true);
    expect(iceriyor(c.noktalar, ara2)).toBe(true);
  });

  it('elle yürüme seçimi araba önerisini ezer: yürüme yolu', () => {
    const c = cizgi({ 'A>B': rota({ seconds: 3000, mode: 'DRIVE', drive_polyline: ARABA, drive_seconds: 400, drive_meters: 4000 }) }, 'yurume');
    expect(c.arac).toBe(false);
    expect(c.kesik).toBeFalsy();
    expect(iceriyor(c.noktalar, ara)).toBe(true);
  });
});

describe('#904 KK3: polyline yoksa kuş uçuşu tahmini', () => {
  it('rota hiç gelmediyse kuş uçuşu kesik ve tahmini', () => {
    const c = cizgi({});
    expect(c.noktalar).toEqual([
      { lat: A.lat, lng: A.lng },
      { lat: B.lat, lng: B.lng },
    ]);
    expect(c.kesik).toBe(true);
    expect(c.tahmini).toBe(true);
  });

  it('araba bacağının araba yolu yoksa (bütçe) kuş uçuşu ve tahmini', () => {
    const c = cizgi({ 'A>B': rota({ drive_seconds: 300, drive_meters: 1500, drive_polyline: null }) }, 'araba');
    expect(c.noktalar).toHaveLength(2);
    expect(c.arac).toBe(true);
    expect(c.tahmini).toBe(true);
  });

  it('yürüme polyline boşsa tahmini', () => {
    expect(cizgi({ 'A>B': rota({ polyline: '' }) }).tahmini).toBe(true);
  });

  it('not: yalnız istenmiş ve yüklenmesi bitmiş günde tahmini çizgi ya da hata varsa', () => {
    const tahmini = [cizgi({})];
    const gercek = [cizgi({ 'A>B': rota() })];
    expect(yolCizgisiAlinamadi({ istendi: false, yukleniyor: false, hata: false, cizgiler: tahmini })).toBe(false);
    expect(yolCizgisiAlinamadi({ istendi: true, yukleniyor: true, hata: false, cizgiler: tahmini })).toBe(false);
    expect(yolCizgisiAlinamadi({ istendi: true, yukleniyor: false, hata: false, cizgiler: tahmini })).toBe(true);
    expect(yolCizgisiAlinamadi({ istendi: true, yukleniyor: false, hata: false, cizgiler: gercek })).toBe(false);
    expect(yolCizgisiAlinamadi({ istendi: true, yukleniyor: false, hata: true, cizgiler: gercek })).toBe(true);
    expect(yolCizgisiAlinamadi({ istendi: true, yukleniyor: false, hata: true, cizgiler: [] })).toBe(false);
  });
});

/** Google kodlu polyline (hassasiyet 1e-5). */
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
