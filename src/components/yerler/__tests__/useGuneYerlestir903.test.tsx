// #903 KK1: Gezilecek yerler ve şehir rehberi (gün bağlamı yok) aynı "Hangi güne koyalım?" bildirimini kullanır.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';

import { t } from '@/i18n';

import { useGuneYerlestir } from '../useGuneYerlestir';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
const mockAta = jest.fn(async (_: unknown) => ({ order_key: 'b' }));
const mockSil = jest.fn(async (_: unknown) => undefined);
const GUNLER = [
  { id: 'g1', index: 1, date: null },
  { id: 'g2', index: 2, date: null },
];
const DURAKLAR = [{ id: 'd1', day_id: 'g1', place_ref: 'm0', order_key: 'a', minutes: 60, skipped: false }];
jest.mock('@/features/gunler/sorgular', () => ({
  useGunler: () => ({ data: GUNLER }),
  useDuraklar: () => ({ data: DURAKLAR, refetch: async () => ({ data: DURAKLAR }) }),
  useDuragaAta: () => ({ mutateAsync: mockAta }),
}));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: () => ({ data: [{ id: 'm0', place_id: 'p0', lat: 40.73, lng: 31.6 }] }),
  useMekanSil: () => ({ mutateAsync: mockSil }),
}));
jest.mock('@/features/gezi/bugunEkle', () => ({ listedekiMekan: async () => ({ id: 'm1', place_id: 'p1' }) }));

describe('#903 KK1 useGuneYerlestir', () => {
  it('yeni yer: bildirim açılır, uzak yer için boş 2. gün önerilir; dokununca o güne eklenir ve "2. güne eklendi" olur', async () => {
    const { result } = renderHook(() => useGuneYerlestir('t1', jest.fn()));
    act(() => result.current.goster({ place_id: 'p1', ad: 'Abant Gölü', lat: 40.78, lng: 31.6 }));
    expect(result.current.acik).toBe(true);
    const ekran = render(<>{result.current.bildirim(12)}</>);
    expect(ekran.getByText(`${t('guneYerlestir.onerilen')} · ${t('guneYerlestir.bos')}`)).toBeTruthy();
    fireEvent.press(ekran.getByText(t('guneYerlestir.gun', { n: 2 })));
    await waitFor(() => expect(mockAta).toHaveBeenCalledWith(expect.objectContaining({ gunId: 'g2', gunDuraklari: [] })));
    ekran.rerender(<>{result.current.bildirim(12)}</>);
    await waitFor(() => {
      ekran.rerender(<>{result.current.bildirim(12)}</>);
      expect(ekran.getByText(t('guneYerlestir.eklendi', { n: 2 }))).toBeTruthy();
    });
  });
  it('Geri al yeri listeden çıkarır ve bildirimi kapatır', async () => {
    const { result } = renderHook(() => useGuneYerlestir('t1', jest.fn()));
    act(() => result.current.goster({ place_id: 'p1', ad: 'Abant Gölü', lat: 40.78, lng: 31.6 }));
    const ekran = render(<>{result.current.bildirim(12)}</>);
    fireEvent.press(ekran.getByText(t('guneYerlestir.geriAl')));
    await waitFor(() => expect(mockSil).toHaveBeenCalledWith('m1'));
    expect(result.current.acik).toBe(false);
  });
});
