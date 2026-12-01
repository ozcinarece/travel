// #869 KK10: gezi sayfasındaki çanta girişi — "Çanta · N/M hazır · K eşya üstlenilmedi ›", dokununca çanta ekranı.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { CantaMaddesi } from '@/features/canta/canta';

import { CantaGirisi } from '../CantaGirisi';

const mockVeri: { cantam: CantaMaddesi[]; ortak: CantaMaddesi[] } = { cantam: [], ortak: [] };
const mockPush = jest.fn();
jest.mock('@/features/canta/sorgular', () => ({
  useCantam: () => ({ data: mockVeri.cantam }),
  useOrtak: () => ({ data: mockVeri.ortak }),
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
// Giriş satırı SeyahatV7'de; haritası yerel modül ister.
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

const madde = (id: string, o: Partial<CantaMaddesi> = {}): CantaMaddesi => ({
  id,
  trip_id: 't1',
  kapsam: 'kisisel',
  sahip_id: 'ben',
  ad: id,
  kategori: 'elektronik',
  kategori_id: null,
  cantada: false,
  getiren_id: null,
  esya_id: null,
  created_at: '2026-11-30T10:00:00Z',
  ...o,
});

describe('#869 KK10 çanta girişi', () => {
  it('"Çanta" ve "N/M hazır · K eşya üstlenilmedi" (ortakta getirdiklerim hazır sayısında); dokununca çanta ekranı', () => {
    mockVeri.cantam = [madde('a', { cantada: true }), madde('b')];
    mockVeri.ortak = [madde('o1', { kapsam: 'ortak', sahip_id: null }), madde('o2', { kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', cantada: true })];
    render(<CantaGirisi seyahatId="t1" />);
    expect(screen.getByText('Çanta')).toBeTruthy();
    expect(screen.getByText('2/3 hazır · 1 eşya üstlenilmedi')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Çanta, 2/3 hazır · 1 eşya üstlenilmedi' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/canta', params: { id: 't1' } });
  });

  it('çanta ve ortak liste boşken yalnız "Çanta ›"', () => {
    mockVeri.cantam = [];
    mockVeri.ortak = [];
    render(<CantaGirisi seyahatId="t1" />);
    expect(screen.getByRole('button', { name: 'Çanta' })).toBeTruthy();
    expect(screen.queryByText(/hazır/)).toBeNull();
  });
});
