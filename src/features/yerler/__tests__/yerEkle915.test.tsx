// #915 (#911 incelemesinden kalanlar): il listesi satırının "+ Ekle"si. KK1: ad + 30 m ile bağlı ikizin ✓'i sessiz kalmaz ·
// KK2: kalıcı çözülemeyen yerde "Bu yer bulunamadı.", Tekrar dene yok · KK3: hata yerin adıyla duyurulur · KK5 düştü: aday
// doğrulaması satırla aynı (puanlı) maskeyle · KK6: çözülemeyen satır oturumda not edilir · KK7: 8 sn zaman aşımı. #1379: Google
// 404'ü (places-light'ın kendi ayırma kuralıyla) kalıcı bulunamadı, 5xx geçici. Düzen #902 testiyle aynı
// (yerEkle902.test.tsx); kimlikler ve adlar uydurma (Google verisi yok).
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
// #1376 KK4: verilirse IDs Only cevabı bu kapı açılana kadar bekler.
let mockKimlikKapi: { bekle: Promise<void>; ac: () => void } | null = null;
// #1379: verilirse places-light sunucunun kendi ayırma kuralından geçer (`topluOkuAyir` + `googleBulunamadi`): kimlik → Google
// durumu (404 ya da 5xx); listede olmayan 200. Sunucu fırlatırsa (5xx) bütün istek 502.
let mockGoogleDurumu: Record<string, number> | null = null;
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
            const kayit = (id: string) => ({ place_id: id, ad: mockGoogle[id]?.ad ?? '', lat: mockGoogle[id]?.lat ?? 0, lng: mockGoogle[id]?.lng ?? 0, primary_type: 'park', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' });
            if (mockGoogleDurumu) {
              const durumlar = mockGoogleDurumu;
              const { topluOkuAyir } = jest.requireActual<typeof import('../../../../supabase/functions/_shared/oturum')>('../../../../supabase/functions/_shared/oturum');
              // Deno modülü: tip elle (uygulama tsc'si supabase/'u görmez; diğer testlerdeki `GoogleModulu` gibi).
              const { GoogleHatasi, googleBulunamadi } = jest.requireActual<{
                GoogleHatasi: new (durum: number, mesaj: string, googleDurumu?: string) => Error;
                googleBulunamadi: (e: unknown) => boolean;
              }>(
                '../../../../supabase/functions/_shared/google',
              );
              try {
                const cevap = await topluOkuAyir(
                  [...new Set(ids)],
                  undefined,
                  async (id) => {
                    // #1390 KK1: Google'ın bilinmeyen kimlik cevabı 404 + gövdede NOT_FOUND.
                    if (durumlar[id]) throw new GoogleHatasi(durumlar[id], '', durumlar[id] === 404 ? 'NOT_FOUND' : undefined);
                    return kayit(id);
                  },
                  googleBulunamadi,
                );
                return { data: cevap, error: null };
              } catch {
                return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { status: 502 } } };
              }
            }
            return { data: { yerler: ids.map(kayit) }, error: null };
          }
          if (ad === 'places-autocomplete' && body.kimlik === true) {
            if (mockKimlikKapi) await mockKimlikKapi.bekle;
            return { data: { idler: mockKimlikler }, error: null };
          }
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
  mockKimlikKapi?.ac();
  mockKimlikKapi = null;
  mockGoogleDurumu = null;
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
  it('dokununca satırın altında bilgi (gün bağlamında "Listende. Güne eklemek için Listem\'e git."); kayıt silinmez; eylem ve ✓ etiketinde "çıkar" yok', async () => {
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
    // #1376 KK2: bir şey yapmayan "Listende" eylemi yok (✓ etiketi bilgiyi verir).
    expect((satir(1).props.accessibilityActions as { name: string }[]).map((a) => a.name)).toEqual(['ac']);
    expect(within(satir(1)).queryByText(t('kesfet.v24.ikizBilgiGun'))).toBeNull();
    fireEvent.press(dugme);
    // #1376 KK3: gün bağlamında bilgi güne eklemeyi söyler.
    expect(await within(satir(1)).findByText(t('kesfet.v24.ikizBilgiGun'))).toBeTruthy();
    // #1385 KK1: "Listendekiler" adlı bir yer yok (#964); Listem'den güne eklenir (#1339).
    expect(t('kesfet.v24.ikizBilgiGun')).toBe("Listende. Güne eklemek için Listem'e git.");
    expect(within(satir(1)).queryByText(t('kesfet.v24.ikizBilgi'))).toBeNull();
    // Çıkarma ya da ikinci ekleme yok.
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

describe('#1379 KK1 · KK2: Google kimliği tanımıyor (404)', () => {
  it('404 kalıcı bulunamadı: "Bu yer bulunamadı.", Tekrar dene yok; KK6 notu (tekrar dokunuş Google\'a gitmez)', async () => {
    // Satır 2'nin kimliği bayat: Google 404 (NOT_FOUND). IDs Only aday döndürmez.
    mockGoogleDurumu = { 'ChIJ-il-2': 404 };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText('Bu yer bulunamadı. Arama kutusundan ekleyebilirsin.')).toBeTruthy();
    expect(within(satir(2)).queryByText(t('kesfet.v24.satirHata'))).toBeNull();
    expect(within(satir(2)).queryByText(t('ekleme.tekrarDene'))).toBeNull();
    expect(eylemEtiketleri(2)).not.toContain(t('ekleme.tekrarDene'));
    expect(mockEklenen).toHaveLength(0);
    const once = mockCagrilar.length;
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    await waitFor(() => expect(within(satir(2)).getByText(t('kesfet.v24.satirBulunamadi'))).toBeTruthy());
    await waitFor(() => expect(ekleDugmesi('Yayla Yolu').props.accessibilityState?.busy).toBeFalsy());
    expect(mockCagrilar.length).toBe(once);
  });

  it('404 alan kimlik aynı istekteki diğer kimlikleri düşürmez (önbellek: biri yok, öteki var)', async () => {
    mockGoogleDurumu = { 'ChIJ-bayat': 404 };
    mockGoogle['ChIJ-saglam'] = { lat: 40.7, lng: 31.5, ad: 'Sağlam Yer' };
    const r = await hafifOnbellek.getirHepsi(['ChIJ-bayat', 'ChIJ-saglam']);
    expect(Object.keys(r)).toEqual(['ChIJ-saglam']);
    expect(r['ChIJ-saglam']).toEqual(expect.objectContaining({ place_id: 'ChIJ-saglam', lat: 40.7, lng: 31.5 }));
    const istekler = mockCagrilar.filter((c) => c.ad === 'places-light');
    expect(istekler).toHaveLength(1);
    expect(istekler[0]?.govde.ids).toEqual(['ChIJ-bayat', 'ChIJ-saglam']);
  });

  it('5xx bulunamadı sayılmaz: bütün istek 502 → "Eklenemedi." + Tekrar dene', async () => {
    mockGoogleDurumu = { 'ChIJ-il-2': 503 };
    ciz();
    await screen.findByTestId('satir-ChIJ-il-2', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Yayla Yolu'));
    expect(await within(satir(2)).findByText(t('kesfet.v24.satirHata'))).toBeTruthy();
    expect(within(satir(2)).queryByText(t('kesfet.v24.satirBulunamadi'))).toBeNull();
    expect(within(satir(2)).getByText(t('ekleme.tekrarDene'))).toBeTruthy();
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

// #1376 (#1368 · #1371 · #1372 küçükleri).
const ikizKur = () => {
  mockTablolar.places = [{ id: 'm1', trip_id: 't1', place_id: 'ChIJ-google-1', primary_type: 'park', lat: 40.6001, lng: 31.3001, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }];
  mockGoogle['ChIJ-google-1'] = { lat: 40.6001, lng: 31.3001, ad: 'Göl Kıyısı' };
};
const kimlikIstekleri = () => mockCagrilar.filter((c) => c.ad === 'places-autocomplete' && c.govde.kimlik === true);

describe('#1376 KK1: ikiz satırın bilgisi', () => {
  it('aynı ✓\'e her dokunuşta yeniden duyurulur; başka satıra dokununca önceki satırın bilgisi kalkar', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    try {
      mockTablolar.days = [{ id: 'g1', trip_id: 't1', index: 1 }];
      mockParametre = { gun: '1', n: '1' };
      ikizKur();
      ciz();
      await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
      const dugme = await screen.findByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' }));
      const bilgi = t('kesfet.v24.ikizBilgiGun');
      const duyurulan = () => duyur.mock.calls.filter((c) => c[0] === bilgi).length;
      fireEvent.press(dugme);
      await within(satir(1)).findByText(bilgi);
      await waitFor(() => expect(duyurulan()).toBe(1));
      fireEvent.press(screen.getByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' })));
      await waitFor(() => expect(duyurulan()).toBe(2));
      fireEvent.press(screen.getByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' })));
      await waitFor(() => expect(duyurulan()).toBe(3));
      // Başka satırın + Ekle'si: ikizin bilgisi kalkar.
      fireEvent(satir(3), 'accessibilityAction', { nativeEvent: { actionName: 'ekle' } });
      await waitFor(() => expect(within(satir(1)).queryByText(bilgi)).toBeNull());
      await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-il-3' })]));
      fireEvent.press(screen.getByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' })));
      await within(satir(1)).findByText(bilgi);
      // Başka satır (adına dokunuş, konumlu satır: panel açılır): ikizin bilgisi kalkar.
      fireEvent(satir(3), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
      await waitFor(() => expect(within(satir(1)).queryByText(bilgi)).toBeNull());
      expect(mockSilinen).toHaveLength(0);
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1385 KK2: satırın gövdesine dokunuş', () => {
  it('başka satırın gövdesine dokunup kartı açmak ikizin bilgisini kaldırır; ikizin kendi gövdesi kaldırmaz', async () => {
    mockTablolar.days = [{ id: 'g1', trip_id: 't1', index: 1 }];
    mockParametre = { gun: '1', n: '1' };
    ikizKur();
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    const bilgi = t('kesfet.v24.ikizBilgiGun');
    fireEvent.press(await screen.findByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' })));
    await within(satir(1)).findByText(bilgi);
    // Aynı satırın gövdesi (kart açılır, kapatılır): bilgi kalır (ad ve + Ekle'deki kural: yalnız başka satır kaldırır).
    fireEvent.press(satir(1));
    fireEvent.press(await screen.findByTestId('v33-kart-kapat'));
    expect(await within(await screen.findByTestId('satir-ChIJ-il-1')).findByText(bilgi)).toBeTruthy();
    // Başka satırın gövdesi (kart açılır): kart kapanıp liste dönünce ikizin bilgisi yok.
    fireEvent.press(satir(3));
    fireEvent.press(await screen.findByTestId('v33-kart-kapat'));
    await screen.findByTestId('satir-ChIJ-il-1');
    await waitFor(() => expect(within(satir(1)).queryByText(bilgi)).toBeNull());
    expect(mockSilinen).toHaveLength(0);
    expect(mockEklenen).toHaveLength(0);
  });
});

describe('#1376 KK3: gün bağlamı dışında ikizin bilgisi', () => {
  it('"Listende. Çıkarmak için Listem\'e git." kalır (#1385 KK1)', async () => {
    ciz();
    await screen.findByTestId('satir-ChIJ-il-1', {}, { timeout: 8000 });
    // Satır listede değilken görüldü (#964 KK4: önerilerde kalır); sonra aynı yer başka yoldan listeye girdi (ad + 30 m ikiz).
    ikizKur();
    const { qc } = acik[acik.length - 1]!;
    await act(() => qc.invalidateQueries());
    const dugme = await screen.findByLabelText(t('ilOneri.ikizListende', { ad: 'Göl Kıyısı' }), {}, { timeout: 8000 });
    fireEvent.press(dugme);
    expect(await within(satir(1)).findByText("Listende. Çıkarmak için Listem'e git.")).toBeTruthy();
    expect(within(satir(1)).queryByText(t('kesfet.v24.ikizBilgiGun'))).toBeNull();
  });
});

describe('#1376 KK4: zaman aşımından sonra Tekrar dene', () => {
  it('süren zincir varken yeni zincir başlamaz (IDs Only bir kez); sürenin sonucu eklenir', async () => {
    // Satırın kendi kimliği konumsuz döner; IDs Only cevabı kapıda bekler (zincir 8 sn'yi geçer ama sürer).
    let ac = () => undefined as void;
    mockKimlikKapi = { bekle: new Promise<void>((r) => (ac = r)), ac: () => ac() };
    // Ayrı satır: #915 KK7 testinin hiç dönmeyen places-light isteği (ChIJ-il-2) önbellekte uçuşta kalır.
    mockTablolar.il_oneriler = [...IL_LISTESI, il(4, 'Orman Yolu', null)];
    ciz();
    await screen.findByTestId('satir-ChIJ-il-4', {}, { timeout: 8000 });
    fireEvent.press(ekleDugmesi('Orman Yolu'));
    await waitFor(() => expect(kimlikIstekleri()).toHaveLength(1));
    expect(await within(satir(4)).findByText(t('kesfet.v24.satirBaglanti'), {}, { timeout: 10000 })).toBeTruthy();
    const light = mockCagrilar.filter((c) => c.ad === 'places-light').length;
    fireEvent.press(within(satir(4)).getByText(t('ekleme.tekrarDene')));
    await waitFor(() => expect(ekleDugmesi('Orman Yolu').props.accessibilityState?.busy).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(kimlikIstekleri()).toHaveLength(1);
    // Süren zincir şimdi biter: sonucu kullanılır.
    mockKimlikler = ['ChIJ-yeni-4'];
    mockGoogle['ChIJ-yeni-4'] = { lat: 40.7, lng: 31.5, ad: 'Orman Yolu' };
    mockKimlikKapi.ac();
    await waitFor(() => expect(mockEklenen).toEqual([expect.objectContaining({ place_id: 'ChIJ-yeni-4' })]));
    expect(kimlikIstekleri()).toHaveLength(1);
    // Zincirin kalanı (adayın konumu) bir kez; ikinci zincirin istekleri yok.
    expect(mockCagrilar.filter((c) => c.ad === 'places-light').length).toBe(light + 1);
  }, 25000);
});
