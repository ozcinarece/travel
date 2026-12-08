// #1185: açılış katmanının sigortası. Çizim ya da çıkış solmasının geri çağrısı gelmezse (ya da `finished=false` dönerse)
// JS zamanlayıcısı katmanı kapatır (KK1); hata sınırı gömülü açılış ekranını kapatır (KK2).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';

import { AcilisAnimasyonu } from '@/components/kok/AcilisAnimasyonu';
import { AcilisKapisi, KokHataEkrani, acilisDurumunuSifirla } from '@/components/kok/KokKabugu';
import { CIKIS_SIGORTASI, CIZIM_SIGORTASI } from '@/components/kok/sigorta';
import { HataSiniri } from '@/components/ui/HataSiniri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn(), hataBildir: jest.fn() }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));

let mockFontlar = false;
jest.mock('@expo-google-fonts/figtree/useFonts', () => ({ useFonts: () => [mockFontlar, null] }));
jest.mock('@/lib/oturum', () => ({
  useOturum: () => ({ hazir: true, hesapli: false, session: null }),
  OturumSaglayici: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/features/profil/sorgular', () => ({
  useProfil: () => ({ isSuccess: true, data: null, isPending: false, isError: false, isFetching: false, refetch: jest.fn() }),
  useProfilHazirla: () => ({ mutate: jest.fn(), isError: false, isPending: false }),
}));

/**
 * Reanimated taklidinde animasyonlar anında `finished=true` ile biter. Burada süreye göre geri çağrı seçilir:
 * `'tamam'` (taklidin varsayılanı), `'yok'` (geri çağrı hiç gelmez), `'iptal'` (`finished=false`).
 */
type GeriCagri = 'tamam' | 'yok' | 'iptal';
let mockCizim: GeriCagri = 'tamam';
let mockCikis: GeriCagri = 'tamam';
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const gercek = require('react-native-reanimated/mock');
  return {
    ...gercek,
    useReducedMotion: () => false,
    withTiming: (deger: number, ayar: { duration?: number } | undefined, cb?: (tamam: boolean) => void) => {
      // Çıkış solması SURE.kapanis (200 ms); çizim 2050 ms. Nokta girişleri geri çağrısız.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const kapanis = (require('@/ui/hareketTemel') as typeof import('@/ui/hareketTemel')).SURE.kapanis;
      const tur = ayar?.duration === kapanis ? mockCikis : mockCizim;
      if (tur === 'tamam') cb?.(true);
      else if (tur === 'iptal') cb?.(false);
      return deger;
    },
  };
});

const hideAsync = SplashScreen.hideAsync as jest.Mock;

function Kapi() {
  return <AcilisKapisi katman={AcilisAnimasyonu}>{() => <Text>uygulama</Text>}</AcilisKapisi>;
}

function katmaniYerlestir() {
  fireEvent(screen.getByTestId('acilis-animasyonu'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
}

/** Katmanın altındaki sarmalayıcı ekran okuyucudan gizli mi (KK10 sarmalayıcısı). */
function uygulamaGizli(): boolean {
  return screen.queryByText('uygulama', { includeHiddenElements: false }) === null;
}

beforeEach(() => {
  jest.useFakeTimers();
  acilisDurumunuSifirla();
  mockFontlar = true;
  mockCizim = 'tamam';
  mockCikis = 'tamam';
  hideAsync.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#1185 KK1: sigorta süresi', () => {
  it('sigorta 2050 + 1500 ms; çıkış sigortası 200 + 1500 ms', () => {
    expect(CIZIM_SIGORTASI).toBe(3550);
    expect(CIKIS_SIGORTASI).toBe(1700);
  });

  it('hiçbir geri çağrı gelmezse katman 3550 ms\'de kapanır, uygulama ekran okuyucuya açılır', () => {
    mockCizim = 'yok';
    mockCikis = 'yok';
    render(<Kapi />);
    act(() => katmaniYerlestir());
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    expect(uygulamaGizli()).toBe(true);

    act(() => jest.advanceTimersByTime(CIZIM_SIGORTASI - 1));
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(uygulamaGizli()).toBe(false);
  });

  it('çizim `finished=false` dönerse de 3550 ms\'de kapanır', () => {
    mockCizim = 'iptal';
    render(<Kapi />);
    act(() => katmaniYerlestir());
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    act(() => jest.advanceTimersByTime(CIZIM_SIGORTASI));
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
  });

  it('çizim sigortası dolduğunda uygulama hazır değilse katman bekler, hazır olunca hemen kalkar', () => {
    mockCizim = 'yok';
    mockCikis = 'yok';
    mockFontlar = false;
    const { rerender } = render(<Kapi />);
    act(() => katmaniYerlestir());
    act(() => jest.advanceTimersByTime(CIZIM_SIGORTASI + 1000));
    // Uygulama yüklenmeden katman kalkmaz (arkada boş ekran olurdu).
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    mockFontlar = true;
    rerender(<Kapi />);
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(uygulamaGizli()).toBe(false);
  });

  it.each(['yok', 'iptal'] as const)('çıkış solmasının geri çağrısı %s ise solma başladıktan 1700 ms sonra kapanır', (tur) => {
    mockCikis = tur;
    render(<Kapi />);
    act(() => katmaniYerlestir());
    // Çizim bitti, uygulama hazır → solma başladı ama geri çağrı yok. Kalkan katman ekran okuyucudan gizli (KK10).
    const gizliDahil = { includeHiddenElements: true } as const;
    expect(screen.getByTestId('acilis-animasyonu', gizliDahil)).toBeTruthy();
    act(() => jest.advanceTimersByTime(CIKIS_SIGORTASI - 1));
    expect(screen.getByTestId('acilis-animasyonu', gizliDahil)).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId('acilis-animasyonu', gizliDahil)).toBeNull();
    expect(uygulamaGizli()).toBe(false);
  });

  it('yavaş yüklemede (çizim geri çağrısı geldi) sigorta solmayı atlamaz: katman hazır olunca solarak kalkar', () => {
    mockCikis = 'yok';
    mockFontlar = false;
    const { rerender } = render(<Kapi />);
    act(() => katmaniYerlestir());
    // Çizim normal bitti; uygulama sigorta süresinden sonra da hazır değil.
    act(() => jest.advanceTimersByTime(CIZIM_SIGORTASI + 1000));
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    mockFontlar = true;
    rerender(<Kapi />);
    // `zorla` dalı tetiklenseydi katman hemen kalkardı; solma başladı, katman solma sigortasına kadar durur.
    const gizliDahil = { includeHiddenElements: true } as const;
    expect(screen.getByTestId('acilis-animasyonu', gizliDahil)).toBeTruthy();
    act(() => jest.advanceTimersByTime(CIKIS_SIGORTASI));
    expect(screen.queryByTestId('acilis-animasyonu', gizliDahil)).toBeNull();
  });

  it('çizim geri çağrısı gelince çizim sigortası temizlenir (bekleyen zamanlayıcı kalmaz)', () => {
    mockFontlar = false;
    render(<Kapi />);
    act(() => katmaniYerlestir());
    // Yalnız kapının "başlamadıysa kapat" zamanlayıcısı kalabilir; katmanınki temizlendi.
    expect(jest.getTimerCount()).toBeLessThanOrEqual(1);
  });

  it('normal akışta sigorta bir şey yapmaz; katman kalkınca zamanlayıcı kalmaz', () => {
    render(<Kapi />);
    act(() => katmaniYerlestir());
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('katman söküldüğünde zamanlayıcılar temizlenir', () => {
    mockCizim = 'yok';
    const r = render(<Kapi />);
    act(() => katmaniYerlestir());
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    r.unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('katman hiç yerleşmezse (animasyon başlamazsa) 3550 ms\'de kapanır', () => {
    render(<Kapi />);
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    act(() => jest.advanceTimersByTime(CIZIM_SIGORTASI));
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(uygulamaGizli()).toBe(false);
  });
});

/**
 * #1205 KK2/KK3: işlenmemiş söz reddini yakalar. Node reddi, mikro görev kuyruğu boşaldıktan sonra `unhandledRejection` ile
 * bildirir; bu yüzden gerçek zamanlayıcıyla bir makro görev beklenir, sonra sahte zamanlayıcıya dönülür. `.catch` kaldırılırsa
 * liste boş kalmaz.
 */
async function islenmemisRetler(calistir: () => void): Promise<unknown[]> {
  const retler: unknown[] = [];
  const dinleyici = (sebep: unknown) => retler.push(sebep);
  process.on('unhandledRejection', dinleyici);
  try {
    calistir();
    jest.useRealTimers();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  } finally {
    process.off('unhandledRejection', dinleyici);
    // Testin geri kalanı (ve `afterEach`) yine sahte zamanlayıcıyla sürer.
    jest.useFakeTimers();
  }
  return retler;
}

function Patlayan(): never {
  throw new Error('katman hatası');
}

describe('#1185 KK2: hata sınırı gömülü açılış ekranını kapatır', () => {
  it('render hatasında `SplashScreen.hideAsync` çağrılır; reddi yutulur', async () => {
    const konsol = jest.spyOn(console, 'error').mockImplementation(() => {});
    hideAsync.mockImplementationOnce(() => Promise.reject(new Error('açılış ekranı yok')));
    try {
      const retler = await islenmemisRetler(() => {
        render(
          <HataSiniri>
            <Patlayan />
          </HataSiniri>,
        );
      });
      expect(hideAsync).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Bir şeyler ters gitti')).toBeTruthy();
      // #1205 KK3: reddedilen söz yakalanmamış hata bırakmaz.
      expect(retler).toEqual([]);
    } finally {
      konsol.mockRestore();
    }
  });
});

describe('#1205 KK1–KK2: kök düzenin hata ekranı gömülü açılış ekranını kapatır', () => {
  it('ilk render\'da `hideAsync` bir kez çağrılır; kart görünür', () => {
    render(<KokHataEkrani error={new Error('kök düzen')} retry={() => Promise.resolve()} />);
    expect(hideAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Bir şeyler ters gitti')).toBeTruthy();
  });

  it('`hideAsync` reddedilirse ret yutulur (işlenmemiş ret yok)', async () => {
    hideAsync.mockImplementationOnce(() => Promise.reject(new Error('açılış ekranı yok')));
    const retler = await islenmemisRetler(() => {
      render(<KokHataEkrani error={new Error('kök düzen')} retry={() => Promise.resolve()} />);
    });
    expect(hideAsync).toHaveBeenCalledTimes(1);
    expect(retler).toEqual([]);
  });
});

describe('#1213 KK1–KK2: açılış kapısı `hideAsync` reddini yutar', () => {
  it('yüklenince `hideAsync` reddedilirse işlenmemiş ret kalmaz; uygulama açılır', async () => {
    hideAsync.mockImplementationOnce(() => Promise.reject(new Error('açılış ekranı yok')));
    const retler = await islenmemisRetler(() => {
      render(<AcilisKapisi katman={null}>{() => <Text>uygulama</Text>}</AcilisKapisi>);
    });
    expect(hideAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByText('uygulama')).toBeTruthy();
    expect(retler).toEqual([]);
  });
});
