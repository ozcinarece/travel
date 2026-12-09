// #1312 (#1310 küçükleri): bölge seçici açıkken ekran okuyucu tek "Kapat" okur, perde erişilebilirlik ağacında yok (KK1); seçici
// açıkken Konumum ekran okuyucudan gizli, kapanınca geri gelir (KK2). Google'a istek yok (`haritadan` verilmez, supabase boş).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { BackHandler, Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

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
      ipucuAnahtari="test1312"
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

const gizli = { includeHiddenElements: true };
const seciciAc = () => fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
const perde = () => screen.getByTestId('v40-secici-perde', gizli);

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

describe('#1312 KK1 tek "Kapat"', () => {
  it('perde erişilebilirlik ağacında yok (Android ve iOS); ekran okuyucuda tek "Kapat": ✕', () => {
    render(<Ekran />);
    seciciAc();
    const p = perde();
    expect(p.props.accessible).toBe(false);
    expect(p.props.importantForAccessibility).toBe('no');
    expect(p.props.accessibilityElementsHidden).toBe(true);
    expect(p.props.accessibilityRole).toBeUndefined();
    expect(p.props.accessibilityLabel).toBeUndefined();
    const kapatlar = screen.getAllByLabelText(t('kesfet.v40.kapat'));
    expect(kapatlar).toHaveLength(1);
    expect(kapatlar[0].props.testID).toBe('v40-secici-kapat');
  });

  it('perdeye dokunma, ✕ ve Android geri tuşu yine kapatır', () => {
    render(<Ekran />);
    seciciAc();
    fireEvent.press(perde());
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    seciciAc();
    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    seciciAc();
    act(() => {
      geriDinleyiciler.at(-1)?.();
    });
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
  });
});

describe('#1312 KK2 Konumum gizleme', () => {
  it('seçici açıkken Konumum ekran okuyucudan gizli; kapanınca geri gelir', () => {
    render(<Ekran />);
    const ustunde = () => screen.getByTestId('v33-ustunde', gizli);
    // Kapalıyken Konumum erişilebilir.
    expect(ustunde().props.importantForAccessibility).toBe('auto');
    expect(screen.getByLabelText(t('kesfet.v33.konumum'))).toBeTruthy();
    seciciAc();
    expect(ustunde().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByLabelText(t('kesfet.v33.konumum'))).toBeNull();
    expect(screen.getByTestId('v33-konumum', gizli)).toBeTruthy();
    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    expect(ustunde().props.importantForAccessibility).toBe('auto');
    expect(screen.getByLabelText(t('kesfet.v33.konumum'))).toBeTruthy();
  });
});
