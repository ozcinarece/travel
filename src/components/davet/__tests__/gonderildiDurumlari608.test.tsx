// #608 KK4 (UX önerileri kanvası `Davet_v2_Gonderildi`): Gönderildi çekmecesinde üç durum ve duruma göre özet cümlesi.
// Katıldı Yeşil 14/700 önünde tik; Bekliyor `#5B6178` 14/600; geri çeviren "Gelemiyor": ad ve durum `#5B6178`, yüz %50, kırmızı yok.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { gonderildiOzeti, type GosterilenDurum } from '@/features/davet/uygulamaIci';

import { DavetGonderildi } from '../DavetGonderildi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const stil = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const k = (ad: string, durum: GosterilenDurum) => ({ id: ad.toLowerCase(), ad, durum });
const KIRMIZI = /^#(d93a2b|e5484d|ff0000|c62828)$/i;

describe('#608 KK4 · özet cümlesi', () => {
  it('kanvas örneği: "Mert geliyor, Ayşe gelemiyor. Deniz ile Kaan henüz cevap vermedi."', () => {
    expect(gonderildiOzeti([k('Mert', 'katildi'), k('Deniz', 'bekliyor'), k('Kaan', 'bekliyor'), k('Ayşe', 'reddetti')])).toBe(
      'Mert geliyor, Ayşe gelemiyor. Deniz ile Kaan henüz cevap vermedi.',
    );
  });
  it('herkes bekliyorsa bugünkü "{adlar}\'e davet gitti." kalır', () => {
    expect(gonderildiOzeti([k('Mert', 'bekliyor'), k('Deniz', 'bekliyor')])).toBe("Mert ve Deniz'e davet gitti.");
  });
  it('bekleyen yoksa yalnız ilk cümle; üç ad "A, B ve C"', () => {
    expect(gonderildiOzeti([k('Mert', 'katildi'), k('Deniz', 'katildi'), k('Kaan', 'katildi')])).toBe('Mert, Deniz ve Kaan geliyor.');
    expect(gonderildiOzeti([k('Ayşe', 'reddetti')])).toBe('Ayşe gelemiyor.');
    expect(gonderildiOzeti([k('Ayşe', 'reddetti'), k('Can', 'bekliyor')])).toBe('Ayşe gelemiyor. Can henüz cevap vermedi.');
  });
});

describe('#608 KK4 · üç durum satırı', () => {
  const ekran = () =>
    render(
      <DavetGonderildi
        acik
        gezi="Urla bağ rotası"
        kisiler={[k('Mert', 'katildi'), k('Deniz', 'bekliyor'), k('Ayşe', 'reddetti')]}
        onGeziyeGit={() => {}}
        onLinkiPaylas={() => {}}
        onKapat={() => {}}
      />,
    );

  it('Katıldı: Yeşil (#0E7A52), 700, önünde tik', () => {
    const e = ekran();
    const metin = e.getByText('Katıldı');
    expect(String(stil(metin).color).toLowerCase()).toBe('#0e7a52');
    expect(stil(metin).fontFamily).toBe('Figtree_700Bold');
    // Tik metinle aynı satırda, önünde: kutunun ilk çocuğu 16 px tik, ikincisi metin.
    const kutu = e.getByTestId('gonderilen-katildi-mert');
    const [tik, yazi] = kutu.props.children as { props: Record<string, unknown> }[];
    expect(tik.props.width).toBe(16);
    expect(tik.props.stroke).toBe('#0e7a52');
    expect(yazi.props.children).toBe('Katıldı');
  });

  it('Bekliyor: #5B6178, 600', () => {
    const metin = ekran().getByText('Bekliyor');
    expect(stil(metin).color).toBe('#5B6178');
    expect(stil(metin).fontFamily).toBe('Figtree_600SemiBold');
  });

  it('Gelemiyor: ad ve durum #5B6178, yüz %50 soluk, kırmızı yok; ekran okuyucu "Ayşe, Gelemiyor"', () => {
    const e = ekran();
    expect(e.queryByText('Geri çevirdi')).toBeNull();
    const durum = e.getByText('Gelemiyor');
    const ad = e.getByText('Ayşe');
    expect(stil(durum).color).toBe('#5B6178');
    expect(stil(ad).color).toBe('#5B6178');
    expect(KIRMIZI.test(String(stil(durum).color))).toBe(false);
    expect(stil(e.getByTestId('gonderilen-yuz-ayşe')).opacity).toBe(0.5);
    expect(stil(e.getByTestId('gonderilen-yuz-mert')).opacity).toBeUndefined();
    expect(stil(e.getByText('Mert')).color).not.toBe('#5B6178');
    expect(e.getByTestId('gonderilen-ayşe').props.accessibilityLabel).toBe('Ayşe, Gelemiyor');
    expect(e.getByText('Mert geliyor, Ayşe gelemiyor. Deniz henüz cevap vermedi.')).toBeTruthy();
  });
});
