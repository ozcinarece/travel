// #667 KK2 (Ürün incelemesi madde 2): "Davetiyeyi gönder" basılınca bekleyen davetiye kartı yazımı beklemeden sunucuya gider
// ve paylaşım sayfası ancak yazım bitince (ya da kısa süre sınırı dolunca) açılır. Önizleme tarayıcısı (WhatsApp) görseli
// ilk açılışta çekip önbelleğe aldığı için kart linkten önce sunucuda olmalı; hata ya da zaman aşımında paylaşım yine açılır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';

import { davetiPaylas, useDavetPaylas } from '@/features/davet/paylas';
import { KART_YAZMA_BEKLEMESI_MS, PAYLASIM_ONCESI_YAZMA_SINIRI_MS, useDavetiyeKartiniYaz } from '@/features/davet/sorgular';

const sira: string[] = [];
let mockRpcCevabi: () => Promise<{ error: unknown }> = async () => ({ error: null });
const mockRpc = jest.fn((ad: string) => {
  sira.push(`rpc:${ad}`);
  return mockRpcCevabi().then((c) => {
    sira.push(`rpc-bitti:${ad}`);
    return c;
  });
});
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (ad: string) => mockRpc(ad) } }));
// #1378: davet girişi `olayYaz`'ı `icerik/olay.ts`'ten alır.
jest.mock('@/features/icerik/olay', () => ({ olayYaz: () => undefined }));
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
// Profil onayı daha önce verildi: "Davetiyeyi gönder" doğrudan paylaşıma gider.
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async () => '1', setItem: async () => undefined, removeItem: async () => undefined } }));

const gunler = [{ index: 1, durak: 4, saat: 5, oran: 0.625, hepsi_atlandi: false }];
const seyahat = (id: string) => ({ id, invite_token: 'abc123', name: 'İzmir Kaçamağı', city_label: 'İzmir' });

describe('#667 KK2 paylaşımdan önce kart yazımı', () => {
  let paylasim: jest.SpiedFunction<typeof Share.share>;
  beforeEach(() => {
    jest.useFakeTimers();
    mockRpc.mockClear();
    sira.length = 0;
    mockRpcCevabi = async () => ({ error: null });
    paylasim = jest.spyOn(Share, 'share').mockImplementation(async () => {
      sira.push('paylasim');
      return { action: Share.sharedAction };
    });
  });
  afterEach(() => {
    paylasim.mockRestore();
    jest.useRealTimers();
  });

  it('"Davetiyeyi gönder" bekleyen yazımı hemen gönderir; paylaşım yazım bittikten sonra açılır', async () => {
    renderHook(() => useDavetiyeKartiniYaz('P1', gunler, true));
    // Bekleme dolmadan (kullanıcı ekran açılır açılmaz basıyor).
    await act(async () => {
      jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS / 5);
    });
    expect(mockRpc).not.toHaveBeenCalled();
    let sonuc: string | undefined;
    await act(async () => {
      sonuc = await davetiPaylas(seyahat('P1'));
    });
    expect(sonuc).toBe('paylasildi');
    expect(sira).toEqual(['rpc:davetiye_karti_yaz', 'rpc-bitti:davetiye_karti_yaz', 'paylasim']);
    // Bekleme sonradan dolunca ikinci kez yazılmaz.
    await act(async () => {
      jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS * 2);
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it('yazım zaten yoldaysa paylaşım onu bekler (ikinci istek yok)', async () => {
    let bitir: (c: { error: unknown }) => void = () => undefined;
    mockRpcCevabi = () => new Promise((coz) => (bitir = coz));
    renderHook(() => useDavetiyeKartiniYaz('P2', gunler, true));
    await act(async () => {
      jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS);
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    let bitti = false;
    let p: Promise<unknown> = Promise.resolve();
    await act(async () => {
      p = davetiPaylas(seyahat('P2')).then(() => (bitti = true));
    });
    expect(paylasim).not.toHaveBeenCalled();
    await act(async () => {
      bitir({ error: null });
      await p;
    });
    expect(bitti).toBe(true);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(sira).toEqual(['rpc:davetiye_karti_yaz', 'rpc-bitti:davetiye_karti_yaz', 'paylasim']);
  });

  it('yazım takılırsa paylaşım süre sınırında yine açılır', async () => {
    mockRpcCevabi = () => new Promise(() => undefined);
    renderHook(() => useDavetiyeKartiniYaz('P3', gunler, true));
    let p: Promise<string> = Promise.resolve('');
    await act(async () => {
      p = davetiPaylas(seyahat('P3'));
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(paylasim).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(PAYLASIM_ONCESI_YAZMA_SINIRI_MS);
    });
    await act(async () => {
      expect(await p).toBe('paylasildi');
    });
    expect(paylasim).toHaveBeenCalledTimes(1);
  });

  it('yazım hata verirse paylaşım yine açılır; bekleyen yazım yoksa doğrudan açılır', async () => {
    mockRpcCevabi = async () => {
      throw new Error('ağ');
    };
    renderHook(() => useDavetiyeKartiniYaz('P4', gunler, true));
    await act(async () => {
      expect(await davetiPaylas(seyahat('P4'))).toBe('paylasildi');
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(paylasim).toHaveBeenCalledTimes(1);
    // Kart yazımı hiç bağlanmamış bir seyahat (başka ekrandan paylaşım): istek yok, paylaşım açılır.
    await act(async () => {
      expect(await davetiPaylas(seyahat('P5'))).toBe('paylasildi');
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(paylasim).toHaveBeenCalledTimes(2);
  });

  it('yazım beklenirken ikinci dokunuş ikinci paylaşım sayfası açmaz', async () => {
    let bitir: (c: { error: unknown }) => void = () => undefined;
    mockRpcCevabi = () => new Promise((coz) => (bitir = coz));
    renderHook(() => useDavetiyeKartiniYaz('P6', gunler, true));
    const { result } = renderHook(() => useDavetPaylas(seyahat('P6')));
    let ilk: Promise<unknown> = Promise.resolve();
    await act(async () => {
      ilk = result.current.paylas();
      await result.current.paylas();
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(paylasim).not.toHaveBeenCalled();
    await act(async () => {
      bitir({ error: null });
      await ilk;
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(paylasim).toHaveBeenCalledTimes(1);
  });

  describe('web', () => {
    const nav = globalThis.navigator as unknown as Record<string, unknown>;
    const eski = { os: Platform.OS, share: nav.share, clipboard: nav.clipboard };
    const yaz = jest.fn(async (_: string) => undefined);
    const paylas = jest.fn(async (_: unknown): Promise<void> => undefined);
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
      nav.share = paylas;
      nav.clipboard = { writeText: yaz };
      yaz.mockClear();
      paylas.mockReset();
    });
    afterEach(() => {
      Object.defineProperty(Platform, 'OS', { value: eski.os, configurable: true });
      nav.share = eski.share;
      nav.clipboard = eski.clipboard;
    });

    it('bekleme sınırı web\'de kısa (dokunuşun kullanıcı etkinliği düşmesin)', () => {
      jest.isolateModules(() => {
        // Modül yeniden yüklenince react-native de yenisi: web, sorgular yüklenmeden önce o örnekte kurulur.
        Object.defineProperty(jest.requireActual<typeof import('react-native')>('react-native').Platform, 'OS', { value: 'web', configurable: true });
        const { PAYLASIM_ONCESI_YAZMA_SINIRI_MS: web } = jest.requireActual<typeof import('@/features/davet/sorgular')>('@/features/davet/sorgular');
        expect(web).toBeLessThanOrEqual(300);
      });
    });

    it('tarayıcı paylaşımı reddederse (NotAllowedError) link panoya kopyalanır; kullanıcı kapatırsa vazgeçilir', async () => {
      paylas.mockRejectedValueOnce(Object.assign(new Error('etkinlik yok'), { name: 'NotAllowedError' }));
      await act(async () => {
        expect(await davetiPaylas(seyahat('W1'))).toBe('kopyalandi');
      });
      expect(yaz).toHaveBeenCalledWith(expect.stringContaining('abc123'));
      paylas.mockRejectedValueOnce(Object.assign(new Error('kapattı'), { name: 'AbortError' }));
      await act(async () => {
        expect(await davetiPaylas(seyahat('W1'))).toBe('vazgecildi');
      });
      expect(yaz).toHaveBeenCalledTimes(1);
      await act(async () => {
        expect(await davetiPaylas(seyahat('W1'))).toBe('paylasildi');
      });
    });
  });
});
