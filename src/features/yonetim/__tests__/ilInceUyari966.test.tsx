import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';

import IlOnerileriSayfasi from '@/app/(yonetim)/yonetim/(panel)/il-onerileri';
import type { IlOneri, MerkezSatiri } from '@/features/yonetim/ilOneri';
import { ty } from '@/features/yonetim/metin';

const merkezde = (n: number): MerkezSatiri[] => Array.from({ length: n }, (_, i) => ({ merkeze_km: 4, place_id: `p${i}`, osm: null, gorunur: true }));
// Açık il (Bolu) kendi satırlarından sayılır: 14 merkezde + 10 ilçede.
const mockBolu: IlOneri[] = Array.from({ length: 24 }, (_, i) => ({
  id: `y${i}`,
  il_slug: 'bolu',
  sira: i + 1,
  ad: `Yer ${i + 1}`,
  kategori: 'doga',
  amaclar: [],
  ilce: i < 14 ? 'Merkez' : 'Mudurnu',
  merkeze_km: i < 14 ? 3 : 40,
  neden: null,
  place_id: `b${i}`,
  osm: null,
  gorunur: true,
}));
const mockMerkez = new Map<string, MerkezSatiri[]>([
  ['bolu', merkezde(20)],
  ['sinop', merkezde(10)],
  ['sivas', merkezde(15)],
  ['rize', merkezde(14)],
]);

jest.mock('expo-router', () => ({
  router: { setParams: jest.fn() },
  useLocalSearchParams: () => ({ il: 'bolu' }),
  usePathname: () => '/yonetim/il-onerileri',
}));
jest.mock('@/components/yonetim/Kabuk', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({ rozet, children }: { rozet?: React.ReactNode; children?: React.ReactNode }) => (
      <View>
        {rozet}
        {children}
      </View>
    ),
    Aciklama: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});
jest.mock('@/components/yonetim/gezi/MekanArama', () => ({ MekanArama: () => null }));
jest.mock('@/components/yonetim/il/IlOneriTablosu', () => ({ IlOneriTablosu: () => null }));
jest.mock('@/components/yonetim/il/YerFotoAdaylari', () => ({ YerFotoAdaylari: () => null }));
jest.mock('@/features/yonetim/geziSorgulari', () => ({ useYonetimSehirleri: () => ({ data: [] }) }));
jest.mock('@/features/yonetim/ilOneriSorgulari', () => ({
  IL_LISTELERI: ['il-listeleri'],
  ilOnerileriAnahtari: (s: string) => ['il-oneriler', s],
  useIlListeleri: () => ({
    data: ['bolu', 'rize', 'sinop', 'sivas'].map((s) => ({ il_slug: s, il: s[0].toUpperCase() + s.slice(1), yayinda: false, degistiren: 'rehber', degisti_at: '2026-12-13T10:00:00Z' })),
  }),
  useIlOnerileri: () => ({ data: mockBolu }),
  useIlMerkezSatirlari: () => ({ data: mockMerkez }),
  useYayinlanabilirIller: () => ({ data: [] }),
  ilOneriEkle: jest.fn(),
  ilListesiYayinla: jest.fn(),
  ilListeleriniYayinla: jest.fn(),
  ilOneriGuncelle: jest.fn(),
  ilOneriSil: jest.fn(),
  ilOneriSirala: jest.fn(),
}));

// #966 KK4: il seçicide ve özet satırında eşiği tutmayan ile " · ince (Merkez n/15)".
describe('İl önerileri: "ince" uyarısı (#966 KK4)', () => {
  const sayfa = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <IlOnerileriSayfasi />
      </QueryClientProvider>,
    );

  it('il seçici: eşiğin altındaki ilde uyarı var; eşikteki ve istisna ilde yok', () => {
    const { UNSAFE_root } = sayfa();
    const secici = UNSAFE_root.find((n) => (n.type as unknown) === 'select' && n.props['aria-label'] === ty('ilOneri.il'));
    const secenekler = Object.fromEntries(secici.findAll((n) => (n.type as unknown) === 'option').map((n) => [n.props.value as string, n.props.children as string]));
    expect(secenekler).toEqual({
      bolu: 'Bolu · ince (Merkez 14/15)',
      rize: 'Rize',
      sinop: 'Sinop · ince (Merkez 10/15)',
      sivas: 'Sivas',
    });
  });

  it('özet satırı: açık ilin kendi satırlarından sayılır, sonuna uyarı eklenir', () => {
    const { getByText } = sayfa();
    expect(getByText(/^24 yer · 24 görünür · taslak, son değişiklik .* · ince \(Merkez 14\/15\)$/)).toBeTruthy();
  });
});
