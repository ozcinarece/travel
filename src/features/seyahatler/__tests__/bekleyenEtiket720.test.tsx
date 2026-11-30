// #720: güne atanmayı bekleyen satır (✓ görünür, düğme atamayı yeniden dener) ekran okuyucuya "{ad}, güne eklenemedi. Tekrar
// dene." okunur — Gezi'deki boş gün satırı (KK1) ve Yer ekle'deki ✓ (KK2: çekmece satırı, kartı, il listesi) aynı metni okur.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { BugunBosV7 } from '@/components/gezi/SeyahatV7';
import { CekmeceKartlari, CekmeceSatirlari, type CekmeceOgesi } from '@/components/kesfet/OneriCekmecesi';
import { YerSatiri } from '@/components/ortak/YerSatiri';
import type { HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const BEKLIYOR = 'Kale, güne eklenemedi. Tekrar dene.';
const yer = [{ id: 'p1', ad: 'Kale', foto: null, alt: '' }];
const oge: CekmeceOgesi = { place_id: 'p1', ad: 'Kale', primary_type: 'museum', puan: 4.6, foto_uri: null, oneCikan: false, dakika: 90, yer: { place_id: 'p1' } as HafifYer };
const ortak = { havuz: new Set(['p1']), mesgulId: null, onEkle: () => undefined, onCikar: () => undefined, onAc: () => undefined, ekleEtiketi: 'Bugüne ekle' };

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
  it('çekmece satırı ve kartı: bekleyen ✓ Gezi ile aynı etiket; bekleyen değilse "Listende"', () => {
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set(['p1'])} />);
    expect(screen.getByLabelText(BEKLIYOR)).toBeTruthy();
    screen.unmount();
    render(<CekmeceKartlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set(['p1'])} onHaritayaDon={() => undefined} />);
    expect(screen.getByLabelText(BEKLIYOR)).toBeTruthy();
    screen.unmount();
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set()} />);
    expect(screen.queryByLabelText(BEKLIYOR)).toBeNull();
    expect(screen.getByLabelText(t('ui.ekle.listede'))).toBeTruthy();
  });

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

  it('çekmece satırı ve kartı: güne eklenecek ✓ "listende. 2. güne eklemek için dokun"; bekleyen önce gelir; gün yoksa "Listende"', () => {
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneEklenir={new Set(['p1'])} gunNo={2} />);
    expect(screen.getByLabelText(GUNE_EKLER)).toBeTruthy();
    screen.unmount();
    render(<CekmeceKartlari liste={[oge]} yukseklik={400} {...ortak} guneEklenir={new Set(['p1'])} gunNo={2} onHaritayaDon={() => undefined} />);
    expect(screen.getByLabelText(GUNE_EKLER)).toBeTruthy();
    screen.unmount();
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set(['p1'])} guneEklenir={new Set(['p1'])} gunNo={2} />);
    expect(screen.getByLabelText(BEKLIYOR)).toBeTruthy();
    expect(screen.queryByLabelText(GUNE_EKLER)).toBeNull();
    screen.unmount();
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneEklenir={new Set(['p1'])} gunNo={null} />);
    expect(screen.getByLabelText(t('ui.ekle.listede'))).toBeTruthy();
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
  it('EkleDugmesi (çekmece satırı ve kartı): bekleyende selected false, yalnız listedeyse true', () => {
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set(['p1'])} />);
    expect(screen.getByLabelText(BEKLIYOR).props.accessibilityState).toMatchObject({ selected: false });
    screen.unmount();
    render(<CekmeceKartlari liste={[oge]} yukseklik={400} {...ortak} guneBekleyen={new Set(['p1'])} onHaritayaDon={() => undefined} />);
    expect(screen.getByLabelText(BEKLIYOR).props.accessibilityState).toMatchObject({ selected: false });
    screen.unmount();
    render(<CekmeceSatirlari liste={[oge]} yukseklik={400} {...ortak} />);
    expect(screen.getByLabelText(t('ui.ekle.listede')).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('il listesi satırı: bekleyende ne ✓ ne satır "seçili" bildirir', () => {
    render(<YerSatiri ad="Kale" alt="" foto={null} ekle={{ listede: true, bekliyor: true, mesgul: false, onPress: () => undefined }} onPress={() => undefined} />);
    expect(screen.getByLabelText(BEKLIYOR).props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByLabelText('Kale').props.accessibilityState).toMatchObject({ selected: false });
  });
});
