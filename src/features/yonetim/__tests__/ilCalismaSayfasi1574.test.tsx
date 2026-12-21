import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import IlCalismaSayfasi from '@/app/(yonetim)/yonetim/(panel)/il-calisma/[il]';
import type { IlYeri, YerDurumu } from '@/features/yonetim/ilCalisma';

const mockDurumYaz = jest.fn(async (..._: unknown[]) => undefined);
const mockOnayla = jest.fn(async (..._: unknown[]) => undefined);
const mockReddet = jest.fn(async (..._: unknown[]) => undefined);
const mockYayinla = jest.fn(async (..._: unknown[]) => undefined);
const mockIste = jest.fn(async (..._: unknown[]): Promise<unknown> => ({ id: 'i1', durum: 'istendi', istendi_at: new Date().toISOString(), aday_sayisi: null, hata: null }));
let mockIstek: Record<string, unknown> | null = null;
let mockArastirma: Record<string, unknown> | null = null;
const mockArastirmaIste = jest.fn(async (..._: unknown[]): Promise<unknown> => ({ id: 'a1', durum: 'istendi', adim: 0, odak: ['muze'], odak_notu: null, istendi_at: '2026-12-21T10:00:00Z' }));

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
  useIlTanitim: () => ({ data: [] }),
  useIlIlgiAlanlari: () => ({ data: [] }),
  useIlIlgiEslemeleri: () => ({ data: undefined }),
  useIlPlanKurallari: () => ({ data: undefined }),
  ilPlanKurallariAnahtari: (s: string) => ['il-listeleri', 'il-calisma', 'plan-kurallari', s],
  ilgiAlaniAcikYaz: jest.fn(),
  tanitimOnayla: jest.fn(),
  ilgiAlaniKarar: jest.fn(),
}));
jest.mock('@/components/yonetim/il/IlAda', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { IlAda: ({ ilAdi, slug }: { ilAdi: string; slug: string }) => <Text testID="il-ada">{`${ilAdi}|${slug}`}</Text> };
});
jest.mock('@/components/yonetim/il/IlGeziler', () => ({ IlGeziler: () => null }));
jest.mock('@/features/yonetim/ilArastirmaSorgulari', () => ({
  ilArastirmaAnahtari: (s: string) => ['il-arastirma', s],
  useIlArastirma: (s: string) => {
    const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
    return useQuery({ queryKey: ['il-arastirma', s], queryFn: async () => mockArastirma });
  },
  ilArastirmaIste: (...a: unknown[]) => mockArastirmaIste(...a),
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
  useYerFotoIstegi: (id: string) => {
    const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
    return useQuery({ queryKey: ['yer-foto-adaylari', 'istek', id], queryFn: async () => mockIstek });
  },
  yerFotoIste: (...a: unknown[]) => mockIste(...a),
  yerFotoIstegiAnahtari: (id: string) => ['yer-foto-adaylari', 'istek', id],
}));

// B2b'den beri ilk sekme Onaylar; bu dosya Yerler sekmesini sınar.
const ciz = () => {
  const r = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <IlCalismaSayfasi />
    </QueryClientProvider>,
  );
  fireEvent.press(screen.getByRole('tab', { name: 'Yerler · 6' }));
  return r;
};

const tablo = () => within(screen.getByTestId('il-yer-tablosu'));
const panel = () => within(screen.getByTestId('il-yer-paneli'));

describe('#1574 B2a BO › İl çalışma alanı › Yerler', () => {
  it('ilin bütün yerleri (aday camiler, yeni ve elenen dahil) tek tabloda; sayılar çiplerde', () => {
    ciz();
    for (const y of mockYerler) expect(tablo().getByText(y.ad)).toBeTruthy();
    expect(screen.getByText('Taslak')).toBeTruthy();
    expect(screen.getByText('6 yer · 4 onay bekliyor')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Yerler · 6' })).toBeTruthy();
    for (const c of ['Hepsi · 6', 'Öneri · 2', 'Aday · 2', 'Yeni · 1', 'Elendi · 1', 'Onaylı · 1', 'Aday var · 2', 'Yok · 3']) {
      expect(screen.getByRole('button', { name: c })).toBeTruthy();
    }
    // Fotoğraf ve durum sütunu.
    expect(tablo().getByText('2 aday')).toBeTruthy();
    expect(tablo().getByText('Onaylı')).toBeTruthy();
    expect(tablo().getByText('Yeni · onayla')).toBeTruthy();
  });

  it('süzgeç çipi tabloyu daraltır; Aday seçilince yalnız camiler kalır', () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: 'Aday · 2' }));
    expect(tablo().getByText('Gökmeydan Camii')).toBeTruthy();
    expect(tablo().getByText('Şerefiye Camii')).toBeTruthy();
    expect(tablo().queryByText('Nemrut Krater Gölü')).toBeNull();
  });

  it('panel ilk yerde açılır; aday seçilip onaylanır (#1318 onay mantığı, görülen fotoğrafta)', async () => {
    ciz();
    expect(panel().getByText('Nemrut Krater Gölü')).toBeTruthy();
    expect(panel().getByText('FOTOĞRAF ADAYLARI · 2')).toBeTruthy();
    expect(panel().getByText('Dünyanın en büyük krater göllerinden')).toBeTruthy();
    const onayla = panel().getByRole('button', { name: 'Nemrut Krater Gölü için bu fotoğrafı onayla' });
    expect(onayla.props.accessibilityState.disabled).toBe(true);
    // İkinci adayı seç, önizlemesi yüklensin.
    fireEvent.press(panel().getByRole('radio', { name: 'Nemrut Krater Gölü için aday: CC0, Foto: anonim' }));
    fireEvent(screen.getByTestId('aday-foto-a2'), 'load', { nativeEvent: { source: { width: 1200, height: 800 } } });
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Nemrut Krater Gölü için bu fotoğrafı onayla' }));
    });
    expect(mockOnayla).toHaveBeenCalledTimes(1);
    expect((mockOnayla.mock.calls[0][0] as { id: string }).id).toBe('a2');
    expect(mockOnayla.mock.calls[0][1]).toBe('y1');
    expect(mockOnayla.mock.calls[0][2]).toEqual(mockBekleyen[0].adaylar.map((a) => a.yol));
  });

  it('Hepsini reddet onay sorar; Aday bırak durumu yazar', async () => {
    const onay = jest.fn(() => true);
    (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: onay };
    ciz();
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Nemrut Krater Gölü: adayların hepsini reddet' }));
    });
    expect(onay).toHaveBeenCalled();
    expect(mockReddet).toHaveBeenCalledWith('y1', mockBekleyen[0].adaylar.map((a) => a.yol));
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Nemrut Krater Gölü: Aday' }));
    });
    expect(mockDurumYaz).toHaveBeenCalledWith('y1', 'aday');
  });

  it('satıra basınca panel o yere geçer; onaylı fotoğrafı olan yerde Kaldır görünür', () => {
    ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Bitlis Kalesi:/ }));
    expect(panel().getByText('ONAYLI FOTOĞRAF')).toBeTruthy();
    expect(panel().getByText(/Foto: A\. Kaya/)).toBeTruthy();
    expect(panel().getByRole('button', { name: 'Bitlis Kalesi: onaylı fotoğrafı kaldır' })).toBeTruthy();
  });

  it('yeni yerde Öneri vurgulu; Ele durumu yazar', async () => {
    ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Meltem Büryan Salonu:/ }));
    expect(panel().getByText('Yeni')).toBeTruthy();
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Meltem Büryan Salonu: Elendi' }));
    });
    await waitFor(() => expect(mockDurumYaz).toHaveBeenCalledWith('y5', 'elendi'));
  });

  it('#1574 B2d: bekleyen adaylı yerde Yeni aday ara önce karar ister, istek açmaz', async () => {
    mockIstek = null;
    ciz();
    const dugme = await panel().findByRole('button', { name: 'Nemrut Krater Gölü için yeni fotoğraf adayı ara' });
    await act(async () => {
      fireEvent.press(dugme);
    });
    expect(mockIste).not.toHaveBeenCalled();
    expect(panel().getByText('Önce bu adaylara karar ver: birini onayla ya da hepsini reddet.')).toBeTruthy();
  });

  it('#1574 B2d: adaysız yerde Yeni aday ara kuyruğa yazar; panel "İstendi · en geç 1 saat" der (gizli yer de)', async () => {
    mockIstek = null;
    mockIste.mockClear();
    ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Şerefiye Camii:/ }));
    await act(async () => {
      fireEvent.press(await panel().findByRole('button', { name: 'Şerefiye Camii için yeni fotoğraf adayı ara' }));
    });
    expect(mockIste).toHaveBeenCalledWith('y4');
    await waitFor(() => expect(panel().getByText('İstendi · en geç 1 saat')).toBeTruthy());
    expect(panel().queryByRole('button', { name: 'Şerefiye Camii için yeni fotoğraf adayı ara' })).toBeNull();
  });

  it('#1574 B2d: sunucu reddederse (adaylar bu arada geldi) önce karar istenir', async () => {
    mockIstek = null;
    mockIste.mockImplementationOnce(async () => {
      throw Object.assign(new Error('bekleyen'), { name: 'YerFotoIstekReddi', kod: 'bekleyen' });
    });
    ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Şerefiye Camii:/ }));
    const dugme = await panel().findByRole('button', { name: 'Şerefiye Camii için yeni fotoğraf adayı ara' });
    await act(async () => {
      fireEvent.press(dugme);
    });
    expect(await panel().findByText('Önce bu adaylara karar ver: birini onayla ya da hepsini reddet.')).toBeTruthy();
  });

  it('#1574 B2d: hatalı istekte kısa mesaj ve Tekrar dene; son 24 saatte bulunamadıysa yeniden istenmez', async () => {
    mockIste.mockClear();
    mockIstek = { id: 'i0', durum: 'hata', istendi_at: new Date().toISOString(), aday_sayisi: null, hata: 'yarida' };
    const r = ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Şerefiye Camii:/ }));
    expect(await panel().findByText('Arama yarıda kaldı.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Şerefiye Camii için aday aramayı tekrar dene' }));
    });
    expect(mockIste).toHaveBeenCalledWith('y4');
    r.unmount();
    mockIstek = { id: 'i0', durum: 'bitti', istendi_at: new Date().toISOString(), aday_sayisi: 0, hata: null };
    ciz();
    fireEvent.press(tablo().getByRole('button', { name: /^Şerefiye Camii:/ }));
    expect(await panel().findByText('Aday bulunamadı · 24 saat sonra yeniden aranabilir')).toBeTruthy();
    expect(panel().queryByRole('button', { name: /yeni fotoğraf adayı ara/ })).toBeNull();
    mockIstek = null;
  });

  it('süzgeçten düşen yer panelde kalır (Yeni süzgecinde Ele)', async () => {
    ciz();
    fireEvent.press(screen.getByRole('button', { name: 'Yeni · 1' }));
    expect(panel().getByText('Meltem Büryan Salonu')).toBeTruthy();
    await act(async () => {
      fireEvent.press(panel().getByRole('button', { name: 'Meltem Büryan Salonu: Elendi' }));
    });
    expect(panel().getByText('Meltem Büryan Salonu')).toBeTruthy();
  });

  it('#1574 B6: 3B ada sekmesi Geziler ile Araştırma arasında; ilin adı ve slug ile açılır', () => {
    ciz();
    const sekmeler = screen.getAllByRole('tab');
    const i = sekmeler.findIndex((t) => within(t).queryByText('3B ada'));
    expect(i).toBeGreaterThan(0);
    expect(within(sekmeler[i - 1]).queryByText(/^Geziler/)).toBeTruthy();
    expect(within(sekmeler[i + 1]).queryByText('Araştırma')).toBeTruthy();
    fireEvent.press(sekmeler[i]);
    expect(screen.getByTestId('il-ada').props.children).toBe('Bitlis|bitlis');
  });

  it('#1574 B3a: Araştırma sekmesinde başlat önce maliyeti sorar, sonra tek ili odakla kuyruğa yazar', async () => {
    mockArastirma = null;
    const onay = jest.fn(() => true);
    (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: onay };
    ciz();
    expect(screen.queryByRole('button', { name: 'Araştırmayı başlat' })).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: 'Araştırma' }));
    const baslat = await screen.findByRole('button', { name: 'Araştırmayı başlat' });
    fireEvent.press(screen.getByRole('button', { name: 'Müzeler' }));
    fireEvent.changeText(screen.getByLabelText('Odak notu'), '  Tatvan  ');
    await act(async () => {
      fireEvent.press(baslat);
    });
    expect(onay).toHaveBeenCalledWith(expect.stringContaining('ek ücret yok (Claude planı içinde)'));
    expect(mockArastirmaIste).toHaveBeenCalledWith('bitlis', ['muze'], 'Tatvan');
  });

  it('#1574 B3a: sunucu var olan isteği döndürürse odak korunur ve söylenir', async () => {
    mockArastirma = null;
    mockArastirmaIste.mockImplementationOnce(async () => ({ id: 'a0', durum: 'bitti', adim: 6, odak: [], odak_notu: null, istendi_at: new Date().toISOString(), bitti_at: new Date().toISOString() }));
    (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: jest.fn(() => true) };
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: 'Araştırma' }));
    const baslat = await screen.findByRole('button', { name: 'Araştırmayı başlat' });
    await act(async () => {
      fireEvent.press(baslat);
    });
    expect(screen.getByText('Bu ilde açık ya da bugün biten bir araştırma var; yeni araştırma açılmadı, odağın eklenmedi.')).toBeTruthy();
  });

  it('#1574 B3b: ayda 10 il dolduysa (54000) tavan söylenir', async () => {
    mockArastirma = null;
    mockArastirmaIste.mockImplementationOnce(async () => {
      throw Object.assign(new Error('bu ay 10 il araştırıldı'), { code: '54000' });
    });
    (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: jest.fn(() => true) };
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: 'Araştırma' }));
    const baslat = await screen.findByRole('button', { name: 'Araştırmayı başlat' });
    await act(async () => {
      fireEvent.press(baslat);
    });
    expect(screen.getByText('Bu ay 10 il için araştırma açıldı. Bu ay araştırılan illeri yeniden isteyebilirsin; yeni il gelecek ay.')).toBeTruthy();
  });

  it('#1574 B3a: maliyet onayı verilmezse istek yazılmaz', async () => {
    mockArastirma = null;
    mockArastirmaIste.mockClear();
    (globalThis as { window?: unknown }).window = { ...(globalThis.window ?? {}), confirm: jest.fn(() => false) };
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: 'Araştırma' }));
    await act(async () => {
      fireEvent.press(await screen.findByRole('button', { name: 'Araştırmayı başlat' }));
    });
    expect(mockArastirmaIste).not.toHaveBeenCalled();
  });

  it('kırıntı il listesine bağlantı', () => {
    ciz();
    expect(screen.getByRole('link', { name: 'İl çalışma alanı ›' })).toBeTruthy();
  });
});
