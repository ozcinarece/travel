import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

// #675 KK1: Otel sayfası (Modal) kapanınca ayakta kalır; yeniden açılınca ya da "Her gece aynı otel" kapatılınca eski hata satırı görünmez.
// #685 KK1: aynı kural seçim hatası (`gunOteli.secimHata`) ve ad hatası (`program.otelSayfa.adHata`) için de geçerli.
// #685 KK2: istek sürerken sayfa kapanırsa, sonradan reddedilen istek hata satırı yazmaz.
type Yer = { place_id: string; ad: string; lat: number; lng: number; puan: number };
const yer: Yer = { place_id: 'ChIJ-otel', ad: 'Grand Otel', lat: 39.77, lng: 30.52, puan: 4.6 };
const mockHafifYerler = jest.fn<() => Promise<Yer[]>>();
const mockTakmaAdYaz = jest.fn<() => Promise<void>>();

jest.mock('@/components/ui/AltPencere', () => ({ AltPencere: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ui/sayfaCekme', () => {
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SayfaMetinAlani: TextInput };
});
jest.mock('@/features/konaklama/sorgular', () => ({ useOtelTakmaAdi: () => ({ mutateAsync: mockTakmaAdYaz }) }));
jest.mock('@/features/yerler/api', () => ({
  useOtelOnerileri: () => ({ data: [{ place_id: 'ChIJ-otel', ana: 'Grand Otel', ikincil: 'Odunpazarı, Eskişehir', tipler: ['lodging'] }], isFetching: false }),
  hafifYerler: () => mockHafifYerler(),
  yeniOturumJetonu: () => 'oturum',
  placesHatasi: (_: unknown, yedek: string) => yedek,
}));

const seyahat = { id: 's1', start_date: null, end_date: null, city_lat: 39.77, city_lng: 30.52 } as unknown as Seyahat;

function sayfa(acik: boolean, onKaydet: () => Promise<string | null>) {
  return <OtelSayfasi acik={acik} seyahat={seyahat} geceSayisi={3} onKapat={jest.fn()} onSimdiDegil={jest.fn()} onKaydet={onKaydet} onAyriSec={jest.fn()} />;
}

/** Reddedilebilen bekleyen söz: testi isteğin ortasında sayfayı kapatmak için. */
function bekleyen<T>() {
  let reddet: (e: Error) => void = () => {};
  const soz = new Promise<T>((_, r) => {
    reddet = r;
  });
  return { soz, reddet };
}

beforeEach(() => {
  mockHafifYerler.mockReset().mockResolvedValue([yer]);
  mockTakmaAdYaz.mockReset().mockResolvedValue(undefined);
});

async function oteliSec(e: ReturnType<typeof render>) {
  fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.ara')), 'grand');
  await act(async () => {
    fireEvent.press(e.getByText('Grand Otel'));
  });
}

async function hataylaKur() {
  const onKaydet = jest.fn<() => Promise<string | null>>().mockRejectedValue(new Error('ağ'));
  const e = render(sayfa(true, onKaydet));
  await oteliSec(e);
  await act(async () => {
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
  });
  expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  return { ...e, onKaydet };
}

async function secimHatasiylaKur() {
  mockHafifYerler.mockRejectedValue(new Error('ağ'));
  const onKaydet = jest.fn<() => Promise<string | null>>();
  const e = render(sayfa(true, onKaydet));
  await oteliSec(e);
  expect(e.getByText(t('gunOteli.secimHata'))).toBeTruthy();
  return { ...e, onKaydet };
}

async function adHatasiylaKur() {
  mockTakmaAdYaz.mockRejectedValue(new Error('ağ'));
  const onKaydet = jest.fn<() => Promise<string | null>>().mockResolvedValue('stay-1');
  const e = render(sayfa(true, onKaydet));
  await oteliSec(e);
  fireEvent.press(e.getByText(t('program.otelSayfa.adEkle')));
  fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.adEtiket')), 'Teyzemin evi');
  await act(async () => {
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
  });
  expect(e.getByText(t('program.otelSayfa.adHata'))).toBeTruthy();
  return { ...e, onKaydet };
}

type Kurulum = [ad: string, anahtar: string, kur: () => Promise<ReturnType<typeof render> & { onKaydet: () => Promise<string | null> }>];
const kurulumlar: Kurulum[] = [
  ['otel kaydı hatası', 'program.otelSayfa.hata', hataylaKur],
  ['seçim hatası', 'gunOteli.secimHata', secimHatasiylaKur],
  ['ad hatası', 'program.otelSayfa.adHata', adHatasiylaKur],
];

describe('#675 KK1 / #685 KK1: otel sayfasında hata satırı sıfırlanır', () => {
  it.each(kurulumlar)('%s: sayfa kapanıp yeniden açılınca görünmez', async (_ad, anahtar, kur) => {
    const e = await kur();
    e.rerender(sayfa(false, e.onKaydet));
    e.rerender(sayfa(true, e.onKaydet));
    expect(e.queryByText(t(anahtar))).toBeNull();
  });

  it.each(kurulumlar)('%s: "Her gece aynı otel" kapatılınca görünmez', async (_ad, anahtar, kur) => {
    const e = await kur();
    fireEvent(e.getByLabelText(t('program.otelSayfa.hepsiAyni')), 'valueChange', false);
    expect(e.queryByText(t(anahtar))).toBeNull();
    expect(e.getByText(t('program.otelSayfa.geceler'))).toBeTruthy();
  });

  it('otel kaydı hatasında seçim yerinde kalır; yalnız hata satırı kalkar', async () => {
    const e = await hataylaKur();
    e.rerender(sayfa(false, e.onKaydet));
    e.rerender(sayfa(true, e.onKaydet));
    expect(e.getByText('Grand Otel')).toBeTruthy();
  });

  it('sayfa açıkken yeniden çizim hatayı silmez', async () => {
    const e = await hataylaKur();
    e.rerender(sayfa(true, e.onKaydet));
    expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  });
});

describe('#685 KK2: kapanmış sayfaya geç gelen hata yazılmaz', () => {
  it('seçim isteği sürerken kapat → reddet → aç: hata satırı yok', async () => {
    const istek = bekleyen<Yer[]>();
    mockHafifYerler.mockReturnValue(istek.soz);
    const onKaydet = jest.fn<() => Promise<string | null>>();
    const e = render(sayfa(true, onKaydet));
    fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.ara')), 'grand');
    await act(async () => {
      fireEvent.press(e.getByText('Grand Otel'));
    });
    e.rerender(sayfa(false, onKaydet));
    await act(async () => {
      istek.reddet(new Error('ağ'));
    });
    // Kapanma animasyonu sürerken de satır yazılmaz (sahte AltPencere kapalıyken de içeriği çizer).
    expect(e.queryByText(t('gunOteli.secimHata'))).toBeNull();
    e.rerender(sayfa(true, onKaydet));
    expect(e.queryByText(t('gunOteli.secimHata'))).toBeNull();
  });

  it('otel kaydı sürerken kapat → reddet → aç: hata satırı yok', async () => {
    const istek = bekleyen<string | null>();
    const onKaydet = jest.fn<() => Promise<string | null>>().mockReturnValue(istek.soz);
    const e = render(sayfa(true, onKaydet));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    e.rerender(sayfa(false, onKaydet));
    await act(async () => {
      istek.reddet(new Error('ağ'));
    });
    // Kapanma animasyonu sürerken de satır yazılmaz (sahte AltPencere kapalıyken de içeriği çizer).
    expect(e.queryByText(t('program.otelSayfa.hata'))).toBeNull();
    e.rerender(sayfa(true, onKaydet));
    expect(e.queryByText(t('program.otelSayfa.hata'))).toBeNull();
  });

  it('ad yazımı sürerken kapat → reddet → aç: hata satırı yok', async () => {
    const istek = bekleyen<void>();
    mockTakmaAdYaz.mockReturnValue(istek.soz);
    const onKaydet = jest.fn<() => Promise<string | null>>().mockResolvedValue('stay-1');
    const e = render(sayfa(true, onKaydet));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.adEkle')));
    fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.adEtiket')), 'Teyzemin evi');
    await act(async () => {
      fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    });
    e.rerender(sayfa(false, onKaydet));
    await act(async () => {
      istek.reddet(new Error('ağ'));
    });
    // Kapanma animasyonu sürerken de satır yazılmaz (sahte AltPencere kapalıyken de içeriği çizer).
    expect(e.queryByText(t('program.otelSayfa.adHata'))).toBeNull();
    e.rerender(sayfa(true, onKaydet));
    expect(e.queryByText(t('program.otelSayfa.adHata'))).toBeNull();
  });

  it('otel kaydı sürerken kapat → aç → reddet: düğme hâlâ dönerken gelen ret yeni açılışta söylenir', async () => {
    const istek = bekleyen<string | null>();
    const onKaydet = jest.fn<() => Promise<string | null>>().mockReturnValue(istek.soz);
    const e = render(sayfa(true, onKaydet));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    e.rerender(sayfa(false, onKaydet));
    e.rerender(sayfa(true, onKaydet));
    await act(async () => {
      istek.reddet(new Error('ağ'));
    });
    expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  });

  it('sayfa açık kaldıkça geç gelen ret yine hata yazar', async () => {
    const istek = bekleyen<string | null>();
    const onKaydet = jest.fn<() => Promise<string | null>>().mockReturnValue(istek.soz);
    const e = render(sayfa(true, onKaydet));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    await act(async () => {
      istek.reddet(new Error('ağ'));
    });
    expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  });
});
