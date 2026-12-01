// #881 KK1–KK3: admin oturumunda (`*_admin` kuralları bütün satırları açar) uygulamanın içerik sorguları taslak döndürmez; BO
// kabuğu (`TaslakGorunur`) taslakları görmeye devam eder. Supabase sahte: admin gibi bütün satırları döndürür, yalnız sorgunun
// kendi koyduğu süzgeçleri (eq, or, in) uygular. Böylece süzgeç sorgudan gelmiyorsa taslak sonuca düşer.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useKesfetAkisi } from '../kesfetAkisi';
import { useGezi, useGeziler, useGezilerIle, useSehirler, useSehirRehberi, useSehirYerleri, useTumYerler, useYerRehberi } from '../sorgular';
import { TaslakGorunur } from '../yayin';
import { hazirOzetiGetir } from '@/features/paylasim/hazir';

type Satir = Record<string, unknown>;

const GECMIS = '2026-01-01T00:00:00.000Z';
const GELECEK = '2099-01-01T00:00:00.000Z';

const mockSehirler: Satir[] = [
  { id: 'S1', ad: 'Eskişehir', slug: 'eskisehir', yayin: true },
  { id: 'S2', ad: 'Van', slug: 'van', yayin: false },
];
const mockSehirOf = (id: string) => mockSehirler.find((s) => s.id === id) ?? null;
const gezi = (id: string, sehir_id: string, yayin: boolean, yayin_at: string | null): Satir => ({ id, slug: id, sehir_id, yayin, yayin_at, sira: null, created_at: GECMIS, gezi_gunleri: [] });
const mockGeziler: Satir[] = [
  gezi('yayinda', 'S1', true, null),
  gezi('zamani-gelmis', 'S1', true, GECMIS),
  gezi('taslak', 'S1', false, null),
  gezi('zamanli', 'S1', true, GELECEK),
  gezi('taslak-sehirde', 'S2', true, null),
];
const mockYerler: Satir[] = [
  { id: 'Y1', sehir_id: 'S1', place_id: 'P1', yayin: true, one_cikan_sira: 1, ad: 'a' },
  { id: 'Y2', sehir_id: 'S1', place_id: 'P2', yayin: false, one_cikan_sira: 2, ad: 'b' },
  { id: 'Y3', sehir_id: 'S2', place_id: 'P3', yayin: true, one_cikan_sira: 3, ad: 'c' },
];
const mockRehber: Satir[] = [
  { id: 'R1', sehir_id: 'S1', gizli: false, sira: 1 },
  { id: 'R2', sehir_id: 'S2', gizli: false, sira: 1 },
];

/** Satıra gömülü kayıtları ekler (sehirler, geziler sayısı için ham geziler). */
function mockGenislet(tablo: string, r: Satir): Satir {
  if (tablo === 'geziler' || tablo === 'yerler' || tablo === 'sehir_rehberi') return { ...r, sehirler: mockSehirOf(r.sehir_id as string) };
  if (tablo === 'sehirler') return { ...r, geziler: mockGeziler.filter((g) => g.sehir_id === r.id) };
  return r;
}

const mockYol = (r: Satir, p: string): unknown => p.split('.').reduce<unknown>((o, k) => (o == null ? o : (o as Satir)[k]), r);

/** Yalnız sorgularımızın kullandığı biçim: `yayin_at.is.null,yayin_at.lte.<ISO>`. */
function mockOrKosulu(kosul: string): (r: Satir) => boolean {
  const parcalar = kosul.split(',').map((p) => {
    const [sutun, op, ...deger] = p.split('.');
    const d = deger.join('.');
    return (r: Satir) => (op === 'is' ? r[sutun] == null : op === 'lte' ? r[sutun] != null && String(r[sutun]) <= d : false);
  });
  return (r) => parcalar.some((f) => f(r));
}

const mockSayac = { or: 0 };
jest.mock('@/lib/supabase', () => {
  const kaynak: Record<string, () => Satir[]> = {
    geziler: () => mockGeziler,
    sehirler: () => mockSehirler,
    yerler: () => mockYerler,
    sehir_rehberi: () => mockRehber,
  };
  return {
    supabase: {
      from: (tablo: string) => {
        const suzgecler: ((r: Satir) => boolean)[] = [];
        const gomuluSuzgecler: { tablo: string; f: (r: Satir) => boolean }[] = [];
        let tek: 'single' | 'maybe' | null = null;
        let secim = '';
        const calistir = () => {
          let satirlar = kaynak[tablo]().map((r) => mockGenislet(tablo, r));
          // `sehirler!inner(...)`: şehri olmayan satır düşer; `sehirler.yayin` süzgeci gömülü şehir üzerinden.
          satirlar = satirlar.filter((r) => suzgecler.every((f) => f(r)));
          if (secim.includes('sehirler!inner')) satirlar = satirlar.filter((r) => r.sehirler != null);
          satirlar = satirlar.map((r) => {
            if (tablo !== 'sehirler') return r;
            const g = (r.geziler as Satir[]).filter((x) => gomuluSuzgecler.filter((s) => s.tablo === 'geziler').every((s) => s.f(x)));
            return { ...r, geziler: [{ count: g.length }] };
          });
          if (tek) return { data: satirlar[0] ?? null, error: tek === 'single' && !satirlar[0] ? { code: 'PGRST116' } : null };
          return { data: satirlar, error: null };
        };
        const zincir = {
          select: (s: string) => {
            secim = s;
            return zincir;
          },
          eq: (sutun: string, deger: unknown) => {
            if (tablo === 'sehirler' && sutun.startsWith('geziler.')) {
              const alt = sutun.slice('geziler.'.length);
              gomuluSuzgecler.push({ tablo: 'geziler', f: (r) => r[alt] === deger });
            } else suzgecler.push((r) => mockYol(r, sutun) === deger);
            return zincir;
          },
          or: (kosul: string, secenek?: { referencedTable?: string }) => {
            mockSayac.or++;
            if (secenek?.referencedTable) gomuluSuzgecler.push({ tablo: secenek.referencedTable, f: mockOrKosulu(kosul) });
            else suzgecler.push(mockOrKosulu(kosul));
            return zincir;
          },
          in: (sutun: string, degerler: unknown[]) => {
            suzgecler.push((r) => degerler.includes(r[sutun]));
            return zincir;
          },
          order: () => zincir,
          limit: () => zincir,
          single: () => {
            tek = 'single';
            return zincir;
          },
          maybeSingle: () => {
            tek = 'maybe';
            return zincir;
          },
          then: (coz: (v: unknown) => unknown, red?: (e: unknown) => unknown) => Promise.resolve(calistir()).then(coz, red),
        };
        return zincir;
      },
    },
  };
});

function sarmal(taslak: boolean) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Sarmal({ children }: { children: ReactNode }) {
    return (
      <TaslakGorunur.Provider value={taslak}>
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      </TaslakGorunur.Provider>
    );
  };
}

async function sonuc<T>(kanca: () => { data?: T; isSuccess: boolean; isError: boolean }, taslak = false): Promise<T | undefined> {
  const { result } = renderHook(kanca, { wrapper: sarmal(taslak) });
  await waitFor(() => expect(result.current.isSuccess || result.current.isError).toBe(true));
  return result.current.data;
}

const idler = (x: unknown) => ((x ?? []) as { id: string }[]).map((r) => r.id).sort();

describe('#881 admin hesabında uygulama yalnız yayındaki içeriği okur', () => {
  it('KK3: Keşfet rafları (akış) ve gezi listeleri taslak, zamanı gelmemiş ve yayında olmayan şehrin gezisini döndürmez', async () => {
    expect(idler(await sonuc(() => useKesfetAkisi()))).toEqual(['yayinda', 'zamani-gelmis']);
    expect(idler(await sonuc(() => useGeziler()))).toEqual(['yayinda', 'zamani-gelmis']);
    expect(idler(await sonuc(() => useGezilerIle(['yayinda', 'taslak', 'zamanli', 'taslak-sehirde'])))).toEqual(['yayinda']);
  });

  it('KK3: gezi sayfası slug ile taslağı açmaz', async () => {
    expect(await sonuc(() => useGezi('taslak'))).toBeUndefined();
    expect((await sonuc(() => useGezi('yayinda')))?.id).toBe('yayinda');
  });

  it('KK3: şehir rehberi: şehirler, gezi sayısı, yerler ve rehber bölümleri yalnız yayındakiler', async () => {
    const sehirler = await sonuc(() => useSehirler());
    expect(sehirler?.map((s) => [s.id, s.gezi_sayisi])).toEqual([['S1', 2]]);
    expect(idler(await sonuc(() => useSehirYerleri('S1')))).toEqual(['Y1']);
    expect(idler(await sonuc(() => useTumYerler()))).toEqual(['Y1']);
    expect(idler(await sonuc(() => useSehirRehberi('S1')))).toEqual(['R1']);
    expect(await sonuc(() => useSehirRehberi('S2'))).toEqual([]);
    expect(await sonuc(() => useYerRehberi('P2'))).toBeNull();
    expect(await sonuc(() => useYerRehberi('P3'))).toBeNull();
  });

  it('KK3: paylaşılan hazır gezi linki taslağı açmaz', async () => {
    expect(await hazirOzetiGetir('taslak')).toBeNull();
    expect(await hazirOzetiGetir('zamanli')).toBeNull();
    expect(await hazirOzetiGetir('taslak-sehirde')).toBeNull();
    expect(await hazirOzetiGetir('yayinda')).not.toBeNull();
  });

  it('KK2: BO kabuğunda (TaslakGorunur) taslaklar görünmeye devam eder', async () => {
    expect(idler(await sonuc(() => useGeziler(), true))).toEqual(['taslak', 'taslak-sehirde', 'yayinda', 'zamani-gelmis', 'zamanli']);
    expect(idler(await sonuc(() => useSehirYerleri('S2'), true))).toEqual(['Y3']);
    expect((await sonuc(() => useSehirler(), true))?.length).toBe(2);
    expect(idler(await sonuc(() => useSehirRehberi('S2'), true))).toEqual(['R2']);
  });
});
