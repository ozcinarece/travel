import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import AnaSayfaDuzeniSayfasi from '@/app/(yonetim)/yonetim/(panel)/ana-sayfa';
import type { TaslakBolum } from '@/features/yonetim/anaSayfa';

const mockYayinla = jest.fn(async () => undefined);
const mockBanner: TaslakBolum = { id: 'b1', tur: 'banner', baslik: 'Kış', sira: 1, acik: true, kaynak: 'elle', icerik: {}, baslangic_at: null, bitis_at: null };

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/yonetim/Kabuk', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({ eylemler, children }: { eylemler?: React.ReactNode; children?: React.ReactNode }) => (
      <View>
        {eylemler}
        {children}
      </View>
    ),
  };
});
jest.mock('@/components/yonetim/anaSayfa/AnaSayfaOnizleme', () => ({ AnaSayfaOnizleme: () => null, ANA_SAYFA_TELEFON: { genislik: 390, yukseklik: 844 } }));
jest.mock('@/components/yonetim/anaSayfa/KarsilamaGorselleri', () => ({ KarsilamaGorselleri: () => null }));
jest.mock('@/features/yonetim/anaSayfaSorgulari', () => ({
  useTaslakBolumler: () => ({ data: [mockBanner] }),
  useSonYayin: () => ({ data: null }),
  useYayindakiAkis: () => ({ data: [] }),
  useBolumIslemleri: () => ({ yayinla: mockYayinla, guncelle: jest.fn(async () => undefined), ekle: jest.fn(), sil: jest.fn(), sirala: jest.fn() }),
}));
jest.mock('@/features/yonetim/geziSorgulari', () => ({ useYonetimGezileri: () => ({ data: [], isPending: false }), useYonetimSehirleri: () => ({ data: [] }) }));
jest.mock('@/features/yonetim/yerSorgulari', () => ({ useYonetimYerleri: () => ({ data: [] }) }));

const ADRES = 'GÖRSEL ADRESİ (boşsa hedefin kapağı)';

describe('Ana sayfa düzeni: Yayınla (#439)', () => {
  it('KK-ek1: kaydedilmemiş görselli satır kapalıysa Yayınla onu açar, "Görseli kaldır" görünür', () => {
    const r = render(<AnaSayfaDuzeniSayfasi />);
    fireEvent.press(r.getByRole('button', { name: 'Düzenle' }));
    fireEvent.changeText(r.getByLabelText(ADRES), 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Bursa.jpg');
    fireEvent.press(r.getByRole('button', { name: 'Kapat' }));
    expect(r.queryByRole('button', { name: 'Görseli kaldır' })).toBeNull();
    fireEvent.press(r.getByRole('button', { name: 'Yayınla' }));
    expect(mockYayinla).not.toHaveBeenCalled();
    expect(r.getByRole('button', { name: 'Görseli kaldır' })).toBeTruthy();
    expect(r.getByRole('button', { name: 'Kapat' })).toBeTruthy();
    // KK-ek4: uyarı da ekran okuyucuya duyurulur.
    expect(r.getByRole('alert').props.children).toMatch("'Kış' banner'ının görseli kaydedilmedi.");
  });

  it('KK-ek4: Yayınla hatası alert olarak duyurulur; duyuru bir düğmenin içinde değil', async () => {
    mockYayinla.mockRejectedValueOnce(new Error('ağ'));
    const r = render(<AnaSayfaDuzeniSayfasi />);
    fireEvent.press(r.getByRole('button', { name: 'Yayınla' }));
    await waitFor(() => expect(r.getByRole('alert').props.children).toBe('Yayınlanamadı. Yeniden dene.'));
    expect(r.queryByRole('button', { name: 'Yayınlanamadı. Yeniden dene.' })).toBeNull();
  });
});

describe('Ana sayfa düzeni: Yayınla (#712 Ürün)', () => {
  it("aynı uyarı ikinci Yayınla'da yeniden kurulur; liste satıra ve hataya kaydırılır", () => {
    const { ScrollView } = jest.requireActual<typeof import('react-native')>('react-native');
    const kaydir = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    const r = render(<AnaSayfaDuzeniSayfasi />);
    fireEvent.press(r.getByRole('button', { name: 'Düzenle' }));
    fireEvent.changeText(r.getByLabelText(ADRES), 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Bursa.jpg');
    fireEvent.press(r.getByRole('button', { name: 'Yayınla' }));
    const ilk = r.getByRole('alert');
    fireEvent.press(r.getByRole('button', { name: 'Yayınla' }));
    expect(() => ilk.props).toThrow();
    expect(r.getByRole('alert').props.children).toMatch("'Kış' banner'ının görseli kaydedilmedi.");
    expect(kaydir).toHaveBeenLastCalledWith({ y: 0, animated: true });
    kaydir.mockRestore();
  });
});
