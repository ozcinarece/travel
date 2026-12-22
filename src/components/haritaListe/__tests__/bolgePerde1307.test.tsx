// #1307 (kanvas `Harita_v40_BolgeSecici`, UX önerileri): bölge seçici açıkken Gece %32 perdesi sekme çubuğunu da örter. Sayfa
// ekran düzeyinde bir Modal'da (sekme çubuğunun üstünde, ekranın altına oturur); sekme çubuğu perdenin altında, dokunuş almaz ve
// ekran okuyucudan gizli; Android geri / web Esc (`onRequestClose`) seçiciyi kapatır; kapanınca odak bölge hapına döner.
// Google'a istek yok (`haritadan` verilmez, supabase boş).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useState, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import SeyahatSekmeleri from '@/app/seyahat/[id]/(sekmeler)/_layout';
import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { ustAlanV40 } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/seyahatler/baglam', () => ({ useSeyahatId: () => 's1' }));
jest.mock('@/features/sohbet/sorgular', () => ({ useOkunmamis: () => ({ data: 0 }) }));
jest.mock('@/features/canta/sorgular', () => ({ useUstlenilmediSayisi: () => ({ data: 0 }) }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: jest.fn() }));
const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `M${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez', 'yemek')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mu${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu', 'doga')),
];

function Ekran() {
  const [kategori, setKategori] = useState<IlSekmesi>(null);
  return (
    <HaritaListe
      yerler={YERLER}
      kategoriler={['doga', 'yemek']}
      ipucuAnahtari="test1307perde"
      kategori={kategori}
      onKategori={setKategori}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      ust={(u: V40UstAlan): ReactNode => (
        <View>
          <Text>{u.aramaMetni}</Text>
          {u.bolgeHapi}
          {u.cipler}
        </View>
      )}
    />
  );
}

const renkOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style).backgroundColor;
const seciciModali = () => screen.UNSAFE_getAllByType(Modal).find((m) => m.props.visible && within(m).queryByTestId('v40-bolge-secici', { includeHiddenElements: true }));

describe('#1307 KK1 · KK3 · KK5 sekme çubuğu perdenin altında', () => {
  it('seçici açıkken sekme çubuğu perdenin altında, sekmeye dokunuş sekmeyi değiştirmiyor; kapanınca sekmeler yeniden çalışır', () => {
    const ekran = renderRouter(
      {
        'seyahat/[id]/(sekmeler)/_layout': SeyahatSekmeleri,
        'seyahat/[id]/(sekmeler)/gezi': () => <Text>gezi ekranı</Text>,
        'seyahat/[id]/(sekmeler)/program': () => null,
        'seyahat/[id]/(sekmeler)/kesfet': Ekran,
        'seyahat/[id]/(sekmeler)/harcama': () => null,
        'seyahat/[id]/(sekmeler)/sohbet': () => null,
      },
      { initialUrl: '/seyahat/s1/kesfet' },
    );
    expect(ekran.getPathname()).toBe('/seyahat/s1/kesfet');
    expect(screen.queryByTestId('sekme-perdesi', { includeHiddenElements: true })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(5);

    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    // KK1: sayfa ve dokunma katmanı ekran düzeyindeki Modal'da; sekme çubuğu Modal'ın içinde değil (altında kalır).
    const modal = seciciModali();
    expect(modal).toBeTruthy();
    expect(within(modal!).getByTestId('v40-secici-perde', { includeHiddenElements: true })).toBeTruthy();
    expect(within(modal!).queryAllByRole('tab', { includeHiddenElements: true })).toHaveLength(0);
    // Gece %32 perdesi ekranda (üst alanın altında) ve sekme çubuğunun üstünde aynı renk.
    expect(renkOf('sekme-perdesi')).toBe(ustAlanV40.perde);
    expect(renkOf('v40-secici-ekran-perdesi')).toBe(ustAlanV40.perde);
    // KK3: çubuk ekran okuyucudan gizli ve dokunuş almıyor: "Gezi"ye dokunmak sekmeyi değiştirmez, seçici açık kalır.
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    fireEvent.press(screen.getByText('Gezi', { includeHiddenElements: true }));
    expect(ekran.getPathname()).toBe('/seyahat/s1/kesfet');
    expect(seciciModali()).toBeTruthy();

    // Perdeye dokunmak kapatır; perde kalkar, sekmeler yeniden çalışır.
    fireEvent.press(screen.getByTestId('v40-secici-perde', { includeHiddenElements: true }));
    expect(seciciModali()).toBeUndefined();
    expect(screen.queryByTestId('sekme-perdesi', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('v40-secici-ekran-perdesi', { includeHiddenElements: true })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    fireEvent.press(screen.getByText('Gezi'));
    expect(ekran.getPathname()).toBe('/seyahat/s1/gezi');
  });
});

describe('#1307 KK2 · KK3 sayfa ekranın altında, geri / Esc, odak hapa döner', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(erisimOdagi).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('KK2: sayfa alt kenara oturur, alt güvenli alan payı sayfanın içinde; Modal saydam ve sistem çubuklarının altına uzanır', () => {
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>
        <Ekran />
      </SafeAreaInsetsContext.Provider>,
    );
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    const modal = seciciModali()!;
    expect(modal.props).toMatchObject({ transparent: true, statusBarTranslucent: true, navigationBarTranslucent: true });
    expect(StyleSheet.flatten(screen.getByTestId('v40-bolge-secici').props.style)).toMatchObject({ flex: 1, justifyContent: 'flex-end' });
    const sayfa = within(modal).UNSAFE_getAllByProps({ accessibilityViewIsModal: true }).find((n) => typeof n.type === 'string');
    expect(sayfa).toBeTruthy();
    // Kanvas: köşe 22, Gece %32 perdesinin üstünde beyaz; alt pay 34 sayfanın içinde.
    expect(StyleSheet.flatten(sayfa!.props.style)).toMatchObject({ borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 34 });
  });

  it('KK3: Android geri / web Esc (`onRequestClose`) seçiciyi kapatır; kapanınca ekran okuyucu odağı bölge hapına döner', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    act(() => seciciModali()!.props.onRequestClose());
    expect(seciciModali()).toBeUndefined();
    expect(screen.getByTestId('v40-bolge-hapi').props.accessibilityState).toEqual({ expanded: false });
    expect(erisimOdagi).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(300));
    expect(erisimOdagi).toHaveBeenCalledTimes(1);
    expect(jest.mocked(erisimOdagi).mock.calls[0]?.[0]).toBeTruthy();
  });
});

describe('#1307 odak kaybında seçici kapanır', () => {
  it('seçici açıkken ekran odağını kaybederse (başka sekme / ekran) seçici, Modal ve sekme perdesi kalkar', () => {
    const ekran = renderRouter(
      {
        'seyahat/[id]/(sekmeler)/_layout': SeyahatSekmeleri,
        'seyahat/[id]/(sekmeler)/gezi': () => <Text>gezi ekranı</Text>,
        'seyahat/[id]/(sekmeler)/program': () => null,
        'seyahat/[id]/(sekmeler)/kesfet': Ekran,
        'seyahat/[id]/(sekmeler)/harcama': () => null,
        'seyahat/[id]/(sekmeler)/sohbet': () => null,
      },
      { initialUrl: '/seyahat/s1/kesfet' },
    );
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(seciciModali()).toBeTruthy();
    // Bildirim / derin bağlantı: uygulama başka yere gider (sekme çubuğu kapalı olsa da yönlendirme çalışır).
    act(() => router.navigate('/seyahat/s1/gezi'));
    expect(ekran.getPathname()).toBe('/seyahat/s1/gezi');
    expect(seciciModali()).toBeUndefined();
    expect(screen.queryByTestId('sekme-perdesi', { includeHiddenElements: true })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });
});
