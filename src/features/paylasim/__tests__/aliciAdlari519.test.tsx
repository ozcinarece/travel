// #519: girişli alıcıda adsız durakların adı places-light ile ekranda çözülür (en çok 1 istek, ≤ 25 kimlik, `puansiz`,
// saat ve fotoğraf yok); istek düşerse ya da günlük sınır doluysa satır sessizce "Durak N · tür" kalır; girişsizde istek
// gitmez ve "Giriş yapınca…" satırı (tek cümle) adsız durak varsa adları söyler. Ad cihaz önbelleğine yazılmaz. Adlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';
import { saklanabilir } from '@/lib/kaliciOnbellek';

import PaylasimEkrani from '@/app/r/g/[token]';

import { AD_SINIRI, adiCozulecekler, type AcikPaylasimOzeti, type PaylasimDuragi, type PaylasimOzeti } from '../alici';

const mockOturum = { hesapli: false };
const mockSorgu = { data: null as PaylasimOzeti, isPending: false, isError: false, isFetching: false, refetch: jest.fn() };
/** Her places-light isteğinin gövdesi. */
let mockIstekler: Record<string, unknown>[] = [];
/** null: places-light 502; 'sinir': 429 (günlük sınır); yoksa kimlik → uydurma ad. */
let mockCevap: Record<string, string> | null | 'sinir' = {};

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: async (ad: string, secenek?: { body?: Record<string, unknown> }) => {
        if (ad !== 'places-light') return { data: null, error: { message: `beklenmeyen ${ad}` } };
        const govde = secenek?.body ?? {};
        mockIstekler.push(govde);
        if (mockCevap === null) return { data: null, error: { message: 'mekan bilgisi şu an alınamıyor', context: { status: 502 } } };
        if (mockCevap === 'sinir') return { data: null, error: { message: 'sınır', context: { status: 429 } } };
        const c = mockCevap;
        const yerler = ((govde.ids as string[]) ?? [])
          .filter((id) => c[id])
          .map((id) => ({ place_id: id, ad: c[id], lat: 39.7, lng: 30.5, primary_type: 'cafe', tz: null, puan: null, puan_sayisi: null, acik: null }));
        return { data: { yerler }, error: null };
      },
    },
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => mockOturum }));
jest.mock('@/lib/acilis', () => ({ acilisKarariniKapat: jest.fn() }));
jest.mock('@/components/seyahatler/SeyahatKapagi', () => ({ SeyahatKapagi: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
// #1378: davet girişi `olayYaz`'ı `icerik/olay.ts`'ten alır.
jest.mock('@/features/icerik/olay', () => ({ olayYaz: jest.fn() }));
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ token: 'A'.repeat(24) }),
}));
jest.mock('@/features/paylasim/alici', () => {
  const gercek = jest.requireActual<typeof import('../alici')>('../alici');
  return {
    ...gercek,
    usePaylasimOzeti: () => mockSorgu,
    bekleyenPaylasimiSil: async () => undefined,
    usePaylasimdanAl: () => ({ mutateAsync: jest.fn(), isPending: false }),
  };
});

const durak = (p: Partial<PaylasimDuragi>): PaylasimDuragi => ({ ad: null, tur: 'cafe', dakika: 60, lat: 39.7, lng: 30.5, ...p });

/** Ortak bellek önbelleği testler arasında kalır; her test kendi kimlikleriyle çalışır. */
function ozet(on: string, gunler: PaylasimDuragi[][]): AcikPaylasimOzeti {
  return {
    kapali: false,
    id: `P-${on}`,
    paylasan: 'Deniz',
    ad: null,
    sehir: 'Deneme',
    gun_sayisi: gunler.length,
    durak_sayisi: gunler.flat().length,
    kisi_sayisi: 2,
    gunler: gunler.map((duraklar, i) => ({ gun: i + 1, duraklar })),
  };
}

const acik: { unmount: () => void; qc: QueryClient }[] = [];
function cizdir(o: AcikPaylasimOzeti, ui: ReactElement = <PaylasimEkrani />) {
  mockSorgu.data = o;
  const qc = new QueryClient();
  const r = render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  acik.push({ unmount: r.unmount, qc });
  return r;
}

// 24 saatlik gc zamanlayıcıları Jest'i açık tutmasın.
afterEach(() => {
  for (const a of acik.splice(0)) {
    a.unmount();
    a.qc.clear();
  }
});

const sakin = () => new Promise((coz) => setTimeout(coz, 20));

beforeEach(() => {
  mockOturum.hesapli = false;
  mockIstekler = [];
  mockCevap = {};
});

describe('#519 adiCozulecekler', () => {
  it('yalnız adsız ve place_id\'li duraklar; gün ve durak sırasıyla, tekil, en çok 25', () => {
    const o = ozet('u1', [
      [durak({ place_id: 'u1-a' }), durak({ ad: 'Deneme Müzesi' }), durak({ place_id: 'u1-a' }), durak({})],
      [durak({ place_id: 'u1-b' })],
    ]);
    expect(adiCozulecekler(o)).toEqual(['u1-a', 'u1-b']);
    const cok = ozet('u2', [
      Array.from({ length: 20 }, (_, i) => durak({ place_id: `u2-${String(i).padStart(2, '0')}` })),
      Array.from({ length: 15 }, (_, i) => durak({ place_id: `u2-${String(i + 20).padStart(2, '0')}` })),
    ]);
    const ids = adiCozulecekler(cok);
    expect(AD_SINIRI).toBe(25);
    expect(ids).toHaveLength(25);
    expect(ids[0]).toBe('u2-00');
    expect(ids[24]).toBe('u2-24');
  });

  it('KK2: ad cihaz önbelleğine yazılmaz (sorgu kalıcı listede değil)', () => {
    expect(saklanabilir(['hafif-yerler', 'alici', ['x']])).toBe(false);
  });
});

describe('#519 alıcı ekranında canlı durak adı', () => {
  it('KK2: girişlide adsız durak places-light (puansız, saatsiz, fotoğrafsız) ile adlı satır olur', async () => {
    mockOturum.hesapli = true;
    mockCevap = { 'k2-kafe': 'Deneme Kafesi' };
    cizdir(ozet('k2', [[durak({ ad: 'Deneme Müzesi', tur: 'museum', dakika: 45 }), durak({ place_id: 'k2-kafe' })]]));
    expect(await screen.findByText('Deneme Kafesi')).toBeTruthy();
    expect(screen.queryByText(t('paylasim.durakNo', { n: 2 }))).toBeNull();
    expect(mockIstekler).toHaveLength(1);
    expect(mockIstekler[0]).toMatchObject({ ids: ['k2-kafe'], puansiz: true });
    expect(mockIstekler[0].saatler).toBeUndefined();
    expect(mockIstekler[0].foto).toBeUndefined();
  });

  it('KK2: 30 adsız durakta açılış başına tek istek, en çok 25 kimlik; kalanlar "Durak N"', async () => {
    mockOturum.hesapli = true;
    const ids = Array.from({ length: 30 }, (_, i) => `k2c-${String(i).padStart(2, '0')}`);
    mockCevap = Object.fromEntries(ids.map((id, i) => [id, `Deneme Yeri ${i + 1}`]));
    cizdir(ozet('k2c', [ids.map((id) => durak({ place_id: id }))]));
    expect(await screen.findByText('Deneme Yeri 25')).toBeTruthy();
    await sakin();
    expect(mockIstekler).toHaveLength(1);
    expect(mockIstekler[0].ids).toHaveLength(25);
    expect(screen.queryByText('Deneme Yeri 26')).toBeNull();
    expect(screen.getByText(t('paylasim.durakNo', { n: 26 }))).toBeTruthy();
  });

  it('KK4: places-light hata verirse satır sessizce "Durak N · tür" kalır, hata kutusu yok, yeniden denenmez', async () => {
    mockOturum.hesapli = true;
    mockCevap = null;
    cizdir(ozet('k4', [[durak({ place_id: 'k4-kafe' })]]));
    await waitFor(() => expect(mockIstekler).toHaveLength(1));
    await sakin();
    expect(mockIstekler).toHaveLength(1);
    expect(screen.getByText(t('paylasim.durakNo', { n: 1 }))).toBeTruthy();
    expect(screen.getByText(kategoriEtiketi('cafe'))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.alHata'))).toBeNull();
    expect(screen.queryByText(/alınamıyor|sınır/)).toBeNull();
  });

  it('KK4: günlük sınır (429) doluysa da sessizce "Durak N" kalır', async () => {
    mockOturum.hesapli = true;
    mockCevap = 'sinir';
    cizdir(ozet('k4s', [[durak({ place_id: 'k4s-kafe' })]]));
    await waitFor(() => expect(mockIstekler).toHaveLength(1));
    await sakin();
    expect(mockIstekler).toHaveLength(1);
    expect(screen.getByText(t('paylasim.durakNo', { n: 1 }))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.alHata'))).toBeNull();
  });

  it('KK3: girişsizde istek gitmez, satır "Durak N · tür"; "Giriş yapınca…" satırı tek cümleyle adları söyler', async () => {
    // Girişsiz özet place_id taşımaz; taşısa bile (eski önbellek vb.) girişsizde istenmez.
    cizdir(ozet('k3', [[durak({ place_id: 'k3-kafe' }), durak({ ad: 'Deneme Müzesi', tur: 'museum' })]]));
    await sakin();
    expect(mockIstekler).toHaveLength(0);
    expect(screen.getByText(t('paylasim.durakNo', { n: 1 }))).toBeTruthy();
    expect(screen.getByText(t('paylasim.girisNotAdlar'))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.girisNot'))).toBeNull();
  });

  it('KK3: bütün durakların adı varsa "Giriş yapınca…" satırı bugünkü metin', () => {
    cizdir(ozet('k3b', [[durak({ ad: 'Deneme Müzesi', tur: 'museum' })]]));
    expect(screen.getByText(t('paylasim.girisNot'))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.girisNotAdlar'))).toBeNull();
  });

  it('girişlide bütün duraklar adlıysa istek gitmez', async () => {
    mockOturum.hesapli = true;
    cizdir(ozet('ad', [[durak({ ad: 'Deneme Müzesi', tur: 'museum' })]]));
    await sakin();
    expect(mockIstekler).toHaveLength(0);
  });
});
