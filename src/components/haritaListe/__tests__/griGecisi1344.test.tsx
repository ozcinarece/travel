// #1344 (#1332 takibi): gri kip açıkken sonradan gelen gri pinler de solarak gelir (KK1; hareketi azaltta anında); çıkışta solan gri
// pinlerin adı gizli, yeni yerleşimin adlarına binmez (KK2). Yer adları ve kimlikleri uydurmadır (Google cevabı değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { v40Capasi } from '@/components/harita/geo';
import type { HaritaPini } from '@/components/harita/tipler';
import { GRI_SOLMA_ADIM, GRI_SOLMA_MS, useGriGecisi } from '@/components/haritaListe/griGecisi';
import type { DigerYer } from '@/features/yerler/api';
import { v40DigerPinleri, v40Yerlesim } from '@/features/yerler/haritaV40';

const mockAzalt = { deger: false };
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: () => mockAzalt.deger }));

const G = (id: string, lat: number): DigerYer => ({ place_id: id, ad: `Deneme ${id}`, lat, lng: 31.21, primary_type: 'museum' });
/** Gri pinler yerleşimden geçmiş haliyle (yakın ölçekte adlı `google`). */
const griler = (...yerler: DigerYer[]) => v40Yerlesim({ pinler: v40DigerPinleri(yerler, true), olcek: 6400, uzak: false });
const oneri: HaritaPini = { id: 'o:p1', tur: 'v40', v40Bicim: 'nokta', konum: { lat: 40.4, lng: 31.2 }, renk: '#000' };
type P = { acik: boolean; y: readonly HaritaPini[] };
const kur = (ilk: P) => renderHook(({ acik, y }: P) => useGriGecisi(acik, y), { initialProps: ilk });
const adim = () => act(() => jest.advanceTimersByTime(GRI_SOLMA_MS / GRI_SOLMA_ADIM));

beforeEach(() => {
  jest.useFakeTimers();
  mockAzalt.deger = false;
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#1344 KK1 kip açıkken gelen gri pinler solarak gelir', () => {
  it('"Yakındaki diğer yerler" sonradan gelince: yeni gri pinler 0\'dan solar, öneri pinine dokunulmaz; toplam 150 ms', () => {
    const { result, rerender } = kur({ acik: false, y: [oneri] });
    rerender({ acik: true, y: [oneri] });
    for (let i = 0; i < GRI_SOLMA_ADIM; i++) adim();
    // Veri gelir (kip değişmedi).
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47), G('g2', 40.49))] });
    const opak = (id: string) => result.current.pinler.find((p) => p.id === id)?.opaklik;
    expect([opak('d:g1'), opak('d:g2')]).toEqual([0, 0]);
    expect(result.current.pinler.find((p) => p.id === 'o:p1')).toBe(oneri);
    const adimlar: (number | undefined)[] = [];
    for (let i = 0; i < GRI_SOLMA_ADIM; i++) {
      adim();
      adimlar.push(opak('d:g1'));
    }
    expect(adimlar).toEqual([0.333, 0.667, undefined]);
    expect(GRI_SOLMA_MS).toBe(150);
  });

  it('başka bölge seçilince yalnız yeni gelen gri pin solar; zaten görünene dokunulmaz', () => {
    const ilk = griler(G('g1', 40.47));
    const { result, rerender } = kur({ acik: true, y: [oneri, ...ilk] });
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47), G('g3', 40.5))] });
    expect(result.current.pinler.find((p) => p.id === 'd:g3')?.opaklik).toBe(0);
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBeUndefined();
    for (let i = 0; i < GRI_SOLMA_ADIM; i++) adim();
    expect(result.current.pinler.find((p) => p.id === 'd:g3')?.opaklik).toBeUndefined();
  });

  it('aynı gri pinlerin yeniden yerleşimi (kaydırma, ad ↔ nokta) solma başlatmaz', () => {
    const { result, rerender } = kur({ acik: true, y: [oneri, ...griler(G('g1', 40.47))] });
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47))] });
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBeUndefined();
  });

  it('kip açılışının solması sürerken gelen gri pin o solmayla birlikte solar (yeniden 0\'a dönmez)', () => {
    const { result, rerender } = kur({ acik: false, y: [oneri] });
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47))] });
    adim();
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47), G('g2', 40.49))] });
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBe(0.333);
    expect(result.current.pinler.find((p) => p.id === 'd:g2')?.opaklik).toBe(0.333);
  });

  it('hareketi azalt açıkken kip açıkken gelen gri pinler anında', () => {
    mockAzalt.deger = true;
    const { result, rerender } = kur({ acik: true, y: [oneri] });
    rerender({ acik: true, y: [oneri, ...griler(G('g1', 40.47))] });
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBeUndefined();
  });
});

describe('#1344 KK2 çıkışta solan gri pinlerin adı gizli', () => {
  it('solan gri pin adsız (yeni yerleşimin adlarına binmez); daire yerinde kalır (çapa dairenin merkezi)', () => {
    const g = griler(G('g1', 40.47));
    expect(g[0].v40Bicim).toBe('google');
    expect(g[0].ad).toBeTruthy();
    const { result, rerender } = kur({ acik: true, y: [oneri, ...g] });
    rerender({ acik: false, y: [oneri] });
    const solan = result.current.pinler.find((p) => p.id === 'd:g1');
    expect(solan?.opaklik).toBe(0.667);
    expect(solan?.ad).toBeUndefined();
    expect(solan?.adSolda).toBeUndefined();
    expect(solan?.v40Bicim).toBe('google');
    expect(solan?.konum).toEqual(g[0].konum);
    // Adsız çapa (0,5 · 0,5) adlı pinin çapasıyla aynı ekran noktası: dairenin merkezi.
    expect(v40Capasi(solan!, true)).toEqual({ x: 0.5, y: 0.5 });
    for (let i = 0; i < GRI_SOLMA_ADIM; i++) adim();
    expect(result.current.pinler).toEqual([oneri]);
  });
});
