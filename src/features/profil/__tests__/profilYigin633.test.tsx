// #633 (kanvas `Profil_v12_Kendi`): kendi profilinde alt boşluk güvenli alanla (KK1), `(tabs)` yığınının çapası `(menu)` (KK2), başka derin bağlantılar bozulmaz (KK3), profile
// beş girişten açılış kalıcı test (KK4). `(tabs)/_layout` gerçek dosyadan gelir (`unstable_settings` dahil); seyahat
// `seyahat/[id]` yığını › `(sekmeler)` sekmeleriyle `src/app`'teki gibi kurulur.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Stack, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { renderRouter, screen } from 'expo-router/testing-library';
import { act, fireEvent } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';

import { kendiAltBosluk, profilGeri } from '@/components/profil/ProfilV12';
import { acilisKarariAl, acilisKarariniSifirla, useArkaPlandaKurulumBekcisi } from '@/lib/acilis';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const tabsYigini = require('@/app/(tabs)/_layout') as { default: () => React.JSX.Element; unstable_settings: object };

const Profil = () => (
  <View>
    <Text>profil</Text>
    <Pressable testID="profil-geri" onPress={profilGeri} />
  </View>
);
// Keşfet: gerçek ekrandaki sırayla önce bekçi, sonra açılış kuralı (gezi günü: Gezi'ye push, `(menu)/index.tsx`).
const Kesfet = () => {
  useArkaPlandaKurulumBekcisi();
  useEffect(() => {
    if (acilisKarariAl()) router.push({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 'aktif' } } as never);
  }, []);
  return <Text>kesfet</Text>;
};
const yigin = () => <Stack screenOptions={{ headerShown: false }} />;

const kur = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: yigin,
      '(tabs)/_layout': tabsYigini,
      '(tabs)/(menu)/_layout': () => <Tabs screenOptions={{ headerShown: false }} backBehavior="initialRoute" tabBar={() => <Text testID="alt-menu">menu</Text>} />,
      '(tabs)/(menu)/index': Kesfet,
      '(tabs)/(menu)/seyahatler': () => <Text>gezilerim</Text>,
      '(tabs)/(menu)/arkadaslar': () => <Text>arkadaslar</Text>,
      '(tabs)/yeni': () => <Text>sihirbaz</Text>,
      '(tabs)/kaydettiklerim': () => <Text>kaydettiklerim</Text>,
      '(tabs)/profil': Profil,
      'seyahat/[id]/_layout': yigin,
      'seyahat/[id]/(sekmeler)/_layout': () => <Tabs screenOptions={{ headerShown: false }} tabBar={() => null} />,
      'seyahat/[id]/(sekmeler)/gezi': () => <Text>gezi</Text>,
      'seyahat/[id]/(sekmeler)/sohbet': () => <Text>sohbet</Text>,
      'seyahat/[id]/listem': () => <Text>listem</Text>,
      'kisi/[id]': () => <Text>kisi</Text>,
      'r/[token]': () => <Text>davet</Text>,
      'r/g/[token]': () => <Text>paylasim</Text>,
    },
    { initialUrl },
  );

// Gezi günü değilken açılış kuralı tüketilmiş sayılır (testlerin çoğu); gezi günü testleri bayrağı yeniden açar.
beforeEach(() => {
  acilisKarariniSifirla();
  acilisKarariAl();
});

describe('#633 KK1 · alt boşluk güvenli alanla', () => {
  it('çubuk yoksa kanvastaki 40, iPhone çubuğunda (34) 50', () => {
    expect(kendiAltBosluk(0)).toBe(40);
    expect(kendiAltBosluk(24)).toBe(40);
    expect(kendiAltBosluk(34)).toBe(50);
  });
});

describe('#633 KK2 · soğuk açılışta geri Keşfet\'e', () => {
  it('çapa gerçek yığın dosyasında `(menu)`', () => {
    expect(tabsYigini.unstable_settings).toEqual({ anchor: '(menu)' });
  });

  it('doğrudan /profil: Android geri tuşu (yığın geri) Keşfet\'e gider', () => {
    const e = kur('/profil');
    expect(screen.getByText('profil')).toBeTruthy();
    expect(router.canGoBack()).toBe(true);
    act(() => router.back());
    expect(e.getPathname()).toBe('/');
    expect(screen.getByText('kesfet')).toBeTruthy();
  });

  it('doğrudan /profil: ekrandaki ok da aynı yere, Keşfet\'e gider (yığın geri, replace değil)', () => {
    const e = kur('/profil');
    expect(router.canGoBack()).toBe(true);
    fireEvent.press(screen.getByTestId('profil-geri'));
    expect(e.getPathname()).toBe('/');
    expect(screen.getByText('kesfet')).toBeTruthy();
  });
});

describe('#633 KK3 · başka derin bağlantılar', () => {
  it('/kaydettiklerim açılır; geri Keşfet\'e', () => {
    const e = kur('/kaydettiklerim');
    expect(screen.getByText('kaydettiklerim')).toBeTruthy();
    act(() => router.back());
    expect(e.getPathname()).toBe('/');
  });

  it('/kisi/[id] kök yığında açılır, çapa onu etkilemez', () => {
    const e = kur('/kisi/k1');
    expect(e.getPathname()).toBe('/kisi/k1');
    expect(screen.getByText('kisi')).toBeTruthy();
    expect(screen.queryByText('kesfet')).toBeNull();
  });

  it('davet linki /r/[token] açılır, çapa onu etkilemez', () => {
    const e = kur('/r/t1');
    expect(e.getPathname()).toBe('/r/t1');
    expect(screen.getByText('davet')).toBeTruthy();
    expect(screen.queryByText('kesfet')).toBeNull();
  });

  it('paylaşılan gezi linki /r/g/[token] açılır, çapa onu etkilemez', () => {
    const e = kur('/r/g/t2');
    expect(e.getPathname()).toBe('/r/g/t2');
    expect(screen.getByText('paylasim')).toBeTruthy();
    expect(screen.queryByText('kesfet')).toBeNull();
  });
});

describe('#633 KK3 · gezi gününde altta kurulan Keşfet açılan ekranı oynatmaz', () => {
  it.each([
    ['/profil', 'profil'],
    ['/yeni', 'sihirbaz'],
    ['/kaydettiklerim', 'kaydettiklerim'],
  ])('doğrudan %s: ekran yerinde kalır, Gezi itilmez', (url, metin) => {
    acilisKarariniSifirla();
    const e = kur(url);
    expect(e.getPathname()).toBe(url);
    expect(screen.getByText(metin)).toBeTruthy();
    act(() => router.back());
    expect(e.getPathname()).toBe('/');
  });

  it('normal açılışta (Keşfet odakta) kural eskisi gibi Gezi\'ye götürür', () => {
    acilisKarariniSifirla();
    const e = kur('/');
    expect(e.getPathname()).toBe('/seyahat/aktif/gezi');
  });
});

describe('#633 KK4 · profile beş girişten açılış, geri açıldığı ekrana', () => {
  const profileGecVeDon = (e: ReturnType<typeof kur>, onceki: string, metin: string) => {
    act(() => router.navigate('/(tabs)/profil'));
    expect(e.getPathname()).toBe('/profil');
    expect(screen.queryByTestId('alt-menu')).toBeNull();
    act(() => router.back());
    expect(e.getPathname()).toBe(onceki);
    expect(screen.getByText(metin)).toBeTruthy();
  };

  it('Keşfet (sağ üstteki yuvarlak)', () => {
    const e = kur();
    profileGecVeDon(e, '/', 'kesfet');
  });

  it('Arkadaşlar sekmesi', () => {
    const e = kur();
    act(() => router.navigate('/(tabs)/(menu)/arkadaslar'));
    expect(e.getPathname()).toBe('/arkadaslar');
    profileGecVeDon(e, '/arkadaslar', 'arkadaslar');
  });

  it('sihirbaz (Bunu seç çekmecesi)', () => {
    const e = kur();
    act(() => router.push('/(tabs)/yeni'));
    expect(e.getPathname()).toBe('/yeni');
    profileGecVeDon(e, '/yeni', 'sihirbaz');
  });

  it('seyahat sohbeti (grup penceresi)', () => {
    const e = kur();
    act(() => router.push({ pathname: '/seyahat/[id]/sohbet', params: { id: 'a' } } as never));
    expect(e.getPathname()).toBe('/seyahat/a/sohbet');
    profileGecVeDon(e, '/seyahat/a/sohbet', 'sohbet');
  });

  it('Listem (grup penceresi)', () => {
    const e = kur();
    act(() => router.push({ pathname: '/seyahat/[id]/listem', params: { id: 'a' } } as never));
    expect(e.getPathname()).toBe('/seyahat/a/listem');
    profileGecVeDon(e, '/seyahat/a/listem', 'listem');
  });
});
