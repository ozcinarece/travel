// #1455: "Katıldın" başlığında davet edenin ilk adı ("Test seni Bolu'ya ekledi"), davet önizlemesiyle (#1449) aynı.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { KatilimSayfasi } from '../KatilimSayfasi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const uye = (user_id: string, display_name: string, role: 'owner' | 'member') =>
  ({ trip_id: 't1', user_id, display_name, role, guest: false, joined_at: '', photo_url: null });

function baslik(davetEden: string | undefined, sahipAdi: string) {
  const e = render(
    <KatilimSayfasi
      acik
      seyahat={{ name: null, city_label: 'Bolu' }}
      uyeler={[uye('o', sahipAdi, 'owner'), uye('m', 'Mert', 'member')] as never}
      davetEden={davetEden}
      gunSayisi={2}
      mekanSayisi={0}
      onProgram={() => {}}
      onMekanEkle={() => {}}
    />,
  );
  return e.getByRole('header').props.children as string;
}

describe('#1455 Katıldın başlığında ilk ad', () => {
  it('KK1 · KK3: link yolu (parametresiz), sahibin adı "Test Kullanıcısı" → yalnız "Test"', () => {
    expect(baslik(undefined, 'Test Kullanıcısı')).toBe("Test seni Bolu'ya ekledi");
  });

  it('KK1: parametreyle gelen tam ad da ilk ada iner', () => {
    expect(baslik('Ayşe Yılmaz', 'Okan Demir')).toBe("Ayşe seni Bolu'ya ekledi");
  });

  it('KK2: tek kelimelik ad aynen; boşluklu parametre sahibe, boş sahip adı `davet.biri` yedeğine düşer', () => {
    expect(baslik('Ayşe', 'Okan Demir')).toBe("Ayşe seni Bolu'ya ekledi");
    expect(baslik('   ', 'Okan Demir')).toBe("Okan seni Bolu'ya ekledi");
    expect(baslik(undefined, '  ')).toBe("Bir arkadaşın seni Bolu'ya ekledi");
  });

  it('KK2: parametre yok ve üyelerde sahip yoksa `davet.biri` yedeği', () => {
    const e = render(
      <KatilimSayfasi acik seyahat={{ name: null, city_label: 'Bolu' }} uyeler={[uye('m', 'Mert Kaya', 'member')] as never} gunSayisi={2} mekanSayisi={0} onProgram={() => {}} onMekanEkle={() => {}} />,
    );
    expect(e.getByRole('header').props.children).toBe("Bir arkadaşın seni Bolu'ya ekledi");
  });
});
