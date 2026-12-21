import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import IlCalismaSayfasi from '@/app/(yonetim)/yonetim/(panel)/il-calisma/[il]';
import type { IlYeri, YerDurumu } from '@/features/yonetim/ilCalisma';

const mockDurumYaz = jest.fn(async (..._: unknown[]) => undefined);
const mockOnayla = jest.fn(async (..._: unknown[]) => undefined);
const mockReddet = jest.fn(async (..._: unknown[]) => undefined);
const mockYayinla = jest.fn(async (..._: unknown[]) => undefined);
const mockTanitim = jest.fn(async (..._: unknown[]) => undefined);
const mockIlgi = jest.fn(async (..._: unknown[]) => undefined);

const yer = (id: string, ad: string, durum: YerDurumu, sira: number, ek: Partial<IlYeri> = {}): IlYeri => ({
  id,
  il_slug: 'bitlis',
  sira,
  ad,
  kategori: 'tarih',
  amaclar: [],
  ilce: 'Merkez',
  merkeze_km: null,
  neden: null,
  place_id: null,
  gorunur: durum === 'oneri',
  durum,
  foto_url: null,
  foto_atif: null,
  konum_dogrulanamadi: false,
  ...ek,
});

// Bitlis: gizli küçük camiler (bugün `aday`) dahil ilin bütün yerleri.
const mockYerler: IlYeri[] = [
  yer('y1', 'Nemrut Krater Gölü', 'oneri', 1, { ilce: 'Tatvan', kategori: 'doga', neden: 'Dünyanın en büyük krater göllerinden' }),
  yer('y2', 'Bitlis Kalesi', 'oneri', 2, {
    foto_url: 'https://x.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bitlis/aaaaaaaaaaaaaaaaaaaaaaaa.webp',
    foto_atif: { yazar: 'A. Kaya', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:K.jpg' },
  }),
  yer('y3', 'Gökmeydan Camii', 'aday', 3),
  yer('y4', 'Şerefiye Camii', 'aday', 4),
  yer('y5', 'Meltem Büryan Salonu', 'yeni', 5, { ilce: 'Tatvan', kategori: 'yemek' }),
  yer('y6', 'Kef Kalesi', 'elendi', 6, { ilce: 'Adilcevaz' }),
];
const aday = (id: string, sira: number, lisans: string, yazar: string) => ({
  id,
  sira,
  yol: `yer/bitlis/${id.padEnd(24, '0')}.webp`,
  kaynak: 'commons' as const,
  sayfa_url: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
  lisans,
  yazar,
  atif: `Foto: ${yazar} · ${lisans}`,
  created_at: '2026-12-10T10:00:00Z',
});
const mockBekleyen = [
  { oneri_id: 'y1', ad: 'Nemrut Krater Gölü', sira: 1, adaylar: [aday('a1', 1, 'CC BY-SA 4.0', 'M. Yıldız'), aday('a2', 2, 'CC0', '')] },
  { oneri_id: 'y3', ad: 'Gökmeydan Camii', sira: 3, adaylar: [aday('a3', 1, 'CC BY 4.0', 'B. Er')] },
];

const mockTanitimSatirlari = [
  { alan: 'havalimani', taslak: 'Yok · en yakın Muş (~1 sa), Van (~2 sa)', onayli: null, kaynaklar: [] },
  { alan: 'mevsim_notu', taslak: "Nemrut yolu kasım–mayıs kapalı; kışın Tatvan'da kayak", onayli: null, kaynaklar: [] },
  { alan: 'bolge', taslak: 'Doğu Anadolu', onayli: 'Doğu Anadolu', kaynaklar: [] },
  { alan: 'one_cikan', taslak: ['y1', 'y2'], onayli: null, kaynaklar: [] },
];
const mockIlgiAlanlari = [
  { id: 'i1', sira: 1, ad: 'Tarih', aciklama: 'Kale, medrese, kervansaray', acik: true, durum: 'bekliyor', yer_sayisi: 5 },
  { id: 'i2', sira: 2, ad: 'Doğa', aciklama: null, acik: true, durum: 'onayli', yer_sayisi: 3 },
];

jest.mock('expo-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => children, useLocalSearchParams: () => ({ il: 'bitlis' }), usePathname: () => '/yonetim/il-calisma/bitlis' }));
jest.mock('@/components/yonetim/Kabuk', () => {
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    YonetimSayfasi: ({
      baslik,
      kirinti,
      rozet,
      eylemler,
      children,
    }: {
      baslik: string;
      kirinti?: React.ReactNode;
      rozet?: React.ReactNode;
      eylemler?: React.ReactNode;
      children?: React.ReactNode;
    }) => (
      <View>
        {kirinti}
        <Text>{baslik}</Text>
        {rozet}
        {eylemler}
        {children}
      </View>
    ),
    Aciklama: ({ children }: { children?: React.ReactNode }) => <Text>{children}</Text>,
  };
});
jest.mock('@/components/yonetim/gezi/MekanArama', () => ({ MekanArama: () => null }));
jest.mock('@/features/yonetim/geziSorgulari', () => ({ useYonetimSehirleri: () => ({ data: [] }) }));
jest.mock('@/features/yonetim/ilOneriSorgulari', () => ({
  IL_LISTELERI: ['il-listeleri'],
  useIlListeleri: () => ({ isPending: false, data: [{ il_slug: 'bitlis', il: 'Bitlis', yayinda: false, degistiren: 'rehber', degisti_at: null }] }),
  ilListesiYayinla: (...a: unknown[]) => mockYayinla(...a),
  ilOneriEkle: jest.fn(),
  ilOneriGuncelle: jest.fn(),
  ilOneriSil: jest.fn(),
}));
jest.mock('@/features/yonetim/ilCalismaSorgulari', () => ({
  ilYerleriAnahtari: (s: string) => ['il-listeleri', 'il-calisma', 'yerler', s],
  useIlYerleri: () => ({ data: mockYerler, isPending: false }),
  yerDurumuYaz: (...a: unknown[]) => mockDurumYaz(...a),
  ilTanitimAnahtari: (s: string) => ['il-listeleri', 'il-calisma', 'tanitim', s],
  ilIlgiAnahtari: (s: string) => ['il-listeleri', 'il-calisma', 'ilgi', s],
  useIlTanitim: () => ({ data: mockTanitimSatirlari }),
  useIlIlgiAlanlari: () => ({ data: mockIlgiAlanlari }),
  useIlIlgiEslemeleri: () => ({ data: undefined }),
  useIlPlanKurallari: () => ({ data: undefined }),
  ilPlanKurallariAnahtari: (s: string) => ['il-listeleri', 'il-calisma', 'plan-kurallari', s],
  ilgiAlaniAcikYaz: jest.fn(),
  tanitimOnayla: (...a: unknown[]) => mockTanitim(...a),
  ilgiAlaniKarar: (...a: unknown[]) => mockIlgi(...a),
}));
jest.mock('@/components/yonetim/il/IlAda', () => ({ IlAda: () => null }));
jest.mock('@/components/yonetim/il/IlGeziler', () => ({ IlGeziler: () => null }));
jest.mock('@/features/yonetim/ilArastirmaSorgulari', () => ({
  ilArastirmaAnahtari: (s: string) => ['il-arastirma', s],
  useIlArastirma: (s: string) => {
    const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
    return useQuery({ queryKey: ['il-arastirma', s], queryFn: async () => null });
  },
  ilArastirmaIste: jest.fn(),
}));
jest.mock('@/features/yonetim/ilGeziSorgulari', () => ({ useIlGezileri: () => ({ data: [] }), useIlGeziOzeti: () => ({ data: undefined }) }));
jest.mock('@/features/yonetim/yerFotoSorgulari', () => ({
  YER_FOTO_ADAYLARI: ['yer-foto-adaylari'],
  onayliKopyaSil: jest.fn(),
  useYerFotoAdaylari: () => ({ data: { yerler: mockBekleyen, adresler: Object.fromEntries(mockBekleyen.flatMap((b) => b.adaylar.map((a) => [a.yol, `https://imza/${a.yol}`]))) } }),
  yerFotoOnayla: (...a: unknown[]) => mockOnayla(...a),
  yerFotoAdaylariniReddet: (...a: unknown[]) => mockReddet(...a),
  yerFotoKaldir: jest.fn(),
  KopyaSilinemedi: class extends Error {},
}));

const ciz = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <IlCalismaSayfasi />
    </QueryClientProvider>,
  );
const grup = (id: string) => within(screen.getByTestId(id));
const onayVer = () => {
  const onay = jest.fn(() => true);
  (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: onay };
  return onay;
};

describe('#1574 B2b BO › İl çalışma alanı › Onaylar', () => {
  it('ilk sekme Onaylar; rozette, başlıkta ve çiplerde aynı sayılar; dört grup', () => {
    ciz();
    // 1 yeni yer + 3 fotoğraf adayı (2 yerde) + 3 tanıtım alanı + 1 ilgi alanı.
    const sekme = screen.getByRole('tab', { name: /^Onaylar/ });
    expect(sekme.props.accessibilityState.selected).toBe(true);
    expect(within(sekme).getByText('8')).toBeTruthy();
    expect(screen.getByText('6 yer · 8 onay bekliyor')).toBeTruthy();
    for (const c of ['Hepsi · 8', 'Yeni yer · 1', 'Fotoğraf · 3', 'Tanıtım · 3', 'İlgi alanı · 1']) expect(screen.getByRole('button', { name: c })).toBeTruthy();
    expect(screen.getByText('Onayladığın her şey "Uygulamada yayınla" ile birlikte uygulamaya geçer')).toBeTruthy();
    expect(grup('onay-yer').getByText('Meltem Büryan Salonu')).toBeTruthy();
    expect(grup('onay-foto').getByText('FOTOĞRAFLAR · 2 YER')).toBeTruthy();
    expect(grup('onay-foto').getByText('Gökmeydan Camii')).toBeTruthy();
    // Onaylıdan farklı olmayan bölge beklemez; öne çıkan, yer adlarıyla.
    expect(grup('onay-tanitim').queryByText('BÖLGE')).toBeNull();
    expect(grup('onay-tanitim').getByText('Nemrut Krater Gölü · Bitlis Kalesi')).toBeTruthy();
    expect(grup('onay-ilgi').getByText('Tarih')).toBeTruthy();
    expect(grup('onay-ilgi').queryByText('Doğa')).toBeNull();
  });

  it('süzgeç çipi grupları daraltır', () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: 'Tanıtım · 3' }));
    expect(screen.getByTestId('onay-tanitim')).toBeTruthy();
    expect(screen.queryByTestId('onay-foto')).toBeNull();
    expect(screen.queryByTestId('onay-yer')).toBeNull();
  });

  it('yeni yer satırında Öneri durumu yazar', async () => {
    ciz();
    await act(async () => {
      fireEvent.press(grup('onay-yer').getByRole('button', { name: 'Meltem Büryan Salonu: Öneri' }));
    });
    expect(mockDurumYaz).toHaveBeenCalledWith('y5', 'oneri');
  });

  it('yeni yer kararı yazılamazsa satır kalır ve hata görünür', async () => {
    mockDurumYaz.mockRejectedValueOnce(new Error('ağ'));
    ciz();
    await act(async () => {
      fireEvent.press(grup('onay-yer').getByRole('button', { name: 'Meltem Büryan Salonu: Elendi' }));
    });
    expect(grup('onay-yer').getByText('Meltem Büryan Salonu')).toBeTruthy();
    expect(grup('onay-yer').getByRole('alert')).toBeTruthy();
  });

  it('fotoğraf: görülen adayı seçip onaylar (#1318 mantığı); Reddet onay sorar', async () => {
    ciz();
    const onayla = grup('onay-foto').getByRole('button', { name: 'Nemrut Krater Gölü: seçili fotoğrafı onayla' });
    expect(onayla.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(grup('onay-foto').getByRole('radio', { name: 'Nemrut Krater Gölü için aday: CC0, Foto: anonim' }));
    fireEvent(screen.getByTestId('onay-foto-a2'), 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    await act(async () => {
      fireEvent.press(grup('onay-foto').getByRole('button', { name: 'Nemrut Krater Gölü: seçili fotoğrafı onayla' }));
    });
    expect((mockOnayla.mock.calls[0][0] as { id: string }).id).toBe('a2');
    expect(mockOnayla.mock.calls[0][1]).toBe('y1');
    expect(mockOnayla.mock.calls[0][2]).toEqual(mockBekleyen[0].adaylar.map((a) => a.yol));
    const soru = onayVer();
    await act(async () => {
      fireEvent.press(grup('onay-foto').getByRole('button', { name: 'Gökmeydan Camii: adayların hepsini reddet' }));
    });
    expect(soru).toHaveBeenCalled();
    expect(mockReddet).toHaveBeenCalledWith('y3', [mockBekleyen[1].adaylar[0].yol]);
  });

  it('Her yerde ilk adayı onayla: yalnız önizlemesi görülen ilk adaylar, sırayla', async () => {
    mockOnayla.mockClear();
    ciz();
    fireEvent(screen.getByTestId('onay-foto-a1'), 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    const soru = onayVer();
    await act(async () => {
      fireEvent.press(grup('onay-foto').getByRole('button', { name: 'Her yerde ilk adayı onayla' }));
    });
    expect(soru).toHaveBeenCalledWith('1 yerde ilk aday onaylansın mı? Önizlemesi açılmayan yer atlanır.');
    expect(mockOnayla).toHaveBeenCalledTimes(1);
    expect((mockOnayla.mock.calls[0][0] as { id: string }).id).toBe('a1');
  });

  it('tanıtım: Onayla taslağı onaylar; Düzenle sonrası yazılan değer onaylanır; geçersizde Onayla kapalı', async () => {
    mockTanitim.mockClear();
    ciz();
    await act(async () => {
      fireEvent.press(grup('onay-tanitim').getByRole('button', { name: 'Havalimanı: onayla' }));
    });
    expect(mockTanitim).toHaveBeenCalledWith('bitlis', 'havalimani', 'Yok · en yakın Muş (~1 sa), Van (~2 sa)', false);
    fireEvent.press(grup('onay-tanitim').getByRole('button', { name: 'Mevsim notu: düzenle' }));
    const kutu = grup('onay-tanitim').getByLabelText('Mevsim notu');
    fireEvent.changeText(kutu, '   ');
    expect(grup('onay-tanitim').getByRole('button', { name: 'Mevsim notu: onayla' }).props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(kutu, 'Nemrut yolu kışın kapalı');
    await act(async () => {
      fireEvent.press(grup('onay-tanitim').getByRole('button', { name: 'Mevsim notu: onayla' }));
    });
    expect(mockTanitim).toHaveBeenLastCalledWith('bitlis', 'mevsim_notu', 'Nemrut yolu kışın kapalı', true);
    // Öne çıkan yerler seçimle düzenlenir; Onaylar'da Düzenle yok.
    expect(grup('onay-tanitim').queryByRole('button', { name: 'Öne çıkan: düzenle' })).toBeNull();
  });

  it('ilgi alanı: Onayla ve Reddet (onay sorar)', async () => {
    ciz();
    await act(async () => {
      fireEvent.press(grup('onay-ilgi').getByRole('button', { name: 'Tarih ilgi alanını onayla' }));
    });
    expect(mockIlgi).toHaveBeenCalledWith('i1', 'onay');
    const soru = onayVer();
    await act(async () => {
      fireEvent.press(grup('onay-ilgi').getByRole('button', { name: 'Tarih ilgi alanını reddet (kapanır, uygulamada çıkmaz)' }));
    });
    expect(soru).toHaveBeenCalled();
    expect(mockIlgi).toHaveBeenLastCalledWith('i1', 'ret');
  });
});
