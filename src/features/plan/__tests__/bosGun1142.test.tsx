// #1142: gezideki tek yer çıkınca Plan "Hepsi atlandı" demez, gün boş gün olur; durak önbelleği de yenilenir; üst harita
// nokta kalmayınca merkezde yeniden kurulur.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { PlanHaritasi } from '@/components/plan/PlanV13';
import { useMekanSil } from '@/features/mekanlar/sorgular';
import { gundekiDurakSayisi, gunKartiOzeti } from '@/features/plan/genelBakis';
import type { Durak, Mekan } from '@/lib/tipler';

const mockSilinen: string[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      delete: () => ({
        eq: async (_alan: string, id: string) => {
          mockSilinen.push(id);
          return { error: null };
        },
      }),
    }),
  },
}));
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: jest.fn() }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

// Harita yalnız kurulurken `merkez`i okur: her kurulum bir kez kaydedilir (anahtar değişince yeniden kurulur).
const mockKurulum = jest.fn();
jest.mock('@/components/harita/HaritaCekirdegi', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    HaritaCekirdegi: (p: { merkez: { lat: number; lng: number } }) => {
      useState(() => mockKurulum(p.merkez));
      return null;
    },
  };
});

const durak = (id: string, day_id: string, place_ref: string, skipped = false): Pick<Durak, 'id' | 'day_id' | 'place_ref' | 'skipped'> => ({ id, day_id, place_ref, skipped });
const mekan = (id: string): Pick<Mekan, 'id'> => ({ id });

describe('#1142 gün kartı: yeri kalmayan durak sayılmaz', () => {
  it('yeri geziden çıkmış tek durağın günü boş gün, "Hepsi atlandı" değil', () => {
    // Durak önbelleği henüz eski (çıkan yerin durağı listede), yerler yenilendi.
    const toplam = gundekiDurakSayisi([durak('d1', 'g1', 'm1')], [], 'g1');
    expect(toplam).toBe(0);
    const o = gunKartiOzeti({ id: 'g1', index: 1 }, undefined, toplam);
    expect(o.bos).toBe(true);
    expect(o.hepsiAtlandi).toBe(false);
  });

  it('yeri gezide olan atlanmış durak hâlâ "Hepsi atlandı"', () => {
    const toplam = gundekiDurakSayisi([durak('d1', 'g1', 'm1', true)], [mekan('m1')], 'g1');
    expect(toplam).toBe(1);
    const o = gunKartiOzeti({ id: 'g1', index: 1 }, undefined, toplam);
    expect(o.bos).toBe(false);
    expect(o.hepsiAtlandi).toBe(true);
  });

  it('yalnız o günün durakları sayılır', () => {
    const duraklar = [durak('d1', 'g1', 'm1'), durak('d2', 'g2', 'm2'), durak('d3', 'g1', 'm3')];
    const mekanlar = [mekan('m1'), mekan('m2'), mekan('m3')];
    expect(gundekiDurakSayisi(duraklar, mekanlar, 'g1')).toBe(2);
    expect(gundekiDurakSayisi(duraklar, mekanlar, 'g2')).toBe(1);
  });
});

describe('#1142 yer silme durak önbelleğini de yeniler', () => {
  let qc: QueryClient;
  const sar = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  beforeEach(() => {
    mockSilinen.length = 0;
    qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
    qc.setQueryData(['mekanlar', 't1'], []);
    qc.setQueryData(['duraklar', 't1'], []);
    qc.setQueryData(['duraklar', 't2'], []);
  });
  afterEach(() => {
    qc.clear();
  });

  it('mekanlar ve duraklar yenilenir; başka gezininki değil', async () => {
    const { result } = renderHook(() => useMekanSil('t1'), { wrapper: sar });
    await act(async () => {
      await result.current.mutateAsync('m1');
    });
    expect(mockSilinen).toEqual(['m1']);
    expect(qc.getQueryState(['mekanlar', 't1'])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(['duraklar', 't1'])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(['duraklar', 't2'])?.isInvalidated).toBe(false);
  });
});

describe('#1142 Plan üst haritası: nokta kalmayınca merkeze döner', () => {
  beforeEach(() => {
    mockKurulum.mockClear();
  });
  const sehir = { lat: 40.73, lng: 31.6 };
  const yer = { lat: 40.8, lng: 31.7 };
  const harita = (noktalar: { lat: number; lng: number }[]) => (
    <PlanHaritasi boy={200} merkez={noktalar[0] ?? sehir} pinler={[]} cizgiler={[]} noktalar={noktalar} onPress={() => undefined} />
  );

  it('son nokta çıkınca harita şehir merkezinde yeniden kurulur', () => {
    const ekran = render(harita([yer]));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
    ekran.rerender(harita([]));
    expect(mockKurulum).toHaveBeenCalledTimes(2);
    expect(mockKurulum).toHaveBeenLastCalledWith(sehir);
  });

  it('noktalar değişip dolu kaldıkça harita yeniden kurulmaz (kadraj çalışır)', () => {
    const ekran = render(harita([yer]));
    ekran.rerender(harita([yer, sehir]));
    expect(mockKurulum).toHaveBeenCalledTimes(1);
  });
});
