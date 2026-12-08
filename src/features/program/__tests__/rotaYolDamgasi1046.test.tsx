// #1046: istemcinin walk_cache yedek okuması 30 günü yolun kendi damgasıyla (`yol_fetched_at`) süzer; matrisin tazelediği
// `fetched_at` yolu taze göstermez.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useRotaBacaklari, type MatrisNoktasi } from '../sorgular';

const mockCagrilar: { ad: string; args: unknown[] }[] = [];

jest.mock('@/lib/supabase', () => {
  const zincir: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_h, ad) {
        if (ad === 'then') return (coz: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(coz);
        return (...args: unknown[]) => {
          mockCagrilar.push({ ad: String(ad), args });
          return zincir;
        };
      },
    },
  );
  return {
    supabase: {
      from: () => zincir,
      functions: { invoke: async () => ({ data: null, error: { message: 'gunluk_sinir', context: { status: 429 } } }) },
    },
  };
});
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
const B: MatrisNoktasi = { key: 'B', lat: 40.735, lng: 31.61 };

describe('#1046: walk_cache yedek okuması', () => {
  it('30 gün sınırı yol_fetched_at ile süzülür, fetched_at ile değil', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    renderHook(() => useRotaBacaklari('00000000-0000-0000-0000-000000000001', [{ from: A, to: B }], false, true), { wrapper: sarmal });
    await waitFor(() => expect(mockCagrilar.some((c) => c.ad === 'gte')).toBe(true));
    const gte = mockCagrilar.filter((c) => c.ad === 'gte').map((c) => c.args[0]);
    expect(gte).toContain('yol_fetched_at');
    expect(gte).not.toContain('fetched_at');
  });
});
