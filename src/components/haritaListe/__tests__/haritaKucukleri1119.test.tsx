// #1119 (#1114 · #1115 incelemelerinin küçükleri): KK1 yer kartındaki açılış saati `zaman.saatNoktali` ile yazılır (görünür fark
// yok: "bugün 09.00"). KK2 (#964 KK3): satırı listede olmayan (komşu bölgenin) pine dokununca seçim "Tüm {il}"e geçer ve kamera
// da bütün yerlere sığar; harita ile liste ayrışmaz. Google'a istek yok (`useTamYer` taklit, supabase boş).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockTamYer = jest.fn((..._a: unknown[]) => ({ data: undefined as unknown }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
const mockSaatNoktali = jest.fn((hhmm: string) => hhmm);
jest.mock('@/lib/zaman', () => {
  const g = jest.requireActual<typeof import('@/lib/zaman')>('@/lib/zaman');
  return {
    ...g,
    saatNoktali: (hhmm: string) => {
      mockSaatNoktali(hhmm);
      return g.saatNoktali(hhmm);
    },
  };
});
type HaritaP = {
  onPinBas?: (id: string) => void;
  seciliId?: string | null;
  odak?: { konum: { lat: number; lng: number } };
  sigdir?: { noktalar: { lat: number; lng: number }[] };
};
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa' }) as HaritaListeYeri;
// Merkez'de 6 (p1–p6), Mudurnu'da 6 (p7–p12) yer: iki bölge.
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
];

function kur() {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1119"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
      tz="Europe/Istanbul"
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}

const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));

beforeEach(() => {
  mockTamYer.mockReset();
  mockTamYer.mockReturnValue({ data: undefined });
  mockSaatNoktali.mockClear();
});

describe('#1119 harita listesi küçükleri', () => {
  it('KK1: kapalı yerin açılış saati `saatNoktali` ile yazılır ("Kapalı · bugün 09.00")', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { acik: false, kapanis: null, acilis: { gun: 'bugun', saat: '09:00' } } : undefined }));
    kur();
    pinBas('o:p1');
    expect(mockSaatNoktali).toHaveBeenCalledWith('09:00');
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/^Kapalı · bugün 09\.00 · /);
  });

  it('KK2 (#964 KK3): bölge seçiliyken komşu bölgenin pinine dokununca seçim "Tüm Bolu"ya geçer ve kamera bütün yerlere sığar', () => {
    kur();
    fireEvent.press(screen.getByText(t('kesfet.v24.bolge', { ad: 'Mudurnu', n: 6 })));
    const bolgeKadraji = mockHarita.son.sigdir;
    expect(bolgeKadraji?.noktalar).toHaveLength(6);
    const odak = mockHarita.son.odak;

    // p1 Merkez'de: Mudurnu listesinde satırı yok.
    pinBas('o:p1');
    expect(mockHarita.son.seciliId).toBe('o:p1');
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    expect(mockHarita.son.sigdir).not.toBe(bolgeKadraji);
    expect(mockHarita.son.sigdir?.noktalar).toHaveLength(12);
    expect(mockHarita.son.sigdir?.noktalar).toEqual(expect.arrayContaining([{ lat: 40.735, lng: 31.607 }, { lat: 40.47, lng: 31.21 }]));
    // Sığdırma pine kaydırmanın yerine geçer: ayrıca odak isteği gönderilmez.
    expect(mockHarita.son.odak).toBe(odak);

    // Satırı listede olan pine dokunmak kadrajı değiştirmez; kamera yalnız pine kayar.
    const tumKadraji = mockHarita.son.sigdir;
    pinBas('o:p8');
    expect(mockHarita.son.sigdir).toBe(tumKadraji);
    expect(mockHarita.son.odak).not.toBe(odak);
  });
});
