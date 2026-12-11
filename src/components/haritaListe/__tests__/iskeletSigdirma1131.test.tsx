// #1131 (#1126 · #1128 incelemelerinin küçükleri; görsel yok): KK1 çevrimiçine dönüş penceresinde açılan kartta `tam-yer` sürüyorsa
// fotoğraf yeri iskeletle (233) açılır; KK2 çevrimiçiyken tek ağ hatası `cevrimdisi` yapınca açık iskelet yeniden deneme sürerken
// kalır; KK3 liste dışı pine dokunuşun sığdırması, kartın ölçüsü tahminden büyük gelirse bir kez yinelenir. Gerçek `HaritaListe`
// ve `baglanti.ts`; harita taklit. Yer adları ve konumlar uydurmadır (Google verisi yok).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { donusPenceresiniSifirla } from '@/components/haritaListe/donusPenceresi';
import { kartTahmini } from '@/components/haritaListe/UcYukseklikliSayfa';
import { t } from '@/i18n';
import { baglantiyiIzle, baglantiyiSifirla, cevrimdisiMi } from '@/lib/baglanti';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown; isError?: boolean; fetchStatus?: string; failureCount?: number };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { altBosluk?: number; onPinBas?: (id: string) => void; onElle?: () => void; sigdir?: { noktalar: { lat: number; lng: number }[] } };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const TZ = 'Europe/Istanbul';
const MERKEZ = { lat: 40.735, lng: 31.607 };
const yer = (no: number, ad: string, lat: number, lng: number, ilce: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa', neden: 'Uydurma bir neden cümlesi.' }) as HaritaListeYeri;
// Merkez'de 6 (p1–p6), Mudurnu'da 6 (p7–p12) yer: iki bölge.
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
];

function kur(istemci: QueryClient) {
  const r = render(
    <QueryClientProvider client={istemci}>
      <HaritaListe
        testID="kap"
        yerler={YERLER}
        kategoriler={null}
        ipucuAnahtari="test1131"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={null}
        merkez={MERKEZ}
        ilkMerkez={MERKEZ}
        ilkZoom={9}
        tz={TZ}
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
      />
    </QueryClientProvider>,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}
const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));
const olc = (h: number) =>
  act(() => {
    screen.getByTestId('v33-kart').props.onLayout({ nativeEvent: { layout: { width: 390, height: h, x: 0, y: 0 } } });
  });
const iskelet = () => screen.queryByTestId('v39-kart-foto-iskelet');
const agHatasi = () => Promise.reject(new TypeError('Network request failed'));

let istemci: QueryClient;
let birak: () => void;
beforeEach(() => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Uygulamadaki gibi: bağlantı sorgu sonuçlarından (`onlineManager` bağlı değil). Dönüş süresi uzun: pencere testte açık kalır.
  birak = baglantiyiIzle(istemci, { donusMs: 60_000 });
  mockTamYer.mockImplementation(() => ({ data: undefined, isError: false, fetchStatus: 'fetching', failureCount: 0 }));
});
afterEach(() => {
  birak();
  act(() => {
    baglantiyiSifirla();
    donusPenceresiniSifirla();
  });
  istemci.clear();
});

describe('#1131 KK1: çevrimiçine dönüş penceresinde açılan kart', () => {
  it('`tam-yer` sürüyorsa fotoğraf yeri iskeletle açılır (233), kart sonradan 32 pt büyümez; gerçek çevrimdışında yine 201', async () => {
    await act(() => istemci.prefetchQuery({ queryKey: ['profil'], queryFn: agHatasi }));
    expect(cevrimdisiMi()).toBe(true);
    kur(istemci);
    // Gerçek çevrimdışı (#1077 KK2 aynen): fotoğrafsız tahmin, gri kutu yok.
    pinBas('o:p1');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: false, neden: true }));
    expect(iskelet()).toBeNull();
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));

    // Ağdan ilk başarı: dönüş penceresi açıldı (şerit hâlâ çevrimdışı; 2. başarı ya da 3 sn beklenir).
    await act(() => istemci.fetchQuery({ queryKey: ['profil', 'yokla'], queryFn: () => Promise.resolve({ id: 'u' }) }));
    expect(cevrimdisiMi()).toBe(true);
    pinBas('o:p1');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: true }));
    expect(mockHarita.son.altBosluk).toBe(233);
    expect(iskelet()).toBeTruthy();
  });
});

describe('#1131 KK2: çevrimiçiyken tek ağ hatası iskeleti ilk denemede kapatmaz', () => {
  it('kart çevrimiçi açıldı (iskelet), ilk deneme ağ hatasıyla düştü → çevrimdışı; yeniden deneme sürerken iskelet kalır', async () => {
    kur(istemci);
    pinBas('o:p1');
    expect(iskelet()).toBeTruthy();
    // `tam-yer`in ilk denemesi düştü: `baglanti.ts` çevrimdışı der; sorgu yeniden deniyor (`failureCount` 1, `fetching`).
    mockTamYer.mockImplementation(() => ({ data: undefined, isError: false, fetchStatus: 'fetching', failureCount: 1 }));
    await act(() => istemci.prefetchQuery({ queryKey: ['tam-yer', 'p1', TZ], queryFn: agHatasi }));
    expect(cevrimdisiMi()).toBe(true);
    expect(iskelet()).toBeTruthy();
  });
});

describe('#1131 KK3: liste dışı pine dokunuşun sığdırması kartın ölçüsüyle bir kez yinelenir', () => {
  const bolgeSec = () => fireEvent.press(screen.getByText(t('kesfet.v24.bolge', { ad: 'Mudurnu', n: 6 })));

  it('ölçü tahminden büyükse kadraj aynı noktalarla bir kez yeniden istenir; sonraki ölçüler kadrajı değiştirmez', () => {
    kur(istemci);
    bolgeSec();
    pinBas('o:p1');
    const ilk = mockHarita.son.sigdir;
    expect(ilk?.noktalar).toHaveLength(12);
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: true }));
    olc(kartTahmini({ foto: true, neden: true }) + 24);
    const ikinci = mockHarita.son.sigdir;
    expect(ikinci).not.toBe(ilk);
    expect(ikinci).toEqual(ilk);
    olc(kartTahmini({ foto: true, neden: true }) + 40);
    expect(mockHarita.son.sigdir).toBe(ikinci);
  });

  it('ölçü tahminden büyük değilse yeniden sığdırma yok', () => {
    kur(istemci);
    bolgeSec();
    pinBas('o:p1');
    const ilk = mockHarita.son.sigdir;
    olc(kartTahmini({ foto: true, neden: true }) - 10);
    expect(mockHarita.son.sigdir).toBe(ilk);
  });

  it('kullanıcı haritayı elle oynatınca bekleyen sığdırma silinir; kart sonra büyüse de kadraj zıplamaz', () => {
    kur(istemci);
    bolgeSec();
    pinBas('o:p1');
    const ilk = mockHarita.son.sigdir;
    act(() => mockHarita.son.onElle?.());
    olc(kartTahmini({ foto: true, neden: true }) + 24);
    expect(mockHarita.son.sigdir).toBe(ilk);
  });
});
