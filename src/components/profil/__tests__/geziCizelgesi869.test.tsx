// #869 KK7 (kanvas r39 `Profil_v28_Geziler`, not `nProf28`): Geziler zaman çizelgesi ekranı — yıl süzgeci ve "N gezi",
// tarih rozeti, "Yaklaşan · N gün", ilk 3 durak adı (görseldeki cümle yok), 3 karo (sohbet fotoğrafı → hazır gezi kapağı → gün
// renkli boş), "N durak · tarih" ve yüzler, karta dokununca gezi, kendi profilinde "+ Yeni gezi". Google'a istek yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, within } from '@testing-library/react-native';

import { GeziCizelgesi } from '@/components/profil/GeziCizelgesi';
import type { ProfilGezisi, ProfilOzeti } from '@/features/profil/profilV12';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
const mockIstekler: { adlar: string[][]; fotolar: string[][] } = { adlar: [], fotolar: [] };
jest.mock('@/features/profil/cizelgeSorgulari', () => ({
  useDurakAdlari: (ids: string[]) => {
    mockIstekler.adlar.push(ids);
    return (id: string) => ({ p1: 'Gölcük', p2: 'Abant', p3: 'Kökez', p4: 'Yedigöller' })[id] ?? null;
  },
  useSohbetFotoAdresleri: (yollar: string[]) => {
    mockIstekler.fotolar.push(yollar);
    return (yol: string) => `https://kova.test/${yol}?imza`;
  },
}));

const gezi = (p: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Bolu',
  ad: null,
  start_date: '2026-09-25',
  end_date: '2026-09-28',
  tz: 'Europe/Istanbul',
  gun_sayisi: 4,
  durak_sayisi: 9,
  kisi_sayisi: 3,
  bitti: true,
  uyesiyim: true,
  kisiler: [
    { harf: 'H', foto: null, renk: 1 },
    { harf: 'S', foto: null, renk: 2 },
  ],
  ...p,
});

const ozet = (p: Partial<ProfilOzeti>): ProfilOzeti => ({
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'friends',
  harita_acik: true,
  gidilen: [],
  istek: [],
  benim_istek: null,
  yol_arkadasi: 3,
  rozetler: {},
  geziler: [],
  ...p,
});

const GEZILER = [
  gezi({ id: 'bodrum', sehir: 'Bodrum', fotolar: ['bodrum/1.jpg'], kapak: 'https://icerik.test/bodrum.jpg' }),
  gezi({
    id: 'bolu',
    sehir: 'Bolu',
    ad: 'Bolu & Abant',
    start_date: '2026-12-18',
    end_date: '2026-12-20',
    gun_sayisi: 3,
    durak_sayisi: 7,
    bitti: false,
    duraklar: [
      { place_id: 'p1', primary_type: 'park' },
      { place_id: 'p2', primary_type: 'lake' },
      { place_id: 'p3', primary_type: null },
    ],
  }),
  gezi({ id: 'gaziantep', sehir: 'Gaziantep', start_date: '2025-04-10', end_date: '2025-04-13', durak_sayisi: 12, uyesiyim: false, kisiler: [] }),
];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z') });
  mockIstekler.adlar = [];
  mockIstekler.fotolar = [];
});
afterEach(() => {
  jest.useRealTimers();
});

const ciz = (o: ProfilOzeti) => {
  const onAc = jest.fn();
  const onYeniGezi = jest.fn();
  const e = render(<GeziCizelgesi o={o} altBosluk={40} onAc={onAc} onYeniGezi={onYeniGezi} />);
  return { e, onAc, onYeniGezi };
};

describe('#869 KK7 Geziler zaman çizelgesi', () => {
  it('yeniden eskiye; tarih rozeti, "Yaklaşan · N gün", ad ve gün, ilk 3 durak, "N durak · tarih"', () => {
    const { e } = ciz(ozet({ geziler: GEZILER }));
    expect(e.getAllByTestId(/^gezi-/).map((x) => x.props.testID)).toEqual(['gezi-bolu', 'gezi-bodrum', 'gezi-gaziantep']);
    const bolu = e.getByTestId('gezi-bolu');
    expect(within(bolu).getByText('ARA', { includeHiddenElements: true })).toBeTruthy();
    expect(within(bolu).getByText('Yaklaşan · 17 gün')).toBeTruthy();
    expect(within(bolu).getByText('Bolu & Abant')).toBeTruthy();
    expect(within(bolu).getByText('3 gün')).toBeTruthy();
    expect(within(bolu).getByText('Gölcük · Abant · Kökez')).toBeTruthy();
    expect(within(bolu).getByText('7 durak · 18–20 Ara')).toBeTruthy();
    // Geçmiş gezide "Yaklaşan" yok; durağı yoksa açıklama satırı yok.
    expect(e.queryByTestId('cizelge-yaklasan-bodrum')).toBeNull();
    expect(e.queryByTestId('cizelge-duraklar-bodrum')).toBeNull();
    expect(within(e.getByTestId('gezi-bodrum')).getByText('9 durak · 25–28 Eyl')).toBeTruthy();
  });

  it('yıl süzgeci: Tümü ve yıllar (radyo), sağda "N gezi"', () => {
    const { e } = ciz(ozet({ geziler: GEZILER }));
    const yil = (k: string) => e.getByTestId(`cizelge-yil-${k}`);
    expect(e.getAllByRole('radio').map((r) => r.props.testID)).toEqual(['cizelge-yil-tumu', 'cizelge-yil-2026', 'cizelge-yil-2025']);
    expect(yil('tumu').props.accessibilityState).toEqual({ checked: true });
    expect(e.getByText('3 gezi')).toBeTruthy();
    fireEvent.press(yil('2025'));
    expect(yil('2025').props.accessibilityState).toEqual({ checked: true });
    expect(e.getByText('1 gezi')).toBeTruthy();
    expect(e.getAllByTestId(/^gezi-/).map((x) => x.props.testID)).toEqual(['gezi-gaziantep']);
  });

  it('3 karo: sohbet fotoğrafı, sonra hazır gezi kapağı, sonra gün renkli boş; Google fotoğrafı istenmez', () => {
    const { e } = ciz(ozet({ geziler: GEZILER }));
    const karolar = (id: string) => within(e.getByTestId(`gezi-${id}`)).getAllByTestId(new RegExp(`^cizelge-karo-${id}-`)).map((k) => k.props.testID.split('-').at(-1));
    expect(karolar('bodrum')).toEqual(['foto', 'kapak', 'bos']);
    expect(karolar('bolu')).toEqual(['bos', 'bos', 'bos']);
    // Fotoğraflar yalnız sohbet kovasından, ad yalnız durakların kimliğiyle istenir.
    expect(mockIstekler.fotolar.at(-1)).toEqual(['bodrum/1.jpg']);
    expect(mockIstekler.adlar.at(-1)).toEqual(['p1', 'p2', 'p3']);
  });

  it('kendi profilinde karta dokununca gezi açılır, "+ Yeni gezi"; yüzlerde profil sahibi ve gezideki kişiler', () => {
    const { e, onAc, onYeniGezi } = ciz(ozet({ geziler: GEZILER }));
    fireEvent.press(e.getByRole('button', { name: /^Bolu & Abant, Yaklaşan · 17 gün, 3 gün, Gölcük · Abant · Kökez, 7 durak · 18–20 Ara$/ }));
    expect(onAc).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'bolu' }));
    // Kendi gezilerinin hepsi açılır (üye olmasa da kendi profilinde gezinin sahibi).
    fireEvent.press(e.getByRole('button', { name: /^Gaziantep,/ }));
    expect(onAc).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'gaziantep' }));
    fireEvent.press(e.getByRole('button', { name: 'Yeni gezi' }));
    expect(onYeniGezi).toHaveBeenCalledTimes(1);
  });

  it('arkadaşın profilinde "+ Yeni gezi" yok; izleyenin üye olmadığı gezi dokunulmaz', () => {
    const { e, onAc } = ciz(ozet({ id: 'deniz', ad: 'Deniz', kendi: false, gizlilik: null, geziler: GEZILER.filter((g) => g.bitti) }));
    expect(e.queryByTestId('cizelge-yeni-gezi')).toBeNull();
    expect(e.queryByRole('button', { name: /^Gaziantep,/ })).toBeNull();
    expect(e.getByLabelText(/^Gaziantep,/)).toBeTruthy();
    fireEvent.press(e.getByRole('button', { name: /^Bodrum,/ }));
    expect(onAc).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'bodrum' }));
  });
});
