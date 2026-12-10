import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { yereGoreTopla } from '@/features/yonetim/yerFotoSorgulari';

import { YerFotoAdaylari } from '../il/YerFotoAdaylari';

const mockCopy = jest.fn(async (..._: unknown[]) => ({ error: null as null | { message: string } }));
const mockRemove = jest.fn(async (..._: unknown[]) => ({ error: null }));
const mockRpc = jest.fn(async (..._: unknown[]) => ({ data: {} as unknown, error: null as unknown }));
const mockUpdate = jest.fn((..._: unknown[]) => ({}));
const mockEq = jest.fn((..._: unknown[]) => ({}));

const satir = (id: string, oneri: string, ad: string, sira: number, aday: number) => ({
  id,
  oneri_id: oneri,
  sira: aday,
  yol: `yer/bolu/${id.padEnd(24, '0')}.webp`,
  kaynak: 'commons' as const,
  sayfa_url: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
  lisans: 'CC BY-SA 4.0',
  yazar: `Yazar ${id}`,
  atif: `Foto: Yazar ${id} · CC BY-SA 4.0`,
  created_at: '2026-12-10T10:00:00Z',
  il_oneriler: { ad, sira },
});
const mockSatirlar = [satir('b', 'o2', 'Yedigöller', 2, 1), satir('a2', 'o1', 'Abant Gölü', 1, 2), satir('a1', 'o1', 'Abant Gölü', 1, 1)];

jest.mock('@/lib/supabase', () => {
  const zincir = (sonuc: unknown) => {
    const z: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'not', 'order', 'in', 'neq']) z[k] = (...a: unknown[]) => (k === 'eq' && mockEq(...a), z);
    z.then = (ok: (v: unknown) => unknown) => Promise.resolve(sonuc).then(ok);
    return z;
  };
  return {
    supabase: {
      from: (tablo: string) => ({
        ...zincir({ data: tablo === 'il_oneriler' ? [] : mockSatirlar, error: null }),
        update: (...a: unknown[]) => (mockUpdate(...a), zincir({ data: null, error: null })),
      }),
      rpc: (...a: unknown[]) => mockRpc(...a),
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

const ciz = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <YerFotoAdaylari il="bolu" />
    </QueryClientProvider>,
  );

describe('#1318 KK3 BO fotoğraf adayları', () => {
  it('yerler listedeki sırayla, adaylar hattın sırasıyla toplanır', () => {
    const t = yereGoreTopla(mockSatirlar);
    expect(t.map((y) => y.ad)).toEqual(['Abant Gölü', 'Yedigöller']);
    expect(t[0].adaylar.map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  it('her yer için kart: lisans ve yazar görünür; Onayla kopyalar ve yer_foto_onayla çağırır', async () => {
    ciz();
    await waitFor(() => expect(screen.getByText('Fotoğraf adayı olan yerler · 2 ▾')).toBeTruthy());
    expect(screen.getByText('1. Abant Gölü')).toBeTruthy();
    expect(screen.getByText('2. Yedigöller')).toBeTruthy();
    expect(screen.getAllByText('ÖNERİLEN FOTOĞRAF')).toHaveLength(2);
    expect(screen.getByText(/Foto: Yazar a1/)).toBeTruthy();
    const onizleme = screen.getByLabelText('Abant Gölü için önerilen fotoğraf: Foto: Yazar a1 · CC BY-SA 4.0');
    fireEvent(onizleme, 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Onayla' })[0]);
    });
    expect(mockCopy).toHaveBeenCalledWith('kapak-aday', mockSatirlar[2].yol, `kapak/oneri/${mockSatirlar[2].yol}`, { destinationBucket: 'icerik' });
    expect(mockRpc).toHaveBeenCalledWith('yer_foto_onayla', { p_id: 'a1', p_foto_url: expect.stringMatching(/\/storage\/v1\/object\/public\/icerik\/kapak\/oneri\/yer\/bolu\/a10+\.webp$/) });
  });

  it('onay yazılamazsa yeni kopya geri alınır', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: new Error('x') });
    ciz();
    await waitFor(() => expect(screen.getByText('1. Abant Gölü')).toBeTruthy());
    fireEvent(screen.getByLabelText('Abant Gölü için önerilen fotoğraf: Foto: Yazar a1 · CC BY-SA 4.0'), 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Onayla' })[0]);
    });
    expect(mockRemove).toHaveBeenCalledWith('icerik', [`kapak/oneri/${mockSatirlar[2].yol}`]);
    expect(screen.getByText('İşlem yapılamadı. Yeniden dene.')).toBeTruthy();
  });

  it('Hepsini reddet onay sorar; o yerin bekleyenlerini reddeder', async () => {
    const onay = jest.fn(() => true);
    (globalThis as unknown as { window: { confirm: () => boolean } }).window.confirm = onay;
    ciz();
    await waitFor(() => expect(screen.getByText('2. Yedigöller')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Yedigöller: adayların hepsini reddet' }));
    });
    expect(onay).toHaveBeenCalledWith('Yedigöller için adayı reddet?');
    expect(mockUpdate).toHaveBeenCalledWith({ durum: 'reddedildi' });
    expect(mockEq).toHaveBeenCalledWith('oneri_id', 'o2');
    expect(mockEq).toHaveBeenCalledWith('durum', 'bekliyor');
  });
});
