import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { IlAda } from '@/components/yonetim/il/IlAda';
import { adaDosyasiHatasi, adaDosyaYolu, type IlAdasi } from '@/features/yonetim/adaSorgulari';

// #1574 B6 (kanvas `BO_v53_3B`): 3B ada sekmesi. Sayfalar `public/ada/{il}.html` (#1562) ya da B6b'den beri `ada` kovası.
jest.mock('@/components/yonetim/il/IlAdaSayfasi', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    IlAdaSayfasi: ({ adres, html, baslik }: { adres?: string; html?: string; baslik: string }) => (
      <Text testID="ada-sayfasi" accessibilityLabel={baslik}>
        {html !== undefined ? `html:${html}` : adres}
      </Text>
    ),
  };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockSecilecek: { ad: string; boyut: number; veri: Blob }[] = [];
jest.mock('@/components/yonetim/il/AdaDosyaSec', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AdaDosyaSec: ({ baslik, onSec }: { baslik: string; onSec: (d: unknown) => void }) => (
      <Pressable accessibilityRole="button" onPress={() => onSec(mockSecilecek[0])}>
        <Text>{baslik}</Text>
      </Pressable>
    ),
  };
});

let mockKayit: IlAdasi | null = null;
const mockTaslakYukle = jest.fn(async (..._: unknown[]) => 'x');
const mockYayinla = jest.fn(async (..._: unknown[]) => {});
jest.mock('@/features/yonetim/adaSorgulari', () => {
  const gercek = jest.requireActual<typeof import('@/features/yonetim/adaSorgulari')>('@/features/yonetim/adaSorgulari');
  return {
    ...gercek,
    useIlAdasi: () => ({ data: mockKayit }),
    useAdaMetni: (yol: string | null) => ({ data: yol ? `<p>${yol}</p>` : undefined, isError: false }),
    adaTaslakYukle: (...a: unknown[]) => mockTaslakYukle(...a),
    adaYayinla: (...a: unknown[]) => mockYayinla(...a),
  };
});

const ciz = (ilAdi: string, slug: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IlAda ilAdi={ilAdi} slug={slug} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mockKayit = null;
  mockSecilecek.length = 0;
  mockTaslakYukle.mockClear();
  mockYayinla.mockClear();
});

describe('#1574 B6 BO › İl çalışma alanı › 3B ada', () => {
  it('adası olmayan ilde yer tutucu, bütün durumlar Yok / Kapalı, yükleme düğmesi var', () => {
    ciz('Bitlis', 'bitlis');
    expect(screen.getByText('Bitlis adası henüz yok')).toBeTruthy();
    expect(screen.queryByTestId('ada-sayfasi')).toBeNull();
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('DURUM')).toBeTruthy();
    expect(d.getAllByText('Yok')).toHaveLength(3);
    expect(d.getByText('Kapalı')).toBeTruthy();
    const e = within(screen.getByTestId('il-ada-ekle'));
    expect(e.getByText('Ada sayfası yükle (.html)')).toBeTruthy();
    expect(e.queryByText('Taslağı yayınla')).toBeNull();
    expect(e.getByText(/Google verisi yok/)).toBeTruthy();
    expect(screen.getByText(/gerçek yükseklik verisi/)).toBeTruthy();
  });

  it('repoda adası olan ilde (Bolu) sayfanın kendisi açılır; durum Var / Açık', () => {
    ciz('Bolu', 'bolu');
    expect(screen.queryByText('Bolu adası henüz yok')).toBeNull();
    expect(screen.getByTestId('ada-sayfasi').props.children).toBe('/ada/bolu.html');
    expect(screen.getByLabelText('Bolu 3B ada sayfası')).toBeTruthy();
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('Var')).toBeTruthy();
    expect(d.getByText('Açık')).toBeTruthy();
    expect(d.getAllByText('Sayfada')).toHaveLength(2);
  });
});

describe('#1574 B6b BO › 3B ada › kovaya yükleme (#1599 B)', () => {
  it('taslak varsa önizleme taslağın metni (srcdoc); durum Taslak, uygulamada Kapalı; Yayınla görünür', async () => {
    mockKayit = { il_slug: 'bitlis', taslak_yol: 'bitlis/abc123.html', taslak_boyut: 10, taslak_at: 'x', yayin_yol: null, yayinlandi_at: null, onceki_yol: null };
    ciz('Bitlis', 'bitlis');
    expect(screen.getByTestId('ada-sayfasi').props.children).toBe('html:<p>bitlis/abc123.html</p>');
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('Taslak')).toBeTruthy();
    expect(d.getByText('Kapalı')).toBeTruthy();
    expect(screen.getByText(/Yayınlayınca eski sayfanın yerine geçer/)).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Taslağı yayınla')));
    expect(mockYayinla).toHaveBeenCalledWith('bitlis');
  });

  it('yayındaki ada: durum Yayında, önizleme yayındaki dosya; uygulama kovayı okuyana dek (#1599, Geliştirici 1) Kapalı', () => {
    mockKayit = { il_slug: 'bitlis', taslak_yol: null, taslak_boyut: null, taslak_at: null, yayin_yol: 'bitlis/yay999.html', yayinlandi_at: 'x', onceki_yol: null };
    ciz('Bitlis', 'bitlis');
    expect(screen.getByTestId('ada-sayfasi').props.children).toBe('html:<p>bitlis/yay999.html</p>');
    const d = within(screen.getByTestId('il-ada-durum'));
    expect(d.getByText('Yayında')).toBeTruthy();
    expect(d.getByText('Kapalı')).toBeTruthy();
    expect(screen.queryByText('Taslağı yayınla')).toBeNull();
  });

  it('kurala uymayan dosya yüklenmez ve nedeni yazılır; uyan dosya taslak olarak yüklenir', async () => {
    ciz('Bitlis', 'bitlis');
    const veri = new Blob(['<p>ada</p>']);
    mockSecilecek[0] = { ad: 'ada.js', boyut: 10, veri };
    await act(async () => fireEvent.press(screen.getByText('Ada sayfası yükle (.html)')));
    expect(screen.getByText('Yalnız .html dosyası yüklenebilir.')).toBeTruthy();
    mockSecilecek[0] = { ad: 'ada.html', boyut: 11 * 1024 * 1024, veri };
    await act(async () => fireEvent.press(screen.getByText('Ada sayfası yükle (.html)')));
    expect(screen.getByText("Dosya 10 MB'tan büyük.")).toBeTruthy();
    expect(mockTaslakYukle).not.toHaveBeenCalled();
    mockSecilecek[0] = { ad: 'Bitlis.HTML', boyut: 10, veri };
    await act(async () => fireEvent.press(screen.getByText('Ada sayfası yükle (.html)')));
    expect(mockTaslakYukle).toHaveBeenCalledWith('bitlis', veri, 10);
    expect(screen.queryByText("Dosya 10 MB'tan büyük.")).toBeNull();
  });
});

describe('#1574 B6b adaSorgulari yardımcıları', () => {
  it('dosya kuralı: .html, boş değil, en çok 10 MB', () => {
    expect(adaDosyasiHatasi('a.html', 1)).toBeNull();
    expect(adaDosyasiHatasi('a.htm', 10 * 1024 * 1024)).toBeNull();
    expect(adaDosyasiHatasi('a.txt', 1)).toBe('uzanti');
    expect(adaDosyasiHatasi('a.html', 0)).toBe('bos');
    expect(adaDosyasiHatasi('a.html', 10 * 1024 * 1024 + 1)).toBe('boyut');
  });

  it("dosya yolu DB kısıtıyla aynı biçim (`<il>/<6–40 küçük harf/rakam>.html`)", () => {
    expect(adaDosyaYolu('bitlis', '0F8FAD5B-D9CB-469F-A165-70867728950E')).toBe('bitlis/0f8fad5bd9cb469fa16570867728950e.html');
    expect(adaDosyaYolu('bitlis')).toMatch(/^bitlis\/[a-z0-9]{6,40}\.html$/);
    expect(adaDosyaYolu('bitlis')).not.toBe(adaDosyaYolu('bitlis'));
  });
});
