// #926 KK8: route-legs negatif önbelleği (KK1) ve `eksik` için artan bekleme (KK2).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { EKSIK_ROTA_TAZE_MS, EKSIK_TEKRAR_TAZE_MS, rotaTazelikMs, rotaVerisi, useRotaBacaklari, type MatrisNoktasi, type RotaVerisi } from '../sorgular';

// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir. route-legs
// önbellek kararını aynı `sorulacaklar` ile verir.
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
  yol_fetched_at: string | null;
  rota_yok_at: string | null;
};
type Modul = {
  ROTA_YOK_GUN: number;
  ONBELLEK_GUN: number;
  sorulacaklar: (ciftler: string[], satirlar: Satir[], simdi: number) => { bilinen: Map<string, Satir>; rotaYok: Set<string>; sor: string[] };
  rotaYokArgumani: (ciftler: string[]) => { from_key: string; to_key: string }[];
  onbellekSuzgeci: (simdi: number) => string;
};
const { ROTA_YOK_GUN, ONBELLEK_GUN, sorulacaklar, rotaYokArgumani, onbellekSuzgeci } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

const GUN = 86_400_000;
const TRIP = '00000000-0000-0000-0000-000000000001';
const iso = (ms: number) => new Date(ms).toISOString();
const satir = (cift: string, alan: Partial<Satir>): Satir => {
  const [from_key, to_key] = cift.split('>');
  return { from_key, to_key, seconds: 600, meters: 700, mode: 'WALK', polyline: null, drive_seconds: null, drive_meters: null, drive_polyline: null, fetched_at: iso(0), yol_fetched_at: null, rota_yok_at: null, ...alan };
};

describe('#926 KK1: rota yok → negatif önbellek (route-legs `sorulacaklar`)', () => {
  const simdi = Date.parse('2026-12-03T10:00:00Z');

  it("rota yok bayrağı varken ikinci açılışta Google'a gidilmez", () => {
    // İlk açılış: önbellek boş → iki bacak da sorulur; Google A>B için rota döndürmez → bayrak (RPC yalnız anahtar alır).
    const ilk = sorulacaklar(['A>B', 'B>C'], [], simdi);
    expect(ilk.sor).toEqual(['A>B', 'B>C']);
    expect(rotaYokArgumani(['A>B'])).toEqual([{ from_key: 'A', to_key: 'B' }]);
    // Sunucunun yazdığı: B>C gerçek yol, A>B yalnız bayrak (walk_cache_rota_yok: seconds -1, polyline null).
    const onbellek = [satir('B>C', { polyline: 'xyz', fetched_at: iso(simdi), yol_fetched_at: iso(simdi) }), satir('A>B', { seconds: -1, meters: -1, fetched_at: iso(simdi), rota_yok_at: iso(simdi) })];
    const ikinci = sorulacaklar(['A>B', 'B>C'], onbellek, simdi + 60 * 60 * 1000);
    expect(ikinci.sor).toEqual([]);
    expect([...ikinci.rotaYok]).toEqual(['A>B']);
    expect([...ikinci.bilinen.keys()]).toEqual(['B>C']);
  });

  it('matris satırına konan bayrak da sorulmaz; satırın süresi ve yaşı bayraktan bağımsız', () => {
    // route-matrix 20 gün önce yazmış (polyline yok); route-legs bugün bayrak koymuş.
    const matris = satir('A>B', { seconds: 420, meters: 500, fetched_at: iso(simdi - 20 * GUN), rota_yok_at: iso(simdi) });
    const k = sorulacaklar(['A>B'], [matris], simdi + GUN);
    expect(k.sor).toEqual([]);
    expect(k.rotaYok.has('A>B')).toBe(true);
  });

  it(`bayrak ${ROTA_YOK_GUN} gün geçerli; sonra bacak yeniden sorulur`, () => {
    const bayrak = satir('A>B', { seconds: -1, meters: -1, fetched_at: iso(simdi), rota_yok_at: iso(simdi) });
    expect(sorulacaklar(['A>B'], [bayrak], simdi + (ROTA_YOK_GUN - 1) * GUN).sor).toEqual([]);
    expect(sorulacaklar(['A>B'], [bayrak], simdi + (ROTA_YOK_GUN + 1) * GUN).sor).toEqual(['A>B']);
  });

  it(`gerçek yol bayrağa üstündür; ${ONBELLEK_GUN} günü geçen yol bilinmez`, () => {
    const yol = satir('A>B', { polyline: 'p', fetched_at: iso(simdi), yol_fetched_at: iso(simdi), rota_yok_at: iso(simdi - GUN) });
    const k = sorulacaklar(['A>B'], [yol], simdi);
    expect(k.bilinen.has('A>B')).toBe(true);
    expect(k.rotaYok.size).toBe(0);
    const eski = satir('A>B', { polyline: 'p', fetched_at: iso(simdi - (ONBELLEK_GUN + 1) * GUN), yol_fetched_at: iso(simdi - (ONBELLEK_GUN + 1) * GUN) });
    expect(sorulacaklar(['A>B'], [eski], simdi).sor).toEqual(['A>B']);
  });

  it('#1046 KK1: matrisin tazelediği satırda yol, kendi damgasıyla eski sayılır', () => {
    // route-matrix bugün süreyi yazdı (fetched_at taze); yol 31 günlük → yeniden sorulur.
    const matrisli = satir('A>B', { polyline: 'p', fetched_at: iso(simdi), yol_fetched_at: iso(simdi - (ONBELLEK_GUN + 1) * GUN) });
    expect(sorulacaklar(['A>B'], [matrisli], simdi).sor).toEqual(['A>B']);
    // Yol taze, satır matrisle de tazelendi → sorulmaz (ek istek yok).
    const taze = satir('A>B', { polyline: 'p', fetched_at: iso(simdi), yol_fetched_at: iso(simdi - 2 * GUN) });
    expect(sorulacaklar(['A>B'], [taze], simdi).bilinen.has('A>B')).toBe(true);
    // #1046 öncesi satır (damgasız yol) eski sayılır.
    expect(sorulacaklar(['A>B'], [satir('A>B', { polyline: 'p', fetched_at: iso(simdi) })], simdi).sor).toEqual(['A>B']);
  });

  it('okuma süzgeci: taze yol ya da taze bayrak', () => {
    expect(onbellekSuzgeci(simdi)).toBe(`and(polyline.not.is.null,yol_fetched_at.gte."${iso(simdi - ONBELLEK_GUN * GUN)}"),rota_yok_at.gte."${iso(simdi - ROTA_YOK_GUN * GUN)}"`);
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

  it('sunucunun bildirdiği eksikler kullanılır: rota yok bacağı (cevapta yok) eksik sayılmaz', () => {
    // A>B rota yok (cevapta yok, eksik değil); B>C ilk seferde, C>D ikinci seferde Google hatası.
    const ilk = rotaVerisi(undefined, ['A>B', 'B>C', 'C>D'], {}, true, ['B>C']);
    expect(ilk.eksikler).toEqual(['B>C']);
    const ikinci = rotaVerisi(ilk, ['A>B', 'B>C', 'C>D'], {}, true, ['C>D']);
    expect(ikinci.eksikTekrar).toBe(false);
    expect(rotaTazelikMs(ikinci)).toBe(EKSIK_ROTA_TAZE_MS);
    const ucuncu = rotaVerisi(ikinci, ['A>B', 'B>C', 'C>D'], {}, true, ['C>D']);
    expect(rotaTazelikMs(ucuncu)).toBe(EKSIK_TEKRAR_TAZE_MS);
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
        return { data: { bacaklar: [], eksik: true, eksikler: ['A>B'] }, error: null };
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
