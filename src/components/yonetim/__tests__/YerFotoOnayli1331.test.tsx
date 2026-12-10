import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { onayliKopyaYolu } from '@/features/yonetim/yerFotoSorgulari';

import { YerFotoAdaylari } from '../il/YerFotoAdaylari';

// #1331 KK1–KK4: onaylı fotoğrafı gör ve kaldır, aday dosyalarının temizliği, daraltılabilir bölümler, küçükler.
const URL1 = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bolu/0123456789abcdef01234567.webp';
const mockRemove = jest.fn(async (..._: unknown[]) => ({ error: null }));
const mockCopy = jest.fn(async (..._: unknown[]) => ({ error: null }));
const mockRpc = jest.fn(async (ad: string, ..._: unknown[]) => ({ data: (ad === 'yer_foto_kaldir' ? URL1 : {}) as unknown, error: null as unknown }));
let mockAdaylar: unknown[] = [];
let mockOnaylilar: unknown[] = [];
let mockBekle = false;
let mockPaylasilan: string[] = [];
let mockAdayHata = false;

jest.mock('@/lib/supabase', () => {
  const zincir = (sonuc: () => unknown) => {
    const z: Record<string, unknown> = {};
    let paylasim = false;
    for (const k of ['select', 'eq', 'not', 'order', 'in']) z[k] = () => z;
    // Paylaşılan dosya sorgusu (`neq('oneri_id', …)`): başka yerde kullanılan yollar.
    z.neq = () => ((paylasim = true), z);
    z.then = (ok: (v: unknown) => unknown) =>
      mockBekle ? new Promise(() => {}) : Promise.resolve(paylasim ? { data: mockPaylasilan.map((yol) => ({ yol })), error: null } : sonuc()).then(ok);
    return z;
  };
  return {
    supabase: {
      from: (tablo: string) => ({
        ...zincir(() =>
          tablo !== 'il_oneriler' && mockAdayHata ? { data: null, error: new Error('ağ') } : { data: tablo === 'il_oneriler' ? mockOnaylilar : mockAdaylar, error: null },
        ),
        update: () => zincir(() => ({ data: null, error: null })),
      }),
      rpc: (...a: [string, ...unknown[]]) => mockRpc(...a),
      storage: {
        from: (kova: string) => ({
          copy: (...a: unknown[]) => mockCopy(kova, ...a),
          remove: (...a: unknown[]) => mockRemove(kova, ...a),
          createSignedUrls: async (yollar: string[]) => ({ data: yollar.map((p) => ({ path: p, signedUrl: `https://imza/${p}` })), error: null }),
        }),
      },
    },
  };
});

const aday = (id: string, oneri: string, ad: string, sira: number) => ({
  id,
  oneri_id: oneri,
  sira: 1,
  yol: `yer/bolu/${id.padEnd(24, '0')}.webp`,
  kaynak: 'commons' as const,
  sayfa_url: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
  lisans: 'CC0',
  yazar: `Yazar ${id}`,
  atif: `Foto: Yazar ${id} · CC0`,
  created_at: '2026-12-10T10:00:00Z',
  il_oneriler: { ad, sira },
});
const onayli = { id: 'o1', ad: 'Abant Gölü', sira: 1, foto_url: URL1, foto_atif: { yazar: 'Ayşe Y.', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:G.jpg' } };

const ciz = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <YerFotoAdaylari il="bolu" />
    </QueryClientProvider>,
  );

describe('#1331 BO onaylı yer fotoğrafları', () => {
  afterEach(() => {
    mockAdayHata = false;
    mockPaylasilan = [];
    mockBekle = false;
  });

  it('KK4: veri gelene kadar "Yükleniyor…"', () => {
    mockBekle = true;
    ciz();
    expect(screen.getByText('Yükleniyor…')).toBeTruthy();
    mockBekle = false;
  });

  it('KK1: "Onaylı fotoğraflar" kapalı başlar; açılınca önizleme, atıf ve tek düğme Kaldır', async () => {
    mockAdaylar = [aday('b', 'o2', 'Yedigöller', 2)];
    mockOnaylilar = [onayli];
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    // Adaylı bölüm açık başlar; onaylı bölüm kapalı.
    expect(screen.getByRole('button', { name: 'Fotoğraf adayı olan yerler · 1' }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId('onerilen-kapak')).toBeTruthy();
    expect(screen.queryByTestId('onayli-foto')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    expect(screen.getByTestId('onayli-foto')).toBeTruthy();
    expect(screen.getByText('ONAYLI FOTOĞRAF')).toBeTruthy();
    expect(screen.getByLabelText('Abant Gölü için onaylı fotoğraf: Foto: Ayşe Y. · CC BY-SA 4.0')).toBeTruthy();
    expect(screen.getAllByText('Kaynak sayfası')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' })).toBeTruthy();
    // Bölüm başlığı düzey 2, yer adları düzey 3 (KK4).
    expect(screen.getAllByText('1. Abant Gölü')[0].props['aria-level']).toBe(3);
    // Adaylı bölüm kapatılınca kartı gizlenir.
    fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf adayı olan yerler · 1' }));
    expect(screen.queryByTestId('onerilen-kapak')).toBeNull();
  });

  it('KK2: Kaldır onay sorar; yer_foto_kaldir çağrılır ve herkese açık kopya silinir', async () => {
    mockAdaylar = [];
    mockOnaylilar = [onayli];
    const onay = jest.fn(() => true);
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = onay;
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' }));
    });
    expect(onay).toHaveBeenCalledWith('Abant Gölü için onaylı fotoğraf kaldırılsın mı? Dosya silinir ve bu fotoğraf bir daha önerilmez; yer sonraki aramada yeni aday alabilir.');
    expect(mockRpc).toHaveBeenCalledWith('yer_foto_kaldir', { p_oneri_id: 'o1' });
    expect(mockRemove).toHaveBeenCalledWith('icerik', ['kapak/oneri/yer/bolu/0123456789abcdef01234567.webp']);
  });

  it('KK2: onay verilmezse hiçbir şey olmaz', async () => {
    mockAdaylar = [];
    mockOnaylilar = [onayli];
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = () => false;
    mockRpc.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' }));
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('KK3 + KK4: Onayla bağlamlı adla; onaydan sonra yerin aday dosyaları özel kovadan silinir', async () => {
    mockAdaylar = [aday('a1', 'o1', 'Abant Gölü', 1), { ...aday('a2', 'o1', 'Abant Gölü', 1), sira: 2 }];
    mockOnaylilar = [];
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByText('1. Abant Gölü')).toBeTruthy());
    expect(screen.getByText("Adaylar Wikimedia Commons'tan, lisansı ticari kullanıma açık. Onaylanan fotoğraf atfıyla birlikte bu yere kaydedilir. Reddedilen dosyalar bir daha önerilmez. Yeni aday aramak için Rehber'e ya da masaya yaz.")).toBeTruthy();
    fireEvent(screen.getByLabelText('Abant Gölü için önerilen fotoğraf: Foto: Yazar a1 · CC0'), 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü için bu fotoğrafı onayla' }));
    });
    expect(mockRpc).toHaveBeenCalledWith('yer_foto_onayla', expect.objectContaining({ p_id: 'a1' }));
    expect(mockRemove).toHaveBeenCalledWith('kapak-aday', [`yer/bolu/${'a1'.padEnd(24, '0')}.webp`, `yer/bolu/${'a2'.padEnd(24, '0')}.webp`]);
  });

  it('KK3: Hepsini reddet sonrası aday dosyaları silinir; çoklu adayda çoğul metin', async () => {
    mockAdaylar = [aday('a1', 'o1', 'Abant Gölü', 1), { ...aday('a2', 'o1', 'Abant Gölü', 1), sira: 2 }];
    mockOnaylilar = [];
    const onay = jest.fn(() => true);
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = onay;
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByText('1. Abant Gölü')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: adayların hepsini reddet' }));
    });
    expect(onay).toHaveBeenCalledWith('Abant Gölü için 2 adayın hepsi reddedilsin mi?');
    expect(mockRemove).toHaveBeenCalledWith('kapak-aday', [`yer/bolu/${'a1'.padEnd(24, '0')}.webp`, `yer/bolu/${'a2'.padEnd(24, '0')}.webp`]);
  });

  it('KK3: aynı dosya başka bir yerde bekliyorsa ya da onaylıysa silinmez', async () => {
    mockAdaylar = [aday('a1', 'o1', 'Abant Gölü', 1), { ...aday('a2', 'o1', 'Abant Gölü', 1), sira: 2 }];
    mockOnaylilar = [];
    mockPaylasilan = [`yer/bolu/${'a2'.padEnd(24, '0')}.webp`];
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = () => true;
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByText('1. Abant Gölü')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: adayların hepsini reddet' }));
    });
    expect(mockRemove).toHaveBeenCalledWith('kapak-aday', [`yer/bolu/${'a1'.padEnd(24, '0')}.webp`]);
    mockPaylasilan = [];
  });

  it('KK2: kopya başka yerde onaylıysa (RPC null döner) dosya silinmez', async () => {
    mockAdaylar = [];
    mockOnaylilar = [onayli];
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = () => true;
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' }));
    });
    expect(mockRpc).toHaveBeenCalledWith('yer_foto_kaldir', { p_oneri_id: 'o1' });
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('#1337: kopya silinemezse hata bölümde kalır (kart düşse de); Yeniden dene yalnız kova silmesini tekrarlar', async () => {
    mockAdaylar = [];
    mockOnaylilar = [onayli];
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = () => true;
    // RPC başarılı: yer artık fotoğrafsız (yenilemede kart düşer); kova silmesi düşer.
    mockRpc.mockClear();
    mockRpc.mockImplementationOnce(async () => {
      mockOnaylilar = [];
      return { data: URL1, error: null };
    });
    mockRemove.mockClear();
    mockRemove.mockResolvedValueOnce({ error: new Error('503') as unknown as null });
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' }));
    });
    // Yenileme sonrası kart ve bölüm gitti, hata satırı duruyor.
    await waitFor(() => expect(screen.queryByTestId('onayli-foto')).toBeNull());
    expect(screen.getByText('Abant Gölü: Fotoğraf yerden kaldırıldı ama dosya silinemedi.')).toBeTruthy();
    expect(screen.queryByText('İşlem yapılamadı. Yeniden dene.')).toBeNull();
    // İkinci deneme de düşerse satır kalır.
    mockRemove.mockResolvedValueOnce({ error: new Error('503') as unknown as null });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: dosyayı silmeyi yeniden dene' }));
    });
    expect(screen.getByTestId('yer-foto-kopya-hatasi')).toBeTruthy();
    // Başarılı deneme satırı kaldırır; RPC yeniden çağrılmaz, aynı yol silinir.
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: dosyayı silmeyi yeniden dene' }));
    });
    expect(screen.queryByTestId('yer-foto-kopya-hatasi')).toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRemove).toHaveBeenCalledTimes(3);
    expect(mockRemove).toHaveBeenLastCalledWith('icerik', ['kapak/oneri/yer/bolu/0123456789abcdef01234567.webp']);
  });

  it('#1337: RPC düşerse hata kartta kalır, bölüm hatası çıkmaz', async () => {
    mockAdaylar = [];
    mockOnaylilar = [onayli];
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = () => true;
    mockRpc.mockResolvedValueOnce({ data: null, error: new Error('42501') });
    mockRemove.mockClear();
    ciz();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Abant Gölü: onaylı fotoğrafı kaldır' }));
    });
    expect(screen.getByText('İşlem yapılamadı. Yeniden dene.')).toBeTruthy();
    expect(screen.queryByTestId('yer-foto-kopya-hatasi')).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('#1337: aday sorgusu düşerse onaylı bölüm yine görünür; hata bölüm başına', async () => {
    mockAdayHata = true;
    mockOnaylilar = [onayli];
    ciz();
    await waitFor(() => expect(screen.getByText('Fotoğraf adayları yüklenemedi. Sayfayı yenile.')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Onaylı fotoğraflar · 1' })).toBeTruthy();
  });

  it('onaylı kopya yolu yalnız yer fotoğrafı deseninden', () => {
    expect(onayliKopyaYolu(URL1)).toBe('kapak/oneri/yer/bolu/0123456789abcdef01234567.webp');
    expect(onayliKopyaYolu('https://x.supabase.co/storage/v1/object/public/icerik/geziler/a.webp')).toBeNull();
  });
});
