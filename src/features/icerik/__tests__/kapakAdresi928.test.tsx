// #928: kapak adresi kuralı istemcide (KK3), şehir kapakları ön planda yeniden doğrulanır (KK4), tek `sehirEslestir` (KK5).
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { sehirEslestir } from '@/features/icerik/sehirEslestir';
import { kapakSehri, useSehirKapaklari, type SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { sehirEslestir as sorgulardanEslestir } from '@/features/icerik/sorgular';
import { kapakAdresiGecerli } from '@/features/yonetim/gezi';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn(), auth: { getSession: jest.fn() } } }));

const DEPO = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/';

describe('#928 KK3 kapak adresi (veritabanı kısıtıyla aynı kural)', () => {
  it('Commons ve Tripmate kovası kabul; Google fotoğrafı ve başka sunucu ret', () => {
    expect(kapakAdresiGecerli('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bolu.jpg/1920px-Bolu.jpg')).toBe(true);
    expect(kapakAdresiGecerli(`${DEPO}geziler/g1/a.webp`)).toBe(true);
    expect(kapakAdresiGecerli('https://lh3.googleusercontent.com/p/AF1QipX')).toBe(false);
    expect(kapakAdresiGecerli('https://maps.googleapis.com/maps/api/place/photo')).toBe(false);
    expect(kapakAdresiGecerli('https://places.googleapis.com/v1/places/x/photos/y/media')).toBe(false);
    expect(kapakAdresiGecerli('https://upload.wikimedia.org/wikipedia/en/a/ab/Poster.jpg')).toBe(false);
    expect(kapakAdresiGecerli(`${DEPO}../avatars/a.jpg`)).toBe(false);
  });
});

describe('#928 KK5 tek sehirEslestir', () => {
  it('sorgular.ts aynı fonksiyonu dışa aktarır; kapakSehri onu kullanır (ad, 25 km, en son aksansız ad)', () => {
    expect(sorgulardanEslestir).toBe(sehirEslestir);
    const bolu: SehirKapagi = { id: 'b', ad: 'Bolu', slug: 'bolu', lat: 40.735, lng: 31.607, kapak_url: 'x', kapak_atif: null };
    const esk: SehirKapagi = { id: 'e', ad: 'Eskişehir', slug: 'eskisehir', lat: 39.776, lng: 30.52, kapak_url: 'y', kapak_atif: null };
    expect(kapakSehri({ ad: 'bolu' }, [bolu, esk])).toBe(bolu);
    expect(kapakSehri({ ad: 'Abant', lat: 40.74, lng: 31.6 }, [bolu, esk])).toBe(bolu);
    expect(kapakSehri({ ad: 'Eskisehir', lat: null, lng: null }, [bolu, esk])).toBe(esk);
    expect(kapakSehri({ ad: 'Van', lat: 38.5, lng: 43.4 }, [bolu, esk])).toBeUndefined();
  });
});

describe('#928 KK4 ön plana gelince yeniden doğrulama', () => {
  it('arka plandan dönünce kapak listesi yeniden istenir; iki ekran tek istek atar', async () => {
    const rpc = supabase.rpc as unknown as jest.Mock<(...a: unknown[]) => Promise<{ data: unknown; error: null }>>;
    rpc.mockResolvedValue({ data: [], error: null });
    let dinleyici: ((d: AppStateStatus) => void)[] = [];
    const ekle = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, f) => {
      dinleyici.push(f as (d: AppStateStatus) => void);
      return { remove: () => (dinleyici = dinleyici.filter((x) => x !== f)) } as ReturnType<typeof AppState.addEventListener>;
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const a = renderHook(() => useSehirKapaklari(), { wrapper: sarmal });
    renderHook(() => useSehirKapaklari(), { wrapper: sarmal });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledTimes(1);

    act(() => dinleyici.forEach((f) => f('background')));
    act(() => dinleyici.forEach((f) => f('active')));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    // Aktifken yeniden 'active' gelmesi istek atmaz.
    act(() => dinleyici.forEach((f) => f('active')));
    expect(rpc).toHaveBeenCalledTimes(2);
    ekle.mockRestore();
  });
});
