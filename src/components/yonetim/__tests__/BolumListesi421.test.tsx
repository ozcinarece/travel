import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { ty } from '@/features/yonetim/metin';
import type { TaslakBolum } from '@/features/yonetim/rehberTaslak';
import tr from '@/i18n/tr.json';

import { BolumListesi } from '../rehber/BolumListesi';

// Rehber yazarı Storage / sorgu modüllerini içe aktarır; bu testler ağa çıkmaz.
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// Liste (yalnız web) F2 / ⌥↑↓ için pencereyi dinler; RN test ortamında pencere olayı yok.
Object.assign(window, { addEventListener: jest.fn(), removeEventListener: jest.fn() });

const bolum = (id: string, baslik: string, tur: TaslakBolum['bolum']): TaslakBolum => ({ id, baslik, ozet: null, govde: '', gizli: false, bolum: tur });

const ciz = (bolumler: TaslakBolum[]) =>
  render(
    <BolumListesi
      bolumler={bolumler}
      seciliId="b1"
      mekanSayisi={0}
      onSec={jest.fn()}
      onEkle={jest.fn()}
      onAdlandir={jest.fn()}
      onCogalt={jest.fn()}
      onGizle={jest.fn()}
      onTasi={jest.fn()}
      onYerlestir={jest.fn()}
      onSil={jest.fn()}
    />,
  );

// #421: türlü bölümün uygulamadaki sekme adı tr.json'dan gelir; BO ad alanının altında bunu söyler.
describe('#421 BO bölüm listesi: sekme adı notu', () => {
  it('KK1: türlü bölümde kısa not "Sekmede: <kısa ad>"; tam cümle satırın title ipucunda', () => {
    const ekran = ciz([bolum('b1', 'İstanbul’da ne yenir, nerede yenir', 'yemek')]);
    expect(ekran.getByText(ty('rehberEditor.sekmeNotu', { ad: tr.rehber.bolum.yemek }))).toBeTruthy();
    expect(ty('rehberEditor.sekmeNotu', { ad: tr.rehber.bolum.yemek })).toBe('Sekmede: Ne yenir');
    const satir = ekran.UNSAFE_root.find((n) => n.type === 'div' && n.props.role === 'button');
    expect(satir.props.title).toBe('Uygulamada sekme adı: Ne yenir');
  });

  it('gizli bölümde not da ad gibi 0,55 opak', () => {
    const ekran = ciz([{ ...bolum('b1', 'Ne yenir', 'yemek'), gizli: true }, bolum('b2', 'Ulaşım', 'ulasim')]);
    const sarmal = (ad: string) => ekran.UNSAFE_root.find((n) => n.type === 'div' && n.findAll((m) => m.props.nativeID === ad).length > 0 && n.props.style?.opacity !== undefined);
    expect(sarmal('bolum-sekme-b1').props.style.opacity).toBe(0.55);
    expect(sarmal('bolum-sekme-b2').props.style.opacity).toBe(1);
  });

  it('not satıra aria-describedby ile bağlı; serbest bölümde bağ yok', () => {
    const ekran = ciz([bolum('b1', 'Ne yenir', 'yemek'), bolum('b2', 'Gece hayatı', null)]);
    const not = ekran.getByText(ty('rehberEditor.sekmeNotu', { ad: tr.rehber.bolum.yemek }));
    const satirlar = ekran.UNSAFE_root.findAll((n) => n.type === 'div' && n.props.role === 'button');
    expect(satirlar).toHaveLength(2);
    expect(satirlar[0].props['aria-describedby']).toBe(not.props.nativeID);
    expect(not.props.nativeID).toBe('bolum-sekme-b1');
    expect(satirlar[1].props['aria-describedby']).toBeUndefined();
    expect(satirlar[1].props.title).toBeUndefined();
  });

  it('KK2: serbest bölümde not çıkmaz', () => {
    const ekran = ciz([bolum('b1', 'Gece hayatı', null)]);
    expect(ekran.queryByText(/^Sekmede:/)).toBeNull();
  });

  it('karışık listede not yalnız türlü bölümlerde', () => {
    const ekran = ciz([bolum('b1', 'Ulaşım', 'ulasim'), bolum('b2', 'Gece hayatı', null), bolum('b3', 'Semtler', 'mahalle')]);
    expect(ekran.getAllByText(/^Sekmede:/)).toHaveLength(2);
    expect(ekran.getByText(ty('rehberEditor.sekmeNotu', { ad: tr.rehber.bolum.ulasim }))).toBeTruthy();
    expect(ekran.getByText(ty('rehberEditor.sekmeNotu', { ad: tr.rehber.bolum.mahalle }))).toBeTruthy();
  });
});
