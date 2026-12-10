// #1322: "Hangi güne koyalım?" ile güne eklenen yer günün yolunu en az uzatan yere girer (otomatik, otelsiz günde de).
import { afterAll, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';

import { t } from '@/i18n';

import { useGuneYerlestir } from '../useGuneYerlestir';

jest.mock('@/features/plan/useGunSureleri', () => ({ useGunSureleri: () => new Map() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
const mockAta = jest.fn(async (_: unknown) => ({ order_key: '0' }));
const durak = (id: string, place_ref: string, order_key: string, ek: object = {}) => ({
  id,
  day_id: 'g1',
  place_ref,
  order_key,
  minutes: 60,
  skipped: false,
  arrived_at: null,
  completed_at: null,
  ...ek,
});
// 1. gün: göl (1) → kuzeydeki milli park (2), otelsiz ve otomatik sıra.
let mockDuraklar = [durak('d1', 'gol', 'a'), durak('d2', 'park', 'b')];
let mockGunler: object[] = [{ id: 'g1', index: 1, date: null, order_manual: false, start_stay_id: null, end_stay_id: null }];
let mockOteller: object[] = [];
jest.mock('@/features/gunler/sorgular', () => ({
  useGunler: () => ({ data: mockGunler }),
  useDuraklar: () => ({ data: mockDuraklar, refetch: async () => ({ data: mockDuraklar }) }),
  useDuragaAta: () => ({ mutateAsync: mockAta }),
}));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamaSatirlari: () => ({ data: mockOteller }) }));
// #1348 KK4: saat sabit (UTC öğle) — "bugün" cihaz tarihinden kurulmaz; gece yarısına yakın koşuda modül yüklemesiyle hook
// arasında gün değişip test kararsızlaşmaz. Yalnız Date sahte: zamanlayıcılar gerçek kalır (waitFor ve async akış bozulmaz).
jest.useFakeTimers({
  doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'],
});
jest.setSystemTime(new Date('2026-12-10T12:00:00Z'));
afterAll(() => {
  jest.useRealTimers();
});
// Gezi 14 gün sonra (test kullanıcısı koşusundaki gibi); `mockSeyahat` değişince gezi sırasında.
const gunSonra = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
let mockSeyahat = { start_date: gunSonra(14), end_date: gunSonra(15), tz: 'UTC' };
jest.mock('@/features/seyahatler/sorgular', () => ({ useSeyahat: () => ({ data: mockSeyahat }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: () => ({
    data: [
      { id: 'gol', place_id: 'p-gol', lat: 40.66, lng: 31.6 },
      { id: 'park', place_id: 'p-park', lat: 40.94, lng: 31.6 },
    ],
  }),
  useMekanSil: () => ({ mutateAsync: jest.fn() }),
}));
// Güneydeki ilçe çarşısı.
jest.mock('@/features/gezi/bugunEkle', () => ({ listedekiMekan: async () => ({ id: 'ilce', place_id: 'p-ilce', lat: 40.41, lng: 31.6 }) }));

const ekle = async () => {
  const { result } = renderHook(() => useGuneYerlestir('t1', jest.fn()));
  act(() => result.current.goster({ place_id: 'p-ilce', ad: 'Çarşı', lat: 40.41, lng: 31.6 }));
  const ekran = render(<>{result.current.bildirim(12)}</>);
  fireEvent.press(ekran.getByText(t('guneYerlestir.gun', { n: 1 })));
  await waitFor(() => expect(mockAta).toHaveBeenCalledTimes(1));
  return mockAta.mock.calls[0][0] as { gunId: string; ekleIndeksi?: number };
};

describe('#1322 useGuneYerlestir: en ucuz ekleme', () => {
  it('göl → kuzeydeki park gününe güneydeki ilçe eklenince ilk durak olur (ikinci değil; rota geri dönmez)', async () => {
    mockAta.mockClear();
    expect(await ekle()).toMatchObject({ gunId: 'g1', ekleIndeksi: 0 });
  });
  it('günün başlangıç oteli hesaba girer: kuzeydeki otelden başlayan günde ilçe sona', async () => {
    mockAta.mockClear();
    mockGunler = [{ id: 'g1', index: 1, date: null, order_manual: false, start_stay_id: 's1', end_stay_id: null }];
    mockOteller = [{ id: 's1', trip_id: 't1', place_id: null, lat: 41.0, lng: 31.6, label: 'Ev', takma_ad: null }];
    mockDuraklar = [durak('d2', 'park', 'a'), durak('d1', 'gol', 'b')];
    expect(await ekle()).toMatchObject({ gunId: 'g1', ekleIndeksi: 2 });
  });
  it('tamamlanan durağın önüne girmez', async () => {
    mockAta.mockClear();
    mockGunler = [{ id: 'g1', index: 1, date: null, order_manual: false, start_stay_id: null, end_stay_id: null }];
    mockOteller = [];
    mockDuraklar = [durak('d1', 'gol', 'a', { completed_at: '2026-12-10T08:00:00Z' }), durak('d2', 'park', 'b')];
    expect(await ekle()).toMatchObject({ gunId: 'g1', ekleIndeksi: 1 });
  });
  it('#1339 KK1: gezi sırasında seçilen gün bugün değilse en ucuz yere (dün başlayan gezide 1. gün)', async () => {
    mockAta.mockClear();
    mockDuraklar = [durak('d1', 'gol', 'a'), durak('d2', 'park', 'b')];
    mockSeyahat = { start_date: gunSonra(-1), end_date: gunSonra(2), tz: 'UTC' };
    expect(await ekle()).toMatchObject({ gunId: 'g1', ekleIndeksi: 0 });
  });
  it('#579 KK3 · #1339 KK1: seçilen gün bugünse günün sonuna (ekleIndeksi yok)', async () => {
    mockAta.mockClear();
    mockDuraklar = [durak('d1', 'gol', 'a'), durak('d2', 'park', 'b')];
    mockSeyahat = { start_date: gunSonra(0), end_date: gunSonra(2), tz: 'UTC' };
    const arg = await ekle();
    expect(arg.gunId).toBe('g1');
    expect(arg.ekleIndeksi).toBeUndefined();
  });
});
