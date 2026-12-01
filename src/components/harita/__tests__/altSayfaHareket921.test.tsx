// #921 KK1 · KK5 (Ürün isteği, PR #937): yer paneli alt sayfası (`AltSayfa`, `MekanPaneli` ve `HaritaEkrani` kullanır) hareket
// dosyasının sekmeyen yayıyla oturur; "Hareketi azalt" açıkken yükseklik değişimi anında olur.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { Animated, StyleSheet, Text } from 'react-native';

import { AltSayfa, type SayfaHali } from '@/components/harita/AltSayfa';
import { EN_UZUN_MS, RN_YAY, SURE, YAY, rnYayDegerleri } from '@/ui/hareket';

jest.mock('@/ui/hareketTemel', () => ({
  ...jest.requireActual<object>('@/ui/hareketTemel'),
  hareketiAzaltMi: jest.fn(() => false),
  useHareketiAzalt: jest.fn(() => false),
}));
const azalt = jest.requireMock<{ useHareketiAzalt: jest.Mock }>('@/ui/hareketTemel').useHareketiAzalt;

const Y = { katli: 70, yari: 360, tam: 740 };

/** Kritik sönümlü yayda (başlangıç hızı 0) t ms sonra kalan yol oranı. */
function kalan(t: number) {
  const w = Math.sqrt(RN_YAY.stiffness / RN_YAY.mass);
  const s = t / 1000;
  return (1 + w * s) * Math.exp(-w * s);
}

function ciz(hal: SayfaHali) {
  const r = render(
    <AltSayfa hal={hal} onHal={() => undefined} yukseklik={Y} ust={<Text>ust</Text>}>
      <Text>govde</Text>
    </AltSayfa>,
  );
  const sayfa = () => {
    const d = r.UNSAFE_root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.height === Y.tam)[0];
    const st = StyleSheet.flatten(d.props.style) as { transform?: { translateY: number }[] };
    return st.transform?.[0]?.translateY;
  };
  return { ...r, sayfa };
}

afterEach(() => {
  azalt.mockReturnValue(false);
  jest.restoreAllMocks();
});

describe('#921 AltSayfa yayı ortak hareket dosyasından', () => {
  it('RN yayı `YAY`tan türetilir: kritik sönümlü, hedefte kenetli, ~SURE.sayfa içinde oturur', () => {
    expect(RN_YAY).toMatchObject(rnYayDegerleri());
    expect(RN_YAY.overshootClamping).toBe(true);
    expect(RN_YAY.useNativeDriver).toBe(true);
    // Sönüm oranı = damping / (2·√(k·m)) = YAY.dampingRatio (1): salınım yok.
    expect(RN_YAY.damping / (2 * Math.sqrt(RN_YAY.stiffness * RN_YAY.mass))).toBeCloseTo(YAY.dampingRatio, 6);
    // Sayfa süresinde (300 ms) yolun %0,1'inden azı kalır; yarı sürede henüz oturmamıştır (anında değil, yumuşak).
    expect(kalan(SURE.sayfa)).toBeLessThan(1e-3);
    expect(kalan(EN_UZUN_MS)).toBeLessThan(kalan(SURE.sayfa));
    expect(kalan(SURE.sayfa / 4)).toBeGreaterThan(0.1);
  });

  it('hal değişince sayfa `RN_YAY` ile yaylı oturur (kendi tension/friction değeri yok)', () => {
    const yay = jest.spyOn(Animated, 'spring');
    const { rerender, sayfa } = ciz('yari');
    expect(sayfa()).toBe(Y.tam - Y.yari);
    yay.mockClear();
    rerender(
      <AltSayfa hal="tam" onHal={() => undefined} yukseklik={Y} ust={<Text>ust</Text>}>
        <Text>govde</Text>
      </AltSayfa>,
    );
    expect(yay).toHaveBeenCalledWith(expect.anything(), { toValue: 0, ...RN_YAY });
    for (const [, ayar] of yay.mock.calls) {
      expect(ayar).not.toHaveProperty('tension');
      expect(ayar).not.toHaveProperty('friction');
    }
  });

  it('KK5: hareketi azalt açıkken yükseklik değişimi anında (yay kurulmaz)', () => {
    azalt.mockReturnValue(true);
    const yay = jest.spyOn(Animated, 'spring');
    const { rerender, sayfa } = ciz('katli');
    expect(sayfa()).toBe(Y.tam - Y.katli);
    rerender(
      <AltSayfa hal="yari" onHal={() => undefined} yukseklik={Y} ust={<Text>ust</Text>}>
        <Text>govde</Text>
      </AltSayfa>,
    );
    expect(sayfa()).toBe(Y.tam - Y.yari);
    rerender(
      <AltSayfa hal="tam" onHal={() => undefined} yukseklik={Y} ust={<Text>ust</Text>}>
        <Text>govde</Text>
      </AltSayfa>,
    );
    expect(sayfa()).toBe(0);
    expect(yay).not.toHaveBeenCalled();
  });
});
