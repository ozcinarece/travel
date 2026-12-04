// #1194 KK1 · KK4 · KK5: günün sırası tek RPC ile yazılır; yarıda kalan yazımda sıra eski kalır, başarıda "neden bu gün" satırı görünür.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { gerekceleriKaydet, nedenBuGun, nedenBuGunTemizle, otomatikSirayiIsle } from '@/features/plan/nedenBuGun';
import type { Durak } from '@/lib/tipler';

import { useSiraYaz } from '../sorgular';

type Cevap = { data: unknown; error: unknown };
const mockCagrilar: { ad: string; argumanlar: Record<string, unknown> }[] = [];
const mockCevaplar: Cevap[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (ad: string, argumanlar: Record<string, unknown>) => {
      mockCagrilar.push({ ad, argumanlar });
      return mockCevaplar.shift() ?? { data: null, error: null };
    },
    from: () => {
      throw new Error('durak durak güncelleme yapılmamalı');
    },
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const S = 's1194';
const durak = (id: string, place_ref: string, order_key: string, day_id = 'g2'): Durak => ({
  id,
  trip_id: S,
  day_id,
  place_ref,
  order_key,
  minutes: 60,
  arrived_at: null,
  arrived_by: null,
  completed_at: null,
  completed_by: null,
  auto_completed: false,
  skipped: false,
});
const ilk = (): Durak[] => [durak('d1', 'k', 'a0'), durak('d2', 'x', 'a1'), durak('d3', 'y', 'a0', 'g1')];
const gunun = (qc: QueryClient) => (qc.getQueryData<Durak[]>(['duraklar', S]) ?? []).filter((d) => d.day_id === 'g2');
const sirasi = (qc: QueryClient) =>
  gunun(qc)
    .sort((a, b) => (a.order_key < b.order_key ? -1 : 1))
    .map((d) => d.id);
// program.tsx'teki T7 yazımı: d2 öne, d1 arkaya.
const yeniSira = [
  { id: 'd2', order_key: 'b0' },
  { id: 'd1', order_key: 'b1' },
];

function kur() {
  // gcTime sonsuz: süpürme zamanlayıcısı jest'i açık tutmasın.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  qc.setQueryData<Durak[]>(['duraklar', S], ilk());
  // "Planı kur": k kapalılık yüzünden 2. güne alındı (#1071).
  gerekceleriKaydet(
    S,
    { gunler: [{ gunId: 'g2', index: 2, mekanlar: [{ id: 'k', lat: 0, lng: 0, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 }], gerekceler: new Map([['k', { tur: 'kapali', gunIndex: 2, yakinlar: [] }]]) },
    ilk(),
  );
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useSiraYaz(S), { wrapper: sarmal });
  /** Yazım + TanStack bildirimi (setTimeout 0) act içinde biter; hata (varsa) döner. */
  const yaz = async (yazilinca: () => void) => {
    let hata: unknown = null;
    await act(async () => {
      await result.current.mutateAsync({ gunId: 'g2', sira: yeniSira, yazilinca }).catch((e: unknown) => {
        hata = e;
      });
      await new Promise((r) => setTimeout(r, 0));
    });
    return hata;
  };
  const once = gunun(qc);
  const yazilinca = jest.fn(() => {
    const yeni = new Map(yeniSira.map((u) => [u.id, u.order_key]));
    otomatikSirayiIsle(S, 'g2', once, once.map((d) => ({ place_ref: d.place_ref, order_key: yeni.get(d.id) ?? d.order_key })));
  });
  return { qc, yaz: () => yaz(yazilinca), yazilinca };
}

beforeEach(() => {
  mockCagrilar.length = 0;
  mockCevaplar.length = 0;
  nedenBuGunTemizle();
});

describe('#1194: useSiraYaz', () => {
  it('KK1: tek RPC çağrısı (durak durak güncelleme yok)', async () => {
    const { yaz } = kur();
    expect(await yaz()).toBeNull();
    expect(mockCagrilar).toEqual([{ ad: 'durak_sirasi_yaz', argumanlar: { p_gun: 'g2', p_sira: yeniSira } }]);
  });

  it('KK4 · KK5: yazım yarıda kalırsa sıra eski kalır, satır görünür; sonraki deneme yazar', async () => {
    const { qc, yaz, yazilinca } = kur();
    mockCevaplar.push({ data: null, error: { code: 'P0002', message: 'durak sırası yazılamadı (1 / 2)' } });
    expect(await yaz()).toEqual({ code: 'P0002', message: 'durak sırası yazılamadı (1 / 2)' });
    expect(yazilinca).not.toHaveBeenCalled();
    expect(sirasi(qc)).toEqual(['d1', 'd2']);
    expect(qc.getQueryData<Durak[]>(['duraklar', S])).toEqual(ilk());
    expect(nedenBuGun(S, 'k', 'g2', gunun(qc))).not.toBeNull();

    // Sonraki değişiklik yeniden dener (KK4: `sonYazilan` yalnız başarıda dolar — kanca yeniden yazmayı engellemez).
    expect(await yaz()).toBeNull();
    expect(mockCagrilar).toHaveLength(2);
    expect(sirasi(qc)).toEqual(['d2', 'd1']);
  });

  it('KK5: başarılı yazımdan sonra sıra yeni, "neden bu gün" satırı görünür; öbür gün değişmez', async () => {
    const { qc, yaz, yazilinca } = kur();
    expect(await yaz()).toBeNull();
    expect(yazilinca).toHaveBeenCalledTimes(1);
    expect(sirasi(qc)).toEqual(['d2', 'd1']);
    expect(nedenBuGun(S, 'k', 'g2', gunun(qc))).not.toBeNull();
    expect(qc.getQueryData<Durak[]>(['duraklar', S])?.find((d) => d.id === 'd3')?.order_key).toBe('a0');
  });
});
