// #862 (#857 takibi): konumsuz durağa gelen bacak da "Yol süresi bilinmiyor" (KK1); gezilmiş konumsuz satırda alt satır
// "· gezildi"siz, ekran okuyucu yine "gezildi" der (KK2).
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { DurakSatirlari, durakEtiketi, type PlanSatirGorunumu } from '@/components/plan/PlanListesi';
import { konumsuzAlt, planSatirlari } from '@/features/plan/planListesi';
import { t } from '@/i18n';
import type { Durak, Mekan } from '@/lib/tipler';
import { programHesapla, type ProgramDuragi } from '@/schedule/program';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const otel = { lat: 41.9, lng: 12.5 };
const d = (id: string, ek: Partial<ProgramDuragi> = {}): ProgramDuragi => ({
  id,
  key: id,
  konum: { lat: 41.9 + Number(id.slice(1)) * 0.005, lng: 12.5 },
  dakika: 60,
  tamamlandiDk: null,
  skipped: false,
  ...ek,
});
const sabit = () => ({ sn: 600, m: 800 });

const satir = (id: string, ek: Partial<PlanSatirGorunumu> = {}): PlanSatirGorunumu => ({
  id,
  mekanId: `m-${id}`,
  numara: Number(id),
  numaraRengi: '#2c64f5',
  saat: '10:00',
  ad: `Durak ${id}`,
  alt: 'Müze · 1 sa',
  gelis: null,
  vurgulu: false,
  buradasin: false,
  gecildi: false,
  atlandi: false,
  ...ek,
});

describe('#862 KK1 · konumsuz durağa gelen bacak', () => {
  it('önünde konumlu durak varsa gelen bacak da bilinmiyor; giden bacak eskisi gibi', () => {
    const p = programHesapla({ baslangic: '09:00', duraklar: [d('d1'), d('d2', { konum: null }), d('d3')], otel: null, yuruyus: sabit, simdiDk: null });
    expect(p.satirlar.map((s) => !!s.yolBilinmiyor)).toEqual([false, true, true]);
  });

  it('ilk durak konumsuzsa: otel varken gelen bacak bilinmiyor, otel yokken bacak hiç yok', () => {
    const otelli = programHesapla({ baslangic: '09:00', duraklar: [d('d1', { konum: null }), d('d2')], otel, yuruyus: sabit, simdiDk: null });
    expect(otelli.satirlar.map((s) => !!s.yolBilinmiyor)).toEqual([true, true]);
    const otelsiz = programHesapla({ baslangic: '09:00', duraklar: [d('d1', { konum: null }), d('d2')], otel: null, yuruyus: sabit, simdiDk: null });
    expect(otelsiz.satirlar.map((s) => !!s.yolBilinmiyor)).toEqual([false, true]);
  });

  it('atlanan durak araya girse de konumsuz durağa gelen bacak bilinmiyor; atlananda bayrak yok', () => {
    const p = programHesapla({ baslangic: '09:00', duraklar: [d('d1'), d('d2', { skipped: true }), d('d3', { konum: null })], otel: null, yuruyus: sabit, simdiDk: null });
    const durak = (id: string, skipped = false) => ({ id, place_ref: `m${id}`, skipped }) as Durak;
    const mekan = (id: string) => ({ id: `m${id}`, place_id: id, primary_type: null, lat: null, lng: null }) as unknown as Mekan;
    const satirlar = planSatirlari(
      [durak('d1'), durak('d2', true), durak('d3')],
      new Map(['d1', 'd2', 'd3'].map((x) => [`m${x}`, mekan(x)])),
      p.satirlar,
    );
    expect(satirlar.map((s) => s.yolBilinmiyor)).toEqual([false, false, true]);
  });

  it('listede konumsuz durağın hem önünde hem ardında "Yol süresi bilinmiyor" satırı', () => {
    const ekran = render(
      <DurakSatirlari
        bugun={false}
        onDurak={() => undefined}
        onDurakUzunBas={() => undefined}
        satirlar={[satir('1'), satir('2', { konumsuz: 'guncellenemedi', alt: konumsuzAlt('guncellenemedi', 60), gelisBilinmiyor: true }), satir('3', { gelisBilinmiyor: true })]}
      />,
    );
    expect(ekran.getByTestId('yolBilinmiyor:2')).toBeTruthy();
    expect(ekran.getByTestId('yolBilinmiyor:3')).toBeTruthy();
    expect(ekran.queryByTestId('yolBilinmiyor:1')).toBeNull();
  });
});

describe('#862 KK2 · konumsuz alt satır', () => {
  it('"· gezildi" yazılmaz; süre kalır', () => {
    expect(konumsuzAlt('guncellenemedi', 60)).toBe(`${t('plan.konumGuncellenemedi')} · 1 sa`);
    expect(konumsuzAlt('bulunamadi', 45)).toBe(`${t('plan.konumBulunamadi')} · 45 dk`);
    expect(konumsuzAlt('guncellenemedi', 60)).not.toContain(t('plan.gezildi'));
  });

  it('ekran okuyucu gezilmiş konumsuz durakta "gezildi" der; gezilmemişte ya da konumluda eklemez', () => {
    const alt = konumsuzAlt('guncellenemedi', 60);
    expect(durakEtiketi({ saat: '10:00', ad: 'Han', alt, vurgulu: false, konumsuz: 'guncellenemedi', gecildi: true })).toBe(
      `10:00, Han, ${alt}, ${t('plan.gezildi')}`.replace(/ · /g, ', '),
    );
    expect(durakEtiketi({ saat: '10:00', ad: 'Han', alt, vurgulu: false, konumsuz: 'guncellenemedi', gecildi: false })).not.toContain(t('plan.gezildi'));
    expect(durakEtiketi({ saat: '10:00', ad: 'Han', alt: `Müze · 1 sa · ${t('plan.gezildi')}`, vurgulu: false, gecildi: true }).match(new RegExp(t('plan.gezildi'), 'g'))).toHaveLength(1);
  });
});
