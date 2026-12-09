// #1254 (Ürün değişiklik 1): Plan gün kartları seçili günün değil, rota önbelleğindeki bütün günlerin bacaklarından hesaplanır.
// Seçili olmayan, araç bacaklı gün yolu yoksa "~" önekli tahmin gösterir; gerçek yolu bir kez görülen günün kartı başka güne
// geçince tahmine geri dönmez. Yeni istek yok: route-legs yalnız seçili gün için (eskisi gibi) çağrılır.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Konaklama } from '@/features/konaklama/plan';
import { gunKartiAlt, gunKartiOzeti, gunKartSureleri } from '@/features/plan/genelBakis';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';

import { onbellektekiRotalar, useProgramVerisi } from '../useProgramVerisi';
import type { MatrisNoktasi, RotaBacagi, RotaHaritasi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

// Sunucudan gelmiş (gerçek) yollar: route-legs cevabının bacakları. `mockGelen` hangi bacakların yolu geldiğini söyler.
const mockGelen = new Set<string>();
const mockIstekler: string[][] = [];
const yol = (from_key: string, to_key: string, sn: number, aracSn: number | null): RotaBacagi => ({
  from_key,
  to_key,
  seconds: sn,
  meters: Math.round(sn * 1.2),
  mode: aracSn ? 'DRIVE' : 'WALK',
  polyline: 'x',
  drive_seconds: aracSn,
  drive_meters: aracSn ? aracSn * 15 : null,
});
const mockYollar: Record<string, RotaBacagi> = {
  'stay:s1>p-merkez': yol('stay:s1', 'p-merkez', 6 * 60, null),
  'p-merkez>p-golcuk': yol('p-merkez', 'p-golcuk', 150 * 60, 20 * 60),
  'p-golcuk>p-abant': yol('p-golcuk', 'p-abant', 480 * 60, 47 * 60),
  'p-abant>stay:s1': yol('p-abant', 'stay:s1', 470 * 60, 41 * 60),
  'stay:s1>p-yedi': yol('stay:s1', 'p-yedi', 600 * 60, 50 * 60),
  'p-yedi>stay:s1': yol('p-yedi', 'stay:s1', 600 * 60, 50 * 60),
};
jest.mock('../sorgular', () => {
  const gercek = jest.requireActual<typeof import('../sorgular')>('../sorgular');
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    ...gercek,
    useYuruyusMatrisi: () => ({ yuruyus: () => null, yukleniyor: false, hata: false, sinir: false, eksik: false }),
    // Bacak listesi aynı kaldıkça aynı nesne (react-query gibi): seçili günün gelmiş yolları.
    useRotaBacaklari: (_id: string, bacaklar: { from: MatrisNoktasi; to: MatrisNoktasi }[], arac: boolean) => {
      const anahtarlar = arac ? [] : bacaklar.map((b) => `${b.from.key}>${b.to.key}`);
      const imza = anahtarlar.filter((k) => mockGelen.has(k)).join('|');
      return react.useMemo(() => {
        if (anahtarlar.length) mockIstekler.push(anahtarlar);
        const h: RotaHaritasi = {};
        for (const k of anahtarlar) if (mockGelen.has(k)) h[k] = mockYollar[k];
        return { rotalar: h, yukleniyor: false, hata: false };
      },[imza, anahtarlar.join('|')]);
    },
  };
});

const seyahat = { id: 't', tz: 'Europe/Istanbul', day_start: '09:00:00', day_end: '20:00:00' } as Seyahat;
const gunYap = (id: string, index: number): Gun =>
  ({ id, trip_id: 't', index, date: null, start_time: null, end_time: null, order_manual: true, start_stay_id: 's1', end_stay_id: 's1' }) as Gun;
const g1 = gunYap('g1', 1);
const g2 = gunYap('g2', 2);
const gunler = [g1, g2];
const mekan = (id: string, lat: number, lng: number): Mekan =>
  ({ id, trip_id: 't', place_id: `p-${id}`, primary_type: 'park', lat, lng, google_fetched_at: '', default_minutes: 60, added_by: null, note: null, created_at: '' }) as Mekan;
const mekanlar = [mekan('merkez', 40.7395, 31.6085), mekan('golcuk', 40.656, 31.628), mekan('abant', 40.609, 31.278), mekan('yedi', 40.9, 32.0)];
const durak = (id: string, day_id: string, place_ref: string, order_key: string): Durak =>
  ({ id, trip_id: 't', day_id, place_ref, order_key, minutes: 60, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }) as Durak;
const duraklar = [durak('d1', 'g1', 'merkez', 'a'), durak('d2', 'g1', 'golcuk', 'b'), durak('d3', 'g1', 'abant', 'c'), durak('d4', 'g2', 'yedi', 'a')];
const konaklamalar = [{ id: 's1', trip_id: 't', place_id: null, lat: 40.7356, lng: 31.6061, label: 'Otel' } as Konaklama];
const an = new Date('2026-12-09T10:00:00Z');

// gcTime sonsuz: test bitince açık zamanlayıcı kalmasın.
const istemci = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

function kur(qc = istemci()) {
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const ekran = renderHook(({ secili }: { secili: Gun }) => useProgramVerisi({ seyahat, gunler, duraklar, mekanlar, seciliGun: secili, konaklamalar, ag: false }), {
    wrapper: sarmal,
    initialProps: { secili: g1 },
  });
  // Plan sekmesindeki gibi: kartlar `kartYuruyus`tan.
  const kartlar = () => {
    const v = ekran.result.current;
    const s = gunKartSureleri({ seyahat, gunler, duraklar, mekanlar, yuruyus: v.kartYuruyus, an, gunUclari: v.gunUclari }).canli;
    return Object.fromEntries(gunler.map((g) => [g.id, gunKartiAlt(gunKartiOzeti(g, s.get(g.id)))]));
  };
  return { ekran, kartlar };
}

describe('#1254 Plan gün kartı: seçili olmayan günün süresi rota önbelleğinden', () => {
  it('seçili olmayan, araç bacaklı gün (yolu yok) "~" önekli tahmin; seçili günün yolu gelince o günde "~" kalkar', () => {
    mockGelen.clear();
    const { ekran, kartlar } = kur();
    expect(kartlar().g1).toMatch(/^3 durak · ~/);
    expect(kartlar().g2).toMatch(/^1 durak · ~/);
    for (const k of ['stay:s1>p-merkez', 'p-merkez>p-golcuk', 'p-golcuk>p-abant', 'p-abant>stay:s1']) mockGelen.add(k);
    ekran.rerender({ secili: g1 });
    expect(kartlar().g1).toMatch(/^3 durak · \d/);
    expect(kartlar().g2).toMatch(/^1 durak · ~/);
  });

  it('gerçek yol geldikten sonra başka güne geçince önceki günün kartı değişmez (tahmine dönmez)', () => {
    mockGelen.clear();
    for (const k of ['stay:s1>p-merkez', 'p-merkez>p-golcuk', 'p-golcuk>p-abant', 'p-abant>stay:s1']) mockGelen.add(k);
    const { ekran, kartlar } = kur();
    const gercekKart = kartlar().g1;
    expect(gercekKart).not.toContain('~');
    mockIstekler.length = 0;
    ekran.rerender({ secili: g2 });
    expect(kartlar().g1).toBe(gercekKart);
    // Yeni istek yok: rota yalnız seçili gün (2. gün) için sorulur.
    expect(mockIstekler.flat().every((k) => k.includes('p-yedi'))).toBe(true);
    // 2. günün yolu da gelince ikisi de gerçek; 1. güne dönünce 2. gün de tahmine dönmez.
    mockGelen.add('stay:s1>p-yedi');
    mockGelen.add('p-yedi>stay:s1');
    ekran.rerender({ secili: g2 });
    const ikinci = kartlar().g2;
    expect(ikinci).not.toContain('~');
    ekran.rerender({ secili: g1 });
    expect(kartlar()).toEqual({ g1: gercekKart, g2: ikinci });
  });

  it('ekran yeniden açılınca (yeni bileşen) istemci önbelleğindeki önceki günlerin yolları okunur', () => {
    mockGelen.clear();
    const qc = istemci();
    qc.setQueryData(['rota', 't', 'eski-1-gun', ''], { harita: { 'p-merkez>p-golcuk': mockYollar['p-merkez>p-golcuk'], 'p-golcuk>p-abant': mockYollar['p-golcuk>p-abant'] }, eksik: false, eksikler: [], eksikTekrar: false });
    qc.setQueryData(['rota-onbellek', 't', 'eski-1-gun'], { 'stay:s1>p-merkez': mockYollar['stay:s1>p-merkez'], 'p-abant>stay:s1': mockYollar['p-abant>stay:s1'] });
    qc.setQueryData(['rota', 'baska-gezi', 'x', ''], { harita: { 'stay:s1>p-yedi': mockYollar['stay:s1>p-yedi'] }, eksik: false, eksikler: [], eksikTekrar: false });
    expect(Object.keys(onbellektekiRotalar(qc, 't')).sort()).toEqual(['p-abant>stay:s1', 'p-golcuk>p-abant', 'p-merkez>p-golcuk', 'stay:s1>p-merkez']);
    const { kartlar } = kur(qc);
    // Bu ekranda route-legs cevabı henüz yokken 1. günün kartı gerçek (önceki cevaplar önbellekte); başka gezinin yolu karışmaz.
    expect(kartlar().g1).toMatch(/^3 durak · \d/);
    expect(kartlar().g2).toMatch(/^1 durak · ~/);
  });
});
