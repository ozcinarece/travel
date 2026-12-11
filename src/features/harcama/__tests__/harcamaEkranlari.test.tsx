// #183: Harcamalar sekmesi (KK1–KK3), Harcama ekle formu (KK4: paylar ve yuvarlama), Bakiyeler (KK6: ödeşme) ve Gezi sayfası
// (KK8 özet kartı, KK9 8. adım) gerçek kancalarıyla çizilir. Supabase sahte: tablolar fikstürden; yazmalar (rpc, insert) kaydedilir;
// Edge Function çağrıları ve fetch sayılır — bu ekranların hiçbiri Google'a gitmez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, ScrollView, Share, StyleSheet } from 'react-native';
import type { ReactElement, ReactNode } from 'react';

import { paraMetni } from '@/features/harcama/hesap';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';

import BakiyelerEkrani from '../../../app/seyahat/[id]/bakiyeler';
import GeziEkrani from '../../../app/seyahat/[id]/(sekmeler)/gezi';
import HarcamaSekmesi from '../../../app/seyahat/[id]/(sekmeler)/harcama';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
// Geri hapı harita bileşeniyle aynı dosyada; yerel harita modülü jest'te yok.
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///fis.jpg', mimeType: 'image/jpeg' }] }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: 'yok' }), yakinDurakId: () => null }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
}));

type Tablolar = Record<string, unknown[]>;
let mockTablolar: Tablolar = {};
const mockKayit = { invoke: [] as string[], rpc: [] as { ad: string; args: Record<string, unknown> }[], ekle: [] as { tablo: string; satir: unknown }[] };
function mockSorgu(tablo: string) {
  let tek = false;
  const zincir: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_hedef, ad) {
        if (ad === 'then') {
          const satirlar = mockTablolar[tablo] ?? [];
          const sonuc = tek ? { data: satirlar[0] ?? null, error: satirlar[0] ? null : { code: 'PGRST116' } } : { data: satirlar, error: null };
          return (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve(sonuc).then(coz, red);
        }
        if (ad === 'single' || ad === 'maybeSingle') {
          return () => {
            tek = true;
            return zincir;
          };
        }
        if (ad === 'insert') {
          return (satir: unknown) => {
            mockKayit.ekle.push({ tablo, satir });
            return zincir;
          };
        }
        return () => zincir;
      },
    },
  );
  return zincir;
}
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => mockSorgu(tablo),
    rpc: async (ad: string, args: Record<string, unknown>) => {
      mockKayit.rpc.push({ ad, args });
      if (ad === 'harcama_kaydet') return { data: 'yeni-harcama', error: null };
      if (ad === 'icerik_mekan_bilgileri') return { data: [], error: null };
      return { data: null, error: { message: `beklenmeyen rpc ${ad}` } };
    },
    functions: {
      invoke: async (ad: string) => {
        mockKayit.invoke.push(ad);
        return { data: null, error: { message: 'Google isteği beklenmiyordu' } };
      },
    },
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: null, error: { message: 'yok' } }),
        // #293: takılan ağda yükleme 90 sn'de kesilir (agFetch); storage-js bunu hata olarak döndürür.
        upload: async () => ({ data: null, error: new TypeError('Network request failed (zaman aşımı)') }),
      }),
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
  },
}));

const IST = 'Europe/Istanbul';
/** #1234 KK2: tek öğe okunan satırların içindekiler `aria-hidden`; sorgular gizlileri de arar. */
const GIZLI = { includeHiddenElements: true } as const;
const pay = (user_id: string, pay_kurus: number) => ({ user_id, pay_kurus });
const harcama = (id: string, aciklama: string, tl: number, odeyen: string, paylar: { user_id: string; pay_kurus: number }[], created_at: string, kategori = 'yemek') => ({
  id,
  trip_id: 't1',
  aciklama,
  tutar_kurus: tl,
  para_birimi: 'TRY',
  tl_kurus: tl,
  kategori,
  odeyen_id: odeyen,
  stop_id: null,
  fis_yolu: null,
  olusturan: odeyen,
  created_at,
  updated_at: created_at,
  harcama_paylari: paylar,
});

/** Üç kişi (Ece = ben, sahip; Ayşe; Mert). Ece 550'yi üçe, Mert 90'ı üçe böldü → Ayşe Ece'ye borçlu, Mert de. */
function fikstur(baslangic: string, gunAdedi = 3): Tablolar {
  return {
    trips: [
      {
        id: 't1',
        name: 'Eskişehir Gezisi',
        city_label: 'Eskişehir',
        country_code: 'TR',
        lat: 39.7767,
        lng: 30.5206,
        tz: IST,
        start_date: baslangic,
        end_date: tarihEkle(baslangic, gunAdedi - 1),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: Array.from({ length: gunAdedi }, (_, i) => ({ id: `g${i + 1}`, trip_id: 't1', index: i + 1, date: tarihEkle(baslangic, i), start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [],
    stops: [],
    stays: [],
    members: [
      { trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' },
      { trip_id: 't1', user_id: 'ayse', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z' },
      { trip_id: 't1', user_id: 'mert', guest: false, display_name: 'Mert', role: 'member', joined_at: '2026-10-03T00:00:00Z' },
    ],
    profiles: [],
    oylar: [],
    sehirler: [],
    yerler: [],
    geziler: [],
    harcamalar: [
      harcama('h1', 'Tramvay', 9000, 'mert', [pay('ben', 3000), pay('ayse', 3000), pay('mert', 3000)], '2026-10-17T11:00:00Z', 'ulasim'),
      harcama('h2', 'Çibörek öğle yemeği', 55000, 'ben', [pay('ben', 18334), pay('ayse', 18333), pay('mert', 18333)], '2026-10-17T09:30:00Z'),
      harcama('h3', 'Kahve', 18000, 'ben', [pay('ben', 18000)], '2026-10-16T08:00:00Z'),
    ],
    odesmeler: [],
    odeme_bilgileri: [{ user_id: 'ayse', iban: 'TR330006100519786457841326' }],
    changes: [],
  };
}

const fetchSahte = jest.fn(async () => {
  throw new Error('ağ isteği beklenmiyordu');
});
const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  fetchSahte.mockClear();
  globalThis.fetch = fetchSahte as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockKayit.invoke = [];
  mockKayit.rpc = [];
  mockKayit.ekle = [];
});
afterEach(() => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
});

function ciz(ekran: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(ekran, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
const sakinles = async (qc: QueryClient) => {
  await waitFor(() => expect(qc.isFetching()).toBe(0));
  await new Promise((c) => setTimeout(c, 10));
  await waitFor(() => expect(qc.isFetching()).toBe(0));
};
const googleYok = () => {
  expect(mockKayit.invoke).toEqual([]);
  expect(fetchSahte).not.toHaveBeenCalled();
};

describe('#183 Harcamalar sekmesi', () => {
  it('KK1–KK2: toplam, kişi başı, senin durumun + kime ne; günlere göre liste, satır özeti ve payın', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getAllByText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    expect(getByText('820 ₺')).toBeTruthy();
    expect(getByText('kişi başı 273 ₺')).toBeTruthy();
    // Ece: 550 + 180 ödedi; payları 30 + 183,34 + 180 → +336,66. Ayşe 213,33, Mert 123,33 borçlu (sadeleştirilmiş).
    expect(getByText('+336,66 ₺')).toBeTruthy();
    expect(getByText('Ayşe 213,33 · Mert 123,33')).toBeTruthy();
    expect(getByText('Tümü · 3')).toBeTruthy();
    expect(getByText('Benim · 2')).toBeTruthy();
    expect(getByText('CUMARTESİ 17')).toBeTruthy();
    expect(getByText('Mert ödedi · 3\'e eşit')).toBeTruthy();
    expect(getByText('sen ödedin · yalnız sen')).toBeTruthy();
    expect(getByText('payın 183,34 ₺')).toBeTruthy();
    expect(getAllByText('payın 30 ₺')).toHaveLength(1);
    // Filtre: Benim → yalnız Ece'nin ödedikleri.
    fireEvent.press(getByText('Benim · 2'));
    await waitFor(() => expect(() => getByText('Tramvay')).toThrow());
    googleYok();
  });

  it('#1387 KK5: borçluyken durum satırı kişi adına kişi kuralıyla ek alır ("Ali Demirci\'ye", "Demirci\'ne" değil)', async () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    f.members = (f.members as { user_id: string }[]).map((u) => (u.user_id === 'mert' ? { ...u, display_name: 'Ali Demirci' } : u));
    f.harcamalar = [harcama('h1', 'Otel', 90000, 'mert', [pay('ben', 30000), pay('ayse', 30000), pay('mert', 30000)], '2026-10-17T11:00:00Z', 'konaklama')];
    mockTablolar = f;
    const { getByText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    expect(getByText("Ali Demirci'ye 300")).toBeTruthy();
  });

  it('#1409 KK1: ek kurulamayan (rakamla biten) adda durum satırı ad ile tutarı " · " ile ayırır ("Ayşe 2 · 300")', async () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    f.members = (f.members as { user_id: string }[]).map((u) => (u.user_id === 'mert' ? { ...u, display_name: 'Ayşe 2' } : u));
    f.harcamalar = [harcama('h1', 'Otel', 90000, 'mert', [pay('ben', 30000), pay('ayse', 30000), pay('mert', 30000)], '2026-10-17T11:00:00Z', 'konaklama')];
    mockTablolar = f;
    const { getByText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    expect(getByText('Ayşe 2 · 300')).toBeTruthy();
  });

  it('KK4: "+ Harcama" → 100 ₺ üçe eşit; kuruş farkı ödeyene; harcama_kaydet payları ₺ toplamına eşit', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getByLabelText, getByRole, getAllByText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    fireEvent.press(getByLabelText('Harcama ekle'));
    await waitFor(() => getByLabelText('Tutar'));
    fireEvent.changeText(getByLabelText('Tutar'), '100');
    fireEvent.changeText(getByLabelText('Açıklama (ör. Tramvay)'), 'Müze');
    fireEvent.press(getByText('Bilet'));
    await waitFor(() => expect(getAllByText('33,34 ₺')).toHaveLength(1));
    expect(getAllByText('33,33 ₺')).toHaveLength(2);
    // Mert bölüşümden çıkar → ikiye.
    fireEvent.press(getByRole('checkbox', { name: 'Mert' }));
    await waitFor(() => expect(getAllByText('50 ₺')).toHaveLength(2));
    fireEvent.press(getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'harcama_kaydet')).toBe(true));
    const args = mockKayit.rpc.find((r) => r.ad === 'harcama_kaydet')!.args;
    expect(args).toMatchObject({ p_trip_id: 't1', p_id: null, p_aciklama: 'Müze', p_tutar_kurus: 10000, p_para_birimi: 'TRY', p_tl_kurus: 10000, p_kategori: 'bilet', p_odeyen: 'ben', p_stop_id: null });
    expect(args.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 5000 },
      { user_id: 'ayse', pay_kurus: 5000 },
    ]);
    googleYok();
  });

  it('#293: fiş yüklemesi zaman aşımına düşerse "Fiş yüklenemedi" çıkar, fiş eklenmez, Kaydet yeniden açılır', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getByLabelText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    fireEvent.press(getByLabelText('Harcama ekle'));
    await waitFor(() => getByLabelText('Tutar'));
    fireEvent.changeText(getByLabelText('Tutar'), '100');
    // Seçilen dosyanın gövdesi cihazdan okunur (yerel dosya, ağ değil).
    fetchSahte.mockImplementationOnce((async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })) as never);
    fireEvent.press(getByLabelText('Fiş fotoğrafı ekle'));
    await waitFor(() => getByText('Fiş yüklenemedi. Tekrar dener misin?'));
    expect(getByLabelText('Fiş fotoğrafı ekle')).toBeTruthy();
    fireEvent.press(getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'harcama_kaydet')).toBe(true));
    expect(mockKayit.rpc.find((r) => r.ad === 'harcama_kaydet')!.args).toMatchObject({ p_tutar_kurus: 10000, p_fis_yolu: null });
    expect(mockKayit.invoke).toEqual([]);
  });

  it('#232 KK2/KK4: bölüşümde kişinin adına dokunmak onay kutusu gibi dahil eder ya da çıkarır; rol checkbox, durum doğru', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getByLabelText, getByRole, getAllByText, getByTestId, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    fireEvent.press(getByLabelText('Harcama ekle'));
    await waitFor(() => getByLabelText('Tutar'));
    fireEvent.changeText(getByLabelText('Tutar'), '100');
    const satir = getByRole('checkbox', { name: 'Mert' });
    expect(satir.props.accessibilityRole).toBe('checkbox');
    expect(satir.props.accessibilityState).toMatchObject({ checked: true });
    // Adın kendisine dokun (kutuya değil) → Mert çıkar, ikiye bölünür.
    fireEvent.press(getByText('Mert'));
    await waitFor(() => expect(getAllByText('50 ₺')).toHaveLength(2));
    expect(getByRole('checkbox', { name: 'Mert' }).props.accessibilityState).toMatchObject({ checked: false });
    // Tekrar dokun → geri dahil, üçe bölünür.
    fireEvent.press(getByText('Mert'));
    await waitFor(() => expect(getAllByText('33,33 ₺')).toHaveLength(2));
    expect(getByRole('checkbox', { name: 'Mert' }).props.accessibilityState).toMatchObject({ checked: true });
    // Görsel kutu da çalışır ama ekran okuyucuda ikinci bir onay kutusu olarak görünmez.
    const kutu = getByTestId('kisi-kutu-mert', { includeHiddenElements: true });
    expect(kutu.props.accessible).toBe(false);
    fireEvent.press(kutu);
    await waitFor(() => expect(getAllByText('50 ₺')).toHaveLength(2));
  });

  it('KK5: döviz — 45 € × 36,25 = 1.631,25 ₺; paylar ₺ üzerinden', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getByLabelText, qc } = ciz(<HarcamaSekmesi />);
    await waitFor(() => getByText('Toplam · 3 kişi'));
    await sakinles(qc);
    fireEvent.press(getByLabelText('Harcama ekle'));
    await waitFor(() => getByLabelText('Tutar'));
    fireEvent.changeText(getByLabelText('Tutar'), '45');
    fireEvent.press(getByLabelText('Para birimi'));
    fireEvent.press(getByText('€ EUR'));
    fireEvent.changeText(getByLabelText('1 EUR kaç ₺'), '36,25');
    await waitFor(() => getByText(`≈ ${paraMetni(163125)}`));
    fireEvent.press(getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'harcama_kaydet')).toBe(true));
    const args = mockKayit.rpc.find((r) => r.ad === 'harcama_kaydet')!.args as { p_paylar: { pay_kurus: number }[] };
    expect(args).toMatchObject({ p_tutar_kurus: 4500, p_para_birimi: 'EUR', p_tl_kurus: 163125 });
    expect(args.p_paylar.reduce((a, p) => a + p.pay_kurus, 0)).toBe(163125);
  });
});

describe('#224 Harcama ekle: sabit alt çubuk (kanvas 25d)', () => {
  const dortKisi = () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    (f.members as unknown[]).push({ trip_id: 't1', user_id: 'deniz', guest: false, display_name: 'Deniz', role: 'member', joined_at: '2026-10-04T00:00:00Z' });
    return f;
  };
  const formuAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 4 kişi'));
    await sakinles(r.qc);
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    return r;
  };

  it('KK1 · KK4: 4 kişi, tutar odakta (klavye açık) → fiş ve Kaydet kayan gövdenin dışında, alt çubukta; Kaydet basılır', async () => {
    mockTablolar = dortKisi();
    const { getByLabelText, getByTestId } = await formuAc();
    const tutar = getByLabelText('Tutar');
    fireEvent(tutar, 'focus');
    fireEvent.changeText(tutar, '550');
    const govde = getByTestId('harcama-form-govde');
    const cubuk = getByTestId('harcama-alt-cubuk');
    expect(within(govde).queryByText('Kaydet')).toBeNull();
    expect(within(govde).queryByLabelText('Fiş fotoğrafı ekle')).toBeNull();
    expect(within(cubuk).getByLabelText('Fiş fotoğrafı ekle')).toBeTruthy();
    expect(StyleSheet.flatten(cubuk.props.style)).toMatchObject({ borderTopWidth: 1, borderTopColor: '#dde3f6', backgroundColor: '#ffffff' });
    // Bölüşümdeki 4 kişi gövdede (arkada kayar).
    for (const ad of ['Ayşe', 'Mert', 'Deniz']) expect(within(govde).getByRole('checkbox', { name: ad })).toBeTruthy();
    fireEvent.press(within(cubuk).getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((r) => r.ad === 'harcama_kaydet')).toBe(true));
    const args = mockKayit.rpc.find((r) => r.ad === 'harcama_kaydet')!.args as { p_paylar: { pay_kurus: number }[] };
    expect(args.p_paylar).toHaveLength(4);
    expect(args.p_paylar.reduce((a, p) => a + p.pay_kurus, 0)).toBe(55000);
    googleYok();
  });

  it('KK2: Kaydet soluksa nedeni çubukta tek satır: tutar yok → kimse seçili değil → Tutar modunda kalan', async () => {
    mockTablolar = dortKisi();
    const { getByLabelText, getByRole, getByText, getByTestId, queryByText } = await formuAc();
    const cubuk = () => getByTestId('harcama-alt-cubuk');
    expect(within(cubuk()).getByText('Tutarı yaz')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Tutar'), '100');
    await waitFor(() => expect(queryByText('Tutarı yaz')).toBeNull());
    for (const ad of ['Ece', 'Ayşe', 'Mert', 'Deniz']) fireEvent.press(getByRole('checkbox', { name: ad }));
    await waitFor(() => within(cubuk()).getByText('Bölüşecek en az bir kişi seç'));
    fireEvent.press(getByRole('checkbox', { name: 'Ayşe' }));
    await waitFor(() => expect(queryByText('Bölüşecek en az bir kişi seç')).toBeNull());
    // Tutar modu: Ayşe'nin kutusu 100 ile dolar; 40'a inince kalan uyarısı çubuğa taşınır (gövdede yok).
    fireEvent.press(getByText('Tutar'));
    fireEvent.changeText(getByLabelText('Ayşe tutarı'), '40');
    await waitFor(() => within(cubuk()).getByText(`Dağıtılacak ${paraMetni(6000)} kaldı`));
    expect(within(getByTestId('harcama-form-govde')).queryByText(`Dağıtılacak ${paraMetni(6000)} kaldı`)).toBeNull();
    expect(StyleSheet.flatten(within(cubuk()).getByText(`Dağıtılacak ${paraMetni(6000)} kaldı`).props.style)).toMatchObject({ fontSize: 13, color: '#b4531a' });
  });

  it('KK2: TRY dışı para biriminde kur boşsa neden "EUR kurunu yaz"', async () => {
    mockTablolar = dortKisi();
    const { getByLabelText, getByText, getByTestId } = await formuAc();
    fireEvent.changeText(getByLabelText('Tutar'), '45');
    fireEvent.press(getByLabelText('Para birimi'));
    fireEvent.press(getByText('€ EUR'));
    await waitFor(() => within(getByTestId('harcama-alt-cubuk')).getByText('EUR kurunu yaz'));
  });

  it('KK3: tutar alanı odaktayken kutu 2 px #2C64F5 kenar alır, odak gidince kenar saydam (yer değişmez)', async () => {
    mockTablolar = dortKisi();
    const { getByLabelText, getByTestId } = await formuAc();
    const kutu = () => StyleSheet.flatten(getByTestId('harcama-tutar-kutu').props.style);
    expect(kutu()).toMatchObject({ borderWidth: 2, borderColor: 'transparent' });
    fireEvent(getByLabelText('Tutar'), 'focus');
    await waitFor(() => expect(kutu()).toMatchObject({ borderWidth: 2, borderColor: '#2c64f5' }));
    fireEvent(getByLabelText('Tutar'), 'blur');
    await waitFor(() => expect(kutu()).toMatchObject({ borderColor: 'transparent' }));
  });
});

describe('#1162 Harcama ekle takibi (kanvas 25b)', () => {
  // Şerit 240 px; beş çip 80 px, aralık 6 → Yemek 0, Ulaşım 86, Konaklama 172, Bilet 258, Diğer 344 (sağ kenarı 424).
  const KATLAR = ['yemek', 'ulasim', 'konaklama', 'bilet', 'diger'] as const;
  const yerlesim = (r: ReturnType<typeof ciz>) => {
    fireEvent(r.getByTestId('harcama-kategori-seridi'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 240, height: 44 } } });
    KATLAR.forEach((kat, i) => fireEvent(r.getByTestId(`kategori-cip-${kat}`), 'layout', { nativeEvent: { layout: { x: i * 86, y: 5, width: 80, height: 34 } } }));
    // Eski hata `onContentSizeChange`'te sona kaydırıyordu; o olay da gelsin ki geri dönüş testte yakalansın.
    fireEvent(r.getByTestId('harcama-kategori-seridi'), 'contentSizeChange', 424, 44);
  };
  const proto = ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void; scrollToEnd: (o: unknown) => void };
  let kaydir: jest.SpiedFunction<(o: unknown) => void>;
  let sonaKaydir: jest.SpiedFunction<(o: unknown) => void>;
  beforeEach(() => {
    kaydir = jest.spyOn(proto, 'scrollTo').mockImplementation(() => {});
    sonaKaydir = jest.spyOn(proto, 'scrollToEnd').mockImplementation(() => {});
  });
  afterEach(() => {
    kaydir.mockRestore();
    sonaKaydir.mockRestore();
  });
  const seritKaydi = () => kaydir.mock.calls.filter(([o]) => typeof (o as { x?: number })?.x === 'number' && (o as { x: number }).x > 0);
  const listeyiAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    return r;
  };

  it('KK1: yeni harcamada varsayılan Diğer olsa da şerit baştan başlar (Yemek görünür, kaydırma yok)', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    yerlesim(r);
    expect(r.getByTestId('kategori-cip-diger').props.accessibilityState).toMatchObject({ selected: true });
    expect(seritKaydi()).toEqual([]);
    expect(sonaKaydir).not.toHaveBeenCalled();
  });

  it('KK1: düzenlemede seçili çip ekran dışındaysa tam görünecek kadar kayar; görünüyorsa kaymaz', async () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    (f.harcamalar as unknown[]).push(harcama('h4', 'Hediyelik', 12000, 'ben', [pay('ben', 12000)], '2026-10-16T07:00:00Z', 'diger'));
    mockTablolar = f;
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Hediyelik'));
    await waitFor(() => r.getByTestId('harcama-kategori-seridi'));
    yerlesim(r);
    // Diğer'in sağ kenarı 424 − şerit 240 = 184.
    expect(seritKaydi()).toEqual([[{ x: 184, animated: false }]]);
    // İkinci yerleşimde tekrar kaymaz.
    yerlesim(r);
    expect(seritKaydi()).toHaveLength(1);
  });

  it('KK1: düzenlemede Yemek seçiliyse şerit kaymaz', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Kahve'));
    await waitFor(() => r.getByTestId('harcama-kategori-seridi'));
    yerlesim(r);
    expect(seritKaydi()).toEqual([]);
  });

  it('KK2 · KK5: bölüm boşluğu 16, Kapat köşesi 11, tutar dolgusu 14/16, "Bölüşüm" 14 px 800; küçük seçici sarmalayıcısı düzleşmez', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    expect(StyleSheet.flatten(r.getByTestId('harcama-form-govde').props.contentContainerStyle)).toMatchObject({ gap: 16 });
    const kapat = r.getAllByLabelText('Kapat').find((x) => StyleSheet.flatten(x.props.style)?.width === 36)!;
    expect(StyleSheet.flatten(kapat.props.style)).toMatchObject({ borderRadius: 11 });
    expect(StyleSheet.flatten(r.getByTestId('harcama-tutar-kutu').props.style)).toMatchObject({ paddingVertical: 14, paddingHorizontal: 16 });
    expect(StyleSheet.flatten(r.getByText('Bölüşüm').props.style)).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold' });
    expect(r.getByTestId('segment-kucuk-pay').props.collapsable).toBe(false);
  });

  it('#1179 KK1: "Ödeyen" ve "Bölüşüm" etiketleri aynı stil, 14 px / 800 (kanvas 25b)', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    const odeyen = StyleSheet.flatten(r.getByText('Ödeyen').props.style);
    const bolusum = StyleSheet.flatten(r.getByText('Bölüşüm').props.style);
    expect(odeyen).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold' });
    expect(odeyen).toEqual(bolusum);
  });
});

describe('#1178 Harcama salt-okunur (kanvas 25f)', () => {
  const listeyiAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    return r;
  };
  /** Ben üyeyim (sahip değil); Ayşe'nin iki harcaması: A eşit (Mert dahil değil), B tutara göre. */
  const saltFikstur = () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    (f.members as { role: string }[])[0].role = 'member';
    f.harcamalar = [
      ...(f.harcamalar as unknown[]),
      harcama('h4', 'Öğle yemeği', 55000, 'ayse', [pay('ben', 27500), pay('ayse', 27500)], '2026-10-17T12:00:00Z'),
      harcama('h5', 'Müze kart', 55000, 'ayse', [pay('ben', 22000), pay('ayse', 11000), pay('mert', 22000)], '2026-10-17T13:00:00Z', 'bilet'),
    ];
    return f;
  };
  const govde = (r: ReturnType<typeof ciz>) => within(r.getByTestId('harcama-form-govde'));
  const stil = (x: { props: { [ad: string]: unknown } }) => StyleSheet.flatten(x.props.style as never) as Record<string, unknown>;

  it('KK1–KK5 · KK8: başlık "Harcama"; para birimi, açıklama ve ödeyen düz metin; yalnız seçili kategori tek çip', async () => {
    mockTablolar = saltFikstur();
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Öğle yemeği'));
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    const g = govde(r);
    expect(g.getByRole('header').props.children).toBe('Harcama');
    // KK2: "₺ TRY" düz metin 13/800 ikincil; Para birimi düğmesi yok.
    // #1200 KK5: kutu tek öğe okunduğundan "₺ TRY" ekran okuyucudan gizli; gizliler de aranır.
    expect(stil(g.getByText('₺ TRY', { includeHiddenElements: true }))).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_800ExtraBold', color: '#4a5274' });
    expect(g.queryByLabelText('Para birimi')).toBeNull();
    // KK3: açıklama çerçevesiz düz metin 16/700; tek kategori çipi (30 px, köşe 10, Buz), kaydırma şeridi yok.
    expect(g.queryByLabelText('Açıklama (ör. Tramvay)')).toBeNull();
    expect(stil(g.getByText('Öğle yemeği'))).toMatchObject({ fontSize: 16, fontFamily: 'Figtree_700Bold' });
    expect(g.queryByTestId('harcama-kategori-seridi')).toBeNull();
    expect(g.queryByTestId('kategori-cip-bilet')).toBeNull();
    const cip = g.getByTestId('kategori-salt');
    expect(stil(cip)).toMatchObject({ height: 30, borderRadius: 10, backgroundColor: '#eef2ff' });
    expect(within(cip).getByText('Yemek')).toBeTruthy();
    expect(stil(within(cip).getByText('Yemek'))).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_800ExtraBold', color: '#152a6b' });
    // KK5: ödeyen düğmesi yok; ad 14/800.
    expect(g.queryByTestId('harcama-odeyen-dugme')).toBeNull();
    expect(g.queryByLabelText(/^Ödeyen: .*, değiştir$/)).toBeNull();
    const odeyen = g.getByTestId('harcama-odeyen-salt', GIZLI);
    expect(stil(odeyen)).not.toHaveProperty('backgroundColor');
    // #1234 KK2: satır tek öğe okunur; içindekiler (web dahil) aria-hidden, bu yüzden gizliler de aranır.
    expect(odeyen.props['aria-hidden']).toBe(true);
    expect(stil(within(odeyen).getByText('Ayşe', GIZLI))).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold', color: '#0e1430' });
    expect(stil(within(odeyen).getByText('A', GIZLI))).toMatchObject({ fontSize: 11 });
    expect(g.getByLabelText('Ödeyen, Ayşe')).toBeTruthy();
    // Alt çubuk yok.
    expect(r.queryByTestId('harcama-alt-cubuk')).toBeNull();
  });

  it('KK6 · KK7 · KK9: seçici yok, "Bölüşüm, Eşit" tek öğe; dahil olmayan kişi soluk ve "—"; onay kutusu yok', async () => {
    mockTablolar = saltFikstur();
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Öğle yemeği'));
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    const g = govde(r);
    expect(g.queryAllByRole('tab')).toHaveLength(0);
    expect(g.queryAllByRole('checkbox')).toHaveLength(0);
    const bolusum = g.getByTestId('harcama-bolusum-salt');
    expect(bolusum.props.accessible).toBe(true);
    expect(bolusum.props.accessibilityLabel).toBe('Bölüşüm, Eşit');
    expect(within(bolusum).queryByText('Eşit')).toBeNull();
    expect(within(bolusum).getByText('Eşit', GIZLI).props['aria-hidden']).toBe(true);
    expect(stil(within(bolusum).getByText('Eşit', GIZLI))).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_800ExtraBold', color: '#4a5274' });
    expect(g.getByTestId('kisi-salt-ayse').props.accessibilityLabel).toBe('Ayşe, 275 ₺');
    expect(g.getByTestId('kisi-salt-ben').props.accessibilityLabel).toBe('Sen, 275 ₺');
    // #1189: 25b'deki form stilleri salt-okunura sızmaz (ad 15/700, tutar 14/800 Lacivert).
    const ayse = g.getByTestId('kisi-salt-ayse');
    expect(stil(within(ayse).getByText('Ayşe', GIZLI))).toMatchObject({ fontSize: 15, fontFamily: 'Figtree_700Bold', color: '#0e1430' });
    expect(stil(within(ayse).getByText('275 ₺', GIZLI))).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold', color: '#0e1430' });
    const mert = g.getByTestId('kisi-salt-mert');
    expect(mert.props.accessibilityLabel).toBe('Mert, dahil değil');
    expect(stil(within(mert).getByText('Mert', GIZLI))).toMatchObject({ color: '#6a7290', fontSize: 15, fontFamily: 'Figtree_700Bold' });
    expect(stil(within(mert).getByText('—', GIZLI))).toMatchObject({ color: '#6a7290', fontSize: 14, fontFamily: 'Figtree_800ExtraBold' });
    expect(g.queryByTestId('kisi-kutu-mert')).toBeNull();
  });

  it('KK6: farklı paylarda "Tutara göre", kişi tutarları düz metin (giriş alanı yok)', async () => {
    mockTablolar = saltFikstur();
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Müze kart'));
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    const g = govde(r);
    expect(g.getByTestId('harcama-bolusum-salt').props.accessibilityLabel).toBe('Bölüşüm, Tutara göre');
    expect(g.queryByLabelText('Ayşe tutarı')).toBeNull();
    expect(g.getByTestId('kisi-salt-ayse').props.accessibilityLabel).toBe('Ayşe, 110 ₺');
    expect(g.getByTestId('kisi-salt-mert').props.accessibilityLabel).toBe('Mert, 220 ₺');
    expect(within(g.getByTestId('kategori-salt')).getByText('Bilet')).toBeTruthy();
  });

  it('KK10: düzenlenebilir formda seçici, beş çip, onay kutuları ve Para birimi düğmesi durur', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Tramvay'));
    await waitFor(() => r.getByTestId('harcama-kategori-seridi'));
    const g = govde(r);
    expect(g.getAllByRole('tab')).toHaveLength(3);
    expect(g.getAllByRole('checkbox')).toHaveLength(3);
    for (const kat of ['yemek', 'ulasim', 'konaklama', 'bilet', 'diger']) expect(g.getByTestId(`kategori-cip-${kat}`).props.accessibilityState).toEqual({ selected: kat === 'ulasim' });
    // #1244 KK2: web'de seçili hal `aria-pressed` ile duyurulur; seçim değişince o da değişir.
    for (const kat of ['yemek', 'ulasim', 'konaklama', 'bilet', 'diger']) expect(g.getByTestId(`kategori-cip-${kat}`).props['aria-pressed']).toBe(kat === 'ulasim');
    fireEvent.press(g.getByTestId('kategori-cip-yemek'));
    expect(g.getByTestId('kategori-cip-yemek').props['aria-pressed']).toBe(true);
    expect(g.getByTestId('kategori-cip-ulasim').props['aria-pressed']).toBe(false);
    expect(g.getByTestId('kategori-cip-yemek').props.accessibilityState).toEqual({ selected: true });
    expect(g.getByLabelText('Para birimi')).toBeTruthy();
    expect(g.getByLabelText(/^Ödeyen: .+, değiştir$/)).toBeTruthy();
    expect(g.queryByTestId('harcama-bolusum-salt')).toBeNull();
    expect(r.getByTestId('harcama-alt-cubuk')).toBeTruthy();
  });
});

describe('#1198 Salt-okunur tutar odak almaz, tutar satırı taban çizgisine hizalı', () => {
  const listeyiAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    return r;
  };
  /** Ben üyeyim (sahip değil); Ayşe'nin EUR harcaması (50 € · 1 € = 36 ₺). */
  const saltEur = () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    (f.members as { role: string }[])[0].role = 'member';
    f.harcamalar = [
      ...(f.harcamalar as unknown[]),
      { ...harcama('h6', 'Müze', 180000, 'ayse', [pay('ben', 90000), pay('ayse', 90000)], '2026-10-17T12:00:00Z', 'bilet'), para_birimi: 'EUR', tutar_kurus: 5000 },
    ];
    return f;
  };
  const kutu = (r: ReturnType<typeof ciz>) => StyleSheet.flatten(r.getByTestId('harcama-tutar-kutu').props.style) as Record<string, unknown>;

  it('KK1 · KK3: salt-okunurda tutar sekmeyle odak almaz, odak verilince kenar saydam kalır; kur girdisi yok (#1200 KK6)', async () => {
    mockTablolar = saltEur();
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Müze'));
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    // #1200 KK5: kutu tek öğe okunur; içteki alan ekran okuyucudan gizli, bu yüzden gizliler de aranır.
    const tutar = r.getByLabelText('Tutar', { includeHiddenElements: true });
    expect(tutar.props.tabIndex).toBe(-1);
    // fireEvent, düzenlenemez alanda focus'u yutar; işleyici doğrudan çağrılır (bağlıysa kenar değişirdi).
    act(() => {
      tutar.props.onFocus?.({});
    });
    await sakinles(r.qc);
    expect(kutu(r)).toMatchObject({ borderWidth: 2, borderColor: 'transparent' });
    // #1200 KK6: salt-okunurda kur kutusu hiç yok (WEB'e bağlı kenar kontrolü yerine).
    expect(r.queryByLabelText('1 EUR kaç ₺', { includeHiddenElements: true })).toBeNull();
    // KK2: salt-okunurda da taban çizgisi.
    expect(kutu(r)).toMatchObject({ flexDirection: 'row', alignItems: 'baseline' });
  });

  it('KK1 · KK2: düzenlenebilir formda tutar odak alır (kenar #2C64F5), satır ortaya hizalı (kanvas 25b)', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    expect(r.getByLabelText('Tutar').props.tabIndex).toBeUndefined();
    expect(kutu(r)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
    fireEvent(r.getByLabelText('Tutar'), 'focus');
    await waitFor(() => expect(kutu(r)).toMatchObject({ borderColor: '#2c64f5' }));
  });
});

describe('#1200 Salt-okunur harcamada kur satırı düz metin (kanvas 25f-C)', () => {
  const listeyiAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    return r;
  };
  /** Ayşe'nin EUR harcaması: 60 € · 1 € = 50 ₺ → 3.000 ₺, üçe eşit (kişi başı 20 €). `sahip`: ben seyahatin sahibiyim. */
  const eur = (sahip = false) => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    if (!sahip) (f.members as { role: string }[])[0].role = 'member';
    f.harcamalar = [
      ...(f.harcamalar as unknown[]),
      {
        ...harcama('h7', 'Kotor tekne turu', 300000, 'ayse', [pay('ben', 100000), pay('ayse', 100000), pay('mert', 100000)], '2026-10-17T12:00:00Z', 'bilet'),
        para_birimi: 'EUR',
        tutar_kurus: 6000,
      },
    ];
    return f;
  };
  const stil = (x: { props: { [ad: string]: unknown } }) => StyleSheet.flatten(x.props.style as never) as Record<string, unknown>;
  const ac = async () => {
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Kotor tekne turu'));
    await waitFor(() => r.getByTestId('harcama-tutar-kutu'));
    return r;
  };

  it('KK1 · KK3: kur kutusu yok; tutarın 8 px altında "1 EUR = 50,00 ₺ · ≈ 3.000 ₺" 13/600 #4A5274, tek öğe okunur', async () => {
    mockTablolar = eur();
    const r = await ac();
    expect(r.queryByLabelText('1 EUR kaç ₺', { includeHiddenElements: true })).toBeNull();
    expect(r.queryByText('kuru gir')).toBeNull();
    const satir = r.getByTestId('harcama-kur-salt');
    expect(satir.props.children).toBe('1 EUR = 50,00 ₺ · ≈ 3.000 ₺');
    expect(stil(satir)).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_600SemiBold', color: '#4a5274', paddingHorizontal: 2 });
    expect(satir.props.accessible).toBe(true);
    expect(satir.props.accessibilityLabel).toBe('Kur: 1 euro 50 lira, toplam yaklaşık 3.000 lira');
    // Tutar kutusunun hemen altında, aynı grupta 8 px aralıkla.
    const grup = r.getByTestId('harcama-tutar-grubu');
    expect(within(grup).getByTestId('harcama-tutar-kutu')).toBeTruthy();
    expect(within(grup).getByTestId('harcama-kur-salt')).toBeTruthy();
    expect(StyleSheet.flatten(grup.props.style)).toMatchObject({ gap: 8 });
  });

  it('KK4: kişi satırlarındaki tutarlar harcamanın parasında (20 €); ₺ notu salt-okunurda yok', async () => {
    mockTablolar = eur();
    const r = await ac();
    for (const id of ['ben', 'ayse', 'mert']) expect(within(r.getByTestId(`kisi-salt-${id}`)).getByText('20 €', GIZLI)).toBeTruthy();
    expect(r.getByTestId('kisi-salt-ayse').props.accessibilityLabel).toBe('Ayşe, 20 €');
    // Kanvas 25f-C: ₺ karşılığı kur satırında; kişi listesinin altındaki ₺ notu salt-okunurda yok.
    expect(r.queryByText(/paylar ₺ üzerinden/)).toBeNull();
  });

  it('KK5: salt-okunur tutar para birimiyle tek öğe okunur ("Tutar: 60 euro"); içteki alan ve "€ EUR" gizli', async () => {
    mockTablolar = eur();
    const r = await ac();
    const kutu = r.getByTestId('harcama-tutar-kutu');
    expect(kutu.props.accessible).toBe(true);
    expect(kutu.props.accessibilityLabel).toBe('Tutar: 60 euro');
    expect(r.queryByLabelText('Tutar')).toBeNull();
    const girdi = r.getByLabelText('Tutar', { includeHiddenElements: true });
    // #1234 KK2: `aria-hidden` da (react-native-web öbür ikisini yok sayar).
    expect(girdi.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true });
    expect(r.getByText('€ EUR', { includeHiddenElements: true }).props).toMatchObject({ accessibilityElementsHidden: true, 'aria-hidden': true });
  });

  it('#1234 KK2: tek öğe okunan satırların (ödeyen, Bölüşüm, kişi) görünen parçaları aria-hidden; ekran okuyucu yalnız satırın adını bulur', async () => {
    mockTablolar = eur();
    const r = await ac();
    const g = within(r.getByTestId('harcama-form-govde'));
    for (const id of ['ben', 'ayse', 'mert']) {
      const satir = r.getByTestId(`kisi-salt-${id}`);
      // Avatar, ad ve tutar gizli: satırın içinde erişilebilir metin kalmaz.
      expect(within(satir).queryAllByText(/./)).toHaveLength(0);
      expect(within(satir).getByText('20 €', GIZLI).props['aria-hidden']).toBe(true);
    }
    expect(r.getByTestId('kisi-salt-ayse').props.accessibilityLabel).toBe('Ayşe, 20 €');
    expect(within(r.getByTestId('harcama-bolusum-salt')).queryAllByText(/./)).toHaveLength(0);
    expect(g.queryByText('Ödeyen')).toBeNull();
    expect(g.getByLabelText('Ödeyen, Ayşe')).toBeTruthy();
    // Tutar kutusunda yalnız kutunun adı; içteki alan ve "€ EUR" bulunmaz.
    expect(within(r.getByTestId('harcama-tutar-kutu')).queryAllByText(/./)).toHaveLength(0);
    expect(g.queryByText('€ EUR')).toBeNull();
  });

  it('#1234 KK1: salt-okunur TRY harcamada kur satırı çizilmez (tutar yine tek öğe, "Tutar: 550 lira")', async () => {
    const f = eur();
    f.harcamalar = [...(f.harcamalar as unknown[]), harcama('h8', 'Öğle yemeği', 55000, 'ayse', [pay('ben', 27500), pay('ayse', 27500)], '2026-10-17T13:00:00Z')];
    mockTablolar = f;
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Öğle yemeği'));
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    expect(r.getByTestId('harcama-tutar-kutu').props.accessibilityLabel).toBe('Tutar: 550 lira');
    expect(r.queryByTestId('harcama-kur-salt', { includeHiddenElements: true })).toBeNull();
    expect(r.queryByText(/^1 TRY = /, { includeHiddenElements: true })).toBeNull();
    expect(r.queryByLabelText(/^Kur: /, { includeHiddenElements: true })).toBeNull();
  });

  it('KK2: düzenlenebilir formda kur kutusu bugünkü gibi; düz kur satırı ve tek öğe tutar yok', async () => {
    mockTablolar = eur(true);
    const r = await ac();
    const kur = r.getByLabelText('1 EUR kaç ₺');
    expect(kur.props.value).toBe('50');
    expect(kur.props.editable).toBeUndefined();
    expect(kur.props.tabIndex).toBeUndefined();
    expect(stil(kur)).toMatchObject({ width: 96, height: 40, backgroundColor: '#eef2ff' });
    expect(r.getByText('≈ 3.000 ₺')).toBeTruthy();
    expect(r.getByText('₺ karşılığı 3.000 ₺; paylar ₺ üzerinden yazılır.')).toBeTruthy();
    expect(r.queryByTestId('harcama-kur-salt')).toBeNull();
    expect(r.getByTestId('harcama-tutar-kutu').props.accessibilityLabel).toBeUndefined();
    expect(r.getByLabelText('Tutar')).toBeTruthy();
  });
});

describe('#1189 Harcama ekle: Ödeyen düğmesi ve kişi satırı (kanvas 25b)', () => {
  const formuAc = async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    // Paylar görünsün diye tutar gir (Eşit: 300 ₺ → 100'er).
    fireEvent.changeText(r.getByLabelText('Tutar'), '300');
    return r;
  };
  const stil = (x: { props: { [ad: string]: unknown } }) => StyleSheet.flatten(x.props.style as never) as Record<string, unknown>;

  it('KK1 · KK3: Ödeyen düğmesi 44 px, köşe 12, aralık 6; avatar 26; ad 14/800 Gece; ok 12 px, çizgi 3, Gece', async () => {
    const r = await formuAc();
    const dugme = r.getByTestId('harcama-odeyen-dugme');
    const d = stil(dugme);
    // #1210 KK2: sabit yükseklik yok; varsayılan boyutta 44 px tabana oturur.
    expect(d).not.toHaveProperty('height');
    expect(d).toMatchObject({ minHeight: 44, borderRadius: 12, gap: 6, paddingLeft: 9, paddingRight: 12 });
    expect(stil(r.getByTestId('harcama-odeyen-ad'))).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold', color: '#152a6b' });
    const ok = within(dugme).UNSAFE_getByProps({ ad: 'asagi' });
    expect(ok.props).toMatchObject({ boyut: 12, kalinlik: 3, renk: '#152a6b' });
    expect(within(dugme).UNSAFE_getByProps({ boyut: 26 }).props).toMatchObject({ harfBoyutu: 12 });
  });

  it('#1210 KK1 · KK4: Ödeyen düğmesinin etiketi seçili kişiyi söyler ve seçim değişince güncellenir', async () => {
    const r = await formuAc();
    const dugme = r.getByTestId('harcama-odeyen-dugme');
    expect(dugme.props.accessibilityLabel).toBe('Ödeyen: Sen, değiştir');
    fireEvent.press(dugme);
    // Seçim listesindeki satır (accessibilityState.selected taşıyan Ayşe düğmesi).
    const ayse = r.getAllByRole('button', { name: 'Ayşe' }).find((x) => x.props.accessibilityState?.selected === false);
    fireEvent.press(ayse!);
    await waitFor(() => expect(r.getByTestId('harcama-odeyen-dugme').props.accessibilityLabel).toBe('Ödeyen: Ayşe, değiştir'));
    expect(r.getByLabelText('Ödeyen: Ayşe, değiştir')).toBeTruthy();
  });

  it('#1234 KK5: Ödeyen düğmesi seçim listesinin açık olup olmadığını söyler (expanded); açılıp kapanınca değişir', async () => {
    const r = await formuAc();
    const durum = () => r.getByTestId('harcama-odeyen-dugme').props.accessibilityState;
    const liste = () => r.queryAllByRole('button', { name: 'Ayşe' }).filter((x) => x.props.accessibilityState?.selected === false);
    expect(durum()).toMatchObject({ expanded: false });
    expect(liste()).toHaveLength(0);
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => expect(durum()).toMatchObject({ expanded: true }));
    expect(liste()).toHaveLength(1);
    // Düğmeye yeniden basınca kapanır.
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => expect(durum()).toMatchObject({ expanded: false }));
    expect(liste()).toHaveLength(0);
    // Listeden seçim yapınca da kapanır.
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => expect(durum()).toMatchObject({ expanded: true }));
    fireEvent.press(liste()[0]);
    await waitFor(() => expect(durum()).toMatchObject({ expanded: false }));
    expect(r.getByTestId('harcama-odeyen-dugme').props.accessibilityLabel).toBe('Ödeyen: Ayşe, değiştir');
  });

  it('KK2 · KK3: kişi satırında ad 14/800, pay 13/800 ikincil; dahil olmayan kişi soluk kalır', async () => {
    const r = await formuAc();
    expect(stil(r.getByTestId('kisi-ad-ayse'))).toMatchObject({ fontSize: 14, fontFamily: 'Figtree_800ExtraBold' });
    expect(stil(r.getByTestId('kisi-pay-ayse'))).toMatchObject({ fontSize: 13, fontFamily: 'Figtree_800ExtraBold', color: '#4a5274' });
    fireEvent.press(r.getByRole('checkbox', { name: 'Mert' }));
    expect(stil(r.getByTestId('kisi-ad-mert'))).toMatchObject({ color: '#6a7290' });
    expect(stil(r.getByTestId('kisi-pay-mert'))).toMatchObject({ color: '#6a7290' });
  });
});

describe('#1250 Harcama formu: seçim satırları ve açılış (#1247 · #1248 artakalanlar)', () => {
  const formuAc = async (duraklar = false) => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    if (duraklar) {
      f.stops = [
        { id: 'd1', trip_id: 't1', day_id: 'g1', place_ref: 'm1', order_key: 'a', skipped: false },
        { id: 'd2', trip_id: 't1', day_id: 'g2', place_ref: 'm2', order_key: 'a', skipped: false },
      ];
    }
    mockTablolar = f;
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    return r;
  };
  const durum = (x: { props: { [ad: string]: unknown } }) => ({ aria: x.props['aria-pressed'], native: (x.props.accessibilityState as { selected?: boolean }).selected });

  it('KK1: Ödeyen listesinde seçili satır web\'de aria-pressed taşır; seçim değişince değişir, native accessibilityState aynı', async () => {
    const r = await formuAc();
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => r.getByTestId('odeyen-secim-ayse'));
    // Önce: varsayılan ödeyen ben.
    expect(durum(r.getByTestId('odeyen-secim-ben'))).toEqual({ aria: true, native: true });
    expect(durum(r.getByTestId('odeyen-secim-ayse'))).toEqual({ aria: false, native: false });
    expect(durum(r.getByTestId('odeyen-secim-mert'))).toEqual({ aria: false, native: false });
    fireEvent.press(r.getByTestId('odeyen-secim-ayse'));
    await waitFor(() => expect(r.queryByTestId('odeyen-secim-ayse')).toBeNull());
    // Sonra: liste yeniden açılınca Ayşe basılı, ben değil.
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => r.getByTestId('odeyen-secim-ayse'));
    expect(durum(r.getByTestId('odeyen-secim-ayse'))).toEqual({ aria: true, native: true });
    expect(durum(r.getByTestId('odeyen-secim-ben'))).toEqual({ aria: false, native: false });
    // Rol değişmedi (native okunuş aynı).
    expect(r.getByTestId('odeyen-secim-ayse').props.accessibilityRole).toBe('button');
  });

  it('KK1: Durak listesinde seçili satır web\'de aria-pressed taşır; seçim değişince değişir, native accessibilityState aynı', async () => {
    const r = await formuAc(true);
    await waitFor(() => r.getByText('Seç'));
    fireEvent.press(r.getByText('Seç'));
    await waitFor(() => r.getByTestId('durak-secim-d1'));
    // Önce: hiçbir durak seçili değil.
    expect(durum(r.getByTestId('durak-secim-d1'))).toEqual({ aria: false, native: false });
    expect(durum(r.getByTestId('durak-secim-d2'))).toEqual({ aria: false, native: false });
    fireEvent.press(r.getByTestId('durak-secim-d2'));
    await waitFor(() => expect(r.queryByTestId('durak-secim-d2')).toBeNull());
    // Sonra: d2 basılı, d1 değil.
    fireEvent.press(r.getByText('Değiştir'));
    await waitFor(() => r.getByTestId('durak-secim-d2'));
    expect(durum(r.getByTestId('durak-secim-d2'))).toEqual({ aria: true, native: true });
    expect(durum(r.getByTestId('durak-secim-d1'))).toEqual({ aria: false, native: false });
    expect(r.getByTestId('durak-secim-d2').props.accessibilityRole).toBe('button');
  });

  // #1273 KK2: Durak seçiminde il listesinden (#401) eklenen durak (tipi boş) "Mekan" değil, listedeki adla anılır.
  it('#1273 KK2: il listesindeki durak Durak listesinde listedeki adla; "Mekan" yok', async () => {
    const yerSatiri = (id: string, place_id: string) => ({ id, trip_id: 't1', place_id, primary_type: null, lat: 39.77, lng: 30.52, google_fetched_at: '', default_minutes: 60, added_by: 'ben', note: null, created_at: '2026-10-01T00:00:00Z' });
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    f.places = [yerSatiri('m1', 'ChIJ-il-1273')];
    f.stops = [{ id: 'd1', trip_id: 't1', day_id: 'g1', place_ref: 'm1', order_key: 'a', skipped: false }];
    f.il_oneriler = [{ id: 'i1', sira: 1, ad: 'Sazova Parkı', kategori: 'doga', ilce: null, merkeze_km: null, neden: null, place_id: 'ChIJ-il-1273', primary_type: null, lat: 39.77, lng: 30.52 }];
    mockTablolar = f;
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    await waitFor(() => r.getByText('Seç'));
    fireEvent.press(r.getByText('Seç'));
    await waitFor(() => r.getByTestId('durak-secim-d1'));
    await waitFor(() => expect(within(r.getByTestId('durak-secim-d1')).getByText(/^Sazova Parkı · /)).toBeTruthy());
    expect(r.queryByText(/^Mekan · /)).toBeNull();
    googleYok();
  });

  it('KK2: native\'de kategori şeridine rol ve etiket verilmez (grup yalnız web\'de; e2e/harcamaSecim1250.spec.ts)', async () => {
    const r = await formuAc();
    const serit = r.getByTestId('harcama-kategori-seridi');
    expect(serit.props.role).toBeUndefined();
    expect(serit.props['aria-label']).toBeUndefined();
    expect(serit.props.accessibilityLabel).toBeUndefined();
  });

  it('KK4: form açılışında çıkış duyurusu yok (announceForAccessibility çağrılmaz)', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    try {
      const r = await formuAc();
      fireEvent.press(r.getByRole('tab', { name: 'Pay' }));
      await waitFor(() => r.getByTestId('pay-sayisi-ayse'));
      expect(duyur).not.toHaveBeenCalled();
      // Web canlı alanı native'de çizilmez (web'de boş olduğu e2e'de sınanır).
      expect(r.queryByTestId('harcama-cikis-duyurusu', GIZLI)).toBeNull();
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1259 Ödeyen listesinde ad web\'de bir kez okunur', () => {
  const ilkOS = Platform.OS;
  afterEach(() => {
    Platform.OS = ilkOS;
  });
  const listeyiAc = async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    fireEvent.press(r.getByTestId('harcama-odeyen-dugme'));
    await waitFor(() => r.getByTestId('odeyen-secim-ayse'));
    return r;
  };
  /** Satırdaki avatar: `accessibilityLabel`'ı kişinin adı olan öğe (görünen ad Text'inde etiket yok). */
  const avatar = (r: Awaited<ReturnType<typeof listeyiAc>>, id: string, ad: string) => within(r.getByTestId(`odeyen-secim-${id}`)).getByLabelText(ad, GIZLI);

  it('KK1: web\'de satırdaki avatar aria-hidden; satırın adı yalnız görünen addan gelir', async () => {
    Platform.OS = 'web';
    const r = await listeyiAc();
    expect(avatar(r, 'ayse', 'Ayşe').props['aria-hidden']).toBe(true);
    expect(avatar(r, 'mert', 'Mert').props['aria-hidden']).toBe(true);
    // Görünen ad gizli değil: satırın tek okunuşu.
    expect(within(r.getByTestId('odeyen-secim-ayse')).getByText('Ayşe').props['aria-hidden']).toBeUndefined();
  });

  it('KK1: native okunuş değişmez (avatar gizlenmez)', async () => {
    const r = await listeyiAc();
    expect(avatar(r, 'ayse', 'Ayşe').props['aria-hidden']).toBeUndefined();
    expect(avatar(r, 'mert', 'Mert').props['aria-hidden']).toBeUndefined();
  });
});

describe('#1199 Bölüşüm modu ve pay sayıları saklanır (kanvas 25f-B)', () => {
  type Kayit = { p_tutar_kurus: number; p_tl_kurus: number; p_odeyen: string; p_aciklama: string; p_bolusum_modu: string; p_paylar: { user_id: string; pay_kurus: number; pay_sayisi?: number }[] };
  /** Kaydedilenden veritabanının döndüreceği satır: mod ve (yalnız pay modunda) pay sayıları saklanır (harcama_kaydet). */
  const kayittan = (a: Kayit, id: string, olusturan: string) => ({
    ...harcama(id, a.p_aciklama, a.p_tl_kurus, a.p_odeyen, [], '2026-10-17T14:00:00Z', 'bilet'),
    olusturan,
    bolusum_modu: a.p_bolusum_modu,
    harcama_paylari: a.p_paylar.map((x) => ({ user_id: x.user_id, pay_kurus: x.pay_kurus, pay_sayisi: a.p_bolusum_modu === 'pay' ? (x.pay_sayisi ?? null) : null })),
  });
  const sonKayit = () => [...mockKayit.rpc].reverse().find((r) => r.ad === 'harcama_kaydet')!.args as unknown as Kayit;
  const listeyiAc = async () => {
    const r = ciz(<HarcamaSekmesi />);
    await waitFor(() => r.getByText('Toplam · 3 kişi'));
    await sakinles(r.qc);
    return r;
  };
  /** Yeni harcama: tutarı yaz, modu seç, `ayarla` ile kişileri ayarla, kaydet; kaydedilen argümanlar döner. */
  const yeniKaydet = async (tutar: string, modEtiketi: string, ayarla: (r: ReturnType<typeof ciz>) => void) => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const r = await listeyiAc();
    fireEvent.press(r.getByLabelText('Harcama ekle'));
    await waitFor(() => r.getByLabelText('Tutar'));
    fireEvent.changeText(r.getByLabelText('Tutar'), tutar);
    fireEvent.changeText(r.getByLabelText('Açıklama (ör. Tramvay)'), 'Müze kart');
    fireEvent.press(r.getByRole('tab', { name: modEtiketi }));
    ayarla(r);
    fireEvent.press(r.getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((x) => x.ad === 'harcama_kaydet')).toBe(true));
    const a = sonKayit();
    r.unmount();
    return a;
  };
  /** Kaydedileni listeye koyup açar; `olusturan` ben değilsem (ve sahip değilsem) salt-okunur. */
  const kayitliyiAc = async (a: Kayit, olusturan: string, sahipMiyim = true) => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    if (!sahipMiyim) (f.members as { role: string }[])[0].role = 'member';
    f.harcamalar = [...(f.harcamalar as unknown[]), kayittan(a, 'h9', olusturan)];
    mockTablolar = f;
    mockKayit.rpc = [];
    const r = await listeyiAc();
    fireEvent.press(r.getByText('Müze kart'));
    await waitFor(() => r.getByTestId('harcama-form-govde'));
    return r;
  };
  const seciliSekme = (r: ReturnType<typeof ciz>) => within(r.getByTestId('harcama-form-govde')).getAllByRole('tab').find((x) => x.props.accessibilityState?.selected);

  it('KK5 · KK6: Pay (2:1:2) kaydedilir → salt-okunurda "Paya göre" ve "{n} pay"; düzenlemede pay sayıları dolu, yeniden kayıt aynı', async () => {
    const a = await yeniKaydet('550', 'Pay', (r) => {
      fireEvent.press(r.getByLabelText('Ece payını artır'));
      fireEvent.press(r.getByLabelText('Mert payını artır'));
    });
    expect(a.p_bolusum_modu).toBe('pay');
    expect(a.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 22000, pay_sayisi: 2 },
      { user_id: 'ayse', pay_kurus: 11000, pay_sayisi: 1 },
      { user_id: 'mert', pay_kurus: 22000, pay_sayisi: 2 },
    ]);

    // Salt-okunur (Ayşe ekledi, ben üyeyim): kanvas 25f-B.
    let r = await kayitliyiAc({ ...a, p_odeyen: 'ayse' }, 'ayse', false);
    await waitFor(() => r.getByText('Bu harcamayı yalnız ekleyen ya da seyahatin sahibi değiştirebilir.'));
    expect(r.getByTestId('harcama-bolusum-salt').props.accessibilityLabel).toBe('Bölüşüm, Paya göre');
    expect(r.getByTestId('kisi-salt-ben').props.accessibilityLabel).toBe('Sen, 2 pay, 220 ₺');
    expect(r.getByTestId('kisi-salt-ayse').props.accessibilityLabel).toBe('Ayşe, 1 pay, 110 ₺');
    expect(within(r.getByTestId('kisi-salt-mert')).getByText('2 pay', GIZLI)).toBeTruthy();
    r.unmount();

    // Düzenlenebilir (ben ekledim): Pay seçili, sayılar 2 · 1 · 2; dokunmadan kaydet → aynı mod ve paylar.
    r = await kayitliyiAc(a, 'ben');
    await waitFor(() => r.getByTestId('pay-sayisi-ben'));
    expect(within(seciliSekme(r)!).getByText('Pay')).toBeTruthy();
    expect(r.getByTestId('pay-sayisi-ben').props.children).toBe(2);
    expect(r.getByTestId('pay-sayisi-ayse').props.children).toBe(1);
    expect(r.getByTestId('pay-sayisi-mert').props.children).toBe(2);
    expect(r.getByTestId('kisi-pay-ayse').props.children).toBe('110 ₺');
    fireEvent.press(r.getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((x) => x.ad === 'harcama_kaydet')).toBe(true));
    expect(sonKayit()).toMatchObject({ p_bolusum_modu: 'pay', p_paylar: a.p_paylar });
    googleYok();
  });

  it('#1226 KK1: payı "−" ile 0\'a inen kişi seçimden çıkar; kaydet → aç → yine seçili değil', async () => {
    const a = await yeniKaydet('300', 'Pay', (r) => {
      fireEvent.press(r.getByLabelText('Ayşe bölüşümden çıkar'));
      expect(r.getByRole('checkbox', { name: 'Ayşe' }).props.accessibilityState).toMatchObject({ checked: false });
      expect(r.queryByTestId('pay-sayisi-ayse')).toBeNull();
      expect(r.getByTestId('kisi-pay-ayse').props.children).toBe('—');
    });
    expect(a.p_bolusum_modu).toBe('pay');
    expect(a.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 15000, pay_sayisi: 1 },
      { user_id: 'mert', pay_kurus: 15000, pay_sayisi: 1 },
    ]);
    const r = await kayitliyiAc(a, 'ben');
    await waitFor(() => r.getByTestId('pay-sayisi-ben'));
    expect(r.getByRole('checkbox', { name: 'Ayşe' }).props.accessibilityState).toMatchObject({ checked: false });
    expect(r.queryByTestId('pay-sayisi-ayse')).toBeNull();
    // Yeniden seçilince 1 paydan başlar.
    fireEvent.press(r.getByRole('checkbox', { name: 'Ayşe' }));
    expect(r.getByTestId('pay-sayisi-ayse').props.children).toBe(1);
  });

  it('#1239 KK2: pay 1\'de "−" etiketi sonucu söyler ("{ad} bölüşümden çıkar"), pay 2+\'da "{ad} payını azalt"', async () => {
    await yeniKaydet('300', 'Pay', (r) => {
      expect(r.getByLabelText('Ayşe bölüşümden çıkar')).toBeTruthy();
      expect(r.queryByLabelText('Ayşe payını azalt')).toBeNull();
      fireEvent.press(r.getByLabelText('Ayşe payını artır'));
      expect(r.getByLabelText('Ayşe payını azalt')).toBeTruthy();
      expect(r.queryByLabelText('Ayşe bölüşümden çıkar')).toBeNull();
      fireEvent.press(r.getByLabelText('Ayşe payını azalt'));
      expect(r.getByTestId('pay-sayisi-ayse').props.children).toBe(1);
      expect(r.getByLabelText('Ayşe bölüşümden çıkar')).toBeTruthy();
    });
  });

  it('#1239 KK1: "−" kişiyi bölüşümden çıkarınca "{ad} bölüşümden çıkarıldı" bir kez duyurulur; pay azaltınca duyuru yok', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    try {
      await yeniKaydet('300', 'Pay', (r) => {
        fireEvent.press(r.getByLabelText('Mert payını artır'));
        duyur.mockClear();
        fireEvent.press(r.getByLabelText('Mert payını azalt'));
        expect(duyur).not.toHaveBeenCalledWith(expect.stringContaining('bölüşümden'));
        fireEvent.press(r.getByLabelText('Ayşe bölüşümden çıkar'));
        expect(duyur.mock.calls.filter(([m]) => m === 'Ayşe bölüşümden çıkarıldı')).toHaveLength(1);
        // Yeniden seçip ikinci kez çıkarınca yine duyurulur (olaya bağlı).
        fireEvent.press(r.getByRole('checkbox', { name: 'Ayşe' }));
        fireEvent.press(r.getByLabelText('Ayşe bölüşümden çıkar'));
        expect(duyur.mock.calls.filter(([m]) => m === 'Ayşe bölüşümden çıkarıldı')).toHaveLength(2);
      });
    } finally {
      duyur.mockRestore();
    }
  });

  it('#1239 KK3: pay 2\'den aynı karede iki "−" → kişi bölüşümden çıkar (fonksiyonel güncelleme)', async () => {
    const a = await yeniKaydet('300', 'Pay', (r) => {
      fireEvent.press(r.getByLabelText('Ayşe payını artır'));
      const eksi = r.getByLabelText('Ayşe payını azalt');
      act(() => {
        fireEvent.press(eksi);
        fireEvent.press(eksi);
      });
      expect(r.getByRole('checkbox', { name: 'Ayşe' }).props.accessibilityState).toMatchObject({ checked: false });
      expect(r.queryByTestId('pay-sayisi-ayse')).toBeNull();
    });
    expect(a.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 15000, pay_sayisi: 1 },
      { user_id: 'mert', pay_kurus: 15000, pay_sayisi: 1 },
    ]);
  });

  it('KK6: Tutar (eşit tutarlarla bile) kaydedilir → yine "Tutara göre" ve kişi tutarları dolu', async () => {
    const a = await yeniKaydet('100', 'Tutar', (r) => {
      fireEvent.press(r.getByRole('checkbox', { name: 'Mert' }));
      fireEvent.changeText(r.getByLabelText('Ece tutarı'), '50');
      fireEvent.changeText(r.getByLabelText('Ayşe tutarı'), '50');
    });
    expect(a.p_bolusum_modu).toBe('tutar');
    expect(a.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 5000 },
      { user_id: 'ayse', pay_kurus: 5000 },
    ]);
    let r = await kayitliyiAc({ ...a, p_odeyen: 'ayse' }, 'ayse', false);
    await waitFor(() => r.getByTestId('harcama-bolusum-salt'));
    expect(r.getByTestId('harcama-bolusum-salt').props.accessibilityLabel).toBe('Bölüşüm, Tutara göre');
    r.unmount();
    r = await kayitliyiAc(a, 'ben');
    await waitFor(() => r.getByLabelText('Ece tutarı'));
    expect(within(seciliSekme(r)!).getByText('Tutar')).toBeTruthy();
    expect(r.getByLabelText('Ece tutarı').props.value).toBe('50');
    expect(r.getByLabelText('Ayşe tutarı').props.value).toBe('50');
    fireEvent.press(r.getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((x) => x.ad === 'harcama_kaydet')).toBe(true));
    expect(sonKayit()).toMatchObject({ p_bolusum_modu: 'tutar', p_paylar: a.p_paylar });
  });

  it('KK6: Eşit kaydedilir → yine "Eşit"; yeniden kayıt aynı', async () => {
    const a = await yeniKaydet('100', 'Eşit', () => undefined);
    expect(a.p_bolusum_modu).toBe('esit');
    expect(a.p_paylar).toEqual([
      { user_id: 'ben', pay_kurus: 3334 },
      { user_id: 'ayse', pay_kurus: 3333 },
      { user_id: 'mert', pay_kurus: 3333 },
    ]);
    let r = await kayitliyiAc({ ...a, p_odeyen: 'ayse' }, 'ayse', false);
    await waitFor(() => r.getByTestId('harcama-bolusum-salt'));
    expect(r.getByTestId('harcama-bolusum-salt').props.accessibilityLabel).toBe('Bölüşüm, Eşit');
    r.unmount();
    r = await kayitliyiAc(a, 'ben');
    await waitFor(() => r.getByTestId('kisi-pay-ayse'));
    expect(within(seciliSekme(r)!).getByText('Eşit')).toBeTruthy();
    fireEvent.press(r.getByText('Kaydet'));
    await waitFor(() => expect(mockKayit.rpc.some((x) => x.ad === 'harcama_kaydet')).toBe(true));
    expect(sonKayit()).toMatchObject({ p_bolusum_modu: 'esit', p_paylar: a.p_paylar });
  });

  it('KK1 · KK6: eski (modu boş) harcama bugünkü gibi açılır: farklı paylar Tutar, eşit paylar Eşit', async () => {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    f.harcamalar = [
      ...(f.harcamalar as unknown[]),
      harcama('h5', 'Müze kart', 55000, 'ben', [pay('ben', 22000), pay('ayse', 11000), pay('mert', 22000)], '2026-10-17T13:00:00Z', 'bilet'),
    ];
    mockTablolar = f;
    let r = await listeyiAc();
    fireEvent.press(r.getByText('Müze kart'));
    await waitFor(() => r.getByLabelText('Ayşe tutarı'));
    expect(within(seciliSekme(r)!).getByText('Tutar')).toBeTruthy();
    expect(r.getByLabelText('Ayşe tutarı').props.value).toBe('110');
    expect(r.queryByTestId('pay-sayisi-ayse')).toBeNull();
    r.unmount();
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    r = await listeyiAc();
    fireEvent.press(r.getByText('Tramvay'));
    await waitFor(() => r.getByTestId('kisi-pay-ayse'));
    expect(within(seciliSekme(r)!).getByText('Eşit')).toBeTruthy();
  });
});

describe('#183 KK6 Bakiyeler', () => {
  it('kişi kartları, sadeleştirilmiş "Kim kime"; alan kişi "Ödendi işaretle" → ödeşme kaydı', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, getAllByText, qc } = ciz(<BakiyelerEkrani />);
    await waitFor(() => getByText('Kim kime'));
    await sakinles(qc);
    expect(getByText('−213,33 ₺')).toBeTruthy();
    expect(getAllByText('sana')).toHaveLength(2);
    fireEvent.press(getAllByText('Ödendi işaretle')[0]);
    await waitFor(() => expect(mockKayit.ekle).toHaveLength(1));
    expect(mockKayit.ekle[0]).toEqual({ tablo: 'odesmeler', satir: { trip_id: 't1', kimden: 'ayse', kime: 'ben', tl_kurus: 21333 } });
    googleYok();
  });
});

describe('#230 Bakiyeler IBAN kutusu (kanvas 25e)', () => {
  /** Ben Ayşe'ye 500 ₺ (IBAN'ı var), Mert'e 160 ₺ (IBAN yok) borçluyum. */
  function borcluFikstur(): Tablolar {
    const f = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    f.harcamalar = [
      harcama('h1', 'Otel', 50000, 'ayse', [pay('ben', 50000)], '2026-10-17T11:00:00Z', 'konaklama'),
      harcama('h2', 'Benzin', 16000, 'mert', [pay('ben', 16000)], '2026-10-17T09:30:00Z', 'ulasim'),
    ];
    return f;
  }
  it('KK1: IBAN gri kutuda "Ayşe\'nin IBAN\'ı"; 44 pt Paylaş → Share.share({ message: iban })', async () => {
    mockTablolar = borcluFikstur();
    const paylas = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    const { getByText, getByLabelText, qc } = ciz(<BakiyelerEkrani />);
    await waitFor(() => getByText("Ayşe'nin IBAN'ı"));
    await sakinles(qc);
    expect(getByText('TR33 0006 1005 1978 6457 8413 26')).toBeTruthy();
    const dugme = getByLabelText("Ayşe'nin IBAN'ını paylaş");
    expect(StyleSheet.flatten(dugme.props.style)).toMatchObject({ height: 44 });
    fireEvent.press(dugme);
    expect(paylas).toHaveBeenCalledWith({ message: 'TR330006100519786457841326' });
    paylas.mockRestore();
    googleYok();
  });
  it('KK2: IBAN yoksa "Mert IBAN eklemedi"; Sohbette iste → Sohbet, hazır metinle', async () => {
    mockTablolar = borcluFikstur();
    const { router } = jest.requireMock<{ router: { navigate: jest.Mock } }>('expo-router');
    router.navigate.mockClear();
    const { getByText, getByLabelText, qc } = ciz(<BakiyelerEkrani />);
    await waitFor(() => getByText('Mert IBAN eklemedi'));
    await sakinles(qc);
    fireEvent.press(getByLabelText("Mert'in IBAN'ını sohbette iste"));
    expect(router.navigate).toHaveBeenCalledWith({
      pathname: '/seyahat/[id]/(sekmeler)/sohbet',
      params: { id: 't1', taslak: "Mert, sana 160 ₺ göndereceğim. IBAN'ını atar mısın?" },
    });
    googleYok();
  });
  it('alacaklı ben isem IBAN kutusu çıkmaz', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), 10));
    const { getByText, queryByText, qc } = ciz(<BakiyelerEkrani />);
    await waitFor(() => getByText('Kim kime'));
    await sakinles(qc);
    expect(queryByText(/IBAN eklemedi/)).toBeNull();
    expect(queryByText(/IBAN'ı$/)).toBeNull();
  });
});

describe('#183 Gezi sayfası (#308 v7: harcama kartı kalktı, KK6)', () => {
  it('KK9 · KK7: gezi bitti ve açık borç var → "Harcamaları kapat"; hatırlatma satırı yok (#522 inceleme 6)', async () => {
    mockTablolar = fikstur(tarihEkle(yerelTarih(new Date(), IST), -5));
    const { getByText, queryByText, qc } = ciz(<GeziEkrani />);
    await waitFor(() => getByText('Gezi bitti · harcamaları kapat'));
    await sakinles(qc);
    // #522 inceleme 6: bitmiş gezide "Harcamaları kapat" adımı aynı işi yapıyor; hatırlatma yalnız gezi modunda.
    expect(queryByText('Gezi bitti · kim kime ne borçlu')).toBeNull();
    expect(queryByText('Sana borçlular: Ayşe 213,33 ₺ · Mert 123,33 ₺')).toBeNull();
    googleYok();
  });
});
