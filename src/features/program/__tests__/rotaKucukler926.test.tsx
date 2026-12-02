// #926 KK8: route-legs negatif önbelleği (KK1) ve `eksik` için artan bekleme (KK2).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { EKSIK_ROTA_TAZE_MS, EKSIK_TEKRAR_TAZE_MS, rotaTazelikMs, rotaVerisi, useRotaBacaklari, type MatrisNoktasi, type RotaVerisi } from '../sorgular';

// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
type Satir = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: string | null;
  polyline: string | null;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
  fetched_at: string;
};
type Modul = {
  ROTA_YOK_GUN: number;
  onbellegiAyir: (satirlar: Satir[], simdi: number) => { gercek: Satir[]; rotaYok: Set<string> };
  rotaYokSatiri: (tripId: string, fromKey: string, toKey: string, simdiIso: string) => Satir & { trip_id: string };
};
const { ROTA_YOK_GUN, onbellegiAyir, rotaYokSatiri } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

const GUN = 86_400_000;
const TRIP = '00000000-0000-0000-0000-000000000001';

/**
 * route-legs akışının özeti (index.ts ile aynı karar): önbellek ayrılır, "rota yok" bacaklar atlanır, kalanlar Google'a sorulur;
 * Google rota döndürmezse bacak bayrakla yazılır.
 */
function routeLegs(onbellek: Satir[], bacaklar: string[], google: (cift: string) => { seconds: number; meters: number; polyline: string } | null, simdi: number) {
  const { gercek, rotaYok } = onbellegiAyir(onbellek, simdi);
  const bilinen = new Set(gercek.map((s) => `${s.from_key}>${s.to_key}`));
  const sorulan: string[] = [];
  const yazilan: Satir[] = [];
  for (const cift of bacaklar) {
    if (rotaYok.has(cift) || bilinen.has(cift)) continue;
    sorulan.push(cift);
    const [a, b] = cift.split('>');
    const r = google(cift);
    yazilan.push(
      r
        ? { from_key: a, to_key: b, ...r, mode: 'WALK', drive_seconds: null, drive_meters: null, drive_polyline: null, fetched_at: new Date(simdi).toISOString() }
        : rotaYokSatiri(TRIP, a, b, new Date(simdi).toISOString()),
    );
  }
  const yeni = new Map(onbellek.map((s) => [`${s.from_key}>${s.to_key}`, s]));
  for (const s of yazilan) yeni.set(`${s.from_key}>${s.to_key}`, s);
  return { sorulan, onbellek: [...yeni.values()] };
}

describe('#926 KK1: rota yok → negatif önbellek', () => {
  const simdi = Date.parse('2026-12-03T10:00:00Z');

  it('Google rota döndürmezse ikinci açılışta Google\'a gidilmez', () => {
    const google = jest.fn((cift: string) => (cift === 'A>B' ? null : { seconds: 600, meters: 700, polyline: 'xyz' }));
    const ilk = routeLegs([], ['A>B', 'B>C'], google, simdi);
    expect(ilk.sorulan).toEqual(['A>B', 'B>C']);
    // İkinci açılış (bir saat sonra): ne rotası olmayan ne de bilinen bacak sorulur.
    const ikinci = routeLegs(ilk.onbellek, ['A>B', 'B>C'], google, simdi + 60 * 60 * 1000);
    expect(ikinci.sorulan).toEqual([]);
    expect(google).toHaveBeenCalledTimes(2);
  });

  it('bayrak yalnız bacak anahtarı + bayrak taşır (PRD §7: süre, mesafe, yol yok)', () => {
    const s = rotaYokSatiri(TRIP, 'A', 'B', '2026-12-03T10:00:00.000Z');
    expect(s).toMatchObject({ trip_id: TRIP, from_key: 'A', to_key: 'B', polyline: '', seconds: -1, meters: -1, drive_seconds: null, drive_meters: null, drive_polyline: null });
  });

  it(`bayrak ${ROTA_YOK_GUN} gün geçerli; sonra bacak yeniden sorulur`, () => {
    const bayrak = rotaYokSatiri(TRIP, 'A', 'B', new Date(simdi).toISOString());
    expect(onbellegiAyir([bayrak], simdi + (ROTA_YOK_GUN - 1) * GUN).rotaYok.has('A>B')).toBe(true);
    const sonra = routeLegs([bayrak], ['A>B'], () => null, simdi + (ROTA_YOK_GUN + 1) * GUN);
    expect(sonra.sorulan).toEqual(['A>B']);
  });

  it('bayrak gerçek yol sayılmaz; polyline null (yalnız matris) satırı da değil', () => {
    const bayrak = rotaYokSatiri(TRIP, 'A', 'B', new Date(simdi).toISOString());
    const matris: Satir = { from_key: 'B', to_key: 'C', seconds: 300, meters: 400, mode: 'WALK', polyline: null, drive_seconds: null, drive_meters: null, drive_polyline: null, fetched_at: new Date(simdi).toISOString() };
    const { gercek, rotaYok } = onbellegiAyir([bayrak, matris], simdi);
    expect(gercek).toEqual([]);
    expect([...rotaYok]).toEqual(['A>B']);
  });
});

describe('#926 KK2: eksik ikinci kez → 1 sa', () => {
  const tam: RotaVerisi = rotaVerisi(undefined, ['A>B'], { 'A>B': { from_key: 'A', to_key: 'B', seconds: 1, meters: 1, mode: 'WALK', polyline: 'p', drive_seconds: null, drive_meters: null } }, false);

  it('tam cevap 24 sa, ilk eksik 5 dk, aynı bacak ikinci kez eksik 1 sa', () => {
    expect(rotaTazelikMs(tam)).toBe(24 * 60 * 60 * 1000);
    const ilk = rotaVerisi(undefined, ['A>B', 'B>C'], {}, true);
    expect(ilk.eksikler).toEqual(['A>B', 'B>C']);
    expect(rotaTazelikMs(ilk)).toBe(EKSIK_ROTA_TAZE_MS);
    const ikinci = rotaVerisi(ilk, ['A>B', 'B>C'], {}, true);
    expect(ikinci.eksikTekrar).toBe(true);
    expect(rotaTazelikMs(ikinci)).toBe(EKSIK_TEKRAR_TAZE_MS);
    expect(EKSIK_TEKRAR_TAZE_MS).toBe(60 * 60 * 1000);
  });

  it('başka bacak eksikse ya da arada tam cevap geldiyse yine 5 dk', () => {
    const ilk = rotaVerisi(undefined, ['A>B', 'B>C'], { 'B>C': tam.harita['A>B'] }, true);
    const baska = rotaVerisi(ilk, ['A>B', 'B>C'], { 'A>B': tam.harita['A>B'] }, true);
    expect(rotaTazelikMs(baska)).toBe(EKSIK_ROTA_TAZE_MS);
    const araTam = rotaVerisi(tam, ['A>B'], {}, true);
    expect(rotaTazelikMs(araTam)).toBe(EKSIK_ROTA_TAZE_MS);
  });

  it('eski biçimli (kalıcı önbellek) veride çökmez', () => {
    const eski = { harita: {}, eksik: true } as unknown as RotaVerisi;
    expect(rotaVerisi(eski, ['A>B'], {}, true).eksikTekrar).toBe(false);
  });
});

// Kanca: route-legs iki kez üst üste `eksik` döner → sorgu verisi 1 sa tazelik taşır.
const cagrilar: string[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: async (ad: string) => {
        cagrilar.push(ad);
        return { data: { bacaklar: [], eksik: true }, error: null };
      },
    },
    from: () => {
      throw new Error('walk_cache okunmamalı');
    },
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

describe('#926 KK2: useRotaBacaklari', () => {
  beforeEach(() => {
    cagrilar.length = 0;
  });

  it('aynı bacak ikinci kez eksik → sorgu 1 sa taze', async () => {
    const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
    const B: MatrisNoktasi = { key: 'B', lat: 40.735, lng: 31.61 };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    renderHook(() => useRotaBacaklari(TRIP, [{ from: A, to: B }], false, true), { wrapper: sarmal });
    const anahtar = ['rota', TRIP, 'A>B', ''];
    await waitFor(() => expect(qc.getQueryData<RotaVerisi>(anahtar)?.eksik).toBe(true));
    expect(rotaTazelikMs(qc.getQueryData<RotaVerisi>(anahtar))).toBe(EKSIK_ROTA_TAZE_MS);
    await act(async () => {
      await qc.refetchQueries({ queryKey: anahtar });
    });
    expect(cagrilar).toEqual(['route-legs', 'route-legs']);
    expect(qc.getQueryData<RotaVerisi>(anahtar)?.eksikTekrar).toBe(true);
    expect(rotaTazelikMs(qc.getQueryData<RotaVerisi>(anahtar))).toBe(EKSIK_TEKRAR_TAZE_MS);
  });
});
