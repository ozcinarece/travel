// #401 KK6 (`Ekran07cIlOnerileri` C): ilin yayında listesi olan şehirde Yer ekle — çekmece başlığı "{il}'de gezilecek
// yerler", hızlı çipler ve filtre düğmesi yerine altı çizili kategori sekmeleri, satırlar il listesinden (`sira`), haritadaki
// öneriler il listesinin seçili sekmesi; açılışta Google şehir listesi istenmez. Liste yoksa ekran bugünkü gibi.
// Düzen #387 testiyle aynı (kesfetGeriAl387.test.tsx).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, FlatList, Platform, StyleSheet } from 'react-native';

import { YUZEN_KART_ALT, YUZEN_KART_YUKSEKLIK } from '@/components/kesfet/YuzenKart';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { kesfetDurumunuSifirla } from '@/features/yerler/kesfetDurumu';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';
import { gunRengi } from '@/theme';

import KesfetEkrani from '../../../app/seyahat/[id]/(sekmeler)/kesfet';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
// #776 inceleme 6: ekran okuyucu odağı istekleri (test ağacında yerel tutamak yok); hangi görünüm için çağrıldığı kaydedilir.
const mockErisimOdagi = jest.fn((_g: unknown) => undefined);
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: (g: unknown) => mockErisimOdagi(g) }));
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
    // #758: pinin türü, hap rozeti, numarası ve metni (`tur:rozet:etiket:metin`); sığdırma isteğinin nokta sayısı.
    // #758 Parça 2: pinin arkadaş avatarı (`arkadas-<id>`: baş harf ya da "gizli"), opaklık; boşluğa dokunma ve kaydırma.
    Harita: ({
      pinler,
      onPinBas,
      onHaritaBas,
      onKaydir,
      onBolgeDegisti,
      sigdir,
      odak,
      seciliId,
    }: {
      pinler: { id: string; tur: string; hapRozet?: string; etiket?: string; hapMetin?: string; arkadas?: { harf: string | null }; opaklik?: number }[];
      onPinBas: (id: string) => void;
      onHaritaBas?: () => void;
      onKaydir?: () => void;
      onBolgeDegisti?: (b: unknown) => void;
      sigdir?: { noktalar: unknown[] };
      odak?: { konum: { lat: number }; delta?: { lat: number; lng: number } };
      seciliId?: string | null;
    }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.hapRozet ?? ''}:${p.etiket ?? ''}:${p.hapMetin ?? ''}`}</Text>
            {p.arkadas ? <Text testID={`arkadas-${p.id}`}>{p.arkadas.harf ?? 'gizli'}</Text> : null}
            {p.opaklik !== undefined ? <Text testID={`opaklik-${p.id}`}>{String(p.opaklik)}</Text> : null}
          </Pressable>
        ))}
        <Pressable testID="harita-bosluk" onPress={() => onHaritaBas?.()} />
        {onKaydir ? <Pressable testID="harita-kaydir" onPress={onKaydir} /> : null}
        {sigdir ? <Text testID="sigdir">{String(sigdir.noktalar.length)}</Text> : null}
        {odak ? <Text testID="odak">{String(odak.konum.lat)}</Text> : null}
        {odak?.delta ? <Text testID="odak-delta">{`${odak.delta.lat},${odak.delta.lng}`}</Text> : null}
        {/* #776 KK1: haritanın bildirdiği görünür bölge (Listendekiler ✕ buna döner). */}
        <Pressable testID="harita-bolge" onPress={() => onBolgeDegisti?.({ merkez: { lat: 39.775, lng: 30.5 }, yaricapM: 3000, latDelta: 0.05, lngDelta: 0.08, zoom: 13.5 })} />
        {seciliId ? <Text testID="secili">{seciliId}</Text> : null}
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
const mockFotoCagri = jest.fn((_ids: string[]) => undefined);
const mockIlFotoCagri = jest.fn((_ids: readonly string[]) => undefined);
// "Yakındaki diğer yerler": Google yakın araması taklit edilir (açılınca bir sonuç).
const mockGoogleYer = { place_id: 'ChIJ-google-1', ad: 'Kent Park', lat: 39.79, lng: 30.5, primary_type: 'park', tz: null, puan: 4.4, puan_sayisi: 120, acik: null, ulke_kodu: 'TR', foto_uri: null };
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useGoogleListesi: (_a: string, _c: string, _m: unknown, etkin: boolean) => ({ data: etkin ? [mockGoogleYer] : undefined, isPending: !etkin, isError: false, isFetching: false, refetch: () => undefined }),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  // #776 inceleme 3: Listendekiler gövdesinin fotoğraf isteği kaydedilir.
  useIlFotolari: (ids: readonly string[]) => (mockIlFotoCagri(ids), { data: {} }),
}));
// İl listesi sorgusu bekletilebilir (yüklenirken eski Keşfet parçaları görünmemeli).
let mockIlBekle: Promise<void> | null = null;
jest.mock('@/features/yerler/api', () => {
  const gercek = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  return {
    ...gercek,
    useOneriler: () => ({ data: mockAramaSonuclari, isFetching: false, isError: false, error: null }),
    // #401: il listesinde çekmecenin Google fotoğraf isteği (`useYerFotolari`) boş kalmalı.
    useYerFotolari: (ids: string[]) => (mockFotoCagri(ids), { data: undefined }),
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
const mockYakinCagri = jest.fn((..._a: unknown[]) => undefined);
// #758 KK11 · #776 KK2–KK3: "Yakınında" çip dokunuşu kaydedilir; seçim, yolda, sonuç sayısı ve hata testte verilir.
const mockYakinindaDegistir = jest.fn((..._a: unknown[]) => undefined);
let mockYakinindaYerleri: HafifYer[] = [];
let mockYakinindaSecili = new Set<string>();
let mockYakinindaYolda = new Set<string>();
let mockYakinindaSayilari = new Map<string, number>();
let mockYakinindaHata: { anahtar: string; sinir: boolean } | null = null;
jest.mock('@/features/yerler/kesfetYukleme', () => ({
  useKesfetOnerileri: (...a: unknown[]) => (mockYakinCagri(...a), {
    yerler: mockYerler,
    yukleniyor: false,
    hata: mockYakin.hata,
    sinir: mockYakin.sinir,
    sehirAlani: null,
    arananlar: mockArananlar,
    genisAlan: null,
    alanAraniyor: false,
    alandaAra: () => undefined,
    yakinindaYerleri: mockYakinindaYerleri,
    yakinindaSecili: mockYakinindaSecili,
    yakinindaYolda: mockYakinindaYolda,
    yakinindaSayilari: mockYakinindaSayilari,
    yakinindaDegistir: mockYakinindaDegistir,
    yakinindaHata: mockYakinindaHata,
  }),
  kesfetSayaci: { istek: 0, hata: 0 },
}));

// Supabase: tablolar fikstürden; `places` eklemesi bekletilebilir / hata verebilir; `olaylar` eklemesi kaydedilir.
const mockTablolar: Record<string, unknown[]> = {};
const mockEkleme: { hata: unknown; bekle: Promise<void> | null } = { hata: null, bekle: null };
const mockOlaylar: unknown[] = [];
const mockSilinen: { tablo: string; id: unknown }[] = [];
jest.mock('@/lib/supabase', () => {
  const zincir = (tablo: string): unknown =>
    new Proxy(
      {},
      {
        get(_h, ad) {
          if (ad === 'then')
            return (coz: (v: unknown) => unknown) =>
              (tablo === 'il_oneriler' && mockIlBekle ? mockIlBekle : Promise.resolve()).then(() => coz({ data: mockTablolar[tablo] ?? [], error: null }));
          if (ad === 'single' || ad === 'maybeSingle')
            return () => ({ then: (coz: (v: unknown) => unknown) => Promise.resolve({ data: (mockTablolar[tablo] ?? [])[0] ?? null, error: null }).then(coz) });
          if (ad === 'delete')
            return () => ({
              eq: (_k: string, v: unknown) => {
                mockSilinen.push({ tablo, id: v });
                return Promise.resolve({ error: null });
              },
            });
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
    places: [{ id: 'm1', trip_id: 't1', place_id: ONERI.place_id, primary_type: 'museum', lat: ONERI.lat, lng: ONERI.lng, default_minutes: 60, added_by: 'ben', created_at: '2026-10-01T00:00:00Z' }],
    days: [{ id: 'g1', trip_id: 't1', index: 1 }],
    stops: [{ id: 'd1', trip_id: 't1', day_id: 'g1', place_ref: 'm1', order_key: 'a', skipped: false }],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    sehirler: [],
  });
}

// Gerçek ağ isteği yok (açık soket jest'i kapatmaz).
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  mockYakinCagri.mockClear();
  mockYakinindaDegistir.mockClear();
  mockYakinindaYerleri = [];
  mockYakinindaSecili = new Set();
  mockYakinindaYolda = new Set();
  mockYakinindaSayilari = new Map();
  mockYakinindaHata = null;
  mockFotoCagri.mockClear();
  mockIlFotoCagri.mockClear();
  mockIlBekle = null;
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  for (const k of Object.keys(mockTablolar)) delete mockTablolar[k];
  fikstur();
  mockEkleme.hata = null;
  mockEkleme.bekle = null;
  mockOlaylar.length = 0;
  mockSilinen.length = 0;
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

const il = (sira: number, ad: string, kategori: string, ilce: string, km: number | null, neden: string) => ({
  id: `il${sira}`,
  sira,
  ad,
  kategori,
  ilce,
  merkeze_km: km,
  neden,
  place_id: `ChIJ-il-${sira}`,
  primary_type: null,
  lat: 39.77 + sira / 1000,
  lng: 30.52,
  il_listeleri: { yayinda: true },
});
const IL_LISTESI = [
  il(2, 'Sazova Parkı', 'doga', 'Tepebaşı', 6, 'Göl kıyısında masal şatosu ve geniş çimenler'),
  il(1, 'Odunpazarı Evleri', 'tarih', 'Odunpazarı', 2, 'Cumbalı ahşap evlerin sokakları'),
  il(3, 'Çibörekçi', 'yemek', 'Odunpazarı', 1, 'Kırım Tatar çiböreği'),
];

/** #758 KK6: çekmece başlığı "{il}'da öne çıkanlar"; çekmece yarı açık başlar. */
const BASLIK = "Eskişehir'de öne çıkanlar";

/** Çekmece ekran yüksekliği ölçülünce çizilir (HaritaEkrani `onLayout`); il listesi gelince (pin) ölçülür. */
async function olc(pin: string) {
  // CI'da suite'in ilk çizimi soğuk (il listesi + Yakınında + Listendekiler): varsayılan 1 sn yetmeyebiliyor (bugunEkle579 kalıbı).
  await screen.findByTestId(pin, {}, { timeout: 8000 });
  fireEvent(screen.root, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
}

describe('#401 KK6 Yer ekle il listesiyle', () => {
  it('il listesi varsa: hızlı çip ve filtre yok, açılışta Google şehir listesi istenmez, çekmece başlığı il listesinin', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await screen.findByText(BASLIK)).toBeTruthy();
    expect(screen.queryByText(t('kesfet.filtre.turistik'))).toBeNull();
    expect(screen.queryByLabelText(t('kesfet.filtre.ac'))).toBeNull();
    // Hiçbir çizimde (şehirler ve il listesi gelirken de) Google şehir listesinin merkezi verilmez.
    expect(mockYakinCagri.mock.calls.length).toBeGreaterThan(0);
    expect(mockYakinCagri.mock.calls.every((c) => c[1] === null)).toBe(true);
    // Haritadaki öneriler il listesinden (seçili sekme Hepsi).
    expect(screen.getByTestId('pin-o:ChIJ-il-1')).toBeTruthy();
    expect(screen.getByTestId('pin-o:ChIJ-il-3')).toBeTruthy();
    expect(screen.queryByTestId(`pin-o:${ONERI.place_id}`)).toBeNull();
  });

  it('çekmece açılınca kategori sekmeleri ve sıra `sira`; sekme listeyi ve haritayı süzer', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText(BASLIK);
    expect(screen.getAllByRole('tab').map((s) => s.props.accessibilityLabel)).toEqual(['Hepsi', 'Doğa', 'Yemek', 'Tarih']);
    // #758 KK6: satır "N · ad" ve "kategori · merkeze X km" (otel yok: seyahat merkezine kuş uçuşu); neden satırı yok.
    const adlar = screen.getAllByText(/^\d+ · (Odunpazarı Evleri|Sazova Parkı|Çibörekçi)$/).map((n) => n.props.children);
    expect(adlar).toEqual(['1 · Odunpazarı Evleri', '2 · Sazova Parkı', '3 · Çibörekçi']);
    expect(screen.getByText('Doğa · merkeze 1 km')).toBeTruthy();
    expect(screen.queryByText('Cumbalı ahşap evlerin sokakları')).toBeNull();
    expect(screen.getByText(t('ilOneri.yakindaki'))).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    expect(screen.queryByText('2 · Sazova Parkı')).toBeNull();
    expect(screen.getByText('1 · Çibörekçi')).toBeTruthy();
    expect(screen.getByTestId('pin-o:ChIJ-il-3')).toBeTruthy();
    expect(screen.queryByTestId('pin-o:ChIJ-il-2')).toBeNull();
  });

  it('+ il satırını listeye ekler (kaynak rehber)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText(BASLIK);
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Sazova Parkı' })));
    await waitFor(() => expect(mockOlaylar).toEqual([expect.objectContaining({ meta: expect.objectContaining({ place_id: 'ChIJ-il-2', kaynak: 'rehber' }) })]));
  });

  it('il listesi gelirken hızlı çipler, filtre ve Google şehir listesi yok; liste boş gelince bugünkü ekran', async () => {
    let bitir: () => void = () => undefined;
    mockIlBekle = new Promise<void>((r) => (bitir = r));
    ciz();
    await screen.findByLabelText(t('kesfet.ara'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(t('kesfet.filtre.turistik'))).toBeNull();
    expect(screen.queryByLabelText(t('kesfet.filtre.ac'))).toBeNull();
    expect(mockYakinCagri.mock.calls.every((c) => c[1] === null)).toBe(true);
    await act(async () => bitir());
    expect(await screen.findByText(t('kesfet.filtre.turistik'))).toBeTruthy();
  });

  it('"Yakındaki diğer yerler"den açılan Google yerinin pini çizilir', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText(BASLIK);
    expect(screen.queryByTestId('pin-o:ChIJ-google-1')).toBeNull();
    fireEvent.press(screen.getByText(t('ilOneri.yakindaki')));
    fireEvent.press(await screen.findByText('Kent Park'));
    expect(await screen.findByTestId('pin-o:ChIJ-google-1')).toBeTruthy();
  });

  it('il listesinde çekmece açıkken Keşfet satır fotoğrafı istenmez', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText(BASLIK);
    expect(await screen.findByText('2 · Sazova Parkı')).toBeTruthy();
    expect(mockFotoCagri.mock.calls.every((c) => c[0].length === 0)).toBe(true);
  });

  it('il listesi yoksa bugünkü ekran: hızlı çipler ve Google şehir listesi', async () => {
    ciz();
    expect(await screen.findByText(t('kesfet.filtre.turistik'))).toBeTruthy();
    expect(screen.queryByText(BASLIK)).toBeNull();
    await waitFor(() => expect(mockYakinCagri.mock.calls.at(-1)?.[1]).not.toBeNull());
  });
});

/** #758 KK3: ~14 km kuzeyde ikinci bölge (iki grup → bölge hapları görünür). */
const UZAK = { ...il(4, 'Uzak Yayla', 'doga', 'Seyitgazi', 14, 'Yayla'), lat: 39.9 };

describe('#758 Parça 1 Yer ekle v18 (il listesi)', () => {
  it('KK2: görünür başlık ve üst satır yok (ekran okuyucuya gizli başlık), arama yer tutucusu "{il}\'de yer ara ya da link yapıştır"', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(screen.getByRole('header', { name: t('kesfet.ekranBasligi') })).toBeTruthy();
    expect(screen.queryByLabelText(t('seyahat.grup.baslik'))).toBeNull();
    expect(screen.getByPlaceholderText("Eskişehir'de yer ara ya da link yapıştır")).toBeTruthy();
  });

  it('KK3–KK4: numaralı isimli haplar, listedeki yer tikli hap; açılışta harita ile sığar, bölge hapı o bölgeye sığdırır', async () => {
    mockTablolar.il_oneriler = [...IL_LISTESI, UZAK];
    (mockTablolar.places as unknown[]).push({ id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'ben', created_at: '2026-10-02T00:00:00Z' });
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await screen.findByText('hap:numara:1:Odunpazarı Evleri')).toBeTruthy();
    expect(screen.getByText('hap:numara:3:Çibörekçi')).toBeTruthy();
    expect(screen.getByText('hap:tik::Sazova Parkı')).toBeTruthy();
    expect(screen.queryByTestId('pin-o:ChIJ-il-2')).toBeNull();
    // KK6: "Listende N ›" ve satırda "Eklendi".
    expect(screen.getByText('Listende 2 ›')).toBeTruthy();
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Sazova Parkı' }))).toBeTruthy();
    // Açılış: "Tüm Eskişehir" seçili, harita ilin dört yerine sığar.
    expect(screen.getByText('Tüm Eskişehir')).toBeTruthy();
    expect(screen.getByTestId('sigdir').props.children).toBe('4');
    // Merkezdeki üç yer tek grup ("Merkez"), uzak yayla ayrı grup (tek yer: yalnız ad).
    expect(screen.getByText('Uzak Yayla')).toBeTruthy();
    fireEvent.press(screen.getByText('Merkez'));
    expect(screen.getByTestId('sigdir').props.children).toBe('3');
  });

  it('KK3: tek grup varsa bölge hapı satırı yok', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(screen.queryByText('Tüm Eskişehir')).toBeNull();
    expect(screen.queryByText('Merkez')).toBeNull();
  });

  it('KK6: "Listende N ›" düğme olarak okunur (dokununca #776 KK1 Listendekiler)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await screen.findByText('2 · Sazova Parkı')).toBeTruthy();
    expect(screen.getByRole('button', { name: t('kesfet.v18.listendeEtiket', { n: 1 }) })).toBeTruthy();
  });

  it('KK6: gün bağlamı hapı çekmece tam açıkken de görünür', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    mockParametre = { cekmece: 'rehber', gun: '1', n: '1' };
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await screen.findByText(t('kesfet.guneEkliyorsun', { n: 1 }))).toBeTruthy();
  });

  it('KK7: pine dokununca yer seçilir ve liste o satıra kayar', async () => {
    const kaydir = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    try {
      mockTablolar.il_oneriler = IL_LISTESI;
      ciz();
      await olc('pin-o:ChIJ-il-1');
      await screen.findByText('3 · Çibörekçi');
      fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
      // #758 KK10: panel değil yüzen kart.
      expect(await screen.findByTestId('yuzen-kart')).toBeTruthy();
      expect(screen.getByTestId('secili').props.children).toBe('o:ChIJ-il-3');
      await waitFor(() => expect(kaydir).toHaveBeenCalledWith(expect.objectContaining({ index: 2 })));
    } finally {
      kaydir.mockRestore();
    }
  });

  it('KK7: satıra dokununca harita o pine odaklanır ve pin seçili olur', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(screen.queryByTestId('odak')).toBeNull();
    fireEvent.press(await screen.findByText('2 · Sazova Parkı'));
    expect(screen.getByTestId('secili').props.children).toBe('o:ChIJ-il-2');
    // Kamera seçilen yere (panelin üstünde kalacak kadar güneye kaydırılmış) gider.
    expect(Number(screen.getByTestId('odak').props.children)).toBeCloseTo(39.772, 2);
    // #758 KK10: satırdan da yüzen kart açılır.
    expect(screen.getByTestId('yuzen-kart')).toBeTruthy();
  });
});

describe('#758 Parça 2 Yer ekle v18: gün pinleri, arkadaş, yüzen kart, Yakınında', () => {
  it('KK8: günü olan yer gün renginde numaralı daire (%90), tikli hap değil; dokununca yerin paneli açılır', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await screen.findByText('gun::1:')).toBeTruthy();
    expect(screen.getByTestId('opaklik-g:d1').props.children).toBe('0.9');
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
    fireEvent.press(screen.getByTestId('pin-g:d1'));
    expect(await screen.findByTestId('panel-cta')).toBeTruthy();
    expect(screen.queryByTestId('yuzen-kart')).toBeNull();
    expect(screen.getByText('cikar')).toBeTruthy();
  });

  it('KK7: günü olan yer seçilince lacivert seçili hap çizilir (gün dairesi arkada kalır)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText('gun::1:');
    const id = `m:${ONERI.place_id}`;
    expect(screen.queryByTestId(`pin-${id}`)).toBeNull();
    fireEvent.press(screen.getByTestId('pin-g:d1'));
    await waitFor(() => expect(screen.getByTestId('secili').props.children).toBe(id));
    // Seçili kimliğin pini artık listede: Harita onu seçili hap olarak çizer.
    expect(screen.getByTestId(`pin-${id}`)).toBeTruthy();
    expect(within(screen.getByTestId(`pin-${id}`)).getByText(/^(hap:tik|listede):/)).toBeTruthy();
    expect(screen.getByTestId('pin-g:d1')).toBeTruthy();
    // Seçim kalkınca yine yalnız gün dairesi.
    fireEvent.press(screen.getByTestId('panel-kapat'));
    await waitFor(() => expect(screen.queryByTestId(`pin-${id}`)).toBeNull());
  });

  it('KK9: başka üyenin eklediği yerde pinde avatar, satırda ve kartta "{ad} ekledi"; kendi eklediğinde yok', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    (mockTablolar.members as unknown[]).push({ trip_id: 't1', user_id: 'u2', guest: false, display_name: 'Ayşe Yılmaz', role: 'member', joined_at: '2026-10-02T00:00:00Z' });
    (mockTablolar.places as unknown[]).push(
      { id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'u2', created_at: '2026-10-02T00:00:00Z' },
      { id: 'm3', trip_id: 't1', place_id: 'ChIJ-il-3', primary_type: null, lat: 39.773, lng: 30.52, default_minutes: 60, added_by: 'ben', created_at: '2026-10-02T00:00:00Z' },
    );
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect((await screen.findByTestId('arkadas-m:ChIJ-il-2')).props.children).toBe('A');
    expect(screen.queryByTestId('arkadas-m:ChIJ-il-3')).toBeNull();
    expect(await screen.findByText(/Ayşe ekledi/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('pin-m:ChIJ-il-2'));
    const kart = await screen.findByTestId('yuzen-kart');
    expect(within(kart).getByText('Ayşe ekledi')).toBeTruthy();
    expect(within(kart).getByText('Eklendi')).toBeTruthy();
  });

  it('KK10: pine dokununca yüzen kart (ad, "kategori · merkeze X km", Ekle, Yakınında); üstüne dokununca panel; boşluk ve kaydırma kapatır', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await screen.findByText(BASLIK);
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    const kart = await screen.findByTestId('yuzen-kart');
    expect(within(kart).getByText('Çibörekçi')).toBeTruthy();
    expect(within(kart).getByText(/^Yemek · merkeze \d+ km$/)).toBeTruthy();
    expect(within(kart).getByText(t('kesfet.v18.yakininda'))).toBeTruthy();
    expect(within(kart).getByLabelText(t('kesfet.v18.yakinindaEtiket', { yer: 'Çibörekçi', kategori: 'Kahve' }))).toBeTruthy();
    // Çekmece gizli (kartın yerinde); panel yok.
    expect(screen.queryByTestId('panel-cta')).toBeNull();
    // Kartın üstüne dokununca mekan paneli.
    fireEvent.press(within(kart).getByRole('button', { name: /^Çibörekçi, Yemek/ }));
    expect(await screen.findByTestId('panel-cta')).toBeTruthy();
    expect(screen.queryByTestId('yuzen-kart')).toBeNull();
    fireEvent.press(screen.getByTestId('panel-kapat'));
    // Boşluğa dokununca kart kapanır.
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    await screen.findByTestId('yuzen-kart');
    fireEvent.press(screen.getByTestId('harita-bosluk'));
    await waitFor(() => expect(screen.queryByTestId('yuzen-kart')).toBeNull());
    expect(screen.queryByTestId('secili')).toBeNull();
    // Kaydırınca da kapanır (kaydırma yalnız kart açıkken dinlenir).
    expect(screen.queryByTestId('harita-kaydir')).toBeNull();
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-1'));
    await screen.findByTestId('yuzen-kart');
    fireEvent.press(screen.getByTestId('harita-kaydir'));
    await waitFor(() => expect(screen.queryByTestId('yuzen-kart')).toBeNull());
  });

  it('KK10: karttaki Ekle il yerini listeye ekler (kaynak rehber, satırdaki gibi)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    const kart = await screen.findByTestId('yuzen-kart');
    fireEvent.press(within(kart).getByLabelText(t('ilOneri.ekle', { ad: 'Çibörekçi' })));
    await waitFor(() => expect(mockOlaylar).toEqual([expect.objectContaining({ meta: expect.objectContaining({ place_id: 'ChIJ-il-3', kaynak: 'rehber' }) })]));
  });

  it('KK11: Yakınında çipi o yerin çevresinde tek arama ister (merkez = yer, çip kategorisi); sonuçlar haritada pin', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    mockYakinindaYerleri = [{ ...ONERI, place_id: 'ChIJ-yakin-1', ad: 'Köşe Kahvecisi', primary_type: 'cafe' }];
    ciz();
    await olc('pin-o:ChIJ-il-1');
    // Ürün (PR #769): il listesi açıkken "Yakınında" sonucu eski beyaz daire / iğne değil, numarasız v18 pini — 14 pt nokta.
    const yakinPin = await screen.findByTestId('pin-o:ChIJ-yakin-1');
    expect(within(yakinPin).getByText('nokta:::')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    const kart = await screen.findByTestId('yuzen-kart');
    fireEvent.press(within(kart).getByText('Kahve'));
    expect(mockYakinindaDegistir).toHaveBeenCalledTimes(1);
    const [anahtar, yer, cip] = mockYakinindaDegistir.mock.calls[0] as [string, { lat: number; lng: number }, string];
    expect(anahtar).toBe('ChIJ-il-3|kafe');
    expect(cip).toBe('kafe');
    expect(yer).toEqual({ lat: 39.773, lng: 30.52 });
    // Seçilince numara rozetsiz isimli hap (seçili hap lacivert); numaralı il pinleri numaralı kalır.
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-yakin-1'));
    await waitFor(() => expect(within(screen.getByTestId('pin-o:ChIJ-yakin-1')).getByText('hap:::Köşe Kahvecisi')).toBeTruthy());
    expect(within(screen.getByTestId('pin-o:ChIJ-il-1')).getByText(/^hap:numara:1:/)).toBeTruthy();
  });

  it('KK10: kart açıkken Geri al bandı kartın 8 pt üstünde (Yakınında çiplerini örtmez)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    (mockTablolar.places as unknown[]).push({ id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'ben', created_at: '2026-10-02T00:00:00Z' });
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(await screen.findByTestId('pin-m:ChIJ-il-2'));
    const kart = await screen.findByTestId('yuzen-kart');
    // Karttaki ✓ listeden çıkarır → "Geri al" bandı (5 sn); kart açık kalır.
    fireEvent.press(within(kart).getByText('Eklendi'));
    const bant = await screen.findByTestId('geri-al-bandi');
    expect(screen.getByTestId('yuzen-kart')).toBeTruthy();
    expect(StyleSheet.flatten(bant.props.style).bottom).toBe(YUZEN_KART_ALT + YUZEN_KART_YUKSEKLIK + 8);
  });
});

describe('#776 Yer ekle v18 Parça 3: Listendekiler, Yakınında halleri, gün dairesinde arkadaş', () => {
  /** İki listedeki yer: m1 (müze, 1. günde; kendi eklediğin), m2 (Sazova, günsüz; Ayşe ekledi); bir otel. */
  function listeFiksturu() {
    mockTablolar.il_oneriler = IL_LISTESI;
    (mockTablolar.members as unknown[]).push({ trip_id: 't1', user_id: 'u2', guest: false, display_name: 'Ayşe Yılmaz', role: 'member', joined_at: '2026-10-02T00:00:00Z' });
    (mockTablolar.places as unknown[]).push({ id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'u2', created_at: '2026-10-02T00:00:00Z' });
    mockTablolar.stays = [{ id: 's1', trip_id: 't1', name: 'Otel', lat: 39.78, lng: 30.51, check_in: null, check_out: null, place_id: null }];
  }

  it('KK1: "Listende N ›" → "Listendekiler · N" + ✕; satırda gün noktası + "N. gün" / "Güne atanmadı", kategori, "{ad} ekledi"; harita yalnız listedekiler + otel ve onlara sığar', async () => {
    listeFiksturu();
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(screen.getByTestId('harita-bolge'));
    fireEvent.press(await screen.findByText('Listende 2 ›'));
    expect(await screen.findByText('Listendekiler · 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: t('kesfet.v18.listendekilerKapat') })).toBeTruthy();
    // Öneri satırları ve kategori sekmeleri yok.
    expect(screen.queryByText('1 · Odunpazarı Evleri')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Hepsi' })).toBeNull();
    // Satırlar.
    const muze = screen.getByTestId(`listende-${ONERI.place_id}`);
    expect(within(muze).getByText(/^1\. gün · Müze/)).toBeTruthy();
    const sazova = screen.getByTestId('listende-ChIJ-il-2');
    expect(within(sazova).getByText('Sazova Parkı')).toBeTruthy();
    expect(within(sazova).getByText('Güne atanmadı · Doğa · Ayşe ekledi')).toBeTruthy();
    expect(within(sazova).getByRole('button', { name: t('kesfet.v18.cikarEtiket', { ad: 'Sazova Parkı' }) })).toBeTruthy();
    // Gün noktası: 1. gün renginde; günsüzde gri #C4C9D4 (10 pt).
    const noktaRengi = (satir: ReturnType<typeof screen.getByTestId>) =>
      satir.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.width === 10).map((n) => StyleSheet.flatten(n.props.style).backgroundColor)[0];
    expect(noktaRengi(sazova)).toBe('#C4C9D4');
    expect(noktaRengi(muze)).toBe(gunRengi(1));
    // Harita: öneri pinleri ve gün dairesi yok; listedekiler tikli hap; otel; sığdırma 2 yer + otel.
    expect(screen.queryByTestId('pin-o:ChIJ-il-1')).toBeNull();
    expect(screen.queryByTestId('pin-g:d1')).toBeNull();
    expect(screen.getByTestId(`pin-m:${ONERI.place_id}`)).toBeTruthy();
    expect(screen.getByTestId('pin-m:ChIJ-il-2')).toBeTruthy();
    expect(screen.getByTestId('pin-otel:s1')).toBeTruthy();
    expect(screen.getByTestId('sigdir').props.children).toBe('3');
    // ✕: önerilere ve önceki görünüme (aynı açıklık) döner.
    fireEvent.press(screen.getByRole('button', { name: t('kesfet.v18.listendekilerKapat') }));
    expect(await screen.findByText(BASLIK)).toBeTruthy();
    expect(screen.getByTestId('pin-o:ChIJ-il-1')).toBeTruthy();
    expect(screen.getByTestId('pin-g:d1')).toBeTruthy();
    expect(screen.getByTestId('odak').props.children).toBe('39.775');
    expect(screen.getByTestId('odak-delta').props.children).toBe('0.05,0.08');
  });

  it('KK1: "Çıkar" mevcut geri alınabilir silmeyi kullanır (Geri al bandı, satır o sürede düşer; Geri al geri getirir)', async () => {
    listeFiksturu();
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(await screen.findByText('Listende 2 ›'));
    fireEvent.press(await screen.findByRole('button', { name: t('kesfet.v18.cikarEtiket', { ad: 'Sazova Parkı' }) }));
    expect(await screen.findByTestId('geri-al-bandi')).toBeTruthy();
    expect(screen.getByText('Listendekiler · 1')).toBeTruthy();
    expect(screen.queryByTestId('listende-ChIJ-il-2')).toBeNull();
    // Henüz silinmedi (5 sn bekler).
    expect(mockSilinen).toEqual([]);
    fireEvent.press(within(screen.getByTestId('geri-al-bandi')).getByText(t('listem.geriAl')));
    expect(await screen.findByTestId('listende-ChIJ-il-2')).toBeTruthy();
    expect(screen.getByText('Listendekiler · 2')).toBeTruthy();
  });

  it('KK2: seçili çip Lacivert dolgu ve beyaz metin; istek sürerken 14 pt halka; dokunuş seçimi aç / kapa ister', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    mockYakinindaSecili = new Set(['ChIJ-il-3|yemek']);
    mockYakinindaYolda = new Set(['ChIJ-il-3|yemek']);
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    const kart = await screen.findByTestId('yuzen-kart');
    const yemek = within(kart).getByRole('button', { name: t('kesfet.v18.yakinindaEtiket', { yer: 'Çibörekçi', kategori: 'Yemek' }) });
    expect(yemek.props.accessibilityState).toEqual(expect.objectContaining({ selected: true, busy: true }));
    expect(StyleSheet.flatten(yemek.props.style).backgroundColor).toBe('#152a6b');
    expect(StyleSheet.flatten(within(yemek).getByText('Yemek').props.style).color).toBe('#ffffff');
    expect(within(kart).getByTestId('yakininda-halka', { includeHiddenElements: true })).toBeTruthy();
    const kahve = within(kart).getByRole('button', { name: t('kesfet.v18.yakinindaEtiket', { yer: 'Çibörekçi', kategori: 'Kahve' }) });
    expect(kahve.props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(StyleSheet.flatten(kahve.props.style).backgroundColor).toBeUndefined();
    // Aynı çipe dokunmak seçimi kaldırma isteğidir (kanca kaldırır; istek yok).
    fireEvent.press(yemek);
    expect(mockYakinindaDegistir).toHaveBeenCalledWith('ChIJ-il-3|yemek', { lat: 39.773, lng: 30.52 }, 'yemek');
  });

  it('KK3: 0 sonuçta kartın altında "1,5 km içinde {kategori} yok."; istek hatasında aynı yerde hata metni (hata katmanında değil)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    const r = ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    let kart = await screen.findByTestId('yuzen-kart');
    expect(within(kart).queryByText(/Başka bir çip dene/)).toBeNull();
    fireEvent.press(within(kart).getByText('Doğa'));
    // Kanca: seçildi, istek bitti, 0 sonuç.
    mockYakinindaSecili = new Set(['ChIJ-il-3|park']);
    mockYakinindaSayilari = new Map([['ChIJ-il-3|park', 0]]);
    r.rerender(<KesfetEkrani />);
    kart = await screen.findByTestId('yuzen-kart');
    expect(within(kart).getByText('1,5 km içinde doğa alanı yok. Başka bir çip dene.')).toBeTruthy();
    expect(StyleSheet.flatten(within(kart).getByText(/doğa alanı yok/).props.style)).toEqual(expect.objectContaining({ fontSize: 13, color: '#5B6178' }));
    // İstek hatası: aynı yerde mevcut hata metni; seçim kalkar.
    fireEvent.press(within(kart).getByText('Kahve'));
    mockYakinindaSecili = new Set(['ChIJ-il-3|park']);
    mockYakinindaHata = { anahtar: 'ChIJ-il-3|kafe', sinir: false };
    r.rerender(<KesfetEkrani />);
    kart = await screen.findByTestId('yuzen-kart');
    expect(within(kart).getByText(t('kesfet.oneriHata'))).toBeTruthy();
    expect(within(kart).queryByText(/doğa alanı yok/)).toBeNull();
    expect(screen.getAllByText(t('kesfet.oneriHata'))).toHaveLength(1);
  });

  it('KK4: başka üyenin eklediği ve güne atanmış durakta gün dairesinde avatar; adı gizli üyede baş harfsiz', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    (mockTablolar.members as unknown[]).push({ trip_id: 't1', user_id: 'u2', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z' }, { trip_id: 't1', user_id: 'u3', guest: false, display_name: '', role: 'member', joined_at: '2026-10-02T00:00:00Z' });
    (mockTablolar.places as unknown[])[0] = { ...(mockTablolar.places as Record<string, unknown>[])[0], added_by: 'u2' };
    (mockTablolar.places as unknown[]).push({ id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'u3', created_at: '2026-10-02T00:00:00Z' });
    (mockTablolar.stops as unknown[]).push({ id: 'd2', trip_id: 't1', day_id: 'g1', place_ref: 'm2', order_key: 'b', skipped: false });
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect((await screen.findByTestId('arkadas-g:d1')).props.children).toBe('A');
    expect((await screen.findByTestId('arkadas-g:d2')).props.children).toBe('gizli');
  });

  it('inceleme 2: kart yüksekliği ölçülür (bilgi satırı çıkınca uzar); Geri al bandı ölçülen kartın 8 pt üstünde', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    (mockTablolar.places as unknown[]).push({ id: 'm2', trip_id: 't1', place_id: 'ChIJ-il-2', primary_type: 'park', lat: 39.772, lng: 30.52, default_minutes: 60, added_by: 'ben', created_at: '2026-10-02T00:00:00Z' });
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(await screen.findByTestId('pin-m:ChIJ-il-2'));
    const kart = await screen.findByTestId('yuzen-kart');
    fireEvent(kart, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 366, height: 170 } } });
    fireEvent.press(within(kart).getByText('Eklendi'));
    const bant = await screen.findByTestId('geri-al-bandi');
    expect(StyleSheet.flatten(bant.props.style).bottom).toBe(YUZEN_KART_ALT + 170 + 8);
  });

  it('inceleme 3: Listendekiler fotoğrafları yalnız ekranda görünmüş satırlar için istenir', async () => {
    listeFiksturu();
    ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(await screen.findByText('Listende 2 ›'));
    const liste = await screen.findByTestId('listendekiler-liste');
    // Görünürlük bildirilmeden hiçbir listedeki yerin fotoğrafı istenmez.
    expect(mockIlFotoCagri.mock.calls.some((c) => c[0].includes('ChIJ-il-2') || c[0].includes(ONERI.place_id))).toBe(false);
    act(() => liste.props.onViewableItemsChanged({ viewableItems: [{ item: { placeId: 'ChIJ-il-2' } }], changed: [] }));
    expect(mockIlFotoCagri.mock.calls.at(-1)?.[0]).toEqual(['ChIJ-il-2']);
  });

  it('inceleme 4: ✕ çekmece halini de geri yükler; Rehber isteği (cekmece=rehber) Listendekiler\'i ✕ gibi kapatır (görünüm geri gelir)', async () => {
    listeFiksturu();
    const r = ciz();
    await olc('pin-o:ChIJ-il-1');
    fireEvent.press(screen.getByTestId('harita-bolge'));
    fireEvent.press(await screen.findByText('Listende 2 ›'));
    await screen.findByText('Listendekiler · 2');
    // Listendekiler'de çekmece indirilir; ✕ açılıştaki yarı hale döner (il satırları görünür).
    fireEvent.press(screen.getByRole('button', { name: t('kesfet.cekmece.kapat') }));
    expect(screen.queryByTestId(`listende-${ONERI.place_id}`)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: t('kesfet.v18.listendekilerKapat') }));
    expect(await screen.findByText('2 · Sazova Parkı')).toBeTruthy();
    // Yeniden aç, sonra Rehber isteği gelsin.
    fireEvent.press(screen.getByText('Listende 2 ›'));
    await screen.findByText('Listendekiler · 2');
    const onceki = screen.getByTestId('odak').props.children;
    mockParametre = { cekmece: 'rehber' };
    r.rerender(<KesfetEkrani />);
    await waitFor(() => expect(screen.queryByText('Listendekiler · 2')).toBeNull());
    expect(screen.getByTestId('odak-delta').props.children).toBe('0.05,0.08');
    expect(screen.getByTestId('odak').props.children).toBe('39.775');
    expect(onceki).toBe('39.775');
  });

  it('inceleme 5: kartın bilgi satırı iOS\'ta duyurulur', async () => {
    const eskiOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    try {
      mockTablolar.il_oneriler = IL_LISTESI;
      const r = ciz();
      await olc('pin-o:ChIJ-il-1');
      fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
      fireEvent.press(within(await screen.findByTestId('yuzen-kart')).getByText('Yemek'));
      mockYakinindaSecili = new Set(['ChIJ-il-3|yemek']);
      mockYakinindaSayilari = new Map([['ChIJ-il-3|yemek', 0]]);
      r.rerender(<KesfetEkrani />);
      await waitFor(() => expect(duyur).toHaveBeenCalledWith('1,5 km içinde yemek yeri yok. Başka bir çip dene.'));
    } finally {
      duyur.mockRestore();
      Object.defineProperty(Platform, 'OS', { value: eskiOS, configurable: true });
    }
  });

  it('inceleme 6: açılınca ekran okuyucu odağı Listendekiler başlığına, kapanınca "Listende N" düğmesine', async () => {
    listeFiksturu();
    ciz();
    await olc('pin-o:ChIJ-il-1');
    mockErisimOdagi.mockClear();
    fireEvent.press(await screen.findByText('Listende 2 ›'));
    await screen.findByText('Listendekiler · 2');
    await waitFor(() => expect(mockErisimOdagi).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByRole('button', { name: t('kesfet.v18.listendekilerKapat') }));
    await screen.findByText('Listende 2 ›');
    await waitFor(() => expect(mockErisimOdagi).toHaveBeenCalledTimes(2));
  });
});

