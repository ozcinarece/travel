import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

// #675 KK1: Otel sayfası (Modal) kapanınca ayakta kalır; yeniden açılınca ya da "Her gece aynı otel" kapatılınca eski hata satırı görünmez.
jest.mock('@/components/ui/AltPencere', () => ({ AltPencere: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ui/sayfaCekme', () => {
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SayfaMetinAlani: TextInput };
});
jest.mock('@/features/konaklama/sorgular', () => ({ useOtelTakmaAdi: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/yerler/api', () => ({
  useOtelOnerileri: () => ({ data: [{ place_id: 'ChIJ-otel', ana: 'Grand Otel', ikincil: 'Odunpazarı, Eskişehir', tipler: ['lodging'] }], isFetching: false }),
  hafifYerler: async () => [{ place_id: 'ChIJ-otel', ad: 'Grand Otel', lat: 39.77, lng: 30.52, puan: 4.6 }],
  yeniOturumJetonu: () => 'oturum',
  placesHatasi: (_: unknown, yedek: string) => yedek,
}));

const seyahat = { id: 's1', start_date: null, end_date: null, city_lat: 39.77, city_lng: 30.52 } as unknown as Seyahat;

function sayfa(acik: boolean, onKaydet: () => Promise<string | null>) {
  return <OtelSayfasi acik={acik} seyahat={seyahat} geceSayisi={3} onKapat={jest.fn()} onSimdiDegil={jest.fn()} onKaydet={onKaydet} onAyriSec={jest.fn()} />;
}

async function hataylaKur() {
  const onKaydet = jest.fn<() => Promise<string | null>>().mockRejectedValue(new Error('ağ'));
  const e = render(sayfa(true, onKaydet));
  fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.ara')), 'grand');
  await act(async () => {
    fireEvent.press(e.getByText('Grand Otel'));
  });
  await act(async () => {
    fireEvent.press(e.getByText(t('program.otelSayfa.kaydet')));
  });
  expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  return { ...e, onKaydet };
}

describe('#675 KK1: otel sayfasında hata satırı sıfırlanır', () => {
  it('sayfa kapanıp yeniden açılınca eski hata görünmez', async () => {
    const e = await hataylaKur();
    e.rerender(sayfa(false, e.onKaydet));
    e.rerender(sayfa(true, e.onKaydet));
    expect(e.queryByText(t('program.otelSayfa.hata'))).toBeNull();
    // Seçim yerinde kalır; yalnız hata satırı kalkar.
    expect(e.getByText('Grand Otel')).toBeTruthy();
  });

  it('"Her gece aynı otel" kapatılınca eski hata görünmez', async () => {
    const e = await hataylaKur();
    fireEvent(e.getByLabelText(t('program.otelSayfa.hepsiAyni')), 'valueChange', false);
    expect(e.queryByText(t('program.otelSayfa.hata'))).toBeNull();
    expect(e.getByText(t('program.otelSayfa.geceler'))).toBeTruthy();
  });

  it('sayfa açıkken yeniden çizim hatayı silmez', async () => {
    const e = await hataylaKur();
    e.rerender(sayfa(true, e.onKaydet));
    expect(e.getByText(t('program.otelSayfa.hata'))).toBeTruthy();
  });
});
