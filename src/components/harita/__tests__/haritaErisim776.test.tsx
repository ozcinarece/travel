// #776 KK5 (#758 KK13 takibi): native haritada numaralı haplar, listedeki haplar, gün daireleri ve kümeler ekran okuyucuda
// okunur — `accessible` + `accessibilityLabel` Marker'da (görünümlü işaretçide de PNG işaretçisinde de). Nokta ve ad
// işaretçisi okunmaz. Web'deki karşılık (`title`, `pinErisimEtiketi`) aynı metinden.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { pinErisimEtiketi } from '@/features/yerler/yerEkleV18';
import { t } from '@/i18n';

import { Harita } from '../Harita.native';
import type { HaritaPini } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
// Harita: MapView çocuklarını çizer; Marker, aldığı özelliklerle bir View (pin kimliği koordinattan okunur).
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  const Marker = ({ children, coordinate, accessible, accessibilityLabel, image }: { children?: unknown; coordinate: { latitude: number }; accessible?: boolean; accessibilityLabel?: string; image?: unknown }) => (
    <View testID={`isaretci-${coordinate.latitude}${image ? '-png' : ''}`} accessible={accessible} accessibilityLabel={accessibilityLabel}>
      {children as never}
    </View>
  );
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const merkez = { lat: 40.7, lng: 31.6 };
const pin = (lat: number, p: Partial<HaritaPini>): HaritaPini => ({ id: `p${lat}`, konum: { lat, lng: 31.6 }, renk: '#152a6b', ...p });

describe('#776 KK5 native pin erişilebilirliği', () => {
  it('hap "{N}, {ad}", listedeki "{ad}, listende", gün dairesi "{N}. gün, {sıra}. durak, {ad}", küme "{N} yer, yakınlaştırmak için dokun"', () => {
    const pinler: HaritaPini[] = [
      pin(40.701, { id: 'o:a', tur: 'hap', hapRozet: 'numara', etiket: '3', hapMetin: 'Yedigöller' }),
      pin(40.702, { id: 'm:b', tur: 'hap', hapRozet: 'tik', hapMetin: 'Gölcük' }),
      pin(40.703, { id: 'g:c', tur: 'gun', etiket: '2', erisim: t('kesfet.v18.gunEtiket', { gun: 1, n: 2, ad: 'Abant Gölü' }) }),
      pin(40.704, { id: 'kume:d', tur: 'kume', etiket: '4' }),
      pin(40.705, { id: 'o:e', tur: 'nokta' }),
    ];
    const { getByTestId, getByLabelText } = render(<Harita merkez={merkez} zoom={14} pinler={pinler} />);
    expect(getByLabelText('3, Yedigöller')).toBeTruthy();
    expect(getByLabelText('Gölcük, listende')).toBeTruthy();
    expect(getByLabelText('1. gün, 2. durak, Abant Gölü')).toBeTruthy();
    expect(getByLabelText('4 yer, yakınlaştırmak için dokun')).toBeTruthy();
    for (const lat of [40.701, 40.702, 40.703]) expect(getByTestId(`isaretci-${lat}`).props.accessible).toBe(true);
    // Küme hazır PNG işaretçisi (görünüm yakalaması yok) ama yine okunur.
    expect(getByTestId('isaretci-40.704-png').props.accessibilityLabel).toBe('4 yer, yakınlaştırmak için dokun');
    // Nokta metinsiz: ekran okuyucuya ayrı öğe değil.
    const nokta = getByTestId('isaretci-40.705-png');
    expect(nokta.props.accessible).toBeUndefined();
    expect(nokta.props.accessibilityLabel).toBeUndefined();
    // Web'in `title`'ı aynı metin.
    expect(pinErisimEtiketi(pinler[0])).toBe('3, Yedigöller');
  });
});
