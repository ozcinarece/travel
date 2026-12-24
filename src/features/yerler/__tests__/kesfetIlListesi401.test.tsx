// #401 KK6 → #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): ilin yayında listesi olan şehirde Yer ekle bölünmüş
// harita–liste — arama + süzgeç, bölge hapları, sabit harita, kategori sekmeleri, numaralı satırlar (`sira`); hızlı çipler,
// çekmece, yüzen kart ve "Yakındaki diğer yerler" yok; açılışta Google şehir listesi istenmez. #835 KK10: liste yoksa aynı düzen
// Google şehir listesiyle (aynı satır ve pin, bölge hapı yalnız "Bu alanda · N", sekmeler = hızlı çipler).
// Düzen #387 testiyle aynı (kesfetGeriAl387.test.tsx).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { kesfetDurumunuSifirla } from '@/features/yerler/kesfetDurumu';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

import KesfetEkrani from '../../../app/seyahat/[id]/(sekmeler)/kesfet';

// #975: bu dosyanın küçük il listesi bölge haplarını sınar; 6 yer eşiği (`EN_AZ_BOLGE_YERI`) `haritaV24.test.ts`'de.
jest.mock('@/features/yerler/haritaV24', () => {
  const g = jest.requireActual<typeof import('@/features/yerler/haritaV24')>('@/features/yerler/haritaV24');
  return { ...g, bolgeleriTuret: (y: Parameters<typeof g.bolgeleriTuret>[0], m: Parameters<typeof g.bolgeleriTuret>[1]) => g.bolgeleriTuret(y, m, 1) };
});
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
      onElle,
      onBolgeDegisti,
      sigdir,
      odak,
      seciliId,
    }: {
      pinler: { id: string; tur: string; v40Bicim?: string; hapRozet?: string; etiket?: string; hapMetin?: string; arkadas?: { harf: string | null }; opaklik?: number }[];
      onPinBas: (id: string) => void;
      onHaritaBas?: () => void;
      onKaydir?: () => void;
      onElle?: () => void;
      onBolgeDegisti?: (b: unknown) => void;
      sigdir?: { noktalar: unknown[] };
      odak?: { konum: { lat: number }; delta?: { lat: number; lng: number } };
      seciliId?: string | null;
    }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.v40Bicim === 'listende' ? 'listende' : (p.hapRozet ?? '')}:${p.etiket ?? ''}:${p.hapMetin ?? ''}`}</Text>
            {p.arkadas ? <Text testID={`arkadas-${p.id}`}>{p.arkadas.harf ?? 'gizli'}</Text> : null}
            {p.opaklik !== undefined ? <Text testID={`opaklik-${p.id}`}>{String(p.opaklik)}</Text> : null}
          </Pressable>
        ))}
        <Pressable testID="harita-bosluk" onPress={() => onHaritaBas?.()} />
        {onKaydir ? <Pressable testID="harita-kaydir" onPress={onKaydir} /> : null}
        {/* #835 KK3: elle kaydırma — dar bir alana (yalnız 1. yer) gelinir. Sıra gerçek koddaki gibi (Harita.native
            onRegionChangeComplete): önce onElle, sonra onBolgeDegisti. */}
        {onElle ? (
          <Pressable
            testID="harita-elle"
            onPress={() => {
              onElle();
              onBolgeDegisti?.({ merkez: { lat: 39.771, lng: 30.52 }, yaricapM: 50, latDelta: 0.0008, lngDelta: 0.0008, zoom: 17 });
            }}
          />
        ) : null}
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
  // #835 KK10: Yer ekle'nin "Rehberden" sekmesi (rehber eşleşmesi varken, yalnız sekme seçiliyken istenir).
  useOnerilenler: (_s: unknown, rehberSehir: unknown, cip: string) => (mockRehberCagri(rehberSehir, cip), { liste: rehberSehir && cip === 'rehber' ? [mockRehberMekan] : [], yukleniyor: false, hata: false }),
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
const mockYenidenDene = jest.fn();
// Liste kimliği sabit (ekran liste değişince çekmece durumunu sıfırlar).
// #835 KK10: il listesi olmayan şehirde Google şehir listesi (puan × yorum sırası: Kurşunlu 1, Eti 2).
const KURSUNLU: HafifYer = { place_id: 'ChIJ-oneri-2', ad: 'Kurşunlu Külliyesi', lat: 39.776, lng: 30.51, primary_type: 'mosque', tz: null, puan: 4.7, puan_sayisi: 2000, acik: null, ulke_kodu: 'TR' };
// Yemek (düşük puan): Turistik sekmesinde süzülür; numarası sekmeden bağımsız (ilk görülme, puan × yorum sırası: 3).
const LOKANTA: HafifYer = { place_id: 'ChIJ-oneri-3', ad: 'Hacı Lokantası', lat: 39.777, lng: 30.515, primary_type: 'restaurant', tz: null, puan: 4.1, puan_sayisi: 50, acik: null, ulke_kodu: 'TR' };
const mockYerler = [ONERI, KURSUNLU, LOKANTA];
const mockRehberCagri = jest.fn((..._a: unknown[]) => undefined);
const mockRehberMekan = { place_id: 'ChIJ-rehber-1', ad: 'Odunpazarı Modern Müze', primary_type: 'museum', lat: 39.774, lng: 30.517, puan: null, puan_sayisi: null, foto_uri: null, neden: 'rehber', dakika: 90 };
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
    yenidenDene: mockYenidenDene,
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
  mockRehberCagri.mockClear();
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
  mockYenidenDene.mockClear();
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
  // #985 KK3: kendi `retry`'si olan sorgular (`birKezDene`) yeniden denemeyi beklemeden yapar; varsayılan 1 sn'lik bekleme yük
  // altında KK4'ün süresini aşıyordu. Davranış aynı (bir yeniden deneme), yalnız bekleme yok.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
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

/** #835 KK2: ilk bölge hapı. */
// #1285 KK8: bölge hapları yerine arama kutusunun sağında bölge seçici hapı ("Tüm Eskişehir ⌄"); bölgeler "Bölge seç" sayfasında.
const TUM = 'Tüm Eskişehir';
const hapBekle = () => screen.findByTestId('v40-bolge-hapi');
const seciciAc = () => fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
const seciciSatiri = (ad: string) => screen.getAllByRole('button').find((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`${ad}, `));

/** Çekmece ekran yüksekliği ölçülünce çizilir (HaritaEkrani `onLayout`); il listesi gelince (pin) ölçülür. */
async function olc(pin: string) {
  // CI'da suite'in ilk çizimi soğuk (il listesi + Yakınında + Listendekiler): varsayılan 1 sn yetmeyebiliyor (bugunEkle579 kalıbı).
  await screen.findByTestId(pin, {}, { timeout: 8000 });
  fireEvent(screen.root, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
}

describe('#401 KK6 · #835 Yer ekle il listesiyle (v24)', () => {
  it('KK1: arama + süzgeç → bölge hapları → harita → sekmeler → liste; hızlı çip yok, Google şehir listesi istenmez', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(await hapBekle()).toHaveTextContent(TUM);
    expect(screen.getByTestId('harita-liste')).toBeTruthy();
    // #1285 KK8d: arama metni seçili bölgenin bulunma ekiyle ("Tüm {il}"de il adıyla).
    expect(screen.getByPlaceholderText("Eskişehir'de ara")).toBeTruthy();
    // #964 KK3: süzgeç düğmesinin tek işlevi ("Yalnız listemdekiler") kalktı; düğme yok.
    expect(screen.queryByTestId('suzgec-dugmesi')).toBeNull();
    expect(screen.queryByText(t('kesfet.filtre.turistik'))).toBeNull();
    expect(mockYakinCagri.mock.calls.every((c) => c[1] === null)).toBe(true);
    expect(screen.getByTestId('pin-o:ChIJ-il-1')).toBeTruthy();
    expect(screen.getByTestId('pin-o:ChIJ-il-3')).toBeTruthy();
    // Kümeleme / yüzen kart / Yakınında / çekmece başlığı yok.
    expect(screen.queryAllByText(/^kume:/)).toHaveLength(0);
    expect(screen.queryByText(t('ilOneri.yakindaki'))).toBeNull();
    expect(screen.queryByText("Eskişehir'de öne çıkanlar")).toBeNull();
  });

  it('KK2: "Tüm {il} · N" + ilçe/yakınlık bölgeleri ("Merkez" otel/merkez çevresi); hap listeyi bölgeye indirir ve haritayı sığdırır', async () => {
    // #1011 KK9: "Merkez" tohum mesafesiyle seçilir; Tepebaşı'nın tohumu Odunpazarı'nınkinden yakın olmasın diye Sazova ~20 km kuzeyde.
    mockTablolar.il_oneriler = IL_LISTESI.map((y) => (y.sira === 2 ? { ...y, lat: 39.95 } : y));
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    seciciAc();
    // not `nHarita40b`: merkez bölge seçicide "{il} Merkez".
    expect(seciciSatiri('Eskişehir Merkez')?.props.accessibilityLabel).toBe('Eskişehir Merkez, 2 öneri');
    expect(seciciSatiri('Tepebaşı')?.props.accessibilityLabel).toBe('Tepebaşı, 1 öneri');
    fireEvent.press(seciciSatiri('Tepebaşı')!);
    expect(screen.getByTestId('sigdir')).toHaveTextContent('1');
    expect(screen.queryByTestId('satir-ChIJ-il-1')).toBeNull();
    expect(screen.getByTestId('satir-ChIJ-il-2')).toBeTruthy();
    // KK8c: arama metni bölgeye döner; #1300 KK1: tek kelimelik iyelikli ad -nda alır.
    expect(screen.getByPlaceholderText("Tepebaşı'nda ara")).toBeTruthy();
    seciciAc();
    fireEvent.press(screen.getByTestId('v40-secici-tum'));
    expect(screen.getByTestId('satir-ChIJ-il-1')).toBeTruthy();
  });

  it('KK3: elle gezinince "Bu alanda · N" (bugünkü hâliyle, #1285 Ürün kararı 2), liste alana iner; seçicide "Tüm {il}" geri döndürür', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    expect(screen.queryByTestId('bolge-alan')).toBeNull();
    fireEvent.press(screen.getByTestId('harita-elle'));
    expect(screen.getByText('Bu alanda · 1')).toBeTruthy();
    // "Bu alanda" yalnız bilgi: düğme rolü yok.
    expect(screen.getByTestId('bolge-alan').props.accessibilityRole).toBeUndefined();
    // v40'ta bölge hapları yine yok: yalnız "Bu alanda".
    expect(screen.queryByTestId('bolge-tum')).toBeNull();
    expect(screen.getByTestId('satir-ChIJ-il-1')).toBeTruthy();
    expect(screen.queryByTestId('satir-ChIJ-il-2')).toBeNull();
    seciciAc();
    // Elle gezinmede hiçbir bölge seçili değil (tik yok).
    expect(screen.queryByTestId('v40-secici-tik')).toBeNull();
    fireEvent.press(screen.getByTestId('v40-secici-tum'));
    expect(screen.queryByText('Bu alanda · 1')).toBeNull();
    expect(screen.getByTestId('satir-ChIJ-il-2')).toBeTruthy();
  });

  it('KK4 → #964 KK1 · KK4: tüm il görünümünde numarasız kategori pini; listedeki yer (günü olsa da) önerilerde yok, #1065 KK1: haritada turuncu tikli', async () => {
    mockTablolar.il_oneriler = [...IL_LISTESI, { ...il(4, 'Eti Müzesi', 'tarih', 'Odunpazarı', 1, 'Müze'), place_id: ONERI.place_id }];
    ciz();
    await olc('pin-o:ChIJ-il-1');
    expect(screen.getByTestId('pin-o:ChIJ-il-1')).toHaveTextContent('v40:::Odunpazarı Evleri');
    // Liste kaydı ve il satırlarının ikiz eşlemesi (adlar; burada Google isteği düşer, bir yeniden denemeyle) bitince.
    await waitFor(() => expect(screen.queryByTestId(`satir-${ONERI.place_id}`)).toBeNull(), { timeout: 8000 });
    expect(screen.queryByTestId('pin-g:d1')).toBeNull();
    // #1065 KK1: Yer ekle haritası da listedeki yeri sihirbazdaki gibi tikli kategori pinle (il satırının kimliğiyle) gösterir.
    await waitFor(() => expect(screen.getByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/), { timeout: 8000 });
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
    // #985 KK3: bekleme zamanlayıcı değil, çizim (yük altında 1–6 sn ölçüldü); iç beklemeler 8 sn, test süresi onlara göre.
  }, 15000);

  it('KK5 · KK6: sekmeler süzer (liste, pin, bölge sayısı); satır numara + ad + "kategori · merkeze X km"', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    // #1285 KK8: kategori çipleri üst alanda, kanvas sırasıyla (Yemek, Tarih, Doğa); sayfada sekme yok.
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(['hepsi', 'yemek', 'tarih', 'doga'].map((k) => screen.getByTestId(`v40-cip-${k}`))).toHaveLength(4);
    expect(screen.getAllByText(/^(Odunpazarı Evleri|Sazova Parkı|Çibörekçi)$/).map((n) => n.props.children)).toEqual(['Odunpazarı Evleri', 'Sazova Parkı', 'Çibörekçi']);
    expect(screen.getByText(/^Doğa · merkeze \d+ m$/)).toBeTruthy();
    expect(screen.queryByText('Cumbalı ahşap evlerin sokakları')).toBeNull();
    fireEvent.press(screen.getByTestId('v40-cip-yemek'));
    expect(screen.queryByText('Sazova Parkı')).toBeNull();
    expect(screen.getByText('Çibörekçi')).toBeTruthy();
    // Numara il listesinin sırası (kategoride de aynı).
    // #964 KK8: sıra numarası okunmaz.
    expect(screen.getByTestId('satir-ChIJ-il-3').props.accessibilityLabel).toMatch(/^Çibörekçi, /);
    expect(screen.getByTestId('pin-o:ChIJ-il-3')).toBeTruthy();
    expect(screen.queryByTestId('pin-o:ChIJ-il-2')).toBeNull();
    seciciAc();
    expect(seciciSatiri(TUM)?.props.accessibilityLabel).toMatch(/^Tüm Eskişehir, 1 öneri, /);
    expect(seciciSatiri('Tepebaşı')).toBeUndefined();
  });

  it('KK6: satıra dokununca pin vurgulu; pine dokununca satır vurgulu; ada dokununca mekan paneli', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    fireEvent.press(screen.getByTestId('satir-ChIJ-il-2'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:ChIJ-il-2');
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-il-3'));
    // #920 KK5: kısa sayfada pin → yer kartı (ad, Ekle, Ayrıntı), pin seçili; #908: kart kapanınca seçim de kalkar.
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    expect(screen.getByTestId('secili')).toHaveTextContent('o:ChIJ-il-3');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByTestId('satir-ChIJ-il-3').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(screen.queryByTestId('panel-cta')).toBeNull();
    fireEvent(screen.getByTestId('satir-ChIJ-il-1'), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
    expect(await screen.findByTestId('panel-cta')).toBeTruthy();
    expect(screen.getByTestId('secili')).toHaveTextContent('o:ChIJ-il-1');
  });

  it('+ il satırını listeye ekler (kaynak rehber); satırda fotoğraf istenmez', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Sazova Parkı' })));
    await waitFor(() => expect(mockOlaylar).toEqual([expect.objectContaining({ meta: expect.objectContaining({ place_id: 'ChIJ-il-2', kaynak: 'rehber' }) })]));
    expect(mockFotoCagri.mock.calls.every((c) => c[0].length === 0)).toBe(true);
    expect(mockIlFotoCagri.mock.calls.every((c) => c[0].length === 0)).toBe(true);
  });

  it('#964 KK3: "Listende N ›", süzgeç ve Listendekiler çekmecesi yok; başlık "… öneri"; #1065 KK1: il listesinde olmayan listedeki yer haritada tikli (m:)', async () => {
    mockTablolar.il_oneriler = IL_LISTESI;
    ciz();
    await olc('pin-o:ChIJ-il-1');
    await hapBekle();
    expect(screen.getByText("Eskişehir'de 3 öneri")).toBeTruthy();
    // #1285 (kanvas `Harita_v40_Uzak`): "Tüm {il}"de sağdaki bilgi "N bölge" ("Listendekiler haritada ✓ ile" yazısının yerinde).
    expect(screen.getByTestId('v37-gizli')).toHaveTextContent(/^\d+ bölge$/);
    expect(screen.queryByText(t('kesfet.v37.listendekilerHaritada'))).toBeNull();
    expect(screen.queryByText(/^Listende \d+ ›$/)).toBeNull();
    expect(screen.queryByTestId('suzgec-dugmesi')).toBeNull();
    expect(await screen.findByTestId(`pin-m:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/);
    expect(screen.queryByText(/^Listendekiler · /)).toBeNull();
  });

  it('il listesi gelirken öneri sekmeleri, filtre ve Google şehir listesi yok; liste boş gelince v24 öneri düzeni (KK10)', async () => {
    let bitir: () => void = () => undefined;
    mockIlBekle = new Promise<void>((r) => (bitir = r));
    ciz();
    await screen.findByLabelText(t('kesfet.ara'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('tab', { name: t('kesfet.filtre.turistik') })).toBeNull();
    expect(screen.queryByLabelText(t('kesfet.filtre.ac'))).toBeNull();
    expect(mockYakinCagri.mock.calls.every((c) => c[1] === null)).toBe(true);
    await act(async () => bitir());
    expect(await screen.findByRole('tab', { name: t('kesfet.filtre.turistik') })).toBeTruthy();
    expect(screen.getByTestId('harita-liste')).toBeTruthy();
  });
});

/**
 * #985 KK3: Google şehir listesi düzeni oturdu. İlk pin, il listesi sorgusu boş dönmeden de çizilebiliyor (o anda sekmeler yok,
 * liste süzülmemiş); yük altında testler bu ara hale düşüyordu. Sekmeler il listesi boş döndükten sonra gelir (KK10): ikisini bekle.
 */
async function googleListesiHazir() {
  await screen.findByTestId('pin-o:ChIJ-oneri-2', {}, { timeout: 8000 });
  await screen.findByRole('tab', { name: 'Kafe' }, { timeout: 8000 });
}

describe('#835 KK10 · il listesi olmayan şehirde Google önerileri v24 düzeninde', () => {
  it('aynı düzen: bölge hapı yalnız "Bu alanda · N"; sekmeler hızlı çipler; numaralı satır ve pin; Google şehir listesi bugünkü gibi', async () => {
    ciz();
    await googleListesiHazir();
    expect(screen.getByTestId('harita-liste')).toBeTruthy();
    await waitFor(() => expect(mockYakinCagri.mock.calls.at(-1)?.[1]).not.toBeNull());
    // Bölge hapı tek: "Bu alanda · 1" (seçili; #964 KK4: listedeki Eti Müzesi sayılmaz); "Tüm …" ve bölge yok.
    await waitFor(() => expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1'));
    expect(screen.getByTestId('bolge-alan').props.accessibilityRole).toBeUndefined();
    expect(screen.queryByText(/^Tüm /)).toBeNull();
    expect(screen.queryByText(/^Merkez · /)).toBeNull();
    // Sekmeler: hızlı çipler (Turistik seçili), eski hızlı çip hapları ve filtre düğmesi yok.
    // Rehber eşleşmesi yok: "Rehberden" sekmesi yok, rehber listesi istenmez.
    expect(screen.getAllByRole('tab').map((x) => x.props.accessibilityLabel)).toEqual([t('ilOneri.hepsi'), t('kesfet.filtre.turistik'), 'Yemek', 'Kafe', 'Park', 'Alışveriş']);
    expect(mockRehberCagri.mock.calls.every((c) => c[0] === undefined)).toBe(true);
    // Açılışta harita bir kez önerilere sığar (il listesindeki gibi).
    expect(screen.getByTestId('sigdir')).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: t('kesfet.filtre.turistik') }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.queryByLabelText(t('kesfet.filtre.ac'))).toBeNull();
    // Satır: ad + "kategori · merkeze X km" (#964 KK8: numara okunmaz); fotoğraf yok.
    expect(screen.getByTestId('satir-ChIJ-oneri-2').props.accessibilityLabel).toMatch(/^Kurşunlu Külliyesi, Cami · merkeze /);
    expect(screen.getByText(/^Cami · merkeze \d/)).toBeTruthy();
    // #964 KK1–KK2: pin her yakınlıkta numarasız kategori pini (yakında da hapa ya da sayıya dönmez); listedeki yer (günü var)
    // önerilerde yok, haritada gün dairesi yok; #1065 KK1: listedeki yer turuncu tikli kategori pininde.
    expect(screen.getByTestId('pin-o:ChIJ-oneri-2')).toHaveTextContent(/^v40:::Kurşunlu Külliyesi$/);
    fireEvent.press(screen.getByTestId('harita-bolge'));
    expect(screen.getByTestId('pin-o:ChIJ-oneri-2')).toHaveTextContent(/^v40:::Kurşunlu Külliyesi$/);
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1');
    expect(screen.queryByTestId('pin-g:d1')).toBeNull();
    expect(screen.getByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/);
    expect(screen.queryByTestId(`satir-${ONERI.place_id}`)).toBeNull();
    expect(mockFotoCagri.mock.calls.every((c) => c[0].length === 0)).toBe(true);
  });

  it('#883 KK4: önbellekli açılış (ikinci açılış, sorgular önbellekte) — açılış sığdırması haritaya ulaşır', async () => {
    const ilk = ciz();
    await googleListesiHazir();
    expect(screen.getByTestId('sigdir')).toHaveTextContent('2');
    ilk.unmount();
    kesfetDurumunuSifirla();
    const sarmal = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={ilk.qc}>
        <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
      </QueryClientProvider>
    );
    const ikinci = render(<KesfetEkrani />, { wrapper: sarmal });
    acik.push({ unmount: ikinci.unmount, qc: ilk.qc });
    await googleListesiHazir();
    expect(screen.getByTestId('sigdir')).toHaveTextContent('2');
  });

  it('satır ↔ pin: satıra dokununca pin vurgulu; pine dokununca satır vurgulu; ada dokununca panel; + listeye ekler (kaynak öneri)', async () => {
    ciz();
    await googleListesiHazir();
    fireEvent.press(screen.getByTestId('satir-ChIJ-oneri-2'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:ChIJ-oneri-2');
    fireEvent.press(screen.getByTestId('pin-o:ChIJ-oneri-2'));
    // #920 KK5: kısa sayfada pin → yer kartı, pin seçili; #908: kart kapanınca seçim de kalkar.
    expect(screen.getByTestId('secili')).toHaveTextContent('o:ChIJ-oneri-2');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByTestId('satir-ChIJ-oneri-2').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(screen.queryByTestId('panel-cta')).toBeNull();
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: KURSUNLU.ad })));
    await waitFor(() => expect(mockOlaylar).toEqual([expect.objectContaining({ meta: expect.objectContaining({ place_id: KURSUNLU.place_id, kaynak: 'oneri' }) })]));
    fireEvent(screen.getByTestId('satir-ChIJ-oneri-2'), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
    expect(await screen.findByTestId('panel-cta')).toBeTruthy();
  });

  it('sekme seçimi listeyi, pinleri ve "Bu alanda" sayısını süzer; numara sekmeden bağımsız; çipin bugünkü isteği; elle gezinme istek atmaz', async () => {
    ciz();
    await googleListesiHazir();
    // Turistik: lokanta süzülür.
    expect(screen.queryByTestId('satir-ChIJ-oneri-3')).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    expect(screen.getByRole('tab', { name: 'Yemek' }).props.accessibilityState).toEqual({ selected: true });
    await waitFor(() => expect(mockYakinCagri.mock.calls.at(-1)?.[2]).toEqual(['yemek']));
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1');
    expect(screen.queryByTestId('satir-ChIJ-oneri-2')).toBeNull();
    expect(screen.queryByTestId('pin-o:ChIJ-oneri-2')).toBeNull();
    // Numara sekmeden bağımsız (kanvas `YerEkle_v24_BolgeKategori`: Yemek'te 9, 12, 14): lokanta 3 kalır.
    expect(screen.getByTestId('satir-ChIJ-oneri-3').props.accessibilityLabel).toMatch(/^Hacı Lokantası, /);
    expect(screen.getByTestId('pin-o:ChIJ-oneri-3')).toHaveTextContent(/^v40:::Hacı Lokantası$/);
    // Seçili sekmeye yeniden dokunmak bir şey değiştirmez (hızlı çipteki gibi Turistik'e dönmez).
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    expect(screen.getByRole('tab', { name: 'Yemek' }).props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(screen.getByRole('tab', { name: 'Kafe' }));
    expect(screen.getByText(t('kesfet.v24.bosAlanEksiz'))).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: t('ilOneri.hepsi') }));
    // Liste = harita, aynı sıra; listedeki Eti Müzesi (ChIJ-oneri-1) yok (#964 KK3–KK4).
    expect(screen.getAllByTestId(/^satir-/).map((x) => x.props.testID)).toEqual(['satir-ChIJ-oneri-2', 'satir-ChIJ-oneri-3']);
    // KK3: elle gezinme — liste görünen alana iner, "Bu alanda" sayısı değişir; Google şehir listesi yeniden istenmez.
    const cagri = mockYakinCagri.mock.calls.length;
    const sonCipler = mockYakinCagri.mock.calls.at(-1)?.[2];
    fireEvent.press(screen.getByTestId('harita-elle'));
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 0');
    expect(mockYakinCagri.mock.calls.slice(cagri).every((c) => c[2] === sonCipler)).toBe(true);
  });

  it.each([
    ['öneri hatası', { hata: true, sinir: false }, false, 'kesfet.oneriHata'],
    ['günlük sınır', { hata: true, sinir: true }, false, 'yerler.gunlukSinir'],
    ['çevrimdışı', { hata: false, sinir: false }, true, 'geziSayfasi.cevrimdisi.baglantiYok'],
  ])('liste boşken nedeni (%s) yazılır, "Bu alanda yer yok" değil', async (_ad, yakin, cevrimdisi, anahtar) => {
    mockYakin = yakin;
    mockCevrimdisi = cevrimdisi;
    ciz();
    await googleListesiHazir();
    fireEvent.press(screen.getByRole('tab', { name: 'Kafe' }));
    expect(within(screen.getByTestId('harita-liste')).getByText(t(anahtar))).toBeTruthy();
    expect(screen.queryByText(t('kesfet.v24.bosAlanEksiz'))).toBeNull();
  });

  it('#850 KK1: hata varken seçili sekmeye yeniden dokunmak yeniden dener; seçili olmayana dokunmak denemez', async () => {
    mockYakin = { hata: true, sinir: false };
    ciz();
    await googleListesiHazir();
    fireEvent.press(await screen.findByRole('tab', { name: 'Kafe' }, { timeout: 8000 }));
    expect(mockYenidenDene).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('tab', { name: 'Kafe' }));
    expect(mockYenidenDene).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'Kafe' }).props.accessibilityState).toEqual({ selected: true });
  });

  it.each([
    ['hata varken yeniden gider', true],
    ['hata yoksa gitmez', false],
  ])('#850 KK1: "Bağlantı yok" ile liste boşken bağlantı dönünce: %s', async (_ad, hata) => {
    mockYakin = { hata, sinir: false };
    mockCevrimdisi = true;
    const r = ciz();
    await googleListesiHazir();
    fireEvent.press(await screen.findByRole('tab', { name: 'Kafe' }, { timeout: 8000 }));
    expect(within(screen.getByTestId('harita-liste')).getByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeTruthy();
    expect(mockYenidenDene).not.toHaveBeenCalled();
    mockCevrimdisi = false;
    // Yeniden çizim; bağlantı dönüşü görülür.
    r.rerender(<KesfetEkrani />);
    await waitFor(() => expect(screen.queryByText(t('geziSayfasi.cevrimdisi.baglantiYok'))).toBeNull());
    expect(mockYenidenDene).toHaveBeenCalledTimes(hata ? 1 : 0);
  });

  it('#142 KK4: rehberle eşleşen şehirde "Rehberden" sekmesi; `cekmece=rehber` ile seçili açılır, rehber yerleri aynı satırda; + kaynak rehber', async () => {
    mockTablolar.sehirler = [{ id: 's1', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.7767, lng: 30.5206, ozet: null, geziler: [{ count: 1 }] }];
    mockParametre = { cekmece: 'rehber' };
    ciz();
    const sekme = await screen.findByRole('tab', { name: t('sihirbaz.onerilenler.cip.rehber') }, { timeout: 8000 });
    expect(sekme.props.accessibilityState).toEqual({ selected: true });
    expect(await screen.findByTestId('satir-ChIJ-rehber-1')).toBeTruthy();
    // #850 KK2: numara oturum boyu ortak; Google önerileri (1–3) arka planda önce geldiği için rehberdeki ilk yer 4.
    expect(screen.getByTestId('satir-ChIJ-rehber-1').props.accessibilityLabel).toMatch(/^Odunpazarı Modern Müze, Müze/);
    expect(screen.getByTestId('pin-o:ChIJ-rehber-1')).toBeTruthy();
    expect(screen.queryByTestId('satir-ChIJ-oneri-2')).toBeNull();
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Odunpazarı Modern Müze' })));
    await waitFor(() => expect(mockOlaylar).toEqual([expect.objectContaining({ meta: expect.objectContaining({ place_id: 'ChIJ-rehber-1', kaynak: 'rehber' }) })]));
    // Başka sekme önerilere döner; rehber listesi yalnız sekme seçiliyken istenir.
    fireEvent.press(screen.getByRole('tab', { name: t('kesfet.filtre.turistik') }));
    expect(await screen.findByTestId('satir-ChIJ-oneri-2')).toBeTruthy();
    expect(screen.queryByTestId('satir-ChIJ-rehber-1')).toBeNull();
    expect(mockRehberCagri.mock.calls.at(-1)?.[0]).toBeUndefined();
  });

  it('#1065 inceleme 1: "Rehberden" sekmesinde rehberde olmayan listedeki yerin pini m:, dokununca seçili halka aynı pinde', async () => {
    mockTablolar.sehirler = [{ id: 's1', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.7767, lng: 30.5206, ozet: null, geziler: [{ count: 1 }] }];
    mockParametre = { cekmece: 'rehber' };
    ciz();
    await screen.findByTestId('satir-ChIJ-rehber-1', {}, { timeout: 8000 });
    // Listedeki Eti Müzesi Google önerilerinde var, rehberde yok: düzen (rehber) dışında → m: tikli pin.
    const pin = await screen.findByTestId(`pin-m:${ONERI.place_id}`);
    expect(pin).toHaveTextContent(/^v40:listende::/);
    expect(screen.queryByTestId(`pin-o:${ONERI.place_id}`)).toBeNull();
    fireEvent.press(pin);
    await waitFor(() => expect(screen.getByTestId('secili')).toHaveTextContent(`m:${ONERI.place_id}`));
  });

  it('#1065 KK5: Google önerilerinde listedeki müzenin tikli pini "Yemek" sekmesinde yok, "Hepsi"nde var', async () => {
    ciz();
    await googleListesiHazir();
    await waitFor(() => expect(screen.getByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/));
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    await waitFor(() => expect(screen.queryByTestId(`pin-o:${ONERI.place_id}`)).toBeNull());
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: t('ilOneri.hepsi') }));
    expect(await screen.findByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/);
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
  });

  it('gün bağlamında + "N. güne ekle", listede olup o günde olmayan yerin ✓\'i "{ad}, listende. N. güne eklemek için dokun." (#964: gün bağlamında listedekiler kalır)', async () => {
    mockTablolar.days = [{ id: 'g1', trip_id: 't1', index: 1 }, { id: 'g2', trip_id: 't1', index: 2 }];
    mockParametre = { gun: '2', n: '1' };
    ciz();
    await googleListesiHazir();
    expect(await screen.findByLabelText(t('kesfet.guneEkle', { n: 2 }))).toBeTruthy();
    // #874 KK2: başka güne ekleyen ✓ etkin kalır.
    expect(screen.getByLabelText(t('ilOneri.listendeGuneEkle', { ad: ONERI.ad, n: 2 })).props.accessibilityState).toEqual(expect.objectContaining({ disabled: false }));
    // #964: tikli kategori pini; "Listendekiler haritada ✓ ile" yazmaz; başlık yalnız önerileri sayar.
    expect(screen.getByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende:/);
    expect(screen.queryByText(t('kesfet.v37.listendekilerHaritada'))).toBeNull();
    expect(screen.getByText(t('kesfet.v37.baslikAlan', { n: 1 }))).toBeTruthy();
  });

  it('#850 KK3: gün bağlamında o günde zaten olan yerin ✓\'i "çıkarmak için dokun" okunmaz; "{ad}, listende ve N. günde."', async () => {
    mockTablolar.days = [{ id: 'g1', trip_id: 't1', index: 1 }, { id: 'g2', trip_id: 't1', index: 2 }];
    mockParametre = { gun: '1', n: '1' };
    ciz();
    await googleListesiHazir();
    const tik = await screen.findByLabelText(t('ilOneri.listendeGunde', { ad: ONERI.ad, n: 1 }));
    expect(tik).toBeTruthy();
    expect(screen.queryByLabelText(t('ilOneri.listende', { ad: ONERI.ad }))).toBeNull();
    expect(t('ilOneri.listendeGunde', { ad: 'Kale', n: 1 })).toBe('Kale, listende ve 1. günde.');
    // #874 KK2: bir şey yapmayan ✓ ekran okuyucuda devre dışı; satırda "ekle/çıkar" eylemi sunulmaz.
    expect(tik.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, selected: true }));
    const satir = screen.getByTestId(`satir-${ONERI.place_id}`);
    expect((satir.props.accessibilityActions as { name: string }[]).map((e) => e.name)).toEqual(['ac']);
  });

  it('#964 KK3: il listesi olmadan da süzgeç ve Listendekiler yok; başlık "Bu alanda N öneri" + #1065 KK2 "Listendekiler haritada ✓ ile"', async () => {
    ciz();
    await googleListesiHazir();
    expect(screen.queryByTestId('suzgec-dugmesi')).toBeNull();
    await waitFor(() => expect(screen.getByText(t('kesfet.v37.baslikAlan', { n: 1 }))).toBeTruthy());
    expect(screen.getByText(t('kesfet.v37.listendekilerHaritada'))).toBeTruthy();
    // #1065 KK1: listedeki yer önerilerin düzeninde (o:) tikli; ayrıca m: pini yok.
    expect(screen.getByTestId(`pin-o:${ONERI.place_id}`)).toHaveTextContent(/^v40:listende::/);
    expect(screen.queryByTestId(`pin-m:${ONERI.place_id}`)).toBeNull();
  });
});
