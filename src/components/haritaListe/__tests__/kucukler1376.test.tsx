// #1376 (#1368 · #1371 · #1372 küçükleri; görsel yok): KK5 web'in görünmez canlı bölgesi art arda iki "Açılıyor"da ve
// "{ad} eklenemedi."de metni yeniden okutur (önce boşaltılır, sonra yazılır); KK6 kart başka yere geçince önceki kartın bekleyen
// sığdırması silinir. Gerçek `HaritaListe`; harita taklit. Yer adları ve konumlar uydurmadır (Google verisi yok).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { kartTahmini } from '@/components/haritaListe/UcYukseklikliSayfa';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useTamYer: () => ({ data: undefined, isError: false, fetchStatus: 'fetching', failureCount: 0 }),
}));
type HaritaP = { onPinBas?: (id: string) => void; onYerBas?: (id: string, d?: { ad: string | null; konum: { lat: number; lng: number } | null }) => void; sigdir?: unknown };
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
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
];
type Ek = Partial<Parameters<typeof HaritaListe>[0]>;

const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
afterEach(() => {
  jest.restoreAllMocks();
  istemci.clear();
});

function ogeler(ek: Ek) {
  return (
    <QueryClientProvider client={istemci}>
      <HaritaListe
        testID="kap"
        yerler={YERLER}
        kategoriler={null}
        ipucuAnahtari="test1376"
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
        {...ek}
      />
    </QueryClientProvider>
  );
}
function kur(ek: Ek = {}) {
  const r = render(ogeler(ek));
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, yeniden: (y: Ek) => r.rerender(ogeler(y)) };
}

describe('#1376 KK5: web\'de görünmez canlı bölge', () => {
  const bolge = () => screen.getByTestId('harita-liste-duyuru');
  const metin = () => {
    const c = bolge().props.children as unknown;
    return Array.isArray(c) ? c.join('') : String(c ?? '');
  };

  it('art arda iki "Açılıyor" (başka satır): bölge önce boşalır, sonra yeniden yazılır', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const aciliyor = t('kesfet.v24.satirAciliyor');
    const r = kur({ duyuru: aciliyor, duyuruOlayi: 'p1' });
    await waitFor(() => expect(metin()).toBe(aciliyor));
    r.yeniden({ duyuru: aciliyor, duyuruOlayi: 'p2' });
    expect(metin()).toBe('');
    await waitFor(() => expect(metin()).toBe(aciliyor));
    // Duyuru kalkınca bölge boşalır (#1360 KK3 davranışı).
    r.yeniden({ duyuru: null, duyuruOlayi: null });
    expect(metin()).toBe('');
  });

  it('"{ad} eklenemedi." yerin adıyla bölgede okunur; aynı hata yeniden gelince yine boşaltılıp yazılır', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const hatali = (hata: string | null) => ({ ekleDurumu: (id: string) => ({ mesgul: false, hata: id === 'p1' ? hata : null }) });
    const r = kur(hatali(t('kesfet.v24.satirBaglanti')));
    const duyuru = t('kesfet.v24.satirEklenemediDuyuru', { ad: 'Merkez 1' });
    expect(duyuru).toBe('Merkez 1 eklenemedi.');
    await waitFor(() => expect(metin()).toBe(duyuru));
    // Tekrar dene: hata kalkar, yeniden düşer.
    r.yeniden(hatali(null));
    r.yeniden(hatali(t('kesfet.v24.satirBaglanti')));
    expect(metin()).toBe('');
    await waitFor(() => expect(metin()).toBe(duyuru));
  });
});

describe('#1385 KK3: hatalı satır yeniden kurulunca web\'de yeniden okunmaz', () => {
  const metin = () => {
    const c = screen.getByTestId('harita-liste-duyuru').props.children as unknown;
    return Array.isArray(c) ? c.join('') : String(c ?? '');
  };

  it('satır listeden çıkıp (başka bölge) geri gelince "{ad} eklenemedi." yeniden yazılmaz; hata kalkınca bölgeden silinir', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const hatali = (hata: string | null) => ({ ekleDurumu: (id: string) => ({ mesgul: false, hata: id === 'p1' ? hata : null }) });
    const r = kur(hatali(t('kesfet.v24.satirBaglanti')));
    const duyuru = t('kesfet.v24.satirEklenemediDuyuru', { ad: 'Merkez 1' });
    await waitFor(() => expect(metin()).toBe(duyuru));
    // Sanallaştırmadaki gibi satır sökülür ve yeniden kurulur: önce başka bölge (Merkez 1 listeden çıkar), sonra Tüm Bolu.
    fireEvent.press(screen.getByTestId('bolge-bolge:p7'));
    expect(screen.queryByTestId('satir-p1')).toBeNull();
    fireEvent.press(screen.getByTestId('bolge-tum'));
    expect(screen.getByTestId('satir-p1')).toBeTruthy();
    // Bölge boşaltılıp yeniden yazılmaz (yeniden okunmaz).
    expect(metin()).toBe(duyuru);
    await act(() => new Promise((son) => setTimeout(son, 150)));
    expect(metin()).toBe(duyuru);
    // Aynı hata sürerken ekran yeni bir `ekleDurumu` verir (başka satır meşgul ya da yeniden çizim): yine yeniden okunmaz.
    r.yeniden({ ekleDurumu: (id: string) => ({ mesgul: id === 'p2', hata: id === 'p1' ? t('kesfet.v24.satirBaglanti') : null }) });
    expect(metin()).toBe(duyuru);
    await act(() => new Promise((son) => setTimeout(son, 150)));
    expect(metin()).toBe(duyuru);
    // Hata kalkınca metin bölgeden silinir.
    r.yeniden(hatali(null));
    expect(metin()).toBe('');
  });
});

describe('#1398 KK3: satır gövdesi dokunuşu en son `onSatirBas`\'a gider', () => {
  it('ikinci render\'da geri çağırma değişince satıra dokunuş yeni fonksiyonu çağırır, eskisini çağırmaz', () => {
    const ilk = jest.fn();
    const ikinci = jest.fn();
    const r = kur({ onSatirBas: ilk });
    // `satirBas` sabit (memo'lu satırlar yeniden çizilmez); yeni prop yalnız ref güncellemesiyle ulaşır (HaritaListe #1385 KK2).
    r.yeniden({ onSatirBas: ikinci });
    fireEvent.press(screen.getByTestId('satir-p1'));
    expect(ikinci).toHaveBeenCalledTimes(1);
    expect((ikinci.mock.calls[0][0] as HaritaListeYeri).place_id).toBe('p1');
    expect(ilk).not.toHaveBeenCalled();
  });
});

describe('#1376 KK6: kart başka yere geçince bekleyen sığdırma silinir', () => {
  const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));
  const olc = (h: number) =>
    act(() => {
      screen.getByTestId('v33-kart').props.onLayout({ nativeEvent: { layout: { width: 390, height: h, x: 0, y: 0 } } });
    });
  const bolgeSec = () => fireEvent.press(screen.getByText(t('kesfet.v24.bolge', { ad: 'Mudurnu', n: 6 })));
  const BUYUK = kartTahmini({ foto: true, neden: true }) + 40;

  it('liste dışı pinin kartı açıkken Google yerine geçilince yeni kartın ölçüsü eski kadrajı yeniden istemez', () => {
    kur({ haritadan: { onEkle: () => undefined, onCikar: () => undefined, onAc: () => undefined } });
    bolgeSec();
    pinBas('o:p1');
    const ilk = mockHarita.son.sigdir;
    expect(ilk).toBeTruthy();
    act(() => mockHarita.son.onYerBas?.('test-google-1', { ad: 'Uydurma Kafe', konum: { lat: 40.5, lng: 31.3 } }));
    olc(BUYUK);
    expect(mockHarita.son.sigdir).toBe(ilk);
  });
});
