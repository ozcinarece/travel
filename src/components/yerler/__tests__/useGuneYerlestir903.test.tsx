// #903 KK1: Gezilecek yerler ve şehir rehberi (gün bağlamı yok) aynı "Hangi güne koyalım?" bildirimini kullanır.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';

import { t } from '@/i18n';

import { useGuneYerlestir } from '../useGuneYerlestir';

// #1267: Plan kartı süreleri ayrı veri kancasından (kendi sorguları); burada boş.
jest.mock('@/features/plan/useGunSureleri', () => ({ useGunSureleri: () => new Map() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
const mockAta = jest.fn(async (_: unknown) => ({ order_key: 'b' }));
const mockSil = jest.fn(async (_: unknown) => undefined);
const GUNLER = [
  { id: 'g1', index: 1, date: null },
  { id: 'g2', index: 2, date: null },
];
const DURAKLAR = [{ id: 'd1', day_id: 'g1', place_ref: 'm0', order_key: 'a', minutes: 60, skipped: false }];
// #1322: "Güne yerleştir" günün otellerini okur (en ucuz ekleme); burada otel yok.
jest.mock('@/features/konaklama/sorgular', () => ({ ...jest.requireActual<object>('@/features/konaklama/sorgular'), useKonaklamaSatirlari: () => ({ data: [] }) }));
jest.mock('@/features/seyahatler/sorgular', () => ({ ...jest.requireActual<object>('@/features/seyahatler/sorgular'), useSeyahat: () => ({ data: undefined }) }));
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
  it('art arda iki atama aynı günde aynı order_key almaz (ikincisi öncekinin ardından: `sonrasi`)', async () => {
    mockAta.mockClear();
    mockAta.mockResolvedValueOnce({ order_key: 'k1' }).mockResolvedValueOnce({ order_key: 'k2' });
    const { result } = renderHook(() => useGuneYerlestir('t1', jest.fn()));
    for (const ad of ['Bir', 'İki']) {
      act(() => result.current.goster({ place_id: `p-${ad}`, ad, lat: 40.78, lng: 31.6 }));
      const ekran = render(<>{result.current.bildirim(12)}</>);
      fireEvent.press(ekran.getByText(t('guneYerlestir.gun', { n: 2 })));
      ekran.unmount();
    }
    await waitFor(() => expect(mockAta).toHaveBeenCalledTimes(2));
    expect(mockAta.mock.calls[0][0]).toMatchObject({ gunId: 'g2', sonrasi: undefined });
    expect(mockAta.mock.calls[1][0]).toMatchObject({ gunId: 'g2', sonrasi: 'k1' });
  });
  it('atama hata verirse bildirim kapanır, sonra hata metni', async () => {
    mockAta.mockRejectedValueOnce(new Error('ag'));
    const onHata = jest.fn();
    const { result } = renderHook(() => useGuneYerlestir('t1', onHata));
    act(() => result.current.goster({ place_id: 'p1', ad: 'Abant Gölü', lat: 40.78, lng: 31.6 }));
    const ekran = render(<>{result.current.bildirim(12)}</>);
    fireEvent.press(ekran.getByText(t('guneYerlestir.gun', { n: 2 })));
    await waitFor(() => expect(onHata).toHaveBeenCalledWith(t('kesfet.guneEklenemedi')));
    expect(result.current.acik).toBe(false);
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
