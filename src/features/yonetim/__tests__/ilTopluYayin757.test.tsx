import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import IlOnerileriSayfasi from '@/app/(yonetim)/yonetim/(panel)/il-onerileri';
import { ty } from '@/features/yonetim/metin';

const mockToplu = jest.fn(async (..._: unknown[]) => 2);
let mockTaslak: string[] = ['bolu', 'duzce'];
let mockTaze: string[] | null = null;

jest.mock('expo-router', () => ({
  router: { setParams: jest.fn() },
  useLocalSearchParams: () => ({ il: 'bolu' }),
  usePathname: () => '/yonetim/il-onerileri',
}));
jest.mock('@/components/yonetim/Kabuk', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({ eylemler, children }: { eylemler?: React.ReactNode; children?: React.ReactNode }) => (
      <View>
        {eylemler}
        {children}
      </View>
    ),
    Aciklama: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});
// Arama: Google önerisinin adı (Autocomplete) bu satırda gelir; sayfa onu saklamamalı.
jest.mock('@/components/yonetim/gezi/MekanArama', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MekanArama: ({ onKimlik, onKimlikBirak }: { onKimlik: (y: { place_id: string; tip: string | null }) => void; onKimlikBirak?: () => void }) => (
      <>
        <Pressable accessibilityRole="button" onPress={() => onKimlik({ place_id: 'ChIJ-test', tip: 'park' })}>
          <Text>öneri</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onKimlikBirak?.()}>
          <Text>metni değiştir</Text>
        </Pressable>
      </>
    ),
  };
});
// #1318: fotoğraf adayları kendi testinde (YerFotoAdaylari1318); burada Supabase'e gitmesin.
jest.mock('@/components/yonetim/il/YerFotoAdaylari', () => ({ YerFotoAdaylari: () => null }));
jest.mock('@/features/yonetim/geziSorgulari', () => ({ useYonetimSehirleri: () => ({ data: [] }) }));
jest.mock('@/features/yonetim/ilOneriSorgulari', () => ({
  IL_LISTELERI: ['il-listeleri'],
  ilOnerileriAnahtari: (s: string) => ['il-oneriler', s],
  useIlListeleri: () => ({ data: [{ il_slug: 'bolu', il: 'Bolu', yayinda: false, degistiren: 'rehber', degisti_at: null }] }),
  useIlOnerileri: () => ({ data: [] }),
  useIlMerkezSatirlari: () => ({ data: undefined }),
  ilOneriEkle: jest.fn(),
  ilListeleriniYayinla: (...a: unknown[]) => mockToplu(...a),
  useYayinlanabilirIller: () => ({ data: mockTaslak, refetch: async () => ({ data: mockTaze ?? mockTaslak, isError: false }) }),
  ilListesiYayinla: jest.fn(),
  ilOneriGuncelle: jest.fn(),
  ilOneriSil: jest.fn(),
  ilOneriSirala: jest.fn(),
}));

// #757: BO › İl önerileri, taslakta bekleyen ve görünür yeri olan bütün il listeleri tek işlemle yayına girer.
describe('İl önerileri: taslakları toplu yayınla (#757)', () => {
  const onay = jest.fn(() => true);
  beforeEach(() => {
    mockToplu.mockClear();
    onay.mockClear();
    onay.mockReturnValue(true);
    mockTaslak = ['bolu', 'duzce'];
    mockTaze = null;
    mockToplu.mockImplementation(async () => 2);
    (globalThis as { window: { confirm?: unknown } }).window.confirm = onay;
  });

  it('KK1–KK2, KK4: düğme N ile görünür; onaylanınca tek çağrıyla yayınlanır, sonuç yazılır', async () => {
    const { getByRole, findByText } = sayfa();
    fireEvent.press(getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    await waitFor(() => expect(mockToplu).toHaveBeenCalledTimes(1));
    expect(onay).toHaveBeenCalledWith(ty('ilOneri.topluOnay', { n: 2 }));
    expect(mockToplu.mock.calls[0][0]).toEqual(['bolu', 'duzce']);
    expect(await findByText(ty('ilOneri.topluSonuc', { n: 2 }))).toBeTruthy();
    // KK4: tek il "Yayınla" düğmesi yerinde.
    expect(getByRole('button', { name: ty('ilOneri.yayinla') })).toBeTruthy();
  });

  it('KK2: onay verilmezse hiçbir şey yayınlanmaz', async () => {
    onay.mockReturnValue(false);
    const { getByRole, queryByText } = sayfa();
    fireEvent.press(getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    await waitFor(() => expect(onay).toHaveBeenCalled());
    expect(mockToplu).not.toHaveBeenCalled();
    expect(queryByText(ty('ilOneri.topluSonuc', { n: 2 }))).toBeNull();
  });

  it('hata olursa sonuç yerine "kaydedilemedi" çıkar', async () => {
    mockToplu.mockImplementationOnce(async () => {
      throw new Error('ag');
    });
    const { getByRole, findByText, queryByText } = sayfa();
    fireEvent.press(getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    await findByText(ty('ilOneri.kaydedilemedi'));
    expect(queryByText(ty('ilOneri.topluSonuc', { n: 2 }))).toBeNull();
  });

  it('onaydan önce liste tazelenir: bu arada boşalan il yayına gönderilmez', async () => {
    mockTaze = ['bolu'];
    mockToplu.mockImplementation(async () => 1);
    const { getByRole, findByText } = sayfa();
    fireEvent.press(getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    await waitFor(() => expect(mockToplu).toHaveBeenCalledTimes(1));
    expect(onay).toHaveBeenCalledWith(ty('ilOneri.topluOnay', { n: 1 }));
    expect(mockToplu.mock.calls[0][0]).toEqual(['bolu']);
    expect(await findByText(ty('ilOneri.topluSonuc', { n: 1 }))).toBeTruthy();
  });

  it('0 il yayınlanırsa başarı yazılmaz, eksikse ayrı metin çıkar', async () => {
    mockToplu.mockImplementationOnce(async () => 0);
    const ilk = sayfa();
    fireEvent.press(ilk.getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    await ilk.findByText(ty('ilOneri.kaydedilemedi'));
    ilk.unmount();
    mockToplu.mockImplementationOnce(async () => 1);
    const ikinci = sayfa();
    fireEvent.press(ikinci.getByRole('button', { name: ty('ilOneri.topluYayinla', { n: 2 }) }));
    expect(await ikinci.findByText(ty('ilOneri.topluEksik', { n: 1, m: 2 }))).toBeTruthy();
  });

  it('KK1: yayınlanacak taslak yoksa düğme yok', () => {
    mockTaslak = [];
    const { queryByRole } = sayfa();
    expect(queryByRole('button', { name: /Taslakları yayınla/ })).toBeNull();
  });
});

function sayfa() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })}>
      <IlOnerileriSayfasi />
    </QueryClientProvider>,
  );
}
