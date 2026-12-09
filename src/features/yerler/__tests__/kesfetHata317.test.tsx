// #317 KK5: Yer ekle (Keşfet) ekran testi — ekleme hatası, 429 ve çevrimdışı hali; hata her halde (panel açık) hata katmanında
// görünür (KK1). İyimser ekleme (KK3) ve `yer_eklendi` kaynağı (KK4) da sınanır. #835 KK10: il listesi olmayan şehir de v24
// düzeninde (satırın adı paneli açar; listedeki öneri pini tikli `o:` pini).
// Ekran gerçek kancalarıyla çizilir; harita (yerel modül), mekan paneli (places-full) ve öneri yükleyicisi taklit edilir.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { kesfetDurumunuAl, kesfetDurumunuSifirla } from '@/features/yerler/kesfetDurumu';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

import KesfetEkrani from '../../../app/seyahat/[id]/(sekmeler)/kesfet';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({
  useCevrimdisi: () => mockCevrimdisi,
  agHatasi: (e: unknown) => (e as { message?: string } | null)?.message === 'TypeError: Network request failed',
}));
let mockParametre: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametre,
  useGlobalSearchParams: () => ({}),
  // #536 inceleme 4: gün bağlamı blur'da temizlenir; testte odak olayı yok.
  useFocusEffect: () => undefined,
}));

// Harita: pinler dokunulabilir satırlar (kimlik + tür).
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas }: { pinler: { id: string; tur: string; v40Bicim?: string; hapRozet?: string }[]; onPinBas: (id: string) => void }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.v40Bicim === 'listende' ? 'listende' : (p.hapRozet ?? '')}`}</Text>
          </Pressable>
        ))}
      </View>
    ),
  };
});
// Mekan paneli: yalnız CTA (ekle / çıkar) ve meşgul hali.
jest.mock('@/components/mekan/MekanPaneli', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MekanPaneli: ({ icinde, mesgul, onCta, onKapat }: { icinde: boolean; mesgul: boolean; onCta: () => void; onKapat: () => void }) => (
      <>
        <Pressable testID="panel-cta" onPress={onCta} accessibilityState={{ busy: mesgul }}>
          <Text>{icinde ? 'cikar' : 'ekle'}</Text>
        </Pressable>
        <Pressable testID="panel-kapat" onPress={onKapat}>
          <Text>kapat</Text>
        </Pressable>
      </>
    ),
  };
});

// Arama: öneri listesi ve seçim (places-full) taklit edilir; seçim hatası testte ayarlanır.
let mockAramaSonuclari: { place_id: string; ana: string; ikincil: string }[] = [];
let mockSecimHatasi: unknown = null;
jest.mock('@/features/yerler/api', () => {
  const gercek = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  return {
    ...gercek,
    useOneriler: () => ({ data: mockAramaSonuclari, isFetching: false, isError: false, error: null }),
    aramaSecimi: async () => {
      throw mockSecimHatasi ?? new Error('seçim beklenmiyordu');
    },
  };
});
const ONERI: HafifYer = { place_id: 'ChIJ-oneri-1', ad: 'Eti Arkeoloji Müzesi', lat: 39.78, lng: 30.48, primary_type: 'museum', tz: null, puan: 4.6, puan_sayisi: 900, acik: null, ulke_kodu: 'TR' };
let mockYakin = { hata: false, sinir: false };
// Liste kimliği sabit (ekran liste değişince çekmece durumunu sıfırlar).
const mockYerler = [ONERI];
const mockArananlar: never[] = [];
jest.mock('@/features/yerler/kesfetYukleme', () => ({
  useKesfetOnerileri: () => ({
    yerler: mockYerler,
    yukleniyor: false,
    hata: mockYakin.hata,
    sinir: mockYakin.sinir,
    sehirAlani: null,
    arananlar: mockArananlar,
    genisAlan: null,
    alanAraniyor: false,
    alandaAra: () => undefined,
  }),
  kesfetSayaci: { istek: 0, hata: 0 },
}));

// Supabase: tablolar fikstürden; `places` eklemesi bekletilebilir / hata verebilir; `olaylar` eklemesi kaydedilir.
const mockTablolar: Record<string, unknown[]> = {};
const mockEkleme: { hata: unknown; bekle: Promise<void> | null } = { hata: null, bekle: null };
const mockOlaylar: unknown[] = [];
jest.mock('@/lib/supabase', () => {
  const zincir = (tablo: string): unknown =>
    new Proxy(
      {},
      {
        get(_h, ad) {
          if (ad === 'then') return (coz: (v: unknown) => unknown) => Promise.resolve({ data: mockTablolar[tablo] ?? [], error: null }).then(coz);
          if (ad === 'single' || ad === 'maybeSingle')
            return () => ({ then: (coz: (v: unknown) => unknown) => Promise.resolve({ data: (mockTablolar[tablo] ?? [])[0] ?? null, error: null }).then(coz) });
          if (ad === 'insert')
            return async (satir: unknown) => {
              if (tablo === 'olaylar') {
                mockOlaylar.push(satir);
                return { error: null };
              }
              if (mockEkleme.bekle) await mockEkleme.bekle;
              return { error: mockEkleme.hata };
            };
          return () => zincir(tablo);
        },
      },
    );
  return {
    supabase: {
      from: (tablo: string) => zincir(tablo),
      rpc: async () => ({ data: [], error: null }),
      functions: { invoke: async () => ({ data: null, error: { message: 'Google isteği beklenmiyordu' } }) },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});

function fikstur() {
  Object.assign(mockTablolar, {
    trips: [{ id: 't1', name: 'Eskişehir Gezisi', city_label: 'Eskişehir', country_code: 'TR', lat: 39.7767, lng: 30.5206, tz: 'Europe/Istanbul', start_date: null, end_date: null, invite_token: 'd' }],
    stays: [],
    places: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    sehirler: [],
  });
}

// Gerçek ağ isteği yok (açık soket jest'i kapatmaz).
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  for (const k of Object.keys(mockTablolar)) delete mockTablolar[k];
  fikstur();
  mockEkleme.hata = null;
  mockEkleme.bekle = null;
  mockOlaylar.length = 0;
  mockCevrimdisi = false;
  mockYakin = { hata: false, sinir: false };
  mockParametre = {};
  mockAramaSonuclari = [];
  mockSecimHatasi = null;
  kesfetDurumunuSifirla();
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    // Yolda kalan (yeniden denenen) sorgular durdurulur; yoksa bitince 24 sa'lik gc zamanlayıcısı jest'i açık tutar.
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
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
  return { ...r, qc };
}

const hataKatmani = async () => within(await screen.findByTestId('harita-hata'));
// #835 KK10 → #964: satırın "ayrıntıları aç" eylemi mekan panelini açar; öneri pininin rozeti bu ekranda eklenince "tik", değilse boş.
const paneliAc = async (id: string) => fireEvent(await screen.findByTestId(`satir-${id}`), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
const pinRozeti = (id: string) => within(screen.getByTestId(`pin-o:${id}`)).getByText(/:/).props.children as string;

describe('#317 Yer ekle: hatalar ve iyimser ekleme', () => {
  it('KK3 + KK1: ekleme iyimser — pin hemen tik alır; hata olunca geri döner, hata panel açıkken görünür', async () => {
    let birak!: () => void;
    mockEkleme.bekle = new Promise((c) => (birak = c));
    mockEkleme.hata = { code: '42501', message: 'izin yok' };
    ciz();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-cta'));
    // Sunucu cevabı gelmeden pin listede (tikli) ve panel "çıkar" halinde, meşgul.
    await waitFor(() => expect(pinRozeti(ONERI.place_id)).toMatch(/:listende$/));
    expect(screen.getByTestId('panel-cta').props.accessibilityState.busy).toBe(true);
    await act(async () => birak());
    // Hata: pin öneriye (#964: tiksiz kategori pini) döner, hata katmanı panel açıkken de görünür.
    await waitFor(() => expect(pinRozeti(ONERI.place_id)).toBe('v40:'));
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
    expect((await hataKatmani()).getByText(t('kesfet.ekleHata'))).toBeTruthy();
    expect(screen.getByTestId('panel-cta')).toBeTruthy();
    expect(mockOlaylar).toHaveLength(0);
  });

  it('KK4: başarılı eklemede yer_eklendi, kaynak = öneri (satırdan açılan panel)', async () => {
    ciz();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-cta'));
    await waitFor(() => expect(mockOlaylar).toHaveLength(1));
    expect(mockOlaylar[0]).toMatchObject({ tur: 'yer_eklendi', hedef_id: null, meta: { seyahat: 't1', place_id: ONERI.place_id, kaynak: 'oneri' } });
    expect(screen.queryByTestId('harita-hata')).toBeNull();
  });

  it('KK2: ekran yeniden kurulunca aramadan seçilen yerin pini geri gelir', async () => {
    const aranan: HafifYer = { ...ONERI, place_id: 'ChIJ-arama-1', ad: 'Yılmaz Büyükerşen Balmumu Heykeller Müzesi' };
    const d = kesfetDurumunuAl('t1');
    d.aramaSonucu = aranan;
    d.secim = { place_id: aranan.place_id, kaynak: 'arama' };
    ciz();
    expect(await screen.findByTestId(`pin-o:${aranan.place_id}`)).toBeTruthy();
  });

  it('#964 KK6: listedeki (önerilerde gizli) bir yer aranırsa tikli kategori pini çizilir ve seçili; arama sonucu da v37 pini', async () => {
    mockTablolar.places = [{ id: 'm1', trip_id: 't1', place_id: ONERI.place_id, primary_type: ONERI.primary_type, lat: ONERI.lat, lng: ONERI.lng, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }];
    const d = kesfetDurumunuAl('t1');
    d.aramaSonucu = ONERI;
    d.secim = { place_id: ONERI.place_id, kaynak: 'arama' };
    ciz();
    await waitFor(() => expect(pinRozeti(ONERI.place_id)).toBe('v40:listende'));
    expect(screen.queryByTestId(`satir-${ONERI.place_id}`)).toBeNull();
  });

  it('KK1: 429 (günlük sınır) çekmece tam halde de hata katmanında görünür', async () => {
    mockYakin = { hata: true, sinir: true };
    mockParametre = { cekmece: 'rehber' };
    ciz();
    expect(await (await hataKatmani()).findByText(t('yerler.gunlukSinir'))).toBeTruthy();
  });

  it('KK1: çevrimdışında tek uyarı "Bağlantı yok" (öneri hatası onun yerine)', async () => {
    mockCevrimdisi = true;
    mockYakin = { hata: true, sinir: false };
    ciz();
    expect(await (await hataKatmani()).findByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeTruthy();
    expect(screen.queryByText(t('kesfet.oneriHata'))).toBeNull();
  });

  it('KK1: eklemede ağ hatası "Bağlantı yok" der', async () => {
    mockEkleme.hata = { message: 'TypeError: Network request failed', code: '' };
    ciz();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-cta'));
    expect(await (await hataKatmani()).findByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeTruthy();
  });
});

describe('#317 inceleme: hata kutusu takılmaları', () => {
  it('1: ekleme hatası panel kapanınca kalkar', async () => {
    mockEkleme.hata = { code: '42501', message: 'izin yok' };
    ciz();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-cta'));
    expect(await (await hataKatmani()).findByText(t('kesfet.ekleHata'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('panel-kapat'));
    await waitFor(() => expect(screen.queryByTestId('harita-hata')).toBeNull());
  });

  it('1: 429 panel kapanınca kalkar', async () => {
    mockYakin = { hata: true, sinir: true };
    ciz();
    expect(await (await hataKatmani()).findByText(t('yerler.gunlukSinir'))).toBeTruthy();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-kapat'));
    await waitFor(() => expect(screen.queryByTestId('harita-hata')).toBeNull());
  });

  it('1: "Bağlantı yok" panel kapanınca kalmaz, yalnız bağlantı dönünce kalkar', async () => {
    mockCevrimdisi = true;
    const r = ciz();
    await paneliAc(ONERI.place_id);
    fireEvent.press(await screen.findByTestId('panel-kapat'));
    expect((await hataKatmani()).getByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeTruthy();
    mockCevrimdisi = false;
    r.rerender(<KesfetEkrani />);
    await waitFor(() => expect(screen.queryByTestId('harita-hata')).toBeNull());
  });

  it('2: arama sonuçları açıkken hata katmanı gizlenir, 429 sonuç listesinin altına iner', async () => {
    mockYakin = { hata: true, sinir: true };
    ciz();
    await hataKatmani();
    fireEvent.changeText(screen.getByLabelText(t('kesfet.ara')), 'Odun');
    await waitFor(() => expect(screen.queryByTestId('harita-hata')).toBeNull());
    expect(within(await screen.findByTestId('sonuc-alti-hata')).getByText(t('yerler.gunlukSinir'))).toBeTruthy();
  });

  it('inceleme 2 (KK1): arama sonucu seçimi başarısız olunca hata sonuç listesinin altında görünür', async () => {
    mockAramaSonuclari = [{ place_id: 'ChIJ-arama-1', ana: 'Odunpazarı Modern Müze', ikincil: 'Eskişehir' }];
    mockSecimHatasi = new Error('places-full 500');
    ciz();
    fireEvent.changeText(await screen.findByLabelText(t('kesfet.ara')), 'Odun');
    fireEvent.press(await screen.findByText('Odunpazarı Modern Müze'));
    const alt = await screen.findByTestId('sonuc-alti-hata');
    expect(within(alt).getByText(t('kesfet.secimHata'))).toBeTruthy();
    expect(screen.queryByTestId('harita-hata')).toBeNull();
  });

  it('inceleme 2 (KK1): seçim hatası görünürken 5 sn işler, sonra kalkar', async () => {
    mockAramaSonuclari = [{ place_id: 'ChIJ-arama-1', ana: 'Odunpazarı Modern Müze', ikincil: 'Eskişehir' }];
    mockSecimHatasi = new Error('places-full 500');
    ciz();
    fireEvent.changeText(await screen.findByLabelText(t('kesfet.ara')), 'Odun');
    fireEvent.press(await screen.findByText('Odunpazarı Modern Müze'));
    expect(within(await screen.findByTestId('sonuc-alti-hata')).getByText(t('kesfet.secimHata'))).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('sonuc-alti-hata')).toBeNull(), { timeout: 7000 });
  }, 10000);

  it('2: arama açıkken "Bağlantı yok" sonuç listesinin altında', async () => {
    mockCevrimdisi = true;
    ciz();
    await hataKatmani();
    fireEvent.changeText(screen.getByLabelText(t('kesfet.ara')), 'Odun');
    const alt = await screen.findByTestId('sonuc-alti-hata');
    expect(within(alt).getByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeTruthy();
    expect(screen.queryByTestId('harita-hata')).toBeNull();
  });

  it('3: iOS ekran okuyucusuna kutu göründüğünde duyurulur', async () => {
    const eskiOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    try {
      mockYakin = { hata: true, sinir: true };
      ciz();
      await hataKatmani();
      await waitFor(() => expect(duyur).toHaveBeenCalledWith(t('yerler.gunlukSinir')));
      // Kutu sonuç listesinin altına geçince (yeniden kurulum) duyuru tekrar edilmez.
      fireEvent.changeText(screen.getByLabelText(t('kesfet.ara')), 'Odun');
      await screen.findByTestId('sonuc-alti-hata');
      expect(duyur.mock.calls.filter(([m]) => m === t('yerler.gunlukSinir'))).toHaveLength(1);
    } finally {
      duyur.mockRestore();
      Object.defineProperty(Platform, 'OS', { value: eskiOS, configurable: true });
    }
  });

  it('4: hata katmanı harita ve listenin üstünde (v24: zIndex ve elevation aynı, 0\'dan büyük)', async () => {
    mockYakin = { hata: true, sinir: true };
    ciz();
    await hataKatmani();
    const stil = StyleSheet.flatten(screen.getByTestId('harita-hata').props.style);
    expect(stil.zIndex).toBeGreaterThan(0);
    expect(stil.elevation).toBe(stil.zIndex);
  });
});

