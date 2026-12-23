// #242: konum izni sayfa açılınca istenmez; üç izin hali (sorulmadı · reddedildi · verildi) ve Plan uyarısı.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { AppState, Linking, StyleSheet } from 'react-native';

import { KonumIzniSatiri, KonumIzniUyarisi } from '@/components/gezi/KonumIzniSatiri';
import { t } from '@/i18n';

import { izinHali, useKonum } from '../useKonum';

const mockGet = jest.fn<() => Promise<{ status: string }>>();
const mockRequest = jest.fn<() => Promise<{ status: string }>>();
const mockWatch = jest.fn<() => Promise<{ remove: () => void }>>();

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: () => mockGet(),
  requestForegroundPermissionsAsync: () => mockRequest(),
  watchPositionAsync: () => mockWatch(),
  Accuracy: { Balanced: 3 },
}));

let appStateDinleyici: ((h: string) => void) | null = null;

beforeEach(() => {
  mockGet.mockReset();
  mockRequest.mockReset();
  mockWatch.mockReset();
  mockWatch.mockResolvedValue({ remove: () => undefined });
  appStateDinleyici = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_tur: string, f: (h: string) => void) => {
    appStateDinleyici = f;
    return { remove: () => undefined };
  }) as unknown as typeof AppState.addEventListener);
});

describe('#242 izinHali', () => {
  it('expo durumunu uygulama haline çevirir', () => {
    expect(izinHali('undetermined')).toBe('sorulmadi');
    expect(izinHali('granted')).toBe('verildi');
    expect(izinHali('denied')).toBe('reddedildi');
    expect(izinHali('denied', false)).toBe('reddedildi');
    // Android: ilk retten sonra yeniden sorulabilir → "Konuma izin ver".
    expect(izinHali('denied', true)).toBe('sorulmadi');
  });
});

describe('#242 useKonum', () => {
  it('KK1 · sorulmadı: açılışta sistem penceresi açılmaz; yalnız iste() açar', async () => {
    mockGet.mockResolvedValue({ status: 'undetermined' });
    mockRequest.mockResolvedValue({ status: 'granted' });
    const { result } = renderHook(() => useKonum(true));
    await waitFor(() => expect(result.current.izin).toBe('sorulmadi'));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockWatch).not.toHaveBeenCalled();
    await act(async () => result.current.iste());
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.izin).toBe('verildi'));
    expect(mockWatch).toHaveBeenCalled();
  });

  it('KK2 · reddedildi: hal reddedildi, izleme başlamaz, istek yapılmaz', async () => {
    mockGet.mockResolvedValue({ status: 'denied' });
    const { result } = renderHook(() => useKonum(true));
    await waitFor(() => expect(result.current.izin).toBe('reddedildi'));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockWatch).not.toHaveBeenCalled();
  });

  it('KK3 · verildi: uygulama ön plana dönünce izin yeniden okunur (Ayarlar dönüşü)', async () => {
    mockGet.mockResolvedValue({ status: 'denied' });
    const { result } = renderHook(() => useKonum(true));
    await waitFor(() => expect(result.current.izin).toBe('reddedildi'));
    mockGet.mockResolvedValue({ status: 'granted' });
    await act(async () => appStateDinleyici?.('active'));
    await waitFor(() => expect(result.current.izin).toBe('verildi'));
    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(mockWatch).toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('aktif değilken izin okunmaz', () => {
    const { result } = renderHook(() => useKonum(false));
    expect(result.current.izin).toBe('bekliyor');
    expect(mockGet).not.toHaveBeenCalled();
  });
});

describe('#242 KonumIzniSatiri (kanvas 23d)', () => {
  it('A · sorulmadı: metin ve "Konuma izin ver" iste()yi çağırır', () => {
    const izinVer = jest.fn();
    const ayarlar = jest.fn();
    render(<KonumIzniSatiri izin="sorulmadi" onIzinVer={izinVer} onAyarlar={ayarlar} />);
    expect(screen.getByText('Durağa vardığında Buradasın ve mekan rehberi kendiliğinden açılır')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Konuma izin ver' }));
    expect(izinVer).toHaveBeenCalledTimes(1);
    expect(ayarlar).not.toHaveBeenCalled();
  });

  it('B · reddedildi: metin ve "Ayarları aç" Ayarlar\'ı açar', () => {
    const izinVer = jest.fn();
    const ayarlar = jest.fn();
    render(<KonumIzniSatiri izin="reddedildi" onIzinVer={izinVer} onAyarlar={ayarlar} />);
    expect(screen.getByText('Konum izni kapalı. Durağa vardığını göremiyoruz.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Ayarları aç' }));
    expect(ayarlar).toHaveBeenCalledTimes(1);
    expect(izinVer).not.toHaveBeenCalled();
  });

  it('KK3 · verildi (ve henüz okunmamış): satır yok', () => {
    const { rerender } = render(<KonumIzniSatiri izin="verildi" onIzinVer={() => undefined} onAyarlar={() => undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<KonumIzniSatiri izin="bekliyor" onIzinVer={() => undefined} onAyarlar={() => undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('KK4 · Plan uyarısı: yeni metin ve "Ayarları aç"', () => {
    const ayarlar = jest.fn();
    render(<KonumIzniUyarisi izin="reddedildi" onAyarlar={ayarlar} />);
    expect(screen.getByText('Konum izni kapalı. Vardığın duraklar kendiliğinden işaretlenmiyor.')).toBeTruthy();
    expect(t('program.konumIzni')).toBe('Konum izni kapalı. Vardığın duraklar kendiliğinden işaretlenmiyor.');
    fireEvent.press(screen.getByRole('button', { name: 'Ayarları aç' }));
    expect(ayarlar).toHaveBeenCalledTimes(1);
  });

  it('#746 D · Plan, sorulmadı: Buz zemin, mavi iğne, metin ve "Konuma izin ver" iste()yi çağırır', () => {
    const izinVer = jest.fn();
    const ayarlar = jest.fn();
    render(<KonumIzniUyarisi izin="sorulmadi" onAyarlar={ayarlar} onIzinVer={izinVer} />);
    expect(screen.getByText('Vardığın duraklar kendiliğinden işaretlensin')).toBeTruthy();
    const satir = StyleSheet.flatten(screen.getByTestId('konumIzniSorulmadi').props.style) as { backgroundColor?: string };
    expect(satir.backgroundColor?.toLowerCase()).toBe('#eef2ff');
    const dugme = screen.getByRole('button', { name: 'Konuma izin ver' });
    const dugmeStil = StyleSheet.flatten(typeof dugme.props.style === 'function' ? dugme.props.style({ pressed: false }) : dugme.props.style) as { height?: number; minHeight?: number };
    expect(Math.max(dugmeStil.height ?? 0, dugmeStil.minHeight ?? 0)).toBeGreaterThanOrEqual(44);
    fireEvent.press(dugme);
    expect(izinVer).toHaveBeenCalledTimes(1);
    expect(ayarlar).not.toHaveBeenCalled();
  });

  it('ayarlariAc → Linking.openSettings', async () => {
    const ac = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    mockGet.mockResolvedValue({ status: 'denied' });
    const { result } = renderHook(() => useKonum(true));
    result.current.ayarlariAc();
    expect(ac).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.izin).toBe('reddedildi'));
  });
});
