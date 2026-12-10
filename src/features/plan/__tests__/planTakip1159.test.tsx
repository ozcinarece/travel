// #1159 KK1: Plan haritası yalnız "nokta var" ↔ "nokta yok" geçişinde yeniden kurulur; nokta yokken merkez değişince (seçili gün,
// otel, geç gelen şehir konumu) kamera `odak`la gider. KK2: gün detayı listesi gün kartıyla aynı süzgeçten (`gundekiDuraklar`).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import type { HaritaOdagi } from '@/components/harita/tipler';
import { PlanHaritasi } from '@/components/plan/PlanV13';
import { gundekiDuraklar, gundekiDurakSayisi } from '@/features/plan/genelBakis';
import { gunDuraklari } from '@/features/program/useProgram';
import type { Durak, Gun, Mekan } from '@/lib/tipler';

// Harita yalnız kurulurken `merkez`i okur: her kurulum bir kez kaydedilir; her çizimin `odak`ı ayrıca.
const mockKurulum = jest.fn();
const mockOdak = jest.fn();
jest.mock('@/components/harita/HaritaCekirdegi', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    HaritaCekirdegi: (p: { merkez: { lat: number; lng: number }; odak?: unknown }) => {
      useState(() => mockKurulum(p.merkez));
      mockOdak(p.odak);
      return null;
    },
  };
});

const sehir = { lat: 40.73, lng: 31.6 };
const otel = { lat: 40.74, lng: 31.61 };
const yer = { lat: 40.8, lng: 31.7 };
const harita = (merkez: { lat: number; lng: number }, noktalar: { lat: number; lng: number }[], zoom?: number) => (
  <PlanHaritasi boy={190} merkez={merkez} zoom={zoom} pinler={[]} cizgiler={[]} noktalar={noktalar} onPress={() => undefined} />
);
const sonOdak = () => mockOdak.mock.calls.at(-1)?.[0] as HaritaOdagi | undefined;

describe('#1159 KK1 Plan haritası gereksiz yeniden kurulmaz', () => {
  beforeEach(() => {
    mockKurulum.mockClear();
    mockOdak.mockClear();
  });

  it('seçili gün değişince (noktalar başka, dolu kalır) harita yeniden kurulmaz', () => {
    const ekran = render(harita(yer, [yer]));
    ekran.rerender(harita(otel, [otel, sehir]));
    ekran.rerender(harita(sehir, [sehir]));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
    expect(sonOdak()).toBeUndefined();
  });

  it('nokta yokken merkez değişince (gün, otel, geç gelen şehir konumu) yeniden kurulmaz; kamera yeni merkeze gider', () => {
    const ekran = render(harita(sehir, []));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
    // Kuruluştaki merkez için kamera isteği yok (harita onunla açıldı).
    expect(sonOdak()).toBeUndefined();
    ekran.rerender(harita(otel, [], 14));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
    expect(sonOdak()).toMatchObject({ konum: otel, zoom: 14 });
    const ilk = sonOdak();
    // Aynı merkez yeniden çizilince aynı istek (kamera yeniden oynamaz).
    ekran.rerender(harita({ ...otel }, [], 14));
    expect(sonOdak()).toBe(ilk);
    // İlk merkeze dönüş de kamerayla.
    ekran.rerender(harita(sehir, []));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
    expect(sonOdak()).toMatchObject({ konum: sehir, zoom: 13 });
  });

  it('yalnız "nokta var" ↔ "nokta yok" geçişinde yeniden kurulur', () => {
    const ekran = render(harita(yer, [yer]));
    ekran.rerender(harita(sehir, []));
    expect(mockKurulum).toHaveBeenCalledTimes(2);
    expect(mockKurulum).toHaveBeenLastCalledWith(sehir);
    expect(sonOdak()).toBeUndefined();
    ekran.rerender(harita(yer, [yer]));
    expect(mockKurulum).toHaveBeenCalledTimes(3);
    expect(sonOdak()).toBeUndefined();
  });
});

const durak = (id: string, day_id: string, place_ref: string, order_key: string): Durak => ({ id, day_id, place_ref, order_key, skipped: false }) as Durak;
const mekan = (id: string) => ({ id }) as Mekan;

// Yardımcının birim testi; ekranda kart ve detayın aynı sayıyı verdiği #1355 KK3 testi `planSekmesi.test.tsx`'te.
describe('#1159 KK2 gün kartı ile gün detayı aynı süzgeç', () => {
  it('yeri geziden çıkmış durak gün detayı listesinde de yok; sayı karttakiyle aynı', () => {
    // Durak önbelleği eski: m2 geziden çıktı, durağı listede duruyor.
    const duraklar = [durak('d2', 'g1', 'm2', 'b'), durak('d1', 'g1', 'm1', 'a'), durak('d3', 'g2', 'm3', 'a'), durak('d4', 'g1', 'm3', 'c')];
    const mekanlar = [mekan('m1'), mekan('m3')];
    const gun = { id: 'g1' } as Gun;
    const detay = gunDuraklari(gun, gundekiDuraklar(duraklar, mekanlar, 'g1'));
    expect(detay.map((d) => d.id)).toEqual(['d1', 'd4']);
    expect(detay).toHaveLength(gundekiDurakSayisi(duraklar, mekanlar, 'g1'));
  });
});
