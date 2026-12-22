// #181 KK13: Gezi sayfası açılışında Google'a istek gitmez — ekran gerçek kancalarıyla çizilir; Supabase sahte (DB sorguları
// fikstürden), Edge Function'lar (places-light, places-nearby, route-matrix, route-legs, otomatik tamamlama) ve fetch sayılır.
// #904 KK2: gezi gününde yalnız route-legs (bugünün gerçek yolu) istenir.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { t } from '@/i18n';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelSaatDk, yerelTarih } from '@/lib/zaman';

import GeziEkrani from '../../../app/seyahat/[id]/(sekmeler)/gezi';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
// Sentry içe aktarılınca zamanlayıcı kurar (jest kapanmaz).
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
// #243: bağlantı durumu testte elle verilir.
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => mockCevrimdisi }));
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
/** #243: bu tabloların sorgusu hiç yanıt vermez (bağlantı yok, cihazda kopya yok). */
const mockAsili = new Set<string>();
const mockSayac = { invoke: [] as string[], rpc: [] as string[], tablolar: [] as string[] };
/** PostgREST zincirini taklit eder: her çağrı aynı nesneyi döner; `await` tablonun satırlarını, `.single()` ilk satırı verir. */
function mockSorgu(tablo: string) {
  let tek = false;
  const zincir: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_hedef, ad) {
        if (ad === 'then') {
          if (mockAsili.has(tablo)) return () => undefined;
          const satirlar = mockTablolar[tablo] ?? [];
          const sonuc = tek ? { data: satirlar[0] ?? null, error: satirlar[0] ? null : { code: 'PGRST116' } } : { data: satirlar, error: null };
          return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(sonuc).then(coz, red);
        }
        if (ad === 'single' || ad === 'maybeSingle') {
          return () => {
            tek = true;
            return zincir;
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
    from: (tablo: string) => {
      mockSayac.tablolar.push(tablo);
      return mockSorgu(tablo);
    },
    rpc: async (ad: string, args: { p_place_ids?: string[] }) => {
      mockSayac.rpc.push(ad);
      if (ad !== 'icerik_mekan_bilgileri') return { data: null, error: { message: `beklenmeyen rpc ${ad}` } };
      const db: Record<string, string> = { 'ChIJ-db-1': 'Odunpazarı Evleri' };
      return { data: (args.p_place_ids ?? []).filter((id) => db[id]).map((id) => ({ place_id: id, ad: db[id], kategori: 'tourist_attraction', lat: 39.77, lng: 30.52, kapak_url: null, foto_yol: null })), error: null };
    },
    functions: {
      invoke: async (ad: string) => {
        mockSayac.invoke.push(ad);
        // #904: route-legs günlük sınır (429) — yeniden denenmez, walk_cache okunur.
        if (ad === 'route-legs') return { data: null, error: { message: 'gunluk_sinir', context: { status: 429 } } };
        return { data: null, error: { message: 'Google isteği beklenmiyordu' } };
      },
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
  },
}));

const IST = 'Europe/Istanbul';
const bugun = () => yerelTarih(new Date(), IST);
const mekan = (id: string, place_id: string, primary_type: string, created_at: string) => ({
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
  created_at,
});
const durak = (id: string, day_id: string, place_ref: string, order_key: string) => ({
  id,
  trip_id: 't1',
  day_id,
  place_ref,
  order_key,
  minutes: 60,
  arrived_at: null,
  arrived_by: null,
  completed_at: null,
  completed_by: null,
  auto_completed: false,
  skipped: false,
});

/** Eskişehir, 3 gün; 1. günde Odunpazarı Evleri (adı DB'de) + bir restoran (adı yalnız Google'da); park güne atanmamış; otel yok. */
function fikstur(baslangic: string): Tablolar {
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
        start_date: baslangic,
        end_date: tarihEkle(baslangic, 2),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2, 3].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(baslangic, i - 1), start_time: '09:30:00', end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-db-1', 'tourist_attraction', '2026-10-01T00:00:00Z'), mekan('m2', 'ChIJ-google-2', 'restaurant', '2026-10-02T00:00:00Z'), mekan('m3', 'ChIJ-google-3', 'park', '2026-10-03T00:00:00Z')],
    stops: [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g1', 'm2', 'a1')],
    stays: [],
    members: [
      { trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' },
      { trip_id: 't1', user_id: 'ayse', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z' },
    ],
    profiles: [],
    oylar: [
      { mekan: 'm3', kullanici: 'ayse' },
      { mekan: 'm3', kullanici: 'ben' },
      { mekan: 'm1', kullanici: 'ayse' },
    ],
    sehirler: [{ id: 's1', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.7767, lng: 30.5206, ozet: null, geziler: [{ count: 1 }] }],
    yerler: [
      { id: 'y1', sehir_id: 's1', place_id: 'ChIJ-rehber-1', ad: 'Eti Arkeoloji Müzesi', kategori: 'museum', rehber_md: null, kapak_url: null, one_cikan_sira: 1, lat: 39.78, lng: 30.51 },
      { id: 'y2', sehir_id: 's1', place_id: 'ChIJ-db-1', ad: 'Odunpazarı Evleri', kategori: 'tourist_attraction', rehber_md: null, kapak_url: null, one_cikan_sira: 2, lat: 39.77, lng: 30.52 },
    ],
    geziler: [{ id: 'gz1', sehir_id: 's1', baslik: "Eskişehir'de bir hafta sonu", slug: 'eskisehir-hafta-sonu', kapak_url: null, ozet: null, yazar_ad: 'Tripmate ekibi', gun_sayisi: 2, mekan_sayisi: 11, sira: 1, created_at: '', sehirler: { ad: 'Eskişehir', slug: 'eskisehir' } }],
  };
}

const fetchSahte = jest.fn(async () => {
  throw new Error('ağ isteği beklenmiyordu');
});
const eskiFetch = globalThis.fetch;
/** Çizilen ağaçlar ve istemcileri: söküldükten sonra önbellek temizlenir (24 sa gc zamanlayıcıları jest'i açık tutmasın). */
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  mockSayac.invoke = [];
  mockSayac.rpc = [];
  mockSayac.tablolar = [];
  fetchSahte.mockClear();
  globalThis.fetch = fetchSahte as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockCevrimdisi = false;
  mockAsili.clear();
});
afterEach(() => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<GeziEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
const sakinles = async (qc: QueryClient) => {
  await waitFor(() => expect(qc.isFetching()).toBe(0));
  await new Promise((c) => setTimeout(c, 10));
  await waitFor(() => expect(qc.isFetching()).toBe(0));
};

describe('#181 KK13 · #308 v7: Gezi sayfası açılışında Google isteği yok', () => {
  it('plan modu: başlık, kişiler, Sıradaki adım, Günler, Listem — Edge Function ve fetch çağrılmaz', async () => {
    mockTablolar = fikstur(tarihEkle(bugun(), 12));
    const { getByText, queryByText, queryAllByText, getAllByRole, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);

    // KK2: "tarih · N gün kaldı".
    expect(getByText(/· 12 gün kaldı$/)).toBeTruthy();
    // KK3: grup → kişi adları (ben başta).
    expect(getByText('Ece, Ayşe')).toBeTruthy();
    // KK5: Sıradaki adım (park güne atanmamış) ve tek dolu turuncu düğme.
    expect(getByText('SIRADAKİ ADIM')).toBeTruthy();
    expect(getByText('1 mekan güne atanmamış')).toBeTruthy();
    expect(getAllByRole('button', { name: 'Dağıt' })).toHaveLength(1);
    // Günler: ilk durağın DB'deki adı; Listem: günsüz yer sayısı.
    expect(getByText('Günler')).toBeTruthy();
    expect(queryAllByText(/Odunpazarı Evleri/).length).toBeGreaterThan(0);
    expect(getByText('1 yer günsüz')).toBeTruthy();
    // #1614 KK2: eski çanta girişi kalktı (Bavul alt menüde); sağ üstte sohbet simgesi.
    expect(queryByText('Çanta')).toBeNull();
    expect(getAllByRole('button', { name: 'Sohbet' })).toHaveLength(1);
    // KK6: kalkan kartlar yok.
    expect(queryByText('Eskişehir rehberi')).toBeNull();
    expect(queryByText("Eskişehir'de bir hafta sonu")).toBeNull();

    expect(mockSayac.invoke).toEqual([]);
    expect(fetchSahte).not.toHaveBeenCalled();
    expect(mockSayac.rpc).toContain('icerik_mekan_bilgileri');
  });

  // #1256: il listesinden (#401) eklenen yerin tipi boş; gün satırı "2 durak · 09:30 Mekan · Restoran" yazıyordu.
  it('#1256: il listesinden eklenen ilk durak — Günler satırında il listesindeki ad, "Mekan" yok', async () => {
    mockTablolar = fikstur(tarihEkle(bugun(), 12));
    mockTablolar.places[0] = { ...(mockTablolar.places[0] as object), place_id: 'ChIJ-il-1', primary_type: null };
    mockTablolar.il_oneriler = [
      { id: 'i1', sira: 1, ad: 'Mudurnu Yıldırım Bayezid Camii', kategori: 'tarih', ilce: 'Mudurnu', merkeze_km: 45, neden: null, place_id: 'ChIJ-il-1', primary_type: null, lat: 39.77, lng: 30.52 },
    ];
    const { getByText, getAllByText, queryByText, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    await waitFor(() => expect(getAllByText(/Mudurnu Yıldırım Bayezid Camii/).length).toBeGreaterThan(0));
    expect(getByText(/^2 durak · 09:30 Mudurnu Yıldırım Bayezid Camii$/)).toBeTruthy();
    expect(queryByText(/Mekan/)).toBeNull();
    expect(mockSayac.invoke).toEqual([]);
  });

  // #904 KK2: gezi gününde bugünün gerçek yolu için yalnız route-legs istenir (sunucu eksik bacakları sorar); başka istek yok.
  it('gezi modu: Şimdi, Yol tarifi ve bugünün planı — yalnız route-legs', async () => {
    mockTablolar = fikstur(bugun());
    const dk = Math.max(0, yerelSaatDk(new Date(), IST) - 5);
    (mockTablolar.days[0] as { start_time: string }).start_time = `${String(Math.floor(dk / 60)).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}:00`;
    const { getByText, getAllByText, queryByText, getAllByRole, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    // KK2: "1. gün · gün adı · 0 / 2 durak".
    expect(getByText(/^1\. gün · .* · 0 \/ 2 durak$/)).toBeTruthy();
    expect(getByText(/^ŞİMDİ/)).toBeTruthy();
    expect(getAllByText('Odunpazarı Evleri').length).toBeGreaterThan(0);
    expect(getAllByRole('button', { name: 'Yol tarifi' })).toHaveLength(1);
    expect(getByText('Bugünün planı')).toBeTruthy();
    // Gezi modunda Sıradaki adım yok; bağlantı varken şerit yok. #869 KK10: çanta girişi yalnız gezi öncesinde.
    expect(queryByText('SIRADAKİ ADIM')).toBeNull();
    expect(queryByText('Çanta')).toBeNull();
    expect(queryByText(/Çevrimdışı/)).toBeNull();
    expect(mockSayac.invoke.filter((ad) => ad !== 'route-legs')).toEqual([]);
    expect(mockSayac.invoke).toContain('route-legs');
    // #904 KK3: yol alınamadı (sahte hata) → gün başlığının altında bir kez not.
    expect(getAllByText(t('program.yolCizgisiHata'))).toHaveLength(1);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('boş gün: "Bugün boş", rehberden listede olmayan yer, turuncu düğme yok', async () => {
    mockTablolar = fikstur(bugun());
    mockTablolar.stops = [];
    // #548: listedeki atanmamış yerler adaylarda önce gelir. Gündüz (akşam kuralı yokken) iki satırı onlar doldurup rehber yerini
    // düşürüyordu; test günün saatine bağlıydı. Liste boş: aday yalnız rehberden, her saatte aynı.
    mockTablolar.places = [];
    const { getByText, queryByText, getByLabelText, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    expect(getByText('Bugün boş')).toBeTruthy();
    expect(getByText('Eti Arkeoloji Müzesi')).toBeTruthy();
    expect(getByLabelText('Eti Arkeoloji Müzesi, bugüne ekle')).toBeTruthy();
    expect(queryByText('Yol tarifi')).toBeNull();
    expect(queryByText('SIRADAKİ ADIM')).toBeNull();
    expect(mockSayac.invoke).toEqual([]);
  });
});

describe('#243 çevrimdışı: son görülen hal okunur (kanvas 23c)', () => {
  const geziModuFiksturu = () => {
    mockTablolar = fikstur(bugun());
    const dk = Math.max(0, yerelSaatDk(new Date(), IST) - 5);
    (mockTablolar.days[0] as { start_time: string }).start_time = `${String(Math.floor(dk / 60)).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}:00`;
  };
  const pasif = (el: { props: { accessibilityState?: { disabled?: boolean } } }) => el.props.accessibilityState?.disabled === true;

  it('KK3: şerit son güncellemenin saatini seyahat saat dilimiyle gösterir', async () => {
    geziModuFiksturu();
    mockCevrimdisi = true;
    const { getByText, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    const son = Math.max(...['seyahat', 'gunler', 'duraklar'].map((k) => qc.getQueryState([k, 't1'])?.dataUpdatedAt ?? 0));
    const dk = yerelSaatDk(new Date(son), IST);
    const saat = `${String(Math.floor(dk / 60)).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}`;
    expect(getByText(`Çevrimdışı · son güncelleme ${saat}`)).toBeTruthy();
    expect(getByText('Plan okunur; bağlanınca kendiliğinden yenilenir')).toBeTruthy();
  });

  it('KK4: davet pasif ("Bağlantı yok"); Yol tarifi çalışır', async () => {
    geziModuFiksturu();
    mockCevrimdisi = true;
    const { getByText, getByRole, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    const cagir = getByRole('button', { name: 'Arkadaş çağır' });
    expect(pasif(cagir)).toBe(true);
    expect(cagir.props.accessibilityHint).toBe('Bağlantı yok');
    expect(pasif(getByRole('button', { name: 'Yol tarifi' }))).toBe(false);
    expect(getByRole('button', { name: 'Yol tarifi' }).props.accessibilityHint).toBeUndefined();
  });

  it('KK5: ad yalnız bizim içeriğimizden, yoksa kategori; oturumdaki Google adı kullanılmaz', async () => {
    geziModuFiksturu();
    hafifOnbellek.yaz([{ place_id: 'ChIJ-google-2', ad: 'Çibörek Evi', lat: 39.77, lng: 30.52, primary_type: 'restaurant', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null }], 'pro');
    mockCevrimdisi = true;
    const { getByText, getAllByText, queryByText, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    expect(getAllByText('Odunpazarı Evleri').length).toBeGreaterThan(0);
    expect(queryByText(/Çibörek Evi/)).toBeNull();
    expect(getAllByText(/Restoran/).length).toBeGreaterThan(0);
  });

  it('#293 KK6: plan modunda şerit görünür; Sıradaki adım pasif ("Bağlantı yok")', async () => {
    mockTablolar = fikstur(tarihEkle(bugun(), 12));
    mockCevrimdisi = true;
    const { getByText, getByRole, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    expect(getByText(/Çevrimdışı · son güncelleme/)).toBeTruthy();
    const dagit = getByRole('button', { name: 'Dağıt' });
    expect(pasif(dagit)).toBe(true);
    expect(dagit.props.accessibilityHint).toBe('Bağlantı yok');
  });

  it('#293 KK6: bağlantı varken plan modunda düğmeler etkin, ipucu yok', async () => {
    mockTablolar = fikstur(tarihEkle(bugun(), 12));
    const { getByText, getByRole, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    await sakinles(qc);
    const dagit = getByRole('button', { name: 'Dağıt' });
    expect(pasif(dagit)).toBe(false);
    expect(dagit.props.accessibilityHint).toBeUndefined();
  });

  it('konaklamalar gelmese de (cihazda tutulmaz) sayfa açılır', async () => {
    geziModuFiksturu();
    mockCevrimdisi = true;
    // Konaklama sorgusu hiç gelmez (ağ yok, cihazda kopyası yok).
    mockAsili.add('stays');
    const { getByText, qc } = ciz();
    await waitFor(() => getByText('Eskişehir Gezisi'));
    expect(qc.getQueryData(['konaklamalar', 't1'])).toBeUndefined();
    expect(getByText(/Çevrimdışı/)).toBeTruthy();
  });
});

// #1106 KK1 · KK4 (#1089 takibi): gelecek günün kartı ve "Yarın başlıyor" yedeği Plan'ı düzenleme görünümüyle açar (`duzenle: '1'`).
describe('#1106: Gezi → gün düzenleme görünümü', () => {
  const planIstegi = () => {
    const cagri = (router.navigate as jest.Mock).mock.calls.at(-1)?.[0] as { pathname: string; params: Record<string, string> };
    expect(cagri.pathname).toBe('/seyahat/[id]/(sekmeler)/program');
    return cagri.params;
  };

  it('KK1: gelecek günün kartı plan({ gun, duzenle: "1" }) ile açılır', async () => {
    mockTablolar = fikstur(tarihEkle(bugun(), 12));
    (router.navigate as jest.Mock).mockClear();
    const { getByText, getAllByRole, qc } = ciz();
    await waitFor(() => getByText('Günler'));
    await sakinles(qc);
    const kart = getAllByRole('button').find((b) => /2 durak/.test(String(b.props.accessibilityLabel)));
    expect(kart).toBeTruthy();
    fireEvent.press(kart!);
    expect(planIstegi()).toMatchObject({ id: 't1', gun: '1', duzenle: '1' });
  });

  it('KK4: "Yarın başlıyor" (1. gün gelecekte) gün kartıyla aynı yolu açar', async () => {
    const f = fikstur(tarihEkle(bugun(), 1));
    // Yarın adımına kadar her şey tamam: mekanlar günde, otel var, iki kişi, günde yemek durağı.
    f.stops = [...f.stops, durak('d3', 'g1', 'm3', 'a2')];
    f.stays = [{ id: 'k1', trip_id: 't1', place_id: null, lat: 39.77, lng: 30.52, label: 'Otel', takma_ad: null, created_at: '2026-10-01T00:00:00Z' }];
    mockTablolar = f;
    (router.navigate as jest.Mock).mockClear();
    const { getByText, getByRole, qc } = ciz();
    await waitFor(() => getByText(t('geziSayfasi.adim.yarin')));
    await sakinles(qc);
    fireEvent.press(getByRole('button', { name: t('geziSayfasi.adim.yarinDugme') }));
    expect(planIstegi()).toMatchObject({ id: 't1', gun: '1', duzenle: '1' });
  });
});

// #1142 KK-G1 · KK-G3 · KK-G4: listede yer kalmayınca (günler duruyor) Sıradaki adım "Planı kur" demez; önce yer seçmeyi
// söyler, düğme "Yer ekle" olur ve Yer ekle sekmesini açar. Yer varken ve durak yokken metin ve davranış aynı kalır.
describe('#1142: 0 yerde Sıradaki adım "Yer ekle"', () => {
  const sonGecis = () => (router.navigate as jest.Mock).mock.calls.at(-1)?.[0] as { pathname: string };

  it('KK-G1: 0 yer + günler var → "Önce görmek istediğin yerleri seç" · "Yer ekle", dokunuş Yer ekle sekmesini açar', async () => {
    const f = fikstur(tarihEkle(bugun(), 12));
    f.places = [];
    f.stops = [];
    mockTablolar = f;
    (router.navigate as jest.Mock).mockClear();
    const { getByText, queryByText, getByRole, queryByRole, qc } = ciz();
    await waitFor(() => getByText(t('geziSayfasi.adim.planKurBosAlt')));
    await sakinles(qc);
    expect(queryByText(t('geziSayfasi.adim.planKur'))).toBeNull();
    expect(queryByRole('button', { name: t('geziSayfasi.adim.planKurDugme') })).toBeNull();
    fireEvent.press(getByRole('button', { name: t('seyahatMenusu.kesfeteGit') }));
    expect(sonGecis().pathname).toBe('/seyahat/[id]/(sekmeler)/kesfet');
  });

  it('KK-G3: 3 yer + 0 durak → "Plan henüz kurulmadı" · "Planı kur" (değişmez)', async () => {
    const f = fikstur(tarihEkle(bugun(), 12));
    f.stops = [];
    mockTablolar = f;
    const { getByText, getByRole, queryByText, qc } = ciz();
    await waitFor(() => getByText(t('geziSayfasi.adim.planKur')));
    await sakinles(qc);
    expect(getByRole('button', { name: t('geziSayfasi.adim.planKurDugme') })).toBeTruthy();
    expect(queryByText(t('geziSayfasi.adim.planKurBosAlt'))).toBeNull();
  });
});
