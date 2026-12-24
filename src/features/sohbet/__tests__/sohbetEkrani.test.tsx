// #184: Sohbet ekranı ve Gezi sayfasının Sohbet kartı gerçek kancalarıyla çizilir. Supabase sahte: tablolar fikstürden, yazmalar
// (insert, upsert, rpc) kaydedilir; Edge Function çağrıları ve fetch sayılır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import type { ReactTestInstance } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, StyleSheet, Text, TextInput, type AppStateStatus } from 'react-native';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { useMesajGonder } from '@/features/sohbet/sorgular';
import { hafifOnbellek } from '@/features/yerler/api';
import { t } from '@/i18n';
import { tarihEkle } from '@/lib/takvim';
import { yerelAn, yerelTarih } from '@/lib/zaman';

import SohbetSekmesi, { FOTO_GERI_AL_MS, UZUN_BAS_IPUCU_ANAHTARI } from '../../../app/seyahat/[id]/(sekmeler)/sohbet';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
// #293: bağlantı durumu testte elle verilir.
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({ ...jest.requireActual<object>('@/lib/baglanti'), useCevrimdisi: () => mockCevrimdisi }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: 'yok' }), yakinDurakId: () => null }));
// #230 KK2: Bakiyeler'den gelen hazır metin (`taslak`).
let mockParametreler: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false, setParams: jest.fn() },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
}));

// #302: verilirse galeri seçimi ve yükleme atlanır: seçim sahte bir dosya döner, yükleme bu yolu. #227: yüklemeler sayılır.
let mockFotoYolu: string | null = null;
const mockYuklemeler: string[] = [];
let mockYuklemeHatasi = false;
// #298 KK8: verilirse yükleme bu söz çözülene kadar sürer.
let mockYuklemeBekle: Promise<void> | null = null;
jest.mock('@/features/sohbet/sorgular', () => {
  type MockGercek = Record<string, unknown> & { sohbetFotoSec: () => Promise<unknown>; sohbetFotoYukle: (id: string, f: unknown) => Promise<string> };
  const gercek = jest.requireActual<MockGercek>('@/features/sohbet/sorgular');
  return {
    ...gercek,
    sohbetFotoSec: () => (mockFotoYolu ? Promise.resolve({ uri: 'file:///galeri/kare.jpg', mimeType: 'image/jpeg', genislik: 800, yukseklik: 600 }) : gercek.sohbetFotoSec()),
    sohbetFotoYukle: (id: string, f: unknown) => {
      if (!mockFotoYolu) return gercek.sohbetFotoYukle(id, f);
      mockYuklemeler.push(mockFotoYolu);
      const yol = mockFotoYolu;
      const sonuc = () => (mockYuklemeHatasi ? Promise.reject(new Error('yükleme')) : Promise.resolve(yol));
      return mockYuklemeBekle ? mockYuklemeBekle.then(sonuc) : sonuc();
    },
  };
});

type Tablolar = Record<string, unknown[]>;
let mockTablolar: Tablolar = {};
const mockKayit = { invoke: [] as string[], rpc: [] as { ad: string; args: Record<string, unknown> }[], yaz: [] as { tablo: string; islem: string; satir: unknown }[], dosyaSil: [] as string[] };
// #293: verilirse bu tabloya yazma sunucu hatasıyla döner.
let mockYazmaHatasi: string | null = null;
// #868 KK3: verilirse hatalı yazma bu söz çözülene kadar bekler (gönderim sürerken kutuya yazılabilsin diye).
let mockYazmaBekle: Promise<void> | null = null;
// #797 KK1: verilirse bu tablodan okuma sunucu hatasıyla döner.
let mockOkumaHatasi: string | null = null;
function mockSorgu(tablo: string) {
  let tek = false;
  let yazma = false;
  const zincir: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_hedef, ad) {
        if (ad === 'then') {
          if (yazma && mockYazmaHatasi === tablo)
            return (coz: (v: unknown) => unknown) => (mockYazmaBekle ?? Promise.resolve()).then(() => ({ data: null, error: { message: 'hata', code: '500' } })).then(coz);
          if (!yazma && mockOkumaHatasi === tablo)
            return (coz: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: 'hata', code: '500' } }).then(coz);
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
        if (ad === 'insert' || ad === 'upsert' || ad === 'update') {
          return (satir: unknown) => {
            mockKayit.yaz.push({ tablo, islem: ad, satir });
            yazma = true;
            return zincir;
          };
        }
        return () => zincir;
      },
    },
  );
  return zincir;
}
// #248 Ş3: places-light cevabı (null → hata). Uydurma adlar.
let mockHafif: Record<string, { ad: string }> | null = null;
// #248 inceleme 3: her places-light isteğinin kimlikleri; `mockHafifBekle` verilirse cevap o çözülene kadar bekler.
let mockHafifIstekleri: string[][] = [];
let mockHafifBekle: Promise<void> | null = null;
const mockDb: Record<string, string> = { 'ChIJ-kursunlu': 'Kurşunlu Külliyesi', 'ChIJ-cib': 'Hacı Baba Çibörek' };
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => mockSorgu(tablo),
    rpc: async (ad: string, args: Record<string, unknown>) => {
      mockKayit.rpc.push({ ad, args });
      if (ad === 'icerik_mekan_bilgileri') {
        const ids = ((args.p_place_ids as string[]) ?? []).filter((id) => mockDb[id]);
        return { data: ids.map((id) => ({ place_id: id, ad: mockDb[id], kategori: 'restaurant', lat: 39.77, lng: 30.52, kapak_url: null, foto_yol: null })), error: null };
      }
      if (ad === 'sohbet_okunmamis') return { data: 2, error: null };
      if (ad === 'sohbet_okundu' || ad === 'degisikligi_geri_al') return { data: null, error: null };
      return { data: null, error: { message: `beklenmeyen rpc ${ad}` } };
    },
    functions: {
      invoke: async (ad: string, secenek?: { body?: { ids?: string[] } }) => {
        mockKayit.invoke.push(ad);
        if (ad === 'places-light') mockHafifIstekleri.push([...(secenek?.body?.ids ?? [])]);
        if (ad === 'places-light' && mockHafifBekle) await mockHafifBekle;
        if (ad === 'places-light' && mockHafif) {
          const yerler = (secenek?.body?.ids ?? []).filter((id) => mockHafif![id]).map((id) => ({ place_id: id, lat: 39.77, lng: 30.52, primary_type: 'restaurant', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null, ...mockHafif![id] }));
          return { data: { yerler }, error: null };
        }
        return { data: null, error: { message: 'Google isteği beklenmiyordu' } };
      },
    },
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: null, error: { message: 'yok' } }),
        remove: async (yollar: string[]) => {
          mockKayit.dosyaSil.push(...yollar);
          return { data: [], error: null };
        },
      }),
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
  },
}));

const IST = 'Europe/Istanbul';
const bugun = yerelTarih(new Date(), IST);
const dun = tarihEkle(bugun, -1);
const an = (tarih: string, saat: number, dk = 0) => yerelAn(tarih, saat * 60 + dk, IST).toISOString();
const mesaj = (id: string, user_id: string, created_at: string, ek: Record<string, unknown> = {}) => ({
  id,
  trip_id: 't1',
  user_id,
  tur: 'metin',
  metin: '',
  place_id: null,
  oylama_id: null,
  foto_yolu: null,
  created_at,
  silindi_at: null,
  ...ek,
});

function fikstur(): Tablolar {
  const baslangic = tarihEkle(bugun, 10);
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
    days: [1, 2].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(baslangic, i - 1), start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [
      { id: 'm1', trip_id: 't1', place_id: 'ChIJ-kursunlu', primary_type: 'mosque', lat: 39.78, lng: 30.52, google_fetched_at: '', default_minutes: 45, added_by: 'ben', note: null, created_at: '2026-10-01T00:00:00Z' },
      { id: 'm2', trip_id: 't1', place_id: 'ChIJ-cib', primary_type: 'restaurant', lat: 39.775, lng: 30.521, google_fetched_at: '', default_minutes: 45, added_by: 'ayse', note: null, created_at: '2026-10-02T00:00:00Z' },
    ],
    stops: [{ id: 'd1', trip_id: 't1', day_id: 'g2', place_ref: 'm1', order_key: 'a0', minutes: 45, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }],
    stays: [],
    members: [
      { trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' },
      { trip_id: 't1', user_id: 'ayse', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z' },
      { trip_id: 't1', user_id: 'mert', guest: false, display_name: 'Mert', role: 'member', joined_at: '2026-10-03T00:00:00Z' },
    ],
    profiles: [],
    oylar: [],
    sehirler: [],
    yerler: [],
    geziler: [],
    // Sorgu sırası: yeniden eskiye.
    mesajlar: [
      mesaj('k5', 'ben', an(bugun, 9, 10), { metin: 'Çibörek 🙋‍♀️' }),
      mesaj('k4', 'ayse', an(bugun, 9, 5), { tur: 'oylama', metin: 'Cumartesi akşam için oylama açtım:', oylama_id: 'o1' }),
      mesaj('k3', 'ayse', an(bugun, 9, 0), { tur: 'mekan', metin: 'Çibörek için burayı buldum 👇', place_id: 'ChIJ-cib' }),
      mesaj('k2', 'ben', an(dun, 18, 52), { metin: 'Bence de. Otel seçelim mi?' }),
      mesaj('k1', 'mert', an(dun, 18, 40), { metin: 'Cuma akşamı Odunpazarı’nda kalalım bence.' }),
    ],
    oylamalar: [
      {
        id: 'o1',
        trip_id: 't1',
        soru: 'Çibörek mi, balık mı?',
        kapanis_at: an(tarihEkle(bugun, 1), 12),
        olusturan: 'ayse',
        created_at: an(bugun, 9, 5),
        oylama_secenekleri: [
          { id: 'c', oylama_id: 'o1', sira: 1, metin: 'Çibörek · Hacı Baba', place_id: 'ChIJ-cib' },
          { id: 'b', oylama_id: 'o1', sira: 2, metin: 'Balık', place_id: null },
        ],
        oylama_oylari: [
          { secenek_id: 'c', user_id: 'ayse' },
          { secenek_id: 'c', user_id: 'ben' },
        ],
      },
    ],
    mesaj_okuma: [
      { user_id: 'ayse', son_okunan_at: an(bugun, 23, 59) },
      { user_id: 'mert', son_okunan_at: an(bugun, 23, 59) },
    ],
    changes: [
      { id: 11, user_id: 'ayse', entity: 'harcamalar', entity_id: 'h1', field: null, old: null, new: { id: 'h1', tl_kurus: 55000, olusturan: 'ayse' }, at: an(bugun, 8) },
      { id: 10, user_id: 'mert', entity: 'stops', entity_id: 'd1', field: 'day_id', old: 'g1', new: 'g2', at: an(dun, 18, 30) },
    ],
    harcamalar: [
      {
        id: 'h1',
        trip_id: 't1',
        aciklama: 'Çibörek',
        tutar_kurus: 55000,
        para_birimi: 'TRY',
        tl_kurus: 55000,
        kategori: 'yemek',
        odeyen_id: 'ayse',
        stop_id: null,
        fis_yolu: null,
        olusturan: 'ayse',
        created_at: an(bugun, 8),
        updated_at: an(bugun, 8),
        harcama_paylari: [
          { user_id: 'ben', pay_kurus: 18334 },
          { user_id: 'ayse', pay_kurus: 18333 },
          { user_id: 'mert', pay_kurus: 18333 },
        ],
      },
    ],
    odesmeler: [],
  };
}

const fetchSahte = jest.fn(async () => {
  throw new Error('ağ isteği beklenmiyordu');
});
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(async () => {
  await AsyncStorage.clear();
  mockYuklemeler.length = 0;
  mockYuklemeHatasi = false;
  mockYuklemeBekle = null;
  fetchSahte.mockClear();
  globalThis.fetch = fetchSahte as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockKayit.invoke = [];
  mockKayit.rpc = [];
  mockKayit.yaz = [];
  mockKayit.dosyaSil = [];
  mockTablolar = fikstur();
  mockHafif = null;
  mockCevrimdisi = false;
  mockYazmaHatasi = null;
  mockYazmaBekle = null;
  mockOkumaHatasi = null;
  mockFotoYolu = null;
  mockHafifIstekleri = [];
  mockHafifBekle = null;
  mockParametreler = {};
});
afterEach(() => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
});

function ciz(ekran: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(ekran, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
const sakinles = async (qc: QueryClient) => {
  await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
  await new Promise((c) => setTimeout(c, 10));
  await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
};

describe('#780 Sohbette yol kartı', () => {
  const yolMesaji = (ek: Record<string, unknown> = {}) => mesaj('y1', 'ayse', an(bugun, 9, 30), { tur: 'yol', metin: 'Nasıl gidelim?', ...ek });

  it('KK1–KK2, KK4–KK5: oylu kart — oy sırasıyla satırlar, liderde açık dolgu, N/M, özet etiketi; dokununca yol ekranı; Google isteği yok', async () => {
    mockTablolar.mesajlar = [yolMesaji(), ...mockTablolar.mesajlar];
    mockTablolar.yol_oylari = [
      { user_id: 'mert', secenek: 'tren', updated_at: '2026-11-30T08:00:00Z' },
      { user_id: 'ayse', secenek: 'araba', updated_at: '2026-11-30T08:01:00Z' },
      { user_id: 'ben', secenek: 'araba', updated_at: '2026-11-30T08:02:00Z' },
      // Ayrılmış üyenin oyu sayılmaz.
      { user_id: 'eski', secenek: 'otobus', updated_at: '2026-11-30T08:03:00Z' },
    ];
    const { getByText, getByTestId, queryByTestId, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('YOL OYLAMASI'));
    await sakinles(qc);
    await waitFor(() => getByText('3/3 kişi oy verdi'));
    expect(getByText('Seçeneklere bak')).toBeTruthy();
    const kart = getByTestId('yol-sohbet-karti');
    // Sıra: Araba (2) önde, Hızlı tren (1) arkada; otobüs satırı yok.
    const adlar = within(kart).getAllByText(/^(Araba|Hızlı tren|Otobüs|Uçak)$/).map((e) => e.props.children);
    expect(adlar).toEqual(['Araba', 'Hızlı tren']);
    expect(queryByTestId('yol-sohbet-satir-otobus')).toBeNull();
    const stil = (tur: string) => StyleSheet.flatten(getByTestId(`yol-sohbet-dolgu-${tur}`).props.style) as { width: string; backgroundColor: string };
    expect(stil('araba')).toMatchObject({ width: '67%', backgroundColor: '#c9d2f2' });
    expect(stil('tren')).toMatchObject({ width: '33%', backgroundColor: '#dde3f6' });
    // Balon metni çizilmez (kart başlığı tek "Nasıl gidelim?").
    expect(within(kart).getByText('Nasıl gidelim?')).toBeTruthy();
    // #797 KK2: diğer mesajlar gibi ad ve saatle.
    const dugme = getByLabelText(/^Ayşe.*: Nasıl gidelim\? Araba 2 oy, Hızlı tren 1 oy, 09:30$/);
    fireEvent.press(dugme);
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/yol', params: { id: 't1' } });
    // KK5: route-legs ya da başka Edge Function çağrısı yok.
    expect(mockKayit.invoke).toEqual([]);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('KK3: oy yoksa satır yok, "Henüz oy yok"', async () => {
    mockTablolar.mesajlar = [yolMesaji(), ...mockTablolar.mesajlar];
    mockTablolar.yol_oylari = [];
    const { getByText, getByTestId, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('YOL OYLAMASI'));
    await sakinles(qc);
    const kart = getByTestId('yol-sohbet-karti');
    expect(within(kart).getByText('Henüz oy yok')).toBeTruthy();
    expect(within(kart).queryByTestId(/^yol-sohbet-satir-/)).toBeNull();
    expect(getByLabelText(/^Ayşe.*: Nasıl gidelim\? Henüz oy yok, 09:30$/)).toBeTruthy();
  });

  it('#797 KK1: oylar okunamazsa "Oylar yüklenemedi"; kart yine yol ekranını açar', async () => {
    mockTablolar.mesajlar = [yolMesaji(), ...mockTablolar.mesajlar];
    mockOkumaHatasi = 'yol_oylari';
    const { getByText, getByTestId, getByLabelText } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('YOL OYLAMASI'));
    // İki yeniden deneme (1 sn + 2 sn) sonra hata.
    await waitFor(() => expect(within(getByTestId('yol-sohbet-karti')).getByText('Oylar yüklenemedi')).toBeTruthy(), { timeout: 8000 });
    expect(within(getByTestId('yol-sohbet-karti')).queryByText('Henüz oy yok')).toBeNull();
    fireEvent.press(getByLabelText(/^Ayşe.*: Nasıl gidelim\? Oylar yüklenemedi, 09:30$/));
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/yol', params: { id: 't1' } });
  }, 15000);

  it('#797 KK2 · KK3: kendi yol kartında "Sen" okunur; ipucu yol ve silme ipucunu birlikte söyler', async () => {
    mockTablolar.mesajlar = [mesaj('y2', 'ben', an(bugun, 9, 30), { tur: 'yol', metin: 'Nasıl gidelim?' }), ...mockTablolar.mesajlar];
    mockTablolar.yol_oylari = [];
    const { getByText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('YOL OYLAMASI'));
    await sakinles(qc);
    const kart = getByLabelText('Sen: Nasıl gidelim? Henüz oy yok, 09:30');
    expect(kart.props.accessibilityHint).toBe('Yol seçeneklerini açar. Uzun basınca mesajı silebilirsin');
  });

  it('KK5b: silinmiş yol mesajı "silindi" balonu; kart yok, oylar sorulmaz', async () => {
    mockTablolar.mesajlar = [yolMesaji({ silindi_at: an(bugun, 9, 40) }), ...mockTablolar.mesajlar];
    mockTablolar.yol_oylari = [{ user_id: 'ayse', secenek: 'araba', updated_at: '2026-11-30T08:01:00Z' }];
    const { getByText, queryByText, queryByTestId, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    expect(queryByTestId('yol-sohbet-karti')).toBeNull();
    expect(queryByText('YOL OYLAMASI')).toBeNull();
    expect(getByText('Bu mesaj silindi')).toBeTruthy();
    expect(qc.getQueryCache().find({ queryKey: ['yol-oylari', 't1'] })?.state.fetchStatus ?? 'idle').toBe('idle');
    expect(qc.getQueryCache().find({ queryKey: ['yol-oylari', 't1'] })?.state.dataUpdatedAt ?? 0).toBe(0);
  });
});

describe('#184 Sohbet ekranı', () => {
  it('KK1–KK4: tarih ayraçları, balonlar, okundu, mekan kartı, oylama, gri sistem satırları; açılınca okundu — Google isteği yok', async () => {
    const { getByText, getAllByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    // Ad sorgusu (icerik_mekan_bilgileri) çizimden sonra gelir.
    await waitFor(() => getByText('Hacı Baba Çibörek'));
    expect(getByText('Dün')).toBeTruthy();
    expect(getByText('Bugün')).toBeTruthy();
    expect(getByText('Cuma akşamı Odunpazarı’nda kalalım bence.')).toBeTruthy();
    // Kendi mesajlarım: herkes okudu.
    expect(getAllByText(/· okundu$/)).toHaveLength(2);
    // KK2: mekan kartı adı DB'den, listede.
    expect(getByText('Hacı Baba Çibörek')).toBeTruthy();
    expect(getByText(/^Restoran/)).toBeTruthy();
    expect(getByText('Listede')).toBeTruthy();
    // KK3: oylama — sayılar, oy vermeyen, kapanış, kazanan mekan listede ama planda değil → Plana ekle.
    expect(getByText("Mert oy vermedi · yarın 12:00'de kapanır")).toBeTruthy();
    expect(getByText('Plana ekle')).toBeTruthy();
    // KK4: sistem satırları (changes) + KK5 harcama satırı "payın". Ayrı sorgulardan gelir;
    // CI yükünde `sakinles`'ten sonra başlayabildikleri için beklenir.
    await waitFor(() => getByText(/Kurşunlu Külliyesi mekanını 2\. güne taşıdı/), { timeout: 4000 });
    await waitFor(() => getByText(/550 ₺ harcama ekledi · payın 183,34 ₺/), { timeout: 4000 });
    // KK8: açılınca okundu.
    expect(mockKayit.rpc.some((r) => r.ad === 'sohbet_okundu')).toBe(true);
    expect(mockKayit.invoke).toEqual([]);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  // #1273 KK2: il listesinden (#401) eklenen yerin tipi boş; yer kartının alt satırı "Mekan" yazıyordu.
  it('#1273 KK2: il listesindeki yerin kartında tür listedeki kategori ("Yemek"), "Mekan" değil; ad listedeki ad', async () => {
    mockTablolar.places = (mockTablolar.places as { place_id: string }[]).map((p) => (p.place_id === 'ChIJ-cib' ? { ...p, primary_type: null } : p));
    mockTablolar.il_oneriler = [
      { id: 'i1', sira: 1, ad: 'Çibörekçi İl Listesi', kategori: 'yemek', ilce: null, merkeze_km: null, neden: null, place_id: 'ChIJ-cib', primary_type: null, lat: 39.775, lng: 30.521 },
    ];
    const { getByText, getAllByText, queryAllByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    await waitFor(() => expect(getAllByText('Çibörekçi İl Listesi').length).toBeGreaterThan(0));
    expect(getByText(/^Yemek/)).toBeTruthy();
    // Tek "Mekan" yazısı giriş çubuğundaki ek düğmesi (sohbet.ek.mekan); kartın alt satırı değil.
    expect(queryAllByText(/^Mekan/).map((x) => x.props.children)).toEqual([t('sohbet.ek.mekan')]);
    expect(mockKayit.invoke).toEqual([]);
  });

  it('KK7: mesaj gönderilir; KK3: seçeneğe dokununca oy (tek oy, değiştirilebilir); KK4: sistem satırından Geri al', async () => {
    const { getByText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), '  Selam  ');
    fireEvent.press(getByLabelText('Gönder'));
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(true));
    expect(mockKayit.yaz.find((y) => y.tablo === 'mesajlar')).toEqual({ tablo: 'mesajlar', islem: 'insert', satir: { trip_id: 't1', tur: 'metin', metin: 'Selam' } });

    fireEvent.press(getByLabelText('Balık, 0 oy'));
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'oylama_oylari')).toBe(true));
    expect(mockKayit.yaz.find((y) => y.tablo === 'oylama_oylari')).toEqual({ tablo: 'oylama_oylari', islem: 'upsert', satir: { oylama_id: 'o1', trip_id: 't1', secenek_id: 'b', user_id: 'ben' } });

    fireEvent.press(within(getByText(/Kurşunlu Külliyesi mekanını 2\. güne taşıdı/)).getByText('Geri al'));
    await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'degisikligi_geri_al')).toBe(true));
    expect(mockKayit.rpc.find((r) => r.ad === 'degisikligi_geri_al')!.args).toEqual({ c: 10 });
  });

  it('#188: uygulama arka plandayken okundu işaretlenmez; öne gelince işaretlenir', async () => {
    const dinleyiciler: ((d: AppStateStatus) => void)[] = [];
    const eskiDurum = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true, writable: true });
    // RN'nin jest kurulumu addEventListener'ı zaten jest.fn yapar; spyOn onu sarmaz (mockRestore uygulamasını siler) — elle değiştir.
    const asil = AppState.addEventListener;
    AppState.addEventListener = ((_tur: string, cb: (d: AppStateStatus) => void) => {
      dinleyiciler.push(cb);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener;
    try {
      const { getByText, qc } = ciz(<SohbetSekmesi />);
      await waitFor(() => getByText('Çibörek mi, balık mı?'));
      await sakinles(qc);
      expect(mockKayit.rpc.some((r) => r.ad === 'sohbet_okundu')).toBe(false);
      act(() => dinleyiciler.forEach((d) => d('active')));
      await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'sohbet_okundu')).toBe(true));
    } finally {
      AppState.addEventListener = asil;
      Object.defineProperty(AppState, 'currentState', { value: eskiDurum, configurable: true, writable: true });
    }
  });

  it('#188: fotoğraflı mesaj silinince kovadaki dosya da silinir', async () => {
    mockTablolar.mesajlar = [mesaj('k6', 'ben', an(bugun, 9, 20), { tur: 'foto', metin: 'Manzara', foto_yolu: 't1/manzara.jpg' }), ...mockTablolar.mesajlar];
    const { getByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Manzara'));
    await sakinles(qc);
    fireEvent(getByText('Manzara'), 'longPress');
    fireEvent.press(getByText('Mesajı sil'));
    await waitFor(() => expect(mockKayit.dosyaSil).toEqual(['t1/manzara.jpg']));
    expect(mockKayit.yaz.find((y) => y.tablo === 'mesajlar')?.islem).toBe('update');
  });

  it('#383 KK4: silinmiş hesabın (changes.user_id boş) gri sistem satırı "Ayrılan üye" der, "Biri" değil', async () => {
    mockTablolar.changes = [{ ...(mockTablolar.changes[1] as Record<string, unknown>), user_id: null }];
    const { getByText, queryByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    await waitFor(() => getByText(/Kurşunlu Külliyesi mekanını 2\. güne taşıdı/), { timeout: 4000 });
    expect(getByText('Ayrılan üye')).toBeTruthy();
    expect(queryByText('Biri')).toBeNull();
  });

  it('#383: yazanı silinmiş mesajın (mesajlar.user_id boş) balonunda ad "Ayrılan üye", "Biri" değil', async () => {
    mockTablolar.changes = [];
    mockTablolar.mesajlar = [mesaj('k383', null as unknown as string, an(bugun, 9, 20), { metin: 'Eski bir mesaj' }), ...mockTablolar.mesajlar];
    const { getByText, queryByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Eski bir mesaj'));
    await sakinles(qc);
    expect(getByText('Ayrılan üye')).toBeTruthy();
    expect(queryByText('Biri')).toBeNull();
  });
});


// #248 inceleme 2 (UX Ş3): mekan seçeneğinin metni boş; ad listedeki mekan için de places-light'tan canlı gelir.
describe('#248 Ş3 oylama seçenek adları', () => {
  const ikiRestoran = () => {
    mockTablolar.places.push(
      { id: 'm3', trip_id: 't1', place_id: 'ChIJ-r1', primary_type: 'restaurant', lat: 39.77, lng: 30.52, google_fetched_at: '', default_minutes: 75, added_by: 'ben', note: null, created_at: '2026-10-03T00:00:00Z' },
      { id: 'm4', trip_id: 't1', place_id: 'ChIJ-r2', primary_type: 'restaurant', lat: 39.77, lng: 30.53, google_fetched_at: '', default_minutes: 75, added_by: 'ben', note: null, created_at: '2026-10-04T00:00:00Z' },
    );
    (mockTablolar.oylamalar[0] as { oylama_secenekleri: unknown[] }).oylama_secenekleri = [
      { id: 'x1', oylama_id: 'o1', sira: 1, metin: '', place_id: 'ChIJ-r1' },
      { id: 'x2', oylama_id: 'o1', sira: 2, metin: '', place_id: 'ChIJ-r2' },
    ];
    (mockTablolar.oylamalar[0] as { oylama_oylari: unknown[] }).oylama_oylari = [];
  };

  it('soğuk açılış, Sohbet: listedeki mekanların adı places-light\'tan gelir (tek istek); erişilebilirlik etiketi adı okur', async () => {
    ikiRestoran();
    mockHafif = { 'ChIJ-r1': { ad: 'Lokanta Bir' }, 'ChIJ-r2': { ad: 'Lokanta İki' } };
    const { getByText, getByLabelText, queryByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Lokanta Bir'));
    await sakinles(qc);
    expect(getByText('Lokanta İki')).toBeTruthy();
    expect(getByLabelText('Lokanta Bir, 0 oy')).toBeTruthy();
    expect(queryByText('Restoran')).toBeNull();
    expect(mockKayit.invoke.filter((a) => a === 'places-light')).toHaveLength(1);
  });

  it('adı bizim içeriğimizde olan mekan seçeneği için Google isteği yok', async () => {
    (mockTablolar.oylamalar[0] as { oylama_secenekleri: unknown[] }).oylama_secenekleri = [
      { id: 'x1', oylama_id: 'o1', sira: 1, metin: '', place_id: 'ChIJ-cib' },
      { id: 'x2', oylama_id: 'o1', sira: 2, metin: 'Balık', place_id: null },
    ];
    const { getAllByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getAllByText('Hacı Baba Çibörek'));
    await sakinles(qc);
    expect(mockKayit.invoke).toEqual([]);
  });

  it('ad çekilemezse aynı kategori numaralanır: "Restoran 1 / Restoran 2"', async () => {
    ikiRestoran();
    const sohbet = ciz(<SohbetSekmesi />);
    await waitFor(() => sohbet.getByText('Restoran 1'), { timeout: 4000 });
    await sakinles(sohbet.qc);
    expect(sohbet.getByText('Restoran 2')).toBeTruthy();
    expect(sohbet.queryByText('…')).toBeNull();
  });

  it('Sohbet: listede olmayan oylama mekanı için tek places-light isteği', async () => {
    (mockTablolar.oylamalar[0] as { oylama_secenekleri: unknown[] }).oylama_secenekleri = [
      { id: 'x1', oylama_id: 'o1', sira: 1, metin: '', place_id: 'ChIJ-disari' },
      { id: 'x2', oylama_id: 'o1', sira: 2, metin: 'Balık', place_id: null },
    ];
    mockHafif = { 'ChIJ-disari': { ad: 'Dışarıdaki Lokanta' } };
    const { getByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Dışarıdaki Lokanta'));
    await sakinles(qc);
    expect(mockHafifIstekleri.filter((ids) => ids.includes('ChIJ-disari'))).toHaveLength(1);
  });

  // Madde 3: ad yüklenirken seçenek "…" görünür, oylanamaz; ekran okuyucu "Yükleniyor" okur.
  it('ad yüklenirken seçenek oylanamaz ve "Yükleniyor" okunur', async () => {
    ikiRestoran();
    mockHafif = { 'ChIJ-r1': { ad: 'Lokanta Bir' }, 'ChIJ-r2': { ad: 'Lokanta İki' } };
    let birak: () => void = () => undefined;
    mockHafifBekle = new Promise<void>((c) => (birak = c));
    const { getByText, getAllByLabelText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => expect(getAllByLabelText('Yükleniyor')).toHaveLength(2));
    const secenek = getAllByLabelText('Yükleniyor')[0];
    expect(secenek.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, busy: true }));
    fireEvent.press(secenek);
    expect(mockKayit.yaz.some((y) => y.tablo === 'oylama_oylari')).toBe(false);
    await act(async () => birak());
    await waitFor(() => getByText('Lokanta Bir'));
    await sakinles(qc);
    expect(getByLabelText('Lokanta Bir, 0 oy').props.accessibilityState).toEqual(expect.objectContaining({ disabled: false }));
  });
});

describe('#293 çevrimdışı: sohbet ekranı ve oylama adları', () => {
  const ikiRestoran = () => {
    mockTablolar.places.push(
      { id: 'm3', trip_id: 't1', place_id: 'ChIJ-r1', primary_type: 'restaurant', lat: 39.77, lng: 30.52, google_fetched_at: '', default_minutes: 75, added_by: 'ben', note: null, created_at: '2026-10-03T00:00:00Z' },
      { id: 'm4', trip_id: 't1', place_id: 'ChIJ-r2', primary_type: 'restaurant', lat: 39.77, lng: 30.53, google_fetched_at: '', default_minutes: 75, added_by: 'ben', note: null, created_at: '2026-10-04T00:00:00Z' },
    );
    (mockTablolar.oylamalar[0] as { oylama_secenekleri: unknown[] }).oylama_secenekleri = [
      { id: 'x1', oylama_id: 'o1', sira: 1, metin: '', place_id: 'ChIJ-r1' },
      { id: 'x2', oylama_id: 'o1', sira: 2, metin: '', place_id: 'ChIJ-r2' },
    ];
    (mockTablolar.oylamalar[0] as { oylama_oylari: unknown[] }).oylama_oylari = [];
  };
  const oturumdaGoogleAdi = () =>
    hafifOnbellek.yaz(
      [{ place_id: 'ChIJ-r1', ad: 'Lokanta Bir', lat: 39.77, lng: 30.52, primary_type: 'restaurant', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null }],
      'pro',
    );

  it('KK5: en üstte 23c şeridi; giriş kutusu, gönder ve dört ek pasif, "Bağlantı yok" ipucuyla', async () => {
    mockCevrimdisi = true;
    const { getByText, getByLabelText, getByRole, queryByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText(/Çevrimdışı · son güncelleme/));
    await sakinles(qc);
    expect(getByText('Plan okunur; bağlanınca kendiliğinden yenilenir')).toBeTruthy();
    const giris = getByLabelText('Mesaj yaz…');
    expect(giris.props.editable).toBe(false);
    const gonder = getByLabelText('Gönder');
    expect(gonder.props.accessibilityState?.disabled).toBe(true);
    expect(gonder.props.accessibilityHint).toBe('Bağlantı yok');
    fireEvent.press(gonder);
    expect(mockKayit.yaz).toEqual([]);
    // Ekler de pasif: iyimser balon "gönderildi" gibi görünüp sonra düşmesin.
    for (const ad of ['Mekan', 'Oylama', 'Fotoğraf', 'Harcama']) {
      const ek = getByRole('button', { name: ad });
      expect(ek.props.accessibilityState?.disabled).toBe(true);
      expect(ek.props.accessibilityHint).toBe('Bağlantı yok');
      fireEvent.press(ek);
    }
    expect(queryByText('Mekan ara')).toBeNull();
    expect(mockKayit.yaz).toEqual([]);
  });

  it('mekan paylaşımı düşerse yazılan not geri gelir', async () => {
    mockYazmaHatasi = 'mesajlar';
    const { getByText, getByLabelText, getByRole, getAllByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Buraya gidelim');
    fireEvent.press(getByRole('button', { name: 'Mekan' }));
    await waitFor(() => getByLabelText('Mekan ara'));
    const satirlar = getAllByText('Kurşunlu Külliyesi');
    fireEvent.press(satirlar[satirlar.length - 1]);
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(true));
    await waitFor(() => expect(getByLabelText('Mesaj yaz…').props.value).toBe('Buraya gidelim'));
  });

  it('#868 KK3: metin gönderimi düşerse bu arada kutuya yazılan yeni metin silinmez; kutu boşsa eski metin geri gelir', async () => {
    mockYazmaHatasi = 'mesajlar';
    let birak = () => {};
    mockYazmaBekle = new Promise<void>((c) => (birak = c));
    const { getByText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    const kutu = () => getByLabelText('Mesaj yaz…');
    fireEvent.changeText(kutu(), 'İlk mesaj');
    fireEvent.press(getByLabelText('Gönder'));
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(true));
    expect(kutu().props.value).toBe('');
    // Gönderim sürerken yeni metin yazıldı; hata gelince bu metin kalır.
    fireEvent.changeText(kutu(), 'Yeni metin');
    await act(async () => birak());
    await sakinles(qc);
    expect(kutu().props.value).toBe('Yeni metin');

    // Kutu boşken düşerse gönderilen metin geri gelir (bugünkü davranış).
    mockYazmaBekle = null;
    fireEvent.changeText(kutu(), 'İkinci mesaj');
    fireEvent.press(getByLabelText('Gönder'));
    await waitFor(() => expect(kutu().props.value).toBe('İkinci mesaj'));
  });

  it('fotoğraf gönderimi düşerse yazılan not kaybolmaz (önizlemede ve ana kutuda), yüklenen dosya silinir', async () => {
    mockYazmaHatasi = 'mesajlar';
    mockFotoYolu = 't1/deneme.jpg';
    const { getByText, getByLabelText, getByRole, getByTestId, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Manzaraya bakın');
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    // #227: yazılan metin önizlemenin notuna geçer; Gönder'e basılınca gider.
    await waitFor(() => expect(getByLabelText('Not').props.value).toBe('Manzaraya bakın'));
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(true));
    await waitFor(() => expect(mockKayit.dosyaSil).toEqual(['t1/deneme.jpg']));
    // #775 KK2: önizleme açık kalır, not orada; ana kutu hiç boşalmadı.
    expect(getByLabelText('Not').props.value).toBe('Manzaraya bakın');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Manzaraya bakın');
  });

  it('KK5: bağlantı varken şerit yok, giriş açık', async () => {
    const { getByText, queryByText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Cumartesi akşam için oylama açtım:'));
    await sakinles(qc);
    expect(queryByText(/Çevrimdışı/)).toBeNull();
    expect(getByLabelText('Mesaj yaz…').props.editable).toBe(true);
  });

  it('KK4: Sohbet, çevrimdışı: oturumdaki Google adı gösterilmez, istek gitmez; kategori numaralanır', async () => {
    ikiRestoran();
    oturumdaGoogleAdi();
    mockHafif = { 'ChIJ-r1': { ad: 'Lokanta Bir' }, 'ChIJ-r2': { ad: 'Lokanta İki' } };
    mockCevrimdisi = true;
    const { getByText, queryByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Restoran 1'), { timeout: 4000 });
    await sakinles(qc);
    expect(getByText('Restoran 2')).toBeTruthy();
    expect(queryByText(/Lokanta/)).toBeNull();
    expect(queryByText('…')).toBeNull();
    expect(mockKayit.invoke).toEqual([]);
  });

});

describe('#230 KK2: Sohbette iste', () => {
  afterEach(() => {
    mockParametreler = {};
  });
  it('hazır metin yazı alanına gelir, gönderilmez; parametre silinir', async () => {
    mockParametreler = { id: 't1', taslak: "Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?" };
    const { getByText, getByLabelText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Cumartesi akşam için oylama açtım:'));
    await sakinles(qc);
    expect(getByLabelText('Mesaj yaz…').props.value).toBe("Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?");
    expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(false);
    const { router } = jest.requireMock<{ router: { setParams: jest.Mock } }>('expo-router');
    expect(router.setParams).toHaveBeenCalledWith({ taslak: undefined });
  });
  it('#779 KK4: hazır metin gelince yazı alanı odaklanır', async () => {
    const odak = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus');
    mockParametreler = { id: 't1', taslak: 'Hazır metin' };
    const { getByText, qc } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Cumartesi akşam için oylama açtım:'));
    await sakinles(qc);
    await waitFor(() => expect(odak).toHaveBeenCalled());
    odak.mockRestore();
  });
  it('yarım yazılmış metin ezilmez; hazır metin altına yeni satırla eklenir (#779 KK1)', async () => {
    const { getByText, getByLabelText, qc, rerender } = ciz(<SohbetSekmesi />);
    await waitFor(() => getByText('Cumartesi akşam için oylama açtım:'));
    await sakinles(qc);
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Selam');
    mockParametreler = { id: 't1', taslak: 'Hazır metin' };
    rerender(<SohbetSekmesi />);
    await waitFor(() => expect(getByLabelText('Mesaj yaz…').props.value).toBe('Selam\nHazır metin'));
  });
});

/** En yakın Modal atası (geri tuşu = onRequestClose). */
function modalAtasi(o: ReactTestInstance | null): () => void {
  for (let d = o; d; d = d.parent) if (typeof d.props.onRequestClose === 'function') return d.props.onRequestClose as () => void;
  throw new Error('Modal yok');
}

describe('#227 fotoğraf önizleme, Geri al, basılı tut ipucu', () => {
  // Yükleme ve mesaj sözleri çözülene kadar bekle (önizleme mesaj yazılınca kapanır).
  const bekle = () =>
    act(async () => {
      await new Promise((c) => setTimeout(c, 50));
    });
  const hazir = async () => {
    const r = ciz(<SohbetSekmesi />);
    await waitFor(() => r.getByText('Çibörek mi, balık mı?'));
    await sakinles(r.qc);
    return r;
  };

  it('KK1: seçilen fotoğraf önizlemede açılır; Vazgeç hiçbir şey yüklemez ve göndermez', async () => {
    mockFotoYolu = 't1/kare.jpg';
    const { getByRole, getByText, getByLabelText, queryByLabelText } = await hazir();
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'yarım kalan');
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Vazgeç'));
    expect(getByText("Eskişehir Gezisi'ne gönder")).toBeTruthy();
    expect(getByLabelText('Seçilen fotoğraf')).toBeTruthy();
    expect(getByLabelText('Not').props.placeholder).toBe('Not ekle…');
    // Önizleme açıkken yükleme başlamamış.
    expect(mockYuklemeler).toEqual([]);
    fireEvent.press(getByLabelText('Vazgeç'));
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    expect(mockYuklemeler).toEqual([]);
    expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(false);
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('yarım kalan');
  });

  it('KK1–KK3: Gönder yükler, not mesajla gider; 5 sn "Fotoğraf gönderildi · Geri al"; Geri al mesajı ve dosyayı siler', async () => {
    mockFotoYolu = 't1/gol.jpg';
    const { getByRole, getByText, getByLabelText, getByTestId, queryByText, queryByLabelText } = await hazir();
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Not'));
    fireEvent.changeText(getByLabelText('Not'), '  Göl kenarı ');
    fireEvent.press(getByTestId('foto-gonder'));
    // Yükleme ve mesaj sözleri çözülene kadar bekle (#775 KK2: önizleme mesaj yazılınca kapanır).
    await act(async () => {
      await new Promise((c) => setTimeout(c, 50));
    });
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    await waitFor(() => expect(mockKayit.yaz.find((y) => y.tablo === 'mesajlar')).toEqual({ tablo: 'mesajlar', islem: 'insert', satir: { trip_id: 't1', tur: 'foto', foto_yolu: 't1/gol.jpg', metin: 'Göl kenarı' } }));
    expect(mockYuklemeler).toEqual(['t1/gol.jpg']);
    await waitFor(() => getByText('Fotoğraf gönderildi'));
    expect(FOTO_GERI_AL_MS).toBe(5000);
    // Bildirimdeki Geri al (sistem satırlarında da "Geri al" var).
    const bildirim = getByText('Fotoğraf gönderildi').parent!.parent!;
    fireEvent.press(within(bildirim).getByRole('button', { name: 'Geri al' }));
    await waitFor(() => expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar' && y.islem === 'update')).toBe(true));
    await waitFor(() => expect(mockKayit.dosyaSil).toEqual(['t1/gol.jpg']));
    expect(queryByText('Fotoğraf gönderildi')).toBeNull();
  });

  it('çift dokunuş tek yükleme ve tek mesaj; yükleme düşerse önizleme açık kalır, hata orada görünür', async () => {
    mockFotoYolu = 't1/cift.jpg';
    mockYuklemeHatasi = true;
    const { getByRole, getByText, getByLabelText, getByTestId } = await hazir();
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Not'));
    fireEvent.changeText(getByLabelText('Not'), 'Göl');
    fireEvent.press(getByTestId('foto-gonder'));
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => getByText('Fotoğraf yüklenemedi. Tekrar dener misin?'));
    expect(mockYuklemeler).toEqual(['t1/cift.jpg']);
    // Fotoğraf ve not kaybolmadı; tekrar denenebilir.
    expect(getByLabelText('Vazgeç')).toBeTruthy();
    expect(getByLabelText('Not').props.value).toBe('Göl');
    mockYuklemeHatasi = false;
    fireEvent.press(getByTestId('foto-gonder'));
    fireEvent(getByLabelText('Not'), 'submitEditing');
    await waitFor(() => expect(mockKayit.yaz.filter((y) => y.tablo === 'mesajlar' && y.islem === 'insert')).toHaveLength(1));
    expect(mockYuklemeler).toEqual(['t1/cift.jpg', 't1/cift.jpg']);
  });

  it('#775 KK2: mesaj yazılamazsa önizleme açık kalır, hata orada; dosya silinir, yeni deneme yeniden yükler', async () => {
    mockFotoYolu = 't1/tekrar.jpg';
    mockYazmaHatasi = 'mesajlar';
    const { getByRole, getByText, getByLabelText, getByTestId, queryByLabelText } = await hazir();
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Not'));
    fireEvent.changeText(getByLabelText('Not'), 'Köprü');
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => getByText('Gönderilemedi. Bağlantını kontrol edip tekrar dene.'));
    await waitFor(() => expect(mockKayit.dosyaSil).toEqual(['t1/tekrar.jpg']));
    expect(getByLabelText('Vazgeç')).toBeTruthy();
    expect(getByLabelText('Seçilen fotoğraf')).toBeTruthy();
    expect(getByLabelText('Not').props.value).toBe('Köprü');
    mockYazmaHatasi = null;
    await waitFor(() => expect(getByTestId('foto-gonder').props.accessibilityState?.disabled).toBe(false));
    fireEvent.press(getByTestId('foto-gonder'));
    await bekle();
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    expect(mockYuklemeler).toEqual(['t1/tekrar.jpg', 't1/tekrar.jpg']);
  });

  it('#775 KK3: ana kutu yalnız not ön dolumla aynıysa boşalır; değiştirilen ya da silinen notta metin kalır', async () => {
    mockFotoYolu = 't1/kutu.jpg';
    const { getByRole, getByLabelText, getByTestId, queryByLabelText } = await hazir();
    const gonder = async (yeniNot: string | null) => {
      fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
      await waitFor(() => getByLabelText('Not'));
      if (yeniNot !== null) fireEvent.changeText(getByLabelText('Not'), yeniNot);
      fireEvent.press(getByTestId('foto-gonder'));
      await bekle();
      await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    };
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Akşam buluşalım');
    await gonder('Göl');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
    await gonder('');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
    await gonder(null);
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('');
  });

  it('#775 KK1: ipucu balonun basılabilir alanının dışında; ipucuna uzun basmak silme menüsünü açmaz', async () => {
    const { getByRole, getByText, queryByText } = await hazir();
    const ipucu = await waitFor(() => getByText('Kendi mesajını silmek için basılı tut.'));
    // Atalarında uzun basma dinleyen öge yok.
    for (let o: typeof ipucu | null = ipucu; o; o = o.parent) expect(o.props.onLongPress).toBeUndefined();
    fireEvent(ipucu, 'longPress');
    expect(queryByText('Mesajı sil')).toBeNull();
    // #785 KK1: hiçbir ata ipucuyu tek odakta gruplamıyor; Tamam ayrı odak.
    for (let o = ipucu.parent; o; o = o.parent) if (typeof o.type === 'string') expect(o.props.accessible).not.toBe(true);
    expect(getByRole('button', { name: 'Tamam' })).toBeTruthy();
  });

  it('#298 KK8: yükleme sürerken kutuya gelen metin, yükleme bitince silinmez; gelmezse kutu boşalır', async () => {
    mockFotoYolu = 't1/uzun.jpg';
    let bitir: () => void = () => undefined;
    mockYuklemeBekle = new Promise<void>((c) => (bitir = c));
    const { getByRole, getByLabelText, getByTestId, queryByLabelText, rerender } = await hazir();
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Göl kenarı');
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => expect(getByLabelText('Not').props.value).toBe('Göl kenarı'));
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => expect(mockYuklemeler).toEqual(['t1/uzun.jpg']));
    // Yükleme sürüyor; bu sırada "Sohbette iste" hazır metni ana kutuya eklendi.
    mockParametreler = { id: 't1', taslak: 'Yarın sabah' };
    rerender(<SohbetSekmesi />);
    await waitFor(() => expect(getByLabelText('Mesaj yaz…').props.value).toContain('Yarın sabah'));
    const yazilan = getByLabelText('Mesaj yaz…').props.value as string;
    await act(async () => bitir());
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    await bekle();
    expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(true);
    expect(getByLabelText('Mesaj yaz…').props.value).toBe(yazilan);

    // Kutuya bir şey gelmediyse eskisi gibi boşalır.
    mockParametreler = { id: 't1' };
    rerender(<SohbetSekmesi />);
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Köprü');
    mockYuklemeBekle = new Promise<void>((c) => (bitir = c));
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => expect(getByLabelText('Not').props.value).toBe('Köprü'));
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => expect(mockYuklemeler).toHaveLength(2));
    await act(async () => bitir());
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('');
  });

  it('#785 KK2–KK3: yazma hatasından sonra Vazgeç, önizlemede değiştirilen notu ana kutuya aktarır (kutu boşsa ya da hâlâ ön dolumsa)', async () => {
    mockFotoYolu = 't1/vazgec.jpg';
    mockYazmaHatasi = 'mesajlar';
    const { getByRole, getByText, getByLabelText, getByTestId, queryByLabelText } = await hazir();
    const hataSonrasiVazgec = async (not: string) => {
      fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
      await waitFor(() => getByLabelText('Not'));
      fireEvent.changeText(getByLabelText('Not'), not);
      fireEvent.press(getByTestId('foto-gonder'));
      await waitFor(() => getByText('Gönderilemedi. Bağlantını kontrol edip tekrar dene.'));
      await waitFor(() => expect(getByLabelText('Vazgeç').props.accessibilityState?.disabled).toBe(false));
      fireEvent.press(getByLabelText('Vazgeç'));
      await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    };
    // Ana kutu boş: hata → not değişti → Vazgeç → not ana kutuda.
    await hataSonrasiVazgec('  Köprüde gün batımı ');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Köprüde gün batımı');
    // Ana kutu hâlâ ön dolum: not ön dolumdan türedi, yerine geçer.
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Akşam');
    await hataSonrasiVazgec('Akşam buluşalım');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
  });

  it('#785 KK2: ana kutuda başka metin varsa ezilmez; yükleme hatasında ve geri tuşunda da aynı', async () => {
    mockFotoYolu = 't1/yukleme.jpg';
    mockYuklemeHatasi = true;
    const { getByRole, getByText, getByLabelText, getByTestId, queryByLabelText, rerender } = await hazir();
    // Yükleme düştü, geri tuşuyla (onRequestClose) çıkıldı: not ana kutuya geldi.
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Not'));
    fireEvent.changeText(getByLabelText('Not'), 'Göl');
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => getByText('Fotoğraf yüklenemedi. Tekrar dener misin?'));
    await waitFor(() => expect(getByLabelText('Vazgeç').props.accessibilityState?.disabled).toBe(false));
    // #827 KK2: önizleme açıkken ana kutu yalnız dışarıdan değişebilir; "Sohbette iste" hazır metni (taslak) gelir.
    mockParametreler = { id: 't1', taslak: 'Yarın sabah' };
    rerender(<SohbetSekmesi />);
    await waitFor(() => expect(getByLabelText('Mesaj yaz…').props.value).toBe('Yarın sabah'));
    const geriTusu = modalAtasi(getByLabelText('Vazgeç'));
    act(() => geriTusu());
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Yarın sabah');
    mockYuklemeHatasi = false;
  });

  it('#827 KK1: hata olmadan Vazgeç de değiştirilen notu ana kutuya aktarır; not ön dolumla aynıysa ya da boşsa kutu olduğu gibi kalır', async () => {
    mockFotoYolu = 't1/hatasiz.jpg';
    const { getByRole, getByLabelText, queryByLabelText } = await hazir();
    const vazgec = async (not: string) => {
      fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
      await waitFor(() => getByLabelText('Not'));
      fireEvent.changeText(getByLabelText('Not'), not);
      fireEvent.press(getByLabelText('Vazgeç'));
      await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    };
    // Kutu "Akşam" (ön dolum), not "Akşam buluşalım" yapıldı: ek kaybolmaz.
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Akşam');
    await vazgec('Akşam buluşalım');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
    // Not ön dolumla aynı: kutu değişmez.
    await vazgec('Akşam buluşalım');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
    // Not tamamen silindi: kutudaki ön dolum kalır.
    await vazgec('');
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam buluşalım');
    expect(mockYuklemeler).toHaveLength(0);
    expect(mockKayit.yaz.some((y) => y.tablo === 'mesajlar')).toBe(false);
  });

  it('#827 KK3: yazma hatasından sonra not tamamen silinip Vazgeç\'e basılınca ana kutudaki ön dolum kalır', async () => {
    mockFotoYolu = 't1/bos-not.jpg';
    mockYazmaHatasi = 'mesajlar';
    const { getByRole, getByText, getByLabelText, getByTestId, queryByLabelText } = await hazir();
    fireEvent.changeText(getByLabelText('Mesaj yaz…'), 'Akşam');
    fireEvent.press(getByRole('button', { name: 'Fotoğraf' }));
    await waitFor(() => getByLabelText('Not'));
    fireEvent.press(getByTestId('foto-gonder'));
    await waitFor(() => getByText('Gönderilemedi. Bağlantını kontrol edip tekrar dene.'));
    await waitFor(() => expect(getByLabelText('Vazgeç').props.accessibilityState?.disabled).toBe(false));
    fireEvent.changeText(getByLabelText('Not'), '');
    fireEvent.press(getByLabelText('Vazgeç'));
    await waitFor(() => expect(queryByLabelText('Vazgeç')).toBeNull());
    expect(getByLabelText('Mesaj yaz…').props.value).toBe('Akşam');
  });

  it('KK2: not fotoğrafla aynı balonda, altında; ayrı metin balonu yok', async () => {
    mockTablolar.mesajlar = [mesaj('k6', 'ayse', an(bugun, 9, 20), { tur: 'foto', metin: 'Göl kenarı', foto_yolu: 't1/gol.jpg' }), ...mockTablolar.mesajlar];
    const { getAllByText } = await hazir();
    expect(getAllByText('Göl kenarı')).toHaveLength(1);
  });

  it('KK4: ipucu en yeni kendi mesajımın altında bir kez; Tamam cihazda işaretler, bir daha çıkmaz', async () => {
    const ilk = await hazir();
    await waitFor(() => ilk.getByText('Kendi mesajını silmek için basılı tut.'));
    expect(ilk.getAllByText('Kendi mesajını silmek için basılı tut.')).toHaveLength(1);
    fireEvent.press(ilk.getByRole('button', { name: 'Tamam' }));
    expect(ilk.queryByText('Kendi mesajını silmek için basılı tut.')).toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getItem(UZUN_BAS_IPUCU_ANAHTARI)).toBe('1'));
    ilk.unmount();
    const ikinci = await hazir();
    await new Promise((c) => setTimeout(c, 20));
    expect(ikinci.queryByText('Kendi mesajını silmek için basılı tut.')).toBeNull();
  });
});

describe('#1291 KK1: Gruba sor gönderilemezse balon sohbette kalır', () => {
  // Keşfet'in "Gruba sor"u: ayrı bir ekrandaki aynı kanca (`hatadaBalonKalir`), aynı önbellek.
  function GrubaSor() {
    const g = useMesajGonder('t1', { hatadaBalonKalir: true });
    return <Text onPress={() => g.mutate({ tur: 'mekan', place_id: 'ChIJ-cib' })}>Gruba sor (test)</Text>;
  }

  it('bağlantı yokken gönderim düşer: balon "Gönderilemedi · Tekrar dene" olur, kısa bildirim yok; Tekrar dene yeniden gönderir', async () => {
    mockYazmaHatasi = 'mesajlar';
    const { getByText, getByTestId, queryByTestId, queryByText, qc } = ciz(
      <>
        <SohbetSekmesi />
        <GrubaSor />
      </>,
    );
    await waitFor(() => getByText('Çibörek mi, balık mı?'));
    await sakinles(qc);
    fireEvent.press(getByText('Gruba sor (test)'));
    await waitFor(() => getByTestId('sohbet-gonderilemedi'));
    await sakinles(qc);
    // Yenileme (onSettled) balonu silmez; sessiz kayıp yok, eski kısa bildirim de yok.
    expect(getByTestId('sohbet-gonderilemedi')).toHaveTextContent(`${t('sohbet.balonGonderilemedi')} · ${t('sohbet.balonTekrarDene')}`);
    expect(queryByText(t('sohbet.gonderilemedi'))).toBeNull();
    const dugme = getByTestId('sohbet-tekrar-dene');
    expect(dugme.props.accessibilityRole).toBe('button');
    expect(dugme.props.accessibilityLabel).toBe(t('sohbet.balonTekrarDeneEtiket'));
    expect(mockKayit.yaz.filter((y) => y.tablo === 'mesajlar')).toHaveLength(1);

    // Tekrar dene yine düşerse balon yine kalır.
    fireEvent.press(dugme);
    await waitFor(() => expect(mockKayit.yaz.filter((y) => y.tablo === 'mesajlar')).toHaveLength(2));
    await waitFor(() => getByTestId('sohbet-gonderilemedi'));

    // Bağlantı gelince Tekrar dene aynı mesajı gönderir; hata satırı kalkar.
    mockYazmaHatasi = null;
    fireEvent.press(getByTestId('sohbet-tekrar-dene'));
    await waitFor(() => expect(mockKayit.yaz.filter((y) => y.tablo === 'mesajlar')).toHaveLength(3));
    expect(mockKayit.yaz.filter((y) => y.tablo === 'mesajlar').map((y) => y.satir)).toEqual(Array(3).fill({ trip_id: 't1', tur: 'mekan', place_id: 'ChIJ-cib' }));
    await waitFor(() => expect(queryByTestId('sohbet-gonderilemedi')).toBeNull());
  });
});
