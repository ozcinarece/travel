import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

// #1543 KK3 (uygulama): otel seçiminin Details isteği hata verince sayfa açık kalır; sonraki öneri isteği yeni jetonla gider.
// 429'da (Details gitmedi) jeton korunur.
const mockOneriJetonlari: string[] = [];
const mockDetayJetonlari: string[] = [];
const mockHafifYerler = jest.fn<() => Promise<unknown[]>>();
let mockSayac = 0;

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
jest.mock('@/features/yerler/api', () => {
  class GunlukSinir extends Error {}
  return {
    GunlukSinir,
    useOtelOnerileri: (girdi: string, jeton: string) => {
      if (girdi) mockOneriJetonlari.push(jeton);
      return { data: girdi ? [{ place_id: 'ChIJ-otel', ana: 'Grand Otel', ikincil: 'Odunpazarı, Eskişehir', tipler: ['lodging'] }] : [], isFetching: false };
    },
    hafifYerler: (_ids: string[], o: { oturum: string }) => {
      mockDetayJetonlari.push(o.oturum);
      return mockHafifYerler();
    },
    yeniOturumJetonu: () => `jeton-${++mockSayac}`,
    placesHatasi: (_: unknown, yedek: string) => yedek,
  };
});
const { GunlukSinir } = jest.requireMock<{ GunlukSinir: new () => Error }>('@/features/yerler/api');

const seyahat = { id: 's1', start_date: null, end_date: null, city_lat: 39.77, city_lng: 30.52 } as unknown as Seyahat;

beforeEach(() => {
  mockOneriJetonlari.length = 0;
  mockDetayJetonlari.length = 0;
  mockHafifYerler.mockReset();
});

async function secimSonrasiJeton() {
  const e = render(
    <OtelSayfasi acik seyahat={seyahat} geceSayisi={3} onKapat={jest.fn()} onSimdiDegil={jest.fn()} onKaydet={jest.fn<() => Promise<string | null>>()} onAyriSec={jest.fn()} />,
  );
  const alan = e.getByLabelText(t('program.otelSayfa.ara'));
  fireEvent.changeText(alan, 'grand');
  await act(async () => {
    fireEvent.press(e.getByText('Grand Otel'));
  });
  expect(mockDetayJetonlari).toHaveLength(1);
  const secilen = mockDetayJetonlari[0];
  mockOneriJetonlari.length = 0;
  fireEvent.changeText(alan, 'grand otel');
  return { secilen, sonraki: mockOneriJetonlari[mockOneriJetonlari.length - 1] };
}

describe('Otel sayfası: Details hatasında oturum jetonu (#1543)', () => {
  it('Details hata verince sonraki öneri isteğinin jetonu farklı', async () => {
    mockHafifYerler.mockRejectedValue(new Error('502'));
    const { secilen, sonraki } = await secimSonrasiJeton();
    expect(sonraki).toBeDefined();
    expect(sonraki).not.toBe(secilen);
  });

  it('429 (GunlukSinir): Details gitmedi, jeton korunur', async () => {
    mockHafifYerler.mockRejectedValue(new GunlukSinir());
    const { secilen, sonraki } = await secimSonrasiJeton();
    expect(sonraki).toBe(secilen);
  });
});
