// #915 (#911 incelemesinden kalanlar): il listesi satırının "+ Ekle"si. KK1: ad + 30 m ile bağlı ikizin ✓'i sessiz kalmaz ·
// KK2: kalıcı çözülemeyen yerde "Bu yer bulunamadı.", Tekrar dene yok · KK3: hata yerin adıyla duyurulur · KK5 düştü: aday
// doğrulaması satırla aynı (puanlı) maskeyle · KK6: çözülemeyen satır oturumda not edilir · KK7: 8 sn zaman aşımı. Düzen #902 testiyle aynı
// (yerEkle902.test.tsx); kimlikler ve adlar uydurma (Google verisi yok).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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
  useLocalSearchParams: () => mockParametre,
  useGlobalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
let mockParametre: Record<string, string> = {};
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas }: { pinler: { id: string; tur: string; v40Bicim?: string; hapRozet?: string; hapMetin?: string }[]; onPinBas: (id: string) => void }) => {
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
// KK7: verilirse bu kimliklerin places-light isteği hiç dönmez.
let mockAsili: Set<string> | null = null;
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
            if (mockAsili && ids.some((id) => mockAsili!.has(id))) return new Promise(() => undefined);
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
  mockAsili = null;
  mockParametre = {};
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


const GOOGLE_502 = { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } };
const lightIstekleri = (id: string) => mockCagrilar.filter((c) => c.ad === 'places-light' && (c.govde.ids as string[]).includes(id));
const eylemEtiketleri = (n: number) => (satir(n).props.accessibilityActions as { label: string }[]).map((a) => a.label);

describe('#915 KK1: ad eşleşmeli ikizin ✓\'i', () => {
  it('dokununca satırın altında "Listende. Çıkarmak için Listendekiler\'e git."; kayıt silinmez; eylem ve ✓ etiketinde "çıkar" yok', async () => {
    // Gün bağlamında listedekiler önerilerde kalır (#964): il satırı 1 listedeki Google kaydına ad + 30 m ile bağlı.
    mockTablolar.days = [{ id: 'g1', trip_id: 't1', index: 1 }];
    mockParametre = { gun: '1', n: '1' };
    mockTablolar.places = [{ id: 'm1', trip_id: 't1', place_id: 'ChIJ-google-1', primary_type: 'park', lat: 40.6001, lng: 31.3001, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }];
    mockGoogle['ChIJ-google-1'] = { lat: 40.6001, lng: 31.3001, ad: 'Göl Kıyısı' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    const dugme = await screen.findByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' }));
    expect(within(satir(1)).getByText(t('kesfet.v18.eklendi'))).toBeTruthy();
    expect(eylemEtiketleri(1).some((e) => /çıkar/i.test(e))).toBe(false);
    expect(eylemEtiketleri(1)).toContain(t('ilOneri.eylemIkizListende'));
    expect(within(satir(1)).queryByText(t('kesfet.v24.ikizBilgi'))).toBeNull();
    fireEvent.press(dugme);
    expect(await within(satir(1)).findByText(t('kesfet.v24.ikizBilgi'))).toBeTruthy();
    expect(t('kesfet.v24.ikizBilgi')).toBe("Listende. Çıkarmak için Listendekiler'e git.");
    // Ekran okuyucu eylemi de aynı bilgiyi verir; çıkarma ya da ikinci ekleme yok.
    fireEvent(satir(1), 'accessibilityAction', { nativeEvent: { actionName: 'ekle' } });
    await new Promise((r) => setTimeout(r, 20));
    expect(mockSilinen).toHaveLength(0);
    expect(mockEklenen).toHaveLength(0);
    expect(within(satir(1)).getByText(t('kesfet.v18.eklendi'))).toBeTruthy();
  });
});

describe('#915 KK2 · KK3 · KK6: kalıcı çözülemeyen yer', () => {
  it('"Bu yer bulunamadı. Arama kutusundan ekleyebilirsin." Tekrar dene yok; yerin adıyla duyurulur; tekrar dokunuş Google\'a gitmez', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    try {
      // Google bulamadı: satırın kendi kimliği konumsuz döner, IDs Only'nin tek adayı ad doğrulamasından geçmez.
      mockKimlikler = ['ChIJ-baska'];
      mockGoogle['ChIJ-baska'] = { lat: 40.9, lng: 31.9, ad: 'Başka Yer' };
      ciz();
      await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
      fireEvent.press(ekleDugmesi('Yayla Yolu'));
      expect(await within(satir(2)).findByText('Bu yer bulunamadı. Arama kutusundan ekleyebilirsin.')).toBeTruthy();
      expect(within(satir(2)).queryByText(t('ekleme.tekrarDene'))).toBeNull();
      expect(eylemEtiketleri(2)).not.toContain(t('ekleme.tekrarDene'));
      // KK3: "{ad} eklenemedi." (nedeni satırın etiketinde).
      expect(duyur).toHaveBeenCalledWith('Yayla Yolu eklenemedi.');
      expect(satir(2).props.accessibilityLabel).toContain(t('kesfet.v24.satirBulunamadi'));
      expect(mockEklenen).toHaveLength(0);
      const once = mockCagrilar.length;
      expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
      expect(lightIstekleri('ChIJ-baska')).toHaveLength(1);
      // KK6: aynı satıra yeniden dokunuş: Details (places-light) da IDs Only da yeniden gitmez; metin yerinde.
      fireEvent.press(ekleDugmesi('Yayla Yolu'));
      await waitFor(() => expect(within(satir(2)).getByText(t('kesfet.v24.satirBulunamadi'))).toBeTruthy());
      await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
      expect(mockCagrilar.length).toBe(once);
    } finally {
      duyur.mockRestore();
    }
  });

  it('KK5 düştü: IDs Only adayı da satırla aynı puanlı maskeyle doğrulanır (yaygın yolda tek Enterprise)', async () => {
    mockLightHatasi = GOOGLE_502;
    mockLightHatali = new Set(['ChIJ-il-2']);
    mockKimlikler = ['ChIJ-yeni-2'];
    mockGoogle['ChIJ-yeni-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-yeni-2' })]));
    expect(lightIstekleri('ChIJ-yeni-2')).toHaveLength(1);
    expect(lightIstekleri('ChIJ-yeni-2')[0]?.govde).toEqual(expect.objectContaining({ ids: ['ChIJ-yeni-2'] }));
    expect(lightIstekleri('ChIJ-yeni-2')[0]?.govde.puansiz).toBeUndefined();
    expect(lightIstekleri('ChIJ-il-2')[0]?.govde.puansiz).toBeUndefined();
  });

  it('geçici Google hatası (502) bulunamadı sayılmaz: "Eklenemedi." + Tekrar dene; not edilmez, Tekrar dene yeniden ister', async () => {
    mockLightHatasi = GOOGLE_502;
    mockLightHatali = new Set(['ChIJ-il-2']);
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirHata'))).toBeTruthy();
    expect(within(satir(2)).queryByText(t('kesfet.v24.satirBulunamadi'))).toBeNull();
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(1);
    mockLightHatasi = null;
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    fireEvent.press(within(satir(2)).getByText(t('ekleme.tekrarDene')));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-2', lat: 40.7, lng: 31.5 })]));
    expect(lightIstekleri('ChIJ-il-2')).toHaveLength(2);
  });

  it('bağlantı hatası not edilmez: Tekrar dene yeniden ister ve ekler', async () => {
    mockLightHatasi = { name: 'FunctionsFetchError', message: 'Network request failed' };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirBaglanti'))).toBeTruthy();
    mockLightHatasi = null;
    mockGoogle['ChIJ-il-2'] = { lat: 40.7, lng: 31.5, ad: 'Yayla Yolu' };
    fireEvent.press(within(satir(2)).getByText(t('ekleme.tekrarDene')));
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-2' })]));
  });
});

describe('#915 KK7: çözme zinciri 8 sn\'yi geçerse', () => {
  it('çark durur; "Bağlantı yok." ve Tekrar dene', async () => {
    mockAsili = new Set(['ChIJ-il-2']);
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBe(true));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirBaglanti'), {}, { timeout: 10000 })).toBeTruthy();
    expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy();
    expect(within(satir(2)).getByText(t('ekleme.tekrarDene'))).toBeTruthy();
    expect(mockEklenen).toHaveLength(0);
  }, 20000);
});
