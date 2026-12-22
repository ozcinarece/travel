// #800 Çanta v20 Parça 1 ekran akışları (sahte Supabase): Eşya listem ilk açılışta boşsa başlangıç listesini bir kez yükler (KK2)
// ve sayılı haplarla süzülen tabloda gösterir (#869 KK4), üstteki kutuyla eşya ekler (#869 KK5); seyahat menüsü › Çanta, çantam
// boşken önce "Listemden doldur"u açar (KK5), eklenenler Benim çantam'a düşer ve gezinin türü yazılır (KK6). Parça 2: ortak liste
// (KK7), "Kim getirecek?" (KK8), "Başkasına ver" (KK9), doldurmada ortak listede başkasının getirdiği eşya işaretsiz. #806:
// doldurma bir kez (KK3), bant hataları ve Tekrar dene (KK+T4), ortak silmede ve Başkasına ver'de Geri al (KK+P2-1, KK+P2-3).
// #869: "↗ Ortak" (KK8), Hızlı ekle (KK9). #932: Profil › Çantam kategori başlıklı liste ve bant artısıyla ekleme (KK1–KK10,
// KK13, KK16–KK17); gezide Benim çantam bant artısı (KK11). #967: artıya basınca klavye (odak kutu yerleşince). #951: hap şeridi, web blur, sabit bant sırası, sabit Ekle, üstlenilen "zaten var". Google'a istek yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { act } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Dimensions, Keyboard, Platform, ScrollView, StyleSheet, TextInput, type KeyboardEvent, type ViewStyle } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import * as cantamaGitModulu from '@/features/profil/cantamaGit';
import * as hareketTemel from '@/ui/hareketTemel';
import { SURE } from '@/ui/hareketTemel';

import CantaEkrani from '../../../app/seyahat/[id]/canta';
import { EsyaListem } from '../EsyaListem';
import { YENIDEN_ODAK_SURE } from '../KategoriyeEkle';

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
        if (ad === 'canta_baskasina_ver') return { data: 'yeni', error: null };
        if (ad === 'canta_ortaga_gec') {
          // #869 KK8: kişisel satır benim adıma ortak satıra döner (çantada korunur).
          const { p_madde } = args as unknown as { p_madde: string };
          mockDb.tablolar.canta_maddeleri = (mockDb.tablolar.canta_maddeleri ?? []).map((m) =>
            m.id === p_madde ? { ...m, id: `${p_madde}-ortak`, kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', kategori_id: null, esya_id: null } : m,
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
/** #1039 KK7: Pressable'ın basılı stili; ana öğeden yukarı çıkıp stil işlevini `pressed: true` ile çözer. */
function basiliStil(el: { props: { style?: unknown }; parent?: unknown }): Record<string, unknown> {
  let d = el as { props?: { style?: unknown }; parent?: unknown } | null;
  while (d) {
    const st = d.props?.style;
    if (typeof st === 'function') return StyleSheet.flatten(st({ pressed: true }) as never) as Record<string, unknown>;
    d = (d.parent ?? null) as typeof d;
  }
  throw new Error('Pressable stil işlevi bulunamadı');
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

describe('#932 Profil › Çantam (kategori başlıklı liste)', () => {
  const MAYO = { id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' };
  const FENER = { id: 'e2', ad: 'Kafa feneri', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:01Z' };
  const HAVLU = { id: 'e7', ad: 'Plaj havlusu', kategori: 'plaj', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:03Z' };
  const SARJ = { id: 'e8', ad: 'Şarj aleti', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:04Z' };
  const sayilar = () => screen.getAllByRole('button').filter((b) => /\(\d+\)$/.test(String(b.props.accessibilityLabel ?? ''))).map((b) => b.props.accessibilityLabel);
  const hap = (ad: string) => screen.getAllByRole('button').find((b) => b.props.accessibilityLabel === ad)!;
  const basliklar = () => screen.getAllByRole('header').map((h) => h.props.children);
  const kutu = () => screen.getByTestId('satir-ici-yazi');
  const kutular = () => screen.queryAllByTestId('satir-ici-kutu');
  const ekle = () => screen.getByTestId('satir-ici-ekle');
  const eklenenler = () => mockDb.yazilan.filter((y) => y.tablo === 'esyalar' && y.tur === 'insert').map((y) => y.veri);
  const satirAdlari = () => screen.getAllByTestId(/^esya-satir-/).map((x) => String(x.props.accessibilityLabel).split(',')[0]);
  const zemin = (el: { props: { [k: string]: unknown } }) =>
    (StyleSheet.flatten((typeof el.props.style === 'function' ? el.props.style({ pressed: false }) : el.props.style) as ViewStyle) as ViewStyle | undefined)?.backgroundColor;

  it('KK1–KK4: başlangıç listesi bir kez; renkli bantlar (ikon, BÜYÜK HARF, sayı, artı), satırda tür etiketleri; tablo başlığı ve üst kutu yok', async () => {
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (24)')).toBeTruthy());
    expect(mockDb.rpc).toHaveLength(1);
    expect((mockDb.rpc[0].args as { p_esyalar: unknown[] }).p_esyalar).toHaveLength(24);
    // KK1 · KK4: tablo başlığı ve "Yeni eşya yaz…" kutusu yok.
    for (const b of ['EŞYA', 'KATEGORİ', 'GEZİ TÜRÜ']) expect(screen.queryByText(b, { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByLabelText('Yeni eşya yaz…')).toBeNull();
    // "Tümü"de boş kategori bandı da görünür (Bebek, Çocuk, Diğer: "0" ve artısıyla), dolu bantlardan sonra; ikisinde de başlığa
    // göre, "Diğer" en sonda (Ürün kararı, PR #942 inceleme 2).
    expect(basliklar()).toEqual(['BELGELER', 'ELEKTRONİK', 'KAMP EKİPMANI', 'KIYAFET', 'KİŞİSEL BAKIM', 'PLAJ', 'SAĞLIK', 'YİYECEK VE İÇECEK', 'BEBEK', 'ÇOCUK', 'DİĞER']);
    expect(within(screen.getByTestId('bant-bebek')).getByText('0', { includeHiddenElements: true })).toBeTruthy();
    expect(within(screen.getByTestId('bant-bebek')).getByRole('button', { name: 'Bebek kategorisine eşya ekle' })).toBeTruthy();
    // #900 renkleri ve ikonu; sayı; KK5 artı (28 pt beyaz, dokunma 44) kategori renginde.
    const kamp = screen.getByTestId('bant-kamp_ekipmani');
    expect(StyleSheet.flatten(kamp.props.style).backgroundColor).toBe('#E3F4EC');
    expect(StyleSheet.flatten(within(kamp).getByRole('header').props.style).color).toBe('#0E7A52');
    // Madde 8: ekran okuyucu bandı tek etiketle okur; görünen sayı ayrıca okunmaz.
    expect(within(kamp).getByRole('header').props.accessibilityLabel).toBe('Kamp ekipmanı, 4 eşya');
    expect(within(kamp).getByText('4', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    expect(within(kamp).getByText('4', { includeHiddenElements: true })).toBeTruthy();
    expect(within(kamp).UNSAFE_getAllByType(Ikon).map((i) => [i.props.ad, i.props.renk])).toEqual([
      ['kKamp', '#0E7A52'],
      ['arti', '#0E7A52'],
    ]);
    const arti = screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' });
    expect(StyleSheet.flatten(typeof arti.props.style === 'function' ? arti.props.style({ pressed: false }) : arti.props.style)).toMatchObject({ width: 28, height: 28, borderRadius: 14, backgroundColor: '#ffffff' });
    expect(arti.props.hitSlop).toBe(8);
    // Kanvasta ikonu olmayan kategori: yalnız artı.
    expect(within(screen.getByTestId('bant-yiyecek')).UNSAFE_getAllByType(Ikon).map((i) => i.props.ad)).toEqual(['arti']);
    // KK2: satır — ad, sağda kısa adla tür etiketleri; türü yoksa düz "Her gezi". Ekran okuyucu uzun adı okur.
    expect(within(screen.getByLabelText('Araç içi telefon tutucu, Araba yolculuğu')).getByText('Araba')).toBeTruthy();
    const krem = screen.getByLabelText('Güneş kremi, Deniz tatili · Kamp');
    expect(within(krem).getByText('Deniz')).toBeTruthy();
    expect(within(krem).getByText('Kamp')).toBeTruthy();
    expect(within(screen.getByLabelText('Powerbank, Her gezi')).getByText('Her gezi')).toBeTruthy();
    // KK3: haplar aynen; süzgeç seçiliyken boş kalan bant gizlenir.
    expect(sayilar().slice(0, 3)).toEqual(['Tümü (24)', 'Her gezi (9)', 'Kamp (7)']);
    expect(hap('Tümü (24)').props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(hap('Yurt dışı (1)'));
    expect(basliklar()).toEqual(['BELGELER']);
    expect(screen.getByText('Pasaport')).toBeTruthy();
    expect(screen.queryByText('Powerbank')).toBeNull();
    fireEvent.press(hap('Her gezi (9)'));
    expect(screen.getByText('Powerbank')).toBeTruthy();
    expect(screen.queryByText('Pasaport')).toBeNull();
    expect(basliklar()).not.toContain('PLAJ');
    expect(basliklar()).not.toContain('BEBEK');
  });

  it('KK1 · KK3 · KK5: "Tümü"de eşya yokken bütün kategori bantları "0" ve artısıyla görünür; artı o kategoriye ekler', async () => {
    // Başlangıç listesi daha önce yüklendi, kullanıcı hepsini sildi: liste boş kalır.
    mockDb.baslatildi = true;
    mockDb.tablolar.esyalar = [];
    mockDb.tablolar.esya_kategorileri = [{ id: 'k1', ad: 'Aksesuar', created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (0)')).toBeTruthy());
    // #869 madde 1 (kanvas `Profil_v41_BosHaller` A): haplar yerinde; bantların üstünde kartsız, sol hizalı boş blok.
    const bos = screen.getByTestId('esya-listem-bos');
    expect(within(bos).getByText('Eşya listen boş')).toHaveStyle({ fontSize: 16, fontFamily: 'Figtree_800ExtraBold' });
    expect(within(bos).getByText('Bir kategorinin artısına dokun, eşyanın adını yaz. Yeni gezide çantan bu listeden dolar.')).toHaveStyle({ fontSize: 14, color: '#4a5274' });
    expect(StyleSheet.flatten(bos.props.style)).toMatchObject({ paddingHorizontal: 16 });
    expect(StyleSheet.flatten(bos.props.style).backgroundColor).toBeUndefined();
    // Blok bantların üstünde (tablonun ilk öğesi); haplar yerinde.
    const sira = [...new Set(screen.getByTestId('esya-tablosu').findAll((n) => /^(esya-listem-bos|grup-)/.test(String(n.props.testID ?? ''))).map((n) => n.props.testID))];
    expect(sira.slice(0, 2)).toEqual(['esya-listem-bos', 'grup-ozel:k1']);
    expect(hap('Tümü (0)')).toBeTruthy();
    // #1197 KK1: boş başlığı da başlık (header) rolünde, bantlardan önce.
    expect(basliklar()).toEqual(['Eşya listen boş', 'AKSESUAR', 'BEBEK', 'BELGELER', 'ÇOCUK', 'ELEKTRONİK', 'KAMP EKİPMANI', 'KIYAFET', 'KİŞİSEL BAKIM', 'PLAJ', 'SAĞLIK', 'YİYECEK VE İÇECEK', 'DİĞER']);
    const anahtarlar = ['ozel:k1', 'bebek', 'belgeler', 'cocuk', 'elektronik', 'kamp_ekipmani', 'kiyafet', 'kisisel_bakim', 'plaj', 'saglik', 'yiyecek', 'diger'];
    for (const a of anahtarlar) {
      const grup = screen.getByTestId(`grup-${a}`);
      expect(within(grup).getByText('0', { includeHiddenElements: true })).toBeTruthy();
      expect(within(grup).getAllByRole('button').filter((b) => /eşya ekle$/.test(String(b.props.accessibilityLabel)))).toHaveLength(1);
    }
    expect(screen.getByRole('button', { name: 'Aksesuar kategorisine eşya ekle' })).toBeTruthy();
    // Boş kategoriye doğrudan ekleme: artı kutuyu o bandın altında açar, eklenen eşya o kategoriye girer.
    fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
    expect(within(screen.getByTestId('grup-bebek')).getByTestId('satir-ici-kutu')).toBeTruthy();
    fireEvent.changeText(kutu(), 'Biberon');
    fireEvent.press(ekle());
    await waitFor(() => expect(eklenenler()).toEqual([expect.objectContaining({ ad: 'Biberon', kategori: 'bebek', kategori_id: null })]));
    await waitFor(() => expect(within(screen.getByTestId('grup-bebek')).getByText('Biberon')).toBeTruthy());
    expect(screen.queryByTestId('esya-listem-bos')).toBeNull();
  });

  it('#1197 KK1 · KK2 · KK4: liste boşken "Her gezi" süzgecinde de boş bantlar artısıyla; artı ekler; liste doluyken süzgeç aynen', async () => {
    mockDb.baslatildi = true;
    mockDb.tablolar.esyalar = [];
    mockDb.tablolar.esya_kategorileri = [];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (0)')).toBeTruthy());
    expect(screen.getByRole('header', { name: 'Eşya listen boş' })).toBeTruthy();
    fireEvent.press(hap('Her gezi (0)'));
    expect(hap('Her gezi (0)').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('esya-listem-bos')).toBeTruthy();
    const hepsi = ['BEBEK', 'BELGELER', 'ÇOCUK', 'ELEKTRONİK', 'KAMP EKİPMANI', 'KIYAFET', 'KİŞİSEL BAKIM', 'PLAJ', 'SAĞLIK', 'YİYECEK VE İÇECEK', 'DİĞER'];
    expect(basliklar()).toEqual(['Eşya listen boş', ...hepsi]);
    for (const a of ['bebek', 'belgeler', 'cocuk', 'elektronik', 'kamp_ekipmani', 'kiyafet', 'kisisel_bakim', 'plaj', 'saglik', 'yiyecek', 'diger']) {
      expect(within(screen.getByTestId(`grup-${a}`)).getAllByRole('button').filter((b) => /eşya ekle$/.test(String(b.props.accessibilityLabel)))).toHaveLength(1);
    }
    // Artı "Her gezi"de de kutuyu açar; eklenen eşya bantlar yerindeyken görünür (bu açılışta eklenenler süzgeçten bağımsız).
    fireEvent.press(screen.getByRole('button', { name: 'Plaj kategorisine eşya ekle' }));
    fireEvent.changeText(kutu(), 'Mayo');
    fireEvent.press(ekle());
    await waitFor(() => expect(within(screen.getByTestId('grup-plaj')).getByText('Mayo')).toBeTruthy());
    expect(eklenenler()).toEqual([expect.objectContaining({ ad: 'Mayo', kategori: 'plaj', etiketler: [] })]);
    expect(basliklar()).toEqual(hepsi);
    // Kutu kapanınca liste dolu: "Her gezi" süzgeci eskisi gibi yalnız dolu bandı gösterir.
    fireEvent.press(ekle());
    await waitFor(() => expect(kutular()).toHaveLength(0));
    expect(basliklar()).toEqual(['PLAJ']);
  });

  it('KK6 · KK8 · #951 KK3: "Tümü"de boş banda ekleme bandı yerinden oynatmaz; kutu kapanınca da yerinde, süzgeç değişince sıra yeniden', async () => {
    mockDb.tablolar.esyalar = [MAYO, FENER, HAVLU, SARJ];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (4)')).toBeTruthy());
    const once = ['ELEKTRONİK', 'KAMP EKİPMANI', 'KIYAFET', 'PLAJ', 'BEBEK', 'BELGELER', 'ÇOCUK', 'KİŞİSEL BAKIM', 'SAĞLIK', 'YİYECEK VE İÇECEK', 'DİĞER'];
    expect(basliklar()).toEqual(once);
    fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
    fireEvent.changeText(kutu(), 'Biberon');
    fireEvent.press(ekle());
    await waitFor(() => expect(within(screen.getByTestId('grup-bebek')).getByText('Biberon')).toBeTruthy());
    expect(basliklar()).toEqual(once);
    expect(within(screen.getByTestId('grup-bebek')).getByTestId('satir-ici-kutu')).toBeTruthy();
    expect(within(screen.getByTestId('grup-bebek')).getByText('Eklendi')).toBeTruthy();
    fireEvent.changeText(kutu(), 'Mama önlüğü');
    fireEvent.press(ekle());
    await waitFor(() => expect(within(screen.getByTestId('grup-bebek')).getByText('Mama önlüğü')).toBeTruthy());
    expect(basliklar()).toEqual(once);
    // Kutu boşken Ekle kutuyu kapatır (KK9). #951 KK3: Bebek bu açılışta yerinde kalır (kaydırırken kutu kapanınca zıplamaz).
    fireEvent.press(ekle());
    await waitFor(() => expect(kutular()).toHaveLength(0));
    expect(basliklar()).toEqual(once);
    // Süzgeç değişince sıra yeniden hesaplanır; "Tümü"ye dönünce Bebek dolu bantların arasında, başlığa göre.
    fireEvent.press(hap('Her gezi (3)'));
    fireEvent.press(hap('Tümü (6)'));
    expect(basliklar().slice(0, 5)).toEqual(['BEBEK', 'ELEKTRONİK', 'KAMP EKİPMANI', 'KIYAFET', 'PLAJ']);
  });

  it('#951 KK3: kutu açıkken bandın son eşyası silinince bant ve açık kutu yerinde kalır', async () => {
    mockDb.tablolar.esyalar = [MAYO, FENER, HAVLU, SARJ];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (4)')).toBeTruthy());
    const once = basliklar();
    fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
    expect(within(screen.getByTestId('grup-kamp_ekipmani')).getByTestId('satir-ici-kutu')).toBeTruthy();
    // Kaydırıp sil: bantta "silindi · Geri al"; satır gizlenir, Kamp ekipmanı boşalır.
    fireEvent.press(screen.getByLabelText('Sil · Kafa feneri'));
    await waitFor(() => expect(screen.queryByText('Kafa feneri')).toBeNull());
    expect(basliklar()).toEqual(once);
    expect(within(screen.getByTestId('grup-kamp_ekipmani')).getByTestId('satir-ici-kutu')).toBeTruthy();
    expect(within(screen.getByTestId('grup-kamp_ekipmani')).getByText('0', { includeHiddenElements: true })).toBeTruthy();
  });

  it('#951 KK2 (web): boş kutu, işaretçi basılıyken odak giderse dokunulan öğe çalışana kadar kapanmaz', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'web' });
    const g = globalThis as { document?: unknown };
    const eskiBelge = g.document;
    const olaylar: Record<string, () => void> = {};
    g.document = {
      addEventListener: (ad: string, f: () => void) => {
        olaylar[ad] = f;
      },
      removeEventListener: (ad: string) => {
        delete olaylar[ad];
      },
    };
    const turSonra = () => act(() => new Promise<void>((coz) => setTimeout(coz, 0)));
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
      expect(within(screen.getByTestId('grup-bebek')).getByTestId('satir-ici-kutu')).toBeTruthy();
      // Fare: başka bandın artısına basılır; işaretçi iner, kutu odağı kaybeder; kutu kapanmaz, artı kutuyu oraya taşır.
      act(() => olaylar.pointerdown());
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      act(() => olaylar.pointerup());
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      act(() => olaylar.click());
      await turSonra();
      expect(within(screen.getByTestId('grup-kamp_ekipmani')).getByTestId('satir-ici-kutu')).toBeTruthy();
      expect(kutular()).toHaveLength(1);
      // Dokunmatik: odak `pointerup`'tan sonra gider; yine dokunulan artı çalışır.
      act(() => olaylar.pointerdown());
      act(() => olaylar.pointerup());
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      act(() => olaylar.click());
      await turSonra();
      expect(within(screen.getByTestId('grup-kiyafet')).getByTestId('satir-ici-kutu')).toBeTruthy();
      // Kutudaki hapa basmak kutuyu kapatmaz.
      act(() => olaylar.pointerdown());
      fireEvent(kutu(), 'blur');
      act(() => olaylar.pointerup());
      fireEvent.press(screen.getByRole('checkbox', { name: 'Her gezi' }));
      act(() => olaylar.click());
      await turSonra();
      expect(kutular()).toHaveLength(1);
      // Boş bir yere basılırsa tıklamadan sonra kapanır.
      act(() => olaylar.pointerdown());
      fireEvent(kutu(), 'blur');
      act(() => olaylar.pointerup());
      expect(kutular()).toHaveLength(1);
      act(() => olaylar.click());
      await turSonra();
      expect(kutular()).toHaveLength(0);
      // Klavyeyle (işaretçi yok) odak giderse hemen kapanır.
      fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(0);
    } finally {
      g.document = eskiBelge;
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });

  it('#959 KK2 (web): bırakma gelmeyen dokunuştan sonra tuşa basılınca basılı hal düşer; bekleyen kapanış çalışır, Tab hemen kapatır', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'web' });
    const g = globalThis as { document?: unknown };
    const eskiBelge = g.document;
    const olaylar: Record<string, (e?: unknown) => void> = {};
    g.document = {
      addEventListener: (ad: string, f: (e?: unknown) => void) => {
        olaylar[ad] = f;
      },
      removeEventListener: (ad: string) => {
        delete olaylar[ad];
      },
    };
    const tusa = (e: { key: string; repeat?: boolean }) => olaylar.keydown(e);
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      // Kaydırma çubuğu: işaretçi iner, bırakma ve tıklama hiç gelmez; odak gider, kapanış bekler.
      fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
      act(() => olaylar.pointerdown());
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      // Değiştirici tuş ve otomatik tekrar basılı hali düşürmez (Shift'le tıklama).
      act(() => tusa({ key: 'Shift' }));
      act(() => tusa({ key: 'a', repeat: true }));
      expect(kutular()).toHaveLength(1);
      // Tuşa basılınca bekleyen kapanış hemen çalışır.
      act(() => tusa({ key: 'Tab' }));
      expect(kutular()).toHaveLength(0);
      // Kutu odaktayken takılı kalan basılı hal: Tab (önce keydown, sonra blur) kutuyu hemen kapatır.
      fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
      act(() => olaylar.pointerdown());
      act(() => tusa({ key: 'Tab' }));
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(0);
      // Kutuda yazı varken tuş kutuyu kapatmaz.
      fireEvent.press(screen.getByRole('button', { name: 'Bebek kategorisine eşya ekle' }));
      fireEvent.changeText(kutu(), 'Bez');
      act(() => olaylar.pointerdown());
      fireEvent(kutu(), 'blur');
      act(() => tusa({ key: 'z' }));
      expect(kutular()).toHaveLength(1);
    } finally {
      g.document = eskiBelge;
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });

  it('#951 KK4: istek sürerken Ekle düğmesi "Ekle" yazısıyla kalır (dönen simgeye geçmez); meşgul hali ekran okuyucuda', async () => {
    mockDb.tablolar.esyalar = [MAYO];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
    fireEvent.changeText(kutu(), 'Şapka');
    fireEvent.press(ekle());
    expect(ekle().props.accessibilityState).toMatchObject({ busy: true });
    expect(within(ekle()).getByText('Ekle')).toBeTruthy();
    expect(within(ekle()).UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    await waitFor(() => expect(ekle().props.accessibilityState).toMatchObject({ busy: false }));
    expect(within(ekle()).getByText('Ekle')).toBeTruthy();
  });

  it('#951 KK1: yatay hap şeridi dikeyde küçülmez', async () => {
    mockDb.tablolar.esyalar = [MAYO];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    const serit = screen.UNSAFE_getAllByType(ScrollView).find((x) => x.props.horizontal)!;
    expect(StyleSheet.flatten(serit.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 0 });
  });

  it('KK2: satıra dokununca düzenle sayfası açılır, kaydedince eşya güncellenir', async () => {
    mockDb.tablolar.esyalar = [MAYO];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    expect(mockDb.rpc).toHaveLength(0);
    fireEvent.press(screen.getByLabelText('Mayo, Deniz tatili'));
    expect(screen.getByText('Eşyayı düzenle')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), 'Bikini');
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'esyalar' && y.tur === 'update')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ ad: 'Bikini', etiketler: ['deniz'], kategori: 'kiyafet', kategori_id: null });
  });

  it('#806 KK+T5: düzenlemede Sil onaysız; satır düşer, sayı azalır, bantta "{ad} silindi" + Geri al; bant kapanınca silinir', async () => {
    mockDb.tablolar.esyalar = [MAYO, { id: 'e3', ad: 'Güneş kremi', kategori: 'kisisel_bakim', kategori_id: null, etiketler: ['deniz', 'kamp'], created_at: '2026-11-30T10:00:01Z' }];
    const { unmount } = render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Güneş kremi, Deniz tatili · Kamp'));
    fireEvent.press(screen.getAllByText('Sil').at(-1)!);
    expect(screen.queryByText('Eşyayı düzenle')).toBeNull();
    expect(screen.getByText('Güneş kremi silindi')).toBeTruthy();
    expect(screen.getByText('Tümü (1)')).toBeTruthy();
    expect(screen.queryByText('Güneş kremi')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(screen.getByText('Tümü (2)')).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'delete')).toBe(false);
    fireEvent.press(screen.getByLabelText('Sil · Güneş kremi'));
    unmount();
    await waitFor(() => expect(mockDb.tablolar.esyalar.map((e) => e.id)).toEqual(['e1']));
  });

  it('KK5–KK8 · KK13: artı bandın altında kutuyu açar (odak, kategori renginde 2 pt çerçeve, tuş "Ekle"); Ekle kategoriye ekler, kutu açık ve boş kalır; yeni satır 1,5 sn "Eklendi"', async () => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      expect(kutular()).toHaveLength(0);
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      expect(kutular()).toHaveLength(1);
      // KK6 · KK13: odak kutuya (klavye açılır), ekran okuyucu odağı da. #967 KK1: yerelde kutu yerleştikten sonra.
      expect(odak.mock.calls.length).toBe(ilk);
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      expect(mockErisimOdagi).toHaveBeenLastCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'satir-ici-yazi' }) }));
      expect(kutu().props.accessibilityLabel).toBe('Kamp ekipmanı · eşyanın adı');
      expect(StyleSheet.flatten(kutu().props.style)).toMatchObject({ borderWidth: 2, borderColor: '#0E7A52', height: 40, borderRadius: 10 });
      expect(kutu().props.returnKeyLabel).toBe('Ekle');
      expect(kutu().props.submitBehavior).toBe('submit');
      // Ekle 40 pt, dokunma alanı 44.
      expect(StyleSheet.flatten(ekle().props.style)).toMatchObject({ height: 40 });
      expect(ekle().props.hitSlop).toEqual({ top: 2, bottom: 2 });
      // KK7: "Hangi gezilerde?" — Kamp ekipmanı → Kamp ön seçili; "Her gezi" ve "+ Tür".
      expect(screen.getByText('Hangi gezilerde?')).toBeTruthy();
      expect(screen.getByRole('checkbox', { name: 'Kamp' }).props.accessibilityState).toEqual({ checked: true });
      expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: false });
      expect(screen.getByRole('button', { name: '+ Tür' })).toBeTruthy();
      // KK8: Ekle düğmesi.
      fireEvent.changeText(kutu(), 'Kamp ocağı');
      fireEvent.press(ekle());
      await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
      expect(eklenenler()).toEqual([{ ad: 'Kamp ocağı', etiketler: ['kamp'], kategori: 'kamp_ekipmani', kategori_id: null }]);
      await waitFor(() => expect(kutu().props.value).toBe(''));
      expect(kutular()).toHaveLength(1);
      const yeni = screen.getByLabelText('Kamp ocağı, Kamp, eklendi');
      expect(within(yeni).getByText('Eklendi')).toBeTruthy();
      expect(zemin(yeni)).toBe('#F2FAF6');
      expect(duyuru).toHaveBeenCalledWith('Kamp ocağı eklendi');
      // Arka arkaya: klavyenin Ekle tuşu; yeni satırlar kategorinin başında, en yenisi üstte.
      fireEvent.changeText(kutu(), 'Çakmak');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Tümü (4)')).toBeTruthy());
      expect(satirAdlari()).toEqual(['Çakmak', 'Kamp ocağı', 'Kafa feneri', 'Mayo']);
      expect(within(screen.getByTestId('bant-kamp_ekipmani')).getByText('3', { includeHiddenElements: true })).toBeTruthy();
      // 1,5 sn sonra normal satır.
      await waitFor(() => expect(screen.getByLabelText('Kamp ocağı, Kamp')).toBeTruthy(), { timeout: 3000 });
      await waitFor(() => expect(screen.queryByText('Eklendi')).toBeNull(), { timeout: 3000 });
      expect(zemin(screen.getByLabelText('Kamp ocağı, Kamp'))).toBe('#ffffff');
    } finally {
      duyuru.mockRestore();
      odak.mockRestore();
    }
  }, 15000);

  it('KK7 · KK9: ön seçim süzgeçten ya da kategoriden (Plaj → Deniz, diğerleri → Her gezi); kutu başka banda taşınır; "+ Tür" tür seçicisini açar', async () => {
    mockDb.tablolar.esyalar = [MAYO, FENER, HAVLU, SARJ];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (4)')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Plaj kategorisine eşya ekle' }));
    expect(screen.getByRole('checkbox', { name: 'Deniz tatili' }).props.accessibilityState).toEqual({ checked: true });
    // KK9: başka bandın artısı kutuyu oraya taşır; aynı anda tek kutu.
    fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
    expect(kutular()).toHaveLength(1);
    expect(within(screen.getByTestId('grup-elektronik')).getByTestId('satir-ici-kutu')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.queryByRole('checkbox', { name: 'Deniz tatili' })).toBeNull();
    // Süzgeç "Deniz": boş kalan bantlar (ve içindeki kutu) gizlenir; Kıyafet'te ön seçim Deniz.
    fireEvent.press(hap('Deniz (2)'));
    expect(basliklar()).toEqual(['KIYAFET', 'PLAJ']);
    expect(kutular()).toHaveLength(0);
    fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
    expect(screen.getByRole('checkbox', { name: 'Deniz tatili' }).props.accessibilityState).toEqual({ checked: true });
    // "+ Tür": #898 KK3 perdesi "Kapat"; seçilen tür hapta görünür.
    fireEvent.press(screen.getByRole('button', { name: '+ Tür' }));
    expect(screen.getByTestId('gezi-turu-perde').props.accessibilityLabel).toBe('Kapat');
    fireEvent.press(screen.getByRole('checkbox', { name: 'Araba yolculuğu' }));
    fireEvent.press(screen.getByTestId('gezi-turu-tamam'));
    expect(screen.getByRole('checkbox', { name: 'Araba yolculuğu' }).props.accessibilityState).toEqual({ checked: true });
    expect(kutular()).toHaveLength(1);
    fireEvent.changeText(kutu(), 'Şapka');
    fireEvent.press(ekle());
    await waitFor(() => expect(eklenenler()).toHaveLength(1));
    expect(eklenenler()[0]).toEqual({ ad: 'Şapka', etiketler: ['deniz', 'araba'], kategori: 'kiyafet', kategori_id: null });
    // Seçili hapa dokununca tür kalkar; hiçbiri kalmazsa "Her gezi".
    fireEvent.press(screen.getByRole('checkbox', { name: 'Deniz tatili' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Araba yolculuğu' }));
    expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: true });
  });

  it('öz-inceleme 1: "Tekrar dene" başarısız istekteki ad, kategori ve türlerle dener; kutunun o anki haline dokunmaz', async () => {
    mockDb.tablolar.esyalar = [MAYO, FENER];
    mockDb.eklemeHatasi.esyalar = 1;
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
    fireEvent.changeText(kutu(), 'Termos');
    fireEvent.press(ekle());
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    // Kullanıcı kutuyu başka banda taşıdı ve başka bir ad yazdı.
    fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
    fireEvent.changeText(kutu(), 'Şapka');
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(eklenenler()).toHaveLength(1));
    expect(eklenenler()[0]).toEqual({ ad: 'Termos', etiketler: ['kamp'], kategori: 'kamp_ekipmani', kategori_id: null });
    expect(kutu().props.value).toBe('Şapka');
    expect(kutu().props.accessibilityLabel).toBe('Kıyafet · eşyanın adı');
  });

  it('öz-inceleme 2: "zaten var" görünen listede aranır (silindi bandındaki satır sayılmaz); satır görünür alana kayar; kutunun altında uyarı (satır görünse de)', async () => {
    const SAPKA = { id: 'e4', ad: 'Şapka', kategori: 'kiyafet', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:02Z' };
    const kaydir = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
    kaydir.mockClear();
    mockDb.tablolar.esyalar = [MAYO, SAPKA];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    // Satır kutunun altında, görünür alanın dışında: "zaten var" oraya kaydırır.
    fireEvent(screen.getByTestId('esya-tablosu'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
    fireEvent(screen.getByTestId('grup-kiyafet'), 'layout', { nativeEvent: { layout: { x: 0, y: 100, width: 390, height: 300 } } });
    fireEvent(screen.getByTestId('satir-yeri-e1'), 'layout', { nativeEvent: { layout: { x: 0, y: 240, width: 390, height: 40 } } });
    fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
    kaydir.mockClear();
    fireEvent.changeText(kutu(), 'mayo');
    fireEvent.press(ekle());
    // Satırın altı 380; görünür alt 300 − 8: 380 − 292 = 88.
    expect(kaydir).toHaveBeenLastCalledWith({ y: 88, animated: true });
    // Satır görünürken de kutunun altında kısa uyarı.
    expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Mayo bu kategoride zaten var');
    // Süzgeç "Kamp": Mayo çizili değil → yine kutunun altında kısa uyarı; yazınca kalkar.
    fireEvent.press(hap('Kamp (1)'));
    expect(kutular()).toHaveLength(1);
    fireEvent.press(ekle());
    expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Mayo bu kategoride zaten var');
    fireEvent.changeText(kutu(), 'may');
    expect(screen.queryByTestId('satir-ici-uyari')).toBeNull();
    expect(eklenenler()).toEqual([]);
    // Silinip "Geri al" bandında bekleyen satır sayılmaz: aynı ad eklenebilir.
    fireEvent.press(hap('Tümü (2)'));
    fireEvent.press(screen.getByLabelText('Sil · Mayo'));
    expect(screen.getByText('Mayo silindi')).toBeTruthy();
    fireEvent.changeText(kutu(), 'Mayo');
    fireEvent.press(ekle());
    await waitFor(() => expect(eklenenler()).toEqual([{ ad: 'Mayo', etiketler: [], kategori: 'kiyafet', kategori_id: null }]));
  });

  it('öz-inceleme 4 · 5: süzgeç değişince ön seçim yeniden (haplar elle değişmediyse); süzgeç dışı eklenen "Eklendi" ile görünür, kutu kapanınca süzgece döner', async () => {
    const SAPKA = { id: 'e4', ad: 'Şapka', kategori: 'kiyafet', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:02Z' };
    mockDb.tablolar.esyalar = [MAYO, SAPKA, FENER];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
    expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: true });
    fireEvent.press(hap('Kamp (2)'));
    expect(screen.getByRole('checkbox', { name: 'Kamp' }).props.accessibilityState).toEqual({ checked: true });
    // Elle değiştirilince süzgeç değişse de korunur.
    fireEvent.press(screen.getByRole('checkbox', { name: 'Her gezi' }));
    fireEvent.press(hap('Deniz (1)'));
    expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.queryByRole('checkbox', { name: 'Deniz tatili' })).toBeNull();
    // "Her gezi" ile eklenen eşya "Deniz" süzgecinin dışında ama kutu açıkken görünür.
    fireEvent.changeText(kutu(), 'Kemer');
    fireEvent.press(ekle());
    await waitFor(() => expect(screen.getByLabelText('Kemer, Her gezi, eklendi')).toBeTruthy());
    // Kutu kapanınca (boşken Ekle) süzgece döner.
    await waitFor(() => expect(kutu().props.value).toBe(''));
    fireEvent.press(ekle());
    expect(kutular()).toHaveLength(0);
    expect(screen.queryByText('Kemer')).toBeNull();
  });

  it('KK9: kutu boşken Ekle, dışarı dokunma (odak gider) ya da Android geri kutuyu kapatır; ad yazılıyken dışarı dokunma kapatmaz', async () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const geriler: ((e: never) => boolean | null | undefined)[] = [];
    const geri = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
      geriler.push(f);
      return { remove: () => undefined };
    });
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      const yazilan = mockDb.yazilan.length;
      fireEvent.press(ekle());
      expect(kutular()).toHaveLength(0);
      expect(kapat).toHaveBeenCalled();
      expect(mockDb.yazilan).toHaveLength(yazilan);
      // Dışarı dokunma: kök dokunuşu alır, klavye kapanır, kutu odağı kaybeder.
      expect(screen.getByTestId('esya-listem-kok').props.onStartShouldSetResponder()).toBe(true);
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      fireEvent.changeText(kutu(), 'Ter');
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      fireEvent.changeText(kutu(), '');
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(0);
      // Android geri: kutuyu kapatır, geri gitmez.
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      fireEvent.changeText(kutu(), 'Ter');
      let sonuc: boolean | null | undefined;
      act(() => {
        sonuc = geriler.at(-1)!({} as never);
      });
      expect(sonuc).toBe(true);
      expect(kutular()).toHaveLength(0);
    } finally {
      kapat.mockRestore();
      geri.mockRestore();
    }
  });

  it('inceleme: aynı bandın artısı yazılanı silmez (yalnız odak); geri tuşu dinleyicisi yalnız ekran odaktayken ve kutu açıkken', async () => {
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    const etkin = new Set<unknown>();
    const geri = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
      etkin.add(f);
      return { remove: () => etkin.delete(f) };
    });
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      expect(etkin.size).toBe(0);
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(etkin.size).toBe(1);
      // #967 KK1: yerelde odak kutu yerleşince.
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      fireEvent.changeText(kutu(), 'Şap');
      const once = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(kutu().props.value).toBe('Şap');
      expect(odak.mock.calls.length).toBe(once + 1);
      expect(kutular()).toHaveLength(1);
      fireEvent.changeText(kutu(), '');
      fireEvent.press(ekle());
      expect(etkin.size).toBe(0);
    } finally {
      odak.mockRestore();
      geri.mockRestore();
    }
  });

  it('#967 KK1: yerelde odak (klavye) kutu yerleşince verilir, bir kez; bu arada aynı artıya basmak ikinci odak vermez', async () => {
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(kutular()).toHaveLength(1);
      // Kutu çizildi ama liste animasyonu sürüyor: odak henüz verilmedi (erken odak klavyeyi açmadan "odakta" sayılır).
      expect(odak.mock.calls.length).toBe(ilk);
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(odak.mock.calls.length).toBe(ilk);
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      await act(() => new Promise<void>((coz) => setTimeout(coz, 300)));
      expect(odak.mock.calls.length).toBe(ilk + 1);
      expect(mockErisimOdagi).toHaveBeenLastCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'satir-ici-yazi' }) }));
    } finally {
      odak.mockRestore();
    }
  });

  it('#967: klavye açıkken kutu başka banda taşınırsa odak beklemeden verilir (klavye kapanıp açılmaz)', async () => {
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    const gorunur = jest.spyOn(Keyboard, 'isVisible');
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      gorunur.mockReturnValue(true);
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      expect(within(screen.getByTestId('grup-kamp_ekipmani')).getByTestId('satir-ici-kutu')).toBeTruthy();
      expect(odak.mock.calls.length).toBe(ilk + 2);
    } finally {
      odak.mockRestore();
      gorunur.mockRestore();
    }
  });

  it('#967 KK1 (web): odak dokunuşun içinde, hemen verilir (mobil tarayıcı klavyeyi ancak böyle açar)', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'web' });
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(odak.mock.calls.length).toBe(ilk + 1);
    } finally {
      odak.mockRestore();
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });

  it('#967 KK1: kutu odakta ama klavye kapalıysa (Android geri tuşu; "odakta kaldı" `isFocused` taklidiyle) artı odağı bırakıp yeniden verir, kutu kapanmaz; klavye açıksa bırakmaz', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'android' });
    const proto = (TextInput as unknown as { prototype: { focus: () => void; blur: () => void; isFocused: () => boolean } }).prototype;
    const odak = jest.spyOn(proto, 'focus');
    const birak = jest.spyOn(proto, 'blur');
    // #978 KK1: açılış odağı kutu odakta değilken verilir; sonra kutu odakta kalır.
    const odakta = jest.spyOn(proto, 'isFocused').mockReturnValue(false);
    const gorunur = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      // #986 KK3: testte yerel odak yok; "kutu odakta kaldı" (Android'de geri tuşu klavyeyi kapatır, odağı kutuda bırakır)
      // `isFocused` taklidinin `true` dönmesiyle varsayılır.
      odakta.mockReturnValue(true);
      birak.mockClear();
      // Klavye geri tuşuyla kapandı (kutu odakta kaldı); artıya yeniden basılır.
      mockErisimOdagi.mockClear();
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(birak).toHaveBeenCalledTimes(1);
      expect(odak.mock.calls.length).toBe(ilk + 2);
      // #986: TalkBack odağı da kutuya taşınır.
      expect(mockErisimOdagi).toHaveBeenCalledTimes(1);
      expect(birak.mock.invocationCallOrder[0]).toBeLessThan(odak.mock.invocationCallOrder[odak.mock.calls.length - 1]);
      // Bırakılan odağın blur olayı boş kutuyu kapatmaz.
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      // Klavye açıkken artı odağı bırakmaz.
      gorunur.mockReturnValue(true);
      birak.mockClear();
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(birak).not.toHaveBeenCalled();
      // Sonraki gerçek odak kaybı boş kutuyu yine kapatır.
      odakta.mockReturnValue(false);
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(0);
    } finally {
      odak.mockRestore();
      birak.mockRestore();
      odakta.mockRestore();
      gorunur.mockRestore();
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });

  it('#986 KK2: iOS\'ta kutu yerelden odaktayken (donanım klavyesi: `Keyboard.isVisible()` false) aynı artı odağı bırakıp yeniden vermez, yalnız ekran okuyucu odağı taşınır; odak yalnız JS\'teyse yine kurtarılır', async () => {
    const proto = (TextInput as unknown as { prototype: { focus: () => void; blur: () => void; isFocused: () => boolean } }).prototype;
    const odak = jest.spyOn(proto, 'focus');
    const birak = jest.spyOn(proto, 'blur');
    const odakta = jest.spyOn(proto, 'isFocused').mockReturnValue(false);
    const gorunur = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    try {
      expect(Platform.OS).toBe('ios');
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      fireEvent.changeText(kutu(), 'Şap');
      // Testte yerel odak yok: açılış odağından sonra kutunun odakta kaldığı `isFocused` taklidiyle varsayılır.
      odakta.mockReturnValue(true);
      birak.mockClear();
      // Yerelden `onFocus` henüz gelmedi (odak yalnız JS'te, ör. kutu yerleşmeden verildi): artı #967'deki gibi bırakıp yeniden verir.
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(birak).toHaveBeenCalledTimes(1);
      expect(odak.mock.calls.length).toBe(ilk + 2);
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      // Kutu yerelden odak aldı (donanım klavyesi takılı, `Keyboard.isVisible()` false).
      fireEvent(kutu(), 'focus');
      birak.mockClear();
      odak.mockClear();
      mockErisimOdagi.mockClear();
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(birak).not.toHaveBeenCalled();
      expect(odak).not.toHaveBeenCalled();
      expect(mockErisimOdagi).toHaveBeenCalledTimes(1);
      expect(mockErisimOdagi).toHaveBeenLastCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'satir-ici-yazi' }) }));
      // Yazılan silinmez, kutu açık kalır.
      expect(kutu().props.value).toBe('Şap');
      expect(kutular()).toHaveLength(1);
      // Kutu odağı kaybettiyse (dolu olduğu için açık kaldı) artı odağı yine verir.
      odakta.mockReturnValue(false);
      fireEvent(kutu(), 'blur');
      expect(kutular()).toHaveLength(1);
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(odak).toHaveBeenCalledTimes(1);
      expect(birak).not.toHaveBeenCalled();
    } finally {
      odak.mockRestore();
      birak.mockRestore();
      odakta.mockRestore();
      gorunur.mockRestore();
    }
  });

  it('#978 KK1: odak beklenirken kullanıcı kutuya kendisi dokunursa odak bırakılıp yeniden verilmez (klavye kapanıp açılmaz)', async () => {
    const proto = (TextInput as unknown as { prototype: { focus: () => void; blur: () => void; isFocused: () => boolean } }).prototype;
    const odak = jest.spyOn(proto, 'focus');
    const birak = jest.spyOn(proto, 'blur');
    const odakta = jest.spyOn(proto, 'isFocused').mockReturnValue(false);
    // Android: kullanıcının dokunuşundan sonra `keyboardDidShow` henüz gelmedi.
    const gorunur = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(odak.mock.calls.length).toBe(ilk);
      // Animasyon sürerken kullanıcı kutuya dokundu: odak artık onda.
      odakta.mockReturnValue(true);
      await act(() => new Promise<void>((coz) => setTimeout(coz, SURE.liste + 150)));
      expect(birak).not.toHaveBeenCalled();
      expect(odak.mock.calls.length).toBe(ilk);
      expect(kutular()).toHaveLength(1);
      // Ekran okuyucu odağı yine kutuya taşınır.
      expect(mockErisimOdagi).toHaveBeenLastCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'satir-ici-yazi' }) }));
    } finally {
      odak.mockRestore();
      birak.mockRestore();
      odakta.mockRestore();
      gorunur.mockRestore();
    }
  });

  it('#978 KK2: "Hareketi azalt" açıkken odak animasyonu beklemez (0 ms + bir kare)', async () => {
    const azalt = jest.spyOn(hareketTemel, 'hareketiAzaltMi').mockReturnValue(true);
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    const kare = jest.spyOn(globalThis, 'requestAnimationFrame');
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      // #986 KK1: kareler tutulur, elle ilerletilir (başka bir 0 ms zamanlayıcısı testi geçiremesin).
      const kareler: FrameRequestCallback[] = [];
      kare.mockImplementation((f) => {
        kareler.push(f);
        return kareler.length;
      });
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      // Hâlâ zamanlayıcı + kare üzerinden (eşzamanlı değil).
      expect(odak.mock.calls.length).toBe(ilk);
      // Yalnız 0 ms beklenir (odak zamanlayıcısı basışta, bu bekleyişten önce kuruldu; liste süresi beklenmez).
      await act(() => new Promise<void>((coz) => setTimeout(coz, 0)));
      // Zamanlayıcı kareyi istedi, odak henüz verilmedi: odak karenin içinde.
      expect(odak.mock.calls.length).toBe(ilk);
      expect(kareler.length).toBeGreaterThan(0);
      // Tek kare ilerletilir: odak verilir.
      const bekleyen = kareler.splice(0);
      act(() => bekleyen.forEach((f) => f(0)));
      expect(odak.mock.calls.length).toBe(ilk + 1);
    } finally {
      azalt.mockRestore();
      kare.mockRestore();
      odak.mockRestore();
    }
  });

  it('#978 KK3: yeniden odak zamanlayıcısı unmount\'ta temizlenir', async () => {
    // #986 KK2: bırakıp yeniden verme yalnız Android'de (geri tuşu).
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'android' });
    const proto = (TextInput as unknown as { prototype: { focus: () => void; blur: () => void; isFocused: () => boolean } }).prototype;
    const odak = jest.spyOn(proto, 'focus');
    const odakta = jest.spyOn(proto, 'isFocused').mockReturnValue(false);
    const gorunur = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    let zamanla: jest.SpiedFunction<typeof setTimeout> | null = null;
    let temizle: jest.SpiedFunction<typeof clearTimeout> | null = null;
    try {
      mockDb.tablolar.esyalar = [MAYO];
      const { unmount } = render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      odakta.mockReturnValue(true);
      zamanla = jest.spyOn(globalThis, 'setTimeout');
      temizle = jest.spyOn(globalThis, 'clearTimeout');
      // Klavye kapalı, kutu odakta: artı odağı bırakıp yeniden verir, `YENIDEN_ODAK_SURE` zamanlayıcısı kurulur.
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      const i = zamanla.mock.calls.findIndex((c) => c[1] === YENIDEN_ODAK_SURE);
      expect(i).toBeGreaterThanOrEqual(0);
      const kimlik = zamanla.mock.results[i]!.value;
      temizle.mockClear();
      unmount();
      expect(temizle).toHaveBeenCalledWith(kimlik);
    } finally {
      odak.mockRestore();
      odakta.mockRestore();
      gorunur.mockRestore();
      zamanla?.mockRestore();
      temizle?.mockRestore();
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });

  it('inceleme: ekran odakta değilken (başka sekme ya da üstte başka ekran) kutu açık olsa da geri tuşu dinlenmez', async () => {
    const etkin2 = new Set<unknown>();
    const geri2 = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
      etkin2.add(f);
      return { remove: () => etkin2.delete(f) };
    });
    mockOdak.odakta = false;
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      expect(kutular()).toHaveLength(1);
      expect(etkin2.size).toBe(0);
    } finally {
      mockOdak.odakta = true;
      geri2.mockRestore();
    }
  });

  it('KK10 · KK17: aynı ad o kategoride varsa eklenmez; Ekle ve klavye tuşu sessiz kalmaz, mevcut satır kısa süre vurgulanır', async () => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      mockDb.tablolar.esyalar = [MAYO, HAVLU];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Kıyafet kategorisine eşya ekle' }));
      fireEvent.changeText(kutu(), ' MAYO ');
      fireEvent.press(ekle());
      expect(zemin(screen.getByLabelText('Mayo, Deniz tatili'))).toBe('#F6F7FA');
      expect(duyuru).toHaveBeenCalledWith('Mayo bu kategoride zaten var');
      expect(kutu().props.value).toBe(' MAYO ');
      duyuru.mockClear();
      fireEvent(kutu(), 'submitEditing');
      expect(duyuru).toHaveBeenCalledWith('Mayo bu kategoride zaten var');
      expect(kapat).not.toHaveBeenCalled();
      expect(eklenenler()).toEqual([]);
      await waitFor(() => expect(zemin(screen.getByLabelText('Mayo, Deniz tatili'))).toBe('#ffffff'), { timeout: 3000 });
      // Başka kategoride aynı ad eklenebilir.
      fireEvent.press(screen.getByRole('button', { name: 'Plaj kategorisine eşya ekle' }));
      fireEvent.changeText(kutu(), 'Mayo');
      fireEvent.press(ekle());
      await waitFor(() => expect(eklenenler()).toEqual([{ ad: 'Mayo', etiketler: ['deniz'], kategori: 'plaj', kategori_id: null }]));
    } finally {
      duyuru.mockRestore();
      kapat.mockRestore();
    }
  }, 15000);

  it('eklenemezse kutu dolu kalır, bantta "Kaydedilemedi" + "Tekrar dene" ile eklenir', async () => {
    mockDb.tablolar.esyalar = [MAYO, FENER];
    mockDb.eklemeHatasi.esyalar = 1;
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
    fireEvent.changeText(kutu(), 'Termos');
    fireEvent.press(ekle());
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    expect(kutu().props.value).toBe('Termos');
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
    expect(screen.queryByText('Kaydedilemedi')).toBeNull();
    await waitFor(() => expect(kutu().props.value).toBe(''));
  });

  it('#898 KK5: istek sürerken yazılan ikinci ad sıraya alınır, istek bitince eklenir; klavye kapanmaz', async () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      fireEvent.changeText(kutu(), 'Şemsiye');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Tümü (4)')).toBeTruthy());
      expect(eklenenler().map((v) => (v as { ad: string }).ad)).toEqual(['Termos', 'Şemsiye']);
      await waitFor(() => expect(kutu().props.value).toBe(''));
      expect(kapat).not.toHaveBeenCalled();
    } finally {
      kapat.mockRestore();
    }
  });

  it('KK16: sırada ad varken kullanıcı klavyeyi kapattıysa yanıtlar gelince klavye yeniden açılmaz; kapatmadıysa odak geri verilir', async () => {
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    try {
      mockDb.tablolar.esyalar = [MAYO, FENER];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      const acilis = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      // #967 KK1: açılış odağı kutu yerleşince gelir; sayım ondan sonra başlar (yavaş makinede istek ondan önce bitebilir).
      await waitFor(() => expect(odak.mock.calls.length).toBe(acilis + 1));
      const ilk = odak.mock.calls.length;
      // Kapatmadı: odak geri verilir.
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      // İstek sürerken ikinci ad sıraya alındı, sonra klavye kapandı (odak gitti; kutu dolu, açık kalır).
      fireEvent.changeText(kutu(), 'Şemsiye');
      fireEvent(kutu(), 'submitEditing');
      fireEvent.changeText(kutu(), 'Çakı');
      fireEvent(kutu(), 'submitEditing');
      fireEvent(kutu(), 'blur');
      await waitFor(() => expect(screen.getByText('Tümü (5)')).toBeTruthy());
      await waitFor(() => expect(kutu().props.value).toBe(''));
      expect(odak.mock.calls.length).toBe(ilk + 1);
      expect(kutular()).toHaveLength(1);
    } finally {
      odak.mockRestore();
    }
  });

  it('KK6: liste, kutu klavyenin üstünde kalacak şekilde kayar; alt boşluk klavye kadar; hata bandı klavyenin üstünde', async () => {
    const dinleyiciler: Record<string, (e: KeyboardEvent) => void> = {};
    const casus = jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: (e: KeyboardEvent) => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    const kaydir = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
    kaydir.mockClear();
    try {
      mockDb.tablolar.esyalar = [MAYO, HAVLU];
      mockDb.eklemeHatasi.esyalar = 1;
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      const liste = screen.getByTestId('esya-tablosu');
      expect(liste.props.keyboardShouldPersistTaps).toBe('handled');
      expect(liste.props.keyboardDismissMode).toBe('on-drag');
      const alt = () => StyleSheet.flatten(screen.getByTestId('esya-tablosu').props.contentContainerStyle).paddingBottom;
      expect(alt()).toBe(24);
      // Görünür alan 600; Plaj grubu içerikte 500'de, kutu grubun 40'ında (yükseklik 90).
      fireEvent(liste, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } } });
      fireEvent.press(screen.getByRole('button', { name: 'Plaj kategorisine eşya ekle' }));
      fireEvent(screen.getByTestId('grup-plaj'), 'layout', { nativeEvent: { layout: { x: 0, y: 500, width: 390, height: 130 } } });
      fireEvent(screen.getByTestId('satir-ici-kutu'), 'layout', { nativeEvent: { layout: { x: 0, y: 40, width: 390, height: 90 } } });
      // Kutunun altı (630) görünür alanın 8 pt üstünü (592) geçiyor: 38 kayar.
      expect(kaydir).toHaveBeenLastCalledWith({ y: 38, animated: true });
      const yukseklik = Dimensions.get('window').height;
      act(() => dinleyiciler.keyboardWillShow({ endCoordinates: { screenX: 0, screenY: yukseklik - 300, width: 390, height: 300 } } as KeyboardEvent));
      expect(alt()).toBe(308);
      // Klavye 300 örter: 630 − (600 − 300 − 8) = 338.
      expect(kaydir).toHaveBeenLastCalledWith({ y: 338, animated: true });
      // Eklenemezse bant klavyenin 8 pt üstünde, liste bant kadar uzar.
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
      expect(StyleSheet.flatten(screen.getByTestId('canta-bant-yeri').props.style).bottom).toBe(308);
      expect(alt()).toBe(308 + 72);
      act(() => dinleyiciler.keyboardWillHide({} as KeyboardEvent));
      expect(StyleSheet.flatten(screen.getByTestId('canta-bant-yeri').props.style).bottom).toBe(16);
    } finally {
      casus.mockRestore();
    }
  });
  it('#893 KK5 Android: klavyeden sonra pencere küçülürse (kök alt kenarı = klavye üstü) bant yerinde kalır, iki kez kalkmaz', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const eskiOS = rn.Platform.OS;
    Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => 'android' });
    const dinleyiciler: Record<string, (e: KeyboardEvent) => void> = {};
    const casus = jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: (e: KeyboardEvent) => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    let olcumCasusu: { mockRestore: () => void } | undefined;
    try {
      mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }, FENER];
      mockDb.eklemeHatasi.esyalar = 1;
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
      fireEvent.changeText(screen.getByTestId('satir-ici-yazi'), 'Termos');
      fireEvent(screen.getByTestId('satir-ici-yazi'), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
      const yukseklik = Dimensions.get('window').height;
      const ust = yukseklik - 300;
      // keyboardDidShow anında kök henüz eski boyda (ölçüm yok → pencerenin altı): bant geçici olarak kalkar.
      act(() => dinleyiciler.keyboardDidShow({ endCoordinates: { screenX: 0, screenY: ust, width: 390, height: 300 } } as KeyboardEvent));
      const alt = () => StyleSheet.flatten(screen.getByTestId('canta-bant-yeri').props.style).bottom;
      expect(alt()).toBe(308);
      // Pencere küçülür (adjustResize): kökün yeni alt kenarı klavyenin üstünde; onLayout'ta yeniden ölçülür.
      const kok = screen.getByTestId('esya-listem-kok');
      // Test ortamında View'ın yerel yöntemleri paylaşılan sahte (prototipte); ölçüm yeni boyu döner.
      const proto = (rn.View as unknown as { prototype: { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } }).prototype;
      olcumCasusu = jest.spyOn(proto, 'measureInWindow').mockImplementation((cb) => cb(0, 0, 390, ust));
      act(() => fireEvent(kok, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: ust } } }));
      expect(alt()).toBe(16);
    } finally {
      olcumCasusu?.mockRestore();
      casus.mockRestore();
      Object.defineProperty(rn.Platform, 'OS', { configurable: true, get: () => eskiOS });
    }
  });
});

describe('#800 KK5–KK6 Çanta', () => {
  it('çantam boşken önce "Listemden doldur" (bayrak yazılır); tür dokunuşta yazılır; ekleme hatası bantta, Tekrar dene ile eklenir', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [
      { id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' },
      { id: 'e2', ad: 'Uyku tulumu', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:01Z' },
      { id: 'e3', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:02Z' },
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('Listemden doldur')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('2 eşyayı çantama ekle')).toBeTruthy());
    // #806 KK3: gösterilince bayrak yazılır.
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_doldurma' && y.tur === 'upsert')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tablo === 'canta_doldurma')?.veri).toEqual({ trip_id: 't1' });
    const kaplica = screen.getAllByRole('checkbox').find((x) => x.props.accessibilityLabel === 'Kaplıca')!;
    fireEvent.press(kaplica);
    // #806 KK2: tür dokunuşta yazılır (geri çıkınca kaybolmaz).
    await waitFor(() => expect(mockDb.yazilan.find((y) => y.tablo === 'trips' && y.tur === 'update')?.veri).toEqual({ canta_turleri: ['kamp', 'kaplica'] }));
    // #806 KK1 · KK+T4: ekleme hatası alttaki bantta; Tekrar dene aynı eklemeyi yeniden yapar.
    mockDb.eklemeHatasi.canta_maddeleri = 1;
    fireEvent.press(screen.getByText('2 eşyayı çantama ekle'));
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (2)' })).toBeTruthy());
    expect(screen.queryByText('Kaydedilemedi')).toBeNull();
    const ekleme = mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert')[1];
    expect(ekleme?.veri).toEqual([
      { trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, esya_id: 'e1' },
      { trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Uyku tulumu', kategori: 'kamp_ekipmani', kategori_id: null, esya_id: 'e2' },
    ]);
    expect(mockDb.yazilan.filter((y) => y.tablo === 'trips' && y.tur === 'update')).toHaveLength(1);
    // #869 KK8: başlıkta "N / M hazır"; ilk açılışta listeden dolunca altta "Profil listenden otomatik doldu".
    await waitFor(() => expect(screen.getByText('0 / 2 hazır')).toBeTruthy());
    expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy();
    expect(screen.getByText('Profil listenden otomatik doldu')).toBeTruthy();
  });

  it('#869 KK9 Hızlı ekle · "Profilime de kaydet": kategori addan tahmin; madde eklenemeyip yeniden denenince eşya listeye ikinci kez yazılmaz; ekran kapanmaz', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.tablolar.canta_maddeleri = [
      { id: 'm1', trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, cantada: false, getiren_id: null, esya_id: 'e1', created_at: '2026-11-30T10:00:00Z' },
    ];
    mockDb.eklemeHatasi.canta_maddeleri = 1;
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('0 / 1 hazır')).toBeTruthy());
    // İlk açılış değil (çanta dolu, bayrak bu açılışta yazılsa da doldurma eklemedi): not yok.
    expect(screen.queryByText('Profil listenden otomatik doldu')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Eşya ekle' }));
    expect(screen.getByText('Kazdağları hafta sonu · Çantaya ekle')).toBeTruthy();
    expect(screen.getByText('Hızlı ekle')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'Hoparlör');
    // Eşleşme yok: "“Hoparlör” ekle" turuncu; kategori tahmini Elektronik; Profilime de kaydet işaretli, Ortak listeye ekle değil.
    expect(screen.queryByText('PROFİL LİSTENDEN EŞLEŞENLER')).toBeNull();
    expect(screen.getByText('YENİ EŞYA OLARAK EKLE')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kategori: Elektronik' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Profilime de kaydet' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole('checkbox', { name: 'Ortak listeye ekle' }).props.accessibilityState).toEqual({ checked: false });
    expect(StyleSheet.flatten(screen.getByTestId('hizli-yeni-ekle').props.style)).toEqual(expect.objectContaining({ backgroundColor: '#ff7a1a' }));
    fireEvent.press(screen.getByRole('button', { name: '“Hoparlör” ekle' }));
    await waitFor(() => expect(screen.getByText('Eklenemedi. Tekrar dener misin?')).toBeTruthy());
    // Kutu boşalmaz; yeniden dene.
    expect(screen.getByLabelText('Eşya yaz…').props.value).toBe('Hoparlör');
    fireEvent.press(screen.getByRole('button', { name: '“Hoparlör” ekle' }));
    await waitFor(() => expect(screen.getByText('AZ ÖNCE EKLENDİ')).toBeTruthy());
    // Ekran kapanmaz, kutu boşalır; altta "az önce eklendi" satırı.
    expect(screen.getByText('Kazdağları hafta sonu · Çantaya ekle')).toBeTruthy();
    expect(screen.getByLabelText('Eşya yaz…').props.value).toBe('');
    expect(screen.getByText('Hoparlör')).toBeTruthy();
    const esyaEklemeleri = mockDb.yazilan.filter((y) => y.tablo === 'esyalar' && y.tur === 'insert');
    expect(esyaEklemeleri).toHaveLength(1);
    expect(esyaEklemeleri[0].veri).toEqual({ ad: 'Hoparlör', etiketler: [], kategori: 'elektronik', kategori_id: null });
    const yeniEsya = mockDb.tablolar.esyalar.find((e) => e.ad === 'Hoparlör')!;
    const maddeEklemeleri = mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert');
    expect(maddeEklemeleri).toHaveLength(2);
    expect(maddeEklemeleri[1].veri).toEqual([{ trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Hoparlör', kategori: 'elektronik', kategori_id: null, esya_id: yeniEsya.id }]);
    // Geri: Benim çantam'da yeni madde.
    fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Hoparlör' })).toBeTruthy());
  });

  it('#869 KK9: profil listesinden eşleşenler "+ Ekle" ile (kaynağıyla); eşleşme varken yeni ekle ikincil; Ortak listeye ekle → ortak, getiren ben', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [
      { id: 'e1', ad: 'Kafa feneri', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:00Z' },
      { id: 'e2', ad: 'Kamp feneri (LED)', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:01Z' },
      { id: 'e3', ad: 'Fener pili', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:02Z' },
      { id: 'e4', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:03Z' },
    ];
    // Çantada olan eşleşmede listelenmez.
    mockDb.tablolar.canta_maddeleri = [
      { id: 'm1', trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Fener pili', kategori: 'elektronik', kategori_id: null, cantada: false, getiren_id: null, esya_id: 'e3', created_at: '2026-11-30T10:00:00Z' },
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('0 / 1 hazır')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Eşya ekle' }));
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'fen');
    await waitFor(() => expect(screen.getByText('PROFİL LİSTENDEN EŞLEŞENLER')).toBeTruthy());
    expect(screen.getByText('2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ekle · Kafa feneri' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ekle · Kamp feneri (LED)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ekle · Fener pili' })).toBeNull();
    // Kanvas: "fen" → Kamp ekipmanı; eşleşme varken "“fen” ekle" ikincil (Buz zemin).
    expect(screen.getByRole('button', { name: 'Kategori: Kamp ekipmanı' })).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('hizli-yeni-ekle').props.style)).toEqual(expect.objectContaining({ backgroundColor: '#eef2ff' }));
    fireEvent.press(screen.getByRole('button', { name: 'Ekle · Kafa feneri' }));
    await waitFor(() => expect(screen.getByText('AZ ÖNCE EKLENDİ')).toBeTruthy());
    expect(mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert')[0].veri).toEqual([
      { trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Kafa feneri', kategori: 'kamp_ekipmani', kategori_id: null, esya_id: 'e1' },
    ]);
    expect(screen.getByLabelText('Eşya yaz…').props.value).toBe('');
    // Yeni eşya, ortak listeye (benim adıma), profilime kaydetmeden; kategori seçiciyle değişir.
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'Katlanır masa');
    expect(screen.getByRole('button', { name: 'Kategori: Diğer' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Kategori: Diğer' }));
    fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanı' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Profilime de kaydet' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Ortak listeye ekle' }));
    fireEvent(screen.getByLabelText('Eşya yaz…'), 'submitEditing');
    await waitFor(() => expect(screen.getAllByText('Katlanır masa').length).toBeGreaterThan(0));
    const ortakEkleme = mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert')[1];
    expect(ortakEkleme.veri).toEqual({ trip_id: 't1', kapsam: 'ortak', ad: 'Katlanır masa', getiren_id: 'ben', kategori: 'kamp_ekipmani' });
    expect(mockDb.yazilan.some((y) => y.tablo === 'esyalar')).toBe(false);
    // "Az önce eklendi" birikir (en yeni üstte).
    expect(screen.getByText('AZ ÖNCE EKLENDİ')).toBeTruthy();
  });

  it('#869 KK9 (#877 Ürün 1): "Ortak listeye ekle" işaretliyken profil eşyasıyla aynı ad ortak listeye gider, kişisel çantaya değil', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Kafa feneri', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.tablolar.canta_maddeleri = [
      { id: 'm1', trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, cantada: false, getiren_id: null, esya_id: null, created_at: '2026-11-30T10:00:00Z' },
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('0 / 1 hazır')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Eşya ekle' }));
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'Kafa feneri');
    expect(screen.getByRole('button', { name: 'Ekle · Kafa feneri' })).toBeTruthy();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Ortak listeye ekle' }));
    fireEvent.press(screen.getByRole('button', { name: '“Kafa feneri” ekle' }));
    await waitFor(() => expect(screen.getByText('AZ ÖNCE EKLENDİ')).toBeTruthy());
    const eklemeler = mockDb.yazilan.filter((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert');
    expect(eklemeler).toHaveLength(1);
    expect(eklemeler[0].veri).toEqual({ trip_id: 't1', kapsam: 'ortak', ad: 'Kafa feneri', getiren_id: 'ben', kategori: 'kamp_ekipmani' });
    // Profilde aynı adlı eşya var: yenisi yazılmaz.
    expect(mockDb.yazilan.some((y) => y.tablo === 'esyalar')).toBe(false);
  });

  it('#869 KK8 · KK10: çantam doluysa doğrudan Benim çantam — başlıkta gezi adı, "tarih · türler", "N / M hazır"; ⋯ menüsü yok', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.tablolar.canta_maddeleri = [
      { id: 'm1', trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, cantada: true, getiren_id: null, esya_id: 'e1', created_at: '2026-11-30T10:00:00Z' },
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('12–13 Aralık · Kamp')).toBeTruthy());
    expect(screen.getByRole('header', { name: 'Kazdağları hafta sonu' })).toBeTruthy();
    expect(screen.getByText('1 / 1 hazır')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Benim çantam (1)' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('tab', { name: 'Ortak liste (0)' })).toBeTruthy();
    expect(screen.queryByLabelText('Çanta menüsü')).toBeNull();
  });

  it('#806 KK3: bu gezide daha önce gösterildiyse çanta boş da olsa doldurma kendiliğinden gelmez; boş hal ve "Listemden doldur"', async () => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.tablolar.canta_doldurma = [{ trip_id: 't1', user_id: 'ben' }];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('Çantan boş')).toBeTruthy());
    expect(screen.queryByText('1 eşyayı çantama ekle')).toBeNull();
    expect(mockDb.yazilan.some((y) => y.tablo === 'canta_doldurma')).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Listemden doldur' }));
    await waitFor(() => expect(screen.getByText('1 eşyayı çantama ekle')).toBeTruthy());
  });
});

const madde = (m: Satir): Satir => ({ trip_id: 't1', kapsam: 'ortak', sahip_id: null, kategori: null, kategori_id: null, cantada: false, getiren_id: null, esya_id: null, ...m });
const UYELER = [
  { trip_id: 't1', user_id: 'ben', display_name: 'Ece', role: 'owner', guest: false, joined_at: '2026-11-01T10:00:00Z' },
  { trip_id: 't1', user_id: 'mert', display_name: 'Mert', role: 'member', guest: false, joined_at: '2026-11-02T10:00:00Z' },
  { trip_id: 't1', user_id: 'ayse', display_name: 'Ayşe', role: 'member', guest: false, joined_at: '2026-11-03T10:00:00Z' },
];

describe('#800 Parça 2 · ortak liste', () => {
  beforeEach(() => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.esyalar = [];
    mockDb.tablolar.canta_maddeleri = [
      madde({ id: 'm1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', created_at: '2026-11-30T10:00:00Z' }),
      madde({ id: 'o1', ad: 'JBL hoparlör', created_at: '2026-11-30T10:00:01Z' }),
      madde({ id: 'o2', ad: 'Çadır', getiren_id: 'mert', cantada: true, created_at: '2026-11-30T10:00:02Z' }),
      madde({ id: 'o3', ad: 'Çöp poşeti', getiren_id: 'ben', created_at: '2026-11-30T10:00:03Z' }),
    ];
  });

  it('KK7/KK9: seçici sayıları; Benim çantam\'da "Üstlendiğin ortak eşyalar"; işaret ortak satıra yazılır', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (2)' })).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy();
    expect(screen.getByText('ÜSTLENDİĞİN ORTAK EŞYALAR')).toBeTruthy();
    expect(screen.getByText('0 / 2 hazır')).toBeTruthy();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Çöp poşeti' }));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_maddeleri' && y.tur === 'update')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ cantada: true });
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.cantada).toBe(true);
  });

  it('#968 KK1–KK3: Ortak sekmesi — özet ve süzgeç, kategori bandı, kompakt satır; sağda kişi hapı ya da "Üstlenilmedi" + "Ben getiririm"', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(screen.getByText("3 eşyadan 1'i üstlenilmedi")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sadece benimkiler' })).toBeTruthy();
    // Kategorisi olmayan eski ortak maddeler "Diğer" bandında; eski ilerleme ve bölüm başlıkları yok.
    expect(screen.getByText('DİĞER')).toBeTruthy();
    expect(screen.queryByText('1/3 ortak eşya çantada')).toBeNull();
    expect(screen.queryByText('ÜSTLENİLENLER')).toBeNull();
    // KK3: küçük kırmızı "Üstlenilmedi" (12 pt, #FDE8E8 zemin, #C53B3B yazı) + "Ben getiririm".
    const etiket = screen.getByText('Üstlenilmedi');
    expect(StyleSheet.flatten(etiket.props.style)).toEqual(expect.objectContaining({ fontSize: 12, color: '#C53B3B' }));
    expect(StyleSheet.flatten(etiket.parent?.parent?.props.style)).toEqual(expect.objectContaining({ height: 22, borderRadius: 11, backgroundColor: '#FDE8E8' }));
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Ben getiririm · JBL hoparlör' }).props.style)).toEqual(expect.objectContaining({ height: 28, borderWidth: 1.5 }));
    // Kişi hapları: Mert (gri zemin), ben "Sen ⌄" (açık mavi). Ben yöneticiyim: Mert'in hapı da değiştirilebilir.
    expect(screen.getByText('Mert')).toBeTruthy();
    expect(screen.getByText('Sen')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('kisi-hapi-o3').props.style)).toEqual(expect.objectContaining({ height: 28, borderRadius: 14, backgroundColor: '#EEF3FF' }));
    expect(StyleSheet.flatten(screen.getByTestId('kisi-hapi-o2').props.style)).toEqual(expect.objectContaining({ backgroundColor: '#F6F7FA' }));
    // Kompakt satır: kendi satırımda onay kutusu; başkasının satırı "Ortak eşya"yı açar (onay kutusu yok).
    expect(screen.getByRole('checkbox', { name: 'Çöp poşeti' }).props.accessibilityState).toEqual({ checked: false });
    expect(screen.queryByRole('checkbox', { name: 'Çadır' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Ben getiririm · JBL hoparlör' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o1')?.getiren_id).toBe('ben'));
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ getiren_id: 'ben' });
    await waitFor(() => expect(screen.queryByText('Üstlenilmedi')).toBeNull());
    // Ürün kararı (#992 madde 4): özet sıfırda "Hepsi üstlenildi", aynı stil (13 `#5B6178`).
    expect(screen.queryByText("3 eşyadan 0'ı üstlenilmedi")).toBeNull();
    expect(StyleSheet.flatten(screen.getByText('Hepsi üstlenildi').props.style)).toEqual(expect.objectContaining({ fontSize: 13, color: '#5B6178' }));
    expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy();
  });

  it('Ürün kararı (#992 madde 4): değiştirebildiğim her hapta ⌄ — "Sen ⌄" ve yöneticiyken başkasının hapı; yönetici değilsem başkasınınkinde yok', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    const oklar = (id: string) => within(screen.getByTestId(`kisi-hapi-${id}`)).UNSAFE_queryAllByType(Ikon).map((i) => i.props.ad);
    expect(oklar('o3')).toEqual(['asagi']);
    expect(oklar('o2')).toEqual(['asagi']);
    unmount();
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(oklar('o3')).toEqual(['asagi']);
    expect(oklar('o2')).toEqual([]);
  });

  it('#869 KK9: Ortak liste sekmesinde "Ortak listeye ekle" Hızlı ekle\'yi açar; ortak listeye ekler (getiren boş, profilime kaydet kapalı)', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Çadır', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    // Ürün kararı (#992 madde 3): büyük turuncu düğme yerine Benim çantam'daki küçük turuncu düğme ("+ Ortak listeye ekle").
    const altAlan = within(screen.getByTestId('canta-alt-alan'));
    const ekleDugmesi = altAlan.getByRole('button', { name: 'Ortak listeye ekle' });
    expect(altAlan.getByText('+ Ortak listeye ekle')).toBeTruthy();
    expect(StyleSheet.flatten(ekleDugmesi.props.style)).toEqual(expect.objectContaining({ height: 40, borderRadius: 10 }));
    expect(altAlan.UNSAFE_queryAllByType(Ikon)).toHaveLength(0);
    fireEvent.press(ekleDugmesi);
    expect(screen.getByText('Kazdağları hafta sonu · Ortak listeye ekle')).toBeTruthy();
    // Ortak listede olan profil eşyası eşleşmez.
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'Ça');
    expect(screen.queryByRole('button', { name: 'Ekle · Çadır' })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Eşya yaz…'), 'Mangal kömürü');
    expect(screen.getByRole('checkbox', { name: 'Profilime de kaydet' }).props.accessibilityState).toEqual({ checked: false });
    expect(screen.queryByRole('checkbox', { name: 'Ortak listeye ekle' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Kategori: Kamp ekipmanı' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '“Mangal kömürü” ekle' }));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tur === 'insert')?.veri).toEqual({ trip_id: 't1', kapsam: 'ortak', ad: 'Mangal kömürü', getiren_id: null, kategori: 'kamp_ekipmani' });
    await waitFor(() => expect(screen.getByText('AZ ÖNCE EKLENDİ')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mangal kömürü, Üstlenilmedi' })).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'Ortak liste (4)' }).props.accessibilityState).toEqual({ selected: true });
  });

  it('#869 KK8 "↗ Ortak": satır ortak listeye benim adıma geçer, bantta "{ad} ortağa geçti · Geri al"; Geri al hiçbir şey yazmaz; bant kapanınca tek işlemde', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye geçir · Powerbank' }));
    expect(screen.getByText('Powerbank ortağa geçti')).toBeTruthy();
    // Bant açıkken: kategori grubundan düşer, "Üstlendiğin ortak eşyalar"da geçici (etkileşimsiz) satır; sekme sayıları buna göre.
    expect(screen.queryByText('ELEKTRONİK')).toBeNull();
    const gecici = screen.getByRole('checkbox', { name: 'Powerbank' });
    expect(gecici.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(gecici);
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy();
    expect(mockDb.rpc.some((r) => r.ad === 'canta_ortaga_gec')).toBe(false);
    // Yeniden; sekme değişince bekleyen geçiş hemen yazılır, ortak sekmesinde gerçek satır ("Sen" getiriyor).
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye geçir · Powerbank' }));
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    await waitFor(() => expect(mockDb.rpc.find((r) => r.ad === 'canta_ortaga_gec')?.args).toEqual({ p_madde: 'm1' }));
    expect(screen.queryByText('Powerbank ortağa geçti')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Powerbank, sen getiriyorsun' })).toBeTruthy());
    expect(screen.queryByTestId('ortak-gecici-satir')).toBeNull();
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.ad === 'Powerbank')).toEqual(expect.objectContaining({ id: 'm1-ortak', kapsam: 'ortak', getiren_id: 'ben' }));
    unmount();
    expect(mockDb.rpc.filter((r) => r.ad === 'canta_ortaga_gec')).toHaveLength(1);
  });

  it('#869: bant açıkken Hızlı ekle açılınca geçiş yazılır; başlığın "tarih · türler" satırı "Listemden doldur"u açar', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye geçir · Powerbank' }));
    fireEvent.press(screen.getByRole('button', { name: 'Eşya ekle' }));
    await waitFor(() => expect(mockDb.rpc.filter((r) => r.ad === 'canta_ortaga_gec')).toHaveLength(1));
    fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
    const alt = await waitFor(() => screen.getByRole('button', { name: '12–13 Aralık · Kamp' }));
    expect(alt.props.accessibilityHint).toBe('Listemden doldurmak ve gezinin türünü seçmek için dokun');
    fireEvent.press(alt);
    await waitFor(() => expect(screen.getByText('Listemden doldur')).toBeTruthy());
    expect(screen.getByText('Bu gezi ne tür?')).toBeTruthy();
  });

  it('KK8 · #817 KK5: satıra dokununca "Ortak eşya" açılır (getiren seçili, not yok); "Henüz kimse" ile bırakılır', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert' }));
    expect(screen.getByText('Ortak eşya')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Mert' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(screen.queryByText(/kendi adını listede görür/)).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Sonra' })).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: 'Henüz kimse' }));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o2')?.getiren_id).toBeNull());
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ getiren_id: null });
  });

  it('KK9 · #806 KK+P2-3: Benim çantam\'da uzun bas → "Başkasına ver" → sayfa kapanır, bantta Geri al; bant kapanınca o kişi adına geçer', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy());
    fireEvent(screen.getByRole('checkbox', { name: 'Powerbank' }), 'longPress');
    // #817 KK3: "Kime verilsin?", altında madde adı; seçim yokken Ver pasif.
    expect(screen.getByText('Kime verilsin?')).toBeTruthy();
    expect(screen.getAllByText('Powerbank').length).toBeGreaterThan(1);
    // Çekmecedeki "Ver" (kaydırmadaki "Ver · …" düğmeleri de var).
    const verDugmesi = () => within(screen.getByTestId('ver-cekmecesi-dugme')).getByRole('button', { name: 'Ver' });
    expect(verDugmesi().props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    // Kendime verilmez: yalnız diğer üyeler.
    expect(screen.queryByRole('radio', { name: 'Ben' })).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: 'Mert' }));
    expect(screen.getByRole('radio', { name: 'Mert' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    fireEvent.press(verDugmesi());
    await waitFor(() => expect(screen.queryByText('Kime verilsin?')).toBeNull());
    expect(screen.getByText('Powerbank → Mert getirecek')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Powerbank' })).toBeNull();
    // Geri al: hiçbir şey yazılmaz, madde yerinde.
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy();
    expect(mockDb.rpc.some((r) => r.ad === 'canta_baskasina_ver')).toBe(false);
    // Yeniden ver (#817 KK2: bu kez kaydırınca çıkan "Ver" ile); ekrandan çıkınca (bant kapanır) yazılır.
    fireEvent.press(screen.getByRole('button', { name: 'Ver · Powerbank' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Mert' }));
    fireEvent.press(verDugmesi());
    expect(mockDb.rpc.some((r) => r.ad === 'canta_baskasina_ver')).toBe(false);
    unmount();
    await waitFor(() => expect(mockDb.rpc.some((r) => r.ad === 'canta_baskasina_ver')).toBe(true));
    expect(mockDb.rpc.find((r) => r.ad === 'canta_baskasina_ver')?.args).toEqual({ p_madde: 'm1', p_getiren: 'mert' });
  });

  it('#968 KK4 · KK7: "Sen ⌄" → "Kim getirecek?" (üyeler, sayılar, tik, "Kimse getirmesin"); seçince sayfa kapanır, "Ayşe\'ye verildi · Geri al"; bant kapanınca yazılır', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    // KK7: ekran okuyucu "Çöp poşeti, sen getiriyorsun" + "Değiştirmek için iki kez dokun".
    const hap = screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' });
    expect(hap.props.accessibilityHint).toBe('Değiştirmek için iki kez dokun');
    fireEvent.press(hap);
    expect(screen.getByText('Kim getirecek?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Sen, 1 eşya üstlendin' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole('radio', { name: 'Mert, 1 eşya' }).props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByRole('radio', { name: 'Ayşe, Henüz yok' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Kimse getirmesin (üstlenilmedi)' })).toBeTruthy();
    // Bugünkü getireni seçmek yalnız kapatır.
    fireEvent.press(screen.getByRole('radio', { name: 'Sen, 1 eşya üstlendin' }));
    await waitFor(() => expect(screen.queryByText('Kim getirecek?')).toBeNull());
    expect(screen.queryByTestId('canta-bandi')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Ayşe, Henüz yok' }));
    // Sayfa kapanır; satır hemen Ayşe'de; bantta "Ayşe'ye verildi · Geri al". Henüz yazılmadı.
    await waitFor(() => expect(screen.queryByText('Kim getirecek?')).toBeNull());
    expect(screen.getByText("Ayşe'ye verildi")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Çöp poşeti, Ayşe getiriyor' })).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    // Geri al: hiçbir şey yazılmaz, satır yine benim.
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' })).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    // "Kimse getirmesin": satır "Üstlenilmedi"ye döner; ekrandan çıkınca (bant kapanır) yazılır.
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Kimse getirmesin (üstlenilmedi)' }));
    expect(screen.getByText('Çöp poşeti artık üstlenilmedi')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ben getiririm · Çöp poşeti' })).toBeTruthy();
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.getiren_id).toBeNull());
    expect(mockDb.yazilan.filter((y) => y.tur === 'update').map((y) => y.veri)).toEqual([{ getiren_id: null }]);
  });

  it('#968 KK4: başkasına atama bant kapanınca o kişi adına yazılır (Benim çantam\'daki "Üstlendiğin" grubundan düşer)', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Mert, 1 eşya' }));
    expect(screen.getByText("Mert'e verildi")).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: 'Benim çantam (1)' }));
    expect(screen.queryByText('ÜSTLENDİĞİN ORTAK EŞYALAR')).toBeNull();
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.getiren_id).toBe('mert'));
    expect(mockDb.rpc.some((r) => r.ad === 'canta_baskasina_ver')).toBe(false);
  });

  it('#968 KK2 · Ürün kararı (#992 madde 1): "Sadece benimkiler" açıkken yalnız üstlendiklerim; süzgeç "Tümünü göster", özet "Senin getirdiğin {n} eşya"', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Sadece benimkiler' }));
    expect(screen.queryByRole('button', { name: 'Sadece benimkiler' })).toBeNull();
    expect(screen.getByText('Tümünü göster')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Çöp poşeti' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Çadır, Mert' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'JBL hoparlör, Üstlenilmedi' })).toBeNull();
    expect(screen.queryByText("3 eşyadan 1'i üstlenilmedi")).toBeNull();
    // Mevcut özet satırı (13 `#5B6178`), yeni öğe yok.
    expect(StyleSheet.flatten(screen.getByText('Senin getirdiğin 1 eşya').props.style)).toEqual(expect.objectContaining({ fontSize: 13, color: '#5B6178' }));
    fireEvent.press(screen.getByRole('button', { name: 'Tümünü göster' }));
    expect(screen.getByRole('button', { name: 'Çadır, Mert' })).toBeTruthy();
    expect(screen.getByText("3 eşyadan 1'i üstlenilmedi")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sadece benimkiler' })).toBeTruthy();
  });

  it('Ürün kararı (#992 madde 1): "Sadece benimkiler" açık ve boşken bantlar gizli, özet "Üstlendiğin ortak eşya yok", süzgeç "Tümünü göster"', async () => {
    mockDb.tablolar.canta_maddeleri = mockDb.tablolar.canta_maddeleri.filter((m) => m.id !== 'o3');
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (2)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (2)' }));
    expect(screen.getByText('DİĞER')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Sadece benimkiler' }));
    expect(screen.queryByText('DİĞER')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Diğer kategorisine eşya ekle' })).toBeNull();
    expect(StyleSheet.flatten(screen.getByText('Üstlendiğin ortak eşya yok').props.style)).toEqual(expect.objectContaining({ fontSize: 13, color: '#5B6178' }));
    expect(screen.getByRole('button', { name: 'Tümünü göster' })).toBeTruthy();
    // Boş ortak listenin (#817 KK1) boş hali gelmez; alttaki düğme yerinde.
    expect(screen.queryByText('Ortak eşya yok. Çadır, ocak gibi şeyleri buraya ekle.')).toBeNull();
    expect(within(screen.getByTestId('canta-alt-alan')).getByRole('button', { name: 'Ortak listeye ekle' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Tümünü göster' }));
    expect(screen.getByText('DİĞER')).toBeTruthy();
  });

  it('öz-inceleme 3 · 4: bant artısı "Sadece benimkiler"i kapatır; süzgeç açılınca kutu kapanır; süzgecin dokunma alanı ≥ 44', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    const suzgec = () => screen.getByTestId('sadece-benimkiler');
    expect(suzgec().props.hitSlop).toEqual(expect.objectContaining({ top: 14, bottom: 14 }));
    fireEvent.press(suzgec());
    expect(suzgec().props.accessibilityLabel).toBe('Tümünü göster');
    fireEvent.press(screen.getByRole('button', { name: 'Diğer kategorisine eşya ekle' }));
    expect(suzgec().props.accessibilityLabel).toBe('Sadece benimkiler');
    expect(screen.getByTestId('satir-ici-kutu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'JBL hoparlör, Üstlenilmedi' })).toBeTruthy();
    fireEvent.press(suzgec());
    expect(screen.queryByTestId('satir-ici-kutu')).toBeNull();
  });

  it('öz-inceleme 5: kişinin adına yönelme eki kurulamazsa bant ekten bağımsız "{eşya} → {kişi} getirecek"', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ayse' ? { ...u, display_name: 'Ayşe 2' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Ayşe 2, Henüz yok' }));
    expect(screen.getByText('Çöp poşeti → Ayşe 2 getirecek')).toBeTruthy();
  });

  it('#1387 KK1: kişi adı tamlama kuralına girmez; bantta "Ali Demirci\'ye verildi" ("Demirci\'ne" değil)', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ayse' ? { ...u, display_name: 'Ali Demirci' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Ali Demirci, Henüz yok' }));
    expect(screen.getByText("Ali Demirci'ye verildi")).toBeTruthy();
  });

  it('#968 KK5 · Ürün kararı (#992 madde 2): yönetici değilsem başkasının hapı sayfa açmaz; alttaki bantta 5 sn kimin getirdiği', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    const hap = screen.getByRole('button', { name: 'Çadır, Mert getiriyor' });
    expect(hap.props.accessibilityHint).toBe('Kimin getirdiğini duymak için iki kez dokun');
    jest.useFakeTimers();
    try {
      fireEvent.press(hap);
      // Ne "Kim getirecek?" ne "Ortak eşya" açılır; mevcut alt bant eylemsiz.
      expect(screen.queryByText('Kim getirecek?')).toBeNull();
      expect(screen.queryByText('Ortak eşya')).toBeNull();
      const bant = screen.getByTestId('canta-bandi');
      expect(within(bant).getByText('Mert getiriyor · yalnız Mert ya da gezi yöneticisi değiştirebilir')).toBeTruthy();
      expect(within(bant).queryByRole('button')).toBeNull();
      expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
      act(() => {
        jest.advanceTimersByTime(4900);
      });
      expect(screen.getByTestId('canta-bandi')).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(screen.queryByTestId('canta-bandi')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
    // Kendi satırımda "Sen ⌄" yine "Kim getirecek?"i açar.
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    expect(screen.getByText('Kim getirecek?')).toBeTruthy();
  });

  it('Ürün kararı (#992 madde 2): bilgi bandı açık "Geri al"ı kapatır (bekleyen işlem yazılır)', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByLabelText('Sil · JBL hoparlör'));
    expect(screen.getByRole('button', { name: 'Geri al' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert getiriyor' }));
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull();
    expect(screen.getByText('Mert getiriyor · yalnız Mert ya da gezi yöneticisi değiştirebilir')).toBeTruthy();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.some((m) => m.id === 'o1')).toBe(false));
  });

  it('öz-inceleme 6: atama yetkiden (42501) düşerse "Tekrar dene" yok, liste yeniden okunur ve satır bugünkü getirenle kalır', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Ayşe, Henüz yok' }));
    // Bu arada (başka cihazda) eşya Mert'e geçti; benim atamam yetkiden düşer.
    mockDb.tablolar.canta_maddeleri = mockDb.tablolar.canta_maddeleri.map((m) => (m.id === 'o3' ? { ...m, getiren_id: 'mert' } : m));
    mockDb.guncellemeHatasi = { canta_maddeleri: '42501' };
    // İkinci işlem (Sil) bekleyen atamayı yazar; Sil'i geri alınca bantta hata kalmamalı.
    fireEvent.press(screen.getByLabelText('Sil · JBL hoparlör'));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(true));
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Çöp poşeti, Mert getiriyor' })).toBeTruthy());
    expect(screen.queryByText('Kaydedilemedi')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).toBeNull();
    expect(mockDb.yazilan.filter((y) => y.tur === 'update')).toHaveLength(1);
    unmount();
  });

  it('#968 KK5: gezi yöneticisi başkasının hapına dokunup "Kim getirecek?"ten değiştirir', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert getiriyor' }));
    expect(screen.getByRole('radio', { name: 'Mert, 1 eşya' }).props.accessibilityState).toEqual({ checked: true });
    fireEvent.press(screen.getByRole('radio', { name: 'Ayşe, Henüz yok' }));
    expect(screen.getByText("Ayşe'ye verildi")).toBeTruthy();
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o2')?.getiren_id).toBe('ayse'));
  });

  it('#1025 KK1: silme yetkim yoksa başkasının üstlendiği satırda "Sil" yok; üstlenilmemiş ve kendi satırımda var; getiren gezide değilse var', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [
      ...mockDb.tablolar.canta_maddeleri,
      madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' }),
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    expect(screen.getByRole('button', { name: 'Çadır, Mert' })).toBeTruthy();
    expect(screen.queryByLabelText('Sil · Çadır')).toBeNull();
    expect(screen.getByLabelText('Sil · JBL hoparlör')).toBeTruthy();
    expect(screen.getByLabelText('Sil · Çöp poşeti')).toBeTruthy();
    // Getiren (Zeynep) artık gezide değil: RLS gibi herkes siler.
    expect(screen.getByLabelText('Sil · Kamp ocağı')).toBeTruthy();
    // Satıra dokunma ve "getiriyor" bandı bugünkü gibi.
    fireEvent.press(screen.getByTestId('kutu-gosterge-o2'));
    expect(within(screen.getByTestId('canta-bandi')).getByText('Mert getiriyor · yalnız Mert ya da gezi yöneticisi değiştirebilir')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert' }));
    expect(screen.getByText('Ortak eşya')).toBeTruthy();
  });

  it('#1025 KK1 · KK2: gezi sahibi başkasının üstlendiğini silebilir; kutusuna dokununca bant yok, "Kim getirecek?" açılır', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(screen.getByLabelText('Sil · Çadır')).toBeTruthy();
    fireEvent.press(screen.getByTestId('kutu-eylem-o2'));
    expect(screen.queryByTestId('canta-bandi')).toBeNull();
    expect(screen.getByText('Kim getirecek?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Mert, 1 eşya' }).props.accessibilityState).toEqual({ checked: true });
  });

  it('#1032 KK1: yöneticide kutu düğme (etiket, ipucu, basma tepkisi); yönetici olmayan üyede yalnız gösterge', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    const kutu = screen.getByRole('button', { name: 'Kim getirecek? · Çadır' });
    expect(kutu.props.accessibilityHint).toBe('Değiştirmek için iki kez dokun');
    expect(StyleSheet.flatten(screen.getByTestId('kutu-eylem-o2').props.style)).not.toHaveProperty('opacity');
    // #1039 KK7: basılı hal de ölçülür (Pressable'ın stil işlevi pressed: true ile çözülür → 0,7).
    expect(basiliStil(screen.getByTestId('kutu-eylem-o2'))).toHaveProperty('opacity', 0.7);
    expect(screen.getByTestId('kutu-eylem-o2')).toBeTruthy();
    expect(screen.queryByTestId('kutu-gosterge-o2')).toBeNull();
    // Hap etiketiyle çakışmaz: "Çadır, Mert getiriyor" tek düğme.
    expect(screen.getAllByRole('button', { name: 'Çadır, Mert getiriyor' })).toHaveLength(1);
    // Kendi satırımda kutu onay kutusu, üstlenilmemiş satırda kutu eylemi yok.
    expect(screen.queryByTestId('kutu-eylem-o3')).toBeNull();
    expect(screen.queryByTestId('kutu-eylem-o1')).toBeNull();
    fireEvent.press(kutu);
    expect(screen.getByText('Kim getirecek?')).toBeTruthy();
    unmount();

    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(screen.queryByRole('button', { name: 'Kim getirecek? · Çadır' })).toBeNull();
    expect(screen.queryByTestId('kutu-eylem-o2')).toBeNull();
    const gosterge = screen.getByTestId('kutu-gosterge-o2');
    expect(gosterge.props.accessible).toBe(false);
    expect(gosterge.props.importantForAccessibility).toBe('no');
  });

  it('#1032 KK2: getiren gezide değilse yönetici olmayan üye hapa ya da kutuya dokununca bant yok, eşya doğrudan "Üstlenilmedi"ye döner (Geri al yok)', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [
      ...mockDb.tablolar.canta_maddeleri,
      madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' }),
      madde({ id: 'o5', ad: 'Mangal', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:05Z' }),
    ];
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (5)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (5)' }));
    // Ekran okuyucu ipucu dokunuşun boşaltacağını söyler; gezideki getirenin hapında bugünkü ipucu.
    expect(screen.getByTestId('kisi-hapi-o4').props.accessibilityHint).toBe('Üstlenilmedi yapmak için iki kez dokun');
    expect(screen.getByTestId('kisi-hapi-o2').props.accessibilityHint).toBe('Kimin getirdiğini duymak için iki kez dokun');
    // Hap: sayfa açılmaz, "getiriyor" bandı yok; kısa bildirim, Geri al yok.
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    expect(screen.queryByText('Kim getirecek?')).toBeNull();
    expect(within(screen.getByTestId('canta-bandi')).getByText('Getiren gezide değil, Kamp ocağı artık kimsede değil')).toBeTruthy();
    expect(screen.queryByText(/yalnız .* ya da gezi yöneticisi değiştirebilir/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o4')?.getiren_id).toBeNull());
    expect(mockDb.yazilan.filter((y) => y.tur === 'update').map((y) => y.veri)).toEqual([{ getiren_id: null }]);
    expect(screen.getByRole('button', { name: 'Ben getiririm · Kamp ocağı' })).toBeTruthy();
    // Kutu (gösterge) da aynı.
    fireEvent.press(screen.getByTestId('kutu-gosterge-o5'));
    expect(screen.queryByText('Kim getirecek?')).toBeNull();
    expect(within(screen.getByTestId('canta-bandi')).getByText('Getiren gezide değil, Mangal artık kimsede değil')).toBeTruthy();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o5')?.getiren_id).toBeNull());
    // Getiren gezideyse bugünkü gibi bant.
    fireEvent.press(screen.getByTestId('kisi-hapi-o2'));
    expect(within(screen.getByTestId('canta-bandi')).getByText('Mert getiriyor · yalnız Mert ya da gezi yöneticisi değiştirebilir')).toBeTruthy();
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o2')?.getiren_id).toBe('mert');
    unmount();
  });

  it('#1032 KK2: boşaltma yetkiden (42501) düşerse "Tekrar dene" yok, bilgi bandı kalkar, satır eski getirenle kalır', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    mockDb.guncellemeHatasi = { canta_maddeleri: '42501' };
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(true));
    await waitFor(() => expect(screen.queryByText('Getiren gezide değil, Kamp ocağı artık kimsede değil')).toBeNull());
    expect(screen.queryByText('Kaydedilemedi')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ben getiririm · Kamp ocağı' })).toBeNull();
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o4')?.getiren_id).toBe('zeynep');
    unmount();
  });

  it('#1053 KK1–KK3: getiren gezide değilken hap "Ayrılan üye", kutu basılı hal gösterir; boşaltma bildirimi ayrı metin', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    // KK2: hap adı ve ekran okuyucu etiketi; ipucu aynı.
    const hap = screen.getByTestId('kisi-hapi-o4');
    expect(within(hap).getByText('Ayrılan üye')).toBeTruthy();
    expect(screen.queryByText('Bir üye')).toBeNull();
    expect(hap.props.accessibilityLabel).toBe('Kamp ocağı, Ayrılan üye getiriyor');
    expect(hap.props.accessibilityHint).toBe('Üstlenilmedi yapmak için iki kez dokun');
    // Gezideki getirenin hapı değişmez.
    expect(screen.getByTestId('kisi-hapi-o2').props.accessibilityLabel).toBe('Çadır, Mert getiriyor');
    // KK3: kutu (gösterge) basılı hal gösterir; gezideki getirenin kutusu göstermez; ekran okuyucu düzeni aynı.
    const kutu = screen.getByTestId('kutu-gosterge-o4');
    expect(basiliStil(kutu)).toHaveProperty('opacity', 0.7);
    expect(kutu.props.accessible).toBe(false);
    expect(kutu.props.importantForAccessibility).toBe('no');
    expect(basiliStil(screen.getByTestId('kutu-gosterge-o2'))).not.toHaveProperty('opacity');
    // KK1: bildirim yeni metin.
    fireEvent.press(kutu);
    expect(within(screen.getByTestId('canta-bandi')).getByText('Getiren gezide değil, Kamp ocağı artık kimsede değil')).toBeTruthy();
    expect(screen.queryByText('Kamp ocağı artık üstlenilmedi')).toBeNull();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o4')?.getiren_id).toBeNull());
  });

  it('#1053 KK4: boşaltma yetkiden (42501) düşer ve yenilenen üye listesinde getiren gezideyse "{kişi} getiriyor" bandı çıkar', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    mockDb.guncellemeHatasi = { canta_maddeleri: '42501' };
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    // Üye listesi bayat: Zeynep aslında gezide (sunucuda var, ekranda yok).
    mockDb.tablolar.members = [...mockDb.tablolar.members, { trip_id: 't1', user_id: 'zeynep', display_name: 'Zeynep', role: 'member', guest: false, joined_at: '2026-11-04T10:00:00Z' }];
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    await waitFor(() => expect(within(screen.getByTestId('canta-bandi')).getByText('Zeynep getiriyor · yalnız Zeynep ya da gezi yöneticisi değiştirebilir')).toBeTruthy());
    expect(screen.queryByText('Getiren gezide değil, Kamp ocağı artık kimsede değil')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).toBeNull();
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o4')?.getiren_id).toBe('zeynep');
    expect(screen.getByTestId('kisi-hapi-o4').props.accessibilityLabel).toBe('Kamp ocağı, Zeynep getiriyor');
  });

  it('#1053 KK4: geç gelen "getiriyor" bandı açık "Geri al"ı kesinleştirmez; Geri al bandı önde kalır', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    mockDb.guncellemeHatasi = { canta_maddeleri: '42501' };
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    mockDb.tablolar.members = [...mockDb.tablolar.members, { trip_id: 't1', user_id: 'zeynep', display_name: 'Zeynep', role: 'member', guest: false, joined_at: '2026-11-04T10:00:00Z' }];
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    // Yenileme sürerken üstlenilmemiş bir eşyayı silerim: "Geri al" bandı açılır.
    fireEvent.press(screen.getByLabelText('Sil · JBL hoparlör'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Geri al' })).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('kisi-hapi-o4').props.accessibilityLabel).toBe('Kamp ocağı, Zeynep getiriyor'));
    expect(screen.getByRole('button', { name: 'Geri al' })).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'delete')).toBe(false);
  });

  it('#1053 KK5: boşaltmadan sonraki 600 ms içinde o satırın "Ben getiririm"i dokunuşa kapalı, sonra açılır', async () => {
    mockDb.tablolar.members = UYELER.map((u) => (u.user_id === 'ben' ? { ...u, role: 'member' } : u.user_id === 'mert' ? { ...u, role: 'owner' } : u));
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    const dugme = await screen.findByRole('button', { name: 'Ben getiririm · Kamp ocağı' });
    expect(dugme.props.accessibilityState).toMatchObject({ disabled: true });
    // Diğer üstlenilmemiş satır (JBL hoparlör, o1) açık.
    expect(screen.getByRole('button', { name: 'Ben getiririm · JBL hoparlör' }).props.accessibilityState?.disabled ?? false).toBe(false);
    fireEvent.press(dugme);
    expect(mockDb.yazilan.filter((y) => y.tur === 'update')).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ben getiririm · Kamp ocağı' }).props.accessibilityState?.disabled ?? false).toBe(false), { timeout: 2000 });
    fireEvent.press(screen.getByRole('button', { name: 'Ben getiririm · Kamp ocağı' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o4')?.getiren_id).toBe('ben'));
  });

  it('#1032 KK2: gezi yöneticisinde getiren gezide değilse de "Kim getirecek?" açılır (boşaltma yok)', async () => {
    mockDb.tablolar.canta_maddeleri = [...mockDb.tablolar.canta_maddeleri, madde({ id: 'o4', ad: 'Kamp ocağı', getiren_id: 'zeynep', created_at: '2026-11-30T10:00:04Z' })];
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    // #1053 KK2: yönetici de ayrılan getireni "Ayrılan üye" görür.
    expect(within(screen.getByTestId('kisi-hapi-o4')).getByText('Ayrılan üye')).toBeTruthy();
    expect(screen.getByTestId('kisi-hapi-o4').props.accessibilityLabel).toBe('Kamp ocağı, Ayrılan üye getiriyor');
    fireEvent.press(screen.getByTestId('kisi-hapi-o4'));
    expect(screen.getByText('Kim getirecek?')).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    unmount();
  });

  it('#968 KK1: ortak listede bant artısı satır içi kutuyu açar; ortak listeye o kategoride, üstlenilmemiş ekler; aynı ad eklenmez', async () => {
    mockDb.tablolar.canta_maddeleri = [
      ...mockDb.tablolar.canta_maddeleri,
      madde({ id: 'o4', ad: 'Kamp ocağı', kategori: 'kamp_ekipmani', getiren_id: 'ben', created_at: '2026-11-30T10:00:04Z' }),
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (4)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (4)' }));
    expect(screen.getByText('KAMP EKİPMANI')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Kamp ekipmanına eşya ekle' }));
    expect(screen.getByTestId('satir-ici-kutu')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('satir-ici-yazi'), 'Katlanır masa');
    fireEvent.press(screen.getByTestId('satir-ici-ekle'));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_maddeleri' && y.tur === 'insert')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tur === 'insert')?.veri).toEqual({ trip_id: 't1', kapsam: 'ortak', ad: 'Katlanır masa', getiren_id: null, kategori: 'kamp_ekipmani' });
    expect(mockDb.yazilan.some((y) => y.tablo === 'esyalar')).toBe(false);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Katlanır masa, Üstlenilmedi' })).toBeTruthy());
    // Aynı ad aynı kategoride: eklenmez.
    fireEvent.changeText(screen.getByTestId('satir-ici-yazi'), 'kamp ocağı');
    fireEvent.press(screen.getByTestId('satir-ici-ekle'));
    expect(screen.getByTestId('satir-ici-uyari')).toBeTruthy();
    expect(mockDb.yazilan.filter((y) => y.tur === 'insert')).toHaveLength(1);
    // Sekme değişince kutu kapanır.
    fireEvent.press(screen.getByRole('tab', { name: 'Benim çantam (3)' }));
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (5)' }));
    expect(screen.queryByTestId('satir-ici-kutu')).toBeNull();
  });

  it('KK5 (Parça 2 sonrası): ortak listede başkasının getirdiği aynı adlı eşya işaretsiz, "Ortak listede · Mert getiriyor"', async () => {
    mockDb.tablolar.canta_maddeleri = mockDb.tablolar.canta_maddeleri.filter((m) => m.kapsam === 'ortak');
    mockDb.tablolar.esyalar = [
      { id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' },
      { id: 'e2', ad: 'Çadır', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:01Z' },
      { id: 'e3', ad: 'Çöp poşeti', kategori: 'kisisel_bakim', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:02Z' },
    ];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByText('Listemden doldur')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('1 eşyayı çantama ekle')).toBeTruthy());
    expect(screen.getByText('Ortak listede · Mert getiriyor')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Çadır, Ortak listede · Mert getiriyor' }).props.accessibilityState).toEqual({ checked: false });
    // Benim getirdiğim ortak eşya zaten çantamda: listelenmez.
    expect(screen.queryByText('Çöp poşeti')).toBeNull();
  });

  it('KK7: "Ben getiririm" koşullu yazılır; bu arada başkası üstlendiyse "Bunu az önce Mert üstlendi." ve liste yenilenir', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(screen.getByRole('button', { name: 'JBL hoparlör, Üstlenilmedi' })).toBeTruthy();
    // Başka cihazda Mert üstlendi (ekran henüz yenilenmedi).
    mockDb.tablolar.canta_maddeleri = mockDb.tablolar.canta_maddeleri.map((m) => (m.id === 'o1' ? { ...m, getiren_id: 'mert' } : m));
    fireEvent.press(screen.getByRole('button', { name: 'Ben getiririm · JBL hoparlör' }));
    await waitFor(() => expect(screen.getByText('Bunu az önce Mert üstlendi.')).toBeTruthy());
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o1')?.getiren_id).toBe('mert');
    await waitFor(() => expect(screen.getByRole('button', { name: 'JBL hoparlör, Mert' })).toBeTruthy());
  });

  it('#806 KK+P2-1: ortak maddeyi kaydırıp Sil — satır düşer, bantta "{ad} silindi" + Geri al; Geri al hiçbir şey silmez', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByLabelText('Sil · Çadır'));
    expect(screen.getByText('Çadır silindi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Çadır, Mert' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    // Herkes için olduğu gibi: getiren ve çantada korunur, silme yazılmadı.
    expect(screen.getByRole('button', { name: 'Çadır, Mert' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Çadır, Mert getiriyor' })).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('Çadır').props.style)).toEqual(expect.objectContaining({ textDecorationLine: 'line-through' }));
    expect(mockDb.yazilan.some((y) => y.tur === 'delete')).toBe(false);
    fireEvent.press(screen.getByLabelText('Sil · Çadır'));
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.some((m) => m.id === 'o2')).toBe(false));
  });

  it('KK8: düzenlemede değişiklik yoksa istek atılmaz; #968: ortak satırda uzun basma "Başkasına ver" açmaz, kendi satırımda "Ortak eşya"yı açar', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert' }));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(screen.queryByText('Ortak eşya')).toBeNull());
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    expect(screen.getByRole('button', { name: 'Çadır, Mert' }).props.accessibilityActions).toBeUndefined();
    fireEvent(screen.getByRole('button', { name: 'Çadır, Mert' }), 'longPress');
    expect(screen.queryByText('Kime verilsin?')).toBeNull();
    fireEvent(screen.getByRole('checkbox', { name: 'Çöp poşeti' }), 'accessibilityAction', { nativeEvent: { actionName: 'longpress' } });
    expect(screen.getByText('Ortak eşya')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Ben' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true, disabled: false }));
  });
});

describe('#817 Çanta v21 (kanvas r40 `Canta_v21_*`)', () => {
  beforeEach(() => {
    mockDb.tablolar.trips = [SEYAHAT];
    mockDb.tablolar.members = UYELER;
    mockDb.tablolar.esyalar = [];
    mockDb.tablolar.canta_maddeleri = [
      madde({ id: 'm1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', created_at: '2026-11-30T10:00:00Z' }),
      madde({ id: 'o3', ad: 'Çöp poşeti', getiren_id: 'ben', created_at: '2026-11-30T10:00:03Z' }),
    ];
  });

  it('KK1: ortak liste boşken çubuk ve alttaki ekleme alanı yok; "Ortak eşya yok…" ve turuncu "Ortak eşya ekle"', async () => {
    mockDb.tablolar.canta_maddeleri = mockDb.tablolar.canta_maddeleri.filter((m) => m.kapsam === 'kisisel');
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (0)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (0)' }));
    expect(screen.getByText('Ortak eşya yok. Çadır, ocak gibi şeyleri buraya ekle.')).toBeTruthy();
    expect(screen.queryByText('0/0 ortak eşya çantada')).toBeNull();
    // #869: yalnız başlıktaki "N / M hazır" çubuğu (çantam); ortak listenin çubuğu yok.
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.queryByTestId('canta-alt-alan')).toBeNull();
    expect(screen.queryByText('Ortak listeye ekle')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Çanta menüsü' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Ortak eşya ekle' }));
    // #869 KK9: Hızlı ekle (ortak listeye).
    expect(screen.getByText('Kazdağları hafta sonu · Ortak listeye ekle')).toBeTruthy();
  });

  it('KK1 · KK6: son ortak madde silinince boş hal gelir, "{ad} silindi · Geri al" bandı yerinde; Geri al satırı döndürür', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    fireEvent.press(screen.getByLabelText('Sil · Çöp poşeti'));
    expect(screen.getByText('Ortak eşya yok. Çadır, ocak gibi şeyleri buraya ekle.')).toBeTruthy();
    expect(screen.getByText('Çöp poşeti silindi')).toBeTruthy();
    expect(screen.getByTestId('canta-bant-yeri')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(screen.getByRole('button', { name: 'Çöp poşeti, sen getiriyorsun' })).toBeTruthy();
  });

  it('#968 KK1: kendi satırımda kare onay kutusu "çantada"yı yazar; ad üstü çizili', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Çöp poşeti' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Çöp poşeti' }).props.accessibilityState).toEqual({ checked: true }));
    expect(StyleSheet.flatten(screen.getByText('Çöp poşeti').props.style)).toEqual(expect.objectContaining({ textDecorationLine: 'line-through' }));
    expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.cantada).toBe(true);
  });

  it('KK6: ortak satırda kaydırınca ikonsuz "Sil"; KK2: kişisel maddede "Ver" ve "Bu geziden çıkar"', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver · Powerbank' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Bu geziden çıkar · Powerbank' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Ver · Powerbank' }));
    expect(screen.getByText('Kime verilsin?')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Kapat'));
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    const sil = screen.getByRole('button', { name: 'Sil · Çöp poşeti' });
    expect(sil.findAllByType(Ikon)).toHaveLength(0);
  });

  it('KK2 (3b): gezide benden başka üye yoksa kaydırmada "Ver" yok, uzun basma "Başkasına ver" açmaz', async () => {
    mockDb.tablolar.members = UYELER.slice(0, 1);
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Powerbank' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Bu geziden çıkar · Powerbank' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver · Powerbank' })).toBeNull();
    fireEvent(screen.getByRole('checkbox', { name: 'Powerbank' }), 'longPress');
    expect(screen.queryByText('Kime verilsin?')).toBeNull();
  });
  it('#968: başkasının ortak satırında uzun basma yok, ipucu "Ortak eşyayı açmak için dokun"', async () => {
    mockDb.tablolar.members = UYELER.slice(0, 2);
    mockDb.tablolar.canta_maddeleri = [mockDb.tablolar.canta_maddeleri[0], madde({ id: 'o2', ad: 'Çadır', getiren_id: 'mert', created_at: '2026-11-30T10:00:02Z' })];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    const satir = screen.getByRole('button', { name: 'Çadır, Mert' });
    expect(satir.props.accessibilityHint).toBe('Ortak eşyayı açmak için dokun');
    expect(satir.props.accessibilityActions).toBeUndefined();
    fireEvent(satir, 'longPress');
    expect(screen.queryByText('Kime verilsin?')).toBeNull();
  });
});

describe('#932 KK11 Gezi › Benim çantam: bant artısı', () => {
  const MADDE = (m: Satir): Satir => ({ trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', kategori_id: null, cantada: false, getiren_id: null, esya_id: null, ...m });
  beforeEach(() => {
    mockDb.tablolar.trips = [{ ...SEYAHAT, canta_turleri: ['kamp', 'araba'] }];
    mockDb.tablolar.esyalar = [
      { id: 'e1', ad: 'Powerbank', kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' },
      { id: 'e2', ad: 'Şarj aleti', kategori: 'elektronik', kategori_id: null, etiketler: ['sehir'], created_at: '2026-11-30T10:00:01Z' },
    ];
    mockDb.tablolar.canta_maddeleri = [MADDE({ id: 'm1', ad: 'Powerbank', kategori: 'elektronik', cantada: true, esya_id: 'e1', created_at: '2026-11-30T10:00:00Z' })];
  });
  const kutu = () => screen.getByTestId('satir-ici-yazi');
  const yazilan = (tablo: string) => mockDb.yazilan.filter((y) => y.tablo === tablo && y.tur === 'insert').map((y) => y.veri);

  it('bantlar kategori renginde, artı aynı; eklenen eşya çantaya işaretsiz ve Eşya listeme bu gezinin türüyle girer; "Hangi gezilerde?" yok', async () => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (1)' })).toBeTruthy());
      const bant = screen.getByTestId('bant-elektronik');
      expect(StyleSheet.flatten(bant.props.style).backgroundColor).toBe('#E6EEFA');
      expect(within(bant).getByText('1/1', { includeHiddenElements: true })).toBeTruthy();
      expect(within(bant).UNSAFE_getAllByType(Ikon).map((i) => i.props.ad)).toEqual(['kElektronik', 'arti']);
      // Kanvas `Canta_v36_GeziArti`: "↗ Ortak" 13/700 Lacivert.
      expect(StyleSheet.flatten(within(screen.getByRole('button', { name: 'Ortak listeye geçir · Powerbank' })).getByText('↗ Ortak').props.style)).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_700Bold', color: '#152a6b' });
      const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
      const ilk = odak.mock.calls.length;
      fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
      expect(screen.getAllByTestId('satir-ici-kutu')).toHaveLength(1);
      // #967 KK3: gezide de klavye açılır (odak kutu yerleşince).
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      odak.mockRestore();
      expect(screen.queryByText('Hangi gezilerde?')).toBeNull();
      expect(screen.queryByRole('button', { name: '+ Tür' })).toBeNull();
      expect(StyleSheet.flatten(kutu().props.style).borderColor).toBe('#2F5BD3');
      fireEvent.changeText(kutu(), 'Kulaklık');
      fireEvent.press(screen.getByTestId('satir-ici-ekle'));
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (2)' })).toBeTruthy());
      expect(yazilan('esyalar')).toEqual([{ ad: 'Kulaklık', etiketler: ['kamp', 'araba'], kategori: 'elektronik', kategori_id: null }]);
      const esyaId = mockDb.tablolar.esyalar.find((e) => e.ad === 'Kulaklık')!.id;
      expect(yazilan('canta_maddeleri')).toEqual([[{ trip_id: 't1', kapsam: 'kisisel', sahip_id: 'ben', ad: 'Kulaklık', kategori: 'elektronik', kategori_id: null, esya_id: esyaId }]]);
      expect(screen.getByRole('checkbox', { name: 'Kulaklık' }).props.accessibilityState).toEqual({ checked: false });
      expect(screen.getByText('Eklendi')).toBeTruthy();
      expect(duyuru).toHaveBeenCalledWith('Kulaklık eklendi');
      await waitFor(() => expect(kutu().props.value).toBe(''));
      // Listede aynı adlı eşya varsa listeye yeniden yazılmaz; çantaya o eşyayla girer.
      fireEvent.changeText(kutu(), 'şarj aleti');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (3)' })).toBeTruthy());
      expect(yazilan('esyalar')).toHaveLength(1);
      expect(yazilan('canta_maddeleri').at(-1)).toEqual([expect.objectContaining({ ad: 'şarj aleti', esya_id: 'e2', kategori: 'elektronik' })]);
      // KK10: bu kategoride çantada olan ad eklenmez, satır vurgulanır.
      fireEvent.changeText(kutu(), 'POWERBANK');
      fireEvent.press(screen.getByTestId('satir-ici-ekle'));
      expect(duyuru).toHaveBeenCalledWith('Powerbank bu kategoride zaten var');
      expect(yazilan('canta_maddeleri')).toHaveLength(2);
    } finally {
      duyuru.mockRestore();
    }
  });

  it('#951 KK5: ortaktan üstlendiğim aynı kategorideki eşya "zaten var" sayılır, yeniden eklenmez', async () => {
    mockDb.tablolar.canta_maddeleri.push(MADDE({ id: 'o1', kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', ad: 'Şarj kablosu', kategori: 'elektronik', created_at: '2026-11-30T10:00:02Z' }));
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
      await waitFor(() => expect(screen.getByText('Şarj kablosu')).toBeTruthy());
      fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
      fireEvent.changeText(kutu(), 'şarj  KABLOSU');
      fireEvent.press(screen.getByTestId('satir-ici-ekle'));
      // #959 KK1: metin satırın "Üstlendiğin ortak eşyalar"da olduğunu söyler. #978 KK5: ad listedeki yazımla ("Şarj kablosu").
      expect(duyuru).toHaveBeenCalledWith('Şarj kablosu üstlendiğin ortak eşyalarda zaten var');
      expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Şarj kablosu üstlendiğin ortak eşyalarda zaten var');
      expect(yazilan('canta_maddeleri')).toHaveLength(0);
      expect(yazilan('esyalar')).toHaveLength(0);
    } finally {
      duyuru.mockRestore();
    }
  });

  it('#959 KK1: üstlenilen satır kısa süre vurgulanır ve görünür alana kayar; ad kategori bandında da varsa metin "bu kategoride"', async () => {
    mockDb.tablolar.canta_maddeleri.push(
      MADDE({ id: 'o1', kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', ad: 'Şarj kablosu', kategori: 'elektronik', created_at: '2026-11-30T10:00:02Z' }),
      MADDE({ id: 'o2', kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', ad: 'Powerbank', kategori: 'elektronik', created_at: '2026-11-30T10:00:03Z' }),
    );
    const kaydir = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
    const zemin = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) as ViewStyle).backgroundColor;
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByTestId('ustlenilen-o1')).toBeTruthy());
    const beyaz = zemin('ustlenilen-o1');
    // Üstlenilen satır görünür alanın dışında: "zaten var" oraya kaydırır.
    const liste = screen.getByTestId('benim-cantam-liste');
    fireEvent(liste, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
    fireEvent(screen.getByTestId('grup-ustlenilen'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 390, height: 120 } } });
    fireEvent(screen.getByTestId('ustlenilen-o1'), 'layout', { nativeEvent: { layout: { x: 0, y: 40, width: 390, height: 40 } } });
    fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
    kaydir.mockClear();
    fireEvent.changeText(kutu(), 'Şarj kablosu');
    fireEvent.press(screen.getByTestId('satir-ici-ekle'));
    expect(zemin('ustlenilen-o1')).toBe('#F6F7FA');
    expect(zemin('ustlenilen-o2')).toBe(beyaz);
    // Satırın altı 400 + 40 + 40 = 480; görünür alt 300 − alttaki alan (130) − 8 = 162: 480 − 162 = 318.
    expect(kaydir).toHaveBeenLastCalledWith({ y: 318, animated: true });
    await waitFor(() => expect(zemin('ustlenilen-o1')).toBe(beyaz), { timeout: 3000 });
    // Powerbank hem Elektronik bandında hem üstlenilenlerde: metin "bu kategoride".
    fireEvent.changeText(kutu(), 'powerbank');
    fireEvent(screen.getByTestId('ustlenilen-o2'), 'layout', { nativeEvent: { layout: { x: 0, y: 80, width: 390, height: 40 } } });
    fireEvent.press(screen.getByTestId('satir-ici-ekle'));
    expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Powerbank bu kategoride zaten var');
    // Yalnız kategori bandındaki satır vurgulanır; üstlenilen Powerbank vurgulanmaz.
    expect(zemin('ustlenilen-o2')).toBe(beyaz);
    expect(yazilan('canta_maddeleri')).toHaveLength(0);
  }, 15000);

  it('#978 KK4: klavye açıkken üstlenilen satıra kayılmaz (kutu ekranda kalır); vurgu ve kutunun altındaki metin yeter', async () => {
    mockDb.tablolar.canta_maddeleri.push(MADDE({ id: 'o1', kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', ad: 'Şarj kablosu', kategori: 'elektronik', created_at: '2026-11-30T10:00:02Z' }));
    const dinleyiciler: Record<string, (e: KeyboardEvent) => void> = {};
    const casus = jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: (e: KeyboardEvent) => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    const kaydir = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
    const zemin = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) as ViewStyle).backgroundColor;
    try {
      render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
      await waitFor(() => expect(screen.getByTestId('ustlenilen-o1')).toBeTruthy());
      // #959 KK1 testindeki yerleşim: satır görünür alanın dışında (klavye kapalıyken oraya kayılırdı).
      fireEvent(screen.getByTestId('benim-cantam-liste'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
      fireEvent(screen.getByTestId('grup-ustlenilen'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 390, height: 120 } } });
      fireEvent(screen.getByTestId('ustlenilen-o1'), 'layout', { nativeEvent: { layout: { x: 0, y: 40, width: 390, height: 40 } } });
      fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
      act(() => dinleyiciler.keyboardWillShow({ endCoordinates: { screenX: 0, screenY: Dimensions.get('window').height - 300, width: 390, height: 300 } } as KeyboardEvent));
      kaydir.mockClear();
      fireEvent.changeText(kutu(), 'şarj kablosu');
      fireEvent.press(screen.getByTestId('satir-ici-ekle'));
      expect(zemin('ustlenilen-o1')).toBe('#F6F7FA');
      expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Şarj kablosu üstlendiğin ortak eşyalarda zaten var');
      expect(kaydir).not.toHaveBeenCalled();
      expect(yazilan('canta_maddeleri')).toHaveLength(0);
    } finally {
      casus.mockRestore();
    }
  }, 15000);

  it('#978 KK4 (Android adjustResize, web): örtüşme 0 olsa da kutu odaktaysa üstlenilen satıra kayılmaz', async () => {
    mockDb.tablolar.canta_maddeleri.push(MADDE({ id: 'o1', kapsam: 'ortak', sahip_id: null, getiren_id: 'ben', ad: 'Şarj kablosu', kategori: 'elektronik', created_at: '2026-11-30T10:00:02Z' }));
    const proto = (TextInput as unknown as { prototype: { isFocused: () => boolean } }).prototype;
    const odakta = jest.spyOn(proto, 'isFocused').mockReturnValue(true);
    const kaydir = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
    try {
      render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
      await waitFor(() => expect(screen.getByTestId('ustlenilen-o1')).toBeTruthy());
      fireEvent(screen.getByTestId('benim-cantam-liste'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
      fireEvent(screen.getByTestId('grup-ustlenilen'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 390, height: 120 } } });
      fireEvent(screen.getByTestId('ustlenilen-o1'), 'layout', { nativeEvent: { layout: { x: 0, y: 40, width: 390, height: 40 } } });
      fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
      kaydir.mockClear();
      fireEvent.changeText(kutu(), 'şarj kablosu');
      fireEvent.press(screen.getByTestId('satir-ici-ekle'));
      expect(screen.getByTestId('satir-ici-uyari').props.children).toBe('Şarj kablosu üstlendiğin ortak eşyalarda zaten var');
      expect(kaydir).not.toHaveBeenCalled();
    } finally {
      odakta.mockRestore();
    }
  }, 15000);

  it('öz-inceleme 3 · 8: bant gezide tek etiketle okunur; açık kutunun bandı kalkarsa (son eşya çıktı) kutu kapanır', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (1)' })).toBeTruthy());
    expect(within(screen.getByTestId('bant-elektronik')).getByRole('header').props.accessibilityLabel).toBe('Elektronik, 1 eşyadan 1 tanesi hazır');
    fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
    expect(screen.getAllByTestId('satir-ici-kutu')).toHaveLength(1);
    fireEvent.press(screen.getByLabelText('Bu geziden çıkar · Powerbank'));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'canta_maddeleri' && y.tur === 'delete')).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('bant-elektronik')).toBeNull());
    expect(screen.queryAllByTestId('satir-ici-kutu')).toHaveLength(0);
  });

  it('inceleme: "tarih · türler" satırı Listemden doldur\'u açınca kutu kapanır; görünmeyen kutu geri tuşunu dinlemez', async () => {
    const etkin = new Set<unknown>();
    const geri = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
      etkin.add(f);
      return { remove: () => etkin.delete(f) };
    });
    try {
      render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (1)' })).toBeTruthy());
      const once = etkin.size;
      fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
      fireEvent.changeText(kutu(), 'Kul');
      expect(etkin.size).toBe(once + 1);
      fireEvent.press(screen.getByRole('button', { name: /^12–13 Aralık/ }));
      await waitFor(() => expect(screen.getByText('Listemden doldur')).toBeTruthy());
      expect(screen.queryAllByTestId('satir-ici-kutu')).toHaveLength(0);
      expect(etkin.size).toBe(once);
    } finally {
      geri.mockRestore();
    }
  });

  it('madde eklenemeyip yeniden denenince eşya listeye ikinci kez yazılmaz; sekme değişince kutu kapanır', async () => {
    mockDb.eklemeHatasi.canta_maddeleri = 1;
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Elektroniğe eşya ekle' }));
    fireEvent.changeText(kutu(), 'Kulaklık');
    fireEvent.press(screen.getByTestId('satir-ici-ekle'));
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Benim çantam (2)' })).toBeTruthy());
    expect(yazilan('esyalar')).toHaveLength(1);
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (0)' }));
    fireEvent.press(screen.getByRole('tab', { name: 'Benim çantam (2)' }));
    expect(screen.queryAllByTestId('satir-ici-kutu')).toHaveLength(0);
  });
});

describe('#957 KK1 Çanta ekranı "Eşya listeme git" kilidini odağa bağlar', () => {
  it('çanta ekranı kilit kancasını çağırır (odak dönünce kilit açılır)', async () => {
    const kanca = jest.spyOn(cantamaGitModulu, 'useCantamaGitKilidi');
    mockDb.tablolar.trips = [SEYAHAT];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(kanca).toHaveBeenCalled());
    kanca.mockRestore();
  });
});
