// #800 Çanta v20 Parça 1 ekran akışları (sahte Supabase): Eşya listem ilk açılışta boşsa başlangıç listesini bir kez yükler (KK2)
// ve sayılı haplarla süzülen tabloda gösterir (#869 KK4), üstteki kutuyla eşya ekler (#869 KK5); seyahat menüsü › Çanta, çantam
// boşken önce "Listemden doldur"u açar (KK5), eklenenler Benim çantam'a düşer ve gezinin türü yazılır (KK6). Parça 2: ortak liste
// (KK7), "Kim getirecek?" (KK8), "Başkasına ver" (KK9), doldurmada ortak listede başkasının getirdiği eşya işaretsiz. #806:
// doldurma bir kez (KK3), bant hataları ve Tekrar dene (KK+T4), ortak silmede ve Başkasına ver'de Geri al (KK+P2-1, KK+P2-3).
// #869: "↗ Ortak" (KK8), Hızlı ekle (KK9). Google'a istek yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { act } from 'react';
import { Dimensions, Keyboard, StyleSheet, TextInput, type KeyboardEvent } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';

import CantaEkrani from '../../../app/seyahat/[id]/canta';
import { EsyaListem } from '../EsyaListem';

type Satir = Record<string, unknown>;
const mockDb: { tablolar: Record<string, Satir[]>; rpc: { ad: string; args: unknown }[]; yazilan: { tablo: string; tur: string; veri: unknown }[]; eklemeHatasi: Record<string, number> } = {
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
        if ((mockDb.tablolar.esyalar ?? []).length > 0) return { data: 0, error: null };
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
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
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
});

describe('#800 KK2 · #869 KK4–KK5 Profil › Çantam (eşya listesi tablosu)', () => {
  const sayilar = () => screen.getAllByRole('button').filter((b) => /\(\d+\)$/.test(String(b.props.accessibilityLabel ?? ''))).map((b) => b.props.accessibilityLabel);

  it('ilk açılışta liste boşsa başlangıç listesi bir kez yüklenir; tablo Eşya · Kategori · Gezi türü, sayılı haplar süzer', async () => {
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (24)')).toBeTruthy());
    expect(mockDb.rpc).toHaveLength(1);
    expect((mockDb.rpc[0].args as { p_esyalar: unknown[] }).p_esyalar).toHaveLength(24);
    // Sütun başlıkları görünür; ekran okuyucu satır etiketinden okur (başlık satırı gizli).
    for (const b of ['EŞYA', 'KATEGORİ', 'GEZİ TÜRÜ']) expect(screen.getByText(b, { includeHiddenElements: true })).toBeTruthy();
    // Satır: ad, kategori, gezi türü; görünen metin kısa (#893, kanvas "Kamp · Araba"), ekran okuyucu uzun adı okur.
    expect(screen.getByLabelText('Araç içi telefon tutucu, Elektronik, Araba yolculuğu')).toBeTruthy();
    expect(within(screen.getByLabelText('Araç içi telefon tutucu, Elektronik, Araba yolculuğu')).getByText('Araba')).toBeTruthy();
    expect(screen.getByText('Deniz · Kamp')).toBeTruthy();
    expect(screen.queryByText('Deniz tatili · Kamp')).toBeNull();
    expect(screen.getByLabelText('Powerbank, Elektronik, Her gezi')).toBeTruthy();
    expect(screen.getByLabelText('Güneş kremi, Kişisel bakım, Deniz tatili · Kamp')).toBeTruthy();
    // Haplar: Tümü, Her gezi, sonra kullanılan etiketler (en çok eşyada geçenden aza), sayılı.
    expect(sayilar().slice(0, 3)).toEqual(['Tümü (24)', 'Her gezi (9)', 'Kamp (7)']);
    // #893: haplar da kısa adla ("Deniz", "Araba"); uzun ad yok.
    expect(sayilar().some((x) => /^Araba \(\d+\)$/.test(x))).toBe(true);
    expect(sayilar().some((x) => /^Deniz \(\d+\)$/.test(x))).toBe(true);
    expect(sayilar().some((x) => /yolculuğu|tatili/.test(x))).toBe(false);
    const hap = (ad: string) => screen.getAllByRole('button').find((b) => b.props.accessibilityLabel === ad)!;
    expect(hap('Tümü (24)').props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(hap('Yurt dışı (1)'));
    expect(screen.getByText('Pasaport')).toBeTruthy();
    expect(screen.queryByText('Powerbank')).toBeNull();
    fireEvent.press(hap('Her gezi (9)'));
    expect(screen.getByText('Powerbank')).toBeTruthy();
    expect(screen.queryByText('Pasaport')).toBeNull();
  });

  it('liste doluysa başlangıç yüklenmez; satıra dokununca düzenle sayfası açılır, kaydedince eşya güncellenir', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    expect(mockDb.rpc).toHaveLength(0);
    fireEvent.press(screen.getByLabelText('Mayo, Kıyafet, Deniz tatili'));
    expect(screen.getByText('Eşyayı düzenle')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), 'Bikini');
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(mockDb.yazilan.some((y) => y.tablo === 'esyalar' && y.tur === 'update')).toBe(true));
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ ad: 'Bikini', etiketler: ['deniz'], kategori: 'kiyafet', kategori_id: null });
  });

  it('#806 KK+T5: düzenlemede Sil onaysız; satır düşer, sayı azalır, bantta "{ad} silindi" + Geri al; bant kapanınca silinir', async () => {
    mockDb.tablolar.esyalar = [
      { id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' },
      { id: 'e2', ad: 'Güneş kremi', kategori: 'kisisel_bakim', kategori_id: null, etiketler: ['deniz', 'kamp'], created_at: '2026-11-30T10:00:01Z' },
    ];
    const { unmount } = render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Güneş kremi, Kişisel bakım, Deniz tatili · Kamp'));
    expect(screen.getByText('Eşyayı düzenle')).toBeTruthy();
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

  it('KK5: "Yeni eşya yaz…" + Ekle — kategori addan tahmin, gezi türü "Her gezi"; eklenince kutu boşalır, satır tabloya düşer', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    const kutu = screen.getByLabelText('Yeni eşya yaz…');
    // Boş kutuda Ekle pasif; seçiciler varsayılanda.
    expect(screen.getByTestId('esya-yeni-ekle').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByLabelText('Gezi türü: Her gezi')).toBeTruthy();
    fireEvent.changeText(kutu, 'Kafa feneri');
    expect(screen.getByLabelText('Kategori: Kamp ekipmanı')).toBeTruthy();
    fireEvent.press(screen.getByTestId('esya-yeni-ekle'));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    expect(mockDb.yazilan.filter((y) => y.tablo === 'esyalar' && y.tur === 'insert').map((y) => y.veri)).toEqual([
      { ad: 'Kafa feneri', etiketler: [], kategori: 'kamp_ekipmani', kategori_id: null },
    ]);
    expect(screen.getByLabelText('Yeni eşya yaz…').props.value).toBe('');
    expect(screen.getByLabelText('Kafa feneri, Kamp ekipmanı, Her gezi')).toBeTruthy();
    // Tahmin bulunamazsa "Diğer"; aynı ad (büyük/küçük harf farkıyla) eklenmez.
    fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'Zımba');
    expect(screen.getByLabelText('Kategori: Diğer')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'KAFA FENERİ');
    expect(screen.getByTestId('esya-yeni-ekle').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('KK5: seçiciler yalnız değiştirmek için — kategori tek, gezi türü çoklu; eklenince tahmine ve "Her gezi"ye döner', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'Zımba');
    fireEvent.press(screen.getByLabelText('Kategori: Diğer'));
    fireEvent.press(screen.getByText('Elektronik'));
    expect(screen.getByLabelText('Kategori: Elektronik')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Gezi türü: Her gezi'));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Araba yolculuğu' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Kamp' }));
    expect(screen.getByRole('checkbox', { name: 'Her gezi' }).props.accessibilityState).toEqual({ checked: false });
    fireEvent.press(screen.getByTestId('gezi-turu-tamam'));
    // Sabit sırada: Kamp · Araba yolculuğu (seçici uzun adla; tablo kısa adla, #893).
    expect(screen.getByLabelText('Gezi türü: Kamp · Araba yolculuğu')).toBeTruthy();
    fireEvent(screen.getByLabelText('Yeni eşya yaz…'), 'submitEditing');
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    expect(mockDb.yazilan.find((y) => y.tablo === 'esyalar' && y.tur === 'insert')?.veri).toEqual({ ad: 'Zımba', etiketler: ['kamp', 'araba'], kategori: 'elektronik', kategori_id: null });
    expect(screen.getByLabelText('Gezi türü: Her gezi')).toBeTruthy();
    expect(screen.getByLabelText('Kategori: Diğer')).toBeTruthy();
    expect(screen.getByLabelText('Zımba, Elektronik, Kamp · Araba yolculuğu')).toBeTruthy();
  });

  it('KK5: eklenemezse kutu dolu kalır, bantta "Kaydedilemedi" + "Tekrar dene" ile eklenir', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.eklemeHatasi.esyalar = 1;
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'Termos');
    fireEvent.press(screen.getByTestId('esya-yeni-ekle'));
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    expect(screen.getByLabelText('Yeni eşya yaz…').props.value).toBe('Termos');
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
    expect(screen.queryByText('Kaydedilemedi')).toBeNull();
    expect(screen.getByLabelText('Yeni eşya yaz…').props.value).toBe('');
  });

  it('#893 KK5: tablo sürüklenince klavye kapanır; klavye açıkken "Kaydedilemedi · Tekrar dene" bandı klavyenin üstünde', async () => {
    const dinleyiciler: Record<string, (e: KeyboardEvent) => void> = {};
    const casus = jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: (e: KeyboardEvent) => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
    mockDb.eklemeHatasi.esyalar = 1;
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    expect(screen.getByTestId('esya-tablosu').props.keyboardDismissMode).toBe('on-drag');
    expect(screen.getByTestId('esya-tablosu').props.keyboardShouldPersistTaps).toBe('handled');
    // Klavye açılır (iOS: keyboardWillShow), 300 pt; görünüm pencerenin altına kadar.
    const yukseklik = Dimensions.get('window').height;
    act(() => dinleyiciler.keyboardWillShow({ endCoordinates: { screenX: 0, screenY: yukseklik - 300, width: 390, height: 300 } } as KeyboardEvent));
    fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'Termos');
    fireEvent(screen.getByLabelText('Yeni eşya yaz…'), 'submitEditing');
    await waitFor(() => expect(screen.getByText('Kaydedilemedi')).toBeTruthy());
    const alt = () => StyleSheet.flatten(screen.getByTestId('canta-bant-yeri').props.style).bottom;
    expect(alt()).toBe(308);
    // Tablo da bant kadar kalkar (son satır bandın arkasında kalmaz).
    expect(StyleSheet.flatten(screen.getByTestId('esya-tablosu').props.contentContainerStyle).paddingBottom).toBe(308 + 72);
    expect(within(screen.getByTestId('canta-bant-yeri')).getByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
    // Klavye kapanınca bant yerine döner.
    act(() => dinleyiciler.keyboardWillHide({} as KeyboardEvent));
    expect(alt()).toBe(16);
    casus.mockRestore();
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
      mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' }];
      mockDb.eklemeHatasi.esyalar = 1;
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), 'Termos');
      fireEvent(screen.getByLabelText('Yeni eşya yaz…'), 'submitEditing');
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
    expect(screen.getByText('2')).toBeTruthy();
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

  it('KK7: Ortak sekmesi — ilerleme, Üstlenilmedi üstte ("Ben getiririm"), Üstlenilenler (yüz, ad, durum, "Çantama koydum")', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    expect(screen.getAllByText('1/3 ortak eşya çantada').length).toBeGreaterThan(0);
    expect(screen.getByText('ÜSTLENİLMEDİ')).toBeTruthy();
    expect(screen.getByText('ÜSTLENİLENLER')).toBeTruthy();
    expect(screen.getByText('1/2 çantada')).toBeTruthy();
    expect(screen.getByText('Çantasında')).toBeTruthy();
    expect(screen.getByText('Mert')).toBeTruthy();
    expect(screen.getByText('Sen')).toBeTruthy();
    // Başkasının maddesinde işaret düğmesi yok; kendi satırımda "Çantama koydum".
    expect(screen.getByRole('checkbox', { name: 'Çantama koydum · Çöp poşeti' }).props.accessibilityState).toEqual({ checked: false });
    fireEvent.press(screen.getByRole('button', { name: 'Ben getiririm · JBL hoparlör' }));
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o1')?.getiren_id).toBe('ben'));
    expect(mockDb.yazilan.find((y) => y.tur === 'update')?.veri).toEqual({ getiren_id: 'ben' });
    await waitFor(() => expect(screen.queryByText('ÜSTLENİLMEDİ')).toBeNull());
    expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy();
  });

  it('#869 KK9: Ortak liste sekmesinde "Ortak listeye ekle" Hızlı ekle\'yi açar; ortak listeye ekler (getiren boş, profilime kaydet kapalı)', async () => {
    mockDb.tablolar.esyalar = [{ id: 'e1', ad: 'Çadır', kategori: 'kamp_ekipmani', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' }];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye ekle' }));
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
    await waitFor(() => expect(screen.getByRole('button', { name: 'Powerbank, Sen' })).toBeTruthy());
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

  it('KK9: ortak listede uzun bas → "Başkasına ver" getireni değiştirir (bant kapanınca)', async () => {
    const { unmount } = render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent(screen.getByRole('button', { name: 'Çöp poşeti, Sen' }), 'longPress');
    fireEvent.press(screen.getByRole('radio', { name: 'Mert' }));
    fireEvent.press(screen.getByRole('button', { name: 'Ver' }));
    // Bant açıkken ekranda verilmiş görünür.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Çöp poşeti, Mert' })).toBeTruthy());
    expect(screen.getByText('Çöp poşeti → Mert getirecek')).toBeTruthy();
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.find((m) => m.id === 'o3')?.getiren_id).toBe('mert'));
    expect(mockDb.rpc.some((r) => r.ad === 'canta_baskasina_ver')).toBe(false);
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
    expect(screen.getByText('Çantasında')).toBeTruthy();
    expect(mockDb.yazilan.some((y) => y.tur === 'delete')).toBe(false);
    fireEvent.press(screen.getByLabelText('Sil · Çadır'));
    unmount();
    await waitFor(() => expect(mockDb.tablolar.canta_maddeleri.some((m) => m.id === 'o2')).toBe(false));
  });

  it('KK8: düzenlemede değişiklik yoksa istek atılmaz; KK9: ortak maddede bugünkü getiren verilecekler arasında yok', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (3)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (3)' }));
    fireEvent.press(screen.getByRole('button', { name: 'Çadır, Mert' }));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(screen.queryByText('Ortak eşya')).toBeNull());
    expect(mockDb.yazilan.some((y) => y.tur === 'update')).toBe(false);
    fireEvent(screen.getByRole('button', { name: 'Çadır, Mert' }), 'accessibilityAction', { nativeEvent: { actionName: 'longpress' } });
    expect(screen.getByText('Kime verilsin?')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Mert' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Ben' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Ayşe' })).toBeTruthy();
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
    expect(screen.getByRole('button', { name: 'Çöp poşeti, Sen' })).toBeTruthy();
  });

  it('KK4: kendi satırımda "Çantama koydum" (30 pt çerçeveli) → "Çantamda" hapı; ad üstü çizili', async () => {
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    const koydum = screen.getByRole('checkbox', { name: 'Çantama koydum · Çöp poşeti' });
    expect(koydum.props.style).toEqual(expect.objectContaining({ height: 30, borderRadius: 15, borderWidth: 1.5, paddingHorizontal: 10 }));
    fireEvent.press(koydum);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Çantamda · Çöp poşeti' })).toBeTruthy());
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
  it('KK2: ortak satırda verilecek kimse yoksa (iki kişilik gezi, getiren diğer üye) uzun basma yok, ipucu yalnız dokunma', async () => {
    mockDb.tablolar.members = UYELER.slice(0, 2);
    mockDb.tablolar.canta_maddeleri = [mockDb.tablolar.canta_maddeleri[0], madde({ id: 'o2', ad: 'Çadır', getiren_id: 'mert', created_at: '2026-11-30T10:00:02Z' })];
    render(sar(<SeyahatIdSaglayici id="t1"><CantaEkrani /></SeyahatIdSaglayici>));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Ortak liste (1)' })).toBeTruthy());
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (1)' }));
    const satir = screen.getByRole('button', { name: 'Çadır, Mert' });
    expect(satir.props.accessibilityHint).toBe('Kimin getireceğini seçmek için dokun');
    expect(satir.props.accessibilityActions).toBeUndefined();
    fireEvent(satir, 'longPress');
    expect(screen.queryByText('Kime verilsin?')).toBeNull();
  });
});

describe('#898 Profil › Çantam küçükler', () => {
  const MAYO = { id: 'e1', ad: 'Mayo', kategori: 'kiyafet', kategori_id: null, etiketler: ['deniz'], created_at: '2026-11-30T10:00:00Z' };

  it('KK3: gezi türü perdesi ekran okuyucuda "Kapat" (Vazgeç değil); seçim geri alınmaz', async () => {
    mockDb.tablolar.esyalar = [MAYO];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Gezi türü: Her gezi'));
    const perde = screen.getByTestId('gezi-turu-perde');
    expect(perde.props.accessibilityLabel).toBe('Kapat');
    expect(screen.queryByRole('button', { name: 'Vazgeç' })).toBeNull();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Kamp' }));
    fireEvent.press(perde);
    expect(screen.getByLabelText('Gezi türü: Kamp')).toBeTruthy();
  });

  it('KK5: "Bitti" ad varken ekler ve klavye açık kalır; kutu boşken klavyeyi kapatır; boş alana dokununca kapanır', async () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const kutu = () => screen.getByLabelText('Yeni eşya yaz…');
      expect(kutu().props.returnKeyType).toBe('done');
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      expect(kapat).not.toHaveBeenCalled();
      // Boş kutuda "Bitti" klavyeyi kapatır, bir şey yazmaz.
      const yazilan = mockDb.yazilan.length;
      fireEvent(kutu(), 'submitEditing');
      expect(kapat).toHaveBeenCalledTimes(1);
      expect(mockDb.yazilan).toHaveLength(yazilan);
      // Boş alan (tablonun başlık satırı, kutunun çevresi): kök dokunuşu alır, klavye kapanır.
      const kok = screen.getByTestId('esya-listem-kok');
      expect(kok.props.onStartShouldSetResponder()).toBe(true);
      fireEvent(kok, 'responderRelease');
      expect(kapat).toHaveBeenCalledTimes(2);
      // Liste de boşluğa dokunuşta klavyeyi kapatır (sürükleyince olduğu gibi); satırlar ve düğmeler dokunuşu önce alır.
      expect(screen.getByTestId('esya-tablosu').props.keyboardShouldPersistTaps).toBe('handled');
    } finally {
      kapat.mockRestore();
    }
  });

  it('KK5: "Bitti" listede olan adda klavyeyi kapatmaz, bir şey yazmaz', async () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const yazilan = mockDb.yazilan.length;
      fireEvent.changeText(screen.getByLabelText('Yeni eşya yaz…'), ' mayo ');
      fireEvent(screen.getByLabelText('Yeni eşya yaz…'), 'submitEditing');
      expect(kapat).not.toHaveBeenCalled();
      expect(mockDb.yazilan).toHaveLength(yazilan);
      // Mevcut geri bildirim: "Ekle" sönük.
      expect(screen.getByTestId('esya-yeni-ekle').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
      expect(screen.getByLabelText('Yeni eşya yaz…').props.value).toBe(' mayo ');
    } finally {
      kapat.mockRestore();
    }
  });

  it('KK5: istek sürerken "Bitti"yle yazılan ikinci ad sıraya alınır, istek bitince eklenir; klavye kapanmaz', async () => {
    const kapat = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const kutu = () => screen.getByLabelText('Yeni eşya yaz…');
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      // İstek sürüyor: ikinci ad yazılıp "Bitti".
      fireEvent.changeText(kutu(), 'Şemsiye');
      fireEvent(kutu(), 'submitEditing');
      expect(kapat).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
      const eklenen = mockDb.yazilan.filter((y) => y.tablo === 'esyalar' && y.tur === 'insert').map((y) => (y.veri as { ad: string }).ad);
      expect(eklenen).toEqual(['Termos', 'Şemsiye']);
      await waitFor(() => expect(kutu().props.value).toBe(''));
      expect(kapat).not.toHaveBeenCalled();
    } finally {
      kapat.mockRestore();
    }
  });

  it('KK5: istek sürerken kullanıcı klavyeyi kapattıysa yanıt gelince kutu yeniden odaklanmaz; kapatmadıysa odak geri verilir', async () => {
    // Test ortamında TextInput sahte bir sınıf; `focus` prototipte.
    const odak = jest.spyOn((TextInput as unknown as { prototype: { focus: () => void } }).prototype, 'focus');
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const kutu = () => screen.getByLabelText('Yeni eşya yaz…');
      // Kapatmadı: odak geri verilir. (Sahte `focus` testler arasında ortak; sayım farkla.)
      const ilk = odak.mock.calls.length;
      fireEvent.changeText(kutu(), 'Termos');
      fireEvent(kutu(), 'submitEditing');
      await waitFor(() => expect(screen.getByText('Tümü (2)')).toBeTruthy());
      await waitFor(() => expect(odak.mock.calls.length).toBe(ilk + 1));
      // İstek sürerken boş alana dokundu (kutu odağı kaybetti): yanıt gelince odak verilmez.
      fireEvent.changeText(kutu(), 'Şemsiye');
      fireEvent(kutu(), 'submitEditing');
      fireEvent(kutu(), 'blur');
      await waitFor(() => expect(screen.getByText('Tümü (3)')).toBeTruthy());
      await waitFor(() => expect(kutu().props.value).toBe(''));
      expect(odak.mock.calls.length).toBe(ilk + 1);
    } finally {
      odak.mockRestore();
    }
  });

  it('KK6: klavye açıkken tablonun alt boşluğu klavyenin örttüğü kadar artar', async () => {
    const dinleyiciler: Record<string, (e: KeyboardEvent) => void> = {};
    const casus = jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: (e: KeyboardEvent) => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    try {
      mockDb.tablolar.esyalar = [MAYO];
      render(sar(<EsyaListem />));
      await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
      const alt = () => StyleSheet.flatten(screen.getByTestId('esya-tablosu').props.contentContainerStyle).paddingBottom;
      const kapali = alt();
      expect(kapali).toBe(24);
      const yukseklik = Dimensions.get('window').height;
      act(() => dinleyiciler.keyboardWillShow({ endCoordinates: { screenX: 0, screenY: yukseklik - 300, width: 390, height: 300 } } as KeyboardEvent));
      expect(alt()).toBe(308);
      act(() => dinleyiciler.keyboardWillHide({} as KeyboardEvent));
      expect(alt()).toBe(kapali);
    } finally {
      casus.mockRestore();
    }
  });

  it('KK7: kategori menüsünde seçili kategori ekran okuyucuya "seçili"; diğerleri değil', async () => {
    mockDb.tablolar.esyalar = [MAYO];
    render(sar(<EsyaListem />));
    await waitFor(() => expect(screen.getByText('Tümü (1)')).toBeTruthy());
    // Menü satırı (seçici düğmesinin etiketi "Kategori: …"; satırın etiketi yok, metninden okunur).
    const satir = (ad: string) => screen.getAllByRole('button', { name: ad }).find((b) => b.props.accessibilityLabel === undefined)!;
    fireEvent.press(screen.getByLabelText('Kategori: Diğer'));
    expect(satir('Diğer').props.accessibilityState).toEqual({ selected: true });
    expect(satir('Elektronik').props.accessibilityState?.selected).toBeFalsy();
    fireEvent.press(screen.getByText('Elektronik'));
    fireEvent.press(screen.getByLabelText('Kategori: Elektronik'));
    expect(satir('Elektronik').props.accessibilityState).toEqual({ selected: true });
    expect(satir('Diğer').props.accessibilityState?.selected).toBeFalsy();
  });
});
