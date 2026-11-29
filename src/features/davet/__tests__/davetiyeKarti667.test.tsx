// #667 KK2: linki açan kişide (web davet sayfası) "Planın hazır" davetiye kartının aynısı. Çubuklar uygulamanın yazdığı kart
// sayılarından (eski ya da yoksa süre toplamı yedeği); kart sayıları yalnız değişince ve yalnız sayılarla yazılır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook, screen } from '@testing-library/react-native';

import { DavetiyeKarti } from '@/components/plan/DavetiyeKarti';
import { davetiyeKartiModeli } from '@/features/davet/davetiyeKarti';
import { KART_YAZMA_BEKLEMESI_MS, useDavetiyeKartiniYaz } from '@/features/davet/sorgular';
import { davetiyeKartGunleri, hazirCubuklari, ozetCubuklari } from '@/features/plan/planHazir';
import { t } from '@/i18n';
import type { DavetOzeti } from '@/lib/tipler';
import { gunRengi } from '@/theme';

const mockRpc = jest.fn(async (..._a: unknown[]) => ({ error: null as unknown }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);


const ozet = (ek: Partial<DavetOzeti> = {}): DavetOzeti => ({
  trip_id: 'T1',
  name: 'İzmir Kaçamağı',
  city_label: 'İzmir',
  start_date: '2027-01-07',
  end_date: '2027-01-09',
  member_count: 2,
  place_count: 6,
  day_count: 3,
  inviter_name: 'Ece',
  inviter_photo: null,
  uye: false,
  gunler: [
    { index: 1, date: '2027-01-07', durak: 4, etkin: 4, dakika: 240 },
    { index: 2, date: '2027-01-08', durak: 2, etkin: 2, dakika: 120 },
    { index: 3, date: '2027-01-09', durak: 0, etkin: 0, dakika: 0 },
  ],
  kart: [
    { index: 1, durak: 4, saat: 5, oran: 0.625, hepsi_atlandi: false },
    { index: 2, durak: 3, saat: 4, oran: 0.5, hepsi_atlandi: false },
  ],
  kapak_url: 'https://upload.wikimedia.org/izmir.jpg',
  kapak_atif: { yazar: 'Y', lisans: 'CC BY-SA 4.0' },
  ...ek,
});

describe('#667 KK2 davetiye kartı (linki açan kişi)', () => {
  it('uygulamadaki kartla aynı çubuklar: kart sayıları; kart eskiyse süre toplamı; durağı olmayan gün "Boş"', () => {
    const c = ozetCubuklari(ozet().gunler, ozet().kart);
    expect(c.map((x) => x.alt)).toEqual(['4 durak · 5 sa', '2 durak · 2 sa', 'Boş']);
    expect(c[0]).toMatchObject({ etiket: '1. gün', oran: 0.625, renk: gunRengi(1), bos: false });
    // 2. günün kartı 3 durak diyor, şimdi 2 atlanmamış durak var: kart eski, yedek (120 dk → 2 sa, %25).
    expect(c[1].oran).toBe(0.25);
    expect(c[2]).toMatchObject({ bos: true, oran: 0 });
  });

  it('kart hiç yoksa yedek; hepsi atlanan gün "Hepsi atlandı"; uygulamanın yazdığı sayılarla gidiş-dönüş aynı', () => {
    const c = ozetCubuklari([{ index: 1, durak: 2, etkin: 0, dakika: 0 }, { index: 2, durak: 1, etkin: 1, dakika: 45 }], null);
    expect(c.map((x) => x.alt)).toEqual([t('plan.hepsiAtlandi'), '1 durak · 1 sa']);
    // Uygulama (KK1) → sunucu → web: aynı metinler ve dolgu.
    const tempolar = new Map([['g1', { durakSayisi: 4, baslangic: '09:30', bitis: '14:25' }]]);
    const uygulama = hazirCubuklari([{ id: 'g1', index: 1 }, { id: 'g2', index: 2 }], tempolar, (id) => (id === 'g1' ? 4 : 0));
    const web = ozetCubuklari([{ index: 1, durak: 4, etkin: 4, dakika: 180 }, { index: 2, durak: 0, etkin: 0, dakika: 0 }], davetiyeKartGunleri(uygulama));
    expect(web.map((x) => [x.alt, Math.round(x.oran * 100), x.bos])).toEqual(uygulama.map((x) => [x.alt, Math.round(x.oran * 100), x.bos]));
    // Sunucuya yalnız sayılar gider.
    expect(Object.keys(davetiyeKartGunleri(uygulama)[0]).sort()).toEqual(['durak', 'hepsi_atlandi', 'index', 'oran', 'saat']);
  });

  it('kart: kapak, ad, "tarih · N gün", davet eden ve boş gün metni', () => {
    const m = davetiyeKartiModeli(ozet());
    expect(m.kapak).toEqual({ uri: 'https://upload.wikimedia.org/izmir.jpg', atif: { yazar: 'Y', lisans: 'CC BY-SA 4.0', kaynak_url: null } });
    expect(m.ad).toBe('İzmir Kaçamağı');
    expect(m.tarih).toBe('7–9 Ocak · 3 gün');
    expect(m.davetEden?.metin).toBe("Ece seni İzmir'e çağırıyor");
    expect(m.bosMetni).toBe('3. günü birlikte dolduralım');
    expect(davetiyeKartiModeli(ozet({ inviter_name: null, kapak_url: null })).davetEden).toBeNull();
    expect(davetiyeKartiModeli(ozet({ kapak_url: null })).kapak).toEqual({ uri: null, atif: null });

    render(<DavetiyeKarti {...m} />);
    expect(screen.getByText("Ece seni İzmir'e çağırıyor")).toBeTruthy();
    expect(screen.getByTestId('hazir-bos-3')).toBeTruthy();
    expect(screen.getByTestId('hazir-dolgu-1').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ width: '63%' })]));
  });
});

describe('#667 KK2 kart sayılarının yazılması', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRpc.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const gunler = [{ index: 1, durak: 4, saat: 5, oran: 0.625, hepsi_atlandi: false }];

  it('plan otururken yazmaz; oturunca bir kez yazar; aynı kart ikinci kez gitmez, değişince yeniden', async () => {
    const { rerender } = renderHook((p: { g: typeof gunler; hazir: boolean }) => useDavetiyeKartiniYaz('T9', p.g, p.hazir), { initialProps: { g: gunler, hazir: false } });
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS * 2));
    expect(mockRpc).not.toHaveBeenCalled();
    rerender({ g: gunler, hazir: true });
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('davetiye_karti_yaz', { seyahat: 'T9', gunler });
    rerender({ g: [...gunler], hazir: true });
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const yeni = [{ ...gunler[0], durak: 5, saat: 6, oran: 0.75 }];
    rerender({ g: yeni, hazir: true });
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS));
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it('art arda değişimde yalnız son hal yazılır; hata olursa bir sonraki açılışta yeniden denenir', async () => {
    mockRpc.mockResolvedValueOnce({ error: { message: 'ağ' } });
    const a = [{ ...gunler[0], durak: 1 }];
    const b = [{ ...gunler[0], durak: 2 }];
    const { rerender, unmount } = renderHook((p: { g: typeof gunler }) => useDavetiyeKartiniYaz('T8', p.g, true), { initialProps: { g: a } });
    rerender({ g: b });
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenLastCalledWith('davetiye_karti_yaz', { seyahat: 'T8', gunler: b });
    unmount();
    renderHook(() => useDavetiyeKartiniYaz('T8', b, true));
    await act(async () => jest.advanceTimersByTime(KART_YAZMA_BEKLEMESI_MS));
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
});
