// #1100 (#1051 takibi): seçili bölgenin son önerisi eklenince hap "{Bölge} · 0" olarak seçili kalır; liste başlığı ve harita
// kadrajı değişmez (KK1). Başka hapa geçince 0'lı bölge hapı gizlenir (KK2; seçili olmayan 0'lı hap #1051 KK1 ile gizli). Aynı yer
// geri alınınca hap "· 1" olur, seçim ve kadraj değişmez (KK3). Google'a istek yok (KK5: `haritadan` verilmez, supabase boş).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { sigdir?: { noktalar: { lat: number; lng: number }[] } };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa' }) as HaritaListeYeri;
// Merkez'de 6 (p1–p6), Mudurnu'da 6 (p7–p12) yer: iki bölge.
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
];
const MUDURNU = ['p7', 'p8', 'p9', 'p10', 'p11', 'p12'];

function kur(ekli: readonly string[], oturum?: number) {
  return (
    <HaritaListe
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1100"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
      listede={(id) => ekli.includes(id)}
      onDegistir={() => undefined}
      onAc={() => undefined}
      oturum={oturum}
    />
  );
}

const hap = (n: number) => t('kesfet.v24.bolge', { ad: 'Mudurnu', n });
const baslik = (n: number) => t('kesfet.v37.baslik', { yer: "Mudurnu'da", n });
const baslikVar = (n: number) => expect(screen.getAllByText(baslik(n), { includeHiddenElements: true }).length).toBeGreaterThan(0);
const seciliMi = (metin: string) => {
  type Dugum = { props: { accessibilityState?: { selected?: boolean } }; parent: Dugum | null };
  let d: Dugum | null = screen.getByText(metin) as unknown as Dugum;
  while (d && d.props.accessibilityState === undefined) d = d.parent;
  return d?.props.accessibilityState?.selected;
};

describe('#1100 seçili bölge hapı 0\'da kalır', () => {
  it('KK1 · KK3: seçili bölgede son yer eklenince hap seçili ve "· 0", başlık ve kadraj aynı; geri alınca "· 1", seçim ve kadraj aynı', () => {
    const r = render(kur([]));
    fireEvent.press(screen.getByText(hap(6)));
    baslikVar(6);
    r.rerender(kur(MUDURNU.slice(0, 5)));
    expect(seciliMi(hap(1))).toBe(true);
    const kadraj = mockHarita.son.sigdir;
    expect(kadraj?.noktalar.length).toBe(6);

    // KK1: son yer (p12) eklendi → "Mudurnu · 0" seçili kalır; seçim "Tüm Bolu"ya geçmez, başlık bölgede, kadraj aynı nesne.
    r.rerender(kur(MUDURNU));
    expect(seciliMi(hap(0))).toBe(true);
    expect(seciliMi(t('kesfet.v24.tumIl', { il: 'Bolu', n: 6 }))).toBe(false);
    baslikVar(0);
    expect(screen.queryAllByText(t('kesfet.v37.baslik', { yer: "Bolu'da", n: 6 }), { includeHiddenElements: true })).toHaveLength(0);
    expect(mockHarita.son.sigdir).toBe(kadraj);

    // KK3: aynı yer geri alındı → "Mudurnu · 1", seçim ve kadraj değişmez.
    r.rerender(kur(MUDURNU.slice(0, 5)));
    expect(seciliMi(hap(1))).toBe(true);
    baslikVar(1);
    expect(mockHarita.son.sigdir).toBe(kadraj);
  });

  it('KK2: başka hapa geçince 0\'lı bölge hapı gizlenir; geri alınınca seçilmemiş olarak "· 1" ile döner', () => {
    const r = render(kur([]));
    fireEvent.press(screen.getByText(hap(6)));
    r.rerender(kur(MUDURNU));
    expect(seciliMi(hap(0))).toBe(true);
    fireEvent.press(screen.getByText(t('kesfet.v24.bolge', { ad: t('kesfet.v24.merkez'), n: 6 })));
    expect(screen.queryByText(/^Mudurnu · /)).toBeNull();
    // "Tüm Bolu"ya geçince de 0'lı hap yok.
    fireEvent.press(screen.getByText(t('kesfet.v24.tumIl', { il: 'Bolu', n: 6 })));
    expect(screen.queryByText(/^Mudurnu · /)).toBeNull();
    // Geri al: hap "· 1" ile döner ama seçim "Tüm Bolu"da kalır (#1051'deki kendiliğinden bölgeye dönüş yok).
    r.rerender(kur(MUDURNU.slice(0, 5)));
    expect(seciliMi(hap(1))).toBe(false);
    expect(seciliMi(t('kesfet.v24.tumIl', { il: 'Bolu', n: 7 }))).toBe(true);
  });

  it('inceleme: "Mudurnu · 0" seçiliyken ekrandan çıkıp dönünce (oturum) seçim "Tüm Bolu" olur, kamera bütün yerlere sığar; sonra geri alınca bölgeye dönülmez', () => {
    const r = render(kur([]));
    fireEvent.press(screen.getByText(hap(6)));
    r.rerender(kur(MUDURNU));
    expect(seciliMi(hap(0))).toBe(true);
    const bolgeKadraji = mockHarita.son.sigdir;
    // Dönüş: eklenen yerler önerilerden düşer, hap gizlenir; başlık ve kadraj birlikte "Tüm Bolu"ya geçer.
    r.rerender(kur(MUDURNU, 1));
    expect(screen.queryByText(/^Mudurnu · /)).toBeNull();
    expect(seciliMi(t('kesfet.v24.tumIl', { il: 'Bolu', n: 6 }))).toBe(true);
    expect(screen.getAllByText(t('kesfet.v37.baslik', { yer: "Bolu'da", n: 6 }), { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(mockHarita.son.sigdir).not.toBe(bolgeKadraji);
    expect(mockHarita.son.sigdir?.noktalar.length).toBe(6);
    // Başka yerden bir Mudurnu yeri listeden çıkarıldı: hap "· 1" ile döner ama seçilmez.
    r.rerender(kur(MUDURNU.slice(0, 5), 1));
    expect(seciliMi(hap(1))).toBe(false);
    expect(seciliMi(t('kesfet.v24.tumIl', { il: 'Bolu', n: 7 }))).toBe(true);
  });
});
