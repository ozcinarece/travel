import { describe, expect, it, jest } from '@jest/globals';
import { render, screen, within } from '@testing-library/react-native';

import { IlAda } from '@/components/yonetim/il/IlAda';

// #1574 B6 (kanvas `BO_v53_3B`): 3B ada sekmesi. Ada sayfaları `public/ada/{il}.html` (#1562); ağ isteği ve Google verisi yok.
jest.mock('@/components/yonetim/il/IlAdaSayfasi', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    IlAdaSayfasi: ({ adres, baslik }: { adres: string; baslik: string }) => (
      <Text testID="ada-sayfasi" accessibilityLabel={baslik}>
        {adres}
      </Text>
    ),
  };
});

describe('#1574 B6 BO › İl çalışma alanı › 3B ada', () => {
  it('adası olmayan ilde yer tutucu ve bütün durumlar Yok / Kapalı', () => {
    render(<IlAda ilAdi="Bitlis" slug="bitlis" />);
    expect(screen.getByText('Bitlis adası henüz yok')).toBeTruthy();
    expect(screen.queryByTestId('ada-sayfasi')).toBeNull();
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('DURUM')).toBeTruthy();
    expect(d.getAllByText('Yok')).toHaveLength(3);
    expect(d.getByText('Kapalı')).toBeTruthy();
    const e = within(screen.getByTestId('il-ada-ekle'));
    expect(e.getByText(/public\/ada\/bitlis\.html/)).toBeTruthy();
    expect(e.getByText(/Google verisi yok/)).toBeTruthy();
    expect(screen.getByText(/gerçek yükseklik verisi/)).toBeTruthy();
  });

  it('adası olan ilde (Bolu) sayfanın kendisi açılır; durum Var / Açık', () => {
    render(<IlAda ilAdi="Bolu" slug="bolu" />);
    expect(screen.queryByText('Bolu adası henüz yok')).toBeNull();
    // BO web'de: göreli yol, il adlı başlık.
    expect(screen.getByTestId('ada-sayfasi').props.children).toBe('/ada/bolu.html');
    expect(screen.getByLabelText('Bolu 3B ada sayfası')).toBeTruthy();
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('Var')).toBeTruthy();
    expect(d.getByText('Açık')).toBeTruthy();
    expect(d.getAllByText('Sayfada')).toHaveLength(2);
  });
});
