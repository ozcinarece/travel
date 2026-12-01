// #858 KK1: ilk oturum okuması (`getSession`) hata verse de `hazir` true olur ve kişi oturumsuz sayılır; paylaşım ve davet
// linki (ve açılış) sonsuz yüklemede kalmaz.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { OturumSaglayici, useOturum } from '../oturum';

type Yanit = { data: { session: unknown }; error: unknown };
let mockGetSession: () => Promise<Yanit> = async () => ({ data: { session: null }, error: null });

jest.mock('../supabase', () => ({
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
}));
jest.mock('../kaliciOnbellek', () => ({ kaliciOnbellegiSil: async () => undefined }));

function sarmal() {
  const qc = new QueryClient();
  const Sarmal = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, createElement(OturumSaglayici, null, children));
  return Sarmal;
}

describe('#858 KK1 oturum okunamazsa da hazır olur', () => {
  beforeEach(() => {
    mockGetSession = async () => ({ data: { session: null }, error: null });
  });

  it('getSession reddedilirse hazir true, oturum yok', async () => {
    mockGetSession = () => Promise.reject(new Error('bozuk kayıt'));
    const h = renderHook(() => useOturum(), { wrapper: sarmal() });
    await waitFor(() => expect(h.result.current.hazir).toBe(true));
    expect(h.result.current.session).toBeNull();
    expect(h.result.current.hesapli).toBe(false);
    h.unmount();
  });

  it('getSession `error` döndürürse (oturum null) hazir true, oturum yok', async () => {
    mockGetSession = async () => ({ data: { session: null }, error: new Error('okunamadı') });
    const h = renderHook(() => useOturum(), { wrapper: sarmal() });
    await waitFor(() => expect(h.result.current.hazir).toBe(true));
    expect(h.result.current.hesapli).toBe(false);
    h.unmount();
  });

  it('başarılı okumada oturum gelir ve hazir true olur', async () => {
    const session = { user: { id: 'K-1', is_anonymous: false } };
    mockGetSession = async () => ({ data: { session }, error: null });
    const h = renderHook(() => useOturum(), { wrapper: sarmal() });
    await waitFor(() => expect(h.result.current.hazir).toBe(true));
    expect(h.result.current.session).toBe(session);
    expect(h.result.current.hesapli).toBe(true);
    h.unmount();
  });
});
