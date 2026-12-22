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
import * as hareketTemel from '@/ui/hareketTemel';
import { SURE } from '@/ui/hareketTemel';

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
    expect(within(bos).getByText('Bir kategorinin artısına dokun, eşyanın adını yaz. Yeni gezide bavulun bu listeden dolar.')).toHaveStyle({ fontSize: 14, color: '#4a5274' });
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
