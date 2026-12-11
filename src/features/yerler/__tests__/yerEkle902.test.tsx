// #902 (Ece'nin canlı hata bildirimi, 1 Aralık): Yer ekle'de il listesinin bazı satırlarında "+ Ekle" hiçbir şey yapmıyordu.
// KK2: konumu olmayan satır Google konumuyla (ortak hafif önbellek) eklenir · KK3: ekleme düşerse satırda kısa hata ve
// "Tekrar dene", iyimser satır geri alınır, ham hata metni yok · KK4: aynı yer listede başka kimlikle varsa satır "Eklendi",
// ✓ listedekini çıkarır, ikinci kayıt eklenmez · KK5. Düzen #401 testiyle aynı (kesfetIlListesi401.test.tsx); kimlikler ve
// adlar uydurma (Google verisi yok).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { bolgeHesapla } from '@/components/harita/geo';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { kesfetDurumunuSifirla } from '@/features/yerler/kesfetDurumu';
import { hafifOnbellek } from '@/features/yerler/api';
import { t } from '@/i18n';

import KesfetEkrani from '../../../app/seyahat/[id]/(sekmeler)/kesfet';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/lib/baglanti', () => ({
  useCevrimdisi: () => false,
  agHatasi: (e: unknown) => (e as { message?: string } | null)?.message === 'Network request failed',
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
// #965: haritanın bölge bildirimi (onBolgeDegisti) testten çağrılır.
const mockBolge: { bildir?: (b: unknown) => void } = {};
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas, onBolgeDegisti }: { pinler: { id: string; tur: string; v40Bicim?: string; hapRozet?: string; hapMetin?: string }[]; onPinBas: (id: string) => void; onBolgeDegisti?: (b: unknown) => void }) => {
      mockBolge.bildir = onBolgeDegisti;
      return (
        <View>
          {pinler.map((p) => (
            <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
              <Text>{`${p.tur}:${p.v40Bicim === 'listende' ? 'listende' : (p.hapRozet ?? '')}:${p.hapMetin ?? ''}`}</Text>
            </Pressable>
          ))}
        </View>
      );
    },
  };
});
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: () => ({ liste: [], yukleniyor: false, hata: false }),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlFotolari: () => ({ data: {} }),
}));
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api'),
  useOneriler: () => ({ data: [], isFetching: false, isError: false, error: null }),
  useYerFotolari: () => ({ data: undefined }),
}));
jest.mock('@/features/yerler/kesfetYukleme', () => ({
  useKesfetOnerileri: () => ({ yerler: [], yukleniyor: false, hata: false, sinir: false, yenidenDene: () => undefined }),
  kesfetSayaci: { istek: 0, hata: 0 },
}));

// Sahte Google uçları: places-light kimlik → konum (+ ad, listedekinin adı için); places-autocomplete `kimlik` → IDs Only.
const mockGoogle: Record<string, { lat: number; lng: number; ad: string }> = {};
const mockCagrilar: { ad: string; govde: Record<string, unknown> }[] = [];
let mockLightHatasi: unknown = null;
// Verilirse yalnız bu kimlikler hata alır (yoksa hepsi).
let mockLightHatali: Set<string> | null = null;
let mockKimlikler: string[] = [];
const mockTablolar: Record<string, unknown[]> = {};
const mockEkleme: { hata: unknown } = { hata: null };
const mockEklenen: Record<string, unknown>[] = [];
const mockSilinen: unknown[] = [];
jest.mock('@/lib/supabase', () => {
  const zincir = (tablo: string): unknown =>
    new Proxy(
      {},
      {
        get(_h, ad) {
          if (ad === 'then') return (coz: (v: unknown) => unknown) => Promise.resolve().then(() => coz({ data: mockTablolar[tablo] ?? [], error: null }));
          if (ad === 'single' || ad === 'maybeSingle')
            return () => ({ then: (coz: (v: unknown) => unknown) => Promise.resolve({ data: (mockTablolar[tablo] ?? [])[0] ?? null, error: null }).then(coz) });
          if (ad === 'delete')
            return () => ({
              eq: (_k: string, v: unknown) => {
                mockSilinen.push(v);
                mockTablolar.places = (mockTablolar.places ?? []).filter((p) => (p as { id: unknown }).id !== v);
                return Promise.resolve({ error: null });
              },
            });
          if (ad === 'insert')
            return async (satir: Record<string, unknown>) => {
              if (tablo !== 'places') return { error: null };
              if (mockEkleme.hata) return { error: mockEkleme.hata };
              mockEklenen.push(satir);
              mockTablolar.places = [...(mockTablolar.places ?? []), { id: `y${mockEklenen.length}`, default_minutes: 60, created_at: '2026-12-01T00:00:00Z', ...satir }];
              return { error: null };
            };
          return () => zincir(tablo);
        },
      },
    );
  return {
    supabase: {
      from: (tablo: string) => zincir(tablo),
      rpc: async () => ({ data: [], error: null }),
      functions: {
        invoke: async (ad: string, { body }: { body: Record<string, unknown> }) => {
          mockCagrilar.push({ ad, govde: body });
          if (ad === 'places-light') {
            const ids = body.ids as string[];
            if (mockLightHatasi && ids.some((id) => !mockLightHatali || mockLightHatali.has(id))) return { data: null, error: mockLightHatasi };
            const yerler = ids.map((id) => ({ place_id: id, ad: mockGoogle[id]?.ad ?? '', lat: mockGoogle[id]?.lat ?? 0, lng: mockGoogle[id]?.lng ?? 0, primary_type: 'park', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' }));
            return { data: { yerler }, error: null };
          }
          if (ad === 'places-autocomplete' && body.kimlik === true) return { data: { idler: mockKimlikler }, error: null };
          return { data: null, error: { message: 'beklenmeyen istek' } };
        },
      },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});

const il = (sira: number, ad: string, konum: { lat: number; lng: number } | null) => ({
  id: `il${sira}`,
  sira,
  ad,
  kategori: 'doga',
  ilce: 'Merkez',
  merkeze_km: 3,
  neden: 'Kısa yürüyüş',
  place_id: `ChIJ-il-${sira}`,
  primary_type: null,
  lat: konum?.lat ?? null,
  lng: konum?.lng ?? null,
  il_listeleri: { yayinda: true },
});
// 1 ve 3: OSM konumlu (eskiden de eklenirdi); 2: kimlik var, konum yok (KK1: Bolu'da 32 satır böyle, + sessizce düşüyordu).
const IL_LISTESI = [il(1, 'Göl Kıyısı', { lat: 40.6, lng: 31.3 }), il(2, 'Yayla Yolu', null), il(3, 'Çarşı Hamamı', { lat: 40.735, lng: 31.61 })];

beforeEach(() => {
  for (const k of Object.keys(mockTablolar)) delete mockTablolar[k];
  for (const k of Object.keys(mockGoogle)) delete mockGoogle[k];
  Object.assign(mockTablolar, {
    trips: [{ id: 't1', name: 'Bolu Gezisi', city_label: 'Bolu', country_code: 'TR', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul', start_date: null, end_date: null, invite_token: 'd' }],
    stays: [],
    places: [],
    days: [],
    stops: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    sehirler: [],
    il_oneriler: IL_LISTESI,
  });
  mockCagrilar.length = 0;
  mockEklenen.length = 0;
  mockSilinen.length = 0;
  mockEkleme.hata = null;
  mockLightHatasi = null;
  mockLightHatali = null;
  mockKimlikler = [];
  hafifOnbellek.temizle();
  kesfetDurumunuSifirla();
});
const acik: { unmount: () => void; qc: QueryClient }[] = [];
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<KesfetEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
}

const ekleDugmesi = (ad: string) => screen.getByLabelText(t('ilOneri.ekle', { ad }));
const satir = (n: number) => screen.getByTestId(`satir-ChIJ-il-${n}`);

describe('#902 Yer ekle: il listesinin her satırı eklenebilir', () => {
  it('KK2: konumu olmayan satır Google konumuyla eklenir (tek hafif istek, IDs Only yok); satır "Eklendi" olur', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-2', lat: 40.7, lng: 31.5 })]));
    expect(await within(satir(2)).findByText(t('kesfet.v18.eklendi'))).toBeTruthy();
    // Satırın kendi (öneri) pini yok (konumsuz); #1065 KK1: eklenen kaydın Google konumunda il satırının kimliğiyle tek tikli
    // pin (listedekiler), ayrı m: pini yok.
    expect(await screen.findByTestId('pin-o:ChIJ-il-2')).toHaveTextContent(/^v40:listende:/);
    expect(screen.queryByTestId('pin-m:ChIJ-il-2')).toBeNull();
    // Hafif veri eklemeden önce alınır; listenin ad/puan isteği aynı önbellekten (ikinci istek yok).
    await waitFor(() => expect(mockCagrilar.filter((c) => c.ad === 'places-light')).toHaveLength(1));
    expect(mockCagrilar.some((c) => c.ad === 'places-autocomplete')).toBe(false);
  });

  it('KK2: konumlu satırda Google isteği yok (bugünkü gibi OSM konumuyla)', async () => {
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Göl Kıyısı'));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-1', lat: 40.6, lng: 31.3 })]));
    expect(mockCagrilar.filter((c) => c.ad !== 'places-light' || !(c.govde.ids as string[]).includes('ChIJ-il-1'))).toHaveLength(0);
  });

  it('KK2 · KK3: çözülemeyen satır (Google kimliği çözemedi, IDs Only boş) eklenmez; satırda hata + Tekrar dene (#915: 502 geçici, bulunamadı sayılmaz)', async () => {
    mockLightHatasi = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirHata'))).toBeTruthy();
    expect(within(satir(2)).getByText(t('ekleme.tekrarDene'))).toBeTruthy();
    expect(mockEklenen).toHaveLength(0);
    const kimlik = mockCagrilar.find((c) => c.ad === 'places-autocomplete');
    expect(kimlik?.govde).toEqual({ kimlik: true, input: 'Yayla Yolu, Bolu', merkez: { lat: 40.73, lng: 31.6 } });
  });

  it('KK2 · KK4: eski kimlik IDs Only ile (ad doğrulanarak) çözülür; satır "Eklendi", ✓ çözülen kaydı çıkarır', async () => {
    mockLightHatasi = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };
    mockLightHatali = new Set(['ChIJ-il-2']);
    mockKimlikler = ['ChIJ-yeni-2'];
    mockGoogle['ChIJ-yeni-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-yeni-2', lat: 40.7, lng: 31.5 })]));
    expect(await within(satir(2)).findByText(t('kesfet.v18.eklendi'))).toBeTruthy();
    fireEvent.press(screen.getByLabelText(t('ilOneri.listende', { ad: 'Yayla Yolu' })));
    expect(await within(satir(2)).findByText(t('kesfet.v18.ekle'))).toBeTruthy();
    expect(mockEklenen).toHaveLength(1);
  });

  it('KK2: çift dokunuşta tek çözüm, tek kayıt', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    const d = ekleDugmesi('Yayla Yolu');
    fireEvent.press(d);
    fireEvent.press(d);
    await waitFor(() => expect(mockEklenen).toHaveLength(1));
    expect(mockCagrilar.filter((c) => c.ad === 'places-light' && (c.govde.ids as string[]).includes('ChIJ-il-2'))).toHaveLength(1);
  });

  it('KK3: ekleme düşerse satırda kısa hata + "Tekrar dene"; iyimser satır geri alınır, ham metin yok; Tekrar dene ekler', async () => {
    mockEkleme.hata = { code: 'XX000', message: 'iç hata ayrıntısı' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Göl Kıyısı'));
    expect(await within(satir(1)).findByText(t('kesfet.v24.satirHata'))).toBeTruthy();
    expect(within(satir(1)).getByText(t('kesfet.v18.ekle'))).toBeTruthy();
    expect(screen.queryByText(/iç hata ayrıntısı/)).toBeNull();
    // Hata satırda; üstteki hata kutusu açılmaz.
    expect(screen.queryByTestId('harita-hata')).toBeNull();
    mockEkleme.hata = null;
    fireEvent.press(within(satir(1)).getByText(t('ekleme.tekrarDene')));
    await waitFor(() => expect(mockEklenen).toHaveLength(1));
    expect(await within(satir(1)).findByText(t('kesfet.v18.eklendi'))).toBeTruthy();
    expect(within(satir(1)).queryByText(t('kesfet.v24.satirHata'))).toBeNull();
  });

  it('KK3: bağlantı yoksa satırda "Bağlantı yok." (zincir durur, IDs Only yok)', async () => {
    mockLightHatasi = { name: 'FunctionsFetchError', message: 'Network request failed' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirBaglanti'))).toBeTruthy();
    expect(within(satir(2)).getByText(t('ekleme.tekrarDene'))).toBeTruthy();
    expect(mockEklenen).toHaveLength(0);
    expect(mockCagrilar.some((c) => c.ad === 'places-autocomplete')).toBe(false);
  });

  it('KK4 → #964 KK4: aynı yer (birebir ad, 30 m) Google kimliğiyle listedeyse il satırı listede sayılır ve önerilerden düşer; #1065 KK1: haritada il satırının kimliğiyle tek tikli pin, kayıt değişmez', async () => {
    mockTablolar.places = [{ id: 'm1', trip_id: 't1', place_id: 'ChIJ-google-1', primary_type: 'park', lat: 40.6001, lng: 31.3001, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }];
    mockGoogle['ChIJ-google-1'] = { lat: 40.6001, lng: 31.3001, ad: 'Göl Kıyısı' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-3', {}, { timeout: 8000 });
    await waitFor(() => expect(screen.queryByTestId('satir-ChIJ-il-1')).toBeNull());
    expect(screen.getByTestId('pin-o:ChIJ-il-1')).toHaveTextContent(/^v40:listende:Göl Kıyısı$/);
    expect(within(satir(3)).getByText(t('kesfet.v18.ekle'))).toBeTruthy();
    expect(screen.queryByTestId('pin-m:ChIJ-google-1')).toBeNull();
    expect(mockEklenen).toHaveLength(0);
    expect(mockSilinen).toHaveLength(0);
  });

  it('KK4: benzer ama farklı ad ("Yeşil Camii" / "Yeşil Türbe") ikiz sayılmaz', async () => {
    mockTablolar.places = [{ id: 'm1', trip_id: 't1', place_id: 'ChIJ-google-1', primary_type: 'park', lat: 40.6001, lng: 31.3001, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }];
    mockTablolar.il_oneriler = [il(1, 'Yeşil Camii', { lat: 40.6, lng: 31.3 }), ...IL_LISTESI.slice(1)];
    mockGoogle['ChIJ-google-1'] = { lat: 40.6001, lng: 31.3001, ad: 'Yeşil Türbe' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    // Adlar gelip ikiz eşlemesi yapıldıktan sonra da satır öneride, "Ekle" ile (#964: listedeki kayıt ayrı pinle çizilmez).
    await waitFor(() => expect(mockCagrilar.some((c) => c.ad === 'places-light')).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(within(satir(1)).getByText(t('kesfet.v18.ekle'))).toBeTruthy();
  });
});

// #965 KK3 (bilinen şüpheli: "bölge değişiminde gereksiz Edge Function çağrısı"): haritayı kaydırmak ve yakınlaştırmak hiçbir
// Supabase isteği (Edge Function ya da tablo) doğurmaz — bölge yalnız ekran belleğine yazılır (`kesfetDurumu`).
describe('#965 Yer ekle: harita hareketi istek doğurmaz', () => {
  it('20 bölge değişimi (kaydırma + yakınlaştırma): yeni Edge Function çağrısı yok, satırlar yerinde', async () => {
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    const once = mockCagrilar.length;
    for (let i = 0; i < 20; i += 1) {
      const delta = 0.05 / (1 + (i % 4));
      act(() => mockBolge.bildir?.(bolgeHesapla({ lat: 40.73 + i * 0.002, lng: 31.6 - i * 0.002 }, delta, delta)));
    }
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockCagrilar.length - once).toBe(0);
    expect(satir(1)).toBeTruthy();
  });
});
