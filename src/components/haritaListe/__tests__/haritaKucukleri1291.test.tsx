// #1291 (#1289 küçükleri) yer kartı: KK2 yol tarifi modu Plan / Gezi kuralıyla, KK3 ad ekran okuyucuda "{ad}, ayrıntı" düğmesi,
// KK5 "+ Ekle" çipi meşgulken daralmaz (#1304 KK3: ilk çizimde meşgul başlasa da).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Linking, StyleSheet } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = { onPinBas?: (id: string) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const OTEL = { lat: 40.735, lng: 31.607 };
// Yakın: otele ~0,5 km (yürüme). Uzak: otelin ~11 km kuzeyi (0,099° enlem ≈ 11 km; yürüme kestirimi 40 dk'yı aşar).
const yer = (no: number, ad: string, lat: number, lng: number): HaritaListeYeri => ({ place_id: `p${no}`, ad, no, lat, lng, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' });
const YERLER = [yer(1, 'Yakın Çarşı', 40.7395, 31.607), yer(2, 'Uzak Göl', 40.834, 31.607)];

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1291"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={11}
      tz="Europe/Istanbul"
      listede={() => false}
      onDegistir={jest.fn()}
      onAc={jest.fn()}
      {...ek}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}
const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));

let ac: jest.SpiedFunction<typeof Linking.openURL>;
beforeEach(() => {
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  ac = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  ac.mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1291 KK2 · yol tarifi modu', () => {
  it('11 km uzaktaki yerde travelmode=driving', () => {
    kur();
    pinBas('o:p2');
    fireEvent.press(screen.getByTestId('v40-kart-yol'));
    expect(ac).toHaveBeenCalledTimes(1);
    expect(String(ac.mock.calls[0][0])).toContain('travelmode=driving');
  });

  it('yürüme mesafesindeki yerde travelmode=walking', () => {
    kur();
    pinBas('o:p1');
    fireEvent.press(screen.getByTestId('v40-kart-yol'));
    expect(String(ac.mock.calls[0][0])).toContain('travelmode=walking');
  });

  it('otel yoksa seyahat merkezinden ölçer (kartın uzaklık metniyle aynı nokta)', () => {
    kur({ otel: null });
    pinBas('o:p2');
    fireEvent.press(screen.getByTestId('v40-kart-yol'));
    expect(String(ac.mock.calls[0][0])).toContain('travelmode=driving');
  });
});

describe('#1291 KK3 · ad ekran okuyucuda ayrıntıyı açar', () => {
  it('ad düğmesi: accessibilityRole button, etiket "{ad}, ayrıntı", erişilebilir (accessible={false} yok); basınca ayrıntı açılır', () => {
    const onAc = jest.fn();
    kur({ onAc });
    pinBas('o:p1');
    const dugme = screen.getByTestId('v33-kart-ayrinti');
    expect(dugme.props.accessibilityRole).toBe('button');
    expect(dugme.props.accessibilityLabel).toBe('Yakın Çarşı, ayrıntı');
    expect(dugme.props.accessibilityLabel).toBe(t('kesfet.v40.ayrintiDugmesi', { ad: 'Yakın Çarşı' }));
    expect(dugme.props.accessible).not.toBe(false);
    // Ekran okuyucunun çift dokunuşu düğmenin onPress'i.
    fireEvent.press(dugme);
    expect(onAc).toHaveBeenCalledTimes(1);
  });
});

describe('#1291 KK5 · Ekle çipi yüklenirken daralmaz', () => {
  it('meşgulken minWidth = normal haldeki ölçülen genişlik; normalde minWidth yok', () => {
    let mesgul = false;
    const r = kur({ ekleDurumu: () => ({ mesgul }) });
    pinBas('o:p1');
    const cip = () => screen.getByTestId('v33-kart-ekle');
    const stil = () => StyleSheet.flatten(typeof cip().props.style === 'function' ? cip().props.style({ pressed: false }) : cip().props.style) as { minWidth?: number };
    act(() => {
      cip().props.onLayout({ nativeEvent: { layout: { width: 92, height: 38, x: 0, y: 0 } } });
    });
    expect(stil().minWidth).toBeUndefined();
    mesgul = true;
    r.rerender(
      <HaritaListe
        testID="kap"
        yerler={YERLER}
        kategoriler={null}
        ipucuAnahtari="test1291"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={OTEL}
        merkez={OTEL}
        ilkMerkez={OTEL}
        ilkZoom={11}
        tz="Europe/Istanbul"
        listede={() => false}
        onDegistir={jest.fn()}
        onAc={jest.fn()}
        ekleDurumu={() => ({ mesgul: true })}
      />,
    );
    // Çarkla daralmış ölçü sınırı küçültmez.
    act(() => {
      cip().props.onLayout({ nativeEvent: { layout: { width: 48, height: 38, x: 0, y: 0 } } });
    });
    expect(cip().props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(stil().minWidth).toBe(92);
  });

  it('#1304 KK3: ilk çizimde zaten meşgul çip de normal genişliği korur (gizli ölçüm → minWidth)', () => {
    kur({ ekleDurumu: () => ({ mesgul: true }) });
    pinBas('o:p1');
    const cip = () => screen.getByTestId('v33-kart-ekle');
    const stil = () => StyleSheet.flatten(typeof cip().props.style === 'function' ? cip().props.style({ pressed: false }) : cip().props.style) as { minWidth?: number };
    // Çark çizilirken normal içerik görünmez bir kopyada ölçülür; ekran okuyucuya kapalı, dokunulmaz.
    const olcum = screen.getByTestId('v33-kart-ekle-olcum', { includeHiddenElements: true });
    expect(olcum.props.pointerEvents).toBe('none');
    expect(olcum.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(StyleSheet.flatten(olcum.props.style)).toMatchObject({ position: 'absolute', opacity: 0 });
    act(() => {
      cip().props.onLayout({ nativeEvent: { layout: { width: 48, height: 38, x: 0, y: 0 } } });
      olcum.props.onLayout({ nativeEvent: { layout: { width: 92, height: 38, x: 0, y: 0 } } });
    });
    expect(cip().props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(stil().minWidth).toBe(92);
    // Ölçüldükten sonra kopya kalkar.
    expect(screen.queryByTestId('v33-kart-ekle-olcum', { includeHiddenElements: true })).toBeNull();
  });
});
