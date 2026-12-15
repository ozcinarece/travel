import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';

import { MekanArama } from '@/components/yonetim/gezi/MekanArama';

// #1543 KK3 (BO): Details hata verince arama açık kalır; sonraki öneri isteği yeni jetonla gider. 429'da (Details gitmedi) aynı jeton.
const mockOneriJetonlari: string[] = [];
const mockDetayJetonlari: string[] = [];
const mockHafifYerler = jest.fn<() => Promise<unknown[]>>();
let mockSayac = 0;
jest.mock('@/features/yerler/api', () => {
  class GunlukSinir extends Error {}
  return {
    GunlukSinir,
    useOneriler: (_anahtar: string, girdi: string, oturum: string) => {
      if (girdi) mockOneriJetonlari.push(oturum);
      return { data: girdi ? [{ place_id: 'ChIJ-ornek', ana: 'Örnek', ikincil: 'Bolu', tipler: ['park'] }] : [], isFetching: false };
    },
    hafifYerler: (_ids: string[], o: { oturum: string }) => {
      mockDetayJetonlari.push(o.oturum);
      return mockHafifYerler();
    },
    linkCoz: jest.fn(),
    linkGibiMi: () => false,
    yeniOturumJetonu: () => `jeton-${++mockSayac}`,
  };
});
const { GunlukSinir } = jest.requireMock<{ GunlukSinir: new () => Error }>('@/features/yerler/api');

beforeEach(() => {
  mockOneriJetonlari.length = 0;
  mockDetayJetonlari.length = 0;
  mockHafifYerler.mockReset();
});

async function secimSonrasiJeton() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const e = render(
    <QueryClientProvider client={qc}>
      <MekanArama merkez={undefined} onSec={async () => {}} etiket="Ara" />
    </QueryClientProvider>,
  );
  fireEvent.changeText(e.getByLabelText('Ara'), 'abant');
  await act(async () => {
    fireEvent.press(e.getByRole('menuitem'));
  });
  expect(mockDetayJetonlari).toHaveLength(1);
  const secilen = mockDetayJetonlari[0];
  mockOneriJetonlari.length = 0;
  // Arama açık kaldı; yazmaya devam edince öneri isteği giden jeton.
  fireEvent.changeText(e.getByLabelText('Ara'), 'abant gölü');
  return { secilen, sonraki: mockOneriJetonlari[mockOneriJetonlari.length - 1] };
}

describe('BO MekanArama: Details hatasında oturum jetonu (#1543)', () => {
  it('Details hata verince sonraki öneri isteğinin jetonu farklı', async () => {
    mockHafifYerler.mockRejectedValue(new Error('502'));
    const { secilen, sonraki } = await secimSonrasiJeton();
    expect(sonraki).toBeDefined();
    expect(sonraki).not.toBe(secilen);
  });

  it('Details boş dönünce de jeton yenilenir', async () => {
    mockHafifYerler.mockResolvedValue([null]);
    const { secilen, sonraki } = await secimSonrasiJeton();
    expect(sonraki).not.toBe(secilen);
  });

  it('429 (GunlukSinir): Details gitmedi, jeton korunur', async () => {
    mockHafifYerler.mockRejectedValue(new GunlukSinir());
    const { secilen, sonraki } = await secimSonrasiJeton();
    expect(sonraki).toBe(secilen);
  });
});
