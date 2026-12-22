import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

// #1557 KK2: otel seçiminin Details isteği hata verince jeton yenilenir (#1543) ve öneri sorgusunun anahtarı değişir. Aynı
// metnin önerileri yeni jetonun cevabı gelene kadar ekranda kalır; liste boşalmaz, yükleme göstergesi çıkmaz. Gerçek
// `useOtelOnerileri` (placeholderData) sınanır; yalnız ağ (Edge Function çağrısı) taklit.
type Cagri = { ad: string; govde: { input?: string; sessionToken?: string } };
const mockCagrilar: Cagri[] = [];
let mockOneriBeklet = false;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: (ad: string, o: { body: Cagri['govde'] }) => {
        mockCagrilar.push({ ad, govde: o.body });
        if (ad === 'places-light') return Promise.resolve({ data: null, error: { context: { status: 502 } } });
        // İkinci (yeni jetonlu) öneri isteği askıda: placeholder dönemi.
        if (mockOneriBeklet) return new Promise(() => {});
        return Promise.resolve({ data: { oneriler: [{ place_id: 'ChIJ-otel', ana: 'Grand Otel', ikincil: 'Odunpazarı, Eskişehir', tipler: ['lodging'] }] }, error: null });
      },
    },
  },
}));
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

const seyahat = { id: 's1', start_date: null, end_date: null, city_lat: 39.77, city_lng: 30.52 } as unknown as Seyahat;

let qc: QueryClient;
beforeEach(() => {
  mockCagrilar.length = 0;
  mockOneriBeklet = false;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});
afterEach(() => qc.clear());

const oneriIstekleri = () => mockCagrilar.filter((c) => c.ad === 'places-autocomplete');
const ciz = () =>
  render(
    <QueryClientProvider client={qc}>
      <OtelSayfasi acik seyahat={seyahat} geceSayisi={3} onKapat={jest.fn()} onSimdiDegil={jest.fn()} onKaydet={jest.fn<() => Promise<string | null>>()} onAyriSec={jest.fn()} />
    </QueryClientProvider>,
  );

describe('Otel sayfası: Details hatasında öneri listesi boşalmaz (#1557 KK2)', () => {
  it('yeni jetonun cevabı gelene kadar aynı metnin önerileri ekranda, gösterge yok', async () => {
    const e = ciz();
    fireEvent.changeText(e.getByLabelText(t('program.otelSayfa.ara')), 'grand');
    await waitFor(() => e.getByText('Grand Otel'), { timeout: 2000 });
    expect(oneriIstekleri()).toHaveLength(1);

    mockOneriBeklet = true;
    await act(async () => {
      fireEvent.press(e.getByText('Grand Otel'));
    });
    // Details gitti ve hata verdi: jeton yenilendi, aynı metin yeni jetonla bir kez daha istendi (askıda).
    await waitFor(() => expect(oneriIstekleri()).toHaveLength(2));
    const [ilk, ikinci] = oneriIstekleri();
    expect(ikinci.govde.input).toBe(ilk.govde.input);
    expect(ikinci.govde.sessionToken).not.toBe(ilk.govde.sessionToken);
    // Liste dolu kaldı, arama satırında dönen gösterge yok.
    expect(e.getByText('Grand Otel')).toBeTruthy();
    expect(e.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  });

  it('başka metinde eski liste taşınmaz', async () => {
    const e = ciz();
    const alan = e.getByLabelText(t('program.otelSayfa.ara'));
    fireEvent.changeText(alan, 'grand');
    await waitFor(() => e.getByText('Grand Otel'), { timeout: 2000 });
    mockOneriBeklet = true;
    fireEvent.changeText(alan, 'hilton');
    await waitFor(() => expect(oneriIstekleri()).toHaveLength(2), { timeout: 2000 });
    expect(e.queryByText('Grand Otel')).toBeNull();
  });
});
