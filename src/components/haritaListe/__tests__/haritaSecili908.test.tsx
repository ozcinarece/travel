// #908 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom`; Ece'nin v33 düzen kararı): HaritaListe'de seçili durum ve yakınlaştıkça
// ayrıntı. KK2 yarım / tam sayfada pin → satır (açık mavi zemin, 3 pt sol çizgi, dolu numara), liste o satıra kayar; kısa sayfada
// pin → yer kartı. KK3 satır → pin seçili, harita pini ortalar; harita ve liste farklı yer göstermez. KK5 uzakta bölge kümesi,
// dokununca bölgeye yakınlaşır ve bölge hapı seçilir. KK6–KK7 orta / yakın seviye pinleri. KK8 tik her seviyede.
// #964 (kanvas r47 `Harita_v37_Isimli`): orta ve yakında numarasız kategori pini (sayıya / hapa dönmez); pine ya da satıra ilk
// dokunuş her yükseklikte yer kartı; listedeki yer önerilerde yok, bu ekranda eklenen turuncu tikle kalır.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import { bolgeHesapla } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { alandakiler } from '@/features/yerler/haritaV24';
import { v40OneriIsaretleri } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { haritaV32, haritaV40, renk } from '@/theme';

// #975: bu dosyanın küçük il listesi bölge haplarını sınar; 6 yer eşiği (`EN_AZ_BOLGE_YERI`) `haritaV24.test.ts`'de.
jest.mock('@/features/yerler/haritaV24', () => {
  const g = jest.requireActual<typeof import('@/features/yerler/haritaV24')>('@/features/yerler/haritaV24');
  return { ...g, bolgeleriTuret: (y: Parameters<typeof g.bolgeleriTuret>[0], m: Parameters<typeof g.bolgeleriTuret>[1]) => g.bolgeleriTuret(y, m, 1) };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = {
  pinler?: HaritaPini[];
  onPinBas?: (id: string) => void;
  onHaritaBas?: () => void;
  onBolgeDegisti?: (b: HaritaBolgesi) => void;
  onElle?: () => void;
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
      listede={() => false}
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
/** #1057 ek (b): bölge kümeleri yalnız elle uzaklaşınca ("Tüm {il}"de bölgeler kümeye inmez). */
const elleUzaklas = (km: number) => {
  act(() => mockHarita.son.onElle?.());
  bolgeye(km);
};
const turler = () => (mockHarita.son.pinler ?? []).map((p) => `${p.tur}:${p.id}`).sort();

afterEach(() => {
  jest.restoreAllMocks();
});

describe('#908 seçili durum', () => {
  it('KK2 → #964 KK5: yarım sayfada da pine dokunmak yer kartını açar (ara hal yok); kartın altındaki satır açık mavi + 3 pt sol çizgi', () => {
    kur();
    fireEvent.press(tutamak());
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    expect(mockHarita.son.seciliId).toBe('o:p2');
    // Kart açıkken liste kurulu ama gizli.
    const satir = screen.getByTestId('satir-p2', { includeHiddenElements: true });
    expect(satir.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    const stil = StyleSheet.flatten(satir.props.style);
    expect(stil).toEqual(expect.objectContaining({ backgroundColor: haritaV32.seciliSatir, borderLeftWidth: 3, borderLeftColor: haritaV32.seciliCizgi, paddingLeft: 13 }));
    // #964 → #1285 KK14 (kanvas `Harita_v40_FotoAtif` B): fotoğrafsız satırın kutusu kategori renginde kalır (numara, rozet yok).
    expect(StyleSheet.flatten(screen.getByTestId('liste-foto-duz-p2', { includeHiddenElements: true }).props.style).backgroundColor).toBe(haritaV40.carsi);
    // Seçili olmayan satır beyaz.
    expect(StyleSheet.flatten(screen.getByTestId('satir-p1', { includeHiddenElements: true }).props.style).backgroundColor).toBe(renk.zemin);
    // KK6: seçili pine yeniden dokunmak kartı açık tutar.
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    expect(mockHarita.son.seciliId).toBe('o:p2');
  });

  it('KK2 (v33 kararı): kısa sayfada pine dokunmak yer kartını açar', () => {
    kur();
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    expect(mockHarita.son.seciliId).toBe('o:p2');
  });

  it('KK3: satıra dokununca pin seçilir ve harita pini ortalar (görünen alandaysa da; zoom aynı)', () => {
    kur();
    fireEvent.press(tutamak());
    // Pin zaten görünen alanda.
    bolgeye(20, { lat: 40.74, lng: 31.6 });
    const once = mockHarita.son.odak?.sayac ?? 0;
    fireEvent.press(screen.getByTestId('satir-p1'));
    expect(mockHarita.son.seciliId).toBe('o:p1');
    // #1006 KK1 → #1285 KK7: kamera seçili damla + adının ortasında — konumun kuzeyinde (damla uçtan yukarı) ve doğusunda (ad).
    expect(mockHarita.son.odak).toEqual(expect.objectContaining({ yalnizKaydir: true }));
    expect(mockHarita.son.odak!.konum.lat).toBeGreaterThan(40.742);
    expect(mockHarita.son.odak!.konum.lng).toBeGreaterThan(31.611);
    expect(mockHarita.son.odak!.sayac).toBeGreaterThan(once);
  });

  it('KK3: harita ve liste farklı yer göstermez — bölge hapına dokununca kart ve seçim kalkar; kart kapanınca da', () => {
    kur();
    fireEvent.press(tutamak());
    fireEvent.press(screen.getByTestId('satir-p3'));
    expect(mockHarita.son.seciliId).toBe('o:p3');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Abant Gölü');
    fireEvent.press(screen.getByText('Merkez · 2'));
    expect(mockHarita.son.seciliId).toBeNull();
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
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
  it('KK5 → #1285 KK5: uzakta sayı balonu / küme yok — her öneri haritada, bölge adları büyük gri harf; #964 KK4: listedeki yer önerilerde yok', () => {
    kur();
    elleUzaklas(90);
    expect(turler()).toEqual(['v40:ba:bolge:p1', 'v40:ba:bolge:p3', 'v40:o:p1', 'v40:o:p2', 'v40:o:p3']);
    expect(pin('ba:bolge:p1')).toEqual(expect.objectContaining({ v40Bicim: 'bolgeAdi', hapMetin: 'MERKEZ' }));
    // Uzakta en sevilen olmayan öneri nokta (adsız).
    expect(pin('o:p2')).toEqual(expect.objectContaining({ v40Bicim: 'nokta' }));
    // p3 ekrana girerken listede: önerilerde ve haritada yok (Mudurnu adı da düşer).
    kur({ listede: (id) => id === 'p3' });
    elleUzaklas(90);
    expect(turler()).toEqual(['v40:ba:bolge:p1', 'v40:o:p1', 'v40:o:p2']);
  });

  it('#964 KK4: bu ekranda eklenen yer kümeden ayrı turuncu tikli kategori pini ve "Eklendi" satırı olarak kalır; oturum yenilenince düşer', () => {
    const liste = new Set<string>();
    const onDegistir = jest.fn((y: HaritaListeYeri) => liste.add(y.place_id));
    const r = kur({ listede: (id) => liste.has(id), onDegistir });
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Abant Gölü' })));
    expect(onDegistir).toHaveBeenCalled();
    const yeniden = (oturum?: number) =>
      r.rerender(
        <HaritaListe testID="kap" yerler={YERLER} kategoriler={null} ipucuAnahtari="test908" kategori={null as never} onKategori={() => undefined} ilAdi="Bolu" otel={OTEL} merkez={OTEL} ilkMerkez={OTEL} ilkZoom={11} listede={(id) => liste.has(id)} onDegistir={onDegistir} onAc={() => undefined} oturum={oturum} />,
      );
    yeniden();
    expect(screen.getByTestId('eklendi-dairesi-p3')).toBeTruthy();
    bolgeye(20, { lat: 40.61, lng: 31.28 });
    expect(pin('o:p3')).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'listende', ad: 'Abant Gölü' }));
    elleUzaklas(90);
    // #1285 KK6: listendeki yer uzakta da adlı.
    expect(pin('o:p3')).toEqual(expect.objectContaining({ v40Bicim: 'listende', ad: 'Abant Gölü' }));
    expect(turler().filter((x) => x.startsWith('bolge:'))).toEqual([]);
    // Ekrandan çıkıp dönünce (oturum) bu ekranda eklenen de düşer.
    yeniden(1);
    expect(screen.queryByTestId('satir-p3')).toBeNull();
    expect(pin('o:p3')).toBeUndefined();
  });

  it('KK5: bölge hapına dokununca o bölgeye yakınlaşır (sığdırma) ve hap seçilir; #1285: bölge adına dokunuş bir şey yapmaz', () => {
    kur();
    bolgeye(90);
    pinBas('ba:bolge:p1');
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(screen.getByTestId('bolge-bolge:p1'));
    expect(screen.getByTestId('bolge-bolge:p1').props.accessibilityState).toEqual({ selected: true });
    bolgeye(20);
    expect(turler()).toEqual(['v40:o:p1', 'v40:o:p2']);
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
    expect(pin('o:p1')).toEqual(expect.objectContaining({ tur: 'v40', hapMetin: 'Kökez Çarşısı' }));
    expect(mockHarita.son.seciliId).toBe('o:p1');
  });

  it('#964 KK1–KK2: ortada ve yakında (bölge seçili de) aynı numarasız kategori pini — renk + glif + ad; hapa ya da sayıya dönmez', () => {
    kur();
    bolgeye(20);
    const orta = pin('o:p1');
    expect(orta).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'pin', ad: 'Kökez Çarşısı', renk: haritaV40.carsi, glif: 'carsi', erisim: 'Kökez Çarşısı' }));
    expect(orta?.etiket).toBeUndefined();
    bolgeye(4);
    expect(pin('o:p1')?.tur).toBe('v40');
    fireEvent.press(screen.getByText('Merkez · 2'));
    bolgeye(4);
    expect(pin('o:p1')).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'pin', ad: 'Kökez Çarşısı' }));
    expect((mockHarita.son.pinler ?? []).some((p) => p.tur === 'hap' || p.tur === 'daire' || p.etiket)).toBe(false);
  });
});

describe('#1285 KK3 (HaritaListe): haritaya giden öneri işaretleri = kadrajdaki liste', () => {
  it.each([4, 20, 90])('%i km: çizilen öneri işaretleri (ad + pin, nokta, listende, seçili) kadrajdaki yerlerle aynı', (km) => {
    const liste = new Set<string>();
    const onDegistir = jest.fn((y: HaritaListeYeri) => liste.add(y.place_id));
    kur({ listede: (id) => liste.has(id), onDegistir });
    // Bu ekranda eklenen (listende) ve seçili satır da işaret sayılır.
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Abant Gölü' })));
    pinBas('o:p1');
    const merkez = { lat: 40.74, lng: 31.6 };
    act(() => mockHarita.son.onElle?.());
    bolgeye(km, merkez);
    const b = bolgeHesapla(merkez, km / 111.32, km / 111.32 / 2);
    const kadrajda = new Set(alandakiler(YERLER, b).map((y) => `o:${y.place_id}`));
    expect(kadrajda.size).toBeGreaterThan(0);
    const cizilen = v40OneriIsaretleri(mockHarita.son.pinler ?? [])
      .map((p) => p.id)
      .filter((id) => kadrajda.has(id));
    expect(cizilen.sort()).toEqual([...kadrajda].sort());
  });
});
