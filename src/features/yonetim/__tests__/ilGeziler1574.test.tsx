import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { IlGeziler } from '@/components/yonetim/il/IlGeziler';
import { geziSirasi, ortalamaGunMetni, yerAdlari, type IlGeziOzeti, type IlGezisi } from '@/features/yonetim/ilGeziler';

const mockPush = jest.fn();
const mockOlustur = jest.fn(async (..._: unknown[]) => 'yeni-gezi');

jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/components/ui/Foto', () => ({ Foto: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { email: 'yonetici@example.com', user_metadata: { full_name: 'Ece Ö' } } } }) }));
jest.mock('@/features/yonetim/geziSorgulari', () => ({
  GEZI_LISTESI: ['yonetim', 'geziler'],
  geziOlustur: (...a: unknown[]) => mockOlustur(...a),
}));

const gezi = (id: string, baslik: string, yayin: boolean, updated_at: string, ek: Partial<IlGezisi> = {}): IlGezisi => ({
  id,
  baslik,
  gun_sayisi: 1,
  mekan_sayisi: 6,
  yayin,
  kapak_url: null,
  ozet: null,
  updated_at,
  ...ek,
});
const geziler = [
  gezi('g2', 'Ahlat ve Süphan', false, '2026-12-20T10:00:00Z', { ozet: 'kümbetler, Aygır Gölü' }),
  gezi('g1', "Bitlis'te üç gün", true, '2026-12-01T10:00:00Z', { gun_sayisi: 3, mekan_sayisi: 14 }),
];
const ozet: IlGeziOzeti = {
  gun: 90,
  kurulan: 38,
  ortalama_gun: 2.6,
  en_cok_eklenen: [
    { id: 'y1', ad: 'Nemrut Krater Gölü', kisi: 12 },
    { id: 'y2', ad: 'Ahlat Mezarlığı', kisi: 9 },
  ],
  bosluk: [{ id: 'y9', ad: 'Hizan köyleri', kisi: 4 }],
};

const ciz = (p: Partial<Parameters<typeof IlGeziler>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IlGeziler ilAdi="Bitlis" sehirId="s1" geziler={geziler} ozet={ozet} ozetHata={false} {...p} />
    </QueryClientProvider>,
  );

describe('#1574 B5 saf kurallar', () => {
  it('yayındakiler önce, sonra son düzenlenen', () => {
    expect(geziSirasi(geziler).map((g) => g.id)).toEqual(['g1', 'g2']);
  });
  it('ortalama gün Türkçe ondalık; yoksa tire', () => {
    expect(ortalamaGunMetni(2.6)).toBe('2,6');
    expect(ortalamaGunMetni(3)).toBe('3');
    expect(ortalamaGunMetni(null)).toBe('—');
  });
  it('yer adları " · " ile', () => {
    expect(yerAdlari(ozet.en_cok_eklenen)).toBe('Nemrut Krater Gölü · Ahlat Mezarlığı');
  });
});

describe('#1574 B5 BO › İl çalışma alanı › Geziler', () => {
  it('ilin hazır gezileri: başlık, gün · durak · özet, durum rozeti; yayındaki üstte', () => {
    ciz();
    expect(screen.getByText('BİTLİS GEZİLERİ')).toBeTruthy();
    const ilk = within(screen.getByTestId('il-gezi-g1'));
    expect(ilk.getByText("Bitlis'te üç gün")).toBeTruthy();
    expect(ilk.getByText('3 gün · 14 durak')).toBeTruthy();
    expect(ilk.getByText('Yayında')).toBeTruthy();
    const ikinci = within(screen.getByTestId('il-gezi-g2'));
    expect(ikinci.getByText('1 gün · 6 durak · kümbetler, Aygır Gölü')).toBeTruthy();
    expect(ikinci.getByText('Taslak')).toBeTruthy();
  });

  it('Düzenle gezi editörünü açar', () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: 'Ahlat ve Süphan: düzenle' }));
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=g2&sekme=yazi');
  });

  it('+ Yeni gezi üç yolu açar; Boş başla ilin şehrinde taslak açıp editöre gider, diğer ikisi kapalı', async () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    expect(screen.getByRole('button', { name: /Sorularla oluştur/ }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Örnek plandan/ }).props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Boş başla/ }));
    });
    expect(mockOlustur).toHaveBeenCalledWith('s1', 'Ece');
    expect(mockPush).toHaveBeenCalledWith('/yonetim/geziler?id=yeni-gezi&sekme=yazi');
  });

  it('gezi açılamazsa hata görünür, editöre gidilmez', async () => {
    mockOlustur.mockRejectedValueOnce(new Error('ağ'));
    mockPush.mockClear();
    ciz();
    fireEvent.press(screen.getByRole('button', { name: '+ Yeni gezi' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Boş başla/ }));
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('şehir kaydı yoksa yeni gezi kapalı ve neden yazılı', () => {
    ciz({ sehirId: null, geziler: [] });
    expect(screen.getByRole('button', { name: '+ Yeni gezi' }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText("Bu ilin şehir kaydı yok. Gezi açmak için önce Şehirler'den ili ekle.")).toBeTruthy();
  });

  it('toplu özet: yalnız sayılar ve yer adları; boşluk kutusu', () => {
    ciz();
    const o = within(screen.getByTestId('il-gezi-ozeti'));
    expect(o.getByText('KULLANICILARIN KURDUĞU GEZİLER · SON 90 GÜN')).toBeTruthy();
    expect(o.getByText('38')).toBeTruthy();
    expect(o.getByText('2,6')).toBeTruthy();
    expect(o.getByText('Nemrut Krater Gölü · Ahlat Mezarlığı')).toBeTruthy();
    expect(within(screen.getByTestId('il-gezi-bosluk')).getByText('Hizan köyleri')).toBeTruthy();
  });

  it('boşluk yoksa kutu çıkmaz; özet yüklenemezse yazar', () => {
    ciz({ ozet: { ...ozet, bosluk: [], en_cok_eklenen: [] } });
    expect(screen.queryByTestId('il-gezi-bosluk')).toBeNull();
    expect(screen.queryByText('EN ÇOK EKLENEN YERLER')).toBeNull();
    ciz({ ozet: undefined, ozetHata: true });
    expect(screen.getByText('Özet yüklenemedi.')).toBeTruthy();
  });

  it('3\'ten az kişide sayı yerine "3\'ten az", ortalama tire', () => {
    ciz({ ozet: { ...ozet, kurulan: null, ortalama_gun: null, bosluk: [], en_cok_eklenen: [] } });
    const o = within(screen.getByTestId('il-gezi-ozeti'));
    expect(o.getByText("3'ten az")).toBeTruthy();
    expect(o.getByText('—')).toBeTruthy();
  });
});
