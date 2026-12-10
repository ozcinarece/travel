/**
 * @jest-environment jsdom
 */
// #1324 KK3 (#1316'da gelen yolun testi): web'de Esc bölge seçiciyi kapatır. Web'de `Modal` react-native-web'inkidir: açıkken
// `document`'a bağlı `keyup` dinleyicisi Esc'de `onRequestClose`'u çağırır (`ModalContent`). Bu dosyada RN `Modal`'ı, içeriğini
// react-native-web'in gerçek `ModalContent`'iyle saran bir taklitle değiştirilir; tuş tarayıcıdaki gibi `document`'a gönderilir.
// Google'a istek yok (`haritadan` verilmez, supabase boş).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const ModalContent = jest.requireActual<{ default: (p: object) => unknown }>('react-native-web/dist/cjs/exports/Modal/ModalContent');
  const Icerik = (ModalContent as { default?: unknown }).default ?? ModalContent;
  // react-native-web `Modal`: görünürken içerik `ModalContent`'te (Esc dinleyicisi onun), görünmezken hiç çizilmez.
  const WebModal = ({ visible = true, onRequestClose, transparent, children }: { visible?: boolean; onRequestClose?: () => void; transparent?: boolean; children?: unknown }) =>
    visible ? createElement(Icerik as never, { active: true, onRequestClose, transparent }, children as never) : null;
  return { __esModule: true, default: WebModal };
});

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
      ipucuAnahtari="test1324esc"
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

const tus = (key: string) => act(() => void document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true })));

let onceki: typeof Platform.OS;
beforeEach(() => {
  onceki = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { value: onceki, configurable: true });
});

describe('#1324 KK3 web Esc', () => {
  it('seçici açıkken Esc seçiciyi kapatır (hap kapalı hale döner); başka tuş kapatmaz; kapalıyken Esc bir şey yapmaz', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(screen.getByTestId('v40-bolge-secici')).toBeTruthy();
    tus('Enter');
    expect(screen.getByTestId('v40-bolge-secici')).toBeTruthy();
    tus('Escape');
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(screen.getByTestId('v40-bolge-hapi').props.accessibilityState).toEqual({ expanded: false });
    tus('Escape');
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(screen.getByTestId('v40-bolge-hapi').props.accessibilityState).toEqual({ expanded: false });
  });
});
