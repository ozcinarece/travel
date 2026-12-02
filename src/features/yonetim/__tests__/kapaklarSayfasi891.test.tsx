import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import KapaklarSayfasi from '@/app/(yonetim)/yonetim/(panel)/kapaklar';
import type { KapakBekleyen, KapakOnerisi } from '@/features/yonetim/kapakOneri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/yonetim/Kabuk', () => {
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({ rozet, children }: { rozet?: React.ReactNode; children?: React.ReactNode }) => (
      <View>
        {rozet}
        {children}
      </View>
    ),
    Aciklama: ({ children }: { children?: React.ReactNode }) => <Text>{children}</Text>,
    sutun: { kagit: {} },
  };
});

const oneri = (id: string): KapakOnerisi => ({
  id,
  sira: 1,
  yol: `sehir/s/${id.padEnd(24, '0')}.webp`,
  kaynak: 'commons',
  sayfa_url: 'https://commons.wikimedia.org/wiki/File:K.jpg',
  lisans: 'CC BY-SA 4.0',
  yazar: 'Ayşe Y.',
  atif: `Foto: Ayşe Y. · ${id}`,
  created_at: '2026-12-01T10:00:00Z',
});

const mockReddet = jest.fn(async (..._: unknown[]) => {});
let mockSorgu: { isPending: boolean; isError: boolean; data?: { liste: KapakBekleyen[]; adresler: Record<string, string> } };

jest.mock('@/features/yonetim/kapakOneriSorgulari', () => ({
  useKapakBekleyenler: () => mockSorgu,
  kapakOnerisiOnayla: jest.fn(),
  kapakOnerileriniReddet: (...a: unknown[]) => mockReddet(...a),
}));

const liste: KapakBekleyen[] = [
  { hedef: 'sehir', id: 's1', ad: 'Bursa', yayin: true, kapak_url: 'https://ornek/simdiki.webp', oneriler: [oneri('a')] },
  { hedef: 'gezi', id: 'g1', ad: 'Kapaksız', yayin: false, kapak_url: null, oneriler: [] },
];

const ciz = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <KapaklarSayfasi />
    </QueryClientProvider>,
  );

describe('#891 Kapak bekleyenler', () => {
  beforeEach(() => {
    mockReddet.mockClear();
    mockSorgu = { isPending: false, isError: false, data: { liste, adresler: {} } };
  });

  it('KK1–KK2: sayaç ayrılır, şimdiki kapak yanda; Hiçbiri onaylı, tek öneride tekil metin', async () => {
    const onay = jest.fn((_m: string) => true);
    const eski = globalThis.window;
    (globalThis as { window: unknown }).window = { ...eski, confirm: onay };
    try {
      ciz();
      expect(screen.getByText("2 kapak bekliyor · 1'inin önerisi var")).toBeTruthy();
      expect(screen.getByLabelText('Şimdiki kapak')).toBeTruthy();
      await act(async () => {
        fireEvent.press(screen.getByText('Hiçbiri'));
      });
      expect(onay).toHaveBeenCalledWith('Bu öneri reddedilsin mi?');
      expect(mockReddet).toHaveBeenCalledWith('sehir', 's1');
    } finally {
      (globalThis as { window: unknown }).window = eski;
    }
  });

  it('KK3: sona gelince geçilen sayısı', () => {
    ciz();
    fireEvent.press(screen.getByText('Geç'));
    fireEvent.press(screen.getByText('Geç'));
    expect(screen.getByText('Sona geldin. Geçtiğin 2 kapak duruyor; Başa dön ile yeniden bak.')).toBeTruthy();
  });

  it('KK4: sorgu hatasında eski kart ve sayaç gizlenir', () => {
    mockSorgu = { isPending: false, isError: true, data: { liste, adresler: {} } };
    ciz();
    expect(screen.getByText('Liste yüklenemedi. Sayfayı yenile.')).toBeTruthy();
    expect(screen.queryByText('Bursa')).toBeNull();
    expect(screen.queryByText(/kapak bekliyor/)).toBeNull();
  });
});
