// #1151 KK1–KK3 (Yer ekle): konumu boş il satırının adına dokununca konum "+ Ekle" ile aynı yardımcıdan (`ilYeriKonumu`) çözülür
// ve mekan paneli açılır; satır başına en çok 1 places-light isteği, ikinci dokunuş önbellekten; çözülemezse mevcut satır
// hatası. Düzen #902 testiyle aynı (yerEkle902.test.tsx); kimlikler, adlar ve konumlar uydurma (Google verisi yok).
// #1360: panel açma düşerse satırda "Açılamadı." ve "Tekrar dene" paneli yeniden açar (eklemez); ekleme düştüyse bugünkü gibi
// yeniden ekler; çözüm sürerken bir kez "Açılıyor" duyurusu; Tekrar dene önbellekteki yer için istek atmaz.
// #1366: "Açılıyor" yalnız istek giderken ve her satır için ayrı; panel açma hatasında ekran okuyucu eylemi "Tekrar dene".
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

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
// #1151: panelin açıldığını ve aldığı konumu görmek için yalnız kimlik ve konum yazan sahte panel.
jest.mock('@/components/mekan/MekanPaneli', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MekanPaneli: ({ placeId, hafif, onKapat }: { placeId: string; hafif?: { lat: number; lng: number; primary_type: string | null } | null; onKapat: () => void }) => (
      <Text testID="mekan-paneli" onPress={onKapat}>{`${placeId}|${hafif?.lat ?? ''}|${hafif?.lng ?? ''}|${hafif?.primary_type ?? ''}`}</Text>
    ),
  };
});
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
// Verilirse bu kimliğin places-light cevabı kapı açılana kadar bekler (geç çözülen satır).
const mockKapi: { id: string | null; ac: () => void; bekle: Promise<void> } = { id: null, ac: () => undefined, bekle: Promise.resolve() };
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
            if (mockKapi.id && ids.includes(mockKapi.id)) await mockKapi.bekle;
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
  mockKapi.id = null;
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

const adinaDokun = (n: number) => fireEvent(satir(n), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
const lightIstekleri = (id: string) => mockCagrilar.filter((c) => c.ad === 'places-light' && (c.govde.ids as string[]).includes(id));

describe('#1151 Yer ekle: konumsuz il satırının adına dokunuş', () => {
  it('KK2 · KK3: konum çözülür ve mekan paneli o konumla açılır; tipi boş satıra Google tipi; tek istek, IDs Only yok', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
    adinaDokun(2);
    expect(await screen.findByTestId('mekan-paneli')).toHaveTextContent('ChIJ-il-2|40.7|31.5|park');
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
    expect(mockCagrilar.some((c) => c.ad === 'places-autocomplete')).toBe(false);
    expect(mockEklenen).toHaveLength(0);
  });

  it('KK2: ikinci dokunuş ve ardından "+ Ekle" önbellekten (satır başına tek istek)', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    await screen.findByTestId('mekan-paneli');
    adinaDokun(2);
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-2', lat: 40.7, lng: 31.5, primary_type: 'park' })]));
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
  });

  it('KK2: çözüm sürerken satırda "+ Ekle"nin çarkı; çift dokunuş tek istek', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    act(() => {
      adinaDokun(2);
      adinaDokun(2);
    });
    expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBe(true);
    await screen.findByTestId('mekan-paneli');
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
  });

  it('KK2: çözülemezse panel açılmaz, satır hatası (#1360 KK1: "Açılamadı." + Tekrar dene)', async () => {
    mockLightHatasi = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirAcilamadi'))).toBeTruthy();
    expect(within(satir(2)).queryByText(t('kesfet.v24.satirHata'))).toBeNull();
    expect(within(satir(2)).getByText(t('ekleme.tekrarDene'))).toBeTruthy();
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
    // Panel için yalnız tek konum isteği (IDs Only yok).
    expect(mockCagrilar.some((c) => c.ad === 'places-autocomplete')).toBe(false);
  });

  it('KK2: bağlantı yoksa satırda "Bağlantı yok."', async () => {
    mockLightHatasi = { name: 'FunctionsFetchError', message: 'Network request failed' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirBaglanti'))).toBeTruthy();
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
  });

  it('KK1: konumlu satırın adına dokunuş Google isteği atmadan paneli açar', async () => {
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    const once = lightIstekleri('ChIJ-il-1').length;
    adinaDokun(1);
    expect(await screen.findByTestId('mekan-paneli')).toHaveTextContent('ChIJ-il-1|40.6|31.3|');
    expect(lightIstekleri('ChIJ-il-1').length - once).toBe(0);
  });
});

describe('#1151 öz-inceleme: geç çözülen satır yeni paneli ezmez', () => {
  const kapiKur = (id: string) => {
    mockKapi.id = id;
    mockKapi.bekle = new Promise((r) => (mockKapi.ac = r));
  };

  it('A çözülürken B açılırsa, A çözülünce panel B kalır', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    kapiKur('ChIJ-il-2');
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    adinaDokun(1);
    expect(await screen.findByTestId('mekan-paneli')).toHaveTextContent(/^ChIJ-il-1\|/);
    await act(async () => {
      mockKapi.ac();
      await new Promise((r) => setTimeout(r, 50));
    });
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    expect(screen.getByTestId('mekan-paneli')).toHaveTextContent(/^ChIJ-il-1\|/);
  });

  it('A çözülürken açılan panel kapatılırsa, A çözülünce panel açılmaz', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    kapiKur('ChIJ-il-2');
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    adinaDokun(1);
    fireEvent.press(await screen.findByTestId('mekan-paneli'));
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
    await act(async () => {
      mockKapi.ac();
      await new Promise((r) => setTimeout(r, 50));
    });
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
  });
});

describe('#1360 Yer ekle: satır hatası düşen eylemi tutar', () => {
  const tekrarDene = (n: number) => fireEvent.press(within(satir(n)).getByText(t('ekleme.tekrarDene')));
  const GOOGLE_502 = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };

  it('KK1 · KK2 · KK5: panel açma düşerse "Açılamadı."; Tekrar dene paneli açar, listeye eklemez; deneme başına tek istek', async () => {
    mockLightHatasi = GOOGLE_502;
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    adinaDokun(2);
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirAcilamadi'))).toBeTruthy();
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
    // Ekran okuyucunun "Tekrar dene" eylemi de ekleme değil (satırın + Ekle eylemi olağan etiketiyle).
    expect(satir(2).props.accessibilityActions.map((a: { label: string }) => a.label)).not.toContain(t('ekleme.tekrarDene'));
    mockLightHatasi = null;
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    tekrarDene(2);
    expect(await screen.findByTestId('mekan-paneli')).toHaveTextContent('ChIJ-il-2|40.7|31.5|park');
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    expect(mockEklenen).toHaveLength(0);
    expect(within(satir(2)).queryByText(t('kesfet.v24.satirAcilamadi'))).toBeNull();
    // KK5: deneme başına en çok 1 places-light (ilk düşen + Tekrar dene); IDs Only yok.
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(2);
    expect(mockCagrilar.some((c) => c.ad === 'places-autocomplete')).toBe(false);
    // Önbellekteki yer: panel kapatılıp yeniden açılınca istek gitmez.
    fireEvent.press(screen.getByTestId('mekan-paneli'));
    adinaDokun(2);
    await screen.findByTestId('mekan-paneli');
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(2);
  });

  it('KK2 · KK5: ekleme düşerse "Eklenemedi."; Tekrar dene bugünkü gibi ekler, panel açmaz; önbellekteki yer için istek yok', async () => {
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    mockEkleme.hata = { code: 'XX000', message: 'iç hata ayrıntısı' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirHata'))).toBeTruthy();
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
    mockEkleme.hata = null;
    tekrarDene(2);
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-2', lat: 40.7, lng: 31.5 })]));
    expect(screen.queryByTestId('mekan-paneli')).toBeNull();
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
  });

  it('KK3: çözüm sürerken bir kez "Açılıyor" duyurulur; konumlu satırda (çözüm yok) duyuru yok', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    // Kurulumdaki ortak sahte işlev önceki testlerin duyurularını tutabilir.
    duyur.mockClear();
    try {
      mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
      ciz();
      await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
      const aciliyor = () => duyur.mock.calls.filter((c) => c[0] === t('kesfet.v24.satirAciliyor')).length;
      adinaDokun(1);
      await screen.findByTestId('mekan-paneli');
      expect(aciliyor()).toBe(0);
      fireEvent.press(screen.getByTestId('mekan-paneli'));
      adinaDokun(2);
      await screen.findByTestId('mekan-paneli');
      await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
      expect(aciliyor()).toBe(1);
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1366 Yer ekle: "Açılıyor" duyurusu ve hata eylemi', () => {
  // Düşen test kapıyı kapalı bırakmasın (bekleyen istek sonraki testlere sızmaz).
  afterEach(() => mockKapi.ac());
  const duyuruSay = (f: (aciliyor: () => number) => Promise<void>) => async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    try {
      await f(() => duyur.mock.calls.filter((c) => c[0] === t('kesfet.v24.satirAciliyor')).length);
    } finally {
      duyur.mockRestore();
    }
  };

  it(
    'KK1: konumu önbellekteki satırın adına dokunuşta "Açılıyor" duyurulmaz (istek yok)',
    duyuruSay(async (aciliyor) => {
      mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
      ciz();
      await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
      adinaDokun(2);
      await screen.findByTestId('mekan-paneli');
      await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
      expect(aciliyor()).toBe(1);
      fireEvent.press(screen.getByTestId('mekan-paneli'));
      adinaDokun(2);
      await screen.findByTestId('mekan-paneli');
      await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
      expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
      expect(aciliyor()).toBe(1);
    }),
  );

  it(
    'KK2: bir satır çözülürken başka satırın adına dokunulursa ikinci "Açılıyor" da duyurulur',
    duyuruSay(async (aciliyor) => {
      mockTablolar.il_oneriler = [...IL_LISTESI, il(4, 'Orman Yolu', null)];
      mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
      mockGoogle['ChIJ-il-4'] = { lat: 40.71, lng: 31.52, ad: 'Orman Yolu' };
      mockKapi.id = 'ChIJ-il-2';
      mockKapi.bekle = new Promise((r) => (mockKapi.ac = r));
      ciz();
      await screen.findByTestId('satir-ChIJ-il-4', {}, { timeout: 8000 });
      adinaDokun(2);
      expect(aciliyor()).toBe(1);
      adinaDokun(4);
      expect(aciliyor()).toBe(2);
      await act(async () => {
        mockKapi.ac();
        await new Promise((r) => setTimeout(r, 50));
      });
      await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
      expect(aciliyor()).toBe(2);
    }),
  );

  it('KK3: panel açma hatasında satırın "ayrıntıları aç" eylemi "Tekrar dene, {ad} ayrıntıları"', async () => {
    mockLightHatasi = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    const acEtiketi = () => satir(2).props.accessibilityActions.find((a: { name: string }) => a.name === 'ac')?.label;
    expect(acEtiketi()).toBe(t('kesfet.v24.adAc', { ad: 'Yayla Yolu' }));
    adinaDokun(2);
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirAcilamadi'))).toBeTruthy();
    expect(acEtiketi()).toBe(t('kesfet.v24.adAcTekrar', { ad: 'Yayla Yolu' }));
    expect(acEtiketi()).toBe('Tekrar dene, Yayla Yolu ayrıntıları');
  });
});
