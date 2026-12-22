// #1565 KK2: Plan ve Gezi günü haritasında Google yerine dokununca Yer ekle'deki küçük yer kartı (#909) açılır. Yer listemizdeyse
// kart yerine o mekanın paneli; "+ Ekle" yeri seçili günün sonuna ekler (yalnız `place_id`, konum, tür); Ayrıntı mekan panelini
// Google yeriyle açar; haritaya dokununca kart kapanır. Kartın verisi `tam-yer` önbelleğinden (yeni istek yok). Düzen
// geziHaritasi873.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek, type TamYer } from '@/features/yerler/api';
import { gunEklendiMetni, gunEkleEtiketi } from '@/features/yerler/gunBaglami';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahte, sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
const mockHarita: { son: Record<string, unknown> | null } = { son: null };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: Record<string, unknown>) => {
    mockHarita.son = p;
    return null;
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({
  useKonum: () => ({ konum: null, izin: 'verildi', iste: () => undefined, ayarlariAc: () => undefined }),
  yakinDurakId: () => null,
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
}));
// Mekan paneli: düğmesi (metni ve dokunuşu) ve yeri.
jest.mock('@/components/mekan/MekanPaneli', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    MekanPaneli: (p: { placeId: string; ctaMetni?: string | null; onCta: () => void }) => (
      <Pressable testID={`mekan-paneli-${p.placeId}`} onPress={p.onCta}>
        <Text>{p.ctaMetni ?? 'cta'}</Text>
      </Pressable>
    ),
  };
});
// Güne ekleme: sahte Supabase yazmaz; ekranın verdiği istek kaydedilir.
const mockEkle: { istekler: Record<string, unknown>[]; hata: unknown; geriAlinan: unknown[]; geriAlHata: boolean } = { istekler: [], hata: null, geriAlinan: [], geriAlHata: false };
const EKLEME = { mekanId: 'mx', gunId: 'g1', orderKey: 'a9', yeniMekan: true };
jest.mock('@/features/gezi/bugunEkle', () => {
  const gercek = jest.requireActual<Record<string, unknown>>('@/features/gezi/bugunEkle');
  return {
    ...gercek,
    useGuneEkle: () => ({
      isPending: false,
      mutate: (istek: Record<string, unknown>, s?: { onSuccess?: (e: typeof EKLEME) => void; onError?: (e: unknown) => void; onSettled?: () => void }) => {
        mockEkle.istekler.push(istek);
        if (mockEkle.hata) s?.onError?.(mockEkle.hata);
        else s?.onSuccess?.(EKLEME);
        s?.onSettled?.();
      },
      mutateAsync: async () => ({ mekanId: 'x', gunId: 'g1', orderKey: 'a9', yeniMekan: true }),
    }),
    // #1597 Ürün (b): Geri al'ın çıkardığı ekleme kaydedilir.
    useGunEklemesiniGeriAl: () => ({
      isPending: false,
      mutateAsync: async (e: unknown) => {
        if (mockEkle.geriAlHata) throw new Error('x');
        mockEkle.geriAlinan.push(e);
      },
    }),
  };
});

const IST = 'Europe/Istanbul';
const mekan = (id: string, place_id: string, primary_type: string) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type,
  lat: 39.77 + id.length * 0.001,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: `2026-10-0${id.length}T00:00:00Z`,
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
        end_date: tarihEkle(baslangic, 1),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(baslangic, i - 1), start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-db-1', 'museum'), mekan('m22', 'ChIJ-db-2', 'park')],
    stops: [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g2', 'm22', 'a0')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
  };
}

const YENI: TamYer = {
  place_id: 'ChIJ-yeni',
  ad: 'Yeni Kafe',
  lat: 39.781,
  lng: 30.523,
  primary_type: 'cafe',
  puan: null,
  puan_sayisi: null,
  acik: null,
  kapanis: null,
  acilis: null,
  saatler: [],
  bugun: null,
  adres: null,
  ozet: null,
  foto_uri: null,
  fotolar: [],
  google_maps_uri: null,
};

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockHarita.son = null;
  mockEkle.istekler = [];
  mockEkle.hata = null;
  mockEkle.geriAlinan = [];
  mockEkle.geriAlHata = false;
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  // Kartın `tam-yer` verisi önbellekte (24 sa taze): kart yeni istek açmaz.
  qc.setQueryData(['tam-yer', YENI.place_id, IST], YENI);
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return r;
}
const harita = () => mockHarita.son as { onYerBas?: (id: string, d?: { ad: string | null; konum: { lat: number; lng: number } | null }) => void; onHaritaBas: () => void };
const plan = () => {
  sahteSifirla(fikstur(tarihEkle(yerelTarih(new Date(), IST), 10)), {});
  mockParametreler = { gun: '1', harita: '1' };
  return ciz();
};

describe('#1565 KK2: Plan haritasında Google yerinin küçük kartı', () => {
  it('Google yerine dokununca kart açılır (ad, + Ekle); haritaya dokununca kapanır', async () => {
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));
    expect(await r.findByTestId('plan-google-kart')).toBeTruthy();
    expect(r.getByTestId('v33-kart-ad').props.children).toBe('Yeni Kafe');
    expect(r.getByTestId('v33-kart-ekle').props.accessibilityLabel).toMatch(/^Yeni Kafe, /);
    expect(sahte.invoke).not.toContain('places-full');
    act(() => harita().onHaritaBas());
    expect(r.queryByTestId('plan-google-kart')).toBeNull();
  });

  it('+ Ekle: yer seçili günün sonuna (yalnız kimlik, konum, tür); kart kapanır', async () => {
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));
    fireEvent.press(await r.findByTestId('v33-kart-ekle'));
    expect(mockEkle.istekler).toHaveLength(1);
    expect(mockEkle.istekler[0]).toMatchObject({ gunId: 'g1', yer: { place_id: 'ChIJ-yeni', yerId: null, primary_type: 'cafe', lat: YENI.lat, lng: YENI.lng } });
    expect(Object.keys(mockEkle.istekler[0].yer as object).sort()).toEqual(['dakika', 'lat', 'lng', 'place_id', 'primary_type', 'yerId']);
    await waitFor(() => expect(r.queryByTestId('plan-google-kart')).toBeNull());
  });

  it('listemizdeki yere dokununca kart açılmaz (mekan paneli); boş kimlik bir şey yapmaz', async () => {
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(''));
    expect(r.queryByTestId('plan-google-kart')).toBeNull();
    act(() => harita().onYerBas!('ChIJ-db-2', { ad: 'Park', konum: { lat: 39.77, lng: 30.52 } }));
    expect(r.queryByTestId('plan-google-kart')).toBeNull();
    expect(await r.findByTestId('mekan-paneli-ChIJ-db-2')).toBeTruthy();
  });

  it('Ayrıntı: kart kapanır, mekan paneli günün "… ekle" düğmesiyle açılır; düğme yeri güne ekler', async () => {
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));
    fireEvent.press(await r.findByTestId('v33-kart-ayrinti'));
    await waitFor(() => expect(r.queryByTestId('plan-google-kart')).toBeNull());
    const baslangic = tarihEkle(yerelTarih(new Date(), IST), 10);
    const panel = await r.findByTestId('mekan-paneli-ChIJ-yeni');
    const dugme = r.getByText(gunEkleEtiketi({ index: 1, date: baslangic }, null));
    expect(panel).toBeTruthy();
    expect(mockEkle.istekler).toHaveLength(0);
    fireEvent.press(dugme);
    expect(mockEkle.istekler).toHaveLength(1);
    expect(mockEkle.istekler[0]).toMatchObject({ gunId: 'g1', yer: { place_id: 'ChIJ-yeni', primary_type: 'cafe' } });
  });

  it('gezi gününde: gezi kartının yerine Google kartı; + Ekle bugüne ("Bugüne ekle")', async () => {
    // Saatten bağımsız gezi günü (geziHaritasi873 gibi): 1. gün 10 dk önce başladı, müze 2 saat.
    const f = fikstur(yerelTarih(new Date(), IST));
    const [sa, dk] = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
    const basDk = Math.max(0, sa * 60 + dk - 10);
    const iki = (n: number) => String(n).padStart(2, '0');
    f.days = (f.days as { id: string }[]).map((g) => (g.id === 'g1' ? { ...g, start_time: `${iki(Math.floor(basDk / 60))}:${iki(basDk % 60)}:00` } : g));
    f.stops = [{ ...durak('d1', 'g1', 'm1', 'a0'), minutes: 120 }, durak('d2', 'g2', 'm22', 'a0')];
    sahteSifirla(f, {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));
    expect(await r.findByTestId('plan-google-kart')).toBeTruthy();
    expect(r.queryByTestId('gezi-karti')).toBeNull();
    expect(r.getByTestId('v33-kart-ekle').props.accessibilityLabel).toBe(`Yeni Kafe, ${t('kesfet.bugunEkle')}`);
    fireEvent.press(r.getByTestId('v33-kart-ekle'));
    expect(mockEkle.istekler[0]).toMatchObject({ gunId: 'g1' });
  });

  it('eklenemezse kart açık kalır, hata haritanın üstünde (gezi.tsx metni); yeniden dokunuş yeniden dener', async () => {
    const { GuneEklenemedi } = jest.requireActual<{ GuneEklenemedi: new (e: unknown, l?: boolean) => Error }>('@/features/gezi/bugunEkle');
    mockEkle.hata = new GuneEklenemedi(new Error('x'), true);
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));
    fireEvent.press(await r.findByTestId('v33-kart-ekle'));
    expect(r.getByTestId('plan-google-kart')).toBeTruthy();
    expect(r.getByText(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: 'Yeni Kafe' }))).toBeTruthy();
    mockEkle.hata = null;
    fireEvent.press(r.getByTestId('v33-kart-ekle'));
    expect(mockEkle.istekler).toHaveLength(2);
    await waitFor(() => expect(r.queryByTestId('plan-google-kart')).toBeNull());
    expect(r.queryByText(t('kesfet.listeyeEklendiGuneEklenemedi', { ad: 'Yeni Kafe' }))).toBeNull();
  });
});

// #1597 Ürün: (a) kart açıkken Konumum kartın üstünde (#873 KK2 gibi); (b) haritadan eklenince Gezi sayfasındaki
// "… eklendi · Geri al" bildirimi (#579 / #539, aynı metin ve görünüm).
function geziGunu() {
  const f = fikstur(yerelTarih(new Date(), IST));
  const [sa, dk] = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  const basDk = Math.max(0, sa * 60 + dk - 10);
  const iki = (n: number) => String(n).padStart(2, '0');
  f.days = (f.days as { id: string }[]).map((g) => (g.id === 'g1' ? { ...g, start_time: `${iki(Math.floor(basDk / 60))}:${iki(basDk % 60)}:00` } : g));
  f.stops = [{ ...durak('d1', 'g1', 'm1', 'a0'), minutes: 120 }, durak('d2', 'g2', 'm22', 'a0')];
  sahteSifirla(f, {});
  mockParametreler = { gun: '1', harita: '1' };
  return ciz();
}
const yeniyeDokun = () => act(() => harita().onYerBas!(YENI.place_id, { ad: 'Yeni Kafe', konum: { lat: YENI.lat, lng: YENI.lng } }));

describe('#1597 Ürün: Konumum ve eklendi bildirimi', () => {
  it('(a) gezi gününde kart ölçülünce Konumum kartın 12 üstünde; kart kapanınca düşer', async () => {
    const r = geziGunu();
    await r.findByTestId('gezi-karti');
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    const kart = await r.findByTestId('plan-google-kart');
    expect(r.queryByTestId('google-kart-ustu-konumum')).toBeNull();
    const olculen = kart.findAll((n) => typeof n.props.onLayout === 'function')[0];
    fireEvent(olculen, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 210 } } });
    const dugme = await r.findByTestId('google-kart-ustu-konumum');
    expect(dugme.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ bottom: 222 })]));
    expect(r.getAllByLabelText(t('geziKarti.konumum'))).toHaveLength(1);
    act(() => harita().onHaritaBas());
    expect(r.queryByTestId('google-kart-ustu-konumum')).toBeNull();
  });

  it('(a) gezi gününde Ayrıntı paneli açıkken Konumum panelin üstünde (mekan paneli gibi)', async () => {
    const r = geziGunu();
    await r.findByTestId('gezi-karti');
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    fireEvent.press(await r.findByTestId('v33-kart-ayrinti'));
    await r.findByTestId('mekan-paneli-ChIJ-yeni');
    expect(r.getByTestId('panel-ustu-alan', { includeHiddenElements: true })).toBeTruthy();
    expect(r.queryByTestId('google-kart-ustu-konumum')).toBeNull();
  });

  it('(b) plan gününde + Ekle: "{ad} {gün} eklendi · Geri al"; Geri al bu eklemeyi çıkarır', async () => {
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    fireEvent.press(await r.findByTestId('v33-kart-ekle'));
    const baslangic = tarihEkle(yerelTarih(new Date(), IST), 10);
    const metin = gunEklendiMetni('Yeni Kafe', { index: 1, date: baslangic }, null);
    // Gezi sayfasındaki biçim: "{ad} Cuma'ya eklendi" (gün adı tarihten).
    expect(metin).toMatch(/^Yeni Kafe \S+ eklendi$/);
    expect(metin).not.toBe(t('kesfet.bugunEklendi', { ad: 'Yeni Kafe' }));
    const bant = await r.findByTestId('geri-al-bandi');
    expect(r.getByLabelText(metin)).toBeTruthy();
    fireEvent.press(within(bant).getByText(t('listem.geriAl')));
    await waitFor(() => expect(mockEkle.geriAlinan).toEqual([EKLEME]));
    expect(r.queryByTestId('geri-al-bandi')).toBeNull();
  });

  it('(b) gezi gününde + Ekle: "{ad} bugüne eklendi"; eklenemezse bildirim yok', async () => {
    const r = geziGunu();
    await r.findByTestId('gezi-karti');
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    fireEvent.press(await r.findByTestId('v33-kart-ekle'));
    await r.findByTestId('geri-al-bandi');
    expect(r.getByLabelText(t('kesfet.bugunEklendi', { ad: 'Yeni Kafe' }))).toBeTruthy();
    // Başka yere dokunmak bandı silmez (Gezi ve Yer ekle gibi); bant açık kartın üstünde (Konumum'un da üstünde).
    yeniyeDokun();
    const kart = await r.findByTestId('plan-google-kart');
    expect(r.getByTestId('geri-al-bandi')).toBeTruthy();
    fireEvent(kart.findAll((n) => typeof n.props.onLayout === 'function')[0], 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 210 } } });
    await waitFor(() => expect(r.getByTestId('geri-al-bandi').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ bottom: 210 + 12 + 52 + 12 })])));
    // Eklenemezse eski bildirim kapanır, yenisi çıkmaz; hata haritanın üstünde.
    mockEkle.hata = new Error('x');
    fireEvent.press(r.getByTestId('v33-kart-ekle'));
    expect(r.queryByTestId('geri-al-bandi')).toBeNull();
    expect(r.getByText(t('kesfet.ekleHata'))).toBeTruthy();
  });

  it('(b) Geri al olmazsa "Geri alınamadı" haritanın üstünde', async () => {
    mockEkle.geriAlHata = true;
    const r = plan();
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    fireEvent.press(await r.findByTestId('v33-kart-ekle'));
    const bant = await r.findByTestId('geri-al-bandi');
    fireEvent.press(within(bant).getByText(t('listem.geriAl')));
    expect(await r.findByText(t('kesfet.geriAlinamadi'))).toBeTruthy();
    expect(r.queryByTestId('geri-al-bandi')).toBeNull();
  });

  it('(a) ikinci yerin kartı ölçülmeden önceki kartın yüksekliği kullanılmaz', async () => {
    const r = geziGunu();
    await r.findByTestId('gezi-karti');
    await waitFor(() => expect(harita()?.onYerBas).toBeDefined());
    yeniyeDokun();
    const kart = await r.findByTestId('plan-google-kart');
    fireEvent(kart.findAll((n) => typeof n.props.onLayout === 'function')[0], 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 210 } } });
    await r.findByTestId('google-kart-ustu-konumum');
    act(() => harita().onYerBas!('ChIJ-baska', { ad: 'Başka Yer', konum: { lat: 39.78, lng: 30.53 } }));
    expect(r.queryByTestId('google-kart-ustu-konumum')).toBeNull();
  });
});
