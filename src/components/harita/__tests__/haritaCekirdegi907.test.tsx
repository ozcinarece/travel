// #907: HaritaCekirdegi — KK4 sınırı haritaya giden pinlerde, önizleme kadrajı yalnız içerik değişince yenilenir, statik
// harita dokunuşa kapalı.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { View } from 'react-native';

import { HaritaCekirdegi } from '@/components/harita/cekirdek/HaritaCekirdegi';
import { kadraj } from '@/components/harita/cekirdek/kamera';
import { durakPini, konumPini, oneriPini, otelPini } from '@/components/harita/cekirdek/pinler';

const mockHarita: { son: Record<string, unknown> | null } = { son: null };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: Record<string, unknown>) => {
    mockHarita.son = p;
    return null;
  },
}));

const A = { lat: 39.7, lng: 30.5 };
const B = { lat: 39.71, lng: 30.52 };
const son = () => mockHarita.son as { pinler: { id: string }[]; sigdir?: object };

describe('#907 HaritaCekirdegi', () => {
  it('KK4: dört pin türü verilse de haritaya en çok üç tür gider', () => {
    render(<HaritaCekirdegi merkez={A} pinler={[durakPini('d', A, 1), otelPini('o', B), oneriPini('y', A), konumPini('k', B)]} />);
    expect(son().pinler.map((p) => p.id)).toEqual(['d', 'o', 'k']);
  });

  it('önizleme kadrajı: aynı içerikli yeni nesne yeniden sığdırmaz; içerik değişince sığdırır; sigdir önce gelir', () => {
    const r = render(<HaritaCekirdegi merkez={A} kadraj={kadraj([A, B])} />);
    const ilk = son().sigdir;
    r.rerender(<HaritaCekirdegi merkez={A} kadraj={kadraj([{ ...A }, { ...B }])} />);
    expect(son().sigdir).toBe(ilk);
    r.rerender(<HaritaCekirdegi merkez={A} kadraj={kadraj([A])} />);
    expect(son().sigdir).not.toBe(ilk);
    const istek = { noktalar: [B], ust: 10, alt: 10 };
    r.rerender(<HaritaCekirdegi merkez={A} kadraj={kadraj([A])} sigdir={istek} />);
    expect(son().sigdir).toBe(istek);
  });

  it('statik harita dokunuşa kapalı bir kabın içinde', () => {
    const r = render(<HaritaCekirdegi statik merkez={A} />);
    expect(r.UNSAFE_getByType(View).props.pointerEvents).toBe('none');
  });
});
