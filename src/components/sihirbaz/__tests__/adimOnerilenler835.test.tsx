// #835 KK10 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): il listesi yayında olmayan şehirde sihirbazın "Neleri görmek
// istersin?" adımı da bölünmüş harita–liste — eldeki Google önerileri (çip listeleri) aynı numaralı satır ve pinle, bölge hapı
// yalnız "Bu alanda · N", sekmeler mevcut çipler; mini harita, kartlar ve satır fotoğrafı yok; yeni istek yok (çip listesi).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #920: pine dokununca açılan yer kartının açık / kapalı sorgusu (Google) testte istek atmaz.
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
// #848: haritaya verilen sığdırma istekleri (her çizimde; null döner).
const mockSigdirKaydi = jest.fn((_: unknown) => null);
// Harita: pinler kimlik + tür + rozet + numara + metin; dokunulabilir.
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas, seciliId, sigdir }: { pinler: { id: string; tur: string; hapRozet?: string; v40Bicim?: string; etiket?: string; hapMetin?: string }[]; onPinBas: (id: string) => void; seciliId?: string | null; sigdir?: unknown }) => (
      <View>
        {mockSigdirKaydi(sigdir)}
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.v40Bicim ?? p.hapRozet ?? ''}:${p.etiket ?? ''}:${p.hapMetin ?? ''}`}</Text>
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
// #848: yükleniyor / hata durumu (hata: öneri isteği düştü ya da günlük sınır; liste boş).
// 'kismi': "Görmen gerekenler"in bir kaynağı geldi, diğerleri sürüyor (liste dolu ama `tamami` false).
let mockDurum: 'tamam' | 'yukleniyor' | 'hata' | 'kismi' = 'tamam';
const mockOnerilenler = jest.fn((_s: unknown, _r: unknown, cip: string, _havuz?: Set<string>) => ({
  liste: mockDurum === 'kismi' ? GORMEN.slice(0, 1) : mockDurum !== 'tamam' ? [] : cip === 'yemek' ? YEMEK : cip === 'kafe' ? [] : GORMEN,
  yukleniyor: mockDurum === 'yukleniyor',
  hata: mockDurum === 'hata',
  tamami: mockDurum !== 'kismi' && mockDurum !== 'yukleniyor',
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
  mockSigdirKaydi.mockClear();
  mockDurum = 'tamam';
});

describe('#835 KK10 sihirbaz: il listesi yoksa Google önerileri v24 düzeninde', () => {
  const ciz = (p: Partial<Parameters<typeof AdimOnerilenler>[0]> = {}) =>
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} {...p} />);

  it('bölge hapı yalnız "Bu alanda · N"; sekmeler çipler (rehber yoksa Rehberden yok); numarasız satır, fotoğraf yok', () => {
    ciz();
    // #964 KK4: listedeki Eti Müzesi (g2) sayılmaz.
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1');
    expect(screen.queryByText(/^Tüm /)).toBeNull();
    expect(screen.getAllByRole('tab').map((x) => x.props.accessibilityLabel)).toEqual(['gormen', 'yemek', 'kafe', 'manzara'].map((c) => t(`sihirbaz.onerilenler.cip.${c}`)));
    expect(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.gormen') }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('satir-g1').props.accessibilityLabel).toMatch(/^Kurşunlu Külliyesi, Cami · merkeze /);
    // #964 KK4: listedeki yer önerilerde yok (adıma girerken listede); başlık "Bu alanda 1 öneri" + "Listendekiler haritada ✓ ile" (#1065 KK2).
    expect(screen.queryByTestId('satir-g2')).toBeNull();
    expect(screen.getByText(t('kesfet.v37.baslikAlan', { n: 1 }))).toBeTruthy();
    expect(screen.getByText(t('kesfet.v37.listendekilerHaritada'))).toBeTruthy();
    expect(mockOnerilenler.mock.calls.every((c) => c[3]?.size === 0)).toBe(true);
    // Satırda fotoğraf yok (KK9).
    expect(screen.UNSAFE_queryAllByProps({ source: { uri: 'https://ornek/f.jpg' } })).toHaveLength(0);
  });

  it('#964 KK4: mekanlar sorgusu yüklenene kadar (listeHazir false) listedeki yer "Eklendi" sayılmaz; yüklenince düşer', () => {
    const r = ciz({ havuz: [] as never, listeHazir: false });
    expect(screen.getByTestId('satir-g2')).toBeTruthy();
    r.rerender(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} listeHazir />);
    expect(screen.queryByTestId('satir-g2')).toBeNull();
  });

  it('satır ↔ pin: numarasız kategori pini; #1056 KK3: listedeki yerler (bu çipte olsun olmasın) turuncu tikli pinle haritada; satır ve pin yer kartını açar', () => {
    ciz();
    expect(screen.getByTestId('pin-o:g1')).toHaveTextContent(/^v40:(pin|nokta)::Kurşunlu Külliyesi$/);
    // #964 KK4: listedeki yer satırda yok; #1056 KK3: haritada sessizce gizlenmez — tikli pin (önerideyse o satırın kimliği).
    expect(screen.queryByTestId('satir-g2')).toBeNull();
    expect(screen.getByTestId('pin-o:g2')).toHaveTextContent(/^v40:listende:/);
    expect(screen.getByTestId('pin-m:baska')).toHaveTextContent(/^v40:listende::$/);
    fireEvent.press(screen.getByTestId('satir-g1'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:g1');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kurşunlu Külliyesi');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    fireEvent.press(screen.getByTestId('pin-o:g1'));
    // #920 KK5: pin → yer kartı, pin seçili; #908: kart kapanınca seçim de kalkar.
    expect(screen.getByTestId('secili')).toHaveTextContent('o:g1');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByTestId('satir-g1').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it('sekme çipin listesini getirir (bugünkü istek yolu); boş çipte boş metin; #850 KK2 numara sekmede değişmez', () => {
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.yemek') }));
    expect(mockOnerilenler.mock.calls.at(-1)?.[2]).toBe('yemek');
    // #964 KK8: numara görünmez ve okunmaz.
    expect(screen.getByTestId('satir-y1').props.accessibilityLabel).toMatch(/^Çibörekçi, Restoran/);
    expect(screen.getByTestId('pin-o:y1')).toHaveTextContent(/^v40:(pin|nokta)::Çibörekçi$/);
    expect(screen.queryByTestId('satir-g1')).toBeNull();
    expect(screen.getByTestId('bolge-alan')).toHaveTextContent('Bu alanda · 1');
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.kafe') }));
    expect(screen.getByText(t('sihirbaz.onerilenler.bos'))).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.gormen') }));
    expect(screen.getByTestId('satir-g1').props.accessibilityLabel).toMatch(/^Kurşunlu/);
    expect(screen.queryByTestId('satir-g2')).toBeNull();
  });

  it('"ayrıntıları aç" paneli açar; + listeye ekler; bu adımda eklenen satır "Eklendi" kalır ve ✓ çıkarır', async () => {
    const onAc = jest.fn();
    const r = ciz({ onAc });
    fireEvent(screen.getByTestId('satir-g1'), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'g1' }));
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Kurşunlu Külliyesi' })));
    await screen.findByText('Kurşunlu Külliyesi');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'g1', lat: 39.776, lng: 30.51, default_minutes: 60 }));
    const yeni = [...(HAVUZ as unknown as object[]), { id: 'h3', place_id: 'g1', primary_type: 'mosque', lat: 39.776, lng: 30.51, default_minutes: 60 }] as never;
    r.rerender(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={yeni} onHata={jest.fn()} onAc={onAc} />);
    fireEvent.press(screen.getByLabelText(t('ilOneri.listende', { ad: 'Kurşunlu Külliyesi' })));
    await screen.findByText('Kurşunlu Külliyesi');
    expect(mockSil).toHaveBeenCalledWith('h3');
  });
});

describe('#848 inceleme: sihirbaz önerileri', () => {
  const ciz = (p: Partial<Parameters<typeof AdimOnerilenler>[0]> = {}) =>
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} {...p} />);
  /** Haritaya verilen farklı sığdırma istekleri (sırayla). */
  const sigdirmalar = () => [...new Set(mockSigdirKaydi.mock.calls.map((c) => c[0]).filter(Boolean))] as { noktalar: { lat: number; lng: number }[] }[];

  it('Keşfet kuralı: açılışta harita bir kez önerilerin hepsine sığar (ilk görünümün dışındakiler gizli kalmaz)', () => {
    ciz();
    expect(sigdirmalar()).toHaveLength(1);
    expect(sigdirmalar()[0].noktalar).toEqual(GORMEN.map((x) => ({ lat: x.lat, lng: x.lng })));
    // Sekme değişince yeniden sığdırma yok (harita oynamaz).
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.yemek') }));
    expect(screen.getByTestId('satir-y1')).toBeTruthy();
    expect(sigdirmalar()).toHaveLength(1);
  });

  it('öneriler sonradan gelirse ilk gelişte bir kez sığar', () => {
    mockDurum = 'yukleniyor';
    const ekran = ciz();
    expect(sigdirmalar()).toHaveLength(0);
    mockDurum = 'tamam';
    ekran.rerender(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(sigdirmalar()).toHaveLength(1);
    expect(sigdirmalar()[0].noktalar).toHaveLength(GORMEN.length);
  });

  it('kısmi listeye sığdırmaz: kaynakların hepsi sonuçlanınca bütün önerilere bir kez sığar', () => {
    mockDurum = 'kismi';
    const ekran = ciz();
    expect(screen.getByTestId('satir-g1')).toBeTruthy();
    expect(sigdirmalar()).toHaveLength(0);
    mockDurum = 'tamam';
    ekran.rerender(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(sigdirmalar()).toHaveLength(1);
    expect(sigdirmalar()[0].noktalar).toEqual(GORMEN.map((x) => ({ lat: x.lat, lng: x.lng })));
  });

  it('öneri hatası (hata ya da günlük sınır) üst ekrana bildirilir; yalnız o zaman; adım kapanınca geri alınır', () => {
    const onOneriHata = jest.fn();
    mockDurum = 'hata';
    const ekran = ciz({ onOneriHata });
    expect(screen.getByText(t('sihirbaz.onerilenler.hata'))).toBeTruthy();
    expect(onOneriHata).toHaveBeenLastCalledWith(true);
    // Boş çip (hata değil) → false.
    mockDurum = 'tamam';
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.kafe') }));
    expect(screen.getByText(t('sihirbaz.onerilenler.bos'))).toBeTruthy();
    expect(onOneriHata).toHaveBeenLastCalledWith(false);
    mockDurum = 'hata';
    ekran.rerender(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={HAVUZ} onHata={jest.fn()} onAc={jest.fn()} onOneriHata={onOneriHata} />);
    expect(onOneriHata).toHaveBeenLastCalledWith(true);
    ekran.unmount();
    expect(onOneriHata).toHaveBeenLastCalledWith(false);
  });
});
