// #1300 (#1299 küçükleri): iyelikli bölge adında bulunma eki (KK1), elle gezinince hap ve arama metni (KK2), seçici açıkken
// TalkBack (KK3), hap etiketi ve ipucu (KK4); Android geri tuşu, açık hap stili ve aşağı çekerek kapatma testleri (KK5).
// Google'a istek yok (`haritadan` verilmez, supabase boş).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { Path } from 'react-native-svg';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { CekilenSayfa } from '@/components/ui/sayfaCekme';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { v40AramaMetni } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { ayrilmaEkli, bulunmaEkli, yonelmeEkli } from '@/lib/ek';
import { haritaV40, ustAlanV40 } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { onElle?: () => void; onBolgeDegisti?: (b: unknown) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
// Merkez'de 6, Mudurnu'da 6: iki bölge.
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
      ipucuAnahtari="test1300"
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
          <Text testID="arama-ipucu">{u.aramaMetni}</Text>
          {u.bolgeHapi}
          {u.cipler}
        </View>
      )}
    />
  );
}

const hap = () => screen.getByTestId('v40-bolge-hapi');
const hapMetni = () => within(hap()).getByText(/./).props.children as string;
const aramaMetni = () => screen.getByTestId('arama-ipucu').props.children as string;
const seciciAc = () => fireEvent.press(hap());
const gizli = { includeHiddenElements: true };

let geriDinleyiciler: (() => boolean)[] = [];
beforeEach(() => {
  geriDinleyiciler = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
    geriDinleyiciler.push(f as () => boolean);
    return { remove: () => (geriDinleyiciler = geriDinleyiciler.filter((x) => x !== f)) };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1300 KK1 bulunma eki, bitişik iyelikli adlar', () => {
  it('"Tepebaşı\'nda", "Beyoğlu\'nda", "Odunpazarı\'nda"; sıradan adlar değişmez', () => {
    expect(bulunmaEkli('Tepebaşı')).toBe("Tepebaşı'nda");
    expect(bulunmaEkli('Beyoğlu')).toBe("Beyoğlu'nda");
    expect(bulunmaEkli('Odunpazarı')).toBe("Odunpazarı'nda");
    expect(v40AramaMetni('Tepebaşı')).toBe("Tepebaşı'nda ara");
    expect(v40AramaMetni('Beyoğlu')).toBe("Beyoğlu'nda ara");
    expect(v40AramaMetni('Odunpazarı')).toBe("Odunpazarı'nda ara");
    expect(v40AramaMetni('Abant')).toBe("Abant'ta ara");
    expect(v40AramaMetni('Bolu Merkez')).toBe("Bolu Merkez'de ara");
    // Ünlü uyumu tek kelimede yetmez: "Mudurnu", "Bolu" ek almamış adlar.
    expect(bulunmaEkli('Mudurnu')).toBe("Mudurnu'da");
    expect(bulunmaEkli('Bolu')).toBe("Bolu'da");
    // Bileşenin kendisi ad değil; yönelme ve ayrılma aynı kuralla.
    expect(bulunmaEkli('Başı')).toBe("Başı'da");
    expect(yonelmeEkli('Beyoğlu')).toBe("Beyoğlu'na");
    expect(ayrilmaEkli('Tepebaşı')).toBe("Tepebaşı'ndan");
  });
});

describe('#1300 KK2 elle gezinince hap ve arama', () => {
  it('bölge seç → elle hareket: hap "Tüm Bolu", arama "Bolu\'da ara"; seçicide tik yok', () => {
    render(<Ekran />);
    seciciAc();
    fireEvent.press(screen.getByText('Mudurnu'));
    expect(hapMetni()).toBe('Mudurnu');
    expect(aramaMetni()).toBe("Mudurnu'da ara");
    act(() => {
      mockHarita.son.onElle?.();
      mockHarita.son.onBolgeDegisti?.({ merkez: { lat: 40.47, lng: 31.21 }, yaricapM: 500, latDelta: 0.01, lngDelta: 0.01, zoom: 15 });
    });
    expect(screen.getByTestId('bolge-alan')).toBeTruthy();
    expect(hapMetni()).toBe('Tüm Bolu');
    expect(aramaMetni()).toBe("Bolu'da ara");
    seciciAc();
    expect(screen.queryByTestId('v40-secici-tik')).toBeNull();
  });
});

describe('#1300 KK3 TalkBack · #1338 KK5 iOS', () => {
  it('seçici açıkken harita ve liste sayfası gizli; perdeye dokununca kapanır, geri görünür', () => {
    render(<Ekran />);
    const harita = () => screen.getByLabelText(t('kesfet.v24.harita'), gizli);
    const sayfa = () => screen.getByTestId('v33-sayfa', gizli);
    expect(harita().props.importantForAccessibility).toBe('auto');
    expect(sayfa().props.importantForAccessibility).toBe('auto');
    // #1344 KK4: iOS'ta harita sarmalayıcısı da `accessibilityElementsHidden` ile gizlenir.
    expect(harita().props.accessibilityElementsHidden).toBe(false);
    // #1338 KK5: iOS'ta sayfa sarmalayıcısı da `accessibilityElementsHidden` ile gizlenir (Android'deki gibi).
    expect(sayfa().props.accessibilityElementsHidden).toBe(false);
    seciciAc();
    expect(harita().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(harita().props.accessibilityElementsHidden).toBe(true);
    expect(sayfa().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(sayfa().props.accessibilityElementsHidden).toBe(true);
    // #1312 KK1: perde artık ekran okuyucuda düğme değil (`bolgeKucukleri1312`); dokunma kapatır.
    const perde = screen.getByTestId('v40-secici-perde', gizli);
    // iOS: sayfa modal kalır.
    expect(screen.UNSAFE_getByType(CekilenSayfa).props.accessibilityViewIsModal).toBe(true);
    fireEvent.press(perde);
    expect(harita().props.importantForAccessibility).toBe('auto');
    expect(harita().props.accessibilityElementsHidden).toBe(false);
    expect(sayfa().props.importantForAccessibility).toBe('auto');
    expect(sayfa().props.accessibilityElementsHidden).toBe(false);
  });
});

describe('#1300 KK4 hap etiketi', () => {
  it('etiket yalnız "Bölge: {ad}", "Bölge seçmek için dokun" ipucunda', () => {
    render(<Ekran />);
    expect(hap().props.accessibilityLabel).toBe('Bölge: Tüm Bolu');
    expect(hap().props.accessibilityHint).toBe('Bölge seçmek için dokun');
  });
});

describe('#1300 KK5 seçici testleri', () => {
  it('Android geri tuşu seçiciyi kapatır (seçim değişmez)', () => {
    render(<Ekran />);
    seciciAc();
    expect(screen.getByTestId('v40-bolge-secici')).toBeTruthy();
    let sonuc = false;
    act(() => {
      sonuc = geriDinleyiciler.at(-1)?.() ?? false;
    });
    expect(sonuc).toBe(true);
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(hapMetni()).toBe('Tüm Bolu');
  });

  it('açık hap stili: Lacivert zemin, beyaz yazı, ok yukarı; kapalıyken gri zemin', () => {
    render(<Ekran />);
    const zemin = () => StyleSheet.flatten(hap().props.style).backgroundColor;
    const yazi = () => StyleSheet.flatten(within(hap()).getByText(/./).props.style).color;
    const ok = () => within(hap()).UNSAFE_getByType(Path).props.d as string;
    expect(zemin()).toBe(haritaV40.seciciZemin);
    expect(yazi()).toBe(ustAlanV40.yazi);
    expect(ok()).toBe('M6 9l6 6 6-6');
    seciciAc();
    expect(zemin()).toBe(haritaV40.otel);
    expect(yazi()).toBe(ustAlanV40.hapAcikYazi);
    expect(ok()).toBe('M6 15l6-6 6 6');
  });

  it('aşağı çekerek kapanır; az çekiş kapatmaz', () => {
    render(<Ekran />);
    seciciAc();
    const isleyiciler = () => {
      const g = screen.UNSAFE_getByType(CekilenSayfa).findByType(GestureDetector).props.gesture as unknown as {
        handlers: Record<string, (...a: unknown[]) => void>;
      };
      return g.handlers;
    };
    const cek = (dy: number) => {
      const h = isleyiciler();
      const yonetici = { activate: () => undefined, fail: () => undefined };
      act(() => {
        h.onTouchesDown({ allTouches: [{ absoluteX: 100, absoluteY: 300 }], numberOfTouches: 1 });
        h.onTouchesMove({ allTouches: [{ absoluteX: 100, absoluteY: 320 }], numberOfTouches: 1 }, yonetici);
        h.onStart({});
        h.onEnd({ absoluteY: 320 + dy, velocityY: 0 }, true);
        h.onFinalize({});
      });
    };
    cek(30);
    expect(screen.getByTestId('v40-bolge-secici')).toBeTruthy();
    cek(200);
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(hapMetni()).toBe('Tüm Bolu');
  });
});
