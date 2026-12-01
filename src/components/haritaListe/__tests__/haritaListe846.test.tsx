// #846 (#842 takip): Harita v24 küçükleri — HaritaListe tarafı. KK1 "Tüm {il}"e dönüş metninde ünlü uyumlu ek; KK3 "Yalnız
// listemdekiler" modunda bölge hapları gizli; KK4 son görünümden (`ilkBolge`) geri açılışta harita seçili "Tüm {il}" hapına
// sığar; KK5 elle gezinme eşiği haritanın görünen yüksekliğiyle ölçülür (#920 v33: kısa alt sayfanın üstündeki alan).
import { describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { HaritaListe, KISA_TAHMINI, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { HaritaBolgesi, HaritaSigdirma } from '@/components/harita/tipler';
import { etiketIlAdi } from '@/features/yerler/haritaV24';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { sigdir?: HaritaSigdirma; haritaYuksekligi?: number; onElle?: () => void; onBolgeDegisti?: (b: HaritaBolgesi) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string): HaritaListeYeri => ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'doga', kategoriAdi: 'Doğa' });
const YERLER = [yer(1, 'Gölcük', 40.66, 31.63, 'Merkez'), yer(2, 'Abant', 40.61, 31.28, 'Mudurnu')];

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  return render(
    <HaritaListe
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test846"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={11}
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      {...ek}
    />,
  );
}

describe('#846 Harita v24 küçükleri (HaritaListe)', () => {
  it('KK1: elle gezinmede boş alan metni "Tüm Bolu\'ya dön" (ünlü uyumu; "Bolu\'e" değil)', () => {
    kur();
    act(() => {
      mockHarita.son.onElle?.();
      // Yerlerin uzağında bir görünüm: alanda yer yok.
      mockHarita.son.onBolgeDegisti?.({ merkez: { lat: 41.5, lng: 33 }, latDelta: 0.05, lngDelta: 0.05, zoom: 13, yaricapM: 3000 });
    });
    expect(screen.getByText("Bu alanda yer yok. Haritayı kaydır ya da Tüm Bolu'ya dön.")).toBeTruthy();
    expect(screen.queryByText(/Bolu'e/)).toBeNull();
  });

  it('KK1: ek kurulamayan adda eksiz metin', () => {
    kur({ ilAdi: 'Bölge 7' });
    act(() => {
      mockHarita.son.onElle?.();
      mockHarita.son.onBolgeDegisti?.({ merkez: { lat: 41.5, lng: 33 }, latDelta: 0.05, lngDelta: 0.05, zoom: 13, yaricapM: 3000 });
    });
    expect(screen.getByText(t('kesfet.v24.bosAlanEksiz'))).toBeTruthy();
  });

  it('KK3: "Yalnız listemdekiler" modunda bölge hapları (öneri sayılarıyla) gösterilmez', () => {
    const { rerender } = kur();
    expect(screen.getByTestId('bolge-tum')).toBeTruthy();
    rerender(
      <HaritaListe
        yerler={YERLER}
        kategoriler={null}
        ipucuAnahtari="test846"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={null}
        merkez={{ lat: 40.735, lng: 31.607 }}
        ilkMerkez={{ lat: 40.735, lng: 31.607 }}
        ilkZoom={11}
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
        listendekiler={{ pinler: [], icerik: <Text>listem</Text> }}
      />,
    );
    expect(screen.queryByTestId('bolge-tum')).toBeNull();
    expect(screen.queryByText(/Tüm Bolu ·/)).toBeNull();
  });

  it('KK4: son görünümden (ilkBolge) geri açılışta "Tüm {il}" seçili ve harita bütün yerlere sığar', () => {
    kur({ ilkBolge: { merkez: { lat: 40.9, lng: 31.7 }, latDelta: 0.02, lngDelta: 0.02, zoom: 15, yaricapM: 1000 } });
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    expect(mockHarita.son.sigdir?.noktalar).toEqual([
      { lat: 40.66, lng: 31.63 },
      { lat: 40.61, lng: 31.28 },
    ]);
  });

  it('KK4: seçili yerle geri açılışta (#79 KK1) kamera korunur, hap "Bu alanda" seçili (sığdırma yok)', () => {
    kur({ ilkBolge: { merkez: { lat: 40.66, lng: 31.63 }, latDelta: 0.02, lngDelta: 0.02, zoom: 15, yaricapM: 1000 }, seciliPinId: 'o:p1' });
    expect(mockHarita.son.sigdir).toBeUndefined();
    expect(screen.getByTestId('bolge-alan')).toBeTruthy();
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: false });
  });

  it('KK5 (#920 v33): haritaya görünen yüksekliği verilir — kap eksi kısa alt sayfa; alt dolgu kısa sayfa kadar', () => {
    const r = kur({ testID: 'kap' });
    act(() => {
      r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
    });
    expect(mockHarita.son.haritaYuksekligi).toBe(760 - KISA_TAHMINI);
    expect((mockHarita.son as { altBosluk?: number }).altBosluk).toBe(KISA_TAHMINI);
  });
});

describe('#846 KK2: sihirbazda yedek il adı', () => {
  it('seyahat etiketinin virgülden önceki kısmı ("Bolu, Türkiye" → "Bolu")', () => {
    expect(etiketIlAdi('Bolu, Türkiye')).toBe('Bolu');
    expect(etiketIlAdi('Bolu')).toBe('Bolu');
    expect(etiketIlAdi(' , Türkiye')).toBeNull();
    expect(etiketIlAdi(null)).toBeNull();
  });
});
