// #1466 (#1461 takibi): KK1 ön yükleme ağ hatasıyla düşerse harita adımı açılınca bir kez yeniden denenir; KK2 native ön
// yükleme hiçbir şey yüklemez ve çizmez; KK3 zemin işareti ilk `tilesloaded` anını da tutar.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import type { ComponentType, ReactNode } from 'react';

import { t } from '@/i18n';

import type { HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// Maps JS yüklemesi (betik + `core`/`maps`): her çağrı bir yükleme denemesi.
const mockYukle = jest.fn<() => Promise<void>>();
let mockSaglayiciSayisi = 0;
const mockHaritalar: { onTilesLoaded?: () => void }[] = [];

/**
 * vis.gl 1.10.1'in yükleyicisinin taklidi: durum ve ayar sayfa (modül) düzeyinde; ayar bir kez atandıktan sonra (yükleniyor,
 * yüklendi ya da düştü) yeni `APIProvider` yeni yükleme başlatmaz, durumu paylaşır. `__resetModuleState` durumu, ayarı ve
 * dinleyicileri sıfırlar.
 */
jest.mock('@vis.gl/react-google-maps', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react') as typeof import('react');
  const { Text } = require('react-native') as typeof import('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  let durum = 'NOT_LOADED';
  let ayar: string | undefined;
  const dinleyiciler = new Set<React.Dispatch<string>>();
  const guncelle = (d: string) => {
    durum = d;
    dinleyiciler.forEach((f) => f(d));
  };
  const Baglam = React.createContext('NOT_LOADED');
  const APIProvider = ({ children, onError, apiKey, language }: { children?: ReactNode; onError?: (e: unknown) => void; apiKey: string; language?: string }) => {
    mockSaglayiciSayisi += 1;
    const [d, setD] = React.useState(durum);
    React.useEffect(() => {
      dinleyiciler.add(setD);
      setD(durum);
      return () => {
        dinleyiciler.delete(setD);
      };
    }, []);
    React.useEffect(() => {
      if (ayar) return;
      ayar = JSON.stringify({ apiKey, language });
      guncelle('LOADING');
      mockYukle().then(
        () => guncelle('LOADED'),
        (e) => {
          guncelle('FAILED');
          onError?.(e);
        },
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <Baglam.Provider value={d}>{children}</Baglam.Provider>;
  };
  const Map = (p: { onTilesLoaded?: () => void }) => {
    mockHaritalar.push(p);
    return <Text>google-harita</Text>;
  };
  const Bos = () => null;
  return {
    __esModule: true,
    APIProvider,
    Map,
    AdvancedMarker: Bos,
    Marker: Bos,
    Circle: Bos,
    useMap: () => null,
    useMapsLibrary: () => null,
    useApiLoadingStatus: () => React.useContext(Baglam),
    __resetModuleState: () => {
      durum = 'NOT_LOADED';
      ayar = undefined;
      dinleyiciler.clear();
    },
  };
});

process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test-anahtari';

/* eslint-disable @typescript-eslint/no-require-imports */
const { HaritaOnYukleme } = require('../haritaOnYukleme.web') as { HaritaOnYukleme: ComponentType };
const { HaritaOnYukleme: NativeOnYukleme } = require('../haritaOnYukleme') as { HaritaOnYukleme: ComponentType };
const { Harita, ZEMIN_ISARETI } = require('../Harita.web') as { Harita: ComponentType<HaritaProps>; ZEMIN_ISARETI: string };
const { __yenidenDenemeSifirla } = require('../mapsJs') as typeof import('../mapsJs');
const { __resetModuleState } = jest.requireMock<{ __resetModuleState: () => void }>('@vis.gl/react-google-maps');
/* eslint-enable @typescript-eslint/no-require-imports */

const bekle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

// Her test sayfa yeni açılmış gibi: modül düzeyi durum (vis.gl taklidi, `mapsJs` yeniden deneme hakkı) sıfırdan.
beforeEach(() => {
  __resetModuleState();
  __yenidenDenemeSifirla();
  mockYukle.mockReset();
  mockSaglayiciSayisi = 0;
  mockHaritalar.length = 0;
});

describe('#1466 KK1: ön yükleme düşerse harita adımında bir kez yeniden denenir', () => {
  it('ilk yükleme reddedilir → harita açılınca ikinci yükleme; başarılıysa harita çizilir, kutu yok', async () => {
    mockYukle.mockRejectedValueOnce(new Error('ağ')).mockResolvedValueOnce(undefined);
    const on = render(<HaritaOnYukleme />);
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(1);
    on.unmount();
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(2);
    expect(screen.getByText('google-harita')).toBeTruthy();
    expect(screen.queryByText(t('harita.yuklenemedi'))).toBeNull();
  });

  it('ikinci deneme de düşerse bugünkü hata kutusu; üçüncü deneme yok', async () => {
    mockYukle.mockRejectedValue(new Error('ağ'));
    render(<HaritaOnYukleme />).unmount();
    await bekle();
    const h = render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(2);
    expect(screen.getByText(t('harita.yuklenemedi'))).toBeTruthy();
    expect(screen.queryByText('google-harita')).toBeNull();
    // Harita yeniden açılsa da (aynı sayfa) yeni deneme yok.
    h.unmount();
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(2);
    expect(screen.getByText(t('harita.yuklenemedi'))).toBeTruthy();
  });

  it('harita adımı ön yükleme sürerken açıldıysa da düşünce bir kez yeniden denenir', async () => {
    let reddet: (e: Error) => void = () => undefined;
    mockYukle.mockImplementationOnce(() => new Promise<void>((_, r) => (reddet = r))).mockResolvedValueOnce(undefined);
    const on = render(<HaritaOnYukleme />);
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    on.unmount();
    await act(async () => reddet(new Error('ağ')));
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(2);
    expect(screen.getByText('google-harita')).toBeTruthy();
    expect(screen.queryByText(t('harita.yuklenemedi'))).toBeNull();
  });

  it('ön yükleme yoksa haritanın kendi yükleme hatası yeniden denenmez (kapsam: yalnız ön yükleme)', async () => {
    mockYukle.mockRejectedValue(new Error('ağ'));
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    await bekle();
    expect(mockYukle).toHaveBeenCalledTimes(1);
    expect(screen.getByText(t('harita.yuklenemedi'))).toBeTruthy();
  });
});

describe('#1466 KK2: native ön yükleme boş', () => {
  it('hiçbir şey yüklemez ve çizmez', async () => {
    // jest-expo iOS ön ayarı: `../haritaOnYukleme` native dosyaya (`haritaOnYukleme.tsx`) çözülür.
    const r = render(<NativeOnYukleme />);
    await bekle();
    expect(r.toJSON()).toBeNull();
    expect(mockSaglayiciSayisi).toBe(0);
    expect(mockYukle).not.toHaveBeenCalled();
  });
});

describe('#1466 KK3: zemin işareti ilk anı da tutar', () => {
  it('iki tilesloaded: ilk an ilk olaydan, son an ikinci olaydan; sıfırlanan ilk an sonraki olaydan', async () => {
    mockYukle.mockResolvedValue(undefined);
    const w = window as unknown as Record<string, { sayi: number; ilk: number | null; son: number } | undefined>;
    delete w[ZEMIN_ISARETI];
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} stil="haritadan" />);
    await bekle();
    const p = mockHaritalar[mockHaritalar.length - 1];
    const saat = jest.spyOn(performance, 'now');
    saat.mockReturnValueOnce(1400);
    p.onTilesLoaded?.();
    saat.mockReturnValueOnce(2900);
    p.onTilesLoaded?.();
    expect(w[ZEMIN_ISARETI]).toEqual({ sayi: 2, ilk: 1400, son: 2900 });
    // Test kullanıcısı dokunuştan önce ilk anı sıfırlar (`zeminHazirla`); sonraki ilk olay yeni ilk an.
    w[ZEMIN_ISARETI]!.ilk = null;
    saat.mockReturnValueOnce(5000);
    p.onTilesLoaded?.();
    saat.mockReturnValueOnce(5600);
    p.onTilesLoaded?.();
    expect(w[ZEMIN_ISARETI]).toEqual({ sayi: 4, ilk: 5000, son: 5600 });
    saat.mockRestore();
  });
});
