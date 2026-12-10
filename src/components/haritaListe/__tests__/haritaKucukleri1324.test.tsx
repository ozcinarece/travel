// #1324 (#1315 · #1316 · #1319 · #1320 incelemelerinin küçükleri): bölge seçici sayfasının yüksekliği (KK1), gri Google pininin
// ad genişliği 11/600 ile (KK2), Konumum sarmalayıcısının iOS'ta da `erisimGizli`'yle gizlenmesi (KK4). Koordinatlar uydurmadır
// (Bolu çevresi, Google verisi değil); Google'a istek yok (`haritadan` verilmez, supabase boş).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { daireAdGenisligi, v40AdGenisligi, v40AdKutusu, v40Capasi, V40 } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { DigerYer } from '@/features/yerler/api';
import { v40DigerPinleri, v40Yerlesim } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));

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
      ipucuAnahtari="test1324"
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

const gizli = { includeHiddenElements: true };

describe('#1324 KK1 bölge seçici sayfa yüksekliği', () => {
  it('sayfa en çok pencerenin %55\'i: 844 pt\'de ≈ 464 pt (kanvas `Harita_v40_BolgeSecici`, `top: 380`)', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    const modal = screen.UNSAFE_getAllByType(Modal).find((m) => m.props.visible && within(m).queryByTestId('v40-bolge-secici', gizli))!;
    const sayfa = within(modal).UNSAFE_getAllByProps({ accessibilityViewIsModal: true }).find((n) => typeof n.type === 'string')!;
    const { maxHeight } = StyleSheet.flatten(sayfa.props.style);
    expect(maxHeight).toBe('55%');
    // Modal bütün pencereyi kaplar: yüzde pencerenin yüzdesi.
    const pt = (Number.parseFloat(String(maxHeight)) / 100) * 844;
    expect(Math.round(pt)).toBe(844 - 380);
  });
});

describe('#1324 KK2 gri pinin adı 11/600 ile ölçülür', () => {
  const G = (id: string, ad: string, lat: number, lng: number): DigerYer => ({ place_id: id, ad, lat, lng, primary_type: 'restaurant' });
  const AD = 'Deneme Pideci';
  const [gri] = v40DigerPinleri([G('g1', AD, 40.7, 31.6)], 'yemek');

  it('ad kutusu 11/600 (6 pt/harf) — 12 pt adınkinden dar; görünüm, çapa ve çakışma kutusu aynı sayıyla', () => {
    const w = daireAdGenisligi(AD, 'gri');
    expect(w).toBe(AD.length * 6 + 4);
    expect(w).toBeLessThan(daireAdGenisligi(AD));
    expect(v40AdGenisligi(gri, AD)).toBe(w);
    // Öneri pininin adı 12 pt ölçüsünde kalır.
    expect(v40AdGenisligi({ v40Bicim: 'pin' }, AD)).toBe(daireAdGenisligi(AD));
    const k = v40AdKutusu(gri, 0, 0, false);
    expect(k.x2 - k.x1).toBe(w);
    expect(k.x1).toBe(V40.google / 2 + V40.googleAdBosluk);
    const en = 2 * V40.pay + V40.google + V40.googleAdBosluk + w;
    expect(v40Capasi(gri, true)).toEqual({ x: (V40.pay + V40.google / 2) / en, y: 0.5 });
    const r = render(<PinIcerigi pin={gri} />);
    expect(StyleSheet.flatten(r.getByTestId('v40-google-ad').props.style).width).toBe(w);
  });

  it('11 pt\'ye sığan, 12 pt\'ye sığmayan ad pin olarak kalır (noktaya inmez)', () => {
    const olcek = 20000; // pt / boylam derecesi
    const r = V40.google / 2 + V40.googleAdBosluk;
    // İki yanda adsız birer otel: gövdesinin kenarı adın 11/600 ucundan 6 pt ötede, 12 pt ucunun içinde.
    const dx = r + daireAdGenisligi(AD, 'gri') + 6 + V40.otel / 2;
    expect(r + daireAdGenisligi(AD)).toBeGreaterThan(dx - V40.otel / 2);
    const otel = (id: string, isaret: number): HaritaPini => ({ ...gri, id, v40Bicim: 'otel', ad: undefined, hapMetin: undefined, konum: { lat: gri.konum.lat, lng: gri.konum.lng + (isaret * dx) / olcek } });
    const sonuc = v40Yerlesim({ pinler: [gri, otel('h:sag', 1), otel('h:sol', -1)], olcek, uzak: false });
    expect(sonuc.find((p) => p.id === gri.id)).toEqual(expect.objectContaining({ v40Bicim: 'google', ad: AD }));
    // Biraz daha yakın oteller 11 pt'yi de kapatır: o zaman gri noktaya iner (kural aynı).
    const yakin = (id: string, isaret: number): HaritaPini => ({ ...otel(id, isaret), konum: { lat: gri.konum.lat, lng: gri.konum.lng + (isaret * (dx - 12)) / olcek } });
    const dar = v40Yerlesim({ pinler: [gri, yakin('h:sag', 1), yakin('h:sol', -1)], olcek, uzak: false });
    expect(dar.find((p) => p.id === gri.id)?.v40Bicim).toBe('googleNokta');
  });
});

describe('#1324 KK4 Konumum iOS\'ta da gizli', () => {
  it('seçici açıkken Konumum sarmalayıcısı `accessibilityElementsHidden` (iOS) ve `no-hide-descendants` (Android); kapanınca ikisi de açık', () => {
    render(<Ekran />);
    const ustunde = () => screen.getByTestId('v33-ustunde', gizli);
    expect(ustunde().props.accessibilityElementsHidden).toBe(false);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(ustunde().props.accessibilityElementsHidden).toBe(true);
    expect(ustunde().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByLabelText(t('kesfet.v33.konumum'))).toBeNull();
    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    expect(ustunde().props.accessibilityElementsHidden).toBe(false);
    expect(ustunde().props.importantForAccessibility).toBe('auto');
    expect(screen.getByLabelText(t('kesfet.v33.konumum'))).toBeTruthy();
  });
});
