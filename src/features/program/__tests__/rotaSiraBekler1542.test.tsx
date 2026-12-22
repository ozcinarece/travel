// #1542 (Ürün kararı A): otomatik sıralı günün rota isteği sıra kararını bekler. Yeniden üretim: 3 durak, otel yok, araba bacağı
// ortada. Eskiden gün açılınca route-matrix ile eski sırayla route-legs birlikte gidiyor, matris sırayı değiştirince sıra yazılıyor
// ve hedef sırayla ikinci route-legs gidiyordu (ilk cevap boşa; süreler bir görünüp yeniden "hesaplanıyor…" oluyordu).
// KK1: matris gelene kadar route-legs yok; sonra tek route-legs, hedef sırayla. KK2: süreler bir kez gelir, geri "hesaplanıyor…"a
// dönmez. KK3: sıra değişmeyen gün — tek matris, tek rota. Matris ya da RPC düşerse rota mevcut sırayla yine istenir (takılmaz).
// Düzen siraYazimiEkran1206.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import { t } from '@/i18n';
import { nedenBuGunTemizle } from '@/features/plan/nedenBuGun';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahte, sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

type Sira = { id: string; order_key: string }[];
type Bekleyen = { coz: (v: { data: unknown; error: unknown }) => void };
/**
 * Ağ: her route-matrix / route-legs / durak_sirasi_yaz çağrısı kaydedilir ve test cevaplayana kadar bekler (sıra testte belirlenir).
 * route-legs çağrısının bacak anahtarları (`from>to`) da yazılır.
 */
const mockAg: { matris: Bekleyen[]; rota: (Bekleyen & { bacaklar: string[] })[]; sira: (Bekleyen & { sira: Sira })[] } = { matris: [], rota: [], sira: [] };
jest.mock('@/lib/supabase', () => {
  const asil = jest.requireActual<typeof import('@/testYardim/sahteSupabase')>('@/testYardim/sahteSupabase');
  return {
    ...asil,
    supabase: {
      ...asil.supabase,
      rpc: (ad: string, args: { p_sira?: Sira; p_place_ids?: string[] }) => {
        if (ad !== 'durak_sirasi_yaz') return asil.supabase.rpc(ad, args);
        return new Promise((coz) => mockAg.sira.push({ coz, sira: args.p_sira! }));
      },
      functions: {
        invoke: (ad: string, secenek: { body: { bacaklar?: { from: { key: string }; to: { key: string } }[] } }) => {
          asil.sahte.invoke.push(ad);
          if (ad === 'route-matrix') return new Promise((coz) => mockAg.matris.push({ coz }));
          if (ad === 'route-legs') return new Promise((coz) => mockAg.rota.push({ coz, bacaklar: (secenek.body.bacaklar ?? []).map((b) => `${b.from.key}>${b.to.key}`) }));
          return asil.supabase.functions.invoke(ad);
        },
      },
    },
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({
  useKonum: () => ({ konum: null, izin: 'verildi', iste: () => undefined, ayarlariAc: () => undefined }),
  yakinDurakId: () => null,
}));
let mockParametreler: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
}));

const IST = 'Europe/Istanbul';
const A = 'ChIJ-A';
const B = 'ChIJ-B';
const C = 'ChIJ-C';
const mekan = (id: string, place_id: string, lat: number) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type: 'museum',
  lat,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: '2026-10-01T00:00:00Z',
});
const durak = (id: string, place_ref: string, order_key: string) => ({
  id,
  trip_id: 't1',
  day_id: 'g1',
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

/**
 * Gelecekte 2 günlük gezi; 1. gün elle sıralanmamış, otel yok. A ile B yakın (5 dk yürüyüş), C uzakta (A ve B'den 50 dk'dan
 * fazla yürüyüş → araba). `degisir`: sıra A → C → B (gerçek yürüyüşle en kısa A → B → C; yazım gerekir, araba bacağı ortada).
 * Değilse sıra zaten A → B → C.
 */
function fikstur(degisir: boolean): Tablolar {
  const bas = tarihEkle(yerelTarih(new Date(), IST), 10);
  return {
    trips: [
      {
        id: 't1',
        name: 'Gezi',
        city_label: 'Şehir',
        country_code: 'TR',
        lat: 39.7767,
        lng: 30.5206,
        tz: IST,
        start_date: bas,
        end_date: tarihEkle(bas, 1),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(bas, i - 1), start_time: '09:00:00', end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [mekan('mA', A, 39.77), mekan('mB', B, 39.772), mekan('mC', C, 39.8)],
    stops: degisir ? [durak('dA', 'mA', 'a0'), durak('dC', 'mC', 'a1'), durak('dB', 'mB', 'a2')] : [durak('dA', 'mA', 'a0'), durak('dB', 'mB', 'a1'), durak('dC', 'mC', 'a2')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
  };
}

/** #1557 KK4: 1. günün başlangıç oteli (bitiş yok). Anahtarı `konaklamaAnahtari`; A'ya 3 dk, B'ye 7 dk, C'ye 53 dk yürüyüş. */
const H = 'stay:h1';
const otelli = (f: Tablolar): Tablolar => ({
  ...f,
  stays: [{ id: 'h1', trip_id: 't1', place_id: 'ChIJ-H', lat: 39.769, lng: 30.52, label: null, takma_ad: null }],
  days: (f.days as { index: number }[]).map((g) => (g.index === 1 ? { ...g, start_stay_id: 'h1' } : g)),
});
/** Gerçek yürüyüş (sn): A–B 5 dk, A–C 55 dk, B–C 50 dk; otel (H) A'ya 3, B'ye 7, C'ye 53 dk. */
const YURUYUS: Record<string, number> = {
  [`${A}|${B}`]: 300,
  [`${A}|${C}`]: 3300,
  [`${B}|${C}`]: 3000,
  [`${H}|${A}`]: 180,
  [`${H}|${B}`]: 420,
  [`${H}|${C}`]: 3180,
};
const yuruSn = (a: string, b: string) => YURUYUS[`${a}|${b}`] ?? YURUYUS[`${b}|${a}`];
const matrisCevabi = () => {
  const bacaklar = [];
  for (const a of [H, A, B, C]) for (const b of [H, A, B, C]) if (a !== b) bacaklar.push({ from_key: a, to_key: b, seconds: yuruSn(a, b), meters: yuruSn(a, b) });
  return { data: { bacaklar }, error: null };
};
/** route-legs cevabı: 40 dk üstü bacak DRIVE (araba 10 dk). */
const rotaCevabi = (bacaklar: string[]) => ({
  data: {
    bacaklar: bacaklar.map((k) => {
      const [from_key, to_key] = k.split('>');
      const sn = yuruSn(from_key, to_key);
      const araba = sn > 2400;
      return { from_key, to_key, seconds: sn, meters: sn, mode: araba ? 'DRIVE' : 'WALK', polyline: 'x', drive_seconds: araba ? 600 : null, drive_meters: araba ? 6000 : null };
    }),
  },
  error: null,
});

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  nedenBuGunTemizle();
  mockAg.matris = [];
  mockAg.rota = [];
  mockAg.sira = [];
  // Bugün olmayan günün düzenleme görünümü: gün haritası + yarı açık sıra listesi (#1060, #1089).
  mockParametreler = { gun: '1', duzenle: '1' };
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
});

function ciz() {
  // gcTime sonsuz: süpürme zamanlayıcısı jest'i açık tutmasın.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
/** Alt sayfa (sıra listesi) ekran yüksekliği ölçülünce çizilir. */
function olc(r: ReturnType<typeof ciz>) {
  const ekran = r.UNSAFE_getByType(HaritaEkrani).findAll((x) => typeof x.type === 'string' && !!x.props.onLayout)[0];
  fireEvent(ekran, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
}
const bekle = () => act(async () => new Promise<void>((r) => setTimeout(r, 0)));
const birkacTur = async () => {
  for (let i = 0; i < 5; i++) await bekle();
};
const sayi = (ad: string) => sahte.invoke.filter((x) => x === ad).length;
const hesaplaniyor = (r: ReturnType<typeof ciz>) => r.queryAllByText(new RegExp(t('program.liste.hesaplaniyor'))).length > 0;
const siraAnahtarlari = () => (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => `${d.id}:${d.order_key}`);
/** Sahte `stops`a yazılan sıranın uygulanması (sunucu tarafı). */
const siraUygula = (sira: Sira) => {
  const yeni = new Map(sira.map((u) => [u.id, u.order_key]));
  sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => (yeni.has(d.id) ? { ...d, order_key: yeni.get(d.id)! } : d));
};
const HEDEF = [`${A}>${B}`, `${B}>${C}`];
const ESKI = [`${A}>${C}`, `${C}>${B}`];

/** Bekleyen bütün istekleri sırayla cevaplar (matris → rota → sıra yazımı, başarılı); yeni istek kalmayana kadar. */
async function hepsiniCevapla() {
  const cevaplanan = new Set<unknown>();
  for (let tur = 0; tur < 10; tur++) {
    const bekleyen: (Bekleyen | (Bekleyen & { bacaklar: string[] }) | (Bekleyen & { sira: Sira }))[] = [...mockAg.matris, ...mockAg.rota, ...mockAg.sira].filter((x) => !cevaplanan.has(x));
    if (bekleyen.length === 0) return;
    for (const x of bekleyen) {
      cevaplanan.add(x);
      await act(async () => {
        if ('bacaklar' in x) x.coz(rotaCevabi(x.bacaklar));
        else if ('sira' in x) {
          siraUygula(x.sira);
          x.coz({ data: null, error: null });
        } else x.coz(matrisCevabi());
      });
    }
    await birkacTur();
  }
}

describe('#1542: rota isteği sıra kararını bekler', () => {
  it('KK4: yeniden üretim (3 durak, otel yok, araba bacağı ortada) — sıra değişen günün açılışında tek route-legs', async () => {
    sahteSifirla(fikstur(true), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await hepsiniCevapla();
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    expect(mockAg.sira).toHaveLength(1);
    const yazilan = [...(sahte.tablolar.stops as { id: string; order_key: string }[])].sort((a, b) => (a.order_key < b.order_key ? -1 : 1)).map((d) => d.id);
    expect(yazilan).toEqual(['dA', 'dB', 'dC']);
    // Eskiden: eski sırayla bir, yazımdan sonra hedef sırayla bir route-legs daha (2). Şimdi tek, hedef sırayla.
    expect(sayi('route-matrix')).toBe(1);
    expect(sayi('route-legs')).toBe(1);
    expect(mockAg.rota.map((x) => x.bacaklar)).toEqual([HEDEF]);
  });

  it('KK1 · KK2 · KK4: sıra değişen gün — matris gelene kadar route-legs yok; tek route-legs hedef sırayla; süreler bir kez gelir', async () => {
    sahteSifirla(fikstur(true), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await birkacTur();
    // KK1: matris yüklenirken rota yalnız önbellekten — Google'a (route-legs) istek yok; süreler "hesaplanıyor…".
    expect(sayi('route-legs')).toBe(0);
    expect(mockAg.rota).toHaveLength(0);
    expect(hesaplaniyor(r)).toBe(true);

    // Matris gelir → sıra A → B → C yazılır; rota aynı anda hedef sırayla istenir (RPC sonucu beklenmez).
    await act(async () => mockAg.matris[0].coz(matrisCevabi()));
    await waitFor(() => expect(mockAg.sira).toHaveLength(1));
    expect(mockAg.sira[0].sira.map((u) => u.id)).toEqual(['dA', 'dB', 'dC']);
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    expect(mockAg.rota[0].bacaklar).toEqual(HEDEF);

    // Rota RPC'den önce gelir: ekranda sıra henüz eski — süreler hâlâ "hesaplanıyor…" (eski sıranın tahmini gösterilmez).
    await act(async () => mockAg.rota[0].coz(rotaCevabi(mockAg.rota[0].bacaklar)));
    await birkacTur();
    expect(hesaplaniyor(r)).toBe(true);

    // RPC başarılı → önbellek yeni sırada; rota anahtarı aynı, ikinci route-legs yok; süreler gelir.
    await act(async () => {
      siraUygula(mockAg.sira[0].sira);
      mockAg.sira[0].coz({ data: null, error: null });
    });
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    await birkacTur();
    // KK2: bir kez göründükten sonra yeniden "hesaplanıyor…" olmaz. KK4: route-legs tek (geri alınırsa 2).
    expect(hesaplaniyor(r)).toBe(false);
    expect(sayi('route-legs')).toBe(1);
    expect(sayi('route-matrix')).toBe(1);
    expect(mockAg.rota).toHaveLength(1);
  });

  it('KK1 · KK2: RPC rotadan önce gelirse de tek route-legs; süreler rota gelince bir kez görünür', async () => {
    sahteSifirla(fikstur(true), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await act(async () => mockAg.matris[0].coz(matrisCevabi()));
    await waitFor(() => expect(mockAg.sira).toHaveLength(1));
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    await act(async () => {
      siraUygula(mockAg.sira[0].sira);
      mockAg.sira[0].coz({ data: null, error: null });
    });
    await birkacTur();
    // Sıra yeni, rota cevabı yok: ortadaki araba bacağı "hesaplanıyor…"; yeni istek gitmedi.
    expect(hesaplaniyor(r)).toBe(true);
    expect(mockAg.rota).toHaveLength(1);
    await act(async () => mockAg.rota[0].coz(rotaCevabi(mockAg.rota[0].bacaklar)));
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    await birkacTur();
    expect(hesaplaniyor(r)).toBe(false);
    expect(sayi('route-legs')).toBe(1);
  });

  it('KK3: sıra değişmeyen gün — tek matris, tek rota (mevcut sırayla), sıra yazılmaz', async () => {
    sahteSifirla(fikstur(false), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await birkacTur();
    expect(mockAg.rota).toHaveLength(0);
    await act(async () => mockAg.matris[0].coz(matrisCevabi()));
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    expect(mockAg.rota[0].bacaklar).toEqual(HEDEF);
    await act(async () => mockAg.rota[0].coz(rotaCevabi(mockAg.rota[0].bacaklar)));
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    await birkacTur();
    expect(mockAg.sira).toHaveLength(0);
    expect(sayi('route-matrix')).toBe(1);
    expect(sayi('route-legs')).toBe(1);
  });

  it('matris düşerse rota yine istenir; ekran "hesaplanıyor…"da takılmaz', async () => {
    sahteSifirla(fikstur(false), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    // Günlük sınır (429) yeniden denenmez.
    await act(async () => mockAg.matris[0].coz({ data: null, error: { message: 'gunluk_sinir', context: { status: 429 } } }));
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    await act(async () => mockAg.rota[0].coz(rotaCevabi(mockAg.rota[0].bacaklar)));
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    expect(sayi('route-legs')).toBe(1);
  });

  // #1557 KK4: eksik vakalar. Her vakada route-legs sayısı ve "hesaplanıyor…"un bitmesi sınanır.
  it('#1557 KK4 · otelli gün: sıra değişir, tek route-legs otelden başlar, hedef sırayla', async () => {
    sahteSifirla(otelli(fikstur(true)), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await birkacTur();
    expect(mockAg.rota).toHaveLength(0);
    await hepsiniCevapla();
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    expect(mockAg.sira).toHaveLength(1);
    expect(sayi('route-matrix')).toBe(1);
    expect(sayi('route-legs')).toBe(1);
    expect(mockAg.rota.map((x) => x.bacaklar)).toEqual([[`${H}>${A}`, ...HEDEF]]);
  });

  it('#1557 KK4 · elle sıralı gün (order_manual): rota matrisi beklemez, sıra yazılmaz, tek route-legs mevcut sırayla', async () => {
    const f = fikstur(true);
    f.days = (f.days as { order_manual: boolean; index: number }[]).map((g) => (g.index === 1 ? { ...g, order_manual: true } : g));
    sahteSifirla(f, {});
    const r = ciz();
    await waitFor(() => olc(r));
    // Seyahatin tek yürüyüş matrisi (bütün günler) istenir; rota onu beklemeden, matris cevaplanmadan gider.
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    expect(mockAg.rota[0].bacaklar).toEqual(ESKI);
    await hepsiniCevapla();
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    expect(sayi('route-matrix')).toBe(1);
    expect(mockAg.sira).toHaveLength(0);
    expect(sayi('route-legs')).toBe(1);
  });

  it('#1557 KK4 · tek duraklı gün: bacak yok, Google isteği yok, "hesaplanıyor…" görünmez', async () => {
    const f = fikstur(false);
    f.stops = [durak('dA', 'mA', 'a0')];
    sahteSifirla(f, {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(r.getAllByText(t('gunOteli.baslangicYok')).length).toBeGreaterThan(0));
    await birkacTur();
    expect(hesaplaniyor(r)).toBe(false);
    expect(sayi('route-matrix')).toBe(0);
    expect(sayi('route-legs')).toBe(0);
    expect(mockAg.sira).toHaveLength(0);
  });

  it('#1557 KK4 · sıra değişen günde matris hatası: kestirimle tek route-legs, takılmaz', async () => {
    sahteSifirla(fikstur(true), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    // Sunucu hatası (502): sorgu kuralı (`birKezDene`) gecikmeyle bir kez yeniden dener; ikisi de düşer.
    const dus = (i: number) => act(async () => mockAg.matris[i].coz({ data: null, error: { message: 'matris yok', context: { status: 502 } } }));
    await dus(0);
    await waitFor(() => expect(mockAg.matris).toHaveLength(2), { timeout: 4000 });
    expect(mockAg.rota).toHaveLength(0);
    await dus(1);
    // Matris yokken sıra kuş uçuşu kestirimle karar verir (A → B → C); rota beklemede takılmaz, tek istek hedef sırayla.
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    expect(mockAg.rota[0].bacaklar).toEqual(HEDEF);
    await hepsiniCevapla();
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
    await birkacTur();
    expect(hesaplaniyor(r)).toBe(false);
    expect(mockAg.sira).toHaveLength(1);
    expect(sayi('route-matrix')).toBe(2);
    expect(sayi('route-legs')).toBe(1);
  });

  it('#1194 KK4 ile: RPC düşerse önbellek eski sırada kalır, rota eski sırayla istenir; ekran takılmaz', async () => {
    sahteSifirla(fikstur(true), {});
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockAg.matris).toHaveLength(1));
    await act(async () => mockAg.matris[0].coz(matrisCevabi()));
    await waitFor(() => expect(mockAg.rota).toHaveLength(1));
    expect(mockAg.rota[0].bacaklar).toEqual(HEDEF);
    await act(async () => mockAg.rota[0].coz(rotaCevabi(mockAg.rota[0].bacaklar)));
    await act(async () => mockAg.sira[0].coz({ data: null, error: { code: 'P0002', message: 'durak sırası yazılamadı' } }));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    expect(siraAnahtarlari()).toEqual(['dA:a0', 'dC:a1', 'dB:a2']);
    // Ekrandaki (eski) sıranın yolu istenir.
    await waitFor(() => expect(mockAg.rota).toHaveLength(2));
    expect(mockAg.rota[1].bacaklar).toEqual(ESKI);
    await act(async () => mockAg.rota[1].coz(rotaCevabi(mockAg.rota[1].bacaklar)));
    await waitFor(() => expect(hesaplaniyor(r)).toBe(false));
  });
});
