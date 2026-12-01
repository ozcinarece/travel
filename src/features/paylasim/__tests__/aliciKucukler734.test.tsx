// #734: alıcı ekranı küçükleri. KK1: adı çözülemeyen durak "Durak N · tür" kalır; "Giriş yapınca…" satırı yalnız girişle
// adı çözülebilecek adsız durak varsa adları söyler. KK3: açılış sayacı ikinci kez artmaz (oturum hazır olmadan özet
// gitmez; web'de erken özetin yetkisi uyuşmasa da sonucu kullanılır; davet özeti sayaçsız, `uye` için yeniden ister).
// KK4: `[token].tsx` yorumu "oturum başına". Adlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement, type ReactNode } from 'react';

import { AliciGovdesi } from '@/components/paylasim/AliciEkrani';
import { useDavetOzeti } from '@/features/davet/sorgular';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';

import { adsizDurakVar, usePaylasimOzeti, type AcikPaylasimOzeti, type PaylasimDuragi } from '../alici';

const mockRpc = jest.fn(async (_ad: string, _p: object): Promise<{ data: unknown; error: unknown }> => ({ data: { kapali: true }, error: null }));
const mockInvoke = jest.fn(async () => ({ data: { yerler: [] }, error: null }));
let mockErken: { data: unknown; yetkiUyuyor: boolean } | null = null;

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (ad: string, p: object) => mockRpc(ad, p),
    functions: { invoke: () => mockInvoke() },
    auth: { getSession: async () => ({ data: { session: null } }) },
  },
}));
jest.mock('@/lib/erkenOzet', () => ({ erkenOzetiAl: async () => mockErken }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('@/components/seyahatler/SeyahatKapagi', () => ({ SeyahatKapagi: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: jest.fn() }));

const TOKEN = 'A'.repeat(24);
const durak = (p: Partial<PaylasimDuragi>): PaylasimDuragi => ({ ad: null, tur: 'cafe', dakika: 60, lat: 39.7, lng: 30.5, ...p });
const ozet = (duraklar: PaylasimDuragi[]): AcikPaylasimOzeti => ({
  kapali: false,
  id: 'P-734',
  paylasan: 'Deniz',
  ad: null,
  sehir: 'Deneme',
  gun_sayisi: 1,
  durak_sayisi: duraklar.length,
  kisi_sayisi: 2,
  gunler: [{ gun: 1, duraklar }],
});

const acik: { unmount: () => void; qc: QueryClient }[] = [];
function sarmal() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Sarmal = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
  return { qc, Sarmal };
}
afterEach(() => {
  for (const a of acik.splice(0)) {
    a.unmount();
    a.qc.clear();
  }
});
beforeEach(() => {
  mockRpc.mockClear();
  mockInvoke.mockClear();
  mockErken = null;
});

describe('#734 KK1 adı çözülemeyen durak', () => {
  it('girişlide place_id\'si olmayan durak "Durak N · tür" kalır, places-light isteği gitmez', async () => {
    const { qc, Sarmal } = sarmal();
    const r = render(
      <Sarmal>
        <AliciGovdesi kapakKimligi={TOKEN} o={ozet([durak({ place_id: null })])} canliAd={() => null} haritaIzni={async () => false} onAl={() => undefined} alMesgul={false} alHata={false} />
      </Sarmal>,
    );
    acik.push({ unmount: r.unmount, qc });
    expect(screen.getByText(t('paylasim.durakNo', { n: 1 }))).toBeTruthy();
    expect(screen.getByText(kategoriEtiketi('cafe'))).toBeTruthy();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('"Giriş yapınca…" satırı: çözülebilir adsız durak varsa girisNotAdlar, yoksa girisNot', () => {
    // Girişsiz özet place_id taşımaz (alan yok): adsız durak girişle çözülebilir.
    expect(adsizDurakVar(ozet([durak({}), durak({ ad: 'Deneme Müzesi' })]))).toBe(true);
    // place_id'si açıkça boş durak çözülemez; yalnız onlar ve adlılar varsa bugünkü metin.
    expect(adsizDurakVar(ozet([durak({ place_id: null }), durak({ place_id: '' }), durak({ ad: 'Deneme Müzesi' })]))).toBe(false);
    expect(adsizDurakVar(ozet([durak({ ad: 'Deneme Müzesi' })]))).toBe(false);

    const { qc, Sarmal } = sarmal();
    const r = render(
      <Sarmal>
        <AliciGovdesi kapakKimligi={TOKEN} o={ozet([durak({ place_id: null }), durak({ ad: 'Deneme Müzesi' })])} canliAd={() => null} haritaIzni={async () => false} onAl={() => undefined} alMesgul={false} alHata={false} />
      </Sarmal>,
    );
    acik.push({ unmount: r.unmount, qc });
    expect(screen.getByText(t('paylasim.girisNot'))).toBeTruthy();
    expect(screen.queryByText(t('paylasim.girisNotAdlar'))).toBeNull();
  });
});

describe('#734 KK3 açılış bir kez sayılır', () => {
  it('token linkinde oturum hazır olmadan özet gitmez; hazır olunca tek istek', async () => {
    const { qc, Sarmal } = sarmal();
    const h = renderHook(({ hesapli, hazir }: { hesapli: boolean; hazir: boolean }) => usePaylasimOzeti(TOKEN, hesapli, hazir), {
      wrapper: Sarmal,
      initialProps: { hesapli: false, hazir: false },
    });
    acik.push({ unmount: h.unmount, qc });
    await new Promise((coz) => setTimeout(coz, 20));
    expect(mockRpc).not.toHaveBeenCalled();
    // Oturum gelir: girişli. Anahtar artık değişmez, özet bir kez gider.
    h.rerender({ hesapli: true, hazir: true });
    await waitFor(() => expect(h.result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('paylasim_ozeti', { p_token: TOKEN });
  });

  it('web: erken özetin yetkisi uyuşmasa da paylaşım özeti onu kullanır, ikinci istek (ikinci sayım) yok', async () => {
    mockErken = { data: ozet([durak({})]), yetkiUyuyor: false };
    const { qc, Sarmal } = sarmal();
    const h = renderHook(() => usePaylasimOzeti(TOKEN, true, true), { wrapper: Sarmal });
    acik.push({ unmount: h.unmount, qc });
    await waitFor(() => expect(h.result.current.isSuccess).toBe(true));
    expect(h.result.current.data).toMatchObject({ id: 'P-734' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('davet özeti (sayaçsız): yetki uyuşursa erken sonuç, uyuşmazsa `uye` doğru olsun diye yeniden istenir', async () => {
    mockErken = { data: { trip_id: 'T', uye: false }, yetkiUyuyor: true };
    const a = sarmal();
    const h1 = renderHook(() => useDavetOzeti('Ab3dE5gH'), { wrapper: a.Sarmal });
    acik.push({ unmount: h1.unmount, qc: a.qc });
    await waitFor(() => expect(h1.result.current.isSuccess).toBe(true));
    expect(mockRpc).not.toHaveBeenCalled();

    mockErken = { data: { trip_id: 'T', uye: false }, yetkiUyuyor: false };
    mockRpc.mockResolvedValueOnce({ data: { trip_id: 'T', uye: true }, error: null });
    const b = sarmal();
    const h2 = renderHook(() => useDavetOzeti('Ab3dE5gH'), { wrapper: b.Sarmal });
    acik.push({ unmount: h2.unmount, qc: b.qc });
    await waitFor(() => expect(h2.result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(h2.result.current.data).toMatchObject({ uye: true });
  });
});

describe('#734 KK4', () => {
  it('`[token].tsx` başındaki yorum "oturum başına en çok 1 istek" der', () => {
    const kaynak = readFileSync(path.join(__dirname, '../../../app/r/g/[token].tsx'), 'utf8');
    const bas = kaynak.split('\nimport ')[0];
    expect(bas).toContain('oturum başına en çok 1 istek');
    expect(bas).not.toContain('açılış başına');
  });
});
