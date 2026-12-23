// #780 (UX önerileri kanvası `Yol_v15_SohbetKarti`): sohbetteki yol kartının özeti ve Uçak ikonu (KK2, KK3, KK6).
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { Path } from 'react-native-svg';

import { Ikon } from '@/components/ui/Ikon';
import { SecenekKarti } from '@/components/yol/YolParcalari';
import { sohbetYolOzeti, type YolOyu } from '@/features/yol/hesap';

const oy = (user_id: string, secenek: YolOyu['secenek'], dk: number): YolOyu => ({ user_id, secenek, updated_at: `2026-11-30T08:${String(dk).padStart(2, '0')}:00Z` });

describe('#780 sohbetYolOzeti', () => {
  it('KK2: oy sırasıyla en çok 3 satır, eşitlikte seçenek sırası; oran toplam oya göre; lider yalnız tek başına önde olan', () => {
    const uyeler = ['a', 'b', 'c', 'd', 'e', 'f'];
    const oz = sohbetYolOzeti([oy('a', 'ucak', 1), oy('b', 'otobus', 2), oy('c', 'tren', 3), oy('d', 'ucak', 4), oy('e', 'araba', 5)], uyeler);
    expect(oz.satirlar.map((r) => r.tur)).toEqual(['ucak', 'araba', 'tren']);
    expect(oz.satirlar.map((r) => r.verenler)).toEqual([['a', 'd'], ['e'], ['c']]);
    expect(oz.satirlar[0]).toMatchObject({ oran: 0.4, lider: true });
    expect(oz.satirlar[1]).toMatchObject({ oran: 0.2, lider: false });
    expect(oz).toMatchObject({ oyVeren: 5, uye: 6 });
  });

  it('eşitlikte lider yok; ayrılan üyenin oyu sayılmaz', () => {
    const oz = sohbetYolOzeti([oy('a', 'araba', 1), oy('b', 'tren', 2), oy('x', 'tren', 3)], ['a', 'b']);
    expect(oz.satirlar.map((r) => [r.tur, r.lider, r.oran])).toEqual([
      ['araba', false, 0.5],
      ['tren', false, 0.5],
    ]);
    expect(oz.oyVeren).toBe(2);
  });

  it('KK3: oy yoksa satır yok', () => {
    expect(sohbetYolOzeti([], ['a', 'b'])).toEqual({ satirlar: [], tumu: [], oyVeren: 0, uye: 2 });
  });
});

describe('#780 KK6 Uçak ikonu', () => {
  it('ucakV15 kanvastaki yolu çizer; Nasıl gidelim? kartında Uçak dairesi dolu (22 pt, kalınlık 2, Gece)', () => {
    const ikon = render(<Ikon ad="ucakV15" boyut={22} renk="#152A6B" kalinlik={2} />);
    expect(ikon.UNSAFE_getByType(Path).props.d).toBe('M12 3c1 0 1.5 1 1.5 2.5V19M10.5 19V5.5C10.5 4 11 3 12 3M4 14l6.5-3.5M20 14l-6.5-3.5M9 21l1.5-2h3L15 21');
    const kart = render(<SecenekKarti tur="ucak" sure="3 sa 10 dk" fiyat="1.900–2.600 ₺" alt={null} oylar={[]} benimOyum={false} cerceve={false} secili={false} secilebilir onSec={() => undefined} onOy={() => undefined} />);
    const ucak = kart.UNSAFE_getAllByType(Ikon).find((i) => i.props.ad === 'ucakV15');
    expect(ucak?.props).toMatchObject({ boyut: 22, renk: '#152a6b', kalinlik: 2 });
  });
});
