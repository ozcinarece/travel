// #1155: places, stops ve days silmesi Realtime'da süzgeçsiz dinlenir (olay yalnız `id` taşır, `trip_id` süzgeci eşleşemez).
// Kimlik bu seyahatin önbelleğindeyse ilgili sorgular yenilenir; başka gezinin silmesi hiçbir sorguyu yenilemez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor, type RenderHookResult } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useDuraklar } from '@/features/gunler/sorgular';
import { gundekiDurakSayisi, gunKartiOzeti } from '@/features/plan/genelBakis';

import { silinenBuSeyahatte, useMekanlar, useSeyahatCanli } from '../sorgular';

type Olay = { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> };
type Abonelik = { event: string; table: string; filter?: string; dinleyici: (olay: Olay) => void };
const mockAbonelikler: Abonelik[] = [];
// B üyesinin göreceği veritabanı: tablo → satırlar.
const mockDb: Record<string, Record<string, unknown>[]> = {};

jest.mock('@/lib/supabase', () => {
  const kanal = {
    on: (_tur: string, s: { event: string; table: string; filter?: string }, dinleyici: (olay: Olay) => void) => {
      mockAbonelikler.push({ event: s.event, table: s.table, filter: s.filter, dinleyici });
      return kanal;
    },
    subscribe: () => kanal,
  };
  const sorgu = (tablo: string) => {
    const zincir = { select: () => zincir, eq: () => zincir, order: async () => ({ data: [...(mockDb[tablo] ?? [])], error: null }) };
    return zincir;
  };
  return { supabase: { channel: () => kanal, removeChannel: () => undefined, from: sorgu } };
});
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: jest.fn() }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const ver = (table: string, event: string) => mockAbonelikler.filter((a) => a.table === table && a.event === event);
const sil = (table: string, id: string) => {
  for (const a of ver(table, 'DELETE')) a.dinleyici({ eventType: 'DELETE', new: {}, old: { id } });
};

let qc: QueryClient;
const sar = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const yenilendi = (anahtar: string) => qc.getQueryState([anahtar, 't1'])?.isInvalidated;
let kancalar: RenderHookResult<unknown, unknown>[] = [];

beforeEach(() => {
  mockAbonelikler.length = 0;
  for (const k of Object.keys(mockDb)) delete mockDb[k];
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});
afterEach(() => {
  for (const k of kancalar) k.unmount();
  kancalar = [];
  qc.clear();
});

describe('#1155 KK1–KK2 abonelikler', () => {
  it('places, stops, days: ekleme ve güncelleme süzgeçli, silme süzgeçsiz', () => {
    kancalar.push(renderHook(() => useSeyahatCanli('t1'), { wrapper: sar }));
    for (const t of ['places', 'stops', 'days']) {
      expect(ver(t, 'INSERT').map((a) => a.filter)).toEqual(['trip_id=eq.t1']);
      expect(ver(t, 'UPDATE').map((a) => a.filter)).toEqual(['trip_id=eq.t1']);
      expect(ver(t, 'DELETE').map((a) => a.filter)).toEqual([undefined]);
      expect(ver(t, '*')).toEqual([]);
    }
  });
});

describe('#1155 KK1 silme olayı yalnız önbellekteki kimlikte yeniler', () => {
  beforeEach(() => {
    qc.setQueryData(['mekanlar', 't1'], [{ id: 'm1' }]);
    qc.setQueryData(['duraklar', 't1'], [{ id: 'd1' }]);
    qc.setQueryData(['gunler', 't1'], [{ id: 'g1' }]);
    qc.setQueryData(['sohbet-degisiklikler', 't1'], []);
    kancalar.push(renderHook(() => useSeyahatCanli('t1'), { wrapper: sar }));
  });

  it('başka gezinin yer, durak ve gün silmesi hiçbir sorguyu yenilemez', () => {
    sil('places', 'baska-yer');
    sil('stops', 'baska-durak');
    sil('days', 'baska-gun');
    for (const a of ['mekanlar', 'duraklar', 'gunler', 'sohbet-degisiklikler']) expect(yenilendi(a)).toBe(false);
  });

  it('yer silinince mekanlar ve duraklar yenilenir, günler değil', () => {
    sil('places', 'm1');
    expect(yenilendi('mekanlar')).toBe(true);
    expect(yenilendi('duraklar')).toBe(true);
    expect(yenilendi('gunler')).toBe(false);
  });

  it('gün silinince günler ve duraklar yenilenir, mekanlar değil', () => {
    sil('days', 'g1');
    expect(yenilendi('gunler')).toBe(true);
    expect(yenilendi('duraklar')).toBe(true);
    expect(yenilendi('mekanlar')).toBe(false);
  });

  it('durak silinince duraklar yenilenir', () => {
    sil('stops', 'd1');
    expect(yenilendi('duraklar')).toBe(true);
    expect(yenilendi('mekanlar')).toBe(false);
  });
});

describe('#1155 silinenBuSeyahatte', () => {
  const durum = (data: { id: string }[] | undefined, fetchStatus: 'idle' | 'fetching' = 'idle') =>
    ({ data, fetchStatus }) as Parameters<typeof silinenBuSeyahatte>[0];
  it('önbellek yoksa ya da kimlik gelmediyse hayır', () => {
    expect(silinenBuSeyahatte(undefined, 'm1')).toBe(false);
    expect(silinenBuSeyahatte(durum([{ id: 'm1' }]), undefined)).toBe(false);
  });
  it('liste okunurken gelen silme yeniler (yanıt silinen satırı taşıyabilir)', () => {
    expect(silinenBuSeyahatte(durum([], 'fetching'), 'm1')).toBe(true);
  });
});

describe('#1155 KK3 B üyesinde Plan günü boş gün olur', () => {
  it('A yeri silince B önbelleğindeki gün "Boş gün" olur, "Hepsi atlandı" değil', async () => {
    mockDb.places = [{ id: 'm1' }];
    mockDb.stops = [{ id: 'd1', day_id: 'g1', place_ref: 'm1', skipped: true }];
    kancalar.push(renderHook(() => useSeyahatCanli('t1'), { wrapper: sar }));
    const b = renderHook(() => ({ mekanlar: useMekanlar('t1'), duraklar: useDuraklar('t1') }), { wrapper: sar });
    kancalar.push(b);
    await waitFor(() => expect(b.result.current.duraklar.data).toHaveLength(1));
    const ozet = () => {
      const toplam = gundekiDurakSayisi(b.result.current.duraklar.data ?? [], b.result.current.mekanlar.data ?? [], 'g1');
      return gunKartiOzeti({ id: 'g1', index: 1 }, undefined, toplam);
    };
    expect(ozet().hepsiAtlandi).toBe(true);

    // A yeri siler: durak `on delete cascade` ile gider; B'ye yalnız kimlikler gelir.
    mockDb.places = [];
    mockDb.stops = [];
    sil('places', 'm1');
    sil('stops', 'd1');
    await waitFor(() => expect(b.result.current.duraklar.data).toHaveLength(0));
    await waitFor(() => expect(b.result.current.mekanlar.data).toHaveLength(0));
    expect(ozet().bos).toBe(true);
    expect(ozet().hepsiAtlandi).toBe(false);
  });
});
