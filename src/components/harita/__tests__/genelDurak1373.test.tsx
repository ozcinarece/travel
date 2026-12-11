// #1373 KK1 · KK2 · KK4 (kanvas `Plan_v13_Genel`): Plan genel bakış haritasında durak 24 pt numarasız daire — gün renginde
// dolgu, 2 pt beyaz kenar, gölge `0 1 3 rgba(14,20,48,.25)`, çapa merkez. Gün detayı ve diğer haritalar numaralı kareyi korur.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { genelHaritaVerisi } from '@/features/plan/genelBakis';
import { ustHaritaVerisi } from '@/features/gezi/ustHarita';
import { programPinleri } from '@/features/program/haritaVerisi';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { gunRengi, renk } from '@/theme';

import { genelDurakPini, pinTuru } from '../cekirdek/pinler';
import { GENEL_DURAK, pinCapasi, pinCapi, pinKutusu, v18Capasi } from '../geo';
import { PinIcerigi } from '../PinIcerigi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const gun = (id: string, index: number) => ({ id, index, trip_id: 't', date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as Gun;
const mekan = (id: string, lat: number) => ({ id, place_id: `p${id}`, lat, lng: 30.5, primary_type: 'museum' }) as unknown as Mekan;
const durak = (id: string, day: string, mekanId: string, order: string) =>
  ({ id, day_id: day, place_ref: mekanId, order_key: order, skipped: false, completed_at: null }) as unknown as Durak;

const gunler = [gun('g1', 1), gun('g2', 2)];
const mekanlar = [mekan('a', 39.7), mekan('b', 39.8), mekan('c', 39.9)];
const duraklar = [durak('1', 'g1', 'a', 'a'), durak('2', 'g1', 'b', 'b'), durak('3', 'g2', 'c', 'a')];

describe('#1373 KK1: genel bakış durağı', () => {
  it('genel bakış pinleri `genelDurak` türünde, gün renginde, numarasız', () => {
    const { pinler } = genelHaritaVerisi({ gunler, duraklar, mekanlar });
    expect(pinler.map((p) => [p.tur, p.renk, p.etiket])).toEqual([
      ['genelDurak', gunRengi(1), undefined],
      ['genelDurak', gunRengi(1), undefined],
      ['genelDurak', gunRengi(2), undefined],
    ]);
    // Anlam türü yine gün durağı (bir ekranda en fazla üç pin türü kuralı).
    expect(pinler.every((p) => pinTuru(p) === 'durak')).toBe(true);
  });

  it('24 pt daire, 2 pt beyaz kenar, gölge 0 1 3 Gece %25, numara yok; çapa ve kutu merkezde 24 pt', () => {
    const pin = genelDurakPini('genel:1', { lat: 39.7, lng: 30.5 }, 2);
    const { getByTestId, UNSAFE_queryAllByType } = render(<PinIcerigi pin={pin} />);
    const d = StyleSheet.flatten(getByTestId('genel-durak').props.style);
    expect(d).toEqual(
      expect.objectContaining({
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: renk.zemin,
        backgroundColor: gunRengi(2),
        shadowColor: renk.metin,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
      }),
    );
    expect(renk.metin.toLowerCase()).toBe('#0e1430');
    expect(UNSAFE_queryAllByType(Text)).toHaveLength(0);
    expect(GENEL_DURAK.cap).toBe(24);
    expect(v18Capasi(pin)).toEqual({ x: 0.5, y: 0.5 });
    const k = pinKutusu(pin, 100, 100);
    expect([k.x2 - k.x1, k.y2 - k.y1]).toEqual([24, 24]);
  });
});

describe('#1373 KK2 · KK4: diğer haritalar numaralı kare', () => {
  it('gün detayı (Program haritasının `programPinleri` yolu, seçili gün) numaralı 30 pt kare kalır (#1385 KK5)', () => {
    // #1385 KK5: pin çekirdeği değil, ekranın kullandığı yol (`program.tsx` → `programPinleri`) sınanır.
    const tempolar = new Map([['g1', { sira: ['a', 'b'] }]]) as never;
    const pinler = programPinleri({ gunUclari: new Map(), mekanlar, duraklar, gunler, tempolar, adlar: undefined, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null });
    const gunun = pinler.filter((p) => p.opaklik === undefined || p.opaklik === 1);
    expect(gunun.map((p) => [p.tur, p.renk, p.etiket])).toEqual([
      ['durak', gunRengi(1), '1'],
      ['durak', gunRengi(1), '2'],
    ]);
    expect(pinler.some((p) => p.tur === 'genelDurak')).toBe(false);
    const pin = gunun[1]!;
    expect(pinCapi(pin)).toBe(30);
    expect(pinCapasi(pin).x).toBe(0.5);
    const { getByText } = render(<PinIcerigi pin={pin} />);
    expect(getByText('2')).toBeTruthy();
  });

  it('Gezi sayfası üst haritası numaralı durak pinini korur', () => {
    const v = ustHaritaVerisi({ gunler, duraklar, mekanlar, hal: 'plan', bugunGunId: null, konum: null, otel: null, oneriler: [], bugunCizgileri: [] });
    expect(v.pinler.map((p) => [p.tur, p.etiket])).toEqual([
      ['durak', '1'],
      ['durak', '2'],
      ['durak', '1'],
    ]);
  });
});
