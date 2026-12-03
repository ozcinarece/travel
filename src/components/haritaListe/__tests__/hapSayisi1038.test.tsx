// #1038 KK2 · KK3: bölge hapının sayısı, o hap seçiliyken listedeki öneri sayısıyla aynı ("Tüm Bolu · N" ↔ "Bolu'da N öneri").
// Eklenen yer düşünce ikisi birlikte azalır; konumsuz yer pin olmasa da sayılır. Sihirbaz ve Yer ekle aynı `HaritaListe`'yi
// (tek hesap: `oneriSayisi`) kullanır.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const yer = (no: number, ad: string, lat: number | null, lng: number | null, ilce: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa' }) as HaritaListeYeri;
// Merkez'de 6, Mudurnu'da 6 konumlu yer (iki bölge) + 1 konumsuz yer (pin yok, listede var).
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez ${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu ${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu')),
  yer(13, 'Konumsuz', null, null, 'Merkez'),
];

function kur(listede: (id: string) => boolean) {
  return (
    <HaritaListe
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1038"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
      listede={listede}
      onDegistir={() => undefined}
      onAc={() => undefined}
    />
  );
}

describe('#1038 hap sayısı = listedeki öneri sayısı', () => {
  it('KK2: "Tüm Bolu · 13" ↔ "Bolu\'da 13 öneri" (konumsuz yer de sayılır)', () => {
    render(kur(() => false));
    expect(screen.getByText(t('kesfet.v24.tumIl', { il: 'Bolu', n: 13 }))).toBeTruthy();
    expect(screen.getAllByText(t('kesfet.v37.baslik', { yer: "Bolu'da", n: 13 }), { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
  });

  it('KK2: yer eklenince hap ve liste birlikte azalır; bölge hapı seçiliyken de aynı sayı', () => {
    const r = render(kur(() => false));
    r.rerender(kur((id) => id === 'p1'));
    expect(screen.getByText(t('kesfet.v24.tumIl', { il: 'Bolu', n: 12 }))).toBeTruthy();
    expect(screen.getAllByText(t('kesfet.v37.baslik', { yer: "Bolu'da", n: 12 }), { includeHiddenElements: true }).length).toBeGreaterThan(0);
    // Merkez hapı: 6 yerden 1'i eklendi → "Merkez · 5" ↔ "Merkezde 5 öneri".
    const merkezHapi = screen.getByText(t('kesfet.v24.bolge', { ad: t('kesfet.v24.merkez'), n: 5 }));
    fireEvent.press(merkezHapi);
    expect(screen.getAllByText(t('kesfet.v37.baslikMerkez', { n: 5 }), { includeHiddenElements: true }).length).toBeGreaterThan(0);
    // Mudurnu hapı: eklenen yok → "Mudurnu · 6" ↔ "Mudurnu'da 6 öneri".
    fireEvent.press(screen.getByText(t('kesfet.v24.bolge', { ad: 'Mudurnu', n: 6 })));
    expect(screen.getAllByText(t('kesfet.v37.baslik', { yer: "Mudurnu'da", n: 6 }), { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });
});
