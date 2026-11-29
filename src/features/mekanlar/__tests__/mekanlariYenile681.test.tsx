// #681 inceleme 4: taşımadan sonra eski seyahatin mekan listesi, sayfa başka seyahate bakarken de yenilenir.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useMekanlariYenile } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: null }) }));

describe('useMekanlariYenile', () => {
  it("verilen seyahatin ['mekanlar', id] anahtarını yeniler; başkasına dokunmaz", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    qc.setQueryData(['mekanlar', 't1'], []);
    qc.setQueryData(['mekanlar', 't2'], []);
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMekanlariYenile(), { wrapper: sarmal });
    await result.current('t1');
    expect(qc.getQueryState(['mekanlar', 't1'])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(['mekanlar', 't2'])?.isInvalidated).toBe(false);
    qc.clear();
  });
});
