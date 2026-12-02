import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react-native';

import KapaklarSayfasi from '@/app/(yonetim)/yonetim/(panel)/kapaklar';
import { Hap } from '@/components/yonetim/Hap';
import { HedefinOnerilenKapagi } from '@/components/yonetim/OnerilenKapak';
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

const mockOneri = (id: string): KapakOnerisi => ({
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

const mockListe: KapakBekleyen[] = [{ hedef: 'sehir', id: 's1', ad: 'Bursa', yayin: true, kapak_url: null, oneriler: [mockOneri('a'), mockOneri('b')] }];

jest.mock('@/features/yonetim/kapakOneriSorgulari', () => ({
  useKapakBekleyenler: () => ({ isPending: false, isError: false, data: { liste: mockListe, adresler: {} } }),
  useKapakOnerileri: () => ({ isError: false, data: { oneriler: mockListe[0].oneriler, adresler: {} } }),
  useKapakOneriYenile: () => async () => {},
  kapakOnerisiOnayla: jest.fn(),
  kapakOnerileriniReddet: jest.fn(),
}));

type Stil = { opacity?: number };
const stilOf = (d: { props: Record<string, unknown> }): Stil =>
  Object.assign({}, ...[typeof d.props.style === 'function' ? (d.props.style as (p: { pressed: boolean }) => unknown)({ pressed: false }) : d.props.style].flat(3).filter(Boolean));

describe('#944 Kapak bekleyenler: kapalı Hiçbiri ve ekran okuyucu adı', () => {
  it('KK1: kırmızı metin düğmesi kapalıyken 0,45; yükleniyorken 0,7; açıkken tam', () => {
    const { rerender } = render(<Hap tur="tehlikeMetin" baslik="Hiçbiri" onPress={() => {}} />);
    const d = () => screen.getByRole('button', { name: 'Hiçbiri' });
    expect(stilOf(d()).opacity).toBeUndefined();
    rerender(<Hap tur="tehlikeMetin" baslik="Hiçbiri" devreDisi onPress={() => {}} />);
    expect(stilOf(d()).opacity).toBe(0.45);
    rerender(<Hap tur="tehlikeMetin" baslik="Hiçbiri" devreDisi yukleniyor onPress={() => {}} />);
    expect(stilOf(d()).opacity).toBe(0.7);
  });

  it('KK1: diğer düğme türlerinde kapalı hal 0,7 kalır', () => {
    render(<Hap baslik="Geç" devreDisi onPress={() => {}} />);
    expect(stilOf(screen.getByRole('button', { name: 'Geç' })).opacity).toBe(0.7);
  });

  it('KK2: Hiçbiri ekran okuyucuda bağlamlı adla; görünen yazı "Hiçbiri" kalır (editör ve toplu sayfa)', () => {
    expect(ty.kapakOneri.hicbiriErisim).toBe('Önerilerin hiçbiri, hepsini reddet');
    for (const ciz of [
      () => render(<HedefinOnerilenKapagi hedef="sehir" id="s1" kapakVar={false} onKapak={() => {}} />),
      () =>
        render(
          <QueryClientProvider client={new QueryClient()}>
            <KapaklarSayfasi />
          </QueryClientProvider>,
        ),
    ]) {
      const { unmount } = ciz();
      const dugme = screen.getByRole('button', { name: 'Önerilerin hiçbiri, hepsini reddet' });
      expect(dugme.props.accessibilityLabel).toBe('Önerilerin hiçbiri, hepsini reddet');
      expect(within(dugme).getByText('Hiçbiri')).toBeTruthy();
      unmount();
    }
  });

  it('KK2: erisimEtiketi verilmezse ad görünen yazıdır', () => {
    render(<Hap baslik="Geç" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Geç' }).props.accessibilityLabel).toBeUndefined();
  });
});
