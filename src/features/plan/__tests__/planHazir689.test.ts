// #689 (#688 takibi): "Planın hazır" davetiye kartı küçükleri. KK1 bağlaç tr.json'da, KK3 açılış beklemesi.
// KK2 (çevrimdışıyken X parametreleri temizler) ekran düzeyinde: `planSekmesi.test.tsx` › "#689 KK2".
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import tr from '@/i18n/tr.json';
import { ACILIS_BEKLEME_MS, useAcilisBekle } from '@/features/plan/acilisBekle';
import { bosGunMetni } from '@/features/plan/planHazir';

describe('#689 KK1 boş gün metninin bağlacı', () => {
  it('ayıraç ve bağlaç tr.json\'da; çıktı aynı', () => {
    expect(tr.planV13.hazir.gunAyiraci).toBe(', ');
    expect(tr.planV13.hazir.gunBaglaci).toBe(' ve ');
    expect(bosGunMetni([{ index: 3, bos: true }, { index: 4, bos: true }])).toBe('3. ve 4. günü birlikte dolduralım');
    expect(bosGunMetni([{ index: 2, bos: true }, { index: 3, bos: true }, { index: 4, bos: true }])).toBe('2., 3. ve 4. günü birlikte dolduralım');
  });

  it('planHazir.ts\'de gömülü " ve " ya da ", " yok', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const kaynak = fs.readFileSync(path.join(__dirname, '..', 'planHazir.ts'), 'utf8');
    const govde = kaynak.slice(kaynak.indexOf('export function bosGunMetni'), kaynak.indexOf('export function cubukEtiketi'));
    expect(govde).not.toMatch(/' ve '|` ve |join\(', '\)/);
  });
});

describe('#689 KK3 açılış beklemesi', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('veri hazırsa hemen açılır', () => {
    const { result } = renderHook(() => useAcilisBekle(true, true));
    expect(result.current).toBe(true);
  });

  it('veri gelmeden açılmaz; gelince açılır', () => {
    const { result, rerender } = renderHook(({ hazir }: { hazir: boolean }) => useAcilisBekle(true, hazir), { initialProps: { hazir: false } });
    expect(result.current).toBe(false);
    act(() => jest.advanceTimersByTime(ACILIS_BEKLEME_MS / 2));
    expect(result.current).toBe(false);
    rerender({ hazir: true });
    expect(result.current).toBe(true);
  });

  it('veri gelmezse ~1 sn sonra mevcut halle açılır', () => {
    expect(ACILIS_BEKLEME_MS).toBe(1000);
    const { result } = renderHook(() => useAcilisBekle(true, false));
    act(() => jest.advanceTimersByTime(ACILIS_BEKLEME_MS - 1));
    expect(result.current).toBe(false);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it('açılan ekran veri yeniden yüklenince kapanmaz; istek kalkınca kapanır, yeni istekte yeniden bekler', () => {
    const { result, rerender } = renderHook(({ istek, hazir }: { istek: boolean; hazir: boolean }) => useAcilisBekle(istek, hazir), {
      initialProps: { istek: true, hazir: true },
    });
    expect(result.current).toBe(true);
    rerender({ istek: true, hazir: false });
    expect(result.current).toBe(true);
    rerender({ istek: false, hazir: false });
    expect(result.current).toBe(false);
    rerender({ istek: true, hazir: false });
    expect(result.current).toBe(false);
    act(() => jest.advanceTimersByTime(ACILIS_BEKLEME_MS));
    expect(result.current).toBe(true);
  });

  it('istek yoksa açılmaz', () => {
    const { result } = renderHook(() => useAcilisBekle(false, true));
    act(() => jest.advanceTimersByTime(ACILIS_BEKLEME_MS * 2));
    expect(result.current).toBe(false);
  });
});
