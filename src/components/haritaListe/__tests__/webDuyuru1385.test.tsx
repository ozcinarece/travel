// #1385 KK4: `useWebCanliBolge` (#1376 KK5) — unmount'ta bekleyen yazma zamanlayıcısı temizlenir; `sil` yalnız kendi duyurusunu
// (bölgedeki ya da yazılmayı bekleyen metni) siler, başka kaynağın duyurusuna dokunmaz. Görsel yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useWebCanliBolge, YENIDEN_YAZMA_MS } from '../webDuyuru';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#1385 KK4: web canlı bölgesi', () => {
  it('unmount olunca yazılmayı bekleyen duyurunun zamanlayıcısı kalmaz', () => {
    const r = renderHook(() => useWebCanliBolge());
    act(() => r.result.current[1]('Açılıyor'));
    expect(jest.getTimerCount()).toBe(1);
    r.unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('`sil` başka metinle çağrılınca bölgedeki duyuru kalır; kendi metniyle çağrılınca bölge boşalır', () => {
    const r = renderHook(() => useWebCanliBolge());
    const [, duyur, sil] = r.result.current;
    act(() => duyur('Merkez 1 eklenemedi.'));
    act(() => jest.advanceTimersByTime(YENIDEN_YAZMA_MS));
    expect(r.result.current[0]).toBe('Merkez 1 eklenemedi.');
    act(() => sil('Açılıyor'));
    expect(r.result.current[0]).toBe('Merkez 1 eklenemedi.');
    act(() => sil('Merkez 1 eklenemedi.'));
    expect(r.result.current[0]).toBe('');
  });

  it('`sil` başka metinle çağrılınca yazılmayı bekleyen duyuru da iptal olmaz', () => {
    const r = renderHook(() => useWebCanliBolge());
    const [, duyur, sil] = r.result.current;
    act(() => duyur('Açılıyor'));
    act(() => sil('Merkez 1 eklenemedi.'));
    act(() => jest.advanceTimersByTime(YENIDEN_YAZMA_MS));
    expect(r.result.current[0]).toBe('Açılıyor');
  });
});
