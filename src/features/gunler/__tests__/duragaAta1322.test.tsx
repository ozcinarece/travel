// #1322: `useDuragaAta` araya ekleme anahtarı; eldeki liste eskiyse (art arda iki ekleme) az önce verilen anahtar yinelenmez.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Durak, Mekan } from '@/lib/tipler';
import { arasindaAnahtar } from '@/schedule/sira';

import { useDuragaAta } from '../sorgular';

const mockEklenen: { order_key: string }[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: async (satir: { order_key: string }) => {
        mockEklenen.push(satir);
        return { error: null };
      },
    }),
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const kap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const MEKAN = { id: 'm9', default_minutes: 60 } as Mekan;
const durak = (id: string, order_key: string) => ({ id, day_id: 'g1', order_key, skipped: false }) as Durak;

describe('#1322 useDuragaAta ekleIndeksi', () => {
  it('ekleIndeksi 0: ilk durağın önüne', async () => {
    const { result } = renderHook(() => useDuragaAta('t1'), { wrapper: kap });
    const { order_key } = await result.current.mutateAsync({ mekan: MEKAN, gunId: 'g1', mevcut: undefined, gunDuraklari: [durak('d1', 'a'), durak('d2', 'b')], ekleIndeksi: 0 });
    expect(order_key < 'a').toBe(true);
  });
  it('araya verilecek anahtar az önce verilenle (sonrasi) aynıysa sona eklenir', async () => {
    const { result } = renderHook(() => useDuragaAta('t1'), { wrapper: kap });
    const gunDuraklari = [durak('d1', 'a'), durak('d2', 'b')];
    const onceki = arasindaAnahtar(undefined, 'a');
    const { order_key } = await result.current.mutateAsync({ mekan: MEKAN, gunId: 'g1', mevcut: undefined, gunDuraklari, ekleIndeksi: 0, sonrasi: onceki });
    expect(order_key).not.toBe(onceki);
    expect(order_key > 'b').toBe(true);
  });
});
