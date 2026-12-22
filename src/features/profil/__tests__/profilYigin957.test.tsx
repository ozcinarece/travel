// #957 (#956 / #934 küçükleri): "Eşya listeme git" kilidi gezinmeye bağlı (KK1); parametresiz ya da geçersiz `sekme` ile
// itilen kendi profili son sekme kaydını okumaz, yazmaz (KK2); gerçek yığında çantadan itilen profilde Geziler'e geçip Geri
// dönünce Profil sekmesi önceki sekmesinde (KK3). `(tabs)/profil` ve `kisi/[id]` `src/app`'teki gerçek dosyalardan, itme ve Geri
// gerçek yönlendiriciyle; yığın düzeni sade (`(menu)` sekmeleri `profilYigin633`'te). Çantanın kancayı çağırdığı `cantaAkisi`'nde.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Pressable, Text, View } from 'react-native';

import type { ProfilOzeti } from '@/features/profil/profilV12';
import { cantamaGit, itmeKilidiniSifirla, useCantamaGitKilidi } from '@/features/profil/cantamaGit';
import { profilSekmeAnahtari, sonSekmeSifirla } from '@/features/profil/sonSekme';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
let mockOzet: ProfilOzeti | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(async () => ({ data: mockOzet, error: null })), from: jest.fn(), functions: { invoke: jest.fn() } },
}));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfilGuncelle: () => ({ mutate: jest.fn() }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ece' } } }) }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));
jest.mock('@/features/canta/sorgular', () => ({ useEsyalar: () => ({ data: [{ id: 1 }] }) }));
jest.mock('@/components/canta/EsyaListem', () => ({
  EsyaListem: () => {
    const { Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
    return jest.requireActual<typeof import('react')>('react').createElement(T, null, 'esya-listem');
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ProfilEkrani = (require('@/app/(tabs)/profil') as { default: () => React.JSX.Element | null }).default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const KisiEkrani = (require('@/app/kisi/[id]') as { default: () => React.JSX.Element | null }).default;

const kendi: ProfilOzeti = {
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'friends',
  harita_acik: true,
  gidilen: [14],
  istek: [],
  benim_istek: null,
  yol_arkadasi: 2,
  rozetler: { lezzet: 0, doga: 0, kultur: 0, ekip: 0, planci: 0 },
  geziler: [],
};

let istemci: QueryClient | undefined;
afterEach(async () => {
  istemci?.clear();
  mockOzet = null;
  sonSekmeSifirla();
  itmeKilidiniSifirla();
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

const yigin = () => <Stack screenOptions={{ headerShown: false }} />;
// Gerçek çanta ekranı gibi: kilit kancası ve "Eşya listeme git".
const Canta = () => {
  useCantamaGitKilidi();
  return (
    <View>
      <Text>canta</Text>
      <Pressable testID="listeme-git" onPress={() => cantamaGit('ece', { it: true })} />
    </View>
  );
};

const kur = (initialUrl = '/') => {
  mockOzet = kendi;
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const c = istemci;
  return renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={c}>
          <Stack screenOptions={{ headerShown: false }} />
        </QueryClientProvider>
      ),
      '(tabs)/_layout': yigin,
      '(tabs)/index': () => <Text>kesfet</Text>,
      '(tabs)/profil': ProfilEkrani,
      'seyahat/[id]/_layout': yigin,
      'seyahat/[id]/index': () => <Text>gezi</Text>,
      'seyahat/[id]/canta': Canta,
      'kisi/[id]': KisiEkrani,
    },
    { initialUrl },
  );
};

/** Yığında birden çok profil çizili olabilir: en üstteki (son çizilen) ekran. */
const ustteki = (id: string) => screen.getAllByTestId(id).at(-1)!;
const secili = (id: string) => ustteki(id).props.accessibilityState;

describe('#957 KK1 · Eşya listeme git kilidi gezinmeye bağlı', () => {
  it('yavaş cihaz: itilen profil açıkken süre geçse de ikinci basış ikinci profil itmez', async () => {
    // `renderRouter` sahte saatleri açar; saat `setSystemTime` ile ilerletilir.
    const e = kur();
    const t0 = Date.now();
    act(() => router.push('/seyahat/t1/canta'));
    const it_ = jest.spyOn(router, 'push');
    act(() => fireEvent.press(screen.getByTestId('listeme-git')));
    expect(e.getPathname()).toBe('/kisi/ece');
    // Geçiş 800 ms'yi aştı; çanta odakta değil, kilit hâlâ kapalı.
    jest.setSystemTime(t0 + 5_000);
    act(() => cantamaGit('ece', { it: true }));
    expect(it_).toHaveBeenCalledTimes(1);
    expect(e.getPathname()).toBe('/kisi/ece');
    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
  });

  it("800 ms içinde Geri dönüp yeniden basmak yutulmaz: çanta odaklanınca kilit açılır", async () => {
    const e = kur();
    const t0 = Date.now();
    jest.setSystemTime(t0);
    act(() => router.push('/seyahat/t1/canta'));
    const it_ = jest.spyOn(router, 'push');
    act(() => fireEvent.press(screen.getByTestId('listeme-git')));
    expect(e.getPathname()).toBe('/kisi/ece');
    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
    // Saat ilerlemedi (aynı 800 ms penceresi); basış yine iter.
    jest.setSystemTime(t0 + 100);
    act(() => fireEvent.press(screen.getAllByTestId('listeme-git').at(-1)!));
    expect(it_).toHaveBeenCalledTimes(2);
    expect(e.getPathname()).toBe('/kisi/ece');
  });
});

describe('#957 KK2 · parametresiz itilen kendi profili kaydı okumaz, yazmaz', () => {
  it.each([['/kisi/ece'], ['/kisi/ece?sekme=yok']])('%s Özet ile açılır; sekme değiştirmek kaydı yazmaz', async (adres) => {
    await AsyncStorage.setItem(profilSekmeAnahtari('ece'), 'geziler');
    kur(adres);
    await waitFor(() => expect(secili('profil-sekme-ozet')).toEqual({ selected: true }));
    await act(async () => {
      fireEvent.press(ustteki('profil-sekme-cantam'));
    });
    expect(secili('profil-sekme-cantam')).toEqual({ selected: true });
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('geziler');
  });

  it('Profil sekmesi (`/(tabs)/profil`) kaydı okumaya ve yazmaya devam eder', async () => {
    await AsyncStorage.setItem(profilSekmeAnahtari('ece'), 'geziler');
    kur('/profil');
    await waitFor(() => expect(secili('profil-sekme-geziler')).toEqual({ selected: true }));
    await act(async () => {
      fireEvent.press(ustteki('profil-sekme-cantam'));
    });
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('cantam'));
  });
});

describe('#957 KK3 · gerçek yığın: çantadan itilen profilde sekme değişir, Profil sekmesi değişmez', () => {
  it("Profil Çantam'da; çantadan itilen profilde Geziler'e geç, Geri, Profil sekmesi hâlâ Çantam", async () => {
    const e = kur('/profil');
    await waitFor(() => expect(secili('profil-sekme-ozet')).toEqual({ selected: true }));
    await act(async () => {
      fireEvent.press(ustteki('profil-sekme-cantam'));
    });
    await waitFor(async () => expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('cantam'));

    act(() => router.push('/seyahat/t1/canta'));
    act(() => fireEvent.press(screen.getByTestId('listeme-git')));
    expect(e.getPathname()).toBe('/kisi/ece');
    await waitFor(() => expect(secili('profil-sekme-cantam')).toEqual({ selected: true }));
    await act(async () => {
      fireEvent.press(ustteki('profil-sekme-geziler'));
    });
    expect(secili('profil-sekme-geziler')).toEqual({ selected: true });

    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
    act(() => router.back());
    expect(e.getPathname()).toBe('/profil');
    expect(secili('profil-sekme-cantam')).toEqual({ selected: true });
    expect(await AsyncStorage.getItem(profilSekmeAnahtari('ece'))).toBe('cantam');
  });
});
