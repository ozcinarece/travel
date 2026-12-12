// #1449: davet önizlemesi (/r/{token}) paylaşım önizlemesiyle (#530) aynı adı yazar: tam görünen ad değil, ilk ad.
// Kanvas: Davet_v1_AnaSayfa "Ayşe seni Urla'ya çağırıyor", Davet_v2_Gezilerim, Sos_v6_Paylas "Ayşe paylaştı".
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { DavetiyeKarti } from '@/components/plan/DavetiyeKarti';
import { davetiyeKartiModeli } from '@/features/davet/davetiyeKarti';
import type { DavetOzeti } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

const ozet = (inviter_name: string | null): DavetOzeti => ({
  trip_id: 'T1',
  name: 'Bolu Kaçamağı',
  city_label: 'Bolu',
  start_date: '2027-01-07',
  end_date: '2027-01-08',
  member_count: 2,
  place_count: 2,
  day_count: 2,
  inviter_name,
  inviter_photo: null,
  uye: false,
  gunler: [
    { index: 1, date: '2027-01-07', durak: 2, etkin: 2, dakika: 120 },
    { index: 2, date: '2027-01-08', durak: 1, etkin: 1, dakika: 60 },
  ],
  kart: null,
  kapak_url: null,
  kapak_atif: null,
});

describe('#1449 davet önizlemesinde ilk ad', () => {
  it('KK1 + KK3: tam ad verilince kart yalnız ilk adı yazar; tam ad hiçbir yerde görünmez', () => {
    const m = davetiyeKartiModeli(ozet('Test Kullanıcısı'));
    expect(m.davetEden?.metin).toBe("Test seni Bolu'ya çağırıyor");
    expect(m.davetEden?.ad).toBe('Test');

    render(<DavetiyeKarti {...m} />);
    expect(screen.getByText("Test seni Bolu'ya çağırıyor")).toBeTruthy();
    expect(screen.queryByText(/Kullanıcısı/)).toBeNull();
    expect(screen.queryByLabelText(/Kullanıcısı/)).toBeNull();
  });

  it('KK2: tek kelimelik ad aynen kalır', () => {
    expect(davetiyeKartiModeli(ozet('Ece')).davetEden?.metin).toBe("Ece seni Bolu'ya çağırıyor");
  });

  it.each([
    ['baştaki boşluk', '  Test Kullanıcısı'],
    ['sekme', '\tTest\tKullanıcısı'],
    ['U+00A0', ' Test Kullanıcısı'],
    ['satır sonu ve çoklu boşluk', '\nTest   Kullanıcısı  '],
  ])('KK2: %s içeren ad doğru bölünür', (_ad, ad) => {
    const m = davetiyeKartiModeli(ozet(ad));
    expect(m.davetEden?.ad).toBe('Test');
    expect(m.davetEden?.metin).toBe("Test seni Bolu'ya çağırıyor");
  });

  it.each([
    ['null', null],
    ['boş', ''],
    ['yalnız boşluk', '   \t '],
  ])('KK2: ad %s ise bugünkü yedek kalır: davet eden satırı yok', (_ad, ad) => {
    const m = davetiyeKartiModeli(ozet(ad));
    expect(m.davetEden).toBeNull();
    render(<DavetiyeKarti {...m} />);
    expect(screen.queryByText(/çağırıyor/)).toBeNull();
  });
});
