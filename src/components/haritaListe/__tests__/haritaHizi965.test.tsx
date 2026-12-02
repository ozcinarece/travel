// #965 (Ece testi, 2 Aralık: "Biraz yavaş çalışıyor bu ekranlar"): Yer ekle büyük harita, alt sayfa ve yer kartı — cihazsız
// vekil ölçüm. Gerçek `HaritaListe` + `HaritaCekirdegi` + `Harita.native` çizilir; yalnız yerel harita (react-native-maps)
// taklittir ve her işaretçi / harita çizimini sayar. Sayılanlar (KK1 ölçüm tablosunun vekili, KK3 şüphelileri):
// - harita kaydırma (bölge değişimi): işaretçi yeniden çizimi, alt sayfa / sekmeler / liste yeniden çizimi;
// - pine dokunuş: seçili görünüm ve kart aynı commit'te, kaç işaretçi yeniden çizildi;
// - kategori sekmesi değişimi: kalan pinlerin işaretçileri yeniden çizilmez;
// - alt sayfa yüksekliği değişimi: işaretçiler yeniden çizilmez.
// `OLCUM=1 npx jest haritaHizi965` sayıları tablo olarak yazar. Yer adları ve kimlikleri uydurmadır (Google verisi yok).
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Profiler, type ReactNode } from 'react';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { bolgeHesapla } from '@/components/harita/geo';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { v37ErisimMetni } from '@/features/yerler/haritaV37';
import { t } from '@/i18n';

/**
 * Vekil sayaçlar (her biri bir bileşenin çizim sayısı; mutlak değer değil, önce / sonra ve "olayda ek çizim yok" için):
 * - isaretci: react-native-maps `Marker` çizimi (Android'de yerel işaretçi güncellemesi + özel görünümün yeniden çizimi);
 * - harita: `MapView` çizimi (yalnız olayın haritaya ulaştığını göstermek için);
 * - sayfa: alt sayfa (`UcYukseklikliSayfa`, her çizimde `useHareketiAzalt` bir kez);
 * - sekmeler: kategori sekmeleri (`KategoriSekmeleri`);
 * - liste: alt sayfadaki liste (`V33Listesi`, her çizimde `useAnimatedScrollHandler` bir kez);
 * - satir: liste satırı (`YerSatiri24`, her çizimde `V18EkleDugmesi` bir kez);
 * - edge: Supabase Edge Function çağrısı.
 */
const mockSayac = { isaretci: 0, harita: 0, sayfa: 0, sekmeler: 0, liste: 0, satir: 0, edge: 0 };
type Olay = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type NativeP = {
  onRegionChangeComplete?: (b: Olay) => void;
  onRegionChangeStart?: (b: Olay, d?: { isGesture: boolean }) => void;
  onMarkerPress?: (e: { nativeEvent: { coordinate: { latitude: number; longitude: number } } }) => void;
  onMapReady?: () => void;
};
const mockNative: { son: NativeP } = { son: {} };
/** Sayaç artırma ve son harita prop'ları (taklit bileşenler dış değişkeni doğrudan değiştirmesin, react-hooks/immutability). */
function mockSay(k: keyof typeof mockSayac) {
  mockSayac[k] += 1;
}
function mockHaritaYaz(p: NativeP) {
  mockNative.son = p;
}

jest.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: async () => {
        mockSay('edge');
        return { data: null, error: null };
      },
    },
  },
}));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
jest.mock('@/components/harita/pinOnYukleme', () => ({ usePinGorselleri: () => true }));
// Yer kartının açık / kapalı sorgusu (Edge Function `places-full`): ölçümde sayılır, veri yok.
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useTamYer: () => {
    return { data: undefined, isError: false, isFetching: false };
  },
}));
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = (p: NativeP & { children?: unknown }) => {
    mockSay('harita');
    mockHaritaYaz(p);
    return <View>{p.children as never}</View>;
  };
  const Marker = (p: { children?: unknown; accessibilityLabel?: string }) => {
    mockSay('isaretci');
    return <View accessibilityLabel={p.accessibilityLabel}>{p.children as never}</View>;
  };
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});
// Alt sayfa (UcYukseklikliSayfa her çizimde bir kez çağırır), sekmeler, liste ve satır çizimleri.
jest.mock('@/ui/hareket', () => {
  const gercek = jest.requireActual<typeof import('@/ui/hareket')>('@/ui/hareket');
  return {
    ...gercek,
    useHareketiAzalt: () => {
      mockSay('sayfa');
      return false;
    },
  };
});
jest.mock('@/components/ortak/KategoriSekmeleri', () => {
  const gercek = jest.requireActual<typeof import('@/components/ortak/KategoriSekmeleri')>('@/components/ortak/KategoriSekmeleri');
  return {
    ...gercek,
    KategoriSekmeleri: (p: Parameters<typeof gercek.KategoriSekmeleri>[0]) => {
      mockSay('sekmeler');
      return <gercek.KategoriSekmeleri {...p} />;
    },
  };
});
jest.mock('react-native-reanimated', () => {
  const gercek = jest.requireActual<Record<string, unknown>>('react-native-reanimated/mock');
  return {
    ...gercek,
    useReducedMotion: () => false,
    useAnimatedScrollHandler: (...a: unknown[]) => {
      mockSay('liste');
      return (gercek.useAnimatedScrollHandler as (...x: unknown[]) => unknown)(...a);
    },
  };
});
jest.mock('@/components/kesfet/YerEkleSatiri', () => {
  const gercek = jest.requireActual<typeof import('@/components/kesfet/YerEkleSatiri')>('@/components/kesfet/YerEkleSatiri');
  return {
    ...gercek,
    V18EkleDugmesi: (p: Parameters<typeof gercek.V18EkleDugmesi>[0]) => {
      mockSay('satir');
      return <gercek.V18EkleDugmesi {...p} />;
    },
  };
});

const MERKEZ = { lat: 40.735, lng: 31.607 };
const KATEGORILER: IlKategori[] = ['carsi', 'doga', 'yemek'];
/** 30 yer, ~2,5 km içinde, üç kategori (orta seviye: numarasız kategori pinleri, #964). */
const YERLER: HaritaListeYeri[] = Array.from({ length: 30 }, (_, i) => {
  const kategori = KATEGORILER[i % 3];
  return {
    place_id: `p${i + 1}`,
    ad: `Yer ${i + 1}`,
    no: i + 1,
    lat: MERKEZ.lat + ((i % 6) - 2.5) * 0.004,
    lng: MERKEZ.lng + (Math.floor(i / 6) - 2) * 0.005,
    ilce: 'Merkez',
    kategori,
    kategoriAdi: kategori,
  };
});
/** ~15 km'lik görünüm: orta seviye (yakın değil, uzak değil). */
const ILK_BOLGE = bolgeHesapla(MERKEZ, 0.12, 0.12);

const commitler = { n: 0, ms: 0 };
const sifirla = () => {
  for (const k of Object.keys(mockSayac) as (keyof typeof mockSayac)[]) mockSayac[k] = 0;
  commitler.n = 0;
  commitler.ms = 0;
};
const olcum = (id: string, _faz: string, ms: number) => {
  if (id !== 'hl') return;
  commitler.n += 1;
  commitler.ms += ms;
};

type EkleDurumu = NonNullable<Parameters<typeof HaritaListe>[0]['ekleDurumu']>;
function Sarmal({ kategori, listede = LISTEDE, ekleDurumu, children }: { kategori: IlSekmesi; listede?: (id: string) => boolean; ekleDurumu?: EkleDurumu; children?: ReactNode }) {
  return (
    <Profiler id="hl" onRender={olcum}>
      <HaritaListe
        testID="kap"
        yerler={YERLER}
        kategoriler={KATEGORILER}
        ipucuAnahtari="test965"
        kategori={kategori}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={MERKEZ}
        merkez={MERKEZ}
        ilkMerkez={MERKEZ}
        ilkZoom={13}
        ilkBolge={ILK_BOLGE}
        tz="Europe/Istanbul"
        listede={listede}
        ekleDurumu={ekleDurumu}
        listeHazir
        onDegistir={ON_DEGISTIR}
        onAc={ON_AC}
      />
      {children}
    </Profiler>
  );
}
const LISTEDE = () => false;
const ON_DEGISTIR = () => undefined;
const ON_AC = () => undefined;

function kur() {
  sifirla();
  const r = render(<Sarmal kategori={null} />);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
    mockNative.son.onMapReady?.();
  });
  // İşaretçilerin bitmap izlemesi (350 ms) ve kartın odak zamanlayıcısı biter.
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  const acilis = { ...mockSayac, commit: commitler.n, ms: Math.round(commitler.ms * 10) / 10 };
  sifirla();
  return { r, acilis };
}

/** Bir kaydırma adımı: ~1 km (390 pt ekranda ~39 pt, `KAYDIRMA_ESIGI_PX` üstü); zoom aynı. */
const ADIM = 0.012;
/**
 * `n` kaydırma: merkez bir doğuya bir geri (pinler görünen alanda kalır), zoom aynı (Google `onRegionChangeComplete`).
 * `elle`: parmak hareketi (`onRegionChangeStart` isGesture) — "Bu alanda" seçilir.
 */
function kaydir(n: number, elle = false) {
  for (let i = 1; i <= n; i += 1) {
    const lng = MERKEZ.lng + (i % 2) * ADIM;
    const onceki = MERKEZ.lng + ((i + 1) % 2) * ADIM;
    const b = { latitude: MERKEZ.lat, longitude: lng, latitudeDelta: 0.12, longitudeDelta: 0.12 };
    act(() => {
      if (elle) mockNative.son.onRegionChangeStart?.({ ...b, longitude: onceki }, { isGesture: true });
      mockNative.son.onRegionChangeComplete?.(b);
    });
  }
}

const tablo: Record<string, Record<string, number>> = {};
/** Sayaçlar + commit sayısı + React Profiler'ın çizim süresi (ms, jest ortamı; yalnız göreli karşılaştırma için). */
const kaydet = (ad: string) => {
  tablo[ad] = { ...mockSayac, commit: commitler.n, ms: Math.round(commitler.ms * 10) / 10 };
};

beforeEach(() => {
  jest.useFakeTimers();
  // Haritanın geliştirme tanı satırları (__DEV__) ölçüm çıktısını boğmasın.
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(() => {
  if (process.env.OLCUM) process.stdout.write(`#965 vekil ölçüm\n${JSON.stringify(tablo, null, 1)}\n`);
});

describe('#965 Yer ekle haritası: vekil ölçüm', () => {
  it('açılış: her pin bir kez kurulur, bitmap izlemesi zamanlayıcıyla kapanır (işaretçi başına en çok 2 çizim)', () => {
    const { acilis } = kur();
    tablo['açılış'] = acilis;
    expect(screen.getAllByTestId('kategori-daire').length).toBe(YERLER.length);
    // Kurulum + izleme kapanışı (tracksViewChanges true → false): pin başına 2 çizim.
    expect(acilis.isaretci).toBeLessThanOrEqual(YERLER.length * 2);
  });

  it('KK3: harita kaydırmada (10 bölge olayı) işaretçiler, alt sayfa, sekmeler ve liste yeniden çizilmez; Edge Function çağrısı yok', () => {
    kur();
    kaydir(10);
    kaydet('kaydırma ×10');
    // Bölge olayları haritaya ulaştı (harita kendi bölgesini tutar ve yeniden çizilir).
    expect(mockSayac.harita).toBeGreaterThan(0);
    expect(mockSayac.isaretci).toBe(0);
    expect(mockSayac.sayfa).toBe(0);
    expect(mockSayac.sekmeler).toBe(0);
    expect(mockSayac.liste).toBe(0);
    expect(mockSayac.satir).toBe(0);
    expect(mockSayac.edge).toBe(0);
  });

  it('KK3: elle gezinmede ("Bu alanda") görünen alan aynı yerleri gösterdikçe liste ve işaretçiler yeniden çizilmez', () => {
    kur();
    kaydir(1, true);
    sifirla();
    kaydir(10, true);
    kaydet('elle kaydırma ×10');
    expect(screen.getByTestId('bolge-alan')).toBeTruthy();
    expect(mockSayac.isaretci).toBe(0);
    expect(mockSayac.sayfa).toBe(0);
    expect(mockSayac.liste).toBe(0);
    expect(mockSayac.satir).toBe(0);
    expect(mockSayac.edge).toBe(0);
  });

  it('KK2: pine dokunuş — seçili görünüm ve kart aynı commit\'te; yalnız seçilen pinin işaretçisi yeniden kurulur', () => {
    kur();
    const y = YERLER[7];
    act(() => mockNative.son.onMarkerPress?.({ nativeEvent: { coordinate: { latitude: y.lat!, longitude: y.lng! } } }));
    const dokunus = { ...mockSayac, commit: commitler.n, ms: Math.round(commitler.ms * 10) / 10 };
    // Seçili görünüm (Lacivert hap) ve kart (ad) aynı act içinde çizildi.
    expect(screen.getByTestId('pin-secili')).toBeTruthy();
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent(y.ad);
    tablo['pine dokunuş'] = dokunus;
    expect(dokunus.isaretci).toBeLessThanOrEqual(2);
    // Listede yalnız seçilen satırın vurgusu değişir (kart kapanınca da aynı satır vurgulu, #908 KK3).
    expect(dokunus.satir).toBeLessThanOrEqual(1);
  });

  it('KK2: kategori sekmesi değişimi — kalan pinlerin işaretçileri yeniden çizilmez', () => {
    const { r } = kur();
    r.rerender(<Sarmal kategori="carsi" />);
    kaydet('sekme: Hepsi → Çarşı');
    expect(screen.getAllByTestId('kategori-daire').length).toBe(10);
    expect(mockSayac.isaretci).toBe(0);
    sifirla();
    r.rerender(<Sarmal kategori={null} />);
    kaydet('sekme: Çarşı → Hepsi');
    expect(screen.getAllByTestId('kategori-daire').length).toBe(30);
    // Yalnız geri gelen 20 pin kurulur.
    expect(mockSayac.isaretci).toBeLessThanOrEqual(20);
  });

  it('KK2: alt sayfa yüksekliği değişimi (başlığa dokunuş) — işaretçiler yeniden çizilmez', () => {
    kur();
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    kaydet('sayfa yüksekliği');
    expect(screen.getByTestId('v33-tutamak').props.accessibilityValue).toMatchObject({ text: t('kesfet.v33.hal.yarim') });
    expect(mockSayac.isaretci).toBe(0);
  });
});

// #965 inceleme: memo'nun ters riski — bayat görünüm. Liste / ekleme durumu değişince kart ve pin yine güncellenir.
describe('#965 memo bayat durum bırakmaz', () => {
  const y = YERLER[7];
  const dokun = () => act(() => mockNative.son.onMarkerPress?.({ nativeEvent: { coordinate: { latitude: y.lat!, longitude: y.lng! } } }));
  const ekleDugmesi = () => screen.getByTestId('v33-kart-ekle');

  it('kart açıkken liste ve ekleme durumu değişince kart "Eklendi" ve meşgul hali gösterir', () => {
    const { r } = kur();
    dokun();
    expect(ekleDugmesi()).toHaveTextContent(t('kesfet.v33.ekle'));
    expect(ekleDugmesi().props.accessibilityState).toMatchObject({ selected: false, busy: false });
    // Ekleme sürüyor: meşgul.
    r.rerender(<Sarmal kategori={null} ekleDurumu={(id) => ({ mesgul: id === y.place_id })} />);
    expect(ekleDugmesi().props.accessibilityState).toMatchObject({ busy: true });
    // Kayıt geldi: listede, meşgul değil → "✓ Eklendi".
    const listede = (id: string) => id === y.place_id;
    r.rerender(<Sarmal kategori={null} listede={listede} ekleDurumu={() => ({ mesgul: false })} />);
    expect(ekleDugmesi()).toHaveTextContent(t('kesfet.v33.eklendi'));
    expect(ekleDugmesi().props.accessibilityState).toMatchObject({ selected: true, busy: false });
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent(y.ad);
  });

  it('Harita.native: yer listeye girince memo\'lu işaretçi turuncu tikli (eklendi) görünüme döner; diğerleri aynı', () => {
    const { r } = kur();
    expect(screen.queryAllByTestId('kategori-daire-tik')).toHaveLength(0);
    r.rerender(<Sarmal kategori={null} listede={(id) => id === y.place_id} />);
    expect(screen.getAllByTestId('kategori-daire-tik')).toHaveLength(1);
    expect(screen.getAllByTestId('kategori-daire')).toHaveLength(YERLER.length - 1);
    // Eklendi pini ekran okuyucuda da listede diye okunur (eski etiket kalmaz).
    expect(screen.getByLabelText(v37ErisimMetni(y.ad, true))).toBeTruthy();
  });

  it('pine dokununca işaretçinin ekran okuyucu etiketi ", seçili" ile biter; kart kapanınca kalkar', () => {
    kur();
    const secili = new RegExp(`^${y.ad}.*, ${t('harita.secili')}$`);
    expect(screen.queryByLabelText(secili)).toBeNull();
    dokun();
    expect(screen.getByLabelText(secili)).toBeTruthy();
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.queryByLabelText(secili)).toBeNull();
  });
});
