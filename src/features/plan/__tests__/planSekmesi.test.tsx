// #182 KK7 · #667: Plan sekmesini açıp genel bakıştan günlere girip çıkmak Google isteği doğurmaz — sekme gerçek kancalarıyla çizilir (Supabase
// sahte; Edge Function çağrıları ve fetch sayılır). Harita "Haritayı aç" ile açılınca istek beklenir (yalnız orada).
// #904 KK2: gün detayının haritası gerçek yolu çizer — yalnız `route-legs` (sunucu eksik bacakları sorar) beklenir; route-matrix,
// Places ve fetch yine yok. Sahte route-legs 429 verir (walk_cache boş) → KK3 notu "Yol çizgisi alınamadı; tahmini gösteriliyor".
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { BackHandler, Modal, Platform, ScrollView, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

import { GunBasligi } from '@/components/program/GunBasligi';
import { gunEtiketi } from '@/features/gezi/geziOzeti';
import { gunBasligiV13 } from '@/features/plan/genelBakis';
import { GUN_GERI_AL_MS, gunMenusuBasligi } from '@/features/plan/gunMenusu';
import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihAraligi, tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { gunRengi } from '@/theme';
import { LISTE_BASLIK_DUZENI } from '@/testYardim/gunBasligiDuzeni';
import { sahte, sahteSifirla, supabase as sahteSupabase, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
let mockOdakKaybi: (() => void) | null = null;
let mockSekmeBasma: (() => void) | null = null;
// #672: tab durumu (odaklı sekme) ve 'state' olayı testten sürülür.
let mockOdakliSekme = 'program';
let mockDurumDegisti: (() => void) | null = null;
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
// #667 KK1: "Davetiyeyi gönder" mevcut davet linki paylaşımını (`useDavetPaylas`) açar; profil onayı açık hali testten sürülür.
const mockPaylas = jest.fn(async () => undefined);
let mockOnayAcik = false;
let mockDavetSeyahati: { invite_token: string } | null = null;
let mockPaylasimSonucu: ((s: 'paylasildi' | 'kopyalandi' | 'vazgecildi') => void) | undefined;
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: (seyahat: { invite_token: string }, onSonuc?: (s: 'paylasildi' | 'kopyalandi' | 'vazgecildi') => void) => {
    mockDavetSeyahati = seyahat;
    // Sonuç geri çağrısı, paylaşımı açan kancanınki (ekrandaki başka davet kancaları değil).
    const paylas = () => {
      mockPaylasimSonucu = onSonuc;
      return mockPaylas();
    };
    return { paylas, onayAcik: mockOnayAcik, onayKapat: () => undefined, onayla: async () => undefined };
  },
}));
// #667 KK1 inceleme 4: çevrimdışı hali testten sürülür (öteki işlevler gerçek).
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({ ...jest.requireActual<object>('@/lib/baglanti'), useCevrimdisi: () => mockCevrimdisi }));
// Liste görünümünde harita çizilmez; yerel harita modülü jest'te yok.
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: 'yok' }), yakinDurakId: () => null }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // #667: odak kaybı (sekmeden çıkış) testten tetiklenir — temizleme işlevi `mockOdakKaybi`'na yazılır.
  useFocusEffect: (cb: () => void | (() => void)) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => {
      const temizle = cb();
      mockOdakKaybi = temizle ?? null;
      return temizle;
    }, [cb]),
  // #667: açık sekmeye yeniden basma (`tabPress`) testten tetiklenir.
  useNavigation: () => ({
    addListener: (olay: string, f: () => void) => {
      if (olay === 'tabPress') mockSekmeBasma = f;
      if (olay === 'state') mockDurumDegisti = f;
      return () => {
        if (mockSekmeBasma === f) mockSekmeBasma = null;
        if (mockDurumDegisti === f) mockDurumDegisti = null;
      };
    },
    isFocused: () => mockOdakliSekme === 'program',
    getState: () => ({ index: 0, routes: [{ name: mockOdakliSekme }] }),
  }),
}));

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
  added_by: id === 'm22' ? 'ayse' : 'ben',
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

/** 3 gün: 1. gün müze (adı DB'de) + restoran (adı yalnız Google'da, Ayşe ekledi), 2. gün park; elle sıralı günler. */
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
    days: [1, 2, 3].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(baslangic, i - 1), start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-db-1', 'museum'), mekan('m22', 'ChIJ-google-2', 'restaurant'), mekan('m333', 'ChIJ-google-3', 'park')],
    stops: [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g1', 'm22', 'a1'), durak('d3', 'g2', 'm333', 'a0')],
    stays: [],
    members: [
      { trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' },
      { trip_id: 't1', user_id: 'ayse', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z' },
    ],
    profiles: [],
    oylar: [{ mekan: 'm1', kullanici: 'ayse' }],
    bacak_modlari: [],
    sehirler: [{ id: 's1', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.7767, lng: 30.5206, ozet: null, geziler: [{ count: 1 }] }],
    // Rehber: listede olmayan yakın yer (akşam önerisi) ve 2. günün parkının rehber yazısı.
    yerler: [
      { id: 'y1', sehir_id: 's1', place_id: 'ChIJ-rehber-1', ad: 'Sazova Bilim Müzesi', kategori: 'museum', rehber_md: null, kapak_url: null, one_cikan_sira: 1, lat: 39.775, lng: 30.521 },
      { id: 'y2', sehir_id: 's1', place_id: 'ChIJ-google-3', ad: 'Kent Parkı', kategori: 'park', rehber_md: 'Porsuk kıyısında…', kapak_url: null, one_cikan_sira: 2, lat: 39.774, lng: 30.52 },
    ],
  };
}

const fetchSahte = jest.fn(async () => {
  throw new Error('ağ isteği beklenmiyordu');
});
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  fetchSahte.mockClear();
  mockParametreler = {};
  globalThis.fetch = fetchSahte as unknown as typeof fetch;
  hafifOnbellek.temizle();
});
afterEach(() => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  jest.useRealTimers();
});

function ciz() {
  // #1480 KK3: mutasyonların da gcTime'ı sonsuz. Varsayılan 5 dk; `qc.clear()` mutasyon önbelleğini boşaltır ama gc zamanlayıcısını
  // durdurmaz (query-core `MutationCache.clear`), jest süreci 5 dk asılı kalıyordu.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
const sakinles = async (qc: QueryClient) => {
  await waitFor(() => expect(qc.isFetching()).toBe(0));
  await new Promise((c) => setTimeout(c, 10));
  await waitFor(() => expect(qc.isFetching()).toBe(0));
};
/** #1060: düzenleme görünümünün alt sayfası ekran yüksekliği ölçülünce çizilir (jest'te onLayout kendiliğinden gelmez). */
const ekraniOlc = async (getByLabelText: (l: string) => unknown, root: { findAll: (f: (n: { props: Record<string, unknown> }) => boolean) => { props: Record<string, unknown> }[] }) => {
  await waitFor(() => getByLabelText(t('genel.geri')));
  act(() => {
    for (const n of root.findAll((x) => typeof x.props?.onLayout === 'function' && String(x.props.onLayout).includes('setEkranH')))
      (n.props.onLayout as (e: object) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
  });
};
/** #904: gün detayında yalnız route-legs (gerçek yol) istenir; başka Edge Function (route-matrix, Places) yok. */
const yalnizRotaBacaklari = () => sahte.invoke.filter((ad) => ad !== 'route-legs');

describe('#182 KK7 · #667: Plan sekmesi (genel bakış → gün detayı) Google isteği doğurmaz', () => {
  it('genel bakış: başlık, ⋯, gün lejantı, gün kartları (K durak · X / 8 sa, dolgu), boş gün + Doldur', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    const f = fikstur(bas);
    // Güne konmamış bir yer: "Güne konmamış 1 yer · Yerleştir ›".
    f.places = [...f.places, mekan('m4444', 'ChIJ-google-4', 'cafe')];
    sahteSifirla(f, { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, getByTestId, queryByText, qc } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);

    // KK3 üst: "Plan", yüzler (Grup penceresi) ve ⋯; v7p'nin gün sekmeleri ve harita düğmesi yok.
    expect(getByText('Plan')).toBeTruthy();
    expect(getByLabelText(/^Gezidekiler, \d+ kişi$/)).toBeTruthy();
    expect(queryByText(gunEtiketi({ index: 2, date: tarihEkle(bas, 1) }))).toBeNull();
    expect(queryByText('Haritada gör')).toBeNull();
    // Harita: lejantta yalnız durağı olan günler; dokununca tam harita.
    expect(getByText('1. gün')).toBeTruthy();
    expect(getByText('2. gün')).toBeTruthy();
    expect(queryByText('3. gün')).toBeNull();
    expect(getByLabelText(t('planV13.haritayiAc'))).toBeTruthy();
    // "Güne konmamış N yer · Yerleştir ›" → Listem.
    expect(getByText('Güne konmamış 1 yer')).toBeTruthy();
    fireEvent.press(getByLabelText('Güne konmamış 1 yer. Yerleştir'));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/listem', params: { id: 't1' } });

    // Gün kartları: "1. gün · Per 7 Ocak", "2 durak · X / 8 sa" ve dolgu çubuğu (gün renginde).
    expect(getByText(gunBasligiV13({ index: 1, date: bas }))).toBeTruthy();
    // #1254: yolu henüz görülmemiş 2 duraklı gün tahmin ("~"); tek duraklı günde araç bacağı yok, değer kesin.
    expect(getByText(/^2 durak · ~[\d,]+ \/ 8 sa$/)).toBeTruthy();
    expect(getByText(/^1 durak · [\d,]+ \/ 8 sa$/)).toBeTruthy();
    const dolgu = StyleSheet.flatten(getByTestId('dolgu:g1').props.style);
    expect(dolgu.backgroundColor).toBe(gunRengi(1));
    expect(String(dolgu.width)).toMatch(/^\d+%$/);
    // Boş gün: kesik çerçeve, "Boş gün" ve "+ Doldur" → Yer ekle o gün seçili.
    expect(getByText(t('planV13.bosGun'))).toBeTruthy();
    fireEvent.press(getByText(t('planV13.doldur')));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: expect.objectContaining({ id: 't1', gun: '3' }) });

    expect(sahte.invoke).toEqual([]);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  // #1060 · #1089: Plan'daki ve Gezi'deki gün kartı düzenleme görünümünü açar; gün detayı `gun` parametresiyle (duzenle'siz) açılır.
  it('gün detayı (gun parametresi): geri, başlık, Düzenle, özet satırı, otel satırı, saatli satırlar, ekleyenin yüzü, + Durak ekle', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '1' };
    const { getByText, getByLabelText, getAllByText, getAllByRole, queryByText, qc } = ciz();
    const baslik1 = gunBasligiV13({ index: 1, date: bas });
    await waitFor(() => getByText(t('planV13.duzenle')));
    await sakinles(qc);
    // #904 KK3: route-legs alınamadı → çizgi kuş uçuşu, notu bir kez.
    expect(getAllByText(t('program.yolCizgisiHata'))).toHaveLength(1);

    // KK4 üst: geri + "1. gün · …" + "Düzenle".
    expect(getByLabelText(t('planV13.geri'))).toBeTruthy();
    expect(getByText(baslik1)).toBeTruthy();
    // #905: "Düzenle" ekran okuyucuda "Gün seçenekleri" (çok günlü gezide görünür).
    expect(getByLabelText(t('planV13.duzenleEtiket'))).toBeTruthy();
    // Özet: "2 durak · 09:30–HH:MM · km".
    expect(getByText(/^2 durak · 09:30–\d\d:\d\d · [\d,]+ (m|km)$/)).toBeTruthy();
    // Otel yok → "Otel ekle" satırı.
    expect(getByText(t('plan.otelEkle'))).toBeTruthy();
    // Satırlar: saat sütunu, DB'deki ad, Google'da kalan ad yerine kategori; alt satır "tür · süre".
    expect(getByText('09:30')).toBeTruthy();
    expect(getByText('Eti Arkeoloji Müzesi')).toBeTruthy();
    expect(getByText('Restoran')).toBeTruthy();
    expect(getByText(/^Müze · \d+ (dk|sa)/)).toBeTruthy();
    // Bacak "süre · mesafe" (yürüme).
    expect(getAllByText(/^~?\d+ dk · [\d,]+ (m|km)$/).length).toBe(1);
    // Sağda ekleyenin yüzü: ekran okuyucu "Sen ekledin" / "Ayşe ekledi".
    const etiketler = getAllByRole('button').map((b) => String(b.props.accessibilityLabel ?? ''));
    expect(etiketler.some((e) => e.includes('Eti Arkeoloji Müzesi') && e.endsWith(t('planV13.sen')))).toBe(true);
    expect(etiketler.some((e) => e.includes('Restoran') && e.endsWith('Ayşe ekledi'))).toBe(true);
    // Sabit turuncu "+ Durak ekle" → Yer ekle bu gün seçili; v7p'nin "Bu güne yer ekle" satırı yok.
    expect(queryByText(t('plan.buGuneEkle'))).toBeNull();
    fireEvent.press(getByText(t('planV13.durakEkle')));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: expect.objectContaining({ id: 't1', gun: '1' }) });

    // Bugün olmayan gün: "Akşam için yakında" yok (KK4: yalnız bugünün detayında).
    expect(queryByText(t('plan.aksamYakinda'))).toBeNull();
    await sakinles(qc);

    expect(yalnizRotaBacaklari()).toEqual([]);
    expect(sahte.invoke).toContain('route-legs');
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  // #1256: il listesinden (#401) eklenen yerin tipi boş; satır "Mekan · 1 sa" ve Google adı ("ilçe" öneki ve son harf düşmüş)
  // yazıyordu. Ad ve tür listedeki gibi: "Mudurnu Yıldırım Bayezid Camii" / "Tarih · 1 sa".
  it('#1256: il listesinden eklenen durak — ad il listesindeki ad (Google adı değil), alt satır "listedeki kategori · süre"', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    const f = fikstur(bas);
    f.places = [{ ...mekan('m1', 'ChIJ-il-1', 'museum'), primary_type: null }, ...f.places.slice(1)];
    f.il_oneriler = [
      { id: 'i1', sira: 1, ad: 'Mudurnu Yıldırım Bayezid Camii', kategori: 'tarih', ilce: 'Mudurnu', merkeze_km: 45, neden: null, place_id: 'ChIJ-il-1', primary_type: null, lat: 39.771, lng: 30.52 },
    ];
    sahteSifirla(f);
    // Oturumda başka ekranın aldığı Google adı (places-light önbelleği) farklı.
    hafifOnbellek.yaz([{ place_id: 'ChIJ-il-1', ad: 'Yıldırım Bayezid Cami', lat: 39.771, lng: 30.52, primary_type: null, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' } as never], 'pro');
    mockParametreler = { gun: '1' };
    const { getByText, queryByText, qc } = ciz();
    await waitFor(() => getByText(t('planV13.duzenle')));
    await sakinles(qc);
    await waitFor(() => getByText('Mudurnu Yıldırım Bayezid Camii'));
    expect(queryByText('Yıldırım Bayezid Cami')).toBeNull();
    expect(getByText(/^Tarih · \d+ (dk|sa)/)).toBeTruthy();
    expect(queryByText(/^Mekan · /)).toBeNull();
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  // #1273 KK4: yer hem rehberde (`yerler.ad`) hem il listesindeyse Plan, Yer ekle'deki gibi il listesindeki adı gösterir.
  it('#1273 KK4: rehberde de olan il listesi yeri — Plan satırında il listesindeki ad, rehber adı değil', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    const f = fikstur(bas);
    f.places = [{ ...mekan('m1', 'ChIJ-il-1', 'museum'), primary_type: null }, ...f.places.slice(1)];
    f.il_oneriler = [
      { id: 'i1', sira: 1, ad: 'Mudurnu Yıldırım Bayezid Camii', kategori: 'tarih', ilce: 'Mudurnu', merkeze_km: 45, neden: null, place_id: 'ChIJ-il-1', primary_type: null, lat: 39.771, lng: 30.52 },
    ];
    sahteSifirla(f, { 'ChIJ-il-1': { ad: 'Yıldırım Bayezid Külliyesi', kategori: 'mosque' } });
    mockParametreler = { gun: '1' };
    const { getByText, queryByText, qc } = ciz();
    await waitFor(() => getByText(t('planV13.duzenle')));
    await sakinles(qc);
    await waitFor(() => getByText('Mudurnu Yıldırım Bayezid Camii'));
    expect(queryByText('Yıldırım Bayezid Külliyesi')).toBeNull();
    expect(getByText(/^Tarih · \d+ (dk|sa)/)).toBeTruthy();
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('boş gün detayı (gun parametresi): "{gün} henüz boş" ve açıklama, + Durak ekle; ⋯ Günü kaldır → seçili boş günün menüsü', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '3' };
    const { getByText, getByLabelText, getAllByLabelText, queryByText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByText(/ henüz boş$/));
    expect(queryByText(/0 durak/)).toBeNull();
    expect(getByText(t('plan.bosGunMetinListemBos'))).toBeTruthy();
    expect(getByText(t('planV13.duzenle'))).toBeTruthy();
    expect(getByText(t('planV13.durakEkle'))).toBeTruthy();
    await sakinles(qc);

    // ⋯ (genel bakış) → en altta "Günü kaldır" → #905 gün menüsü; seçili gün (boş 3. gün): "0 durak", açıklamada durak cümlesi yok.
    fireEvent.press(getByLabelText(t('planV13.geri')));
    fireEvent.press(getByLabelText(t('plan.diger')));
    fireEvent.press(getByText(t('gunler.gunuKaldir')));
    // #570 KK8: iOS'ta onay, ⋯ Modal'ı kapandıktan sonra (`onDismiss`) açılır; jest'in Modal'ı onDismiss'i kendisi çağırmaz.
    if (Platform.OS === 'ios') {
      act(() => {
        for (const m of UNSAFE_root.findAllByType(Modal)) (m.props as { onDismiss?: () => void }).onDismiss?.();
      });
    }
    await waitFor(() => getByText(t('gunMenusu.kaldir')));
    expect(getByText(t('gunMenusu.durakSayisi', { n: 0 }))).toBeTruthy();
    expect(getByText(t('gunMenusu.aciklamaBos', { m: 2 }))).toBeTruthy();
    fireEvent.press(getAllByLabelText(t('genel.vazgec')).at(-1)!);
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('#1060 KK1 · KK2 · KK3: Plan\'da güne dokununca doğrudan düzenlenebilir gün (harita + sıra listesi + "+ Durak ekle"); geri tek adımda Plan', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, getAllByLabelText, queryByText, queryByLabelText, qc, UNSAFE_root, UNSAFE_getAllByType } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 2, date: tarihEkle(bas, 1) })}, 1 durak`)));
    // Ara gün detayı yok: "Düzenle" ve detay geri düğmesi yok; sıralama listesi (sürükle tutamacı) ve "Haritaya dön" açık.
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(queryByText(t('planV13.duzenle'))).toBeNull();
    expect(queryByLabelText(t('planV13.geri'))).toBeNull();
    expect(getAllByLabelText(t('program.surukle')).length).toBeGreaterThan(0);
    // KK2: ara sayfanın "+ Durak ekle"si → Yer ekle bu gün seçili. #1088 KK1: kayan listenin içinde değil, altında sabit.
    const liste = UNSAFE_getAllByType(ScrollView).find((sv) => within(sv).queryAllByLabelText(t('program.surukle')).length > 0)!;
    expect(within(liste).queryByLabelText(t('planV13.durakEkleEtiket'))).toBeNull();
    expect(getByLabelText(t('planV13.durakEkleEtiket'))).toBeTruthy();
    fireEvent.press(getByText(t('planV13.durakEkle')));
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: expect.objectContaining({ id: 't1', gun: '2' }) });
    // KK3: geri tek adımda Plan genel bakış.
    fireEvent.press(getByLabelText(t('genel.geri')));
    await waitFor(() => getByLabelText(t('plan.diger')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    // Boş gün de aynı görünümde: boş metni ve "+ Durak ekle".
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 3, date: tarihEkle(bas, 2) })}, Boş gün`)));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(getByLabelText(t('planV13.durakEkleEtiket'))).toBeTruthy();
    await sakinles(qc);
  });

  it('#1463 KK4 (#1439): gün başlığı satırı `gunBasligi1439` testinin sütun hesabındaki ölçülerle çizilir; alt satır adayları', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, qc, UNSAFE_root, UNSAFE_getByType } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 2, date: tarihEkle(bas, 1) })}, 1 durak`)));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    const d = LISTE_BASLIK_DUZENI;
    const duz = (n: { props: { style?: unknown } }): Record<string, unknown> => StyleSheet.flatten(n.props.style as never) ?? {};
    const baslik = UNSAFE_getByType(GunBasligi);
    // Satır: GunBasligi'nin ebeveyni; sırayla gün noktası · başlık sütunu · ⋯ · "Haritaya dön" kabı, aralarında gap.
    const satir = baslik.parent!;
    expect(duz(satir)).toMatchObject({ flexDirection: 'row', gap: d.bosluk });
    const kardesler = satir.children.filter((c): c is typeof baslik => typeof c !== 'string');
    expect(kardesler).toHaveLength(4);
    expect(kardesler[1]).toBe(baslik);
    expect(duz(kardesler[0])).toMatchObject({ width: d.gunNokta, height: d.gunNokta });
    // #1577 Ürün kararı: gün noktasında numara yok.
    expect(within(kardesler[0]).queryByText(/\d/, { includeHiddenElements: true })).toBeNull();
    expect(duz(kardesler[2])).toMatchObject({ width: d.ikonDugme });
    expect(within(kardesler[3]).getByText(t('program.liste.haritayaDon'))).toBeTruthy();
    // "Haritaya dön" hapı: yatay iç boşluk ve metin stili.
    const hapMetin = within(kardesler[3]).getByText(t('program.liste.haritayaDon'));
    expect(duz(hapMetin)).toMatchObject(d.hapMetin);
    // Metnin üstündeki ilk yatay boşluklu düğüm hap (kabın içinde), satırın üstündeki ilki şerit.
    const ilkBosluklu = (n: typeof baslik | null, dur: typeof baslik | null) => {
      for (let x = n; x && x !== dur; x = x.parent) if (duz(x).paddingHorizontal !== undefined) return x;
      return null;
    };
    expect(duz(ilkBosluklu(hapMetin, kardesler[3])!)).toMatchObject({ paddingHorizontal: d.hapYatay });
    // Şerit: satırın sarmalayıcısı yatayda 16 boşluk bırakır.
    expect(duz(ilkBosluklu(satir.parent, null)!)).toMatchObject({ paddingHorizontal: d.seritYatay });
    // Alt satır adayları uzundan kısaya, saat aralığı en sonda.
    const ozetler = baslik.props.ozetler as string[];
    expect(ozetler).toHaveLength(3);
    expect(ozetler[2]).toMatch(/^\d{2}:\d{2} – \d{2}:\d{2}$/);
    expect(ozetler[1]).toBe(`${ozetler[2]} · 1 durak`);
    expect(ozetler[0].startsWith(`${ozetler[1]} · `)).toBe(true);
    // Hap kabı hapın genişliğinde (sütun hesabı buna dayanır).
    expect(duz(kardesler[3])).not.toHaveProperty('width');
    expect(duz(kardesler[3])).not.toHaveProperty('minWidth');
    expect(duz(kardesler[3])).not.toHaveProperty('paddingHorizontal');
    // #1463 KK2: boş günde uzun ve kısa aday ("Henüz durak yok").
    fireEvent.press(getByLabelText(t('genel.geri')));
    await waitFor(() => getByLabelText(t('plan.diger')));
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 3, date: tarihEkle(bas, 2) })}, Boş gün`)));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(UNSAFE_getByType(GunBasligi).props.ozetler).toEqual([t('program.liste.ozetBos'), t('program.liste.ozetBosKisa')]);
    await sakinles(qc);
  });

  // #1480 KK1: bitiş hesaplanırken (route-legs cevabı gelmeden) alt satır "09:30 – hesaplanıyor… · 2 durak"; sütun dar olunca
  // (ölçüm kopyası ikinci satıra kayınca) kısa aday "Hesaplanıyor…" çizilir.
  it('#1480 KK1: hesaplanıyor dalında dar sütunda kısa aday "Hesaplanıyor…" görünür', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    // route-legs testin sonuna kadar cevapsız: yol süresi bekleniyor (`rotaYukleniyor`).
    // Bekleyen her route-legs isteği burada; test sonunda (düşse de) hepsi cevaplanır.
    const bekleyenler: (() => void)[] = [];
    const hepsiniCevapla = () => {
      while (bekleyenler.length) bekleyenler.shift()!();
    };
    const asil = sahteSupabase.functions.invoke as (...a: unknown[]) => ReturnType<typeof sahteSupabase.functions.invoke>;
    const casus = jest.spyOn(sahteSupabase.functions, 'invoke').mockImplementation(((...a: unknown[]) =>
      a[0] === 'route-legs' ? new Promise((coz) => bekleyenler.push(() => coz(asil(...a)))) : asil(...a)) as typeof sahteSupabase.functions.invoke);
    try {
      const { getByText, queryByText, getByTestId, queryByTestId, getByLabelText, UNSAFE_root, UNSAFE_getByType } = ciz();
      await waitFor(() => getByLabelText(t('plan.diger')));
      fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, 2 durak`)));
      await ekraniOlc(getByLabelText, UNSAFE_root);
      await waitFor(() => getByText(t('program.liste.haritayaDon')));
      const uzun = t('program.liste.ozetHesaplaniyor', { bas: '09:30', n: 2 });
      const kisa = t('program.liste.ozetHesaplaniyorKisa');
      await waitFor(() => expect(UNSAFE_getByType(GunBasligi).props.ozetler).toEqual([uzun, kisa]));
      // Ölçülmeden önce uzun aday çizilir; ölçüm kopyası (erişilebilirlikten gizli) yalnız uzun adayı tutar.
      const gorunen = getByText(uzun);
      const gizliDahil = { includeHiddenElements: true };
      const kopya = getByTestId('gunBasligiOlcumOzet0', gizliDahil);
      expect(kopya.props.children).toBe(uzun);
      expect(queryByTestId('gunBasligiOlcumOzet1', gizliDahil)).toBeNull();
      // Dar sütun: görünen satır 17 pt, uzun adayın kopyası iki satır (34 pt) → sığmıyor, kısa aday çizilir.
      act(() => {
        fireEvent(gorunen, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 140, height: 17 } } });
        fireEvent(kopya, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 140, height: 34 } } });
      });
      expect(getByText(kisa)).toBeTruthy();
      expect(queryByText(uzun)).toBeNull();
    } finally {
      // Beklenti düşse de: bekleyen istekler cevaplanır ve sorgular durulur; açık istek kalmaz (#1480 KK3).
      const qc = acik[acik.length - 1]?.qc;
      if (qc)
        await waitFor(() => {
          hepsiniCevapla();
          expect(qc.isFetching()).toBe(0);
        }).catch(() => undefined);
      hepsiniCevapla();
      casus.mockRestore();
    }
  });

  it('gezi modu (#1089 KK4: Gezi\'nin bugün kartından): bugünün detayında geçilen durak ✓, sıradaki vurgulu; durağa dokununca durak çekmecesi — Google için yalnız route-legs (#904)', async () => {
    const bas = yerelTarih(new Date(), IST);
    const f = fikstur(bas);
    f.stops = [
      { ...durak('d1', 'g1', 'm1', 'a0'), arrived_at: new Date(Date.now() - 40 * 60_000).toISOString(), completed_at: new Date(Date.now() - 10 * 60_000).toISOString() },
      durak('d2', 'g1', 'm22', 'a1'),
      durak('d3', 'g2', 'm333', 'a0'),
    ];
    sahteSifirla(f, { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    // #1089 KK4: Gezi sayfasının bugün kartı (`gun` + `duzenle`) bugünün gün detayını açar.
    mockParametreler = { gun: '1', duzenle: '1' };
    const { getByText, getAllByRole, qc } = ciz();
    await waitFor(() => getByText(t('planV13.duzenle')));
    await sakinles(qc);
    // KK5: gezilen durağın alt satırında "· gezildi".
    expect(getByText('Eti Arkeoloji Müzesi')).toBeTruthy();
    expect(getByText(/^Müze · .* · gezildi$/)).toBeTruthy();
    // #553 KK2: sıradaki durak etiketinde "sıradaki durak".
    const vurgulu = getAllByRole('button').filter((b) => String(b.props.accessibilityLabel ?? '').includes(`, ${t('plan.siradakiDurak')}`));
    expect(vurgulu.length).toBe(1);
    expect(within(vurgulu[0]).queryByText('Restoran')).toBeTruthy();
    // KK5: durağa dokununca #580 durak çekmecesi (Gezdim · Yol tarifi · Atla · Yarına taşı · Çıkar).
    fireEvent.press(vurgulu[0]);
    await waitFor(() => getByText(t('durakCekmecesi.gezdim')));
    expect(getByText(t('durakCekmecesi.yolTarifi'))).toBeTruthy();
    expect(getByText(t('durakCekmecesi.atla'))).toBeTruthy();
    expect(getByText(t('durakCekmecesi.yarinaTasi'))).toBeTruthy();
    expect(getByText(t('durakCekmecesi.cikar'))).toBeTruthy();
    expect(yalnizRotaBacaklari()).toEqual([]);
    expect(sahte.invoke).toContain('route-legs');
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('#1088 KK6 (#1060 KK4): gezi sürerken Plan\'da bugüne dokununca gün detayı açılır; düzenleme listesinde "+ Durak ekle" yok', async () => {
    // Saat sabit: bugün 12.00 İstanbul (UTC+3); sonuç CI'nın çalıştığı saate bağlı olmasın. Yalnız Date sahte, zamanlayıcılar gerçek.
    // 12.00'de fikstürün iki durağı da (09.30 + 2 × 60 dk + pay) geçilmiş sayılır: sıradaki durak, dolayısıyla gezi kartı yok.
    // Daha erken saatte haritaya ilk girişte sıradaki durağın kartı açılır ve alt sayfayı (sıra listesini) gizler (#1088'de soru).
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
    jest.setSystemTime(new Date(`${yerelTarih(new Date(), IST)}T09:00:00Z`));
    const bas = yerelTarih(new Date(), IST);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, getAllByLabelText, queryByText, queryAllByLabelText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, `)));
    // Bugün: ara gün detayı (Düzenle) açılır, doğrudan düzenleme görünümü değil; detayın kendi sabit düğmesi tek.
    await waitFor(() => getByText(t('planV13.duzenle')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    expect(queryAllByLabelText(t('planV13.durakEkleEtiket'))).toHaveLength(1);
    // Detayın haritasından düzenleme görünümüne geçilir: sıra listesi açık, "+ Durak ekle" yok.
    fireEvent.press(getByLabelText(t('planV13.haritayiAc')));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getAllByLabelText(t('program.paneliAc')));
    fireEvent.press(getAllByLabelText(t('program.paneliAc'))[0]);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(getAllByLabelText(t('program.surukle')).length).toBeGreaterThan(0);
    expect(queryAllByLabelText(t('planV13.durakEkleEtiket'))).toHaveLength(0);
    // Gezi modunun haritası rota isteklerini başlatır; tam takım yükünde 1 sn'yi aşabilir.
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 5000 });
    await sakinles(qc);
  });

  it('#1125 KK1 (#1129 KK1): 22.30 UTC\'de (İstanbul\'da ertesi gün 01.30) "bugün" gezinin saat diliminden — bugüne dokununca gün detayı', async () => {
    // UTC ile İstanbul tarihinin ayrıştığı saat: cihaz (UTC) tarihi dün, gezinin tarihi (trips.tz) bugün. Gezi bugün başlıyor;
    // ekran cihaz tarihine baksaydı gezi henüz başlamamış sayılır, bugüne dokununca düzenleme görünümü açılırdı (#1089 KK1).
    // Yalnız gece yarısı tarih geçişi sınanır; sabah saatlerindeki harita davranışı #1088'de Ürün sorusu.
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
    const bas = yerelTarih(new Date(), IST);
    jest.setSystemTime(new Date(`${tarihEkle(bas, -1)}T22:30:00Z`));
    expect(yerelTarih(new Date(), IST)).toBe(bas);
    expect(new Date().toISOString().slice(0, 10)).toBe(tarihEkle(bas, -1));
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, queryByText, queryAllByLabelText, qc } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, `)));
    await waitFor(() => getByText(t('planV13.duzenle')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    expect(queryAllByLabelText(t('planV13.durakEkleEtiket'))).toHaveLength(1);
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 5000 });
    await sakinles(qc);
  });

  it('#1089 KK2: Gezi sayfasının bugün kartından (gun + duzenle) bugünün gün detayı açılır, düzenleme görünümü değil', async () => {
    const bas = yerelTarih(new Date(), IST);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '1', duzenle: '1' };
    const { getByText, queryByText, qc } = ciz();
    await waitFor(() => getByText(t('planV13.duzenle')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 5000 });
    await sakinles(qc);
    mockParametreler = {};
  });

  it('#1089 KK1 · KK3: Gezi sayfasının gelecek gün kartından (gun + duzenle) düzenleme görünümü; başlık "‹ Gezi", geri tek adımda Gezi', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '2', duzenle: '1' };
    (router.navigate as jest.Mock).mockClear();
    const { getByText, getByLabelText, getAllByLabelText, queryByText, queryByLabelText, qc, UNSAFE_root } = ciz();
    await ekraniOlc(getByLabelText, UNSAFE_root);
    // Ara gün detayı yok: gün haritası + yarı açık sıra listesi (#1060 ile aynı görünüm).
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(queryByText(t('planV13.duzenle'))).toBeNull();
    expect(queryByLabelText(t('planV13.geri'))).toBeNull();
    expect(getAllByLabelText(t('program.surukle')).length).toBeGreaterThan(0);
    // KK3: başlık hapı "‹ Gezi"; geri tek adımda Gezi sayfasına (Plan genel bakışına değil).
    expect(getByText(t('seyahatMenusu.gezi'))).toBeTruthy();
    fireEvent.press(getByLabelText(t('genel.geri')));
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 't1' } });
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(qc);
    mockParametreler = {};
  });

  it('#1089 KK1 · KK3: sekme açıkken (yeni istekNo) Gezi\'nin gün kartı da düzenleme görünümünü açar; geri Gezi', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    (router.navigate as jest.Mock).mockClear();
    const r = ciz();
    await waitFor(() => r.getByLabelText(t('plan.diger')));
    await sakinles(r.qc);
    mockParametreler = { gun: '3', duzenle: '1', n: '7' };
    r.rerender(<ProgramEkrani />);
    await ekraniOlc(r.getByLabelText, r.UNSAFE_root);
    await waitFor(() => r.getByText(t('program.liste.haritayaDon')));
    expect(r.queryByText(t('planV13.duzenle'))).toBeNull();
    expect(r.getByLabelText(t('planV13.durakEkleEtiket'))).toBeTruthy();
    expect(r.getByText(t('seyahatMenusu.gezi'))).toBeTruthy();
    fireEvent.press(r.getByLabelText(t('genel.geri')));
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 't1' } });
    await waitFor(() => r.getByLabelText(t('plan.diger')));
    await waitFor(() => expect(r.qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(r.qc);
    mockParametreler = {};
  });

  it('#1089: duzenle olmadan gun parametresi (Yer ekle dönüşü, Gezi\'yi seyahatime al) o günün detayını açar', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '2' };
    const { getByText, qc } = ciz();
    await waitFor(() => getByText(gunBasligiV13({ index: 2, date: tarihEkle(bas, 1) })));
    await sakinles(qc);
    expect(getByText(t('planV13.duzenle'))).toBeTruthy();
    expect(getByText('Park')).toBeTruthy();
    mockParametreler = {};
  });
  it('#1106 KK2: Gezi\'den açılan düzenleme görünümünde Android donanım geri tek adımda Gezi\'ye döner', async () => {
    const geriler: ((e: never) => boolean | null | undefined)[] = [];
    const geri = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
      geriler.push(f);
      return { remove: () => void geriler.splice(geriler.indexOf(f), 1) };
    });
    try {
      const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
      sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
      mockParametreler = { gun: '2', duzenle: '1' };
      (router.navigate as jest.Mock).mockClear();
      const { getByText, getByLabelText, qc, UNSAFE_root } = ciz();
      await ekraniOlc(getByLabelText, UNSAFE_root);
      await waitFor(() => getByText(t('program.liste.haritayaDon')));
      expect(geriler.length).toBeGreaterThan(0);
      // Son kaydolan dinleyici önce çalışır (RN BackHandler sırası).
      let tuketti: boolean | null | undefined;
      act(() => {
        tuketti = geriler[geriler.length - 1]({} as never);
      });
      expect(tuketti).toBe(true);
      expect(router.navigate).toHaveBeenCalledTimes(1);
      expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 't1' } });
      await waitFor(() => getByLabelText(t('plan.diger')));
      await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
      await sakinles(qc);
    } finally {
      geri.mockRestore();
      mockParametreler = {};
    }
  });

  it('#1106 KK3: Gezi\'den açılan düzenleme görünümünden başka sekmeye geçince sonraki gün Plan\'a döner (davranış koruması; bayrak ayrıca `haritayiAc`\'ta da sıfırlanır)', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { gun: '2', duzenle: '1' };
    (router.navigate as jest.Mock).mockClear();
    const { getByText, getByLabelText, queryByText, qc, UNSAFE_root } = ciz();
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(getByText(t('seyahatMenusu.gezi'))).toBeTruthy();
    // Başka sekmeye geçiş (odak kaybı) → Plan genel bakışı.
    act(() => mockOdakKaybi?.());
    act(() => {
      mockOdakliSekme = 'sohbet';
      mockDurumDegisti?.();
    });
    await waitFor(() => getByLabelText(t('plan.diger')));
    act(() => {
      mockOdakliSekme = 'program';
      mockDurumDegisti?.();
    });
    // Plan'dan açılan gün: başlık "Plan", geri Plan'da kalır (Gezi'ye gitmez).
    fireEvent.press(getByLabelText(new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, 2 durak`)));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    expect(queryByText(t('seyahatMenusu.gezi'))).toBeNull();
    expect(getByText(t('plan.baslik'))).toBeTruthy();
    fireEvent.press(getByLabelText(t('genel.geri')));
    await waitFor(() => getByLabelText(t('plan.diger')));
    expect(router.navigate).not.toHaveBeenCalled();
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(qc);
    mockParametreler = {};
  });

  it('KK3 (#1060 düzenleme görünümü): sekmeden çıkınca ve açık sekmeye yeniden basınca gün kapanır, Plan genel bakışla açılır', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, queryByText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    const kart = new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, 2 durak`);
    fireEvent.press(getByLabelText(kart));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    // Sekmeden çıkış (odak kaybı) → genel bakış.
    act(() => mockOdakKaybi?.());
    await waitFor(() => getByLabelText(t('plan.diger')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    // Açık Plan sekmesine yeniden basma → genel bakış.
    fireEvent.press(getByLabelText(kart));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    act(() => mockSekmeBasma?.());
    await waitFor(() => getByLabelText(t('plan.diger')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    await sakinles(qc);
  });

  it('#672 (#1060 düzenleme görünümü): listedeki "+ Durak ekle"den Plan\'a dönünce aynı gün açık kalır; arada başka sekmeye geçilirse genel bakış', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, queryByText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    const kart = new RegExp(`^${gunBasligiV13({ index: 1, date: bas })}, 2 durak`);
    const sekmeyeGec = (ad: string) => act(() => {
      mockOdakliSekme = ad;
      mockDurumDegisti?.();
    });
    // 1) + Durak ekle → Yer ekle → sekmeyle Plan'a dönüş: detay açık.
    fireEvent.press(getByLabelText(kart));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('program.liste.haritayaDon')));
    fireEvent.press(getByText(t('planV13.durakEkle')));
    act(() => mockOdakKaybi?.());
    sekmeyeGec('kesfet');
    act(() => mockSekmeBasma?.()); // Plan sekmesine basıldı (henüz Yer ekle odakta)
    sekmeyeGec('program');
    expect(getByText(t('program.liste.haritayaDon'))).toBeTruthy();
    // 2) + Durak ekle → Yer ekle → Sohbet → Plan: genel bakış.
    fireEvent.press(getByText(t('planV13.durakEkle')));
    act(() => mockOdakKaybi?.());
    sekmeyeGec('kesfet');
    sekmeyeGec('sohbet');
    sekmeyeGec('program');
    await waitFor(() => getByLabelText(t('plan.diger')));
    expect(queryByText(t('program.liste.haritayaDon'))).toBeNull();
    mockOdakliSekme = 'program';
    // Düzenleme görünümünün rota istekleri tam takım yükünde 1 sn'yi aşabilir (temiz `main`'de de ara sıra düşüyordu).
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(qc);
  });

  it('boş gün kartında "Doldur" ayrı bir düğme (ekran okuyucu ayrı odaklanır); "+ Durak ekle" etiketi "Durak ekle"', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    const baslik3 = gunBasligiV13({ index: 3, date: tarihEkle(bas, 2) });
    const doldur = getByLabelText(t('planV13.doldurEtiket', { gun: baslik3 }));
    const kart = getByLabelText(new RegExp(`^${baslik3}, Boş gün`));
    // İç içe değil: Doldur kartın torunu değil.
    expect(within(kart).queryByText(t('planV13.doldur'))).toBeNull();
    expect(within(doldur).getByText(t('planV13.doldur'))).toBeTruthy();
    fireEvent.press(kart);
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getByText(t('planV13.durakEkle')));
    expect(getByLabelText(t('planV13.durakEkleEtiket'))).toBeTruthy();
    // #1060: ara gün detayı yok; düzenleme görünümü açık.
    expect(getByText(t('program.liste.haritayaDon'))).toBeTruthy();
    // Haritanın ilk açılışında yer bilgisi ve rota sorguları biraz daha uzun sürer.
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(qc);
  });

  it('#905 KK1–KK3: gün detayının "Düzenle"si gün menüsünü açar; "Bu günü kaldır" → genel bakış ve 5 sn "2. gün kaldırıldı · Geri al"', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    sahte.rpcCevaplari = { gunu_kaldir: 77, gun_kaldirmayi_geri_al: 'g2' };
    // #1060 · #1089: gün detayı `gun` parametresiyle (duzenle'siz) açılır.
    mockParametreler = { gun: '2' };
    const { getByText, getByLabelText, queryByText, qc } = ciz();
    await waitFor(() => getByText('Park'));
    await sakinles(qc);
    // KK1: başlık "2. gün · tarih", "1 durak", iki satır ve açıklama (3 günlük gezi → 2 güne iner).
    fireEvent.press(getByText(t('planV13.duzenle')));
    await waitFor(() => getByText(t('gunMenusu.kaldir')));
    expect(getByText(gunMenusuBasligi({ index: 2, date: tarihEkle(bas, 1) }))).toBeTruthy();
    expect(getByText(t('gunMenusu.durakSayisi', { n: 1 }))).toBeTruthy();
    expect(getByText(t('gunMenusu.duraklariTasi'))).toBeTruthy();
    expect(getByText(t('gunMenusu.aciklama', { n: 1, m: 2 }))).toBeTruthy();
    // KK2: kaldır → sunucu tek işlem; gün detayından genel bakışa.
    fireEvent.press(getByText(t('gunMenusu.kaldir')));
    await waitFor(() => getByText(t('gunMenusu.kaldirildi', { n: 2 })));
    expect(sahte.rpcArgumanlari).toEqual([{ ad: 'gunu_kaldir', args: { p_gun: 'g2' } }]);
    expect(queryByText(t('planV13.duzenle'))).toBeNull();
    // KK3: Geri al → kayıt geri alınır, bant kapanır.
    fireEvent.press(getByText(t('listem.geriAl')));
    await waitFor(() => expect(sahte.rpcArgumanlari.at(-1)).toEqual({ ad: 'gun_kaldirmayi_geri_al', args: { p_kayit: 77 } }));
    expect(queryByText(t('gunMenusu.kaldirildi', { n: 2 }))).toBeNull();
    // İkinci kaldırma: bant 5 sn sonra kendiliğinden kapanır.
    fireEvent.press(getByLabelText(t('plan.diger')));
    fireEvent.press(getByText(t('gunler.gunuKaldir')));
    await waitFor(() => getByText(t('gunMenusu.kaldir')), { timeout: 2000 });
    fireEvent.press(getByText(t('gunMenusu.kaldir')));
    await waitFor(() => getByText(/\. gün kaldırıldı$/));
    await waitFor(() => expect(queryByText(/\. gün kaldırıldı$/)).toBeNull(), { timeout: GUN_GERI_AL_MS + 2000 });
    await sakinles(qc);
  }, 30000);

  it('#905 KK4 · #1005 KK5: ⋯ "Gün ekle" sunucuda (bitiş uzar) → "N. gün eklendi · Geri al"; Geri al günü kaldırır, eski bitişi verir', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const bitis = tarihEkle(bas, 2);
    sahte.rpcCevaplari = { gun_ekle: { id: 'g4', index: 4, bitis }, gun_eklemeyi_geri_al: 78 };
    const { getByText, getByLabelText, queryByText, qc } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(t('plan.diger')));
    fireEvent.press(getByText(t('plan.gunEkle')));
    await waitFor(() => getByText(t('gunMenusu.eklendi', { n: 4 })));
    expect(sahte.rpcArgumanlari).toEqual([{ ad: 'gun_ekle', args: { p_seyahat: 't1' } }]);
    fireEvent.press(getByText(t('listem.geriAl')));
    await waitFor(() => expect(sahte.rpcArgumanlari.at(-1)).toEqual({ ad: 'gun_eklemeyi_geri_al', args: { p_gun: 'g4', p_bitis: bitis } }));
    expect(queryByText(t('gunMenusu.eklendi', { n: 4 }))).toBeNull();
    await sakinles(qc);
  });

  it('#905 KK1: "Durakları başka güne taşı" → gün seçimi (öbür günler)', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    // #1060 · #1089: gün detayı `gun` parametresiyle (duzenle'siz) açılır.
    mockParametreler = { gun: '2' };
    const { getByText, queryByText, qc } = ciz();
    await waitFor(() => getByText('Park'));
    await sakinles(qc);
    fireEvent.press(getByText(t('planV13.duzenle')));
    await waitFor(() => getByText(t('gunMenusu.duraklariTasi')));
    fireEvent.press(getByText(t('gunMenusu.duraklariTasi')));
    await waitFor(() => getByText(t('gunMenusu.hedefGun')), { timeout: 2000 });
    expect(getByText(new RegExp(`^${t('program.guneAl', { n: 1 })} · `))).toBeTruthy();
    expect(getByText(new RegExp(`^${t('program.guneAl', { n: 3 })} · `))).toBeTruthy();
    expect(queryByText(new RegExp(`^${t('program.guneAl', { n: 2 })} · `))).toBeNull();
    await sakinles(qc);
  });

  /** Tek günlük gezi: yalnız 1. gün ve durakları. */
  const tekGunlu = (bas: string): Tablolar => {
    const f = fikstur(bas);
    f.trips = [{ ...(f.trips[0] as object), end_date: bas }];
    f.days = f.days.slice(0, 1);
    f.stops = f.stops.filter((d) => (d as { day_id: string }).day_id === 'g1');
    return f;
  };

  it('#905 · #570 KK4: tek günlük gezide ⋯ "Günü kaldır" pasif, ipucu "Tek gün kaldırılamaz."; dokununca gün menüsü açılmaz', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(tekGunlu(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, queryByText, qc } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(t('plan.diger')));
    const satirEl = getByText(t('gunler.gunuKaldir')).parent!.parent!;
    expect(satirEl.props.accessibilityState).toMatchObject({ disabled: true });
    expect(satirEl.props.accessibilityHint).toBe(t('gunler.sonGun'));
    expect(t('gunler.sonGun')).toBe('Tek gün kaldırılamaz.');
    fireEvent.press(getByText(t('gunler.gunuKaldir')));
    await new Promise((c) => setTimeout(c, 700));
    expect(queryByText(t('gunMenusu.kaldir'))).toBeNull();
    await sakinles(qc);
  });

  it('#905: çok günlü gezide ⋯ "Günü kaldır" etkin (ipucu yok)', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, qc } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    fireEvent.press(getByLabelText(t('plan.diger')));
    const satirEl = getByText(t('gunler.gunuKaldir')).parent!.parent!;
    expect(satirEl.props.accessibilityState?.disabled).toBeFalsy();
    expect(satirEl.props.accessibilityHint).toBeUndefined();
  });

  it('#905: gün detayının "Düzenle"si ekran okuyucuda "Gün seçenekleri"; tek günlük gezide gizli', async () => {
    expect(t('planV13.duzenleEtiket')).toBe('Gün seçenekleri');
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(tekGunlu(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    // #1060 · #1089: gün detayı `gun` parametresiyle (duzenle'siz) açılır.
    mockParametreler = { gun: '1' };
    const { getByLabelText, queryByText, queryByLabelText, qc } = ciz();
    await waitFor(() => getByLabelText(t('planV13.geri')));
    await sakinles(qc);
    expect(queryByText(t('planV13.duzenle'))).toBeNull();
    expect(queryByLabelText(t('planV13.duzenleEtiket'))).toBeNull();
  });

  // #1159 KK2 · #1355 KK3: yeri geziden çıkmış durak (durak önbelleği eski: yer silindi, durağı listede duruyor) ne gün kartında
  // ne gün detayında sayılır; ikisi ekranda aynı sayıyı verir. 1. günde eski durak dolu bir günün yanında; 2. günün tek durağının
  // yeri silinmiş: kart "Boş gün" (kart `gundekiDurakSayisi` ile sayar, yoksa "Hepsi atlandı" derdi), detay "henüz boş".
  // Not: detay tarafında `planSatirlari` de yeri olmayan durağı atlar; `program.tsx`'teki `gunDetayDurak` süzgeci ikinci kat
  // koruma, bu test yalnız kart tarafının süzgecine bağlı düşer.
  it('#1355 KK3: yeri silinmiş durak varken gün kartı ve gün detayı ekranda aynı durak sayısını verir', async () => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    const f = fikstur(bas);
    f.stops = [...f.stops, durak('d9', 'g1', 'm-silindi', 'a2')];
    f.places = f.places.filter((m) => (m as { id: string }).id !== 'm333');
    sahteSifirla(f, { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });

    // Genel bakış: 1. gün 2 durak (3 değil); 2. ve 3. gün boş (2. gün "Hepsi atlandı" değil).
    const genel = ciz();
    await waitFor(() => genel.getByLabelText(t('plan.diger')));
    await sakinles(genel.qc);
    const kartlar = genel.getAllByText(/^\d+ durak · ~?[\d,]+ \/ 8 sa$/).map((n) => String(n.props.children));
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0]).toMatch(/^2 durak · /);
    expect(genel.getAllByText(t('planV13.bosGun'))).toHaveLength(2);
    expect(genel.queryByText(t('plan.hepsiAtlandi'))).toBeNull();
    const r = acik.pop()!;
    r.unmount();
    r.qc.clear();

    // 1. günün detayı: özet "2 durak" ve listede iki satır.
    mockParametreler = { gun: '1' };
    const detay = ciz();
    await waitFor(() => detay.getByText(t('planV13.duzenle')));
    await sakinles(detay.qc);
    expect(detay.getByText(/^2 durak · 09:30–\d\d:\d\d · [\d,]+ (m|km)$/)).toBeTruthy();
    const satirlar = detay.getAllByRole('button').filter((b) => {
      const e = String(b.props.accessibilityLabel ?? '');
      return e.endsWith(t('planV13.sen')) || e.endsWith('ekledi');
    });
    expect(satirlar).toHaveLength(2);
    const r2 = acik.pop()!;
    r2.unmount();
    r2.qc.clear();

    // 2. günün detayı: kart gibi boş.
    mockParametreler = { gun: '2' };
    const bos = ciz();
    await waitFor(() => bos.getByText(/ henüz boş$/));
    await sakinles(bos.qc);
    expect(bos.queryByText(/^\d+ durak · /)).toBeNull();
  });
});

// #667 KK1 (`Plan_v13_Hazir`): sihirbazın / Gezi sayfasının "Planı kur"u ve gezi oluşturma (#574) Plan sekmesini `planKuruldu`
// ile açar; #396 çekmecesi yerine "Planın hazır" tam ekranı.
describe('#667 KK1: Planın hazır tam ekranı', () => {
  const hazirCiz = async (parametreler: Record<string, string> = { planKuruldu: '1' }, degistir?: (f: Tablolar) => void) => {
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    const f = fikstur(bas);
    degistir?.(f);
    sahteSifirla(f, { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = parametreler;
    const r = ciz();
    await waitFor(() => r.getByLabelText(t('plan.diger')));
    await sakinles(r.qc);
    return { ...r, bas };
  };
  /** Planın hazır modalı; test ortamı `onShow`/`onRequestClose`'u kendiliğinden çağırmaz, testte elle tetiklenir. */
  const hazirModali = (r: { UNSAFE_getAllByType: (t: typeof Modal) => { props: { visible?: boolean; onShow?: () => void; onRequestClose?: () => void } }[] }) =>
    r.UNSAFE_getAllByType(Modal).find((m) => m.props.visible && !!m.props.onShow)!;
  const goster = (r: Parameters<typeof hazirModali>[0]) => act(() => hazirModali(r).props.onShow!());
  afterEach(() => {
    mockParametreler = {};
    mockPaylas.mockClear();
    mockCevrimdisi = false;
    (router.setParams as jest.Mock).mockClear();
  });

  it('davetiye kartı: kapak, ad, "tarih · N gün", gün çubukları (dolgu = süre / 8 sa; boş gün kesik + "Boş"), davet eden, boş gün metni', async () => {
    const { getByTestId, getByRole, queryByText, bas } = await hazirCiz();
    const ekran = within(getByTestId('plan-hazir'));
    expect(ekran.getByRole('header', { name: 'Planın hazır' })).toBeTruthy();
    // Şehrin Commons kapağı yok: seyahat kapağının yer tutucusu.
    expect(ekran.getByTestId('seyahat-kapagi')).toBeTruthy();
    expect(ekran.getByText('Eskişehir Gezisi')).toBeTruthy();
    expect(ekran.getByText(`${tarihAraligi(bas, tarihEkle(bas, 2))} · 3 gün`)).toBeTruthy();
    // Çubuklar: "1. gün" … "3. gün"; dolu günlerde dolgu genişliği = süre / 8 sa, gün renginde.
    for (const [i, durakSayisi] of [
      [1, 2],
      [2, 1],
    ] as const) {
      const cubuk = within(getByTestId(`hazir-cubuk-${i}`));
      expect(cubuk.getByText(`${i}. gün`)).toBeTruthy();
      const alt = cubuk.getByText(new RegExp(`^${durakSayisi} durak · [\\d,]+ sa$`));
      const saat = Number(String(alt.props.children).match(/· ([\d,]+) sa$/)![1].replace(',', '.'));
      expect(saat).toBeGreaterThan(0);
      const dolgu = StyleSheet.flatten(getByTestId(`hazir-dolgu-${i}`).props.style);
      expect(dolgu.width).toBe(`${Math.round(Math.min(1, saat / 8) * 100)}%`);
      expect(dolgu.backgroundColor).toBe(gunRengi(i));
    }
    // Boş gün: kesik çizgi ve "Boş"; dolgu yok.
    expect(StyleSheet.flatten(getByTestId('hazir-bos-3').props.style)).toMatchObject({ borderStyle: 'dashed', borderWidth: 1.5, borderColor: '#9AA6C8' });
    expect(within(getByTestId('hazir-cubuk-3')).getByText('Boş')).toBeTruthy();
    expect(() => getByTestId('hazir-dolgu-3')).toThrow();
    expect(getByTestId('hazir-cubuk-3').props.accessibilityLabel).toBe('3. gün, Boş');
    // Davet eden (oturumdaki üye) ve boş gün metni; kartın altında "Arkadaşların bu kartı görecek".
    expect(ekran.getByText("Ece seni Eskişehir'e çağırıyor")).toBeTruthy();
    expect(ekran.getByText('3. günü birlikte dolduralım')).toBeTruthy();
    expect(ekran.getByText('Arkadaşların bu kartı görecek')).toBeTruthy();
    expect(getByRole('button', { name: 'Davetiyeyi gönder' })).toBeTruthy();
    expect(getByRole('button', { name: 'Plana geç' })).toBeTruthy();
    // #396 çekmecesi yok.
    expect(queryByText('Plan hazır')).toBeNull();
    expect(queryByText('Arkadaşlarını çağır')).toBeNull();
    expect(queryByText('Önce plana bak')).toBeNull();
    expect(queryByText(/de 3 gün, 3 durak$/)).toBeNull();
    // Ekran Google'a istek atmaz.
    expect(fetchSahte).not.toHaveBeenCalled();
  });

  it('"Davetiyeyi gönder" mevcut davet linki paylaşımını (seyahatin davet linki) açar; ekran açık kalır', async () => {
    mockPaylas.mockClear();
    const { getByRole, getByTestId } = await hazirCiz();
    expect(mockPaylas).not.toHaveBeenCalled();
    fireEvent.press(getByRole('button', { name: 'Davetiyeyi gönder' }));
    expect(mockPaylas).toHaveBeenCalledTimes(1);
    expect(mockDavetSeyahati?.invite_token).toBe('davet123');
    expect(getByTestId('plan-hazir')).toBeTruthy();
  });

  it('profil onayı çekmecesi tam ekranın içinde açılır', async () => {
    mockOnayAcik = true;
    try {
      const { getByTestId } = await hazirCiz();
      expect(within(getByTestId('plan-hazir')).getByText(t('davet.onay.baslik'))).toBeTruthy();
    } finally {
      mockOnayAcik = false;
    }
  });

  it('"Plana geç" ve X Plan genel bakışı açar', async () => {
    for (const dugme of ['Plana geç', 'Kapat, plana geç']) {
      const r = await hazirCiz();
      fireEvent.press(r.getByRole('button', { name: dugme }));
      await waitFor(() => expect(r.queryByTestId('plan-hazir')).toBeNull());
      expect(r.getByLabelText(t('plan.diger'))).toBeTruthy();
      expect(r.getByText(gunBasligiV13({ index: 1, date: r.bas }))).toBeTruthy();
      expect(r.queryByText(t('planV13.duzenle'))).toBeNull();
      r.unmount();
      acik.pop()?.qc.clear();
    }
  });

  // #1133 KK4: bu test AYIRT EDİCİ DEĞİL, davranış korumasıdır. `genelBakisaGec` içindeki `setHaritaGezidenAcildi(false)` geri
  // alınınca da geçer (denendi: dosyanın 35 testi geçti). Nedeni: bayrak yalnız harita görünümünde okunur ("‹ Gezi" başlığı ve
  // `haritaKapat`), haritayı açan her yol ise bayrağı yeniden yazar (`haritayiAc` → false; gün kartı `gunuAc` → `haritayiAc`;
  // Gezi'den gelen istek deseni → `harita`/`duzenle` parametresi). "Plana geç"ten sonra eski bayrağı okuyan bir yol yok; satır
  // savunma amaçlı (yeni bir harita girişi eklenirse eski bayrak sızmasın). Test bugünkü davranışı korur.
  it('#1122 KK3 davranış koruması: Gezi\'den haritayla gelen "Plan hazır"dan "Plana geç" → sonra açılan gün "‹ Plan" başlığıyla, geri Plan\'da kalır', async () => {
    (router.navigate as jest.Mock).mockClear();
    // `hazirCiz` genel bakışı bekler; harita parametresiyle açılış haritada başlar, burada elle kurulur.
    const bas = tarihEkle(yerelTarih(new Date(), IST), 12);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    mockParametreler = { planKuruldu: '1', harita: '1' };
    const r = { ...ciz(), bas };
    await waitFor(() => r.getByRole('button', { name: 'Plana geç' }));
    // Harita görünümü rota isteklerini başlatır; tam takım yükünde 1 sn'yi aşabilir.
    await waitFor(() => expect(r.qc.isFetching()).toBe(0), { timeout: 5000 });
    await sakinles(r.qc);
    fireEvent.press(r.getByRole('button', { name: 'Plana geç' }));
    await waitFor(() => expect(r.queryByTestId('plan-hazir')).toBeNull());
    await waitFor(() => r.getByLabelText(t('plan.diger')));
    fireEvent.press(r.getByLabelText(new RegExp(`^${gunBasligiV13({ index: 2, date: tarihEkle(r.bas, 1) })}, 1 durak`)));
    await ekraniOlc(r.getByLabelText, r.UNSAFE_root);
    await waitFor(() => r.getByText(t('program.liste.haritayaDon')));
    expect(r.queryByText(t('seyahatMenusu.gezi'))).toBeNull();
    expect(r.getByText(t('plan.baslik'))).toBeTruthy();
    fireEvent.press(r.getByLabelText(t('genel.geri')));
    await waitFor(() => r.getByLabelText(t('plan.diger')));
    expect(router.navigate).not.toHaveBeenCalled();
    await waitFor(() => expect(r.qc.isFetching()).toBe(0), { timeout: 4000 });
    await sakinles(r.qc);
  });

  it('Android geri (onRequestClose) Plan genel bakışı açar', async () => {
    const r = await hazirCiz();
    act(() => hazirModali(r).props.onRequestClose!());
    await waitFor(() => expect(r.queryByTestId('plan-hazir')).toBeNull());
    expect(r.getByText(gunBasligiV13({ index: 1, date: r.bas }))).toBeTruthy();
  });

  it('planKuruldu yoksa açılmaz', async () => {
    const r = await hazirCiz({});
    expect(r.queryByTestId('plan-hazir')).toBeNull();
  });

  it('#574 "+" (link): paylaşım ekran göründükten (onShow) sonra bir kez açılır; parametreler temizlenir', async () => {
    const r = await hazirCiz({ planKuruldu: '1', davet: '1' });
    expect(r.getByTestId('plan-hazir')).toBeTruthy();
    // iOS: kayma animasyonu bitmeden paylaşım açılmaz.
    expect(mockPaylas).not.toHaveBeenCalled();
    goster(r);
    expect(mockPaylas).toHaveBeenCalledTimes(1);
    expect(router.setParams).toHaveBeenCalledWith({ davet: undefined, planKuruldu: undefined });
    await sakinles(r.qc);
    expect(mockPaylas).toHaveBeenCalledTimes(1);
  });

  it('#574 "+" (link): çevrimdışıyken paylaşım açılmaz, bağlantı gelince açılır', async () => {
    mockCevrimdisi = true;
    const r = await hazirCiz({ planKuruldu: '1', davet: '1' });
    goster(r);
    expect(mockPaylas).not.toHaveBeenCalled();
    expect(router.setParams).not.toHaveBeenCalled();
    mockCevrimdisi = false;
    r.rerender(<ProgramEkrani />);
    await waitFor(() => expect(mockPaylas).toHaveBeenCalledTimes(1));
    expect(router.setParams).toHaveBeenCalledWith({ davet: undefined, planKuruldu: undefined });
  });

  it('#689 KK2: çevrimdışıyken X parametreleri temizler; bağlantı gelince ekran kapalıysa paylaşım açılmaz, yeniden kurulumda ekran açılmaz', async () => {
    mockCevrimdisi = true;
    const r = await hazirCiz({ planKuruldu: '1', davet: '1' });
    goster(r);
    expect(router.setParams).not.toHaveBeenCalled();
    fireEvent.press(within(r.getByTestId('plan-hazir')).getByRole('button', { name: 'Kapat, plana geç' }));
    expect(router.setParams).toHaveBeenCalledWith({ davet: undefined, planKuruldu: undefined });
    await waitFor(() => expect(r.queryByTestId('plan-hazir')).toBeNull());
    // Bağlantı geldi; ekran kapalı: paylaşım açılmaz.
    mockCevrimdisi = false;
    r.rerender(<ProgramEkrani />);
    await sakinles(r.qc);
    expect(mockPaylas).not.toHaveBeenCalled();
    // Sekme yeniden kurulur (parametreler temizlenmiş): ekran ve paylaşım açılmaz.
    r.unmount();
    mockParametreler = {};
    const yeni = ciz();
    await waitFor(() => yeni.getByLabelText(t('plan.diger')));
    await sakinles(yeni.qc);
    expect(yeni.queryByTestId('plan-hazir')).toBeNull();
    expect(mockPaylas).not.toHaveBeenCalled();
  });

  it('#689 KK2: kapanışta gelen geç onShow ekranı "göründü" saymaz; bağlantı gelince paylaşım açılmaz', async () => {
    mockCevrimdisi = true;
    const r = await hazirCiz({ planKuruldu: '1', davet: '1' });
    const modal = hazirModali(r);
    act(() => modal.props.onShow!());
    fireEvent.press(within(r.getByTestId('plan-hazir')).getByRole('button', { name: 'Kapat, plana geç' }));
    // Kapanış hareketi sürerken yerel onShow yeniden gelir.
    act(() => modal.props.onShow?.());
    mockCevrimdisi = false;
    r.rerender(<ProgramEkrani />);
    await sakinles(r.qc);
    expect(mockPaylas).not.toHaveBeenCalled();
  });

  it('#689 KK2: çevrimdışıyken "Plana geç" de parametreleri temizler', async () => {
    mockCevrimdisi = true;
    const r = await hazirCiz({ planKuruldu: '1', davet: '1' });
    goster(r);
    fireEvent.press(r.getByRole('button', { name: 'Plana geç' }));
    expect(router.setParams).toHaveBeenCalledWith({ davet: undefined, planKuruldu: undefined });
  });

  it('link yoksa paylaşım açılmaz; göründükten sonra planKuruldu temizlenir (yeniden kurulumda ekran açılmaz)', async () => {
    const r = await hazirCiz();
    goster(r);
    expect(mockPaylas).not.toHaveBeenCalled();
    expect(router.setParams).toHaveBeenCalledWith({ davet: undefined, planKuruldu: undefined });
  });

  it('web\'de link kopyalanınca ekranın altında "Link kopyalandı"', async () => {
    const r = await hazirCiz();
    fireEvent.press(r.getByRole('button', { name: 'Davetiyeyi gönder' }));
    act(() => mockPaylasimSonucu?.('kopyalandi'));
    expect(within(r.getByTestId('plan-hazir')).getByText(t('davet.linkKopyalandi'))).toBeTruthy();
  });

  it('sekme açıkken Gezi sayfasının "Planı kur"u (yeni istekNo) ekranı yeniden açar', async () => {
    const r = await hazirCiz();
    fireEvent.press(r.getByRole('button', { name: 'Plana geç' }));
    await waitFor(() => expect(r.queryByTestId('plan-hazir')).toBeNull());
    // Ekran göründükten sonra parametre temizlendi; Gezi'nin yeni isteği planKuruldu ve yeni `n` ile gelir.
    mockParametreler = { planKuruldu: '1', n: '2' };
    r.rerender(<ProgramEkrani />);
    await waitFor(() => r.getByTestId('plan-hazir'));
    expect(r.getByRole('header', { name: 'Planın hazır' })).toBeTruthy();
  });

  it('davet edenin adı yoksa yüz satırı çizilmez; boş gün metni yine görünür', async () => {
    const r = await hazirCiz(undefined, (f) => {
      f.members = (f.members as { user_id: string; display_name: string }[]).map((u) => (u.user_id === 'ben' ? { ...u, display_name: '' } : u));
    });
    const ekran = within(r.getByTestId('plan-hazir'));
    expect(ekran.queryByText(/seni .*çağırıyor$/)).toBeNull();
    expect(ekran.getByText('3. günü birlikte dolduralım')).toBeTruthy();
  });

  // #1447 KK4 (#530, `Plan_v13_Hazir`): kart yalnız ilk adla yazar; avatar harfi değişmez.
  it('#1447 KK4: davet eden ilk adla ("Test seni Bolu\'ya çağırıyor"); avatar harfi aynı', async () => {
    const r = await hazirCiz(undefined, (f) => {
      f.trips = (f.trips as { city_label: string }[]).map((x) => ({ ...x, city_label: 'Bolu' }));
      f.members = (f.members as { user_id: string; display_name: string }[]).map((u) => (u.user_id === 'ben' ? { ...u, display_name: 'Test Kullanıcı' } : u));
    });
    const ekran = within(r.getByTestId('plan-hazir'));
    expect(ekran.getByText("Test seni Bolu'ya çağırıyor")).toBeTruthy();
    expect(ekran.queryByText(/Test Kullanıcı seni/)).toBeNull();
    expect(within(ekran.getByLabelText('Test Kullanıcı')).getByText('T')).toBeTruthy();
  });
});

// #1122 KK2: gezi modu (bugün) haritası rota isteklerini sürdürür; dosyanın sonunda, diğer testlerin zamanlamasını etkilemesin.
describe('#1122 KK2: bugünün boş gün kabı', () => {
  it('#1122 KK2: bugünün boş gün kabı sayfa gövdesinde kayar (büyük yazıda taşan içerik kesilmez); kap yüksekliği aynı', async () => {
    // Bugün 3. gün (fikstürde boş); saat sabit, sonuç CI saatine bağlı olmasın.
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
    jest.setSystemTime(new Date(`${yerelTarih(new Date(), IST)}T09:00:00Z`));
    const bugun = yerelTarih(new Date(), IST);
    const bas = tarihEkle(bugun, -2);
    sahteSifirla(fikstur(bas), { 'ChIJ-db-1': { ad: 'Eti Arkeoloji Müzesi', kategori: 'museum' } });
    const { getByText, getByLabelText, getAllByLabelText, getByTestId, queryAllByLabelText, qc, UNSAFE_root } = ciz();
    await waitFor(() => getByLabelText(t('plan.diger')));
    await sakinles(qc);
    // Kartın kendisi (ilk eşleşme); ayrı "Doldur" düğmesi de aynı başlıkla başlar.
    fireEvent.press(getAllByLabelText(new RegExp(`^${gunBasligiV13({ index: 3, date: bugun })}`))[0]);
    await waitFor(() => getByText(t('planV13.duzenle')));
    fireEvent.press(getByLabelText(t('planV13.haritayiAc')));
    await ekraniOlc(getByLabelText, UNSAFE_root);
    await waitFor(() => getAllByLabelText(t('program.paneliAc')));
    fireEvent.press(getAllByLabelText(t('program.paneliAc'))[0]);
    const kap = await waitFor(() => getByTestId('bosGunKaydirma'));
    // Kayan kap: dikey ScrollView, yüksekliği sabit (gövdeye sığar), içerik onun içinde — sığmayan kısım kaydırılarak okunur.
    expect(String(kap.type)).toMatch(/ScrollView/);
    const stil = StyleSheet.flatten(kap.props.style);
    expect(typeof stil.height).toBe('number');
    expect(stil.height).toBeGreaterThan(0);
    expect(stil.minHeight).toBeUndefined();
    expect(kap.props.horizontal).toBeFalsy();
    expect(kap.props.bounces).toBe(false);
    expect(within(kap).getByText(new RegExp(t('program.ozetGunBos', { gun: '.+' })))).toBeTruthy();
    // Bugün: "+ Durak ekle" yok (#1088 KK6).
    expect(queryAllByLabelText(t('planV13.durakEkleEtiket'))).toHaveLength(0);
    await waitFor(() => expect(qc.isFetching()).toBe(0), { timeout: 5000 });
    await sakinles(qc);
  });
});
