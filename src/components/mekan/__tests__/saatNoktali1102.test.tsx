// #1102 KK1–KK3: mekan panelinde açılış ve kapanış saati noktalı ("09.00"), harita kartıyla aynı yardımcıdan (`saatEkli(…, '.')`,
// `saatNoktali`). Ekran okuyucu görünen metni okur; ayrı etiket yok.
import { describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import type { TamYer } from '@/features/yerler/api';
import { saatEkli, saatleriNoktali, saatNoktali } from '@/lib/zaman';

import { MekanPaneli } from '../MekanPaneli';

let mockYer: Partial<TamYer> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn(), hataBildir: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/icerik/Kalp', () => ({ Kalp: () => null }));
jest.mock('@/features/icerik/sorgular', () => ({ useYerRehberi: () => ({ data: null, isPending: false, isError: false }) }));
jest.mock('@/features/yerler/api', () => {
  const bos = { data: undefined, isPending: true, isError: false, isFetching: false, error: null, refetch: () => undefined };
  return {
    placesHatasi: () => null,
    usePlaceFoto: () => bos,
    useTamYer: () => ({ ...bos, isPending: false, data: mockYer }),
    useYorumlar: () => bos,
    YorumSiniri: class extends Error {},
  };
});

function yer(ek: Partial<TamYer>): Partial<TamYer> {
  return {
    place_id: 'p1', ad: 'Kale', lat: 0, lng: 0, primary_type: 'museum', puan: 4.5, puan_sayisi: 10, acik: null, kapanis: null,
    acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null, ...ek,
  };
}

function ciz(y: Partial<TamYer>) {
  mockYer = y;
  const r = render(
    <MekanPaneli
      placeId="p1"
      dakika={60}
      onSure={() => undefined}
      baglam="kesfet"
      icinde={false}
      onCta={() => undefined}
      onYolTarifi={() => undefined}
      onKapat={() => undefined}
    />,
  );
  const kok = r.UNSAFE_root.findAll((n) => typeof (n.props as { onLayout?: unknown }).onLayout === 'function')[0];
  act(() => {
    (kok.props as { onLayout: (e: unknown) => void }).onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } });
  });
  return r;
}

/** Ekrandaki bütün metinler (iç içe Text'ler birleşik). */
function metinler(r: ReturnType<typeof render>): string {
  return JSON.stringify(r.toJSON());
}

describe('#1102 saatNoktali', () => {
  it('"09:00" → "09.00"; harita kartının kapanış yardımcısıyla aynı biçim', () => {
    expect(saatNoktali('09:00')).toBe('09.00');
    expect(saatNoktali('18:30')).toBe('18.30');
    expect(saatEkli('18:00', 'yonelme', '.')).toBe("18.00'e");
  });
});

describe('#1102 MekanPaneli saatleri', () => {
  it('KK1/KK3 (yalnız kapalı yer): açılış saati "bugün 09.00" (başlık satırı ve Bugün satırı); ":" yok', () => {
    const r = ciz(yer({ acik: false, acilis: { gun: 'bugun', saat: '09:00' } }));
    const m = metinler(r);
    expect(m.match(/bugün 09\.00/g)?.length).toBe(2);
    expect(m).not.toContain('09:00');
  });

  it('KK1: yarın açılan yerde "yarın 09.30"', () => {
    const m = metinler(ciz(yer({ acik: false, acilis: { gun: 'yarin', saat: '09:30' } })));
    expect(m).toContain('yarın 09.30');
    expect(m).not.toContain('09:30');
  });

  it("KK1: açık yerde kapanış \"18.00'e kadar\"", () => {
    const m = metinler(ciz(yer({ acik: true, kapanis: '18:00' })));
    expect(m).toContain("18.00'e");
    expect(m).not.toContain('18:00');
  });
});

describe('#1113 Bugün satırı açık yerde de noktalı', () => {
  it('saatleriNoktali: metindeki her "HH:MM" noktalı, gerisi aynı', () => {
    expect(saatleriNoktali('09:00–18:00')).toBe('09.00–18.00');
    expect(saatleriNoktali('09:00–12:30, 13:30–18:00')).toBe('09.00–12.30, 13.30–18.00');
    expect(saatleriNoktali('9:00–17:30')).toBe('09.00–17.30');
    expect(saatleriNoktali('24 saat açık')).toBe('24 saat açık');
  });

  it('KK1/KK2: açık yerde Bugün satırı "09.00–18.00"; "09:" hiç yok', () => {
    const m = metinler(ciz(yer({ acik: true, kapanis: '18:00', bugun: '09:00–18:00' })));
    expect(m).toContain('09.00–18.00');
    expect(m).not.toContain('09:');
    expect(m).not.toContain('18:00');
  });

  it('KK1: açık/kapalı bilgisi yokken de Bugün satırı noktalı', () => {
    const m = metinler(ciz(yer({ bugun: '10:00–17:30' })));
    expect(m).toContain('10.00–17.30');
    expect(m).not.toContain('10:00');
  });
});
