// #1070 (test kullanıcısı koşu 7): Plan › güne dokununca web'de hata sınırı. Kök neden: `Cizgi` simge yolunu (`SymbolPath`)
// Maps JS'in `maps` kütüphanesinden okuyordu; `SymbolPath` `core` kütüphanesindedir (`maps.SymbolPath` undefined). Genel
// bakışın düz çizgisi simgesiz olduğu için çalışıyor, gün detayının oklu (yürüyüş) ya da noktalı (kuş uçuşu) çizgisi
// efektte "Cannot read properties of undefined" ile düşüyordu. Taklit kütüphaneler gerçek Maps JS'teki dağılımla aynı:
// `SymbolPath` yalnız `core`'da.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { genelHaritaVerisi, gunHaritasiCizgileri } from '@/features/plan/genelBakis';
import { programCizgileri } from '@/features/program/haritaVerisi';
import type { RotaHaritasi } from '@/features/program/sorgular';
import type { TempoSonucu } from '@/schedule/tempo';
import type { Durak, Gun, Mekan } from '@/lib/tipler';

import type { HaritaCizgisi, HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

type CizgiSecenegi = { strokeWeight: number; icons?: { icon: { path: unknown }; offset?: string; repeat?: string }[] };
const mockCizilen: CizgiSecenegi[] = [];
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown }) => <View>{p.children as never}</View>;
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  class Polyline {
    constructor(o: CizgiSecenegi) {
      mockCizilen.push(o);
    }
    setMap() {}
  }
  const kutuphaneler: Record<string, unknown> = {
    maps: { Polyline },
    core: { SymbolPath: { CIRCLE: 'daire', FORWARD_OPEN_ARROW: 'ok' } },
  };
  const harita = {};
  return {
    __esModule: true,
    APIProvider: Gecir,
    Map,
    AdvancedMarker: Bos,
    Marker: Bos,
    Circle: Bos,
    useMap: () => harita,
    useMapsLibrary: (ad: string) => kutuphaneler[ad] ?? null,
    // #1068 yükleme kapısı (main'de #1076'dan önce birleşti): harita yüklendi.
    useApiLoadingStatus: () => 'LOADED',
  };
});

process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const SEYAHAT = 's1';
const gun = (id: string, index: number): Gun => ({ id, trip_id: SEYAHAT, index, date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null });
const mekan = (id: string, lat: number, lng: number): Mekan => ({ id, trip_id: SEYAHAT, place_id: `p-${id}`, primary_type: 'museum', lat, lng, google_fetched_at: '2026-12-03T00:00:00Z', default_minutes: 60, added_by: null, note: null, created_at: '2026-12-03T00:00:00Z' });
const durak = (id: string, dayId: string, mekanId: string, orderKey: string): Durak => ({ id, trip_id: SEYAHAT, day_id: dayId, place_ref: mekanId, order_key: orderKey, minutes: 60, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false });

const A = { lat: 40.735, lng: 31.605 };
const B = { lat: 40.74, lng: 31.61 };
const ciz = (c: Partial<HaritaCizgisi>): HaritaCizgisi => ({ id: 'c', noktalar: [A, B], renk: '#2f5bd3', ...c });

function cizdir(cizgiler: HaritaCizgisi[]) {
  mockCizilen.length = 0;
  render(<Harita merkez={A} zoom={13} cizgiler={cizgiler} />);
  return mockCizilen;
}

/**
 * Gün detayının çizgileri, Plan ekranındaki yolla (`program.tsx`: `programCizgileri` → `gunHaritasiCizgileri`): seçili günün
 * durak noktaları (otel yok), rota gelmeden önce (kuş uçuşu, noktalı) ya da rota geldikten sonra (yürüyüş, oklu).
 */
function gunDetayiCizgileri(mekanlar: Mekan[], rotali: boolean) {
  const noktalar = mekanlar.map((m) => ({ key: m.place_id, lat: m.lat!, lng: m.lng! }));
  const rotalar: RotaHaritasi = {};
  if (rotali)
    for (let i = 1; i < noktalar.length; i++) {
      const [a, z] = [noktalar[i - 1], noktalar[i]];
      rotalar[`${a.key}>${z.key}`] = { from_key: a.key, to_key: z.key, seconds: 600, meters: 800, mode: 'WALK', polyline: '', drive_seconds: null, drive_meters: null };
    }
  return gunHaritasiCizgileri(
    programCizgileri({
      gunler: [gun('g1', 1), gun('g2', 2)],
      tempolar: new Map([['g1', { sira: noktalar } as unknown as TempoSonucu]]),
      seciliGunId: 'g1',
      seciliNoktalar: noktalar,
      rotalar,
      bacak: () => ({ yuruyusSn: 600, taksiSn: null, kestirim: !rotali }),
      gecilenBacak: 0,
    }),
  );
}

describe('#1070 web gün haritası çizgileri', () => {
  it('gün detayı, 1 duraklı gün (otelsiz): bacak yok, çizgi yok', () => {
    expect(cizdir(gunDetayiCizgileri([mekan('m1', A.lat, A.lng)], false))).toEqual([]);
  });

  it.each([
    ['rota gelmeden (kuş uçuşu)', false],
    ['rota geldikten sonra (yürüyüş)', true],
  ])('gün detayı, 2 duraklı gün %s: çizgi çizilir, simge core SymbolPath ile (koşu 7: önerilerden 1 + haritadan 1 yer)', (_ad, rotali) => {
    const cizgiler = gunDetayiCizgileri([mekan('m1', A.lat, A.lng), mekan('m2', B.lat, B.lng)], rotali);
    expect(cizgiler.length).toBeGreaterThan(0);
    const simgeli = cizdir(cizgiler).filter((c) => c.icons);
    expect(simgeli.length).toBeGreaterThan(0);
    for (const c of simgeli) expect(['ok', 'daire']).toContain(c.icons?.[0].icon.path);
  });

  it('koşu 7 verisi: 1 duraklı gün + boş gün genel bakışta çizgisiz, hata yok', () => {
    const v = genelHaritaVerisi({ gunler: [gun('g1', 1), gun('g2', 2)], duraklar: [durak('d1', 'g1', 'm1', 'a0')], mekanlar: [mekan('m1', A.lat, A.lng)] });
    expect(v.pinler).toHaveLength(1);
    expect(cizdir(v.cizgiler)).toEqual([]);
  });

  it('iki duraklı gün: genel bakışın düz çizgisi simgesiz tek katman', () => {
    const v = genelHaritaVerisi({ gunler: [gun('g1', 1), gun('g2', 2)], duraklar: [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g1', 'm2', 'a1')], mekanlar: [mekan('m1', A.lat, A.lng), mekan('m2', B.lat, B.lng)] });
    const cizilen = cizdir(v.cizgiler);
    expect(cizilen).toHaveLength(1);
    expect(cizilen[0].icons).toBeUndefined();
  });

  it('gün detayı: yürüyüş bacağı (oklu) çökmez, oklar core SymbolPath ile', () => {
    const cizilen = cizdir([ciz({ id: 'y', opaklik: 0.9 })]);
    expect(cizilen.map((c) => c.strokeWeight)).toEqual([11, 9, 5.5]);
    expect(cizilen[2].icons?.[0].icon.path).toBe('ok');
    // #312 KK3: oklar arası 64 px (native `OK_ARALIGI_PX` ile aynı), ilki 32 px'te.
    expect(cizilen[2].icons?.[0]).toEqual(expect.objectContaining({ offset: '32px', repeat: '64px' }));
  });

  it('gün detayı: kuş uçuşu, araba ve konum çizgileri (noktalı) core SymbolPath ile', () => {
    const cizilen = cizdir([ciz({ id: 'k', kesik: true }), ciz({ id: 'i', kesik: true, ince: true }), ciz({ id: 'a', kesik: true, arac: true }), ciz({ id: 'n', konum: true })]);
    const noktali = cizilen.filter((c) => c.icons);
    expect(noktali.length).toBeGreaterThanOrEqual(4);
    for (const c of noktali) expect(c.icons?.[0].icon.path).toBe('daire');
  });
});
