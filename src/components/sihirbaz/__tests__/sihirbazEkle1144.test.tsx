// #1144 (test kullanıcısı koşu 8): sihirbazın "Neleri görmek istersin?" listesinde her "+ Ekle" ilk dokunuşta satırı "Eklendi"
// yapar; ilk eklemeden sonra düğmeler kilitlenmez. Konumu boş il satırı (OSM'siz, Google konumu dolmamış; Bolu'da 48'in 26'sı)
// önceden sessizce hiçbir şey yapmıyordu: konum ortak hafif önbellekten alınıp eklenir, alınamazsa hata metni çıkar.
// Yerler sentetik (ad ve konum elle yazılmış, Google verisi değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';

import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import { ilYeriEklemeMekani, type IlYeri } from '@/features/icerik/ilOnerileri';
import { GunlukSinir, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
type Yeni = { place_id: string; lat: number; lng: number };
const mockEkle: { fn: (y: Yeni) => Promise<void> } = { fn: async () => undefined };
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: (y: Yeni) => mockEkle.fn(y) }),
  useMekanSil: () => ({ mutateAsync: async () => undefined }),
}));
const mockGetir = jest.fn(async (_ids: string[]): Promise<Record<string, HafifYer>> => ({}));
jest.mock('@/features/yerler/api', () => {
  const asil = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  return { ...asil, hafifOnbellek: Object.assign(Object.create(Object.getPrototypeOf(asil.hafifOnbellek)), asil.hafifOnbellek, { getirHepsi: (ids: string[]) => mockGetir(ids) }) };
});

const yer = (n: number, konumlu: boolean): IlYeri => ({
  id: `y${n}`,
  sira: n,
  ad: `Deneme Yeri ${n}`,
  kategori: 'doga',
  ilce: 'Merkez',
  merkeze_km: n,
  neden: null,
  place_id: `test-yer-${n}`,
  primary_type: null,
  lat: konumlu ? 40.7 + n * 0.25 : null,
  lng: konumlu ? 31.5 + n * 0.25 : null,
});
const hafif = (id: string, lat: number, lng: number): HafifYer => ({ place_id: id, ad: '', lat, lng, primary_type: null, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null });
// Bolu'daki gibi: 1–3 konumlu, 4–5 konumsuz, 6 konumlu.
const YERLER = [yer(1, true), yer(2, true), yer(3, true), yer(4, false), yer(5, false), yer(6, true)];
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;

const yazilan: Yeni[] = [];
/** Gerçek akıştaki gibi: ekleme bitince liste kaydı (havuz) yenilenir. */
function Kap({ onHata }: { onHata: (m: string | null) => void }) {
  const [havuz, setHavuz] = useState<{ id: string; place_id: string; lat: number; lng: number; primary_type: null; default_minutes: number }[]>([]);
  useEffect(() => {
    mockEkle.fn = async (y) => {
      yazilan.push(y);
      await new Promise((r) => setTimeout(r, 300));
      setHavuz((h) => [...h, { id: `m-${y.place_id}`, place_id: y.place_id, lat: y.lat, lng: y.lng, primary_type: null, default_minutes: 60 }]);
    };
  }, []);
  return <AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={havuz as never} ilAdi="Bolu" onHata={onHata} onAc={jest.fn()} listeHazir />;
}

function olc() {
  const kap = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => kap.props.onLayout({ nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } } }));
}
const ekleDugmesi = (n: number) => screen.getByLabelText(t('ilOneri.ekle', { ad: `Deneme Yeri ${n}` }));
async function ekleVeBekle(n: number) {
  fireEvent.press(ekleDugmesi(n));
  await act(async () => {
    await jest.advanceTimersByTimeAsync(400);
  });
}
const eklenenler = () => screen.queryAllByTestId(/^eklendi-dairesi-/).map((d) => String(d.props.testID).replace('eklendi-dairesi-', ''));

beforeEach(() => {
  jest.useFakeTimers();
  mockGetir.mockReset();
  yazilan.length = 0;
  mockGetir.mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, hafif(id, 40.46, 31.2)])));
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#1144: art arda "+ Ekle"', () => {
  it('ilk eklemeden sonra düğmeler kilitlenmez: 1, 2, 3 sırayla "Eklendi"', async () => {
    const onHata = jest.fn();
    render(<Kap onHata={onHata} />);
    olc();
    for (const n of [1, 2, 3]) await ekleVeBekle(n);
    expect(eklenenler()).toEqual(['test-yer-1', 'test-yer-2', 'test-yer-3']);
    // Konumlu satırlar için Google'a gidilmez.
    expect(mockGetir).not.toHaveBeenCalled();
    expect(onHata).not.toHaveBeenCalledWith(t('sihirbaz.onerilenler.ekleHata'));
  });

  it('konumu boş satır da eklenir: konum ortak önbellekten (places-light) alınır, kayıt o konumla yazılır', async () => {
    render(<Kap onHata={jest.fn()} />);
    olc();
    await ekleVeBekle(1);
    await ekleVeBekle(4);
    await ekleVeBekle(5);
    expect(eklenenler()).toEqual(['test-yer-1', 'test-yer-4', 'test-yer-5']);
    expect(mockGetir.mock.calls.map((c) => c[0])).toEqual([['test-yer-4'], ['test-yer-5']]);
    expect(yazilan.find((y) => y.place_id === 'test-yer-4')).toMatchObject({ lat: 40.46, lng: 31.2 });
  });

  it('konum alınamazsa sessiz kalmaz: hata metni çıkar, düğme yeniden "+ Ekle" ve sonraki satır eklenebilir', async () => {
    mockGetir.mockImplementation(async () => ({}));
    const onHata = jest.fn();
    render(<Kap onHata={onHata} />);
    olc();
    await ekleVeBekle(4);
    expect(onHata).toHaveBeenLastCalledWith(t('sihirbaz.onerilenler.ekleHata'));
    expect(eklenenler()).toEqual([]);
    expect(ekleDugmesi(4)).toBeTruthy();
    await ekleVeBekle(6);
    expect(eklenenler()).toEqual(['test-yer-6']);
  });
});

describe('#1144 öz-inceleme: süren eklemeler ve günlük sınır', () => {
  const mesgulMu = (n: number) => !!ekleDugmesi(n).props.accessibilityState?.busy;

  it("A'nın konum isteği sürerken B'ye dokunulunca iki çark da kalır; A bitince B'ninki silinmez", async () => {
    // A = 4, B = 5: ikisi de konumsuz, konumları elle (sırayla) gelir.
    const coz: Record<string, (k: Record<string, HafifYer>) => void> = {};
    mockGetir.mockImplementation((ids) => new Promise((r) => (coz[ids[0]] = r)));
    render(<Kap onHata={jest.fn()} />);
    olc();
    fireEvent.press(ekleDugmesi(4));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    fireEvent.press(ekleDugmesi(5));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(mesgulMu(4)).toBe(true);
    expect(mesgulMu(5)).toBe(true);
    // A'nın konumu gelir ve A eklenir; B'nin isteği sürüyor, çarkı A'nın bitişiyle silinmez.
    await act(async () => {
      coz['test-yer-4']({ 'test-yer-4': hafif('test-yer-4', 40.46, 31.2) });
      await jest.advanceTimersByTimeAsync(400);
    });
    expect(eklenenler()).toEqual(['test-yer-4']);
    expect(mesgulMu(5)).toBe(true);
    await act(async () => {
      coz['test-yer-5']({ 'test-yer-5': hafif('test-yer-5', 40.47, 31.21) });
      await jest.advanceTimersByTimeAsync(400);
    });
    expect(eklenenler()).toEqual(['test-yer-4', 'test-yer-5']);
  });

  it('places-light günlük sınırı: mevcut sınır metni (kesfet.v24.satirSinir), genel hata değil', async () => {
    mockGetir.mockImplementation(async () => {
      throw new GunlukSinir();
    });
    const onHata = jest.fn();
    render(<Kap onHata={onHata} />);
    olc();
    await ekleVeBekle(4);
    expect(onHata).toHaveBeenLastCalledWith(t('kesfet.v24.satirSinir'));
    expect(eklenenler()).toEqual([]);
  });
});

describe('#1144: ilYeriEklemeMekani', () => {
  it('konumlu satır olduğu gibi (istek yok); konumsuzda konum önbellekten; alınamazsa ya da kimliksizse null', async () => {
    const getir = jest.fn(async (id: string): Promise<Record<string, HafifYer>> => ({ [id]: hafif(id, 40.5, 31.5) }));
    expect(await ilYeriEklemeMekani(yer(1, true), getir)).toMatchObject({ place_id: 'test-yer-1', lat: 40.95, lng: 31.75 });
    expect(getir).not.toHaveBeenCalled();
    expect(await ilYeriEklemeMekani(yer(4, false), getir)).toMatchObject({ place_id: 'test-yer-4', lat: 40.5, lng: 31.5, neden: 'rehber' });
    expect(await ilYeriEklemeMekani(yer(4, false), async () => ({}))).toBeNull();
    expect(await ilYeriEklemeMekani({ ...yer(4, false), place_id: null }, getir)).toBeNull();
    expect(getir).toHaveBeenCalledTimes(1);
  });
});
