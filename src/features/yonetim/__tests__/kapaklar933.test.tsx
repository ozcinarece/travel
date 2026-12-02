import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import KapaklarSayfasi from '@/app/(yonetim)/yonetim/(panel)/kapaklar';
import { OnerilenKapak } from '@/components/yonetim/OnerilenKapak';
import { yRenk } from '@/components/yonetim/tema';
import ty from '@/i18n/yonetim.json';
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

let mockReddetBitir: (() => void) | null = null;
const mockReddet = jest.fn(
  (..._: unknown[]) =>
    new Promise<void>((bitir) => {
      mockReddetBitir = bitir;
    }),
);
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

describe('#933 Kapak bekleyenler küçükleri', () => {
  beforeEach(() => {
    mockReddet.mockClear();
    mockReddetBitir = null;
    mockSorgu = { isPending: false, isError: false, data: { liste, adresler: {} } };
  });

  it('KK1: toplu sayfada "Mevcut kapağın yerini alır." (editörle aynı anahtar)', () => {
    expect(ty.kapakOneri.mevcutKapak).toBe('Mevcut kapağın yerini alır.');
    ciz();
    expect(screen.getByText('Mevcut kapağın yerini alır.')).toBeTruthy();
    expect(screen.queryByText(/Şu an bir kapağı var/)).toBeNull();
  });

  it('KK2: Hiçbiri sürerken "Düzenlemeye git" de devre dışı; bitince açılır', async () => {
    const eski = globalThis.window;
    (globalThis as { window: unknown }).window = { ...eski, confirm: () => true };
    try {
      ciz();
      const duzenle = () => screen.getByRole('button', { name: 'Düzenlemeye git' });
      expect(duzenle().props.accessibilityState?.disabled).toBe(false);
      await act(async () => {
        fireEvent.press(screen.getByText('Hiçbiri'));
      });
      expect(mockReddet).toHaveBeenCalled();
      expect(duzenle().props.accessibilityState?.disabled).toBe(true);
      expect(screen.getByRole('button', { name: 'Geç' }).props.accessibilityState?.disabled).toBe(true);
      await act(async () => {
        mockReddetBitir?.();
      });
      expect(duzenle().props.accessibilityState?.disabled).toBe(false);
    } finally {
      (globalThis as { window: unknown }).window = eski;
    }
  });

  it('KK3: sıra Onayla · Başkası · Geç, en sonda Hiçbiri (12 px aralıklı, kırmızı metin)', () => {
    const iki = { ...liste[0], oneriler: [oneri('a'), oneri('b')] };
    render(
      <OnerilenKapak
        oneriler={iki.oneriler}
        adresler={{}}
        onOnayla={async () => {}}
        baskasiBaslik="Başkası"
        ikincil={{ baslik: 'Hiçbiri', onPress: () => {} }}
        gec={{ baslik: 'Geç', onPress: () => {} }}
      />,
    );
    const sira = screen.getAllByRole('button').map((d) => within(d).queryByText(/./)?.props.children);
    expect(sira).toEqual(['Onayla', 'Başkası', 'Geç', 'Hiçbiri']);
    const hicbiri = screen.getByText('Hiçbiri');
    const stil = Object.assign({}, ...[hicbiri.props.style].flat(3).filter(Boolean));
    expect(stil.color).toBe(yRenk.hata);
    // Metin düğmesi: zeminsiz, çerçevesiz; ana gruptan 12 px aralık.
    const dugme = screen.getByRole('button', { name: 'Hiçbiri' });
    const dStil = Object.assign({}, ...[typeof dugme.props.style === 'function' ? dugme.props.style({ pressed: false }) : dugme.props.style].flat(3).filter(Boolean));
    expect(dStil.backgroundColor).toBe('transparent');
    expect(dStil.borderColor).toBe('transparent');
    const kap = screen.getByTestId('onerilen-kapak-dugmeler');
    expect(Object.assign({}, ...[kap.props.style].flat(3).filter(Boolean)).gap).toBe(12);
  });
});
