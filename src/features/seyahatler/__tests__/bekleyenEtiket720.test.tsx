// #720: güne atanmayı bekleyen satır (✓ görünür, düğme atamayı yeniden dener) ekran okuyucuya "{ad}, güne eklenemedi. Tekrar
// dene." okunur — Gezi'deki boş gün satırı (KK1) ve Yer ekle'deki ✓ (KK2: çekmece satırı, kartı, il listesi) aynı metni okur.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { BugunBosV7 } from '@/components/gezi/SeyahatV7';
import { YerSatiri } from '@/components/ortak/YerSatiri';
import { t } from '@/i18n';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const BEKLIYOR = 'Kale, güne eklenemedi. Tekrar dene.';
const yer = [{ id: 'p1', ad: 'Kale', foto: null, alt: '' }];

describe('#720 KK1 Gezi: güne atanmayı bekleyen satırın etiketi', () => {
  it('metin tr.json seyahatV7 bölümünde', () => {
    expect(t('seyahatV7.guneEklenemediTekrar', { ad: 'Kale' })).toBe(BEKLIYOR);
  });

  it('bekleyen satır "güne eklenemedi" okunur ve dokunulabilir; başarılı yeniden denemeden sonra "bugüne eklendi"', () => {
    const onEkle = jest.fn();
    const r = render(<BugunBosV7 yerler={yer} eklenenler={new Set(['p1'])} guneBekleyen={new Set(['p1'])} onEkle={onEkle} />);
    const dugme = screen.getByRole('button', { name: BEKLIYOR });
    expect(dugme.props.accessibilityState).toMatchObject({ disabled: false });
    // KK3: yeniden deneme başarılı → `guneBekleyen`den çıkar.
    r.rerender(<BugunBosV7 yerler={yer} eklenenler={new Set(['p1'])} guneBekleyen={new Set()} onEkle={onEkle} />);
    expect(screen.getByRole('button', { name: 'Kale bugüne eklendi' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: BEKLIYOR })).toBeNull();
  });
});

describe('#720 KK2 Yer ekle: ✓ aynı metni okur', () => {
  it('il listesi satırı: bekleyen ✓ aynı etiket, satır eylemi "Güne eklemeyi tekrar dene"', () => {
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, bekliyor: true, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText(BEKLIYOR)).toBeTruthy();
    const satir = screen.getByLabelText('Kale');
    expect(satir.props.accessibilityActions).toEqual([{ name: 'ekle', label: t('ilOneri.eylemGuneTekrar') }]);
  });
});

// #736: gün bağlamında listede olup seçili günde ve bekleyende olmayan yerin ✓'ü güne ekler; ekran okuyucu bunu söyler (KK1),
// il listesi satırının eylemi "Güne ekle" (KK2); bekleyen ✓ "seçili" bildirmez (KK3).
const GUNE_EKLER = 'Kale, listende. 2. güne eklemek için dokun.';

describe('#736 KK1 Yer ekle: güne eklenecek ✓ okunur', () => {
  it('metin tr.json ilOneri bölümünde', () => {
    expect(t('ilOneri.listendeGuneEkle', { ad: 'Kale', n: 2 })).toBe(GUNE_EKLER);
  });

  it('il listesi satırı: ✓ aynı metni okur', () => {
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, gunNo: 2, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText(GUNE_EKLER)).toBeTruthy();
  });
});

describe('#736 KK2 il listesi satırının eylemi', () => {
  it('gün bağlamında "Güne ekle"; gün bağlamı yoksa "Listeden çıkar"', () => {
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, gunNo: 2, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText('Kale').props.accessibilityActions).toEqual([{ name: 'ekle', label: t('ilOneri.eylemGuneEkle') }]);
    expect(t('ilOneri.eylemGuneEkle')).toBe('Güne ekle');
    screen.unmount();
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, gunNo: null, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText('Kale').props.accessibilityActions).toEqual([{ name: 'ekle', label: t('ilOneri.eylemCikar') }]);
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Kale' }))).toBeTruthy();
  });
});

describe('#736 KK3 bekleyen ✓ "seçili" bildirmez', () => {
  it('il listesi satırı: bekleyende ne ✓ ne satır "seçili" bildirir', () => {
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, bekliyor: true, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText(BEKLIYOR).props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByLabelText('Kale').props.accessibilityState).toMatchObject({ selected: false });
  });
});
