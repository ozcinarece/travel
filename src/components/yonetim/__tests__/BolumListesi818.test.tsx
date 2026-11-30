import { describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { ty } from '@/features/yonetim/metin';
import type { TaslakBolum } from '@/features/yonetim/rehberTaslak';

import { BolumListesi, sekmedeKisalir } from '../rehber/BolumListesi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
Object.assign(window, { addEventListener: jest.fn(), removeEventListener: jest.fn() });
// ··· menüsü dışarı tıklamayı belge üstünden dinler; RN test ortamında `document` yok.
Object.assign(globalThis, { document: { addEventListener: jest.fn(), removeEventListener: jest.fn() } });

const bolum = (id: string, baslik: string, tur: TaslakBolum['bolum']): TaslakBolum => ({ id, baslik, ozet: null, govde: '', gizli: false, bolum: tur });
const NOT = ty('rehberEditor.sekmedeKisalir');
const UZUN = 'Gece hayatı ve Porsuk kıyısındaki barlar';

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

// #818 KK4 (kanvas `Rehber_v21_Sekmeler` C, satır 05).
describe('#818 BO: uzun serbest bölüm adı notu', () => {
  it('metin', () => {
    expect(NOT).toBe('Uygulamada sekmede kısalabilir');
  });

  it('sınır 20 karakter; emoji tek sayılır, baştaki/sondaki boşluk sayılmaz', () => {
    expect(sekmedeKisalir('a'.repeat(20))).toBe(false);
    expect(sekmedeKisalir('a'.repeat(21))).toBe(true);
    expect(sekmedeKisalir(`${'a'.repeat(19)}🌙`)).toBe(false);
    expect(sekmedeKisalir(`  ${'a'.repeat(20)}  `)).toBe(false);
  });

  it('serbest bölümde 20 karakteri geçen adın altında not; satıra aria-describedby ile bağlı', () => {
    const e = ciz([bolum('b1', UZUN, null), bolum('b2', 'Kahvaltı', null)]);
    const not = e.getByText(NOT);
    expect(not.props.nativeID).toBe('bolum-kisalir-b1');
    const satirlar = e.UNSAFE_root.findAll((n) => n.type === 'div' && n.props.role === 'button');
    expect(satirlar[0].props['aria-describedby']).toBe('bolum-kisalir-b1');
    expect(satirlar[1].props['aria-describedby']).toBeUndefined();
    expect(e.getAllByText(NOT)).toHaveLength(1);
  });

  it('türlü bölümde "Sekmede: {ad}" kalır, kısalma notu çıkmaz', () => {
    const e = ciz([bolum('b1', 'İstanbul’da ne yenir, nerede yenir', 'yemek')]);
    expect(e.queryByText(NOT)).toBeNull();
    expect(e.getByText(/^Sekmede:/)).toBeTruthy();
  });

  it('ad yazılırken de görünür: girdi 20 karakteri geçince not çıkar, kısalınca kalkar', () => {
    const e = ciz([bolum('b1', 'Kahvaltı', null)]);
    const dugme = e.UNSAFE_root.find((n) => n.type === 'button' && n.props['aria-label'] === ty('rehberEditor.menu.ac'));
    act(() => dugme.props.onClick({ stopPropagation: () => {} }));
    const adlandir = e.UNSAFE_root.find((n) => n.type === 'button' && n.props.role === 'menuitem' && [n.props.children].flat()[0] === ty('rehberEditor.menu.adlandir'));
    act(() => adlandir.props.onClick({ stopPropagation: () => {} }));
    const girdi = () => e.UNSAFE_root.find((n) => n.type === 'input');
    expect(e.queryByText(NOT)).toBeNull();
    act(() => girdi().props.onChange({ target: { value: UZUN } }));
    expect(e.getByText(NOT)).toBeTruthy();
    expect(girdi().props['aria-describedby']).toBe('bolum-kisalir-b1');
    act(() => girdi().props.onChange({ target: { value: 'Gece hayatı' } }));
    expect(e.queryByText(NOT)).toBeNull();
    expect(girdi().props['aria-describedby']).toBeUndefined();
  });
});
