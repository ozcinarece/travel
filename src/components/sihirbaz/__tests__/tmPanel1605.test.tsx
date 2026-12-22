// #1605 (#1151 KK2–KK4 · #1360 geri geldi): Kur v52 "Tripmate önerileri" adımında konumu boş il satırının adına dokununca konum
// "+ Seç" ile aynı ortak hafif önbellekten çözülür ve mekan paneli açılır. Satır başına en çok 1 `places-light`, çift dokunuş
// kilidi, "Açılıyor" duyurusu, hata olursa "Açılamadı. Tekrar dene.", geç dönen sonuç açık paneli ezmez.
// Yerler sentetik (ad ve konum elle yazılmış, Google verisi değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { AdimTripmateOnerileri } from '@/components/sihirbaz/AdimTripmateOnerileri';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import { GunlukSinir, hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: async () => undefined }),
  useMekanSil: () => ({ mutateAsync: async () => undefined }),
}));
/** Google'a giden istek sayısı (önbellek kaçırınca); önbelleğin kendisi gerçek. */
const mockAg = jest.fn<(ids: string[]) => Promise<Record<string, HafifYer>>>();
jest.mock('@/features/yerler/api', () => {
  const asil = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  const bellek = new Map<string, HafifYer>();
  const onbellek = Object.assign(Object.create(Object.getPrototypeOf(asil.hafifOnbellek)), asil.hafifOnbellek, {
    getirHepsi: async (ids: string[]) => {
      const eksik = ids.filter((id) => !bellek.has(id));
      if (eksik.length) for (const [k, v] of Object.entries(await mockAg(eksik))) bellek.set(k, v);
      return Object.fromEntries(ids.filter((id) => bellek.has(id)).map((id) => [id, bellek.get(id)!]));
    },
    __temizle: () => bellek.clear(),
  });
  return { ...asil, hafifOnbellek: onbellek };
});

const yer = (n: number, konumlu: boolean): IlYeri => ({
  id: `y${n}`,
  sira: n,
  ad: `Deneme Yeri ${n}`,
  kategori: 'doga',
  ilce: 'Merkez',
  merkeze_km: n,
  neden: null,
  place_id: `test-yer-${n}`,
  primary_type: null,
  lat: konumlu ? 40.7 + n * 0.25 : null,
  lng: konumlu ? 31.5 + n * 0.25 : null,
});
const hafif = (id: string, lat: number, lng: number): HafifYer => ({ place_id: id, ad: '', lat, lng, primary_type: null, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null });
const YERLER = [yer(1, true), yer(4, false), yer(5, false)];
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;

const ac = (n: number) => screen.getByTestId(`tm-ac-y${n}`);
const bekle = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
/** Ağ isteği `ms` sonra döner. */
const gecikmeli = (ms: number, sonuc: (ids: string[]) => Record<string, HafifYer>) => (ids: string[]) => new Promise<Record<string, HafifYer>>((r) => setTimeout(() => r(sonuc(ids)), ms));
const konumla = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, hafif(id, 40.46, 31.2)]));

function ciz(p: { onAc?: jest.Mock; onHata?: jest.Mock; panelAcik?: boolean } = {}) {
  const onAc = p.onAc ?? jest.fn();
  const onHata = p.onHata ?? jest.fn();
  const el = (panelAcik: boolean) => <AdimTripmateOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={[]} onHata={onHata} onAc={onAc} panelAcik={panelAcik} />;
  const r = render(el(!!p.panelAcik));
  return { onAc, onHata, panel: (acik: boolean) => r.rerender(el(acik)) };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockAg.mockReset();
  (hafifOnbellek as unknown as { __temizle: () => void }).__temizle();
  mockAg.mockImplementation(gecikmeli(200, konumla));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1605: konumu boş satırın adı mekan panelini açar', () => {
  it('konumlu satır istek olmadan hemen açılır', () => {
    const { onAc } = ciz();
    fireEvent.press(ac(1));
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'test-yer-1', lat: 40.95 }));
    expect(mockAg).not.toHaveBeenCalled();
  });

  it('konumu boş satır: ad düğme rolünde; konum ortak önbellekten çözülür, panel o konumla açılır', async () => {
    const { onAc } = ciz();
    expect(ac(4).props.accessibilityRole).toBe('button');
    fireEvent.press(ac(4));
    expect(onAc).not.toHaveBeenCalled();
    await bekle(300);
    expect(onAc).toHaveBeenCalledTimes(1);
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'test-yer-4', lat: 40.46, lng: 31.2 }));
    expect(mockAg.mock.calls).toEqual([[['test-yer-4']]]);
  });

  it('satır başına en çok 1 istek: çift dokunuş yok sayılır, yeniden açma ve "+ Seç" önbellekten', async () => {
    const { onAc } = ciz();
    fireEvent.press(ac(4));
    fireEvent.press(ac(4));
    fireEvent.press(screen.getByTestId('tm-sec-y4'));
    await bekle(300);
    expect(onAc).toHaveBeenCalledTimes(1);
    fireEvent.press(ac(4));
    await bekle(300);
    expect(onAc).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByTestId('tm-sec-y4'));
    await bekle(300);
    expect(mockAg).toHaveBeenCalledTimes(1);
  });

  it('çözüm sürerken "Seç" çarkı ve bir kez "Açılıyor" duyurusu', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    // jest-expo'nun hazır taklidi önceki testlerin çağrılarını taşır.
    duyur.mockClear();
    ciz();
    fireEvent.press(ac(4));
    await bekle(0);
    expect(screen.getByTestId('tm-sec-y4').props.accessibilityState?.busy).toBe(true);
    expect(ac(4).props.accessibilityState?.busy).toBe(true);
    expect(duyur.mock.calls.filter((c) => c[0] === t('kesfet.v24.satirAciliyor'))).toHaveLength(1);
    await bekle(300);
    expect(screen.getByTestId('tm-sec-y4').props.accessibilityState?.busy).toBe(false);
    expect(duyur.mock.calls.filter((c) => c[0] === t('kesfet.v24.satirAciliyor'))).toHaveLength(1);
  });

  it('çözülemezse "Açılamadı. Tekrar dene." (Eklenemedi değil); günlük sınırda sınır metni', async () => {
    mockAg.mockImplementation(gecikmeli(100, () => ({})));
    const { onAc, onHata } = ciz();
    fireEvent.press(ac(4));
    await bekle(200);
    expect(onAc).not.toHaveBeenCalled();
    expect(onHata).toHaveBeenLastCalledWith(t('sihirbaz.onerilenler.acHata'));
    expect(t('sihirbaz.onerilenler.acHata')).toBe('Açılamadı. Tekrar dene.');
    mockAg.mockImplementation(async () => {
      throw new GunlukSinir();
    });
    fireEvent.press(ac(5));
    await bekle(50);
    expect(onHata).toHaveBeenLastCalledWith(t('kesfet.v24.satirSinir'));
  });

  it('geç dönen sonuç sonradan açılan paneli ezmez', async () => {
    const { onAc } = ciz();
    fireEvent.press(ac(4));
    fireEvent.press(ac(1));
    expect(onAc).toHaveBeenLastCalledWith(expect.objectContaining({ place_id: 'test-yer-1' }));
    await bekle(300);
    expect(onAc).toHaveBeenCalledTimes(1);
  });

  it('beklerken panel açılıp kapanırsa geç sonuç paneli açmaz', async () => {
    const { onAc, panel } = ciz();
    fireEvent.press(ac(4));
    panel(true);
    panel(false);
    await bekle(300);
    expect(onAc).not.toHaveBeenCalled();
  });

  it('geride kalan isteğin hatası sonradan açılan panelin üstüne yazılmaz', async () => {
    mockAg.mockImplementation(gecikmeli(200, () => ({})));
    const { onAc, onHata } = ciz();
    fireEvent.press(ac(4));
    fireEvent.press(ac(1));
    await bekle(300);
    expect(onAc).toHaveBeenCalledTimes(1);
    expect(onHata).not.toHaveBeenCalledWith(t('sihirbaz.onerilenler.acHata'));
  });

  it('istek sürerken adım kapanırsa (unmount) panel ve hata çağrılmaz', async () => {
    const onAc = jest.fn();
    const onHata = jest.fn();
    const r = render(<AdimTripmateOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={[]} onHata={onHata} onAc={onAc} />);
    fireEvent.press(ac(4));
    onHata.mockClear();
    r.unmount();
    await bekle(300);
    expect(onAc).not.toHaveBeenCalled();
    expect(onHata).not.toHaveBeenCalled();
  });
});
