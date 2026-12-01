// #539 KK1 · KK2 · ek (b): Gezi sayfasının "Yakında, bugüne ekle" + yolu. Eklenince Yer ekle'deki bildirim (#598, aynı
// `GeriAlBandi`): "{ad} bugüne eklendi · Geri al". Geri al durağı günden çıkarır; yer o eklemede listeye girdiyse listeden de çıkar,
// önceden listedeyse kalır. Liste eklemesi bitip güne atama düşerse "{ad} listeye eklendi, güne eklenemedi.". Aday yokken başlık
// (ve "Tümü ›") yok. Düzen bugunYerEkle579.test.tsx ile aynı; Supabase taklidi ekleme ve silmeyi kaydeder.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { t } from '@/i18n';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';

import GeziEkrani from '../../../app/seyahat/[id]/(sekmeler)/gezi';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: 'yok' }), yakinDurakId: () => null }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
}));

type Tablolar = Record<string, unknown[]>;
let mockTablolar: Tablolar = {};
const mockEklenen: { tablo: string; satir: Record<string, unknown> }[] = [];
const mockSilinen: Record<string, unknown>[] = [];
/** Tablo eklemesi hata verebilir (ör. `stops`: güne atama düşer). */
const mockEklemeHatasi: Record<string, unknown> = {};
/** Durak eklemesi bekletilebilir (yarış testleri). */
const mockDurakKapisi: { bekle: Promise<void> | null } = { bekle: null };
/** PostgREST zincirini taklit eder: `await` tablonun satırlarını, `.single()`/`.maybeSingle()` ilk satırı verir. */
function mockSorgu(tablo: string) {
  let tek = false;
  const zincir: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_hedef, ad) {
        if (ad === 'then') {
          const satirlar = mockTablolar[tablo] ?? [];
          const sonuc = tek ? { data: satirlar[0] ?? null, error: null } : { data: satirlar, error: null };
          return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(sonuc).then(coz, red);
        }
        if (ad === 'single' || ad === 'maybeSingle') {
          return () => {
            tek = true;
            return zincir;
          };
        }
        if (ad === 'insert') {
          return async (satir: Record<string, unknown>) => {
            if (tablo === 'stops' && mockDurakKapisi.bekle) await mockDurakKapisi.bekle;
            const hata = mockEklemeHatasi[tablo] as { code?: string } | undefined;
            // 23505: aynı yeri az önce başkası listeye eklemiş (satır var, bu ekleme yeni değil).
            if (tablo === 'places' && hata?.code === '23505') (mockTablolar.places ??= []).unshift({ id: 'baskasi1', created_at: '2026-11-01T00:00:00Z', ...satir, added_by: 'ayse' });
            if (hata) return { error: hata };
            mockEklenen.push({ tablo, satir });
            // Eklenen mekan listede bulunsun (`listedekiMekan` ilk satırı okur).
            if (tablo === 'places') (mockTablolar.places ??= []).unshift({ id: 'yeni1', created_at: '2026-11-01T00:00:00Z', ...satir });
            return { error: null };
          };
        }
        // Silme süzgeçleri (eq) toplanır; await'te kaydedilir.
        if (ad === 'delete') {
          return () => {
            const suzgec: Record<string, unknown> = {};
            const c: Record<string, unknown> = {
              eq: (k: string, v: unknown) => {
                suzgec[k] = v;
                return c;
              },
              then: (coz: (v: unknown) => unknown) => {
                mockSilinen.push({ tablo, ...suzgec });
                mockTablolar[tablo] = (mockTablolar[tablo] ?? []).filter((r) => !Object.entries(suzgec).every(([k, v]) => (r as Record<string, unknown>)[k] === v));
                return Promise.resolve({ error: null }).then(coz);
              },
            };
            return c;
          };
        }
        return () => zincir;
      },
    },
  );
  return zincir;
}
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => mockSorgu(tablo),
    rpc: async (ad: string, args: { p_place_ids?: string[] }) => {
      if (ad !== 'icerik_mekan_bilgileri') return { data: null, error: { message: `beklenmeyen rpc ${ad}` } };
      const db: Record<string, string> = { 'ChIJ-db-1': 'Odunpazarı Evleri' };
      return { data: (args.p_place_ids ?? []).filter((id) => db[id]).map((id) => ({ place_id: id, ad: db[id], kategori: 'tourist_attraction', lat: 39.77, lng: 30.52, kapak_url: null, foto_yol: null })), error: null };
    },
    functions: { invoke: async () => ({ data: null, error: { message: 'Google isteği beklenmiyordu' } }) },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
  },
}));

const IST = 'Europe/Istanbul';
const bugun = () => yerelTarih(new Date(), IST);
const mekan = (id: string, place_id: string, primary_type: string) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type,
  lat: 39.77,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: '2026-10-01T00:00:00Z',
});
/** Bugünün iki durağı da gezildi ("Yakında, bugüne ekle" görünür). */
const durak = (id: string, place_ref: string, order_key: string) => ({
  id,
  trip_id: 't1',
  day_id: 'g1',
  place_ref,
  order_key,
  minutes: 60,
  arrived_at: null,
  arrived_by: null,
  completed_at: '2026-01-01T00:00:00Z',
  completed_by: 'ben',
  auto_completed: false,
  skipped: false,
});

/** Eskişehir, bugün 1. gün; bugünün iki durağı gezildi. Adaylar: güne atanmamış Listem yeri (park) ve rehberin müzesi. */
function fikstur(): Tablolar {
  const bas = bugun();
  return {
    trips: [
      {
        id: 't1',
        name: 'Eskişehir Gezisi',
        city_label: 'Eskişehir',
        country_code: 'TR',
        lat: 39.7767,
        lng: 30.5206,
        tz: IST,
        start_date: bas,
        end_date: tarihEkle(bas, 2),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2, 3].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(bas, i - 1), start_time: '09:30:00', end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-db-1', 'tourist_attraction'), mekan('m2', 'ChIJ-google-2', 'restaurant'), mekan('m3', 'ChIJ-google-3', 'park')],
    stops: [durak('d1', 'm1', 'a0'), durak('d2', 'm2', 'a1')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    sehirler: [{ id: 's1', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.7767, lng: 30.5206, ozet: null, geziler: [{ count: 1 }] }],
    yerler: [{ id: 'y1', sehir_id: 's1', place_id: 'ChIJ-rehber-1', ad: 'Eti Arkeoloji Müzesi', kategori: 'museum', rehber_md: null, kapak_url: null, one_cikan_sira: 1, lat: 39.775, lng: 30.521 }],
    geziler: [],
  };
}

const REHBER = 'Eti Arkeoloji Müzesi';
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
// Saat sabit (İstanbul 12:00): 17:00'den sonra akşam kuralı (`yakinda.ts` `AKSAM_DK`) parkı adaylardan çıkarır ve "Park, bugüne
// ekle" testleri akşam koşulunca düşerdi. Yalnız `Date` sahte; zamanlayıcılar gerçek.
const OGLE = () => new Date(`${yerelTarih(new Date(), IST)}T09:00:00Z`);
beforeEach(() => {
  jest.useFakeTimers({
    now: OGLE(),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'nextTick', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'],
  });
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockTablolar = fikstur();
  mockEklenen.length = 0;
  mockSilinen.length = 0;
  for (const k of Object.keys(mockEklemeHatasi)) delete mockEklemeHatasi[k];
  mockDurakKapisi.bekle = null;
});
afterEach(async () => {
  jest.useRealTimers();
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  jest.useRealTimers();
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<GeziEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
/** Bölüm çizilene kadar bekler; verilen adın + düğmesini döner. */
const artiDugmesi = async (ad: string | RegExp) => {
  await screen.findByText(t('seyahatV7.yakindaBugune'), {}, { timeout: 8000 });
  const ara = typeof ad === 'string' ? t('seyahatV7.bugunEkle', { ad }) : ad;
  return screen.findByRole('button', { name: ara });
};

describe('#539 KK1: Gezi\'de "Yakında, bugüne ekle" + bildiriminde Geri al', () => {
  it('rehber yeri: "{ad} bugüne eklendi · Geri al"; Geri al durağı ve (bu ekleme soktuğu için) liste satırını siler, satır yine +', async () => {
    ciz();
    fireEvent.press(await artiDugmesi(REHBER));
    const bant = within(await screen.findByTestId('geri-al-bandi'));
    // Yer ekle'deki bildirimle aynı metin ve bileşen (uzun adda yalnız ad kesilir).
    expect(bant.getByLabelText(t('kesfet.bugunEklendi', { ad: REHBER }))).toBeTruthy();
    const yer = mockEklenen.find((e) => e.tablo === 'places')?.satir;
    expect(yer).toMatchObject({ place_id: 'ChIJ-rehber-1' });
    const durakSatiri = mockEklenen.find((e) => e.tablo === 'stops')?.satir as { day_id: string; place_ref: string; order_key: string };
    expect(durakSatiri).toMatchObject({ day_id: 'g1', place_ref: 'yeni1' });
    fireEvent.press(bant.getByRole('button', { name: t('listem.geriAl') }));
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
    await waitFor(() =>
      expect(mockSilinen).toEqual([
        { tablo: 'stops', trip_id: 't1', day_id: 'g1', place_ref: 'yeni1', order_key: durakSatiri.order_key },
        { tablo: 'places', id: 'yeni1' },
      ]),
    );
    // Satır ✓'den yeniden +'ya döner.
    expect(await screen.findByRole('button', { name: t('seyahatV7.bugunEkle', { ad: REHBER }) })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('seyahatV7.bugunEklendi', { ad: REHBER }) })).toBeNull();
  }, 15000);

  it('Listem\'deki yer: Geri al yalnız durağı siler, yer listede kalır', async () => {
    ciz();
    const arti = await artiDugmesi(/^Park, bugüne ekle$/);
    fireEvent.press(arti);
    const bant = within(await screen.findByTestId('geri-al-bandi'));
    expect(bant.getByLabelText(t('kesfet.bugunEklendi', { ad: 'Park' }))).toBeTruthy();
    expect(mockEklenen.filter((e) => e.tablo === 'places')).toEqual([]);
    const durakSatiri = mockEklenen.find((e) => e.tablo === 'stops')?.satir as { order_key: string };
    expect(durakSatiri).toMatchObject({ day_id: 'g1', place_ref: 'm3' });
    fireEvent.press(bant.getByRole('button', { name: t('listem.geriAl') }));
    await waitFor(() => expect(mockSilinen).toEqual([{ tablo: 'stops', trip_id: 't1', day_id: 'g1', place_ref: 'm3', order_key: durakSatiri.order_key }]));
    await new Promise((c) => setTimeout(c, 20));
    expect(mockSilinen.some((x) => x.tablo === 'places')).toBe(false);
  });

  it('bildirim 4 sn sonra kalkar (Yer ekle\'deki süre)', async () => {
    ciz();
    const arti = await artiDugmesi(REHBER);
    jest.useFakeTimers();
    fireEvent.press(arti);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('geri-al-bandi')).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3800);
    });
    expect(screen.getByTestId('geri-al-bandi')).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300);
    });
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
  });
});

describe('#539 KK2: listeye eklendi, güne eklenemedi', () => {
  it('rehber yeri listeye girer ama güne atama düşerse ayrı metin; Geri al bandı yok', async () => {
    mockEklemeHatasi.stops = { message: 'durak eklenemedi' };
    ciz();
    fireEvent.press(await artiDugmesi(REHBER));
    expect(await screen.findByText(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: REHBER }))).toBeTruthy();
    expect(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: REHBER })).toBe(`${REHBER} listeye eklendi, güne eklenemedi.`);
    expect(mockEklenen.filter((e) => e.tablo === 'places')).toHaveLength(1);
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
    expect(screen.queryByText(t('geziSayfasi.kaydedilemedi'))).toBeNull();
    // #702 KK1: Yer ekle'deki gibi yer listede, satır ✓ kalır (+'ya dönmez); yer bugünde olmadığı için "bugüne eklendi" okunmaz,
    // düğme etkin kalır ve dokunuş güne atamayı yeniden dener. #720 KK1: "{ad}, güne eklenemedi. Tekrar dene." okunur.
    const dugme = screen.getByRole('button', { name: t('seyahatV7.guneEklenemediTekrar', { ad: REHBER }) });
    expect(dugme.props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.queryByRole('button', { name: t('seyahatV7.bugunEklendi', { ad: REHBER }) })).toBeNull();
    delete mockEklemeHatasi.stops;
    mockEklemeHatasi.places = { code: '23505' };
    fireEvent.press(dugme);
    const bant = within(await screen.findByTestId('geri-al-bandi'));
    expect(bant.getByLabelText(t('kesfet.bugunEklendi', { ad: REHBER }))).toBeTruthy();
    expect(mockEklenen.filter((e) => e.tablo === 'stops')).toHaveLength(1);
    expect(screen.getByRole('button', { name: t('seyahatV7.bugunEklendi', { ad: REHBER }) }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('liste eklemesi düşerse eski metin ("Kaydedilemedi")', async () => {
    mockEklemeHatasi.places = { message: 'eklenemedi' };
    ciz();
    fireEvent.press(await artiDugmesi(REHBER));
    expect(await screen.findByText(t('geziSayfasi.kaydedilemedi'))).toBeTruthy();
    expect(screen.queryByText(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: REHBER }))).toBeNull();
  });

  it('#702 KK2: Listem\'deki yerin güne ataması düşerse Yer ekle\'deki metin ("Güne eklenemedi. Tekrar dene."), satır yine +', async () => {
    mockEklemeHatasi.stops = { message: 'durak eklenemedi' };
    ciz();
    fireEvent.press(await artiDugmesi(/^Park, bugüne ekle$/));
    expect(await screen.findByText(t('kesfet.guneEklenemedi'))).toBeTruthy();
    expect(t('kesfet.guneEklenemedi')).toBe('Güne eklenemedi. Tekrar dene.');
    expect(screen.queryByText(t('geziSayfasi.kaydedilemedi'))).toBeNull();
    expect(screen.getByRole('button', { name: /^Park, bugüne ekle$/ })).toBeTruthy();
  });
});

describe('#539 ek (b): aday yokken "Tümü" yok', () => {
  it('aday varken başlıkta "Tümü ›" var', async () => {
    ciz();
    await artiDugmesi(REHBER);
    expect(screen.getByText(t('seyahatV7.tumu'))).toBeTruthy();
  });

  it('aday yoksa ne başlık ne "Tümü ›"; yalnız Yol tarifi altındaki "Bugüne yer ekle"', async () => {
    mockTablolar.places = mockTablolar.places.slice(0, 2);
    mockTablolar.yerler = [];
    const { qc } = ciz();
    await screen.findByText('Eskişehir Gezisi', {}, { timeout: 8000 });
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 }); // #904: route-legs (sahte hata) bir kez yeniden denenir
    await new Promise((c) => setTimeout(c, 20));
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 }); // #904: route-legs (sahte hata) bir kez yeniden denenir
    expect(screen.getByRole('button', { name: t('seyahatV7.bugunYerEkleSatiri') })).toBeTruthy();
    expect(screen.queryByText(t('seyahatV7.yakindaBugune'))).toBeNull();
    expect(screen.queryByText(t('seyahatV7.tumu'))).toBeNull();
  });
});

describe('#539 öz-inceleme', () => {
  const durakEklemeleri = () => mockEklenen.filter((e) => e.tablo === 'stops').map((e) => e.satir as { place_ref: string; order_key: string });

  it('1: "Günden çıkar" bandı açıkken + → çıkarma kesinleşir, tek bant "{ad} bugüne eklendi · Geri al"', async () => {
    ciz();
    const arti = await artiDugmesi(REHBER);
    fireEvent.press(screen.getByRole('button', { name: /^Odunpazarı Evleri, / }));
    fireEvent.press(await waitFor(() => screen.getByRole('button', { name: t('durakCekmecesi.cikar') })));
    await screen.findByText(t('durakCekmecesi.bugundenCikti', { ad: 'Odunpazarı Evleri' }));
    expect(mockSilinen).toEqual([]);
    fireEvent.press(arti);
    const bant = within(await screen.findByTestId('geri-al-bandi'));
    expect(bant.getByLabelText(t('kesfet.bugunEklendi', { ad: REHBER }))).toBeTruthy();
    expect(screen.getAllByTestId('geri-al-bandi')).toHaveLength(1);
    expect(screen.queryByText(t('durakCekmecesi.bugundenCikti', { ad: 'Odunpazarı Evleri' }))).toBeNull();
    // Bekleyen çıkarma kesinleşti (yalnız durak silinir).
    await waitFor(() => expect(mockSilinen).toEqual([{ tablo: 'stops', id: 'd1' }]));
  }, 15000);

  it('2: art arda iki + aynı order_key\'i almaz; ikinci birincinin ardından', async () => {
    ciz();
    const a = await artiDugmesi(REHBER);
    const b = await artiDugmesi(/^Park, bugüne ekle$/);
    fireEvent.press(a);
    fireEvent.press(b);
    await waitFor(() => expect(durakEklemeleri()).toHaveLength(2));
    const [ilk, ikinci] = durakEklemeleri();
    expect(ilk.place_ref).toBe('yeni1');
    expect(ikinci.place_ref).toBe('m3');
    expect(ikinci.order_key > ilk.order_key).toBe(true);
    expect(ilk.order_key > 'a1').toBe(true);
  });

  it('3: yer önceden listedeyse (23505) ve güne atama düşerse "listeye eklendi" denmez (#702 KK2: "Güne eklenemedi.")', async () => {
    mockEklemeHatasi.places = { code: '23505' };
    mockEklemeHatasi.stops = { message: 'durak eklenemedi' };
    ciz();
    fireEvent.press(await artiDugmesi(REHBER));
    expect(await screen.findByText(t('kesfet.guneEklenemedi'))).toBeTruthy();
    expect(screen.queryByText(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: REHBER }))).toBeNull();
  });

  it('3: yer önceden listedeyse (23505) Geri al yalnız durağı siler', async () => {
    mockEklemeHatasi.places = { code: '23505' };
    ciz();
    fireEvent.press(await artiDugmesi(REHBER));
    const bant = within(await screen.findByTestId('geri-al-bandi'));
    const durakSatiri = durakEklemeleri()[0];
    expect(durakSatiri.place_ref).toBe('baskasi1');
    fireEvent.press(bant.getByRole('button', { name: t('listem.geriAl') }));
    await waitFor(() => expect(mockSilinen).toEqual([{ tablo: 'stops', trip_id: 't1', day_id: 'g1', place_ref: 'baskasi1', order_key: durakSatiri.order_key }]));
    await new Promise((c) => setTimeout(c, 20));
    expect(mockSilinen.some((x) => x.tablo === 'places')).toBe(false);
  });

  it('4: A eklendi, B sürerken A\'nın Geri al\'ı yalnız A\'yı siler; B bitince kendi bandı gelir', async () => {
    ciz();
    const a = await artiDugmesi(REHBER);
    const b = await artiDugmesi(/^Park, bugüne ekle$/);
    fireEvent.press(a);
    const bantA = within(await screen.findByTestId('geri-al-bandi'));
    expect(bantA.getByLabelText(t('kesfet.bugunEklendi', { ad: REHBER }))).toBeTruthy();
    const durakA = durakEklemeleri()[0];
    let ac: () => void = () => undefined;
    mockDurakKapisi.bekle = new Promise<void>((c) => (ac = c));
    fireEvent.press(b);
    await new Promise((c) => setTimeout(c, 20));
    fireEvent.press(bantA.getByRole('button', { name: t('listem.geriAl') }));
    await waitFor(() =>
      expect(mockSilinen).toEqual([
        { tablo: 'stops', trip_id: 't1', day_id: 'g1', place_ref: 'yeni1', order_key: durakA.order_key },
        { tablo: 'places', id: 'yeni1' },
      ]),
    );
    mockDurakKapisi.bekle = null;
    ac();
    const bantB = within(await screen.findByTestId('geri-al-bandi'));
    expect(bantB.getByLabelText(t('kesfet.bugunEklendi', { ad: 'Park' }))).toBeTruthy();
    expect(durakEklemeleri()[1]).toMatchObject({ place_ref: 'm3' });
    await new Promise((c) => setTimeout(c, 20));
    expect(mockSilinen).toHaveLength(2);
  });

  it('4: A ve B ardışık eklendi; B\'nin bandındaki Geri al yalnız B\'yi siler', async () => {
    ciz();
    const a = await artiDugmesi(REHBER);
    const b = await artiDugmesi(/^Park, bugüne ekle$/);
    fireEvent.press(a);
    await screen.findByLabelText(t('kesfet.bugunEklendi', { ad: REHBER }));
    fireEvent.press(b);
    const bantB = within(await screen.findByTestId('geri-al-bandi'));
    await waitFor(() => expect(bantB.getByLabelText(t('kesfet.bugunEklendi', { ad: 'Park' }))).toBeTruthy());
    const durakB = durakEklemeleri()[1];
    fireEvent.press(bantB.getByRole('button', { name: t('listem.geriAl') }));
    await waitFor(() => expect(mockSilinen).toEqual([{ tablo: 'stops', trip_id: 't1', day_id: 'g1', place_ref: 'm3', order_key: durakB.order_key }]));
  });
});
