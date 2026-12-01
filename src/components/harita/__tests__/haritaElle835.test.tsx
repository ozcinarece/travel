// #835 KK3: native haritada "elle gezinme" kapısı — yalnız parmak hareketi (`isGesture`) ve anlamlı kaydırma / yakınlaştırma
// (`elleMi`) `onElle` üretir; programla kamera (fitToCoordinates, animateCamera) ve küçük kıpırdama üretmez. `onElle`,
// aynı olaydaki `onBolgeDegisti`'den önce çağrılır (HaritaListe önce seçimi kaldırır, sonra alanı süzer).
import { describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { Harita } from '../Harita.native';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
type Bolge = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
const mockProps: { son: { onRegionChangeStart?: (b: Bolge, d?: { isGesture: boolean }) => void; onRegionChangeComplete?: (b: Bolge) => void } } = { son: {} };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = (p: { children?: unknown }) => {
    mockProps.son = p as never;
    return <View>{p.children as never}</View>;
  };
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker: Bos, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const BAS: Bolge = { latitude: 40.7, longitude: 31.6, latitudeDelta: 0.05, longitudeDelta: 0.05 };

function kur() {
  const olaylar: string[] = [];
  render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} onElle={() => olaylar.push('elle')} onBolgeDegisti={() => olaylar.push('bolge')} />);
  const hareket = (son: Bolge, isGesture: boolean) =>
    act(() => {
      mockProps.son.onRegionChangeStart?.(BAS, { isGesture });
      mockProps.son.onRegionChangeComplete?.(son);
    });
  return { olaylar, hareket };
}

describe('#835 KK3 elle gezinme kapısı (native)', () => {
  it('programla kamera hareketi (isGesture yok) elle sayılmaz', () => {
    const { olaylar, hareket } = kur();
    hareket({ ...BAS, latitude: 40.75 }, false);
    expect(olaylar).toEqual(['bolge']);
  });

  it('parmakla anlamlı kaydırma elle sayılır; onElle onBolgeDegisti\'den önce', () => {
    const { olaylar, hareket } = kur();
    hareket({ ...BAS, latitude: 40.72 }, true);
    expect(olaylar).toEqual(['elle', 'bolge']);
  });

  it('parmakla yakınlaştırma elle sayılır', () => {
    const { olaylar, hareket } = kur();
    hareket({ ...BAS, latitudeDelta: 0.02, longitudeDelta: 0.02 }, true);
    expect(olaylar).toEqual(['elle', 'bolge']);
  });

  it('küçük kıpırdama (eşik altı) elle sayılmaz', () => {
    const { olaylar, hareket } = kur();
    hareket({ ...BAS, latitude: 40.7001 }, true);
    expect(olaylar).toEqual(['bolge']);
  });
});
