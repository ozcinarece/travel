// #403 KK2 · KK3 · KK4: hata sınırları (BolumSiniri, HataSiniri / HataKarti) yayında (`__DEV__ = false`) yalnız tr.json'daki
// genel metni ve "Tekrar dene"yi gösterir; `Error.message`, bileşen ve son izler ekrana gelmez (Sentry'ye `hataBildir` ile
// gider). Metin iOS ve Android'de bir kez duyurulur; "Tekrar dene" en az 44 pt.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import { izEkle } from '@/lib/izler';

import { BolumSiniri } from '../BolumSiniri';
import { HataSiniri } from '../HataSiniri';

const mockHataBildir = jest.fn();
jest.mock('@/lib/hataRaporu', () => ({ hataBildir: (...a: unknown[]) => mockHataBildir(...a), izBirak: jest.fn() }));
jest.mock('@/lib/webAcilis', () => ({ webAcilisiKaldir: () => undefined }));

const HAM = 'gizli-ham-metin: relation "trips" PGRST301';
function Patlayan({ patla = true }: { patla?: boolean }) {
  if (patla) throw new Error(HAM);
  return <Text>iyi</Text>;
}

const g = globalThis as unknown as { __DEV__: boolean };
let konsol: ReturnType<typeof jest.spyOn>;
let duyur: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
beforeEach(() => {
  mockHataBildir.mockReset();
  konsol = jest.spyOn(console, 'error').mockImplementation(() => {});
  duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  // jest-expo'da announceForAccessibility zaten bir taklit; önceki testlerin çağrıları sayılmasın.
  duyur.mockClear();
});
afterEach(() => {
  g.__DEV__ = true;
  konsol.mockRestore();
  duyur.mockRestore();
});

/** Ekrandaki bütün metin (iç içe Text'ler dahil). */
const tumMetin = () => JSON.stringify(screen.toJSON());

function platformda(os: 'ios' | 'android', f: () => void) {
  const onceki = Platform.OS;
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  try {
    f();
  } finally {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => onceki });
  }
}

describe('#403 BolumSiniri', () => {
  it('KK4: __DEV__ = false iken message render edilmez; genel metin ve "Tekrar dene" var; hata raporlanır', () => {
    g.__DEV__ = false;
    render(
      <BolumSiniri ad="deneme">
        <Patlayan />
      </BolumSiniri>,
    );
    expect(screen.getByText(t('genel.bolumHata'))).toBeTruthy();
    expect(screen.getByRole('button', { name: t('genel.tekrarDene') })).toBeTruthy();
    expect(tumMetin()).not.toContain('gizli-ham-metin');
    expect(screen.queryByTestId('bolum-hata-kodu')).toBeNull();
    expect(mockHataBildir).toHaveBeenCalledWith(expect.objectContaining({ message: HAM }), expect.stringContaining('bolum: deneme'));
  });

  it('__DEV__\'de özet görünür (geliştirici için)', () => {
    render(
      <BolumSiniri ad="deneme">
        <Patlayan />
      </BolumSiniri>,
    );
    expect(screen.getByTestId('bolum-hata-kodu')).toBeTruthy();
  });

  it('KK3: "Tekrar dene" en az 44 pt; basınca bölüm yeniden denenir', () => {
    let patla = true;
    const Sarmal = () => (
      <BolumSiniri ad="deneme">
        <Patlayan patla={patla} />
      </BolumSiniri>
    );
    const { rerender } = render(<Sarmal />);
    const dugme = screen.getByRole('button', { name: t('genel.tekrarDene') });
    const stil = StyleSheet.flatten(dugme.props.style);
    expect(stil.minHeight).toBeGreaterThanOrEqual(44);
    // #863 KK4: alan kartın içinde; negatif boşlukla dışarı taşmaz, hitSlop dikeyde yok.
    for (const k of ['margin', 'marginVertical', 'marginTop', 'marginBottom'] as const) expect(stil[k] ?? 0).toBeGreaterThanOrEqual(0);
    expect(dugme.props.hitSlop?.top ?? 0).toBe(0);
    expect(dugme.props.hitSlop?.bottom ?? 0).toBe(0);
    patla = false;
    rerender(<Sarmal />);
    fireEvent.press(dugme);
    expect(screen.getByText('iyi')).toBeTruthy();
  });

  it.each(['ios', 'android'] as const)('KK3: %s — metin bir kez duyurulur', (os) => {
    platformda(os, () => {
      render(
        <BolumSiniri ad="deneme">
          <Patlayan />
        </BolumSiniri>,
      );
      expect(duyur.mock.calls.filter(([m]) => m === t('genel.bolumHata'))).toHaveLength(1);
    });
  });
});

describe('#403 HataSiniri / HataKarti', () => {
  it('KK4: __DEV__ = false iken message, bileşen ve son izler render edilmez; genel metin ve "Tekrar dene" var', () => {
    g.__DEV__ = false;
    izEkle('ag', 'gizli-iz-mesaji');
    render(
      <HataSiniri>
        <Patlayan />
      </HataSiniri>,
    );
    expect(screen.getByText(t('genel.hataBaslik'))).toBeTruthy();
    expect(screen.getByText(t('genel.hataMetin'))).toBeTruthy();
    expect(screen.getByText(t('genel.tekrarDene'))).toBeTruthy();
    const metin = tumMetin();
    expect(metin).not.toContain('gizli-ham-metin');
    expect(metin).not.toContain('gizli-iz-mesaji');
    expect(metin).not.toContain('Patlayan');
    expect(screen.queryByTestId('hata-kodu')).toBeNull();
    expect(screen.queryByTestId('hata-izler')).toBeNull();
    expect(mockHataBildir).toHaveBeenCalledWith(expect.objectContaining({ message: HAM }), expect.stringContaining('hata-siniri'));
  });

  it('__DEV__\'de özet ve bileşen görünür (geliştirici için)', () => {
    render(
      <HataSiniri>
        <Patlayan />
      </HataSiniri>,
    );
    expect(screen.getByTestId('hata-kodu')).toBeTruthy();
    expect(tumMetin()).toContain('gizli-ham-metin');
  });

  it.each(['ios', 'android'] as const)('KK3: %s — başlık ve metin bir kez duyurulur', (os) => {
    platformda(os, () => {
      render(
        <HataSiniri>
          <Patlayan />
        </HataSiniri>,
      );
      expect(duyur.mock.calls.filter(([m]) => m === `${t('genel.hataBaslik')}. ${t('genel.hataMetin')}`)).toHaveLength(1);
    });
  });
});
