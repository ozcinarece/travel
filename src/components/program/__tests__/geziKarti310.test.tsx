// #310 KK4 · KK6 (kanvas `Harita_GeziGunu`): gezi günü alt kartı ve Konumum düğmesi.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { DurakKarti } from '@/features/program/durakKarti';
import { renk } from '@/theme';

import { GEZI_KARTI_YALNIZ_TAHMINI, GeziKarti, geziKartiAltBoslugu, KonumumDugmesi } from '../GeziKarti';

const kart = (ek: Partial<DurakKarti> = {}): DurakKarti => ({
  durakId: 'd1',
  mekanId: 'm1',
  placeId: 'p1',
  konum: { lat: 39.776, lng: 30.5194 },
  sira: 1,
  numara: 3,
  ad: 'Japon Bahçesi',
  kategori: 'Park',
  dakika: 50,
  varisDk: 14 * 60 + 10,
  ayrilisDk: 15 * 60,
  puan: null,
  yorum: null,
  durum: 'siradaki',
  tamamlandi: false,
  gelis: { metin: '', mod: 'yuruyus', dk: 12, m: 850 },
  varildi: null,
  acik: true,
  ...ek,
});

const ciz = (ek: Partial<Parameters<typeof GeziKarti>[0]> = {}) => {
  const k = kart();
  const sonraki = kart({ durakId: 'd2', mekanId: 'm2', ad: 'Hayvanat Bahçesi', varisDk: 15 * 60 + 20 });
  const cb = { onYolTarifi: jest.fn(), onRehber: jest.fn(), onMenu: jest.fn(), onKapat: jest.fn(), konum: jest.fn() };
  const r = render(
    <GeziKarti
      kart={k}
      kartlar={[k, sonraki]}
      konum={null}
      onYolTarifi={cb.onYolTarifi}
      onRehber={cb.onRehber}
      onMenu={cb.onMenu}
      onKapat={cb.onKapat}
      konumum={{ onPress: cb.konum, izinYok: false }}
      {...ek}
    />,
  );
  return { r, cb };
};

describe('#310 KK6: gezi günü kartı', () => {
  it('sıradaki durak, saat, yürüme süresi ve mesafe, Açık, Yol tarifi, Mekan rehberi, ⋯ ve Sonra satırı', () => {
    const { r } = ciz();
    expect(r.getByText('SIRADAKİ · 14:10–15:00')).toBeTruthy();
    expect(r.getByText('12 dk yürüme · 850 m')).toBeTruthy();
    expect(r.getByText('Japon Bahçesi')).toBeTruthy();
    expect(r.getByText('Açık')).toBeTruthy();
    expect(r.getByText('Yol tarifi')).toBeTruthy();
    expect(r.getByText('Mekan rehberi')).toBeTruthy();
    expect(r.getByLabelText('Diğer seçenekler: Japon Bahçesi')).toBeTruthy();
    expect(r.getByText('Sonra · 15:20 Hayvanat Bahçesi')).toBeTruthy();
    // Kalkanlar: "45 dk planlı" yok.
    expect(r.queryByText(/planlı/)).toBeNull();
  });

  it('Yol tarifi 56 pt Mandalina, Lacivert yazı; düğmeler çağrılır', () => {
    const { r, cb } = ciz();
    const yol = r.getByLabelText('Yol tarifi: Japon Bahçesi');
    const stil = StyleSheet.flatten(typeof yol.props.style === 'function' ? yol.props.style({ pressed: false }) : yol.props.style);
    expect(stil.height).toBe(56);
    expect(stil.backgroundColor).toBe(renk.vurgu);
    fireEvent.press(yol);
    fireEvent.press(r.getByLabelText('Mekan rehberi: Japon Bahçesi'));
    fireEvent.press(r.getByLabelText('Diğer seçenekler: Japon Bahçesi'));
    expect(cb.onYolTarifi).toHaveBeenCalledTimes(1);
    expect(cb.onRehber).toHaveBeenCalledTimes(1);
    expect(cb.onMenu).toHaveBeenCalledTimes(1);
  });

  it('KK4: kartın üstünde 52 pt Konumum düğmesi; kart düğmesiz de çizilebilir', () => {
    const { r, cb } = ciz();
    fireEvent.press(r.getByLabelText('Konumum'));
    expect(cb.konum).toHaveBeenCalledTimes(1);
    expect(ciz({ konumum: null }).r.queryByLabelText('Konumum')).toBeNull();
  });
});

describe('#310 KK4: Konumum düğmesi', () => {
  it('52 pt, izin yoksa ipucu', () => {
    const r = render(<KonumumDugmesi onPress={() => undefined} izinYok />);
    const d = r.getByLabelText('Konumum');
    const stil = StyleSheet.flatten(typeof d.props.style === 'function' ? d.props.style({ pressed: false }) : d.props.style);
    expect(stil.width).toBe(52);
    expect(stil.height).toBe(52);
    expect(d.props.accessibilityHint).toBe('Konum izni gerekir');
  });
});

describe('#871 (Ürün): Açık nötr renkte, harita alt dolgusu kart kadar', () => {
  it('"Açık" kartın ikincil renginde (#4A5274; yeşil yalnız "gezildi"), "Varışta kapalı" uyarı renginde', () => {
    const acik = StyleSheet.flatten(ciz().r.getByText('Açık').props.style);
    expect(acik.color).toBe('#4A5274');
    const k = kart({ acik: false });
    const r = render(
      <GeziKarti kart={k} kartlar={[k]} konum={null} onYolTarifi={jest.fn()} onRehber={jest.fn()} onMenu={jest.fn()} onKapat={jest.fn()} konumum={null} />,
    );
    const kapali = r.getByText(/kapalı/i);
    expect(StyleSheet.flatten(kapali.props.style).color).toBe(renk.uyari);
  });

  it('altBosluk = ölçülen kart yüksekliği + 12 (ölçülmeden tahmin); Konumum düğmesi katılmaz', () => {
    expect(geziKartiAltBoslugu(238)).toBe(250);
    expect(geziKartiAltBoslugu(0)).toBe(GEZI_KARTI_YALNIZ_TAHMINI + 12);
    const onKartLayout = jest.fn();
    const onLayout = jest.fn();
    const { r } = ciz({ onKartLayout, onLayout });
    // Kartın sürükleme yakalayıcısı fireEvent'i engeller (onStartShouldSetResponder → false); onLayout doğrudan çağrılır.
    r.getByTestId('gezi-karti').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 238 } } });
    expect(onKartLayout).toHaveBeenCalledTimes(1);
    expect(onLayout).not.toHaveBeenCalled();
  });
});
