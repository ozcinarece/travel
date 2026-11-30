import { describe, expect, it } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';

import { Sekme, SekmeSatiri, solmaDurumu } from '../Sekme';

// #818 KK1: taşan sekme satırının kenarlarında 24 px solma (kanvas `Rehber_v21_Sekmeler` A–B).
describe('solmaDurumu (#818 KK1)', () => {
  it('satır sığıyorsa solma yok', () => {
    expect(solmaDurumu(340, 360, 0)).toEqual({ sol: false, sag: false });
    expect(solmaDurumu(360.5, 360, 0)).toEqual({ sol: false, sag: false });
  });
  it('başta: yalnız sağda (kanvas A)', () => {
    expect(solmaDurumu(464, 360, 0)).toEqual({ sol: false, sag: true });
  });
  it('sonda: yalnız solda (kanvas B)', () => {
    expect(solmaDurumu(464, 360, 104)).toEqual({ sol: true, sag: false });
    expect(solmaDurumu(464, 360, 103.5)).toEqual({ sol: true, sag: false });
  });
  it('ortada: iki yanda', () => {
    expect(solmaDurumu(464, 360, 50)).toEqual({ sol: true, sag: true });
  });
  it('genişlik bilinmeden solma yok', () => {
    expect(solmaDurumu(464, 0, 0)).toEqual({ sol: false, sag: false });
  });
});

describe('SekmeSatiri solma (#818)', () => {
  const ad = ['Nasıl gezilir', 'Ne yenir', 'Mahalleler', 'İpuçları', 'Gece hayatı ve Porsuk kıyısındaki barlar'];
  const ciz = () =>
    render(
      <SekmeSatiri aralik={24} etiket="Rehber bölümleri">
        {ad.map((b, i) => (
          <Sekme key={b} baslik={b} boyut={15} secili={i === 0} onPress={() => {}} />
        ))}
      </SekmeSatiri>,
    );

  it('taşan satırda solma kaydırmayla yer değiştirir; sığan satırda çıkmaz', () => {
    const e = ciz();
    const satir = e.getByLabelText('Rehber bölümleri');
    fireEvent(satir, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 45 } } });
    fireEvent(satir, 'contentSizeChange', 300, 45);
    expect(e.queryByTestId('sekme-solma-sag')).toBeNull();
    expect(e.queryByTestId('sekme-solma-sol')).toBeNull();

    fireEvent(satir, 'contentSizeChange', 560, 45);
    expect(e.getByTestId('sekme-solma-sag')).toBeTruthy();
    expect(e.queryByTestId('sekme-solma-sol')).toBeNull();

    fireEvent.scroll(satir, { nativeEvent: { contentOffset: { x: 100, y: 0 } } });
    expect(e.getByTestId('sekme-solma-sag')).toBeTruthy();
    expect(e.getByTestId('sekme-solma-sol')).toBeTruthy();

    fireEvent.scroll(satir, { nativeEvent: { contentOffset: { x: 200, y: 0 } } });
    expect(e.queryByTestId('sekme-solma-sag')).toBeNull();
    expect(e.getByTestId('sekme-solma-sol')).toBeTruthy();

    // Fırlatma sonunda kısılan onScroll yerine bitiş olayı da sayılır.
    fireEvent.scroll(satir, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    fireEvent(satir, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 200, y: 0 } } });
    expect(e.queryByTestId('sekme-solma-sag')).toBeNull();
  });

  it('solma dokunmayı geçirir ve 24 px genişliğinde', () => {
    const e = ciz();
    const satir = e.getByLabelText('Rehber bölümleri');
    fireEvent(satir, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 45 } } });
    fireEvent(satir, 'contentSizeChange', 560, 45);
    const solma = e.getByTestId('sekme-solma-sag');
    expect(solma.props.pointerEvents).toBe('none');
    const stil = Object.assign({}, ...[solma.props.style].flat(2));
    expect(stil).toMatchObject({ position: 'absolute', width: 24, right: 0 });
  });
});

// #818 KK2: uzun başlık en çok 200 px, tek satır; ekran okuyucu tam adı okur.
describe('Sekme uzun başlık (#818 KK2)', () => {
  it('sekme en çok 200 px, metin tek satır, etiket tam ad', () => {
    const uzun = 'Gece hayatı ve Porsuk kıyısındaki barlar';
    const e = render(<Sekme baslik={uzun} secili onPress={() => {}} />);
    const sekme = e.getByRole('tab');
    expect(sekme.props.accessibilityLabel).toBe(uzun);
    const stil = Object.assign({}, ...[sekme.props.style].flat(2));
    expect(stil.maxWidth).toBe(200);
    expect(e.getByText(uzun).props.numberOfLines).toBe(1);
  });
});
