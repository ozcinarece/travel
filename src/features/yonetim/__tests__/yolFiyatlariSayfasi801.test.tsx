import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react-native';

import YolFiyatlariSayfasi from '@/app/(yonetim)/yonetim/(panel)/ayarlar/yol-fiyatlari';

const mockYeniden = jest.fn();
let mockIstatistik: { data?: Map<string, unknown>; isError: boolean; isFetching?: boolean; refetch: () => void } = { isError: true, refetch: mockYeniden };

jest.mock('@/components/yonetim/Kabuk', () => {
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    Aciklama: ({ children }: { children?: React.ReactNode }) => <Text>{children}</Text>,
  };
});
jest.mock('@/features/yonetim/yolFiyatSorgulari', () => ({
  YOL_AYARLARI: ['a'],
  YOL_CIFTLERI: ['c'],
  useYolAyarlari: () => ({ data: null, isError: false }),
  useYolCiftleri: () => ({
    data: [
      {
        id: 'c1',
        ad_a: 'Eskişehir',
        ad_b: 'İstanbul',
        kopru_otoyol_kurus: null,
        guncellendi: '2026-11-29',
        ...Object.fromEntries(['tren', 'otobus', 'ucak'].flatMap((t) => [[`${t}_min_kurus`, null], [`${t}_max_kurus`, null], [`${t}_dakika`, null], [`${t}_alt`, null]])),
      },
    ],
    isError: false,
  }),
  useYolCiftIstatistikleri: () => mockIstatistik,
  yolAyarlariKaydet: jest.fn(),
  yolCiftiEkle: jest.fn(),
  yolCiftiKaydet: jest.fn(),
  yolCiftiSil: jest.fn(),
}));

const sar = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

// #801 KK1: sayılar alınamazsa çift kartındaki satır kaybolmaz; Genel bakış kalıbıyla not + "Yeniden dene".
describe('#801 KK1 Yol fiyatları hata hali', () => {
  it('istatistik hatasında "Kesinleşen: alınamadı" ve Yeniden dene', () => {
    mockIstatistik = { isError: true, isFetching: false, refetch: mockYeniden };
    const { getByText } = render(sar(<YolFiyatlariSayfasi />));
    expect(getByText('Kesinleşen: alınamadı')).toBeTruthy();
    fireEvent.press(getByText('Yeniden dene'));
    expect(mockYeniden).toHaveBeenCalled();
  });

  it('yüklenirken satır çıkmaz; veri gelince 1–2 kesinleşmede N görünür', () => {
    mockIstatistik = { isError: false, refetch: mockYeniden };
    const { queryByText, rerender } = render(sar(<YolFiyatlariSayfasi />));
    expect(queryByText(/Kesinleşen/)).toBeNull();
    mockIstatistik = { isError: false, refetch: mockYeniden, data: new Map([['c1', { yol_cifti_id: 'c1', kesinlesen: 2, ortanca_gercek_kurus: null, ortanca_sapma_yuzde: null }]]) };
    rerender(sar(<YolFiyatlariSayfasi />));
    expect(queryByText('Kesinleşen 2 · —')).toBeTruthy();
  });
});
