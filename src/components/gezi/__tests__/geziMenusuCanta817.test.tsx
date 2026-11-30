// #817 KK7 (kanvas r40 `Canta_v21_Ver` 7): gezi ⋯ menüsü v7p çekmecesi; "Çanta" yanında boşta ortak eşya sayısı rozette
// (sayı `useUstlenilmediSayisi` önbelleğinden), 0'da rozet yok.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';

import { GeziMenusu } from '@/components/gezi/GeziMenusu';
import { ortakSayiAnahtari } from '@/features/canta/sorgular';
import type { Seyahat } from '@/lib/tipler';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), dismissTo: jest.fn() } }));

const SEYAHAT = { id: 't1', name: 'Kazdağları hafta sonu', city_label: 'Kazdağları', tz: 'Europe/Istanbul', start_date: null, end_date: null } as unknown as Seyahat;

const ciz = (sayi: number) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(ortakSayiAnahtari('t1'), sayi);
  render(
    <QueryClientProvider client={qc}>
      <GeziMenusu acik onKapat={() => undefined} seyahat={SEYAHAT} gunler={[]} duraklar={[]} sahip uyeSayisi={4} onHata={() => undefined} />
    </QueryClientProvider>,
  );
};

describe('#817 KK7 GeziMenusu', () => {
  it('v7p çekmecesi (başlık header rolünde); boşta 2 eşya: "Çanta" + rozet 2, okunuşu "Çanta, 2 eşya boşta"', () => {
    ciz(2);
    expect(screen.getByRole('header', { name: 'Kazdağları hafta sonu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Çanta, 2 eşya boşta' })).toBeTruthy();
    expect(screen.getByText('2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/üstlenilmedi/)).toBeNull();
  });

  it('boşta eşya yoksa rozet yok', () => {
    ciz(0);
    expect(screen.getByText('Çanta')).toBeTruthy();
    expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole('button', { name: /eşya boşta/ })).toBeNull();
  });
});
