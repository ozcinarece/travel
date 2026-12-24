// #708: Seyahatime al — hazır gezideki `gelis` seyahatin bacak seçimine (`bacak_modlari`) başlangıç olarak geçer.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { bacakKaynagi, bacakAnahtari, type BacakModlari, type RotaHaritasi } from '@/features/program/sorgular';
import type { GeziDetay, GeziDuragi, GeziGunu, SehirSecimi } from '@/lib/tipler';
import { bacakModu, TAKSI_ESIGI_SN } from '@/schedule/tempo';

import { useGeziAktar, useGezidenSeyahatAc } from '../aktarSorgu';
import { gelisBacakModlari, yeniSeyahatGovdesi, yeniSeyahatPlani } from '../seyahateAl';

type Cagri = { tablo: string; islem: string; satir: unknown; secenek?: unknown };
const mockCagrilar: Cagri[] = [];
const mockRpc: { ad: string; arg: unknown }[] = [];
// #725 KK4: bacak_modlari upsert'i `{ error }` dönerse log yazılır, aktarım sürer.
const mockIzler: { kategori: string; mesaj: string; seviye?: string }[] = [];
let mockUpsertHata: { code: string; message: string } | null = null;

jest.mock('@/lib/hataRaporu', () => ({
  izBirak: (kategori: string, mesaj: string, seviye?: string) => mockIzler.push({ kategori, mesaj, seviye }),
  hataBildir: () => undefined,
}));

jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/features/icerik/sorgular', () => ({
  icerikPlaceId: async (d: { place_id: string | null }) => d.place_id,
  cozumSebebi: () => null,
  olayYaz: async () => undefined,
}));
jest.mock('@/features/icerik/geziRota', () => ({ GEZI_ROTA_TAZE_MS: 0, geziRotaAnahtari: (g: { id: string }) => ['gezi-rota', g.id], gunRotasiniGetir: async () => [] }));
jest.mock('@/lib/supabase', () => {
  // Var olan seyahat: T1, tek gün (D1), boş.
  const veri: Record<string, unknown[]> = { places: [], stops: [], days: [{ id: 'D1', index: 1 }] };
  const sorgu = (tablo: string) => {
    const zincir: Record<string, unknown> = {};
    const sonuc = () => Promise.resolve({ data: veri[tablo] ?? [], error: null });
    for (const ad of ['select', 'eq', 'order', 'gt', 'in', 'gte', 'not']) zincir[ad] = () => zincir;
    zincir.maybeSingle = () => Promise.resolve({ data: (veri[tablo] ?? [])[0] ?? null, error: null });
    zincir.then = (ok: (v: unknown) => unknown, ret: (e: unknown) => unknown) => sonuc().then(ok, ret);
    return zincir;
  };
  return {
    supabase: {
      from: (tablo: string) => ({
        ...sorgu(tablo),
        insert: (satir: Record<string, unknown>) => {
          mockCagrilar.push({ tablo, islem: 'insert', satir });
          if (tablo === 'places') veri.places.push({ id: `m-${String(satir.place_id)}`, place_id: satir.place_id, default_minutes: 60 });
          return Promise.resolve({ error: null });
        },
        upsert: (satir: unknown, secenek: unknown) => {
          mockCagrilar.push({ tablo, islem: 'upsert', satir, secenek });
          return Promise.resolve({ error: tablo === 'bacak_modlari' ? mockUpsertHata : null });
        },
      }),
      rpc: (ad: string, arg: unknown) => {
        mockRpc.push({ ad, arg });
        return Promise.resolve({ data: ad === 'geziden_seyahat_ac' ? 'T2' : 0, error: null });
      },
      functions: { invoke: () => Promise.reject(new Error('Google çağrısı beklenmiyor')) },
    },
  };
});

const durak = (id: string, gun: string, sira: number, gelis?: 'yuru' | 'arac' | null): GeziDuragi => ({
  id,
  gezi_gun_id: gun,
  sira,
  place_id: `P${id}`,
  ad: id,
  kategori: 'museum',
  sure_dk: 60,
  lat: 38.6 + sira / 100,
  lng: 34.8,
  gelis,
});
// Karışık gün: A → B yürüyüş (uzun), B → C araç (kısa), C → D gelis yok (kısa), D → E gelis yok (uzun; 40 dk kuralı).
// 2. gün: F'nin `gelis`i "arac" ama günün ilk durağı (yok sayılır), F → G yürüyüş.
const G1: GeziGunu = { id: 'G1', gezi_id: 'z', sira: 1, baslik: null, gezi_duraklari: [durak('A', 'G1', 1, 'arac'), durak('B', 'G1', 2, 'yuru'), durak('C', 'G1', 3, 'arac'), durak('D', 'G1', 4, null), durak('E', 'G1', 5)] };
const G2: GeziGunu = { id: 'G2', gezi_id: 'z', sira: 2, baslik: null, gezi_duraklari: [durak('F', 'G2', 1, 'arac'), durak('G', 'G2', 2, 'yuru')] };
const gezi = { id: 'gezi1', baslik: 'Kapadokya', sehirler: { ad: 'Nevşehir', slug: 'nevsehir' }, gezi_gunleri: [G1, G2] } as unknown as GeziDetay;
const kimlik = new Map([...G1.gezi_duraklari, ...G2.gezi_duraklari].map((d) => [d.id, d.place_id]));

const BEKLENEN = [
  { from_key: 'PA', to_key: 'PB', mod: 'yurume' },
  { from_key: 'PB', to_key: 'PC', mod: 'araba' },
  { from_key: 'PF', to_key: 'PG', mod: 'yurume' },
];

describe('#708 KK1 · KK3 gelis → bacak seçimi (saf)', () => {
  it('karışık gün: arac → araba, yuru → yurume; gelis boşsa satır yok; günün ilk durağının gelis\'i yok sayılır', () => {
    expect(gelisBacakModlari(gezi, [G1.gezi_duraklari, G2.gezi_duraklari], kimlik)).toEqual(BEKLENEN);
  });
  it('iki gezi günü aynı seyahat gününe art arda gelse de 2. günün ilk durağı (F) önceki günün son durağına bağlanmaz', () => {
    expect(gelisBacakModlari(gezi, [[...G1.gezi_duraklari, ...G2.gezi_duraklari]], kimlik)).toEqual(BEKLENEN);
  });
  it('arada atlanan durak varsa (zaten listede / çözülemedi) gelis o bacağı anlatmaz: satır yok', () => {
    const [A, , C] = G1.gezi_duraklari;
    expect(gelisBacakModlari(gezi, [[A, C]], kimlik)).toEqual([]);
  });
  it('durak sırası `sira`dan (gömme sırası farklı gelse de)', () => {
    const ters = { gezi_gunleri: [{ ...G1, gezi_duraklari: [...G1.gezi_duraklari].reverse() }] };
    expect(gelisBacakModlari(ters, [G1.gezi_duraklari], kimlik)).toEqual(BEKLENEN.slice(0, 2));
  });
  it('yeni seyahat gövdesi günlere giden durakları sırayla taşır', () => {
    const { gunler, plan } = yeniSeyahatPlani(gezi, 2, null);
    const g = yeniSeyahatGovdesi(plan, gunler, kimlik);
    expect(g.diziler.map((d) => d.map((x) => x.id))).toEqual([['A', 'B', 'C', 'D', 'E'], ['F', 'G']]);
  });
});

describe('#708 KK4 seyahatteki modlar kaynakla aynı; gelis boşsa 40 dk kuralı', () => {
  it('Plan bacak modu: A→B yürüyüş (50 dk), B→C araç (12 dk yürüyüş), C→D yürüyüş, D→E araç (40 dk üstü)', () => {
    const modlar: BacakModlari = new Map(gelisBacakModlari(gezi, [G1.gezi_duraklari], kimlik).map((b) => [bacakAnahtari(b.from_key, b.to_key), b.mod]));
    const yuruyusSn: Record<string, number> = { 'PA>PB': 50 * 60, 'PB>PC': 12 * 60, 'PC>PD': 10 * 60, 'PD>PE': 55 * 60 };
    // Kopyalanan gezi önbelleği: araç bacaklarında araç süresi var (#706: DRIVE önbelleği paylaşılır).
    const rotalar: RotaHaritasi = {
      'PB>PC': { from_key: 'PB', to_key: 'PC', seconds: 12 * 60, meters: 900, mode: 'DRIVE', polyline: 'x', drive_seconds: 240, drive_meters: 1500 },
      'PD>PE': { from_key: 'PD', to_key: 'PE', seconds: 55 * 60, meters: 4200, mode: 'DRIVE', polyline: 'x', drive_seconds: 600, drive_meters: 5000 },
    };
    const kaynak = bacakKaynagi((a, b) => ({ sn: yuruyusSn[`${a}>${b}`], m: 1000 }), rotalar, modlar);
    const mod = (a: string, b: string) => {
      const c = kaynak(a, b)!;
      return bacakModu({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }, { yuruyusSn: c.sn, taksiSn: c.taksi?.sn ?? null, kestirim: false, secim: c.secim ?? null }).mod;
    };
    expect(yuruyusSn['PA>PB']).toBeGreaterThan(TAKSI_ESIGI_SN);
    expect(mod('PA', 'PB')).toBe('yuruyus');
    expect(mod('PB', 'PC')).toBe('taksi');
    expect(mod('PC', 'PD')).toBe('yuruyus');
    expect(mod('PD', 'PE')).toBe('taksi');
    // B → C araç süresi kopyalanan önbellekten (kestirim değil).
    expect(kaynak('PB', 'PC')?.taksi).toEqual({ sn: 240, m: 1500 });
    // KK2: yalnız başlangıç — kullanıcı Plan'da değiştirince (satır güncellenir / silinir) onun seçimi geçerli.
    modlar.set('PB>PC', 'yurume');
    modlar.delete('PA>PB');
    expect(mod('PB', 'PC')).toBe('yuruyus');
    expect(mod('PA', 'PB')).toBe('taksi');
  });
});

describe('#708 aktarım bacak seçimini yazar (KK2: var olan seçim ezilmez; KK5: Google\'a istek yok)', () => {
  const sarmal = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const Sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    return Sarmal;
  };
  beforeEach(() => {
    mockCagrilar.length = 0;
    mockRpc.length = 0;
    mockIzler.length = 0;
    mockUpsertHata = null;
  });
  const upsertler = () => mockCagrilar.filter((c) => c.tablo === 'bacak_modlari');

  it('yeni seyahat: satırlar seyahate, çakışmada dokunulmaz', async () => {
    const { result } = renderHook(() => useGezidenSeyahatAc(), { wrapper: sarmal() });
    const sehir = { place_id: 'ChIJsehir0000', ad: 'Nevşehir', ikincil: '', lat: 38.6, lng: 34.7, tz: 'Europe/Istanbul', country_code: 'TR' } as SehirSecimi;
    await act(async () => {
      await result.current.mutateAsync({ gezi, sehir, gunSayisi: 2, baslangic: null, secim: { tur: 'plan' }, baslangicAni: 0 });
    });
    expect(upsertler()).toHaveLength(1);
    expect(upsertler()[0].satir).toEqual(BEKLENEN.map((b) => ({ trip_id: 'T2', ...b })));
    expect(upsertler()[0].secenek).toEqual({ onConflict: 'trip_id,from_key,to_key', ignoreDuplicates: true });
    expect(mockRpc.map((r) => r.ad)).toEqual(['geziden_seyahat_ac', 'gezi_rotasini_seyahate_kopyala']);
  });

  it('var olan seyahat (tek gün): 1. gün art arda eklenir, satırlar yazılır', async () => {
    const { result } = renderHook(() => useGeziAktar(), { wrapper: sarmal() });
    const plan = { duraklar: G1.gezi_duraklari, atamalar: [{ gunId: 'D1', duraklar: G1.gezi_duraklari }], listeyeKalan: [] };
    await act(async () => {
      await result.current.mutateAsync({ seyahatId: 'T1', geziId: 'gezi1', sehirAdi: 'Nevşehir', plan, secenek: 'gunler', gunler: gezi.gezi_gunleri });
    });
    expect(mockCagrilar.filter((c) => c.tablo === 'stops')).toHaveLength(5);
    expect(upsertler()).toHaveLength(1);
    expect(upsertler()[0].satir).toEqual(BEKLENEN.slice(0, 2).map((b) => ({ trip_id: 'T1', ...b })));
    expect(upsertler()[0].secenek).toEqual({ onConflict: 'trip_id,from_key,to_key', ignoreDuplicates: true });
  });

  it('#725 KK4: upsert `{ error }` dönerse log yazılır (yalnız kod), aktarım yine biter', async () => {
    mockUpsertHata = { code: '42501', message: 'new row violates row-level security policy for "Gizli"' };
    const { result } = renderHook(() => useGeziAktar(), { wrapper: sarmal() });
    const plan = { duraklar: G1.gezi_duraklari, atamalar: [{ gunId: 'D1', duraklar: G1.gezi_duraklari }], listeyeKalan: [] };
    await act(async () => {
      await result.current.mutateAsync({ seyahatId: 'T1', geziId: 'gezi1', sehirAdi: 'Nevşehir', plan, secenek: 'gunler', gunler: gezi.gezi_gunleri });
    });
    expect(mockCagrilar.filter((c) => c.tablo === 'stops')).toHaveLength(5);
    expect(mockIzler).toEqual([{ kategori: 'icerik', mesaj: expect.stringContaining('42501'), seviye: 'error' }]);
    expect(mockIzler[0].mesaj).not.toContain('Gizli');
  });

  it('upsert hatasızsa log yok', async () => {
    const { result } = renderHook(() => useGeziAktar(), { wrapper: sarmal() });
    const plan = { duraklar: G1.gezi_duraklari, atamalar: [{ gunId: 'D1', duraklar: G1.gezi_duraklari }], listeyeKalan: [] };
    await act(async () => {
      await result.current.mutateAsync({ seyahatId: 'T1', geziId: 'gezi1', sehirAdi: 'Nevşehir', plan, secenek: 'gunler', gunler: gezi.gezi_gunleri });
    });
    expect(mockIzler.filter((i) => i.mesaj.includes('bacak modu'))).toEqual([]);
  });

  it('gelis\'siz gezide bacak_modlari\'na hiç yazılmaz (bugünkü davranış)', async () => {
    const { result } = renderHook(() => useGezidenSeyahatAc(), { wrapper: sarmal() });
    const sade = { ...gezi, gezi_gunleri: [{ ...G1, gezi_duraklari: G1.gezi_duraklari.map((d) => ({ ...d, gelis: null })) }] } as GeziDetay;
    const sehir = { place_id: 'ChIJsehir0000', ad: 'Nevşehir', ikincil: '', lat: 38.6, lng: 34.7, tz: 'Europe/Istanbul', country_code: 'TR' } as SehirSecimi;
    await act(async () => {
      await result.current.mutateAsync({ gezi: sade, sehir, gunSayisi: 1, baslangic: null, secim: { tur: 'plan' }, baslangicAni: 0 });
    });
    expect(upsertler()).toHaveLength(0);
  });
});
