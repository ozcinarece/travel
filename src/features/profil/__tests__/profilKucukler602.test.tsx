// #602 Profil v12 takibi: boş istek listesinde "+ Ekle" çipi (KK1), kaydedilemeyen değişiklikte kısa bildirim (KK2), gezi
// kartlarında şehir (KK3 → #869 KK7), iki gizlilik seçeneği (KK5; eski `everyone` "Birlikte gezdiğim kişiler" görünür), harita etiketi (KK6).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { ProfilV12 } from '@/components/profil/ProfilV12';
import type { ProfilGezisi, ProfilOzeti } from '@/features/profil/profilV12';
import { sonSekmeSifirla } from '@/features/profil/sonSekme';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ece' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

// Sunucu: `mockHata` doluysa profil güncellemesi ve istek ekleme düşer (çevrimdışı).
let mockOzet: ProfilOzeti;
let mockHata = false;
let mockGuncellemeSayisi = 0;
jest.mock('@/lib/supabase', () => {
  const hata = { message: 'Network request failed', code: '' };
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = {};
    z.select = () => z;
    z.eq = () => z;
    z.update = () => {
      mockGuncellemeSayisi += 1;
      return z;
    };
    z.single = async () => (mockHata ? { data: null, error: hata } : { data: { id: 'ece', map_visibility: 'me' }, error: null });
    z.insert = async () => ({ error: mockHata ? hata : null });
    return z;
  };
  return { supabase: { from: () => zincir(), rpc: jest.fn(async () => ({ data: mockOzet, error: null })) } };
});

const gezi = (o: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Mardin',
  ad: null,
  start_date: '2026-09-10',
  end_date: '2026-09-12',
  tz: 'Europe/Istanbul',
  gun_sayisi: 3,
  durak_sayisi: 8,
  kisi_sayisi: 2,
  bitti: true,
  uyesiyim: false,
  kisiler: [],
  ...o,
});

const ozet = (o: Partial<ProfilOzeti> = {}): ProfilOzeti => ({
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'friends',
  harita_acik: true,
  gidilen: [6, 34],
  istek: [36],
  benim_istek: null,
  yol_arkadasi: 2,
  rozetler: {},
  geziler: [],
  ...o,
});

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockHata = false;
  mockGuncellemeSayisi = 0;
  jest.clearAllMocks();
  sonSekmeSifirla();
  void AsyncStorage.clear();
});
const ciz = (kisi = 'ece') => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={istemci}>
      <ProfilV12 kisi={kisi} />
    </QueryClientProvider>,
  );
};

describe('#602 Profil v12 küçükleri', () => {
  it('KK1: istek listesi boşken başlığın altında yalnız "+ Ekle" çipi var; dokununca il seçici açılır', async () => {
    mockOzet = ozet({ istek: [] });
    const e = ciz();
    await waitFor(() => expect(e.getByTestId('istek-ekle-cip')).toBeTruthy());
    expect(e.getAllByText('+ Ekle')).toHaveLength(1);
    fireEvent.press(e.getByTestId('istek-ekle-cip'));
    await waitFor(() => expect(e.getByText('İl ara')).toBeTruthy());
  });

  it('#869 KK2: liste doluyken de "+ Ekle" kesik çerçeveli çip olarak en sonda (başlıkta değil)', async () => {
    mockOzet = ozet();
    const e = ciz();
    await waitFor(() => expect(e.getByTestId('istek-36')).toBeTruthy());
    expect(e.getAllByTestId(/^istek-/).map((c) => c.props.testID)).toEqual(['istek-36', 'istek-ekle-cip']);
    expect(e.getAllByText('+ Ekle')).toHaveLength(1);
    expect(e.getByTestId('istek-ekle-cip')).toHaveStyle({ borderStyle: 'dashed' });
  });

  it('KK2: gizlilik kaydedilemezse "Kaydedilemedi. Bağlantını kontrol et." görünür', async () => {
    mockOzet = ozet();
    mockHata = true;
    const e = ciz();
    fireEvent.press(await e.findByTestId('profil-gizlilik'));
    fireEvent.press(await e.findByText('Yalnız ben'));
    await waitFor(() => expect(e.getByText('Kaydedilemedi. Bağlantını kontrol et.')).toBeTruthy());
  });

  it('KK2: il eklenemezse aynı bildirim görünür', async () => {
    mockOzet = ozet({ istek: [] });
    mockHata = true;
    const e = ciz();
    fireEvent.press(await e.findByTestId('istek-ekle-cip'));
    fireEvent.press(await e.findByTestId('il-sec-35'));
    await waitFor(() => expect(e.getByText('Kaydedilemedi. Bağlantını kontrol et.')).toBeTruthy());
    // Pencere kapanır (bildirim Modal'ın altında kalmaz); iyimser il geri alınır.
    await waitFor(() => expect(e.queryByText('İl ara')).toBeNull());
    expect(e.queryByTestId('istek-35')).toBeNull();
  });

  it('KK3 → #869 KK7: gezi kartının etiketinde şehir, gün sayısı ve tarih geçer; dokununca gezi açılır', async () => {
    mockOzet = ozet({ geziler: [gezi({}), gezi({ id: 'g2', sehir: 'Datça', bitti: false, start_date: '2099-01-01', end_date: '2099-01-03' })] });
    const e = ciz();
    fireEvent.press(await e.findByTestId('profil-sekme-geziler'));
    await waitFor(() => expect(e.getByRole('button', { name: /^Mardin, 3 gün, 8 durak · 10–12 Eyl$/ })).toBeTruthy());
    expect(e.getByRole('button', { name: /^Yaklaşan · \d+ gün, Datça, 3 gün/ })).toBeTruthy();
  });

  it('#869 KK7: arkadaşın katılmadığı gezisi açılmaz (düğme değil); katıldığı açılır', async () => {
    mockOzet = ozet({ id: 'deniz', ad: 'Deniz', kendi: false, gizlilik: null, geziler: [gezi({ uyesiyim: true }), gezi({ id: 'g2', sehir: 'Datça' })] });
    const e = ciz('deniz');
    fireEvent.press(await e.findByTestId('profil-sekme-geziler'));
    await waitFor(() => expect(e.getByRole('button', { name: /^Mardin, 3 gün/ })).toBeTruthy());
    expect(e.queryByRole('button', { name: /^Datça/ })).toBeNull();
    expect(e.getByLabelText(/^Datça, 3 gün/)).toBeTruthy();
  });

  it('KK5: eski `everyone` kaydı "Arkadaşlar" seçicisiyle ve "Birlikte gezdiğim kişiler ✓" ile görünür; iki seçenek var', async () => {
    mockOzet = ozet({ gizlilik: 'everyone' });
    const e = ciz();
    await waitFor(() => expect(e.getByLabelText('Haritanı kimler görsün: Arkadaşlar')).toBeTruthy());
    fireEvent.press(e.getByTestId('profil-gizlilik'));
    await waitFor(() => expect(e.getByText('Birlikte gezdiğim kişiler ✓')).toBeTruthy());
    expect(e.getByText('Yalnız ben')).toBeTruthy();
    expect(e.queryByText('Herkes')).toBeNull();
  });

  it('KK5: görünen seçenek yeniden seçilirse kayıt yazılmaz (eski `everyone` kalır)', async () => {
    mockOzet = ozet({ gizlilik: 'everyone' });
    const e = ciz();
    fireEvent.press(await e.findByTestId('profil-gizlilik'));
    fireEvent.press(await e.findByText('Birlikte gezdiğim kişiler ✓'));
    await waitFor(() => expect(e.queryByText('Birlikte gezdiğim kişiler ✓')).toBeNull());
    expect(mockGuncellemeSayisi).toBe(0);
  });

  it('KK5: `me` seçicisi', async () => {
    mockOzet = ozet({ gizlilik: 'me' });
    const e = ciz();
    await waitFor(() => expect(e.getByLabelText('Haritanı kimler görsün: Yalnız ben')).toBeTruthy());
  });

  it('KK6: harita ekran okuyucu metni', async () => {
    mockOzet = ozet({ gidilen: [6, 34], istek: [36, 34] });
    const e = ciz();
    await waitFor(() => expect(e.getByLabelText('Türkiye haritası: 2 il gidildi, 1 il isteniyor')).toBeTruthy());
  });
});
