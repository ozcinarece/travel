import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { bolgeHesapla, zoomDelta } from '@/components/harita/geo';

import { BOS_FILTRE, VARSAYILAN_FILTRE, type Filtre } from '../filtre';
import { GunlukSinir, type HafifYer, type OneriCipi } from '../api';
import { birikimiAl, kesfetBelleginiSifirla, kesfetSayaci, useKesfetOnerileri, yakinindaIstegi } from '../kesfetYukleme';
import { YAKININDA_EN_BUYUK_M } from '../yerEkleV18';
import { alanCipi, gorunumAlani, sehirCipleri } from '../sehirListesi';

type Istek = { cip: OneriCipi; merkez: { lat: number; lng: number; yaricapM?: number }; sehir?: boolean };
const mockKesfetYerleri = jest.fn<(s: Istek) => Promise<{ yerler: HafifYer[]; yaricapM: number }>>();
jest.mock('../api', () => ({ ...(jest.requireActual('../api') as object), kesfetYerleri: (s: Istek) => mockKesfetYerleri(s) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn() }));

const eskisehir = { lat: 39.7767, lng: 30.5206 };
const ekran = (z: number, m = eskisehir) => bolgeHesapla(m, zoomDelta(z), zoomDelta(z) / 2, z);
let sira = 0;
const yer = (tip: string): HafifYer => ({ place_id: `p${++sira}`, ad: 'x', lat: eskisehir.lat, lng: eskisehir.lng, primary_type: tip, tz: null, puan: 4.6, puan_sayisi: 500, acik: null, ulke_kodu: null });

/** Sunucu taklidi: şehir isteğinde 8 km döner; "Bu alanda ara"da `alanSonucu` kadar yer. */
let alanSonucu = 10;
function sahteSunucu() {
  mockKesfetYerleri.mockImplementation(async (s) => {
    if (s.sehir) return { yerler: [yer('museum'), yer('hotel'), yer('restaurant')], yaricapM: 8000 };
    return { yerler: Array.from({ length: alanSonucu }, () => yer('restaurant')), yaricapM: s.merkez.yaricapM ?? 0 };
  });
}

function kanca(filtre: Filtre) {
  return renderHook(({ f }: { f: Filtre }) => useKesfetOnerileri('s1', eskisehir, sehirCipleri(f)), { initialProps: { f: filtre } });
}

describe('#189 Ek 2 useKesfetOnerileri', () => {
  beforeEach(() => {
    kesfetBelleginiSifirla();
    mockKesfetYerleri.mockReset();
    alanSonucu = 10;
    sahteSunucu();
  });

  it('KK10 akışı: Turistik açılış 3 · 5 kaydırma/zoom 0 · Yemek 1 · Tümü 0 · şehir dışı "Bu alanda ara" 1 (az sonuçta +1) → ≤ 6 istek', async () => {
    for (const azSonuc of [false, true]) {
      kesfetBelleginiSifirla();
      mockKesfetYerleri.mockClear();
      alanSonucu = azSonuc ? 2 : 10;
      const { result, rerender, unmount } = kanca(VARSAYILAN_FILTRE);
      await waitFor(() => expect(result.current.yukleniyor).toBe(false));
      await waitFor(() => expect(kesfetSayaci.istek).toBe(3));
      expect(mockKesfetYerleri.mock.calls.map(([s]) => [s.cip, s.sehir])).toEqual([
        ['turistik_tarihi', true],
        ['turistik_muze', true],
        ['turistik_manzara', true],
      ]);
      // Şehir dairesi sunucunun yarıçapıyla.
      await waitFor(() => expect(result.current.sehirAlani).toEqual({ merkez: eskisehir, yaricapM: 8000 }));
      // KK8: kaydırma / zoom (kanca bölge almıyor) ve aynı filtreyle yeniden çizim istek atmaz.
      for (let i = 0; i < 5; i++) rerender({ f: { ...VARSAYILAN_FILTRE } });
      expect(kesfetSayaci.istek).toBe(3);
      // Yemek çipi: bir istek.
      const yemek = { ...BOS_FILTRE, kategoriler: ['yemek' as const] };
      rerender({ f: yemek });
      await waitFor(() => expect(kesfetSayaci.istek).toBe(4));
      // #191 incelemesi: Tümü yeni istek atmaz; eldeki şehir listelerinin birleşimi (Turistik üçü + Yemek) gösterilir.
      const yerSayisi = result.current.yerler.length;
      rerender({ f: BOS_FILTRE });
      await act(async () => undefined);
      expect(kesfetSayaci.istek).toBe(4);
      expect(result.current.yerler.length).toBe(yerSayisi);
      expect(new Set(result.current.yerler.map((y) => y.primary_type))).toEqual(new Set(['museum', 'restaurant']));
      // Şehir dışına kaydır → "Bu alanda ara" (Tümü'de turistik): görünüm için tek istek (az sonuçta bir kez 3 kat yarıçapla).
      const disarida = ekran(13, { lat: eskisehir.lat + 0.25, lng: eskisehir.lng });
      act(() => result.current.alandaAra(disarida, alanCipi(BOS_FILTRE)));
      await waitFor(() => expect(result.current.alanAraniyor).toBe(false));
      await waitFor(() => expect(kesfetSayaci.istek).toBe(azSonuc ? 6 : 5));
      const alanIstekleri = mockKesfetYerleri.mock.calls.map(([s]) => s).filter((s) => !s.sehir);
      expect(alanIstekleri[0].cip).toBe('turistik');
      expect(mockKesfetYerleri.mock.calls.some(([s]) => s.cip === 'hepsi')).toBe(false);
      expect(alanIstekleri[0].merkez.lat).toBeCloseTo(disarida.merkez.lat, 6);
      if (azSonuc) {
        expect(alanIstekleri[1].merkez.yaricapM).toBe(Math.min(15_000, Math.round(alanIstekleri[0].merkez.yaricapM! * 3)));
        expect(result.current.genisAlan?.yaricapM).toBe(alanIstekleri[1].merkez.yaricapM);
      } else expect(result.current.genisAlan).toBeNull();
      expect(result.current.arananlar.length).toBe(azSonuc ? 2 : 1);
      expect(kesfetSayaci.istek).toBeLessThanOrEqual(6);
      unmount();
    }
  });

  it('ekran yeniden açılınca ve Turistik\'e dönünce istek yok (oturum belleği); konaklama birikime girmez', async () => {
    const ilk = kanca(VARSAYILAN_FILTRE);
    await waitFor(() => expect(kesfetSayaci.istek).toBe(3));
    await waitFor(() => expect(ilk.result.current.yukleniyor).toBe(false));
    ilk.unmount();
    const ikinci = kanca(VARSAYILAN_FILTRE);
    await waitFor(() => expect(ikinci.result.current.yerler.length).toBeGreaterThan(0));
    expect(kesfetSayaci.istek).toBe(3);
    expect([...birikimiAl('s1').yerler.values()].some((y) => y.primary_type === 'hotel')).toBe(false);
  });

  it('merkez gelmeden istek yok; hatalı istek bellekten düşer ve sonraki filtre değişiminde yeniden denenir', async () => {
    const bos = renderHook(() => useKesfetOnerileri('s1', null, ['turistik_muze']));
    await act(async () => undefined);
    expect(kesfetSayaci.istek).toBe(0);
    bos.unmount();

    mockKesfetYerleri.mockRejectedValueOnce(new Error('502'));
    const { result, rerender } = renderHook(({ c }: { c: OneriCipi[] }) => useKesfetOnerileri('s1', eskisehir, c), { initialProps: { c: ['yemek'] as OneriCipi[] } });
    await waitFor(() => expect(result.current.hata).toBe(true));
    rerender({ c: ['yemek', 'kafe'] });
    await waitFor(() => expect(kesfetSayaci.istek).toBe(3));
    await waitFor(() => expect(result.current.hata).toBe(false));
    expect(mockKesfetYerleri.mock.calls.map(([s]) => s.cip)).toEqual(['yemek', 'yemek', 'kafe']);
  });
});

describe('#758 KK11 Yakınında', () => {
  beforeEach(() => {
    kesfetBelleginiSifirla();
    mockKesfetYerleri.mockReset();
    alanSonucu = 2;
    sahteSunucu();
  });

  it('il listesinde (merkez yok): yer + çip için tek istek (az sonuçta genişletme yok), oturumda bir kez; sonuçlar ayrı listede', async () => {
    const { result, unmount } = renderHook(() => useKesfetOnerileri('s1', null, ['turistik_muze']));
    const yerinGorunumu = ekran(16, { lat: 39.78, lng: 30.5 });
    act(() => result.current.yakinindaAra('p1|yemek', yerinGorunumu, 'yemek'));
    await waitFor(() => expect(result.current.yakinindaYerleri).toHaveLength(2));
    expect(mockKesfetYerleri).toHaveBeenCalledTimes(1);
    const [istek] = mockKesfetYerleri.mock.calls[0];
    expect(istek.cip).toBe('yemek');
    expect(istek.sehir).toBe(false);
    expect({ lat: istek.merkez.lat, lng: istek.merkez.lng }).toEqual({ lat: 39.78, lng: 30.5 });
    // Şehir listesi ve "Bu alanda ara" birikimi değişmez.
    expect(result.current.yerler).toHaveLength(0);
    // Aynı yer + çip: istek yok (ekran yeniden açılsa da).
    act(() => result.current.yakinindaAra('p1|yemek', yerinGorunumu, 'yemek'));
    unmount();
    const ikinci = renderHook(() => useKesfetOnerileri('s1', null, ['turistik_muze']));
    act(() => ikinci.result.current.yakinindaAra('p1|yemek', yerinGorunumu, 'yemek'));
    expect(ikinci.result.current.yakinindaYerleri).toHaveLength(2);
    // Başka çip: yeni istek.
    act(() => ikinci.result.current.yakinindaAra('p1|kafe', yerinGorunumu, 'kafe'));
    await waitFor(() => expect(mockKesfetYerleri).toHaveBeenCalledTimes(2));
    ikinci.unmount();
  });

  it('istek düşerse kendi hatası gösterilir (ortak öneri hatası değil) ve aynı çip yeniden denenebilir', async () => {
    mockKesfetYerleri.mockRejectedValueOnce(new Error('502'));
    const { result } = renderHook(() => useKesfetOnerileri('s1', null, ['turistik_muze']));
    const g = ekran(16);
    act(() => result.current.yakinindaAra('p1|park', g, 'park'));
    await waitFor(() => expect(result.current.yakinindaHata).toEqual({ sinir: false }));
    expect(result.current.hata).toBe(false);
    await waitFor(() => expect(result.current.yakinindaYolda).toBeNull());
    act(() => result.current.yakinindaAra('p1|park', g, 'park'));
    await waitFor(() => expect(result.current.yakinindaHata).toBeNull());
    expect(mockKesfetYerleri).toHaveBeenCalledTimes(2);
  });

  it('başarılı "Yakınında" isteği ortak öneri hatasını (429 dahil) silmez', async () => {
    mockKesfetYerleri.mockRejectedValueOnce(new GunlukSinir());
    const { result } = renderHook(() => useKesfetOnerileri('s1', eskisehir, ['turistik_muze']));
    await waitFor(() => expect(result.current.sinir).toBe(true));
    expect(result.current.hata).toBe(true);
    act(() => result.current.yakinindaAra('p1|yemek', ekran(16), 'yemek'));
    await waitFor(() => expect(result.current.yakinindaYerleri).toHaveLength(2));
    expect(result.current.hata).toBe(true);
    expect(result.current.sinir).toBe(true);
    expect(result.current.yakinindaHata).toBeNull();
  });

  it('yarıçap üst sınırı 3000 m ("Tüm il" görünümünde de); önbellek anahtarı yuvarlı merkez + sınırlı yarıçapla', async () => {
    const { result } = renderHook(() => useKesfetOnerileri('s1', null, ['turistik_muze']));
    // "Tüm il" görünümü: yarı köşegen ~15 km'yi aşar.
    const il = ekran(9);
    expect(gorunumAlani(il).yaricapM).toBeGreaterThan(10_000);
    act(() => result.current.yakinindaAra('p1|yemek', il, 'yemek'));
    await waitFor(() => expect(mockKesfetYerleri).toHaveBeenCalledTimes(1));
    expect(mockKesfetYerleri.mock.calls[0][0].merkez.yaricapM).toBe(YAKININDA_EN_BUYUK_M);
    expect(YAKININDA_EN_BUYUK_M).toBe(3000);
    // Anahtar istekle aynı değerlerden: merkez 4 ondalığa yuvarlı, yarıçap sınırlı.
    expect(yakinindaIstegi('p1|yemek', il)).toEqual({
      alan: { merkez: { lat: 39.7767, lng: 30.5206 }, yaricapM: 3000 },
      onbellek: 'p1|yemek@39.7767,30.5206|3000',
    });
    await waitFor(() => expect(result.current.yakinindaYolda).toBeNull());
    // Başka geniş görünüm (zoom 8), aynı yer: yarıçap yine 3000 → aynı anahtar, istek yok. ~1 m oynayan merkez de aynı.
    act(() => result.current.yakinindaAra('p1|yemek', ekran(8, { lat: 39.77670001, lng: 30.52060004 }), 'yemek'));
    await act(async () => undefined);
    expect(mockKesfetYerleri).toHaveBeenCalledTimes(1);
    // Yakın görünüm (zoom 16): küçük yarıçap → ayrı alan, yeni istek; yarıçap 500 m kademeli.
    act(() => result.current.yakinindaAra('p1|yemek', ekran(16), 'yemek'));
    await waitFor(() => expect(mockKesfetYerleri).toHaveBeenCalledTimes(2));
    expect(mockKesfetYerleri.mock.calls[1][0].merkez.yaricapM! % 500).toBe(0);
    expect(mockKesfetYerleri.mock.calls[1][0].merkez.yaricapM).toBeLessThan(3000);
  });
});
