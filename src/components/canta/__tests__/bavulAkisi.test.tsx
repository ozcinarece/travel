// #1614 Bavul v55 ekran akışları (sahte Supabase; kanvas r58 `Bavul_v55_*`): başlık, iki bölüm ve sayaçlar (KK3), tek ekleme
// yolu "+ Eşya ekle" — listeden çoklu seçim, öneri, yazınca yeni eşya, bölüme göre hedef (KK4), yeni gezide kendiliğinden dolma
// (KK4), satır menüsü ve "Ortak listeye taşı" = boşta + Geri al (KK5), ortak liste Boşta / Getirilenler ve "Ben getiririm" (KK6).
// Google'a istek yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { act } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import * as cantamaGitModulu from '@/features/profil/cantamaGit';

import BavulEkrani from '../../../app/seyahat/[id]/(sekmeler)/bavul';

type Satir = Record<string, unknown>;
const mockDb: {
  tablolar: Record<string, Satir[]>;
  rpc: { ad: string; args: unknown }[];
  yazilan: { tablo: string; tur: string; veri: unknown }[];
  eklemeHatasi: Record<string, number>;
  /** #968: tablodaki güncelleme bu hata koduyla döner (ör. yetki 42501); satır değişmez. */
  guncellemeHatasi?: Record<string, string>;
  /** Başlangıç listesi daha önce yüklendi (kullanıcı sonra hepsini sildi): `esya_listesi_baslat` 0 döner. */
  baslatildi?: boolean;
} = {
  tablolar: {},
  rpc: [],
  yazilan: [],
  eklemeHatasi: {},
};

jest.mock('@/lib/supabase', () => {
  let sira = 0;
  const yeniId = () => `y${++sira}`;
  function sorgu(tablo: string) {
    let tek = false;
    // `.select(…, { count, head })`: yalnız sayı döner.
    let sayim = false;
    let yazim: { tur: string; veri: unknown } | null = null;
    // `.eq(alan, değer)` ve `.is(alan, null)` süzgeçleri: okumada, güncellemede ve silmede uygulanır.
    const suzgecler: [string, unknown][] = [];
    const uyar = (r: Satir) => suzgecler.every(([alan, deger]) => r[alan] === deger);
    const zincir: Record<string | symbol, unknown> = new Proxy(
      {},
      {
        get(_h, ad) {
          if (ad === 'then') {
            let satirlar = (mockDb.tablolar[tablo] ?? []).filter(uyar);
            // Sınamada istenen sayıda ekleme başarısız olur (ağ hatası gibi).
            if (yazim?.tur === 'insert' && (mockDb.eklemeHatasi[tablo] ?? 0) > 0) {
              mockDb.eklemeHatasi[tablo] -= 1;
              const hata = { data: null, error: { message: 'ağ' } };
              return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(hata).then(coz, red);
            }
            if (yazim?.tur === 'update' && mockDb.guncellemeHatasi?.[tablo]) {
              const hata = { data: null, error: { code: mockDb.guncellemeHatasi[tablo], message: 'yetki' } };
              return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(hata).then(coz, red);
            }
            if (yazim?.tur === 'insert') {
              const yeni = (Array.isArray(yazim.veri) ? yazim.veri : [yazim.veri]).map((v) => ({ id: yeniId(), created_at: new Date(Date.now() + sira).toISOString(), cantada: false, ...(v as Satir) }));
              mockDb.tablolar[tablo] = [...(mockDb.tablolar[tablo] ?? []), ...yeni];
              satirlar = yeni;
            } else if (yazim?.tur === 'update') {
              // Dönen satırlar: güncellemeden önce süzgece uyanların yeni hali (`.is('getiren_id', null)` koşullu yazım).
              const ids = new Set(satirlar.map((r) => r.id));
              mockDb.tablolar[tablo] = (mockDb.tablolar[tablo] ?? []).map((r) => (ids.has(r.id) ? { ...r, ...(yazim!.veri as Satir) } : r));
              satirlar = mockDb.tablolar[tablo].filter((r) => ids.has(r.id));
            } else if (yazim?.tur === 'delete') {
              mockDb.tablolar[tablo] = (mockDb.tablolar[tablo] ?? []).filter((r) => !uyar(r));
            }
            const sonuc = sayim && !yazim ? { data: null, count: satirlar.length, error: null } : tek ? { data: satirlar[0] ?? null, error: satirlar[0] ? null : { code: 'PGRST116' } } : { data: satirlar, error: null };
            return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(sonuc).then(coz, red);
          }
          if (ad === 'select') {
            return (_alanlar?: string, secenek?: { head?: boolean }) => {
              if (secenek?.head) sayim = true;
              return zincir;
            };
          }
          if (ad === 'single' || ad === 'maybeSingle') {
            return () => {
              tek = true;
              return zincir;
            };
          }
          if (ad === 'eq' || ad === 'is') {
            return (alan: string, deger: unknown) => {
              suzgecler.push([alan, deger]);
              return zincir;
            };
          }
          if (ad === 'insert' || ad === 'update' || ad === 'delete' || ad === 'upsert') {
            return (veri: unknown) => {
              // #806 KK3: bayrak yazımı (`on conflict do nothing`) sahte veritabanında ekleme.
              yazim = { tur: ad === 'upsert' ? 'insert' : ad, veri };
              mockDb.yazilan.push({ tablo, tur: ad, veri });
              return zincir;
            };
          }
          return () => zincir;
        },
      },
    );
    return zincir;
  }
  return {
    supabase: {
      from: (tablo: string) => sorgu(tablo),
      rpc: async (ad: string, args: { p_esyalar: Satir[] }) => {
        mockDb.rpc.push({ ad, args });
        if (ad === 'canta_baskasina_ver') {
          const { p_madde, p_getiren } = args as unknown as { p_madde: string; p_getiren: string };
          mockDb.tablolar.canta_maddeleri = (mockDb.tablolar.canta_maddeleri ?? []).map((m) =>
            m.id === p_madde ? { ...m, id: `${p_madde}-ortak`, kapsam: 'ortak', sahip_id: null, getiren_id: p_getiren, cantada: false, kategori_id: null, esya_id: null } : m,
          );
          return { data: 'yeni', error: null };
        }
        if (ad === 'canta_ortaga_gec') {
          // #1614 KK5: kişisel satır ortak listeye BOŞTA döner (getiren yok, bavulda değil).
          const { p_madde } = args as unknown as { p_madde: string };
          mockDb.tablolar.canta_maddeleri = (mockDb.tablolar.canta_maddeleri ?? []).map((m) =>
            m.id === p_madde ? { ...m, id: `${p_madde}-ortak`, kapsam: 'ortak', sahip_id: null, getiren_id: null, cantada: false, kategori_id: null, esya_id: null } : m,
          );
          return { data: `${p_madde}-ortak`, error: null };
        }
        if (ad !== 'esya_listesi_baslat') return { data: null, error: { message: ad } };
        if (mockDb.baslatildi || (mockDb.tablolar.esyalar ?? []).length > 0) return { data: 0, error: null };
        mockDb.tablolar.esyalar = args.p_esyalar.map((e, i) => ({ id: `b${i}`, kategori_id: null, created_at: `2026-11-30T10:00:${String(i).padStart(2, '0')}Z`, ...e }));
        return { data: args.p_esyalar.length, error: null };
      },
      functions: { invoke: async () => ({ data: null, error: { message: 'Google isteği beklenmiyordu' } }) },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});
// Üye sorgusu sahte veritabanından (gerçek modül konum ve hata raporu modüllerini de yükler; jest açık kalır).
jest.mock('@/features/mekanlar/sorgular', () => {
  const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    useUyeler: (seyahatId: string | undefined) =>
      useQuery({ queryKey: ['uyeler', seyahatId], queryFn: async () => (mockDb.tablolar.members ?? []).filter((u) => u.trip_id === seyahatId) }),
  };
});
// #932 KK13: ekran okuyucu odağı (yerel tutamak test ortamında yok); çağrı sayılır.
const mockErisimOdagi = jest.fn();
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: (g: unknown) => mockErisimOdagi(g) }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
const mockOdak = { odakta: true };
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  // Ekran odakta (`mockOdak.odakta`): odak etkisi bağlanınca çalışır, ayrılınca temizlenir; odakta değilse çalışmaz.
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- mock fabrikası içe aktarma yapamaz
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => (mockOdak.odakta ? cb() : undefined), [cb]),
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
}));

// Bitince sorgular ve mutasyonlar temizlenir; gc zamanlayıcısı jest'i açık tutmasın (listemGun539 ile aynı düzen).
const acikIstemciler: QueryClient[] = [];
function sar(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  acikIstemciler.push(qc);
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
// #993 KK-ek1: testler `Platform.OS`'u (web, android) taklit eder. Taklit kurulduktan sonra `try`'a girmeden hata çıkarsa
// testin `finally`'si çalışmaz; sonraki testler yanlış platformda koşmasın diye her testten sonra ilk tanım geri konur.
const RN_GERCEK = jest.requireActual<typeof import('react-native')>('react-native');
const ILK_OS = Object.getOwnPropertyDescriptor(RN_GERCEK.Platform, 'OS');
afterEach(() => {
  if (ILK_OS) Object.defineProperty(RN_GERCEK.Platform, 'OS', ILK_OS);
});
afterEach(async () => {
  while (acikIstemciler.length) {
    const qc = acikIstemciler.pop()!;
    await qc.cancelQueries();
    qc.clear();
  }
});

const SEYAHAT = { id: 't1', name: 'Kazdağları hafta sonu', city_label: 'Kazdağları', city_place_id: 'p', country_code: 'TR', lat: 39.7, lng: 26.8, tz: 'Europe/Istanbul', start_date: '2026-12-12', end_date: '2026-12-13', day_start: '09:00:00', day_end: '20:00:00', invite_token: 'x', kaynak_paylasim: null, canta_turleri: ['kamp'] };

beforeEach(() => {
  mockDb.tablolar = {};
  mockDb.rpc = [];
  mockDb.yazilan = [];
  mockDb.eklemeHatasi = {};
  mockDb.guncellemeHatasi = {};
  mockDb.baslatildi = false;
});

const madde = (m: Satir): Satir => ({ trip_id: 't1', kapsam: 'ortak', sahip_id: null, kategori: null, kategori_id: null, cantada: false, getiren_id: null, esya_id: null, ...m });
const esya = (id: string, ad: string, kategori: string, etiketler: string[] = []): Satir => ({ id, ad, kategori, kategori_id: null, etiketler, created_at: `2026-11-30T10:00:0${id.slice(1)}Z` });
const UYELER = [
  { trip_id: 't1', user_id: 'ben', display_name: 'Ece', role: 'owner', guest: false, joined_at: '2026-11-01T10:00:00Z' },
  { trip_id: 't1', user_id: 'mert', display_name: 'Mert', role: 'member', guest: false, joined_at: '2026-11-02T10:00:00Z' },
];
const ekran = () => render(sar(<SeyahatIdSaglayici id="t1"><BavulEkrani /></SeyahatIdSaglayici>));
const eklemeler = (kapsam: string) =>
  mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert').flatMap((y) => (Array.isArray(y.veri) ? y.veri : [y.veri]) as Satir[]).filter((v) => v.kapsam === kapsam);

describe('#1614 KK3 · KK4 yeni gezide kendiliğinden dolma', () => {
  it('ilk açılışta bavul boşken listeden gezinin türüne uyanlarla dolar; bayrak yazılır; başlık ve iki bölüm', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.esyalar = [esya('e1', 'Powerbank', 'elektronik'), esya('e2', 'Uyku tulumu', 'kamp_ekipmani', ['kamp']), esya('e3', 'Mayo', 'kiyafet', ['deniz'])];
    ekran();
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim bavulum · 2' })).toBeTruthy());
    expect(eklemeler('kisisel').map((v) => v.ad)).toEqual(['Powerbank', 'Uyku tulumu']);
    expect(mockDb.yazilan.find((y) => y.tablo === 'canta_doldurma')?.veri).toEqual({ trip_id: 't1' });
    expect(screen.getByText('Bavul')).toBeTruthy();
    expect(screen.getByText('Kazdağları hafta sonu · 12–13 Aralık · kamp')).toBeTruthy();
    expect(screen.getByText('0 / 2 bavulda')).toBeTruthy();
    expect(screen.getByText('Bavulun profil listenden doldu')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ortak · 0' })).toBeTruthy();
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    // KK3: yuvarlak = "bavula koydum"; işaret yazılır, sayaç ilerler.
    fireEvent.press(screen.getByRole('checkbox', { name: 'Powerbank' }));
    await waitFor(() => expect(screen.getByText('1 / 2 bavulda')).toBeTruthy());
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ cantada: true });
  });

  it('dolma düşerse bildirimde Tekrar dene; bayrak ancak dolunca yazılır', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.esyalar = [esya('e1', 'Powerbank', 'elektronik')];
    mockDb.eklemeHatasi.canta_maddeleri = 1;
    ekran();
    expect(await screen.findByText('Kaydedilemedi')).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tablo === 'canta_doldurma')).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim bavulum · 1' })).toBeTruthy());
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_doldurma')).toBe(true));
  });

  it('bayrak varsa (daha önce açıldı) boş bavul dolmaz', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.canta_doldurma = [{ trip_id: 't1', user_id: 'ben' }];
    mockDb.tablolar.esyalar = [esya('e1', 'Powerbank', 'elektronik')];
    ekran();
    await waitFor(() => expect(screen.getByText('Bavulun boş')).toBeTruthy());
    await act(async () => {});
    expect(eklemeler('kisisel')).toEqual([]);
  });
});

describe('#1614 KK4 tek ekleme yolu', () => {
  beforeEach(() => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.canta_doldurma = [{ trip_id: 't1', user_id: 'ben' }];
    mockDb.tablolar.esyalar = [esya('e1', 'Powerbank', 'elektronik'), esya('e2', 'Termos', 'kamp_ekipmani', ['kamp']), esya('e3', 'Kafa lambası', 'kamp_ekipmani', ['kamp'])];
    mockDb.tablolar.canta_maddeleri = [madde({ id: 'm1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', esya_id: 'e1', created_at: '2026-11-30T10:00:00Z' })];
  });

  it('Benim bölümünden: listeden (bu gezide olmayanlar) ve öneriden çoklu seçim; düğme ne yapacağını söyler; bavuluma ve öneri listeme', async () => {
    ekran();
    fireEvent.press(await screen.findByRole('button', { name: 'Eşya ekle' }));
    expect(await screen.findByRole('header', { name: 'Bavuluma ekle' })).toBeTruthy();
    expect(screen.getByText('LİSTENDEN · BU GEZİDE YOK')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Powerbank, Elektronik' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Termos, Kamp ekipmanı' })).toBeTruthy();
    // Kanvas: "BU GEZİ İÇİN ÖNERİ · KAMP, ARALIK" — tür ve ay; listede olan öneri gelmez (Termos), aralıkta kış eşyası da gelir.
    expect(screen.getByText('BU GEZİ İÇİN ÖNERİ · KAMP, ARALIK')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Bere ve eldiven, Kıyafet · listende yok' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bavuluma ekle' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(screen.getByRole('button', { name: 'Hepsini seç' }));
    expect(screen.getByText('2 eşyayı bavuluma ekle')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seçimi kaldır' })).toBeTruthy();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Bere ve eldiven, Kıyafet · listende yok' }));
    fireEvent.press(screen.getByText('3 eşyayı bavuluma ekle'));
    await act(async () => {});
    expect(screen.queryByText('Eklenemedi. Tekrar dener misin?')).toBeNull();
    await waitFor(() => expect(screen.queryByText('LİSTENDEN · BU GEZİDE YOK')).toBeNull());
    expect(mockDb.yazilan.find((y) => y.tablo === 'esyalar' && y.tur === 'insert')?.veri).toEqual({ ad: 'Bere ve eldiven', etiketler: ['kis'], kategori: 'kiyafet', kategori_id: null });
    expect(eklemeler('kisisel').map((v) => [v.ad, v.esya_id])).toEqual([
      ['Termos', 'e2'],
      ['Kafa lambası', 'e3'],
      ['Bere ve eldiven', expect.any(String)],
    ]);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim bavulum · 4' })).toBeTruthy());
  });

  it('yazınca süzülür; listede yoksa tek satır yeni eşya (kategori kendiliğinden, değiştirilebilir), "Listeme de kaydet" açık', async () => {
    ekran();
    fireEvent.press(await screen.findByRole('button', { name: 'Eşya ekle' }));
    fireEvent.changeText(await screen.findByTestId('bavul-ekle-ara'), 'ter');
    expect(screen.getByText('LİSTENDE')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Termos, Kamp ekipmanı' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Kafa lambası, Kamp ekipmanı' })).toBeNull();
    fireEvent.changeText(screen.getByTestId('bavul-ekle-ara'), 'Çadır');
    expect(screen.getByText('LİSTENDE YOK')).toBeTruthy();
    expect(screen.getByText('“Çadır” yeni eşya')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kategori: Kamp ekipmanı' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Listeme de kaydet · sonraki gezilerde gelir' }).props.value).toBe(true);
    expect(screen.getByText('Çadır’ı bavuluma ekle')).toBeTruthy();
    // Kategori değişir.
    fireEvent.press(screen.getByRole('button', { name: 'Kategori: Kamp ekipmanı' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Diğer' }));
    expect(screen.getByRole('button', { name: 'Kategori: Diğer' })).toBeTruthy();
    fireEvent.press(screen.getByText('Çadır’ı bavuluma ekle'));
    await waitFor(() => expect(eklemeler('kisisel')).toHaveLength(1));
    expect(mockDb.yazilan.find((y) => y.tablo === 'esyalar' && y.tur === 'insert')?.veri).toEqual({ ad: 'Çadır', etiketler: ['kamp'], kategori: 'diger', kategori_id: null });
    expect(eklemeler('kisisel')[0]).toEqual(expect.objectContaining({ ad: 'Çadır', kategori: 'diger', esya_id: expect.any(String) }));
  });

  it('bu gezide olan ad yazılırsa yeni eşya çıkmaz; ekleme hatası sayfada, tekrar basınca eşya listeme ikinci kez yazılmaz', async () => {
    ekran();
    fireEvent.press(await screen.findByRole('button', { name: 'Eşya ekle' }));
    fireEvent.changeText(await screen.findByTestId('bavul-ekle-ara'), 'powerbank');
    expect(screen.getByText('powerbank bu gezide zaten var')).toBeTruthy();
    expect(screen.queryByTestId('bavul-ekle-yeni')).toBeNull();
    fireEvent.changeText(screen.getByTestId('bavul-ekle-ara'), 'Çadır');
    mockDb.eklemeHatasi.canta_maddeleri = 1;
    fireEvent.press(screen.getByText('Çadır’ı bavuluma ekle'));
    expect(await screen.findByText('Eklenemedi. Tekrar dener misin?')).toBeTruthy();
    fireEvent.press(screen.getByText('Çadır’ı bavuluma ekle'));
    await waitFor(() => expect(screen.queryByTestId('bavul-ekle-ara')).toBeNull(), { timeout: 5000 });
    expect(mockDb.yazilan.filter((y) => y.tablo === 'esyalar' && y.tur === 'insert')).toHaveLength(1);
  });

  it('Ortak bölümünden açılınca ortak listeye BOŞTA ekler ("Nereye?" yok); kendi listem değişmez', async () => {
    ekran();
    fireEvent.press(await screen.findByRole('tab', { name: 'Ortak · 0' }));
    fireEvent.press(screen.getByRole('button', { name: 'Ortak eşya ekle' }));
    expect(await screen.findByRole('header', { name: 'Ortak listeye ekle' })).toBeTruthy();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Termos, Kamp ekipmanı' }));
    fireEvent.press(screen.getByText('Termos’u ortak listeye ekle'));
    await waitFor(() => expect(eklemeler('ortak')).toHaveLength(1));
    expect(eklemeler('ortak')[0]).toEqual({ trip_id: 't1', kapsam: 'ortak', ad: 'Termos', getiren_id: null, kategori: 'kamp_ekipmani' });
    expect(eklemeler('kisisel')).toEqual([]);
    await waitFor(() => expect(screen.getByText('BOŞTA · KİMSE ALMADI')).toBeTruthy());
  });
});

describe('#1614 KK5 · KK6 satır menüsü ve ortak liste', () => {
  beforeEach(() => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.canta_doldurma = [{ trip_id: 't1', user_id: 'ben' }];
    mockDb.tablolar.esyalar = [];
    mockDb.tablolar.canta_maddeleri = [
      madde({ id: 'm1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Çadır', kategori: 'kamp_ekipmani', cantada: true, created_at: '2026-11-30T10:00:00Z' }),
      madde({ id: 'o1', ad: 'Kamp ocağı', created_at: '2026-11-30T10:00:01Z' }),
      madde({ id: 'o2', ad: 'Piknik örtüsü', getiren_id: 'mert', cantada: true, created_at: '2026-11-30T10:00:02Z' }),
      madde({ id: 'o3', ad: 'Termos', getiren_id: 'ben', created_at: '2026-11-30T10:00:03Z' }),
    ];
  });

  it('⋯ menüsü: "Ortak listeye taşı" boşta taşır, Ortak bölümüne geçer, satır krem; Geri al hiçbir şey yazmaz; bildirim kapanınca tek işlemde', async () => {
    const { unmount } = ekran();
    fireEvent.press(await screen.findByRole('button', { name: 'Çadır için seçenekler' }));
    expect(screen.getByRole('button', { name: 'Birine ver…. Ortak listeye o kişinin adıyla geçer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bu geziden çıkar' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye taşı. Kimse almamış olarak durur; isteyen “Ben getiririm” der' }));
    expect(screen.getByText('Çadır ortak listeye taşındı · boşta')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ortak · 4, 2 boşta' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('Az önce taşındı')).toBeTruthy();
    // Geçici satırda "Ben getiririm" kapalı (yazılana kadar).
    expect(screen.getByRole('button', { name: 'Ben getiririm · Çadır' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    // Geri al: Benim bölümüne dönülür, eşya yerinde.
    expect(screen.getByRole('tab', { name: 'Ortak · 3, 1 boşta' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Benim bavulum · 2' }).props.accessibilityState).toEqual({ selected: true });
    expect(mockDb.rpc.some((r) => r.ad === 'canta_ortaga_gec')).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Çadır için seçenekler' }));
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye taşı. Kimse almamış olarak durur; isteyen “Ben getiririm” der' }));
    unmount();
    await waitFor(() => expect(mockDb.rpc.filter((r) => r.ad === 'canta_ortaga_gec').map((r) => r.args)).toEqual([{ p_madde: 'm1' }]));
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.ad === 'Çadır')).toEqual(expect.objectContaining({ kapsam: 'ortak', getiren_id: null, cantada: false }));
  });

  it('uzun basma da menüyü açar; "Bu geziden çıkar" eşyayı çıkarır', async () => {
    ekran();
    fireEvent(await screen.findByRole('checkbox', { name: 'Çadır' }), 'longPress');
    fireEvent.press(screen.getByRole('button', { name: 'Bu geziden çıkar' }));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_maddeleri' && y.tur === 'delete')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Çadır' })).toBeNull());
  });

  it('KK6 Ortak: önce Boşta ("Ben getiririm"), sonra Getirilenler (kişi ve "bavulunda"); sayaç "n / m alındı"; Bavul başlığındaki rozet boşta sayısı', async () => {
    ekran();
    fireEvent.press(await screen.findByRole('tab', { name: 'Ortak · 3, 1 boşta' }));
    expect(screen.getByText('BOŞTA · KİMSE ALMADI')).toBeTruthy();
    expect(screen.getByText('GETİRİLENLER')).toBeTruthy();
    expect(screen.getByText('2 / 3 alındı')).toBeTruthy();
    expect(screen.getByText('Mert getiriyor · bavulunda')).toBeTruthy();
    expect(screen.getByText('Sen getiriyorsun')).toBeTruthy();
    // Kendi getirdiğimde sağdaki yuvarlak "bavula koydum".
    fireEvent.press(screen.getByRole('checkbox', { name: 'Bavuluma koydum · Termos' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.cantada).toBe(true));
    fireEvent.press(screen.getByRole('button', { name: 'Ben getiririm · Kamp ocağı' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o1')?.getiren_id).toBe('ben'));
    await waitFor(() => expect(screen.getByText('3 / 3 alındı')).toBeTruthy());
    expect(screen.queryByText('BOŞTA · KİMSE ALMADI')).toBeNull();
  });

  it('başkasının getirdiğine dokununca kimin getirdiği bildirimde (yönetici değilsem)', async () => {
    mockDb.tablolar.members = [{ ...UYELER[0], role: 'member' }, { ...UYELER[1], role: 'owner' }];
    ekran();
    fireEvent.press(await screen.findByRole('tab', { name: 'Ortak · 3, 1 boşta' }));
    fireEvent.press(screen.getByRole('button', { name: 'Piknik örtüsü, Mert getiriyor · bavulunda' }));
    expect(screen.getByText(/Mert getiriyor · yalnız/)).toBeTruthy();
  });
});

describe('#957 KK1 Bavul ekranı "Eşya listeme git" kilidini odağa bağlar', () => {
  it('bavul ekranı kilit kancasını çağırır', async () => {
    const kanca = jest.spyOn(cantamaGitModulu, 'useCantamaGitKilidi');
    mockDb.tablolar.trips = [SEYAHAT];
    ekran();
    await waitFor(() => expect(kanca).toHaveBeenCalled());
    kanca.mockRestore();
  });
});
