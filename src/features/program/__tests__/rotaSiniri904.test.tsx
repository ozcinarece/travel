// #904 inceleme 1: route-legs 429 (günlük sınır) dönerse bacaklar kuş uçuşuna gerilemez — walk_cache (≤ 30 gün) okunur.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { sahte, sahteSifirla } from '@/testYardim/sahteSupabase';

import { useRotaBacaklari, type MatrisNoktasi } from '../sorgular';

jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
const B: MatrisNoktasi = { key: 'B', lat: 40.735, lng: 31.61 };
const satir = { trip_id: '00000000-0000-0000-0000-000000000001', from_key: 'A', to_key: 'B', seconds: 900, meters: 1100, mode: 'WALK', polyline: 'abc', drive_seconds: null, drive_meters: null, drive_polyline: null };

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => useRotaBacaklari(satir.trip_id, [{ from: A, to: B }], false, true), { wrapper: sarmal });
}

describe('#904: route-legs 429 → walk_cache', () => {
  it('günlük sınırda yeniden denenmez; önbellekteki gerçek yol döner', async () => {
    sahteSifirla({ walk_cache: [satir] });
    const h = ciz();
    await waitFor(() => expect(h.result.current.rotalar['A>B']?.polyline).toBe('abc'));
    expect(h.result.current.hata).toBe(true);
    expect(h.result.current.yukleniyor).toBe(false);
    // 429 bir kez istendi (yeniden deneme yok), ardından walk_cache okundu.
    expect(sahte.invoke).toEqual(['route-legs']);
    expect(sahte.tablo).toContain('walk_cache');
  });

  it('önbellek de boşsa rota yok (çizgi kuş uçuşu, KK3 notu ekranda)', async () => {
    sahteSifirla({ walk_cache: [] });
    const h = ciz();
    await waitFor(() => expect(sahte.tablo).toContain('walk_cache'));
    expect(h.result.current.rotalar).toEqual({});
    expect(h.result.current.hata).toBe(true);
  });
});
