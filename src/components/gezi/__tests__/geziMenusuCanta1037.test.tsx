// #1037: gezi ⋯ menüsü açıkken sakin durur (kendi kendine yeniden çizilmez) ve "Çanta" dokunuşu menüyü kapatıp Çanta'yı açar.
// Koşu 6'daki titreme uygulamadan değil, test kullanıcısının seçicisinden geliyordu (arkadaki "Çanta" girişini seçiyordu; bkz.
// e2e/test-kullanicisi/senaryolar.spec.ts "5-canta"). Buradaki testler menünün kendi davranışını sabitler.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Profiler } from 'react';

import { GeziMenusu } from '@/components/gezi/GeziMenusu';
import { ortakSayiAnahtari } from '@/features/canta/sorgular';
import type { Seyahat } from '@/lib/tipler';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() } }));

const SEYAHAT = { id: 't1', name: 'Bolu hafta sonu', city_label: 'Bolu', tz: 'Europe/Istanbul', start_date: null, end_date: null } as unknown as Seyahat;

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(router.push).mockClear();
});
let qc: QueryClient | null = null;
afterEach(() => {
  qc?.clear();
  qc = null;
  jest.useRealTimers();
});

const ciz = (onKapat: () => void, onCommit?: () => void) => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(ortakSayiAnahtari('t1'), 0);
  render(
    <QueryClientProvider client={qc}>
      <Profiler id="menu" onRender={() => onCommit?.()}>
        <GeziMenusu acik onKapat={onKapat} seyahat={SEYAHAT} gunler={[]} duraklar={[]} sahip uyeSayisi={1} onHata={() => undefined} onPaylas={() => undefined} />
      </Profiler>
    </QueryClientProvider>,
  );
};

describe('#1037 GeziMenusu', () => {
  it('açıldıktan sonra kendi kendine yeniden çizilmez (giriş hareketi bitince 5 sn boyunca hiç commit yok)', () => {
    let commit = 0;
    ciz(
      () => undefined,
      () => {
        commit += 1;
      },
    );
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    const oturdu = commit;
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(commit).toBe(oturdu);
    expect(screen.getByRole('button', { name: 'Bavul' })).toBeTruthy();
  });

  it('#1614 "Bavul" dokunuşu önce menüyü kapatır, sonra Bavul sekmesine geçer (tek kez)', () => {
    const sira: string[] = [];
    const onKapat = jest.fn(() => sira.push('kapat'));
    jest.mocked(router.navigate).mockImplementation(() => {
      sira.push('navigate');
    });
    ciz(onKapat);
    fireEvent.press(screen.getByRole('button', { name: 'Bavul' }));
    expect(onKapat).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/bavul', params: { id: 't1' } });
    expect(sira).toEqual(['kapat', 'navigate']);
  });
});
