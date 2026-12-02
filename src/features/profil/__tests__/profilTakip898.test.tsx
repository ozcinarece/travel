// #898 (#893 takibi): "Eşya listeme git" çantaya geri döner (KK1); boş alana dokununca klavye kapanır (KK5, yardımcı); tablonun
// alt boşluğu klavyeyle artar (KK6, hesap); seçim menüsü seçili satırı bildirir (KK7). Ekran akışları `cantaAkisi` ve
// `profilGeziler869`'da.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Stack, router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { tabloAltBoslugu } from '@/components/canta/EsyaListem';
import { SecimMenusu, secenekDurumu } from '@/components/program/SecimMenusu';
import { cantamaGit, ITME_KILIDI_MS, itmeKilidiniSifirla } from '@/features/profil/cantamaGit';
import { sonSekmeSifirla } from '@/features/profil/sonSekme';
import { klavyeyiKapatanAlan } from '@/lib/klavye';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

afterEach(() => {
  sonSekmeSifirla();
  itmeKilidiniSifirla();
  jest.restoreAllMocks();
});

const yigin = () => <Stack screenOptions={{ headerShown: false }} />;
const Canta = () => (
  <View>
    <Text>canta</Text>
    <Pressable testID="listeme-git" onPress={() => cantamaGit('ece', { it: true })} />
  </View>
);

const kur = () =>
  renderRouter(
    {
      _layout: yigin,
      '(tabs)/_layout': yigin,
      '(tabs)/index': () => <Text>kesfet</Text>,
      '(tabs)/profil': () => <Text>profil</Text>,
      'seyahat/[id]/_layout': yigin,
      'seyahat/[id]/index': () => <Text>gezi</Text>,
      'seyahat/[id]/canta': Canta,
      'kisi/[id]': () => <Text>kisi</Text>,
    },
    { initialUrl: '/' },
  );

describe('#898 KK1 · Eşya listeme git çantaya geri döner', () => {
  it('çantadan profil (Çantam) yığına itilir; Geri çantaya döner, gezi ekranları kapanmaz', () => {
    const e = kur();
    act(() => router.push('/seyahat/t1'));
    act(() => router.push('/seyahat/t1/canta'));
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
    act(() => fireEvent.press(screen.getByTestId('listeme-git')));
    expect(e.getPathname()).toBe('/kisi/ece');
    expect(e.getSearchParams()).toEqual(expect.objectContaining({ sekme: 'cantam' }));
    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1');
  });

  it('oturum yoksa ya da eski adresten gelince profil sekmesine gider (değişmedi)', () => {
    const navigate = jest.spyOn(router, 'navigate').mockImplementation(() => undefined);
    const replace = jest.spyOn(router, 'replace').mockImplementation(() => undefined);
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    cantamaGit(undefined, { it: true });
    expect(navigate).toHaveBeenLastCalledWith('/(tabs)/profil');
    cantamaGit('ece', { yerine: true });
    expect(replace).toHaveBeenLastCalledWith('/(tabs)/profil');
    cantamaGit('ece', { it: true });
    expect(push).toHaveBeenLastCalledWith({ pathname: '/kisi/[id]', params: { id: 'ece', sekme: 'cantam' } });
  });
});

describe('#934 KK2 · Eşya listeme git çift basış', () => {
  it('hızlı iki basış tek profil iter; Geri bir kez çantaya döner', () => {
    const e = kur();
    act(() => router.push('/seyahat/t1'));
    act(() => router.push('/seyahat/t1/canta'));
    act(() => {
      fireEvent.press(screen.getByTestId('listeme-git'));
      fireEvent.press(screen.getByTestId('listeme-git'));
    });
    expect(e.getPathname()).toBe('/kisi/ece');
    act(() => router.back());
    expect(e.getPathname()).toBe('/seyahat/t1/canta');
  });

  it('kilit gezinme süresince; süre geçince yeni basış yine iter', () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    const simdi = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    cantamaGit('ece', { it: true });
    cantamaGit('ece', { it: true });
    expect(push).toHaveBeenCalledTimes(1);
    simdi.mockReturnValue(10_000 + ITME_KILIDI_MS - 1);
    cantamaGit('ece', { it: true });
    expect(push).toHaveBeenCalledTimes(1);
    simdi.mockReturnValue(10_000 + ITME_KILIDI_MS);
    cantamaGit('ece', { it: true });
    expect(push).toHaveBeenCalledTimes(2);
    // Cihaz saati geri alınırsa kilit açılır (düğme ölü kalmaz).
    simdi.mockReturnValue(5_000);
    cantamaGit('ece', { it: true });
    expect(push).toHaveBeenCalledTimes(3);
  });
});

describe('#898 KK5 · boş alana dokununca klavye kapanır', () => {
  it('kimsenin almadığı dokunuşu alır ve klavyeyi kapatır; içindeki düğme dokunuşu kendisi alır', () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const bas = jest.fn();
    const e = render(
      <View testID="alan" {...klavyeyiKapatanAlan}>
        <Pressable testID="dugme" onPress={bas} />
      </View>,
    );
    const alan = e.getByTestId('alan');
    expect(alan.props.onStartShouldSetResponder()).toBe(true);
    fireEvent(alan, 'responderRelease');
    expect(kapat).toHaveBeenCalledTimes(1);
    fireEvent.press(e.getByTestId('dugme'));
    expect(bas).toHaveBeenCalledTimes(1);
    expect(kapat).toHaveBeenCalledTimes(1);
  });
});

describe('#898 KK6 · tablonun alt boşluğu klavyeyle artar', () => {
  it('klavye kapalıyken güvenli alan; açıkken klavyenin örttüğü kadar fazla; bant varken bandın üstünde', () => {
    expect(tabloAltBoslugu({ bant: false, klavye: 0, altKenar: 0 })).toBe(24);
    expect(tabloAltBoslugu({ bant: false, klavye: 0, altKenar: 34 })).toBe(50);
    // Klavye açıkken güvenli alan eklenmez (klavye örter).
    expect(tabloAltBoslugu({ bant: false, klavye: 300, altKenar: 34 })).toBe(308);
    expect(tabloAltBoslugu({ bant: true, klavye: 300, altKenar: 34 })).toBe(308 + 72);
    expect(tabloAltBoslugu({ bant: true, klavye: 0, altKenar: 0 })).toBe(16 + 72);
  });
});

describe('#898 KK7 · SecimMenusu seçili satırı bildirir', () => {
  it('seçili satır selected, pasif satır disabled; ikisi de yoksa durum yok', () => {
    expect(secenekDurumu({})).toBeUndefined();
    expect(secenekDurumu({ secili: true })).toEqual({ selected: true });
    expect(secenekDurumu({ pasif: true })).toEqual({ disabled: true });
    expect(secenekDurumu({ pasif: true, secili: true })).toEqual({ disabled: true, selected: true });
  });

  it('menüde seçili satır ekran okuyucuya "seçili" olarak gider; görünüm değişmez', () => {
    const e = render(
      <SecimMenusu
        acik
        baslik="Kategori"
        gorunus="v7p"
        onKapat={() => undefined}
        secenekler={[
          { etiket: 'Elektronik', secili: true, onPress: () => undefined },
          { etiket: 'Diğer', onPress: () => undefined },
        ]}
      />,
    );
    expect(e.getByRole('button', { name: 'Elektronik' }).props.accessibilityState).toEqual({ selected: true });
    expect(e.getByRole('button', { name: 'Diğer' }).props.accessibilityState?.selected).toBeFalsy();
  });
});
