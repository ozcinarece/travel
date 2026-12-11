// #359: Google foto atfı bağlantısı galeride ve kaydırmalı panelde de (#351 ile aynı davranış).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';

import { FotoSayfasi } from '@/components/yerler/FotoGalerisi';
import type { TamYer } from '@/features/yerler/api';

import { fotoListesi } from '../../../../supabase/functions/_shared/fotoAtfi';
import { FotoKaydirma } from '../MekanPaneli';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));
jest.mock('@/features/yerler/api', () => ({
  ...(jest.requireActual('@/features/yerler/api') as object),
  usePlaceFoto: () => ({ data: null, isPending: false, isError: false }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn(), hataBildir: jest.fn() }));

const URI = 'https://maps.google.com/maps/contrib/123';

function yer(fotolar: TamYer['fotolar']): TamYer {
  return {
    place_id: 'p1', ad: 'Mekan', lat: 0, lng: 0, primary_type: 'cafe', puan: null, puan_sayisi: null, acik: null, kapanis: null,
    acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: 'https://ornek/ilk.jpg', fotolar, google_maps_uri: null,
  };
}

describe('KK1 fotoListesi (places-full)', () => {
  it('her fotoğrafta yazar ve yalnız https bağlantı; ad yoksa bağlantı yok; en çok 10', () => {
    const liste = fotoListesi([
      { name: 'a', authorAttributions: [{ displayName: 'Ali', uri: URI }] },
      { name: 'b', authorAttributions: [{ displayName: 'Ayşe', uri: 'http://duz.example' }] },
      { name: 'c', authorAttributions: [{ uri: URI }] },
      { name: 'd' },
      ...Array.from({ length: 10 }, (_, i) => ({ name: `x${i}` })),
    ]);
    expect(liste).toHaveLength(10);
    expect(liste.slice(0, 4)).toEqual([
      { ad: 'a', yazar: 'Ali', yazar_uri: URI },
      { ad: 'b', yazar: 'Ayşe', yazar_uri: null },
      { ad: 'c', yazar: null, yazar_uri: null },
      { ad: 'd', yazar: null, yazar_uri: null },
    ]);
    expect(fotoListesi(undefined)).toEqual([]);
  });
});

describe('KK2/KK4 FotoGalerisi sayfası', () => {
  it('bağlantı varsa kutu link; dokununca yazarın sayfası açılır', () => {
    render(<FotoSayfasi foto={{ ad: 'a', yazar: 'Ali', yazar_uri: URI }} hazirUri="https://ornek/1.jpg" yukle={false} />);
    const kutu = screen.getByTestId('google-foto-atfi');
    expect(kutu.props.accessibilityRole).toBe('link');
    fireEvent.press(kutu);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(URI);
  });
  it('bağlantı yoksa ya da https değilse kutu dokunulmaz', () => {
    const { rerender } = render(<FotoSayfasi foto={{ ad: 'a', yazar: 'Ali', yazar_uri: null }} hazirUri={null} yukle={false} />);
    expect(screen.queryByTestId('google-foto-atfi')).toBeNull();
    rerender(<FotoSayfasi foto={{ ad: 'a', yazar: 'Ali', yazar_uri: 'http://duz.example' }} hazirUri={null} yukle={false} />);
    expect(screen.queryByTestId('google-foto-atfi')).toBeNull();
  });
});

describe('KK3 kaydırmalı panel', () => {
  it('kutunun içi yazarın sayfasını açar, fotoğraf galeriyi açar', () => {
    (WebBrowser.openBrowserAsync as jest.Mock).mockClear();
    const onAc = jest.fn();
    render(<FotoKaydirma yer={yer([{ ad: 'a', yazar: 'Ali', yazar_uri: URI }])} genislik={390} onAc={onAc} />);
    fireEvent.press(screen.getByTestId('google-foto-atfi'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(URI);
    expect(onAc).not.toHaveBeenCalled();
    fireEvent.press(screen.getAllByRole('imagebutton')[0]);
    expect(onAc).toHaveBeenCalledTimes(1);
  });
  it('bağlantı yoksa kutu dokunulmaz (bugünkü gibi)', () => {
    render(<FotoKaydirma yer={yer([{ ad: 'a', yazar: 'Ali', yazar_uri: null }])} genislik={390} onAc={jest.fn()} />);
    expect(screen.queryByTestId('google-foto-atfi')).toBeNull();
  });
});

// #367: kutu her fotoğraf sayfasının içinde; kutunun üstünde başlayan yatay kaydırmayı ScrollView alır.
describe('#367 kaydırmalı panelde atıf kutusu sayfanın içinde', () => {
  const URI2 = 'https://maps.google.com/maps/contrib/456';
  const ikiFoto = () => yer([{ ad: 'a', yazar: 'Ali', yazar_uri: URI }, { ad: 'b', yazar: 'Veli', yazar_uri: URI2 }]);

  it('KK1/KK2/KK4: kutu üstünden başlayan kaydırma onMomentumScrollEnd ile sayfa değiştirir', () => {
    render(<FotoKaydirma yer={ikiFoto()} genislik={390} onAc={jest.fn()} />);
    const kaydirma = screen.getByTestId('foto-kaydirma');
    // Kutu ScrollView'ın kardeşi değil, her sayfanın içinde: kutuda başlayan dokunma kaydırmanın içinde başlar.
    const kutular = within(kaydirma).getAllByTestId('google-foto-atfi');
    expect(kutular).toHaveLength(2);
    expect(within(screen.getByTestId('foto-sayfa-kap-0')).getByTestId('google-foto-atfi')).toBe(kutular[0]);
    expect(within(screen.getByTestId('foto-sayfa-kap-1')).getByTestId('google-foto-atfi')).toBe(kutular[1]);
    expect(screen.getByText('1 / 2')).toBeTruthy();
    // Olay kutudan başlar ve kutunun atası olan ScrollView'ın onMomentumScrollEnd'ine çıkar (kutu kardeş olsaydı ulaşmazdı).
    fireEvent(kutular[0], 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 390 } } });
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });

  it('KK4: ekran okuyucu etiketi kendi sayfasının yazarını söyler; yalnız dokunma o yazarın sayfasını açar', () => {
    (WebBrowser.openBrowserAsync as jest.Mock).mockClear();
    const onAc = jest.fn();
    render(<FotoKaydirma yer={ikiFoto()} genislik={390} onAc={onAc} />);
    const k0 = within(screen.getByTestId('foto-sayfa-kap-0')).getByTestId('google-foto-atfi');
    const k1 = within(screen.getByTestId('foto-sayfa-kap-1')).getByTestId('google-foto-atfi');
    expect(k0.props.accessibilityLabel).toBe('Fotoğraf: Ali, Google Maps. Yazarın sayfasını aç');
    expect(k1.props.accessibilityLabel).toBe('Fotoğraf: Veli, Google Maps. Yazarın sayfasını aç');
    fireEvent.press(k1);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(URI2);
    expect(onAc).not.toHaveBeenCalled();
  });

  it('KK3: bağlantısız kutu dokunulmaz (pointerEvents none), sayfanın içinde; fotoğrafa dokunmak galeriyi açar', () => {
    const onAc = jest.fn();
    render(<FotoKaydirma yer={yer([{ ad: 'a', yazar: 'Ali', yazar_uri: null }, { ad: 'b', yazar: null, yazar_uri: null }])} genislik={390} onAc={onAc} />);
    const k0 = within(screen.getByTestId('foto-sayfa-kap-0')).getByLabelText('Fotoğraf: Ali, Google Maps');
    expect(k0.props.pointerEvents).toBe('none');
    const k1 = within(screen.getByTestId('foto-sayfa-kap-1')).getByLabelText('Foto: Google Maps');
    expect(k1.props.pointerEvents).toBe('none');
    fireEvent.press(screen.getAllByRole('imagebutton')[1]);
    expect(onAc).toHaveBeenCalledTimes(1);
  });
});

// #1425 KK1: kutu galeriyi açan `imagebutton`'ın kardeşi, torunu değil; içine girerse bağlantı ekran okuyucudan gizlenebilir.
describe('#1425 atıf kutusu fotoğraf düğmesinin kardeşi', () => {
  type Dugum = { parent: Dugum | null; props: { accessibilityRole?: string } };
  const imagebuttonAtasiVar = (d: Dugum) => {
    for (let p = d.parent; p; p = p.parent) if (p.props.accessibilityRole === 'imagebutton') return true;
    return false;
  };

  it('bağlantılı ve bağlantısız kutu imagebutton içinde değil, aynı sayfada onun yanında', () => {
    render(
      <FotoKaydirma
        yer={yer([{ ad: 'a', yazar: 'Ali', yazar_uri: URI }, { ad: 'b', yazar: 'Veli', yazar_uri: null }])}
        genislik={390}
        onAc={jest.fn()}
      />,
    );
    const kutular = [
      within(screen.getByTestId('foto-sayfa-kap-0')).getByTestId('google-foto-atfi'),
      within(screen.getByTestId('foto-sayfa-kap-1')).getByLabelText('Fotoğraf: Veli, Google Maps'),
    ];
    const dugmeler = screen.getAllByRole('imagebutton');
    expect(dugmeler).toHaveLength(2);
    kutular.forEach((kutu, i) => {
      expect(within(screen.getByTestId(`foto-sayfa-kap-${i}`)).getByRole('imagebutton')).toBe(dugmeler[i]);
      expect(within(dugmeler[i]).queryByTestId('google-foto-atfi')).toBeNull();
      expect(within(dugmeler[i]).queryByLabelText(/Google Maps/)).toBeNull();
      expect(imagebuttonAtasiVar(kutu as unknown as Dugum)).toBe(false);
    });
  });
});
