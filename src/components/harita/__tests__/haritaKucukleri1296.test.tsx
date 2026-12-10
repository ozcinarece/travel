// #1296 (#1293 incelemesinin küçükleri): web gün haritasında sürüklemesiz kamera hareketi (tekerlek, iki parmak) de elle sayılır;
// ölçümden önce kullanıcı zoom yaparsa ölçüm kamerayı geri sığdırmaz (KK3). e2e sığma ölçümü yalnız durak ve otel pinlerini
// ölçer; bu pinler `harita-pin` ile işaretlenir, gün hapı ve bacak hapları işaretlenmez (KK1). Taklit harita #1287 testleriyle
// aynı; kabın DOM dinleyicileri saklanır ve elle tetiklenir. Koordinatlar uydurmadır (Bolu çevresi, Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaPini, HaritaProps, HaritaSigdirma, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));

const mockKamera = { lat: 0, lng: 0, zoom: 13 };
const mockMapProps: { son: { onDragstart?: () => void; onIdle?: (e: unknown) => void } | null } = { son: null };
const mockKap: { dinleyiciler: Map<string, (e: unknown) => void>; yakalama: Map<string, boolean>; kamera: Map<string, () => void> } = {
  dinleyiciler: new Map(),
  yakalama: new Map(),
  kamera: new Map(),
};
/** DOM gibi: `capture` boolean ya da `{ capture }` seçeneğinden; yoksa false. */
function mockYakalamaMi(secenek: unknown) {
  return typeof secenek === 'boolean' ? secenek : !!(secenek as { capture?: boolean } | undefined)?.capture;
}
/** #1301 KK1: gerçek Maps JS gibi programlı kamera çağrıları kamera olaylarını eşzamanlı atar (sıra: önce bırak, sonra kamera). */
function mockMerkezOlayi() {
  mockKap.kamera.get('center_changed')?.();
}
function mockZoomOlayi() {
  mockKap.kamera.get('zoom_changed')?.();
}
const mockHarita = {
  fitBounds: jest.fn(() => {
    mockMerkezOlayi();
    mockZoomOlayi();
  }),
  moveCamera: jest.fn(() => {
    mockMerkezOlayi();
    mockZoomOlayi();
  }),
  panTo: jest.fn(() => mockMerkezOlayi()),
  setZoom: jest.fn(() => mockZoomOlayi()),
  setCenter: jest.fn(() => mockMerkezOlayi()),
  getDiv: () => ({
    clientWidth: 390,
    clientHeight: 844,
    addEventListener: (ad: string, f: (e: unknown) => void, secenek?: unknown) => {
      mockKap.dinleyiciler.set(ad, f);
      mockKap.yakalama.set(ad, mockYakalamaMi(secenek));
    },
    // #1301 KK2: DOM gibi yalnız aynı işlev ve aynı `capture` ile kaldırılır; yanlış seçenekle kaldırma dinleyiciyi bırakır.
    removeEventListener: (ad: string, f: (e: unknown) => void, secenek?: unknown) => {
      if (mockKap.dinleyiciler.get(ad) !== f || mockKap.yakalama.get(ad) !== mockYakalamaMi(secenek)) return;
      mockKap.dinleyiciler.delete(ad);
      mockKap.yakalama.delete(ad);
    },
  }),
  addListener: jest.fn((ad: string, f: () => void) => {
    mockKap.kamera.set(ad, f);
    return { remove: () => mockKap.kamera.delete(ad) };
  }),
};
/** Kamera kımıldar (Maps JS `zoom_changed`): yalnız kamera dinleyicileri. */
function kameraKimildadi() {
  mockKap.kamera.get('zoom_changed')?.();
}
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown; onDragstart?: () => void; onIdle?: (e: unknown) => void }) => {
    mockMapProps.son = p;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Gecir, Marker: Bos, Circle: Bos, useMap: () => mockHarita, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const OTEL = { lat: 40.728, lng: 31.6 };
const DURAKLAR: Konum[] = [
  { lat: 40.712, lng: 31.588 },
  { lat: 40.731, lng: 31.607 },
  { lat: 40.752, lng: 31.622 },
];
const GUN: HaritaSigdirma = { noktalar: [OTEL, ...DURAKLAR], ust: 76, alt: 24 };
const SAYFA = Math.round(844 * 0.45);

function idleOlayi() {
  const { lat, lng, zoom } = mockKamera;
  const yarim = 0.01 * 2 ** (13 - zoom);
  return {
    map: {
      getBounds: () => ({ getNorthEast: () => ({ lat: () => lat + yarim, lng: () => lng + yarim }), getSouthWest: () => ({ lat: () => lat - yarim, lng: () => lng - yarim }) }),
      getCenter: () => ({ lat: () => lat, lng: () => lng }),
      getZoom: () => zoom,
    },
  };
}
/** Kullanıcı sürüklemeden zoom yapar: başlangıç idle'ı, kaptaki olay, zoom değişir, hareket biter (idle). */
function elleZoom(olay: 'wheel' | 'touchstart', e: unknown, dZoom: number) {
  act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
  act(() => mockKap.dinleyiciler.get(olay)?.(e));
  kameraKimildadi();
  mockKamera.zoom += dZoom;
  act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockMapProps.son = null;
  mockKap.dinleyiciler.clear();
  mockKap.yakalama.clear();
  mockKap.kamera.clear();
  jest.useRealTimers();
  Object.assign(mockKamera, { lat: 40.73, lng: 31.6, zoom: 13 });
});

describe('#1296 KK3 · sürüklemesiz kamera hareketi elle sayılır', () => {
  it('ölçümden önce tekerlekle zoom → ölçüm kamerayı geri sığdırmaz; onElle çağrılır', () => {
    const onElle = jest.fn();
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} onElle={onElle} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    elleZoom('wheel', {}, 1);
    expect(onElle).toHaveBeenCalledTimes(1);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu onElle={onElle} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHarita.moveCamera).not.toHaveBeenCalled();
  });

  it('ölçümden önce iki parmakla zoom → geri sığdırılmaz', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    elleZoom('touchstart', { touches: [{}, {}] }, -1);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
  });

  /** Olay geldi, kamera kımıldamadı (idle yok); süre doldu; sonra programlı hareket (zoom 1 adım) ve onun idle'ı. */
  function kimildamadanSonraProgramli(olay: 'wheel' | 'touchstart', e: unknown) {
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get(olay)?.(e));
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    kameraKimildadi();
    mockKamera.zoom += 1;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
  }

  it('tekerlek gelip kamera kımıldamazsa (en büyük zoom) sonraki programlı hareket elle sayılmaz: ölçüm yine sığdırır', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} onElle={onElle} />);
    kimildamadanSonraProgramli('wheel', {});
    expect(onElle).not.toHaveBeenCalled();
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu onElle={onElle} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
  });

  it('tek parmak dokunuşu başlangıç açmaz: hemen ardından gelen programlı zoom elle sayılmaz', () => {
    const onElle = jest.fn();
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} onElle={onElle} />);
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get('touchstart')?.({ touches: [{}] }));
    mockKamera.zoom += 1;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    expect(onElle).not.toHaveBeenCalled();
  });

  it('eşik altı tekerlek hareketi (zoom değişmedi, kamera biraz kıpırdadı) elle sayılmaz', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    elleZoom('wheel', {}, 0);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
  });

  it('sığdırma, onElle ve onKaydir yoksa kap dinlenmez', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} />);
    expect(mockKap.dinleyiciler.size).toBe(0);
  });
});

describe('#1296 KK1 · e2e ölçümü için yalnız durak ve otel pinleri işaretli', () => {
  it('durak ve otel `harita-pin`; gün hapı, bacak etiketi ve öneri değil', () => {
    const pinler: HaritaPini[] = [
      { id: 'd1', tur: 'durak', konum: DURAKLAR[0], renk: '#123456', etiket: '1' },
      { id: 'o1', tur: 'otel', konum: OTEL, renk: '#123456' },
      { id: 'e1', tur: 'etiket', konum: DURAKLAR[2], renk: '#123456', etiket: '12 dk' },
      { id: 'n1', tur: 'oneri', konum: DURAKLAR[1], renk: '#123456' },
    ];
    const hap = { konum: DURAKLAR[1], pinId: 'd1', etiket: '1. gün', renk: '#123456' } as unknown as HaritaProps['hap'];
    const { getAllByTestId } = render(<Harita merkez={DURAKLAR[0]} zoom={14} pinler={pinler} hap={hap} />);
    expect(getAllByTestId('harita-pin')).toHaveLength(2);
  });
});

/** #1301: kımıldamayan tekerlekten sonra programlı hareket; dinleyici temizliği (#1298 incelemesinin küçükleri). */
describe('#1301 KK1 · süre dolmadan gelen programlı hareket elle sayılmaz', () => {
  /** En büyük zoomda tekerlek (kamera kımıldamaz); 300 ms sonra programlı kamera hareketi; o hareketin olayları ve idle'ı. */
  function tekerlekSonraProgramli(programli: () => void) {
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get('wheel')?.({}));
    act(() => {
      jest.advanceTimersByTime(300);
    });
    programli();
    mockKamera.lat += 0.05;
    mockKamera.zoom += 2;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
  }

  it('300 ms sonra programlı odak (OdakGit) → onElle çağrılmaz, süre dolunca da', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const props = { merkez: DURAKLAR[0], zoom: 13, sigdir: GUN, onElle };
    const { rerender } = render(<Harita {...props} altBosluk={222} altOlculdu={false} />);
    tekerlekSonraProgramli(() => rerender(<Harita {...props} altBosluk={222} altOlculdu={false} odak={{ konum: DURAKLAR[2], zoom: 15, sayac: 1 }} />));
    expect(mockHarita.panTo).toHaveBeenCalledWith(DURAKLAR[2]);
    expect(onElle).not.toHaveBeenCalled();
    // Süre dolar: geç gelen zamanlayıcı da bir şey değiştirmez.
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(onElle).not.toHaveBeenCalled();
  });

  it('300 ms sonra programlı sığdırma (yeni istek) → onElle çağrılmaz, elle sayaç artmaz: ölçüm yeniden sığdırır', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const props = { merkez: DURAKLAR[0], zoom: 13, onElle };
    const yeni: HaritaSigdirma = { ...GUN, noktalar: [...GUN.noktalar] };
    const { rerender } = render(<Harita {...props} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    tekerlekSonraProgramli(() => rerender(<Harita {...props} sigdir={yeni} altBosluk={222} altOlculdu={false} />));
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
    expect(onElle).not.toHaveBeenCalled();
    rerender(<Harita {...props} sigdir={yeni} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(3);
  });

  it('tekerlek kamerayı oynattıysa sonra gelen programlı hareket başlangıcı bırakmaz: elle sayılır', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const props = { merkez: DURAKLAR[0], zoom: 13, sigdir: GUN, onElle };
    const { rerender } = render(<Harita {...props} />);
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get('wheel')?.({}));
    kameraKimildadi();
    rerender(<Harita {...props} odak={{ konum: DURAKLAR[2], zoom: 15, sayac: 1 }} />);
    mockKamera.zoom += 1;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    expect(onElle).toHaveBeenCalledTimes(1);
  });
});

describe('#1301 KK2 · kaldırılınca temizlik', () => {
  it('DOM dinleyicileri aynı `capture: true` ile kaldırılır, kamera dinleyicileri ve zamanlayıcı temizlenir', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const { unmount } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} onElle={onElle} />);
    expect(mockKap.yakalama.get('wheel')).toBe(true);
    expect(mockKap.yakalama.get('touchstart')).toBe(true);
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    const onceki = jest.getTimerCount();
    act(() => mockKap.dinleyiciler.get('wheel')?.({}));
    expect(jest.getTimerCount()).toBe(onceki + 1);
    unmount();
    expect(mockKap.dinleyiciler.size).toBe(0);
    expect(mockKap.kamera.has('zoom_changed')).toBe(false);
    expect(mockKap.kamera.has('center_changed')).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('#1285 (#1299 senaryo 3): v40 öneri işaretleri e2e sayımı için işaretli', () => {
  it('pin, nokta ve listende öneri `harita-oneri-{biçim}-{place_id}`; otel, bölge adı ve öneri olmayan v40 pini işaretsiz', () => {
    const pinler: HaritaPini[] = [
      { id: 'o:p1', tur: 'v40', v40Bicim: 'pin', konum: DURAKLAR[0], renk: '#123456' },
      { id: 'o:p2', tur: 'v40', v40Bicim: 'nokta', konum: DURAKLAR[1], renk: '#123456' },
      { id: 'o:p3', tur: 'v40', v40Bicim: 'listende', konum: DURAKLAR[2], renk: '#123456' },
      { id: 'otel', tur: 'v40', v40Bicim: 'otel', konum: OTEL, renk: '#123456' },
      { id: 'ba:merkez', tur: 'v40', v40Bicim: 'bolgeAdi', konum: OTEL, renk: '#123456' },
      { id: 'a:p4', tur: 'v40', v40Bicim: 'pin', konum: OTEL, renk: '#123456' },
    ];
    const { getByTestId, queryAllByTestId } = render(<Harita merkez={DURAKLAR[0]} zoom={14} pinler={pinler} />);
    expect(getByTestId('harita-oneri-pin-p1')).toBeTruthy();
    expect(getByTestId('harita-oneri-nokta-p2')).toBeTruthy();
    expect(getByTestId('harita-oneri-listende-p3')).toBeTruthy();
    expect(queryAllByTestId(/^harita-oneri-/)).toHaveLength(3);
    expect(queryAllByTestId('harita-pin')).toHaveLength(0);
  });
});

/** #1309 KK2: e2e işareti haritadaki öneri süzgeciyle (`v40OneriIsaretleri`, #1285 KK3 sayımı) aynı kümeyi işaretler. Birleşimler
 *  bugün iki işlevin baktığı alanlarla (`tur`, kimlik öneki, `v40Bicim`) ve `secili` ile kurulur; başka bir alana bağlı yeni koşul
 *  eklenirse bu listeye de eklenmeli. */
describe('#1309 KK2 · e2e öneri işareti ile öneri süzgeci aynı küme', () => {
  it('bütün tür × kimlik öneki × v40 biçimi × seçili birleşimlerinde `harita-oneri-` işaretliler = `v40OneriIsaretleri`', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { v40OneriIsaretleri } = require('@/features/yerler/haritaV40') as typeof import('@/features/yerler/haritaV40');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { e2eIsareti } = require('../Harita.web') as typeof import('../Harita.web');
    const turler: (HaritaPini['tur'] | undefined)[] = [undefined, 'durak', 'listede', 'oneri', 'otel', 'aday', 'etiket', 'google', 'kategori', 'v40'];
    const onekler = ['o:', 'a:', 'ba:', 'g:', ''];
    const bicimler: (HaritaPini['v40Bicim'] | undefined)[] = [undefined, 'pin', 'nokta', 'listende', 'otel', 'bolgeAdi'];
    const pinler: HaritaPini[] = [];
    for (const tur of turler)
      for (const onek of onekler)
        for (const v40Bicim of bicimler)
          for (const secili of [false, true]) pinler.push({ id: `${onek}p${pinler.length}`, tur, v40Bicim, secili, konum: DURAKLAR[0], renk: '#123456' });
    const suzgec = new Set(v40OneriIsaretleri(pinler).map((p) => p.id));
    const isaretli = new Set(pinler.filter((p) => e2eIsareti(p)?.startsWith('harita-oneri-')).map((p) => p.id));
    expect(suzgec.size).toBeGreaterThan(0);
    expect([...isaretli].sort()).toEqual([...suzgec].sort());
    // İşaretteki kimlik `o:` önekisiz place_id, biçim pinin biçimi.
    for (const p of pinler.filter((x) => suzgec.has(x.id))) expect(e2eIsareti(p)).toBe(`harita-oneri-${p.v40Bicim}-${p.id.slice(2)}`);
  });
});

/** #1309 KK3: kamerayı oynatmayan yolda bekleyen tekerlek başlangıcı bırakılmaz; NaN/sonsuz pay erken dönmez, kamera oynar. */
describe('#1309 KK3 · sığdırmada bırakma sırası', () => {
  it('aynı istek oturduktan sonra pay değişir (kamera oynamaz) → bekleyen tekerlek başlangıcı kalır, kullanıcının zoomu elle sayılır', () => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const props = { merkez: DURAKLAR[0], zoom: 13, sigdir: GUN, onElle };
    const { rerender } = render(<Harita {...props} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    // Sığdırma oturur (Maps JS `idle`), kullanıcı tekerleği çevirir; 300 ms sonra sayfa yüksekliği değişir: aynı istek, kamera oynamaz.
    act(() => mockKap.kamera.get('idle')?.());
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get('wheel')?.({}));
    act(() => {
      jest.advanceTimersByTime(300);
    });
    rerender(<Harita {...props} altBosluk={SAYFA + 40} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    // Tekerlek kamerayı süre dolmadan oynatır: elle sayılır.
    kameraKimildadi();
    mockKamera.zoom += 1;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    expect(onElle).toHaveBeenCalledTimes(1);
  });

  it.each([NaN, Infinity])('pay %p → erken dönüş yok: kamera sığdırılır ve programlı hareket elle sayılmaz', (pay) => {
    jest.useFakeTimers();
    const onElle = jest.fn();
    const props = { merkez: DURAKLAR[0], zoom: 13, onElle };
    const { rerender } = render(<Harita {...props} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    act(() => mockKap.dinleyiciler.get('wheel')?.({}));
    rerender(<Harita {...props} sigdir={{ ...GUN, noktalar: [...GUN.noktalar] }} altBosluk={pay} altOlculdu={false} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
    expect(mockHarita.fitBounds).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ bottom: GUN.alt }));
    mockKamera.zoom += 1;
    act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
    expect(onElle).not.toHaveBeenCalled();
  });
});
