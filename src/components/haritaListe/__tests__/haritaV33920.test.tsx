// #920 Harita v33 (kanvas `Harita_v33_Buyuk` · `Harita_v33_Yarim` · `Harita_v33_Secili`): HaritaListe tam ekran harita + üç
// yükseklikli alt sayfa. KK1 yüzen bölge hapları; KK2 başlık "… yer · Listende N ›"; KK3 başlığa dokunma; KK5 pine dokununca
// yer kartı (ad, alt metin, açık / kapalı, Ekle, Ayrıntı, kapat), boş haritaya dokunma ve Android geri; KK6 açık / kapalı
// yalnız ekranda; KK7 Konumum sayfanın üstünde; KK8 klavye; KK9 tutamak ve kart erişilebilirliği.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Keyboard, StyleSheet } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { kartTahmini } from '@/components/haritaListe/UcYukseklikliSayfa';
import { t } from '@/i18n';

// #975: bu dosyanın küçük il listesi bölge haplarını sınar; 6 yer eşiği (`EN_AZ_BOLGE_YERI`) `haritaV24.test.ts`'de.
jest.mock('@/features/yerler/haritaV24', () => {
  const g = jest.requireActual<typeof import('@/features/yerler/haritaV24')>('@/features/yerler/haritaV24');
  return { ...g, bolgeleriTuret: (y: Parameters<typeof g.bolgeleriTuret>[0], m: Parameters<typeof g.bolgeleriTuret>[1]) => g.bolgeleriTuret(y, m, 1) };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockTamYer = jest.fn((..._a: unknown[]) => ({ data: undefined as unknown }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { pinler?: { id: string; tur?: string; hapRozet?: string }[]; altBosluk?: number; onPinBas?: (id: string) => void; onHaritaBas?: () => void; seciliId?: string | null; odak?: { konum: { lat: number; lng: number }; yalnizKaydir?: boolean } };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategoriAdi = 'Çarşı'): HaritaListeYeri => ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'carsi', kategoriAdi });
const YERLER = [yer(1, 'Kökez Çarşısı', 40.742, 31.611, 'Merkez'), yer(2, 'Abant Gölü', 40.61, 31.28, 'Mudurnu', 'Doğa')];
const OTEL = { lat: 40.735, lng: 31.607 };
// #1125 KK2: "Listendekiler haritada ✓ ile" yalnız haritada tik çiziliyken; p2 listede ve konumlu (tikli pin).
const LISTEDE_P2 = [{ place_id: 'p2', ad: null, lat: 40.61, lng: 31.28, primary_type: null }];

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const onDegistir = jest.fn();
  const onAc = jest.fn();
  const oge = (ek2: Partial<Parameters<typeof HaritaListe>[0]> = {}) => (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test920"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={11}
      tz="Europe/Istanbul"
      listede={(id) => id === 'p2'}
      onDegistir={onDegistir}
      onAc={onAc}
      {...ek}
      {...ek2}
    />
  );
  const r = render(oge());
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, onDegistir, onAc, yeniden: (ek2: Partial<Parameters<typeof HaritaListe>[0]>) => r.rerender(oge(ek2)) };
}

const tutamak = () => screen.getByTestId('v33-tutamak');
const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));

let geriDinleyiciler: (() => boolean)[] = [];
beforeEach(() => {
  geriDinleyiciler = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
    geriDinleyiciler.push(f as () => boolean);
    return { remove: () => (geriDinleyiciler = geriDinleyiciler.filter((x) => x !== f)) };
  });
  mockTamYer.mockReturnValue({ data: undefined });
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#920 Harita v33', () => {
  it('KK1–KK2 → #964 KK3: bölge hapları yüzer; sayfa kısa açılır, başlık "Bolu\'da 1 öneri" + #1065 KK2 "Listendekiler haritada ✓ ile" ("Listende N ›" yok)', () => {
    kur({ listedekiler: LISTEDE_P2 });
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    // p2 listede: önerilerde yok (#964 KK4).
    expect(screen.getByText("Bolu'da 1 öneri")).toBeTruthy();
    expect(screen.getByTestId('v37-gizli')).toHaveTextContent(t('kesfet.v37.listendekilerHaritada'));
    expect(screen.queryByText(/^Listende \d+ ›$/)).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    // Sayfa: alanın (760) altından kısa yükseklik kadar görünür.
    const sayfa = StyleSheet.flatten(screen.getByTestId('v33-sayfa').props.style) as { transform: { translateY: number }[] };
    expect(sayfa.transform[0].translateY).toBe(760 - 96);
  });

  it('#964 KK3: listesi boşsa "Listendekiler haritada ✓ ile" yazmaz (ekran okuyucu da okumaz); listeBos verilince ona uyar', () => {
    kur({ listede: () => false });
    expect(screen.queryByTestId('v37-gizli')).toBeNull();
    expect(tutamak().props.accessibilityLabel).toBe("Bolu'da 2 öneri, liste");
  });

  it('#964 KK3: listeBos prop\'u listede yer olmadığını söylerse yazmaz; listede yer varsa (yerlerde olmasa da) yazar', () => {
    kur({ listede: () => false, listeBos: false, listedekiler: [{ place_id: 'g-disari', ad: null, lat: 40.7, lng: 31.5, primary_type: 'museum' }] });
    expect(screen.getByTestId('v37-gizli')).toBeTruthy();
  });

  // #1452 KK1: dört senaryo ayrı `it`; `tikliPinVar` koşulu kalkınca en az biri düşer.
  describe('#1125 KK2: listede yer olsa da haritada tik yoksa "Listendekiler haritada ✓ ile" yazmaz', () => {
    const muze = [{ place_id: 'g-muze', ad: null, lat: 40.7, lng: 31.5, primary_type: 'museum' }];

    it('listedekiler verilmemiş: tikli pin yok, yazı da ekran okuyucu metni de yok', () => {
      kur();
      expect(mockHarita.son.pinler?.some((x) => (x as { v40Bicim?: string }).v40Bicim === 'listende')).toBe(false);
      expect(screen.queryByTestId('v37-gizli')).toBeNull();
      expect(tutamak().props.accessibilityLabel).toBe("Bolu'da 1 öneri, liste");
    });

    it('listedeki yer konumsuz: pin çizilmez, yazı çıkmaz', () => {
      kur({ listedekiler: [{ place_id: 'p2', ad: null, lat: null, lng: null, primary_type: null }] });
      expect(screen.queryByTestId('v37-gizli')).toBeNull();
    });

    it('seçili "Yemek" sekmesinde müze tiki çizilmez: yazı çıkmaz', () => {
      kur({ listedekiler: muze, kategori: 'yemek' as never });
      expect(screen.queryByTestId('v37-gizli')).toBeNull();
    });

    it('"Müze" sekmesinde tik çizilir: yazı çıkar', () => {
      kur({ listedekiler: muze, kategori: 'muze' as never });
      expect(screen.getByTestId('v37-gizli')).toHaveTextContent(t('kesfet.v37.listendekilerHaritada'));
    });
  });

  it('#964 KK8 · gün bağlamı (#598): listedekiler görünür kalırsa "Eklendi" satırı olur, başlık sayısına girmez, "Listendekiler haritada ✓ ile" yazmaz', () => {
    kur({ listedeGorunur: () => true });
    expect(screen.getByTestId('satir-p2')).toBeTruthy();
    expect(screen.getByText("Bolu'da 1 öneri")).toBeTruthy();
    expect(screen.queryByTestId('v37-gizli')).toBeNull();
    expect(mockHarita.son.pinler?.find((x) => x.id === 'o:p2')).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'listende' }));
  });

  it('#1123 inceleme 1: dar ekranda (360 pt) başlıktaki sayı kesilmez; bilgi yazısı küçülür, sağa hizalı en çok 2 satıra iner', () => {
    kur({ ilAdi: 'Eskişehir', listedekiler: LISTEDE_P2 });
    // Yerleşim ölçülemez; sözleşme stil üzerinden sınanır: başlık küçülmez, küçülen bilgi yazısıdır.
    const baslik = screen.getByText("Eskişehir'de 1 öneri");
    const b = StyleSheet.flatten(baslik.props.style) as { flexShrink?: number };
    expect(b.flexShrink).toBe(0);
    expect(baslik.props.numberOfLines).toBe(1);
    const bilgi = screen.getByTestId('v37-gizli');
    const g = StyleSheet.flatten(bilgi.props.style) as { flexShrink?: number; textAlign?: string };
    expect(g.flexShrink).toBe(1);
    expect(g.textAlign).toBe('right');
    expect(bilgi.props.numberOfLines).toBe(2);
  });

  it('KK2: bölge seçilince başlık bölgede ("Merkezde 1 öneri")', () => {
    kur();
    fireEvent.press(screen.getByText('Merkez · 1'));
    expect(screen.getByText('Merkezde 1 öneri')).toBeTruthy();
  });

  it('KK3 · KK9: başlığa dokunma kısa → yarım → tam; ekran okuyucu "Liste, yarım açık, açmak için iki kez dokun"', () => {
    kur({ listedekiler: LISTEDE_P2 });
    fireEvent.press(tutamak());
    // Başlık ve sağdaki bilgi de okunur (#964; #1065 KK9: simge yerine "tikle işaretli"): "Bolu'da 1 öneri, Listendekiler
    // haritada tikle işaretli, liste, yarım açık, …".
    expect(tutamak().props.accessibilityLabel).toBe("Bolu'da 1 öneri, Listendekiler haritada tikle işaretli, liste");
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'yarım açık' });
    expect(tutamak().props.accessibilityHint).toBe(t('kesfet.v33.acIpucu'));
    expect(tutamak().props.accessibilityRole).toBe('adjustable');
    fireEvent.press(tutamak());
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'tam açık' });
    expect(tutamak().props.accessibilityHint).toBe(t('kesfet.v33.kucultIpucu'));
    // Artır / azalt eylemleri (iOS yukarı / aşağı kaydırma).
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'yarım açık' });
  });

  it('KK5 → #1057 KK3: pine dokununca yer kartı — ad, "kategori · otele km · süre", Ekle, Ayrıntı; kamera pine kayar (zoom aynı)', () => {
    const { onDegistir, onAc } = kur();
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(/^Çarşı( · ● En sevilen)?$/);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/otele .+ · ~\d+ dk$/);
    expect(mockHarita.son.seciliId).toBe('o:p1');
    // #1006 KK1 → #1285 KK7: kamera seçili damla + adının ortasında (konumun kuzeyinde ve doğusunda; ad ekrana sığsın).
    expect(mockHarita.son.odak).toEqual(expect.objectContaining({ yalnizKaydir: true }));
    expect(mockHarita.son.odak!.konum.lat).toBeGreaterThan(40.742);
    expect(mockHarita.son.odak!.konum.lng).toBeGreaterThan(31.611);
    // Kart açıkken liste ekran okuyucudan da gizli.
    expect(screen.queryByTestId('satir-p1')).toBeNull();
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p1' }));
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(onDegistir).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p1' }));
    // "+ Ekle" sonrası kart kapanır (#909 KK5 ile aynı).
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('KK5: listedeki yerde kart "Eklendi" der; ekleyince kapanmaz (çıkarma)', () => {
    const { onDegistir } = kur();
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ekle')).toHaveTextContent(t('kesfet.v33.eklendi'));
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(/^Doğa( · ● En sevilen)?$/);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/otele \d+ km · ~.+$/);
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(onDegistir).toHaveBeenCalled();
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
  });

  it('KK5: kapatınca, boş haritaya dokununca ve Android geri ile kart kapanır; sayfa önceki yüksekliğine döner', () => {
    kur();
    pinBas('o:p1');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    pinBas('o:p1');
    act(() => mockHarita.son.onHaritaBas?.());
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    pinBas('o:p1');
    let tuketti = false;
    act(() => {
      tuketti = geriDinleyiciler.at(-1)!();
    });
    expect(tuketti).toBe(true);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    // Kart yok, sayfa kısa: geri ekrana kalır (dinleyici yok).
    expect(geriDinleyiciler).toHaveLength(0);
    // #964 KK5: yarım sayfada da pine ilk dokunuş kartı açar; geri önce kartı kapatır (sayfa yarıma döner), sonra kısaya indirir.
    fireEvent.press(tutamak());
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    act(() => {
      tuketti = geriDinleyiciler.at(-1)!();
    });
    expect(tuketti).toBe(true);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'yarım açık' });
    act(() => {
      tuketti = geriDinleyiciler.at(-1)!();
    });
    expect(tuketti).toBe(true);
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    expect(geriDinleyiciler).toHaveLength(0);
  });

  it('KK6: açık / kapalı satırı ekranda ("Açık · 20.00\'ye kadar"; #1057 kanvas `Harita_v39_Kart`: noktalı saat), seyahatin saat dilimiyle istenir', () => {
    mockTamYer.mockReturnValue({ data: { acik: true, kapanis: '20:00' } });
    kur();
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/^Açık · 20\.00'ye kadar · otele .+ · ~\d+ dk$/);
    expect(screen.getByTestId('v40-kart-gezilir')).toHaveTextContent('~45 dk gezilir');
    expect(mockTamYer).toHaveBeenCalledWith('p1', 'Europe/Istanbul');
  });

  it('KK7: Konumum sayfanın hemen üstünde; tam yükseklikte gizli', () => {
    kur();
    expect(screen.getByTestId('v33-konumum').props.accessibilityLabel).toBe(t('kesfet.v33.konumum'));
    fireEvent.press(tutamak());
    fireEvent.press(tutamak());
    expect(screen.queryByTestId('v33-konumum')).toBeNull();
  });

  it('KK8: klavye açılınca sayfa kısaya iner; kabın küçülmesi haritayı ve sayfayı oynatmaz', () => {
    const dinleyiciler: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: () => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    const r = kur();
    fireEvent.press(tutamak());
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'yarım açık' });
    act(() => (dinleyiciler.keyboardWillShow ?? dinleyiciler.keyboardDidShow)());
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    act(() => (dinleyiciler.keyboardWillShow ?? dinleyiciler.keyboardDidShow)());
    // Kart da kapanır (arama sonuçları ve harita görünür kalsın).
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
    act(() => {
      r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 420, x: 0, y: 0 } } });
    });
    const sayfa = StyleSheet.flatten(screen.getByTestId('v33-sayfa').props.style) as { transform: { translateY: number }[] };
    expect(sayfa.transform[0].translateY).toBe(760 - 96);
  });

  it('#948 KK1: ekran odakta değilken (arkadaki sekme) açılan klavye kartı kapatmaz, sayfayı kısaya indirmez', () => {
    const dinleyiciler: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((olay: string, f: () => void) => {
      dinleyiciler[olay] = f;
      return { remove: () => undefined };
    }) as unknown as typeof Keyboard.addListener);
    const klavyeAc = () => act(() => (dinleyiciler.keyboardWillShow ?? dinleyiciler.keyboardDidShow)());
    const r = kur();
    fireEvent.press(tutamak());
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    r.yeniden({ ekranOdakta: false });
    klavyeAc();
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    // Odakta değilken gelen kapanış da işlenir; dönüşte klavye hâlâ açıksa durum eşitlenir, kart kalır.
    act(() => (dinleyiciler.keyboardWillHide ?? dinleyiciler.keyboardDidHide)());
    const gorunur = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    r.yeniden({ ekranOdakta: true });
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    gorunur.mockReturnValue(false);
    klavyeAc();
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(tutamak().props.accessibilityValue).toEqual({ text: 'kısa' });
  });

  it('Google logosu görünür kalır: harita alt dolgusu görünen sayfa / kart kadar (en çok yarım)', () => {
    kur();
    expect(mockHarita.son.altBosluk).toBe(96);
    fireEvent.press(tutamak());
    expect(mockHarita.son.altBosluk).toBe(350);
    fireEvent.press(tutamak());
    // Tamda harita örtülü; dolgu yarımda kalır.
    expect(mockHarita.son.altBosluk).toBe(350);
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    fireEvent(tutamak(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    pinBas('o:p1');
    // Kart: ölçülen yüksekliği (ölçü gelene kadar #1077 KK1 v39 kartının tahmini: fotoğraf yükleniyor → fotoğraflı, neden yok).
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: false }));
    act(() => {
      screen.getByTestId('v33-kart').props.onLayout({ nativeEvent: { layout: { width: 390, height: 170, x: 0, y: 0 } } });
    });
    expect(mockHarita.son.altBosluk).toBe(170);
  });

  it('KK5: ekran geri dinleyicisini verince (geriRef) bileşen kendi dinleyicisini kurmaz; ekran önce ona sorar', () => {
    const geriRef: { current: (() => boolean) | null } = { current: null };
    kur({ geriRef });
    pinBas('o:p1');
    expect(geriDinleyiciler).toHaveLength(0);
    let tuketti = false;
    act(() => {
      tuketti = geriRef.current!();
    });
    expect(tuketti).toBe(true);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    // Kısa ve kartsız: tüketmez, ekran (sihirbaz) bir önceki adıma döner.
    expect(geriRef.current!()).toBe(false);
  });

  it("kanvas: kartta ' · 20.00'ye kadar' (#1057 kanvas `Harita_v39_Kart`: noktalı saat) 500 ağırlık, #5B6178", () => {
    mockTamYer.mockReturnValue({ data: { acik: true, kapanis: '20:00' } });
    kur();
    pinBas('o:p1');
    const ek = screen.getByText(/· 20\.00'ye kadar/);
    expect(StyleSheet.flatten(ek.props.style)).toEqual(expect.objectContaining({ fontFamily: 'Figtree_500Medium', color: '#5B6178' }));
  });
});

describe('#1065 Yer ekle düzeni (ek pin yolu + listedekiler)', () => {
  const LISTEDEKILER = [
    { place_id: 'p2', ad: null, lat: 40.61, lng: 31.28, primary_type: null },
    { place_id: 'g-muze', ad: null, lat: 40.743, lng: 31.612, primary_type: 'museum' },
  ];

  it('KK1: listedeki yerler (önerideki o:, önerilerde olmayan m:) turuncu tikli pinle; ek pin yolu olan ekranda da', () => {
    kur({ listedekiler: LISTEDEKILER, onEkPinBas: jest.fn() });
    expect(mockHarita.son.pinler?.find((x) => x.id === 'o:p2')).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'listende' }));
    expect(mockHarita.son.pinler?.find((x) => x.id === 'm:g-muze')).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'listende' }));
  });

  it('KK4 (#1079, bozulmadı): bölge seçiliyken listedeki (satırda gizli) yerin tikli pinine dokunmak bölgeyi sıfırlamaz', () => {
    kur({ listedekiler: LISTEDEKILER, onEkPinBas: jest.fn() });
    fireEvent.press(screen.getByText('Merkez · 1'));
    expect(screen.getByText('Merkezde 1 öneri')).toBeTruthy();
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Abant Gölü');
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByText('Merkezde 1 öneri')).toBeTruthy();
  });

  it('KK5: listedeki tikli pinler seçili kategori sekmesine uyar (Çarşı sekmesinde müze ve doğa tiki yok)', () => {
    kur({ listedekiler: LISTEDEKILER, onEkPinBas: jest.fn(), kategori: 'carsi' as never });
    expect(mockHarita.son.pinler?.some((x) => x.id === 'm:g-muze')).toBe(false);
    kur({ listedekiler: LISTEDEKILER, onEkPinBas: jest.fn(), kategori: 'muze' as never });
    expect(mockHarita.son.pinler?.some((x) => x.id === 'm:g-muze')).toBe(true);
  });
});
