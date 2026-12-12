// #1479 KK2 (#1469 KK2'nin bağlantısı): `HaritaListe` pencerenin sistem yazı büyütmesini (`useWindowDimensions().fontScale`)
// v40 yerleşimine verir; bölge adının çakışma kutusu çizilen adla aynı çarpanla büyür. Yerleşimin kendisi
// `harita/__tests__/bolgeAdiTam1285.test.tsx` ve `bolgeAdiFontScale1479.test.tsx`'te; burada yalnız ekranın onu çağırışı.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { v40Yerlesim } from '@/features/yerler/haritaV40';

const mockOlcek = { deger: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockOlcek.deger }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/yerler/haritaV40', () => {
  const gercek = jest.requireActual<typeof import('@/features/yerler/haritaV40')>('@/features/yerler/haritaV40');
  return { ...gercek, v40Yerlesim: jest.fn(gercek.v40Yerlesim) };
});
const yerlesimMock = v40Yerlesim as jest.MockedFunction<typeof v40Yerlesim>;

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa' }) as HaritaListeYeri;
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 3 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 3 }, (_, i) => yer(i + 4, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
];

const kur = () => (
  <HaritaListe
    yerler={YERLER}
    kategoriler={null}
    ipucuAnahtari="test1479"
    kategori={null as never}
    onKategori={() => undefined}
    ilAdi="Bolu"
    otel={null}
    merkez={{ lat: 40.735, lng: 31.607 }}
    ilkMerkez={{ lat: 40.735, lng: 31.607 }}
    ilkZoom={9}
    listede={() => false}
    onDegistir={() => undefined}
    onAc={() => undefined}
  />
);

describe('#1479 KK2: HaritaListe fontScale\'i yerleşime verir', () => {
  beforeEach(() => {
    yerlesimMock.mockClear();
  });

  it.each([1, 1.3, 2])('pencerenin fontScale %p ise yerleşim aynı fontScale ile hesaplanır', (f) => {
    mockOlcek.deger = f;
    render(kur());
    expect(yerlesimMock).toHaveBeenCalled();
    for (const [girdi] of yerlesimMock.mock.calls) expect(girdi.fontScale).toBe(f);
  });

  it('fontScale değişince yerleşim yeni çarpanla yeniden hesaplanır', () => {
    mockOlcek.deger = 1;
    const r = render(kur());
    mockOlcek.deger = 1.3;
    yerlesimMock.mockClear();
    r.rerender(kur());
    expect(yerlesimMock).toHaveBeenCalled();
    expect(yerlesimMock.mock.calls.at(-1)![0].fontScale).toBe(1.3);
  });
});
