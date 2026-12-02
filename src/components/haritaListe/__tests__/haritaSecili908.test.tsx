// #908 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom`; Ece'nin v33 düzen kararı): HaritaListe'de seçili durum ve yakınlaştıkça
// ayrıntı. KK2 yarım / tam sayfada pin → satır (açık mavi zemin, 3 pt sol çizgi, dolu numara), liste o satıra kayar; kısa sayfada
// pin → yer kartı. KK3 satır → pin seçili, harita pini ortalar; harita ve liste farklı yer göstermez. KK5 uzakta bölge kümesi,
// dokununca bölgeye yakınlaşır ve bölge hapı seçilir. KK6–KK7 orta / yakın seviye pinleri. KK8 tik her seviyede.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FlatList, Keyboard, StyleSheet } from 'react-native';

import { bolgeHesapla } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { haritaV32, renk } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = {
  pinler?: HaritaPini[];
  onPinBas?: (id: string) => void;
  onHaritaBas?: () => void;
  onBolgeDegisti?: (b: HaritaBolgesi) => void;
  seciliId?: string | null;
  sigdir?: { noktalar: { lat: number; lng: number }[] };
  odak?: { konum: { lat: number; lng: number }; yalnizKaydir?: boolean; sayac: number };
};
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategoriAdi = 'Çarşı'): HaritaListeYeri => ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'carsi', kategoriAdi });
const YERLER = [yer(1, 'Kökez Çarşısı', 40.742, 31.611, 'Merkez'), yer(2, 'Kubbealtı', 40.736, 31.6, 'Merkez'), yer(3, 'Abant Gölü', 40.61, 31.28, 'Mudurnu', 'Doğa')];
const OTEL = { lat: 40.735, lng: 31.607 };

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test908"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={11}
      listede={(id) => id === 'p3'}
      onDegistir={() => undefined}
      onAc={() => undefined}
      {...ek}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}

const tutamak = () => screen.getByTestId('v33-tutamak');
const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));
const bolgeye = (km: number, merkez = { lat: 40.74, lng: 31.6 }) => act(() => mockHarita.son.onBolgeDegisti?.(bolgeHesapla(merkez, km / 111.32, km / 111.32 / 2)));
const pin = (id: string) => mockHarita.son.pinler?.find((p) => p.id === id);
const turler = () => (mockHarita.son.pinler ?? []).map((p) => `${p.tur}:${p.id}`).sort();

afterEach(() => {
  jest.restoreAllMocks();
});

describe('#908 seçili durum', () => {
  it('KK2: yarım sayfada pine dokununca kart açılmaz; satır açık mavi + 3 pt sol çizgi, numara dolu Lacivert; liste o satıra kayar', () => {
    const kaydir = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    kur();
    fireEvent.press(tutamak());
    pinBas('o:p2');
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(mockHarita.son.seciliId).toBe('o:p2');
    const satir = screen.getByTestId('satir-p2');
    expect(satir.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    const stil = StyleSheet.flatten(satir.props.style);
    expect(stil).toEqual(expect.objectContaining({ backgroundColor: haritaV32.seciliSatir, borderLeftWidth: 3, borderLeftColor: haritaV32.seciliCizgi, paddingLeft: 13 }));
    expect(StyleSheet.flatten(screen.getByTestId('satir-no-secili').props.style).backgroundColor).toBe(renk.ana);
    expect(kaydir).toHaveBeenLastCalledWith({ index: 1, animated: true, viewPosition: 0 });
    // Seçili olmayan satır beyaz.
    expect(StyleSheet.flatten(screen.getByTestId('satir-p1').props.style).backgroundColor).toBe(renk.zemin);
  });

  it('KK2 (v33 kararı): kısa sayfada pine dokunmak yer kartını açar, listeye kaydırma yok', () => {
    const kaydir = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    kur();
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    expect(mockHarita.son.seciliId).toBe('o:p2');
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('KK3: satıra dokununca pin seçilir ve harita pini ortalar (görünen alandaysa da; zoom aynı)', () => {
    kur();
    fireEvent.press(tutamak());
    // Pin zaten görünen alanda.
    bolgeye(20, { lat: 40.74, lng: 31.6 });
    const once = mockHarita.son.odak?.sayac ?? 0;
    fireEvent.press(screen.getByTestId('satir-p1'));
    expect(mockHarita.son.seciliId).toBe('o:p1');
    expect(mockHarita.son.odak).toEqual(expect.objectContaining({ konum: { lat: 40.742, lng: 31.611 }, yalnizKaydir: true }));
    expect(mockHarita.son.odak!.sayac).toBeGreaterThan(once);
  });

  it('KK3: harita ve liste farklı yer göstermez — seçili yer listeden çıkınca (bölge hapı) seçim kalkar; kart kapanınca da', () => {
    kur();
    fireEvent.press(tutamak());
    fireEvent.press(screen.getByTestId('satir-p3'));
    expect(mockHarita.son.seciliId).toBe('o:p3');
    fireEvent.press(screen.getByText('Merkez · 2'));
    expect(mockHarita.son.seciliId).toBeNull();
    // Kısa sayfada kart → kapat: seçim kalkar.
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    pinBas('o:p1');
    expect(mockHarita.son.seciliId).toBe('o:p1');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(mockHarita.son.seciliId).toBeNull();
  });

  it('KK3: "+ Ekle" kartı kapatınca ve klavye açılınca seçim de kalkar', () => {
    const dinleyiciler: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: () => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    kur();
    pinBas('o:p1');
    expect(mockHarita.son.seciliId).toBe('o:p1');
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(mockHarita.son.seciliId).toBeNull();
    pinBas('o:p2');
    expect(mockHarita.son.seciliId).toBe('o:p2');
    act(() => (dinleyiciler.keyboardWillShow ?? dinleyiciler.keyboardDidShow)());
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(mockHarita.son.seciliId).toBeNull();
  });
});

describe('#908 yakınlaştıkça ayrıntı', () => {
  it('KK5: uzakta bölge kümeleri (sayı + ad); listedeki yer tikli daire olarak kalır (KK8); otel ve konum dışında yer pini yok', () => {
    kur();
    bolgeye(90);
    expect(turler()).toEqual(['bolge:b:bolge:p1', 'bolge:b:bolge:p3', 'daire:o:p3']);
    expect(pin('b:bolge:p1')).toEqual(expect.objectContaining({ etiket: '2', hapMetin: 'Merkez', erisim: 'Merkez, 2 yer, yakınlaştırmak için dokun' }));
    expect(pin('o:p3')?.hapRozet).toBe('tik');
  });

  it('KK5: kümeye dokununca o bölgeye yakınlaşır (sığdırma) ve üstteki bölge hapı seçilir', () => {
    kur();
    bolgeye(90);
    pinBas('b:bolge:p1');
    expect(screen.getByTestId('bolge-bolge:p1').props.accessibilityState).toEqual({ selected: true });
    // Sığdırma sonrası alan hâlâ geniş olsa da (zincirleme bölge) kümeler yerine bölgenin yerleri çizilir.
    bolgeye(50);
    expect(turler()).toEqual(['daire:o:p1', 'daire:o:p2']);
    expect(mockHarita.son.sigdir?.noktalar).toEqual([
      { lat: 40.742, lng: 31.611 },
      { lat: 40.736, lng: 31.6 },
    ]);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('KK3: uzak seviyede seçilen yer kümeden ayrı çizilir (harita ve liste aynı yeri gösterir)', () => {
    kur();
    bolgeye(90);
    fireEvent.press(tutamak());
    fireEvent.press(screen.getByTestId('satir-p1'));
    expect(pin('o:p1')).toEqual(expect.objectContaining({ tur: 'daire', hapAlt: expect.stringMatching(/^Çarşı · ~\d+ dk$/) }));
    expect(mockHarita.son.seciliId).toBe('o:p1');
  });

  it('KK6: ortada numaralı daire + kısa ad; KK7: yakında (bölge seçili) iki satırlı hap — ad + "kategori · ~N dk"', () => {
    kur();
    bolgeye(20);
    expect(pin('o:p1')).toEqual(expect.objectContaining({ tur: 'daire', ad: 'Kökez Çarşısı', etiket: '1' }));
    // "Tüm Bolu" seçiliyken yakın seviye daireyle kalır (v24 kuralı); bölge seçilince iki satırlı hap.
    bolgeye(4);
    expect(pin('o:p1')?.tur).toBe('daire');
    fireEvent.press(screen.getByText('Merkez · 2'));
    bolgeye(4);
    const yakin = pin('o:p1');
    expect(yakin).toEqual(expect.objectContaining({ tur: 'hap', hapMetin: 'Kökez Çarşısı', hapAlt: expect.stringMatching(/^Çarşı · ~\d+ dk$/) }));
    expect(yakin?.ad).toBeUndefined();
  });
});
