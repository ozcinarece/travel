// #835 KK10 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): il listesi yayında olmayan şehirde sihirbazın "Neleri görmek
// istersin?" adımı da bölünmüş harita–liste — eldeki Google önerileri (çip listeleri) aynı numaralı satır ve pinle, bölge hapı
// yalnız "Bu alanda · N", sekmeler mevcut çipler; mini harita, kartlar ve satır fotoğrafı yok; yeni istek yok (çip listesi).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// Harita: pinler kimlik + tür + rozet + numara + metin; dokunulabilir.
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas, seciliId }: { pinler: { id: string; tur: string; hapRozet?: string; etiket?: string; hapMetin?: string }[]; onPinBas: (id: string) => void; seciliId?: string | null }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.hapRozet ?? ''}:${p.etiket ?? ''}:${p.hapMetin ?? ''}`}</Text>
          </Pressable>
        ))}
        {seciliId ? <Text testID="secili">{seciliId}</Text> : null}
      </View>
    ),
  };
});
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
const mockEkle = jest.fn(async (_: unknown) => undefined);
const mockSil = jest.fn(async (_: unknown) => undefined);
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: mockEkle }),
  useMekanSil: () => ({ mutateAsync: mockSil }),
}));

const m = (id: string, ad: string, tip: string, lat: number, lng: number): OnerilenMekan => ({ place_id: id, ad, primary_type: tip, lat, lng, puan: 4.5, puan_sayisi: 500, foto_uri: 'https://ornek/f.jpg', neden: null, dakika: 60 });
const GORMEN = [m('g1', 'Kurşunlu Külliyesi', 'mosque', 39.776, 30.51), m('g2', 'Eti Arkeoloji Müzesi', 'museum', 39.78, 30.48)];
const YEMEK = [m('y1', 'Çibörekçi', 'restaurant', 39.77, 30.52)];
// Çip listesi (bugünkü `useOnerilenler`): çipe göre liste; hangi çiplerin istendiği ve listedekilerin gizlenip gizlenmediği kaydedilir.
const mockOnerilenler = jest.fn((_s: unknown, _r: unknown, cip: string, _havuz?: Set<string>) => ({
  liste: cip === 'yemek' ? YEMEK : cip === 'kafe' ? [] : GORMEN,
  yukleniyor: false,
  hata: false,
}));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: (...a: [unknown, unknown, string, Set<string>?]) => mockOnerilenler(...a),
}));

const SEYAHAT = { id: 't1', name: 'Eskişehir', city_label: 'Eskişehir', lat: 39.7767, lng: 30.5206 } as never;
const HAVUZ = [
  { id: 'h1', place_id: 'g2', primary_type: 'museum', lat: 39.78, lng: 30.48, default_minutes: 90 },
  { id: 'h2', place_id: 'baska', primary_type: 'park', lat: 39.79, lng: 30.5, default_minutes: 45 },
] as never;

beforeEach(() => {
  mockEkle.mockClear();
  mockSil.mockClear();
  mockOnerilenler.mockClear();
});

describe('#835 KK10 sihirbaz: il listesi yoksa Google önerileri v24 düzeninde', () => {
  const ciz = (p: Partial<Parameters<typeof AdimOnerilenler>[0]> = {}) =>
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} {...p} />);

  it('bölge hapı yalnız "Bu alanda · N"; sekmeler çipler (rehber yoksa Rehberden yok); numaralı satır, fotoğraf yok', () => {
    ciz();
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 2');
    expect(screen.queryByText(/^Tüm /)).toBeNull();
    expect(screen.getAllByRole('tab').map((x) => x.props.accessibilityLabel)).toEqual(['gormen', 'yemek', 'kafe', 'manzara'].map((c) => t(`sihirbaz.onerilenler.cip.${c}`)));
    expect(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.gormen') }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('satir-g1').props.accessibilityLabel).toMatch(/^1, Kurşunlu Külliyesi, Cami · merkeze /);
    // Listedeki yer gizlenmez: "Eklendi" ile, tikli (il listesi adımı gibi).
    expect(screen.getByTestId('satir-g2').props.accessibilityLabel).toMatch(/^2, Eti Arkeoloji Müzesi, listende/);
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Eti Arkeoloji Müzesi' }))).toBeTruthy();
    expect(mockOnerilenler.mock.calls.every((c) => c[3]?.size === 0)).toBe(true);
    // Satırda fotoğraf yok (KK9).
    expect(screen.UNSAFE_queryAllByProps({ source: { uri: 'https://ornek/f.jpg' } })).toHaveLength(0);
  });

  it('satır ↔ pin: pin numarası satır numarası; listedeki tik; listede olup bu çipte olmayan yer adsız tikli pin', () => {
    ciz();
    expect(screen.getByTestId('pin-o:g1')).toHaveTextContent(/^daire:numara:1:Kurşunlu Külliyesi$/);
    expect(screen.getByTestId('pin-o:g2')).toHaveTextContent(/^daire:tik:2:/);
    expect(screen.getByTestId('pin-m:baska')).toHaveTextContent(/^daire:tik::$/);
    fireEvent.press(screen.getByTestId('satir-g1'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:g1');
    fireEvent.press(screen.getByTestId('pin-o:g2'));
    expect(screen.getByTestId('satir-g2').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('sekme çipin listesini getirir (bugünkü istek yolu); boş çipte boş metin', () => {
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.yemek') }));
    expect(mockOnerilenler.mock.calls.at(-1)?.[2]).toBe('yemek');
    expect(screen.getByTestId('satir-y1').props.accessibilityLabel).toMatch(/^1, Çibörekçi, Restoran/);
    expect(screen.queryByTestId('satir-g1')).toBeNull();
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1');
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.kafe') }));
    expect(screen.getByText(t('sihirbaz.onerilenler.bos'))).toBeTruthy();
  });

  it('ada dokunma paneli açar; + listeye ekler, ✓ çıkarır', async () => {
    const onAc = jest.fn();
    ciz({ onAc });
    fireEvent.press(screen.getByTestId('ad-g1'));
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'g1' }));
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Kurşunlu Külliyesi' })));
    await screen.findByText('Kurşunlu Külliyesi');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'g1', lat: 39.776, lng: 30.51, default_minutes: 60 }));
    fireEvent.press(screen.getByLabelText(t('ilOneri.listende', { ad: 'Eti Arkeoloji Müzesi' })));
    await screen.findByText('Eti Arkeoloji Müzesi');
    expect(mockSil).toHaveBeenCalledWith('h1');
  });
});
