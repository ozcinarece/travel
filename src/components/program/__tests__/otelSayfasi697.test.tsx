import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

// #697 KK4: otel sayfasının hata satırı ekran okuyucuya duyurulur. #403 tek duyuru kalıbı: iOS ve Android'de bir kez
// `announceForAccessibility` (Android canlı bölgesi kalktı, çift okunmasın); web `aria-live`.
// #697 KK5: kayıt sürerken sayfa kapandıysa, sonradan başarıyla biten kayıt `onKapat`'ı ikinci kez çağırmaz.
type Yer = {
  place_id: string;
  ad: string;
  lat: number;
  lng: number;
  puan: number;
};
const yer: Yer = {
  place_id: 'ChIJ-otel',
  ad: 'Grand Otel',
  lat: 39.77,
  lng: 30.52,
  puan: 4.6,
};
const mockHafifYerler = jest.fn<() => Promise<Yer[]>>();

jest.mock('@/components/ui/AltPencere', () => ({
  AltPencere: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/components/ui/sayfaCekme', () => {
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SayfaMetinAlani: TextInput };
});
jest.mock('@/features/konaklama/sorgular', () => ({
  useOtelTakmaAdi: () => ({ mutateAsync: jest.fn(() => Promise.resolve()) }),
}));
jest.mock('@/features/yerler/api', () => ({
  useOtelOnerileri: () => ({
    data: [
      {
        place_id: 'ChIJ-otel',
        ana: 'Grand Otel',
        ikincil: 'Odunpazarı, Eskişehir',
        tipler: ['lodging'],
      },
    ],
    isFetching: false,
  }),
  hafifYerler: () => mockHafifYerler(),
  yeniOturumJetonu: () => 'oturum',
  placesHatasi: (_: unknown, yedek: string) => yedek,
}));

const seyahat = {
  id: 's1',
  start_date: null,
  end_date: null,
  city_lat: 39.77,
  city_lng: 30.52,
} as unknown as Seyahat;

function sayfa(acik: boolean, onKaydet: () => Promise<string | null>, onKapat: () => void) {
  return <OtelSayfasi acik={acik} seyahat={seyahat} geceSayisi={3} onKapat={onKapat} onSimdiDegil={jest.fn()} onKaydet={onKaydet} onAyriSec={jest.fn()} />;
}

function bekleyen<T>() {
  let coz: (v: T) => void = () => {};
  const soz = new Promise<T>((r) => {
    coz = r;
  });
  return { soz, coz };
}

async function oteliSec(e: ReturnType<typeof render>) {
  fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.ara')), 'grand');
  await act(async () => {
    fireEvent.press(e.getByText('Grand Otel'));
  });
}

beforeEach(() => {
  mockHafifYerler.mockReset().mockResolvedValue([yer]);
});

describe('#697 KK4: hata satırı ekran okuyucuya duyurulur', () => {
  it('hata satırı web için aria-live taşır; Android canlı bölgesi yok (duyuru iki platformda da announce ile)', async () => {
    const onKaydet = jest.fn<() => Promise<string | null>>().mockRejectedValue(new Error('ağ'));
    const e = render(sayfa(true, onKaydet, jest.fn()));
    await oteliSec(e);
    await act(async () => {
      fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    });
    const satir = e.getByText(t('program.otelSayfa.hata'));
    expect(satir.props.accessibilityLiveRegion).toBeUndefined();
    expect(satir.props['aria-live']).toBe('polite');
  });

  it("iOS'ta hata metni bir kez duyurulur", async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onceki = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      mockHafifYerler.mockRejectedValue(new Error('ağ'));
      const e = render(sayfa(true, jest.fn<() => Promise<string | null>>(), jest.fn()));
      await oteliSec(e);
      expect(duyur.mock.calls.filter(([m]) => m === t('gunOteli.secimHata'))).toHaveLength(1);
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: onceki,
        configurable: true,
      });
      duyur.mockRestore();
    }
  });

  it("#403: Android'de de hata metni bir kez duyurulur", async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onceki = Platform.OS;
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });
    try {
      mockHafifYerler.mockRejectedValue(new Error('ağ'));
      const e = render(sayfa(true, jest.fn<() => Promise<string | null>>(), jest.fn()));
      await oteliSec(e);
      expect(e.getByText(t('gunOteli.secimHata'))).toBeTruthy();
      expect(duyur.mock.calls.filter(([m]) => m === t('gunOteli.secimHata'))).toHaveLength(1);
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: onceki,
        configurable: true,
      });
      duyur.mockRestore();
    }
  });
});

describe('#697 KK5: kapanmış sayfada başarılı kayıt onKapat çağırmaz', () => {
  it('kayıt sürerken kapat → başarı: onKapat çağrılmaz', async () => {
    const istek = bekleyen<string | null>();
    const onKaydet = jest.fn<() => Promise<string | null>>().mockReturnValue(istek.soz);
    const onKapat = jest.fn();
    const e = render(sayfa(true, onKaydet, onKapat));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    e.rerender(sayfa(false, onKaydet, onKapat));
    await act(async () => {
      istek.coz('stay-1');
    });
    expect(onKaydet).toHaveBeenCalledTimes(1);
    expect(onKapat).not.toHaveBeenCalled();
  });

  it('kayıt sürerken kapat → aç → başarı: yeni açılış bir kez kapanır (#685 KK2 ile aynı kural)', async () => {
    const istek = bekleyen<string | null>();
    const onKaydet = jest.fn<() => Promise<string | null>>().mockReturnValue(istek.soz);
    const onKapat = jest.fn();
    const e = render(sayfa(true, onKaydet, onKapat));
    await oteliSec(e);
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    e.rerender(sayfa(false, onKaydet, onKapat));
    e.rerender(sayfa(true, onKaydet, onKapat));
    await act(async () => {
      istek.coz('stay-1');
    });
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('sayfa açık kaldıkça başarılı kayıt sayfayı bir kez kapatır', async () => {
    const onKaydet = jest.fn<() => Promise<string | null>>().mockResolvedValue('stay-1');
    const onKapat = jest.fn();
    const e = render(sayfa(true, onKaydet, onKapat));
    await oteliSec(e);
    await act(async () => {
      fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
    });
    expect(onKapat).toHaveBeenCalledTimes(1);
  });
});
