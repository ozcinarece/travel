// #1285 KK8 · KK8a–d · KK9 (kanvas r52 `Harita_v40_Genel` · `_Kategori` · `_BolgeSecici`, not `nHarita40b`): v40 üst alanı —
// arama metni bulunma ekiyle, bölge seçici hapı ve alt sayfası, ikonlu kategori çipleri; kategori seçiliyken haritada yalnız o
// kategorinin önerileri (liste sayısı = nokta + pin). Google'a istek yok (`haritadan` verilmez, supabase boş).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { bolgeSeciciSatirlari, v40AramaMetni, v40BolgeAdi, v40CipSirasi } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { sigdir?: { noktalar: { lat: number; lng: number }[] }; pinler?: { id: string }[] };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
// Merkez'de 6 (p1–p3 yemek, p4–p6 doğa), Mudurnu'da 6 (p7–p12 doğa): iki bölge.
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `M${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez', i < 3 ? 'yemek' : 'doga')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mu${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu', 'doga')),
];

function Ekran({ listede = () => false }: { listede?: (id: string) => boolean }) {
  const [kategori, setKategori] = useState<IlSekmesi>(null);
  return (
    <HaritaListe
      yerler={YERLER}
      kategoriler={['doga', 'yemek']}
      ipucuAnahtari="test1285ust"
      kategori={kategori}
      onKategori={setKategori}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
      listede={listede}
      onDegistir={() => undefined}
      onAc={() => undefined}
      ust={(u: V40UstAlan): ReactNode => {
        return (
          <View>
            <Text testID="arama-ipucu">{u.aramaMetni}</Text>
            {u.bolgeHapi}
            {u.cipler}
          </View>
        );
      }}
    />
  );
}

const hapMetni = () => within(screen.getByTestId('v40-bolge-hapi')).getByText(/./).props.children as string;
const oneriPinleri = () => (mockHarita.son.pinler ?? []).filter((p) => p.id.startsWith('o:')).map((p) => p.id);

describe('#1285 KK8d bulunmaEkli', () => {
  it('ünlü uyumu, sertleşme (de/da/te/ta) ve kesme işareti', () => {
    expect(bulunmaEkli('Bolu Merkez')).toBe("Bolu Merkez'de");
    expect(bulunmaEkli('Abant')).toBe("Abant'ta");
    expect(bulunmaEkli('Bolu')).toBe("Bolu'da");
    expect(bulunmaEkli('Göynük')).toBe("Göynük'te");
    expect(bulunmaEkli('Mudurnu')).toBe("Mudurnu'da");
    expect(bulunmaEkli('Yedigöller')).toBe("Yedigöller'de");
    expect(v40AramaMetni('Bolu Merkez')).toBe("Bolu Merkez'de ara");
    expect(v40AramaMetni('Abant')).toBe("Abant'ta ara");
    // Harfle bitmeyen ad: eksiz.
    expect(v40AramaMetni('Bölge 2')).toBe('Bölge 2 ara');
  });
});

describe('#1285 KK8b bölge seçici satırları', () => {
  it('ilk satır "Tüm {il}" (N öneri · N bölge); bölgeler çoktan aza; listede olanlar "· 2 yer listende" (#1410 KK1)', () => {
    const haplar = [
      { id: 'tum', sayi: 43, noktalar: [] },
      { id: 'a', sayi: 7, noktalar: [] },
      { id: 'b', sayi: 18, noktalar: [] },
      { id: 'c', sayi: 6, noktalar: [] },
    ];
    const bolgeler = [
      { id: 'a', ad: 'Abant', yerler: ['x1'] },
      { id: 'b', ad: 'Bolu Merkez', yerler: ['y1', 'y2', 'y3'] },
      { id: 'c', ad: 'Mudurnu', yerler: ['z1'] },
    ];
    const r = bolgeSeciciSatirlari({ haplar, bolgeler, ilAdi: 'Bolu', listede: (id) => id === 'y1' || id === 'y2' });
    expect(r.tum).toMatchObject({ id: 'tum', ad: 'Tüm Bolu', alt: '43 öneri · 3 bölge' });
    expect(r.bolgeler.map((b) => [b.ad, b.alt])).toEqual([
      ['Bolu Merkez', '18 öneri · 2 yer listende'],
      ['Abant', '7 öneri'],
      ['Mudurnu', '6 öneri'],
    ]);
  });

  it('not nHarita40b: merkez bölge "{il} Merkez", diğerleri yalnız adıyla', () => {
    const r = bolgeSeciciSatirlari({
      haplar: [{ id: 'tum', sayi: 9, noktalar: [] }, { id: 'm', sayi: 5, noktalar: [] }, { id: 'a', sayi: 4, noktalar: [] }],
      bolgeler: [{ id: 'm', ad: 'Merkez', yerler: [] }, { id: 'a', ad: 'Abant', yerler: [] }],
      ilAdi: 'Bolu',
      listede: () => false,
    });
    expect(r.bolgeler.map((b) => b.ad)).toEqual(['Bolu Merkez', 'Abant']);
    expect(v40BolgeAdi('Merkez', 'Bolu')).toBe('Bolu Merkez');
    expect(v40BolgeAdi('Abant', 'Bolu')).toBe('Abant');
  });

  it('KK8 çip sırası kanvastaki gibi (Yemek, Kahve, Tarih, Doğa, Çarşı), yalnız dolu kategoriler', () => {
    expect(v40CipSirasi(['doga', 'yemek', 'tarih', 'carsi', 'tatli_kahve'])).toEqual(['yemek', 'tatli_kahve', 'tarih', 'doga', 'carsi']);
    // Ürün kararı 3: çipi olmayan kategori (Manzara) çip olmaz; yalnız "Hepsi"de görünür.
    expect(v40CipSirasi(['doga', 'manzara', 'yemek'])).toEqual(['yemek', 'doga']);
  });
});

describe('#1285 KK8 · KK8a · KK8c HaritaListe üst alanı', () => {
  it('bölge hapları yok; hap "Tüm Bolu", arama "Bolu\'da ara"; sayfada kategori sekmesi yok, çipler üstte', () => {
    render(<Ekran />);
    expect(screen.queryByTestId('bolge-tum')).toBeNull();
    expect(hapMetni()).toBe('Tüm Bolu');
    expect(screen.getByTestId('arama-ipucu').props.children).toBe("Bolu'da ara");
    expect(screen.getByTestId('v40-cip-hepsi').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('v40-cip-yemek')).toBeTruthy();
    expect(screen.getByTestId('v40-cip-doga')).toBeTruthy();
  });

  it('KK8a: hapa dokununca seçici açılır, hap açık; KK8b satırlar; KK8c bölge seçince kapanır, hap + arama + kadraj bölgeye', () => {
    render(<Ekran listede={(id) => id === 'p1'} />);
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(screen.getByTestId('v40-bolge-hapi').props.accessibilityState).toEqual({ expanded: true });
    expect(screen.getByText(t('kesfet.v40.bolgeSec'))).toBeTruthy();
    const satirlar = screen.getAllByTestId(/^v40-secici-(tum|[^pk].*)$/).filter((n) => n.props.accessibilityRole === 'button');
    // "Tüm Bolu" ilk; çoktan aza: Mudurnu (6) Merkez'den (5: p1 listede) önce.
    expect(satirlar.map((n) => n.props.accessibilityLabel)).toEqual(['Tüm Bolu, 11 öneri, 2 bölge', 'Mudurnu, 6 öneri', 'Bolu Merkez, 5 öneri, 1 yer listende']);
    // #1416 KK2: ekran okuyucu etiketinde "·" yerine virgül; görünen metin aynı ("·" ile).
    expect(screen.getByText('5 öneri · 1 yer listende')).toBeTruthy();
    expect(screen.getByText('11 öneri · 2 bölge')).toBeTruthy();
    // Seçili satır (Tüm Bolu) tikli.
    expect(within(screen.getByTestId('v40-secici-tum')).getByTestId('v40-secici-tik')).toBeTruthy();

    fireEvent.press(screen.getByText('Mudurnu'));
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(hapMetni()).toBe('Mudurnu');
    expect(screen.getByTestId('arama-ipucu').props.children).toBe("Mudurnu'da ara");
    expect(mockHarita.son.sigdir?.noktalar).toHaveLength(6);

    // "Tüm Bolu" uzak görünüme döner.
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId('v40-secici-tum'));
    expect(hapMetni()).toBe('Tüm Bolu');
    expect(mockHarita.son.sigdir?.noktalar.some((n) => n.lat > 40.7)).toBe(true);
  });

  it('KK8c: ✕ ve perdeye dokunma kapatır, seçim değişmez', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    // Perde ekran okuyucuda gizli (sayfa `accessibilityViewIsModal`); dokunuşla kapanır.
    fireEvent.press(screen.getByTestId('v40-secici-perde', { includeHiddenElements: true }));
    expect(screen.queryByTestId('v40-bolge-secici')).toBeNull();
    expect(hapMetni()).toBe('Tüm Bolu');
    expect(screen.getByTestId('v40-bolge-hapi').props.accessibilityState).toEqual({ expanded: false });
  });
});

describe('#1285 KK8c merkez bölge', () => {
  it('Merkez seçilince hap "Bolu Merkez", arama "Bolu Merkez\'de ara"', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByText('Bolu Merkez'));
    expect(hapMetni()).toBe('Bolu Merkez');
    expect(screen.getByTestId('arama-ipucu').props.children).toBe("Bolu Merkez'de ara");
  });
});

describe('#1285 KK9 kategori seçiliyken', () => {
  it('yalnız o kategorinin önerileri haritada; liste sayısı = nokta + pin (KK3 sayımı süzgeçle de tutar)', () => {
    render(<Ekran />);
    expect(oneriPinleri()).toHaveLength(12);
    fireEvent.press(screen.getByTestId('v40-cip-yemek'));
    expect(screen.getByTestId('v40-cip-yemek').props.accessibilityState).toEqual({ selected: true });
    expect(oneriPinleri().sort()).toEqual(['o:p1', 'o:p2', 'o:p3']);
    // Başlık kanvas `Harita_v40_Kategori`'deki gibi "Yemek · 3 öneri" (`sayfaBasligiV40_1285`).
    expect(screen.getAllByText('Yemek · 3 öneri', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    // Doğa + Mudurnu: haritada yalnız Doğa önerileri (Yemek gizli); liste Mudurnu'nun 6 Doğa önerisi (kadraj bölgede).
    fireEvent.press(screen.getByTestId('v40-cip-doga'));
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByText('Mudurnu'));
    expect(oneriPinleri().sort()).toEqual(['o:p10', 'o:p11', 'o:p12', 'o:p4', 'o:p5', 'o:p6', 'o:p7', 'o:p8', 'o:p9']);
    expect(screen.getAllByText('Doğa · 6 öneri', { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });
});
