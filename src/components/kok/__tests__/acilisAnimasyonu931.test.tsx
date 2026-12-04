// #931 açılış logo animasyonu: açılış kapısıyla birlikte davranış. Eski runtime'da (katman yok) bugünkü açılış aynen; yeni
// runtime'da gömülü ekran animasyon başlarken kapanır (KK6), bekleme = max(yükleme, animasyon), yalnız soğuk açılış (KK8),
// erişilebilirlik etiketi (KK10), hareketi azalt (KK9), gömülü ekran logosuz (KK4).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { Path } from 'react-native-svg';

import { AcilisAnimasyonu } from '@/components/kok/AcilisAnimasyonu';
import { AcilisKapisi, acilisDurumunuSifirla } from '@/components/kok/KokKabugu';
import { t } from '@/i18n';
import { GIRIS_YOLU, LOGO_GULUCUK_YOLU } from '@/ui/acilisRotasi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// Sentry'nin gerçek modülü jest'te zamanlayıcı bırakır; açılış kapısı hata raporunu yalnız içe aktarır.
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn(), hataBildir: jest.fn() }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
}));

// Açılış kapısının beklediği üç şey: fontlar, oturum, profil. Test yüklenmeyi elle bitirir.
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

const hideAsync = SplashScreen.hideAsync as jest.Mock;
const useReducedMotion = Reanimated.useReducedMotion as unknown as jest.Mock;

let kurulum = 0;
function Uygulama() {
  useEffect(() => {
    kurulum++;
  }, []);
  return <Text>uygulama</Text>;
}

function Kapi({ katman }: { katman: typeof AcilisAnimasyonu | null }) {
  return <AcilisKapisi katman={katman}>{() => <Uygulama />}</AcilisKapisi>;
}

/** Katmanın yerleşmesi (native ilk kare): gömülü ekran kapanır, animasyon başlar. Reanimated taklidinde animasyonlar anında biter. */
function katmaniYerlestir() {
  fireEvent(screen.getByTestId('acilis-animasyonu'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
}

beforeEach(() => {
  acilisDurumunuSifirla();
  kurulum = 0;
  mockFontlar = false;
  hideAsync.mockClear();
  useReducedMotion.mockReturnValue(false);
});
afterEach(() => {
  useReducedMotion.mockReturnValue(false);
});

describe('#931 eski runtime (katman yok): bugünkü açılış', () => {
  it('yükleme bitene kadar hiçbir şey çizilmez, gömülü ekran kalır; bitince gömülü ekran kapanır ve uygulama açılır', () => {
    const { rerender } = render(<Kapi katman={null} />);
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(screen.queryByText('uygulama')).toBeNull();
    expect(hideAsync).not.toHaveBeenCalled();

    mockFontlar = true;
    rerender(<Kapi katman={null} />);
    expect(hideAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByText('uygulama')).toBeTruthy();
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
  });
});

describe('#931 yeni runtime: açılış animasyonu', () => {
  it('KK4 · KK6: ilk karede boş Gece zemin; gömülü ekran animasyon başlarken kapanır, yükleme arkada sürer', () => {
    render(<Kapi katman={AcilisAnimasyonu} />);
    const katman = screen.getByTestId('acilis-animasyonu');
    expect(katman).toBeTruthy();
    // SVG ilk render'da kurulu (yerleşmeyi beklemez) ama ilk karede boş: iki yol da görünmez, noktalar saydam (ilk kare =
    // gömülü ekran: yalnız zemin). Gömülü ekran yerleşmeden kapanmaz.
    const yollar = screen.UNSAFE_getAllByType(Path).map((p) => p.props as { d: string; strokeDasharray: number[] });
    expect(yollar.map((y) => y.d)).toEqual([GIRIS_YOLU, LOGO_GULUCUK_YOLU]);
    for (const y of yollar) expect(y.strokeDasharray).toEqual([0, 100000]);
    expect(hideAsync).not.toHaveBeenCalled();

    katmaniYerlestir();
    expect(hideAsync).toHaveBeenCalledTimes(1);
    // Uygulama henüz hazır değil: animasyon bitse de son kare bekler.
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    expect(screen.queryByText('uygulama')).toBeNull();
  });

  it('KK6 · KK5: uygulama hazır olunca katman solarak kalkar; uygulama yeniden kurulmaz', () => {
    const { rerender } = render(<Kapi katman={AcilisAnimasyonu} />);
    katmaniYerlestir();
    mockFontlar = true;
    rerender(<Kapi katman={AcilisAnimasyonu} />);
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(screen.getByText('uygulama')).toBeTruthy();
  });

  it('KK6: uygulama animasyondan önce hazırsa, katman animasyon bitene kadar uygulamanın üstünde kalır', () => {
    mockFontlar = true;
    render(<Kapi katman={AcilisAnimasyonu} />);
    // Uygulama altta çizildi (ekran okuyucudan gizli), katman üstte; animasyon başlamadı (yerleşmedi) → katman duruyor.
    expect(screen.getByText('uygulama', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    act(() => katmaniYerlestir());
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    // Katman kalkınca uygulama yeniden kurulmaz (ağaç yapısı aynı).
    expect(screen.getByText('uygulama')).toBeTruthy();
    expect(kurulum).toBe(1);
  });

  it('KK8: yalnız soğuk açılışta; kapı yeniden kurulunca (geri tuşuyla dönüş, hata sınırı) oynamaz', () => {
    mockFontlar = true;
    const ilk = render(<Kapi katman={AcilisAnimasyonu} />);
    act(() => katmaniYerlestir());
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    ilk.unmount();

    render(<Kapi katman={AcilisAnimasyonu} />);
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(screen.getByText('uygulama')).toBeTruthy();
  });

  it('KK8: animasyon başladıktan sonra kapı yeniden kurulursa (animasyon sürerken) baştan oynamaz', () => {
    const ilk = render(<Kapi katman={AcilisAnimasyonu} />);
    katmaniYerlestir();
    // Uygulama hazır değil: katman hâlâ açık (animasyon sürüyor / son kare bekliyor).
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
    ilk.unmount();

    render(<Kapi katman={AcilisAnimasyonu} />);
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
  });

  it('KK8: kapı animasyon başlamadan yeniden kurulursa animasyon oynar (henüz oynamadı)', () => {
    render(<Kapi katman={AcilisAnimasyonu} />).unmount();
    render(<Kapi katman={AcilisAnimasyonu} />);
    expect(screen.getByTestId('acilis-animasyonu')).toBeTruthy();
  });

  it('KK10: katman açıkken altındaki uygulama ekran okuyucudan gizli; katman kalkınca görünür', () => {
    mockFontlar = true;
    render(<Kapi katman={AcilisAnimasyonu} />);
    expect(screen.UNSAFE_getByProps({ importantForAccessibility: 'no-hide-descendants' }).props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByText('uygulama', { includeHiddenElements: false })).toBeNull();
    act(() => katmaniYerlestir());
    expect(screen.queryByTestId('acilis-animasyonu')).toBeNull();
    expect(screen.UNSAFE_getByProps({ importantForAccessibility: 'auto' }).props.accessibilityElementsHidden).toBe(false);
    expect(screen.getByText('uygulama', { includeHiddenElements: false })).toBeTruthy();
  });

  it('KK10: ekran okuyucu açılışı tek öğe olarak "Tripmate" diye okur', () => {
    render(<Kapi katman={AcilisAnimasyonu} />);
    const katman = screen.getByTestId('acilis-animasyonu');
    expect(t('marka.ad')).toBe('Tripmate');
    expect(katman.props).toMatchObject({ accessible: true, accessibilityLabel: 'Tripmate', accessibilityRole: 'image' });
    // Odak tuzağı yok: modal değil.
    expect(katman.props.accessibilityViewIsModal).toBeFalsy();
    expect(screen.getByLabelText('Tripmate')).toBeTruthy();
  });

  it('KK9: hareketi azalt açıkken rota çizilmez; son kare (bugünkü Logo) solarak belirir', () => {
    useReducedMotion.mockReturnValue(true);
    render(<Kapi katman={AcilisAnimasyonu} />);
    katmaniYerlestir();
    const yollar = screen.UNSAFE_getAllByType(Path).map((p) => (p.props as { d: string }).d);
    expect(yollar).toEqual(['M20 30 Q40 48 60 30']);
    expect(hideAsync).toHaveBeenCalledTimes(1);
  });
});

describe('#931 KK4: gömülü açılış ekranı', () => {
  it('yalnız Gece zemin (#152A6B); görsel saydam (logo yok)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require('../../../../app.config').default as { plugins: unknown[] };
    const eklenti = config.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, { backgroundColor: string; image: string }];
    expect(eklenti[1].backgroundColor).toBe('#152A6B');
    expect(eklenti[1].image).toBe('./assets/images/splash-bos.png');
    // PNG'nin tüm pikselleri saydam: alfa kanalı 0 (sıkıştırılmış veri açılarak).
    /* eslint-disable @typescript-eslint/no-require-imports */
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const zlib = require('zlib') as typeof import('zlib');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const png = fs.readFileSync(path.join(__dirname, '../../../../assets/images/splash-bos.png'));
    let i = 8;
    let genislik = 0;
    let yukseklik = 0;
    let renkTipi = 0;
    const veri: Buffer[] = [];
    while (i < png.length) {
      const uzunluk = png.readUInt32BE(i);
      const tip = png.toString('ascii', i + 4, i + 8);
      const govde = png.subarray(i + 8, i + 8 + uzunluk);
      if (tip === 'IHDR') {
        genislik = govde.readUInt32BE(0);
        yukseklik = govde.readUInt32BE(4);
        renkTipi = govde[9];
      }
      if (tip === 'IDAT') veri.push(govde);
      i += 12 + uzunluk;
    }
    expect(renkTipi).toBe(6); // RGBA
    const ham = zlib.inflateSync(Buffer.concat(veri));
    const satir = 1 + genislik * 4;
    expect(ham.length).toBe(satir * yukseklik);
    // Her satır filtre baytı + RGBA; saydam görselin tüm piksel baytları (filtreden sonra da) 0.
    let doluBayt = 0;
    ham.forEach((b, j) => {
      if (j % satir !== 0 && b !== 0) doluBayt++;
    });
    expect(doluBayt).toBe(0);
  });
});
