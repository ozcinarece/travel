// #1151 (sihirbaz "Neleri görmek istersin?"): KK2 konumu boş il satırının adına dokununca konum "+ Ekle" ile aynı yoldan
// (`ilYeriEklemeMekani` → `ilYeriKonumu`) çözülür ve mekan paneli açılır; sürerken satırda "+ Ekle"nin çarkı; satır başına en
// çok 1 places-light isteği (ikinci dokunuş ve sonraki "+ Ekle" ortak önbellekten); çözülemezse eklemedeki hata metni.
// KK3 satırın tipi boşsa Google'ın birincil tipi. KK4 `degistir` çift dokunuş kilidi: hızlı çift dokunuşta tek `insert`.
// Önbellek gerçek (`HafifOnbellek`), yalnız sunucu çağrısı sahte. Yerler sentetik (Google verisi değil).
// #1360: adına dokunuş düşerse "Eklenemedi" değil "Açılamadı" (KK1); çözüm sürerken bir kez "Açılıyor" duyurusu (KK3); yeniden
// dokunuş önbellekteki yer için istek atmaz (KK5).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
type Yeni = { place_id: string; lat: number; lng: number; primary_type: string | null; default_minutes: number };
const mockEkle: { fn: (y: Yeni) => Promise<void> } = { fn: async () => undefined };
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: (y: Yeni) => mockEkle.fn(y) }),
  useMekanSil: () => ({ mutateAsync: async () => undefined }),
}));
// Sunucu (places-light) sahte; önbellek gerçek: aynı kimlik ikinci kez istenmez.
const mockSunucu = jest.fn(async (_ids: string[], _seviye: string): Promise<HafifYer[]> => []);
jest.mock('@/features/yerler/api', () => {
  const asil = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  const { HafifOnbellek } = jest.requireActual<typeof import('@/features/yerler/hafifOnbellek')>('@/features/yerler/hafifOnbellek');
  return { ...asil, hafifOnbellek: new HafifOnbellek((ids, seviye) => mockSunucu(ids, seviye)) };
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
const hafif = (id: string, lat: number, lng: number): HafifYer => ({ place_id: id, ad: '', lat, lng, primary_type: 'museum', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null });
// 1 konumlu, 4 ve 5 konumsuz.
const YERLER = [yer(1, true), yer(4, false), yer(5, false)];
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;

const yazilan: Yeni[] = [];
function Kap({ onHata, onAc, panelAcik }: { onHata: (m: string | null) => void; onAc: (m: OnerilenMekan) => void; panelAcik?: boolean }) {
  const [havuz, setHavuz] = useState<{ id: string; place_id: string; lat: number; lng: number; primary_type: null; default_minutes: number }[]>([]);
  useEffect(() => {
    mockEkle.fn = async (y) => {
      yazilan.push(y);
      await new Promise((r) => setTimeout(r, 300));
      setHavuz((h) => [...h, { id: `m-${y.place_id}`, place_id: y.place_id, lat: y.lat, lng: y.lng, primary_type: null, default_minutes: 60 }]);
    };
  }, []);
  return <AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={havuz as never} ilAdi="Bolu" onHata={onHata} onAc={onAc} panelAcik={panelAcik} listeHazir />;
}

function olc() {
  const kap = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => kap.props.onLayout({ nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } } }));
}
const ekleDugmesi = (n: number) => screen.getByLabelText(t('ilOneri.ekle', { ad: `Deneme Yeri ${n}` }));
const mesgulMu = (n: number) => !!ekleDugmesi(n).props.accessibilityState?.busy;
const adinaDokun = (n: number) => fireEvent(screen.getByTestId(`satir-test-yer-${n}`), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
const bekle = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const istenen = (id: string) => mockSunucu.mock.calls.filter((c) => c[0].includes(id)).length;

beforeEach(() => {
  jest.useFakeTimers();
  hafifOnbellek.temizle();
  mockSunucu.mockReset();
  yazilan.length = 0;
  mockSunucu.mockImplementation(async (ids) => ids.map((id) => hafif(id, 40.46, 31.2)));
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#1151 KK2 · KK3: konumsuz satırın adına dokunuş', () => {
  it('konum çözülür ve panel o konumla açılır; tipi boş satıra Google tipi; tek istek', async () => {
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    render(<Kap onHata={jest.fn()} onAc={onAc} />);
    olc();
    adinaDokun(4);
    await bekle(50);
    expect(onAc).toHaveBeenCalledTimes(1);
    expect(onAc.mock.calls[0][0]).toMatchObject({ place_id: 'test-yer-4', lat: 40.46, lng: 31.2, primary_type: 'museum', neden: 'rehber' });
    expect(istenen('test-yer-4')).toBe(1);
    expect(yazilan).toHaveLength(0);
  });

  it('ikinci dokunuş ve sonraki "+ Ekle" önbellekten (satır başına tek istek); eklenen kayıt Google tipiyle', async () => {
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    render(<Kap onHata={jest.fn()} onAc={onAc} />);
    olc();
    adinaDokun(4);
    await bekle(50);
    adinaDokun(4);
    await bekle(50);
    expect(onAc).toHaveBeenCalledTimes(2);
    fireEvent.press(ekleDugmesi(4));
    await bekle(400);
    expect(yazilan).toEqual([expect.objectContaining({ place_id: 'test-yer-4', lat: 40.46, lng: 31.2, primary_type: 'museum' })]);
    expect(istenen('test-yer-4')).toBe(1);
  });

  it('çözüm sürerken satırda "+ Ekle"nin çarkı; çift dokunuşta tek istek ve tek panel', async () => {
    let coz: (y: HafifYer[]) => void = () => undefined;
    mockSunucu.mockImplementation((_ids) => new Promise((r) => (coz = r)));
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    render(<Kap onHata={jest.fn()} onAc={onAc} />);
    olc();
    adinaDokun(4);
    adinaDokun(4);
    await bekle(10);
    expect(mesgulMu(4)).toBe(true);
    expect(onAc).not.toHaveBeenCalled();
    await act(async () => {
      coz([hafif('test-yer-4', 40.46, 31.2)]);
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(onAc).toHaveBeenCalledTimes(1);
    expect(mesgulMu(4)).toBe(false);
    expect(istenen('test-yer-4')).toBe(1);
  });

  it('çözülemezse panel açılmaz; #1360 KK1: "Açılamadı" metni çıkar, çark durur', async () => {
    mockSunucu.mockImplementation(async () => []);
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    const onHata = jest.fn();
    render(<Kap onHata={onHata} onAc={onAc} />);
    olc();
    adinaDokun(5);
    await bekle(50);
    expect(onAc).not.toHaveBeenCalled();
    expect(onHata).toHaveBeenLastCalledWith(t('sihirbaz.onerilenler.acHata'));
    expect(onHata).not.toHaveBeenCalledWith(t('sihirbaz.onerilenler.ekleHata'));
    expect(mesgulMu(5)).toBe(false);
  });

  it('KK1: konumlu satırın adına dokunuş istek atmadan paneli açar', async () => {
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    render(<Kap onHata={jest.fn()} onAc={onAc} />);
    olc();
    adinaDokun(1);
    await bekle(50);
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'test-yer-1', lat: 40.95, lng: 31.75 }));
    expect(mockSunucu).not.toHaveBeenCalled();
  });
});

describe('#1151 KK4: "+ Ekle" çift dokunuş kilidi', () => {
  it('hızlı çift dokunuşta (ikinci dokunuş çizimden önce) tek insert', async () => {
    render(<Kap onHata={jest.fn()} onAc={jest.fn()} />);
    olc();
    const d = ekleDugmesi(1);
    act(() => {
      fireEvent.press(d);
      fireEvent.press(d);
    });
    await bekle(400);
    expect(yazilan.map((y) => y.place_id)).toEqual(['test-yer-1']);
  });

  it('konumsuz satırda da: çift dokunuş tek istek, tek insert', async () => {
    render(<Kap onHata={jest.fn()} onAc={jest.fn()} />);
    olc();
    const d = ekleDugmesi(4);
    act(() => {
      fireEvent.press(d);
      fireEvent.press(d);
    });
    await bekle(400);
    expect(yazilan.map((y) => y.place_id)).toEqual(['test-yer-4']);
    expect(istenen('test-yer-4')).toBe(1);
  });
});

describe('#1151 öz-inceleme: geç çözülen satır yeni paneli ezmez', () => {
  it('A çözülürken B açılırsa, A çözülünce A açılmaz (son panel B)', async () => {
    let coz: (y: HafifYer[]) => void = () => undefined;
    mockSunucu.mockImplementation((_ids) => new Promise((r) => (coz = r)));
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    render(<Kap onHata={jest.fn()} onAc={onAc} />);
    olc();
    adinaDokun(4);
    await bekle(10);
    adinaDokun(1);
    await act(async () => {
      coz([hafif('test-yer-4', 40.46, 31.2)]);
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(onAc.mock.calls.map((c) => c[0].place_id)).toEqual(['test-yer-1']);
    expect(mesgulMu(4)).toBe(false);
  });

  it('A çözülürken açılan panel kapatılırsa, A çözülünce panel açılmaz', async () => {
    let coz: (y: HafifYer[]) => void = () => undefined;
    mockSunucu.mockImplementation((_ids) => new Promise((r) => (coz = r)));
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    const r = render(<Kap onHata={jest.fn()} onAc={onAc} panelAcik={false} />);
    olc();
    adinaDokun(4);
    await bekle(10);
    // Başka bir yol (ör. haritadaki yer) paneli açıp kapattı.
    r.rerender(<Kap onHata={jest.fn()} onAc={onAc} panelAcik />);
    r.rerender(<Kap onHata={jest.fn()} onAc={onAc} panelAcik={false} />);
    await act(async () => {
      coz([hafif('test-yer-4', 40.46, 31.2)]);
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(onAc).not.toHaveBeenCalled();
  });
});

describe('#1360: adına dokunuşun hatası, duyurusu ve yeniden denemesi', () => {
  it('KK1 · KK5: sunucu hatasında "Açılamadı"; yeniden dokunuş paneli açar (eklemez), deneme başına tek istek; sonra önbellekten', async () => {
    mockSunucu.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 502 } });
    });
    const onAc = jest.fn<(m: OnerilenMekan) => void>();
    const onHata = jest.fn();
    render(<Kap onHata={onHata} onAc={onAc} />);
    olc();
    adinaDokun(4);
    await bekle(50);
    expect(onAc).not.toHaveBeenCalled();
    expect(onHata).toHaveBeenLastCalledWith(t('sihirbaz.onerilenler.acHata'));
    expect(istenen('test-yer-4')).toBe(1);
    adinaDokun(4);
    await bekle(50);
    expect(onAc).toHaveBeenCalledTimes(1);
    expect(onHata).toHaveBeenLastCalledWith(null);
    expect(istenen('test-yer-4')).toBe(2);
    adinaDokun(4);
    await bekle(50);
    expect(onAc).toHaveBeenCalledTimes(2);
    expect(istenen('test-yer-4')).toBe(2);
    expect(yazilan).toHaveLength(0);
  });

  it('KK3: çözüm sürerken bir kez "Açılıyor"; konumlu satırda duyuru yok', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    try {
      let coz: (y: HafifYer[]) => void = () => undefined;
      mockSunucu.mockImplementation((_ids) => new Promise((r) => (coz = r)));
      render(<Kap onHata={jest.fn()} onAc={jest.fn()} />);
      olc();
      const aciliyor = () => duyur.mock.calls.filter((c) => c[0] === t('kesfet.v24.satirAciliyor')).length;
      adinaDokun(1);
      await bekle(10);
      expect(aciliyor()).toBe(0);
      adinaDokun(4);
      adinaDokun(4);
      await bekle(10);
      expect(aciliyor()).toBe(1);
      await act(async () => {
        coz([hafif('test-yer-4', 40.46, 31.2)]);
        await jest.advanceTimersByTimeAsync(10);
      });
      expect(aciliyor()).toBe(1);
    } finally {
      duyur.mockRestore();
    }
  });
});
