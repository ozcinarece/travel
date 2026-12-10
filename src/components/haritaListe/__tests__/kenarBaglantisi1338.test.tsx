// #1338 KK2: `HaritaListe` ekranın kenarını (`v40Ekrani`: görünen alan + kabın eni) yerleşime veriyor (#1323). Uçtan uca: harita
// bölgesini bildirince sağ kenara yakın öneri pininin adı sola döner; aynı zoomda kaydırıp pini ortaya alınca (kaydırma sonu)
// yerleşim yeniden hesaplanır, ad yine sağda. Ölçek iki bölgede aynı: fark yalnız kenardan. Yer adları ve konumlar uydurmadır
// (Google verisi değil); Google'a istek yok (`haritadan` verilmez, supabase boş).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { bolgeHesapla, daireAdGenisligi, V40 } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini } from '@/components/harita/tipler';
import { ayrismaOlcegi } from '@/features/yerler/haritaV39';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { pinler?: HaritaPini[]; onBolgeDegisti?: (b: HaritaBolgesi) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const EN = 390;
const LAT = 40.73;
const LNG_DELTA = 0.02;
/** Ekranın ölçeği (px / boylam derecesi). */
const PX = EN / LNG_DELTA;
const AD = 'Sünnet Göleti';
const yer = (no: number, ad: string, lng: number): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat: LAT, lng, ilce: 'Merkez', kategori: 'doga', kategoriAdi: 'doga' }) as HaritaListeYeri;
// Kenara yakın yer (p1) ve ondan ~0,05° batıda, kadrajın dışında kalacak bir komşu (iki yer: liste boş değil).
const KENAR_LNG = 31.6;
const YERLER = [yer(1, AD, KENAR_LNG), yer(2, 'Yer İki', KENAR_LNG - 0.05)];

function Ekran() {
  return (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={['doga']}
      ipucuAnahtari="test1338"
      kategori={null}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: LAT, lng: KENAR_LNG }}
      ilkMerkez={{ lat: LAT, lng: KENAR_LNG }}
      ilkZoom={14}
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      ust={(u: V40UstAlan): ReactNode => (
        <View>
          <Text>{u.aramaMetni}</Text>
          {u.bolgeHapi}
          {u.cipler}
        </View>
      )}
    />
  );
}

/** Görünen alan: doğu kenarı ile pin arasında `sagPx` piksel kalacak biçimde (zoom aynı). */
const bolge = (sagPx: number) => {
  const dogu = KENAR_LNG + sagPx / PX;
  return bolgeHesapla({ lat: LAT, lng: dogu - LNG_DELTA / 2 }, 0.015, LNG_DELTA, Math.log2((PX * 360) / 256));
};
const kenardaki = () => (mockHarita.son.pinler ?? []).find((p) => p.id === 'o:p1');

describe('#1338 KK2 HaritaListe → v40Yerlesim ekran kenarı', () => {
  it('sağ kenara yakın öneri pininin adı sola döner; kaydırıp ortaya alınca yine sağda', () => {
    render(<Ekran />);
    fireEvent(screen.getByTestId('kap'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: EN, height: 844 } } });
    // Ad sağa sığmaz: dairenin sağında ad + boşluk kadar yer yok (dairenin kendisi ekranda).
    const adEni = V40.pin / 2 + V40.adBosluk + daireAdGenisligi(AD);
    const sagPx = 40;
    expect(sagPx).toBeLessThan(adEni);
    const kenar = bolge(sagPx);
    const orta = bolge(EN / 2);
    // İki bölgenin yerleşim ölçeği aynı: sonuç farkı yalnız ekranın kenarından gelir.
    expect(ayrismaOlcegi(kenar, EN)).toBe(ayrismaOlcegi(orta, EN));

    act(() => mockHarita.son.onBolgeDegisti?.(kenar));
    expect(kenardaki()).toMatchObject({ ad: AD, v40Bicim: 'pin', adSolda: true });

    // Kaydırma sonu: pin ortada, ad sağda (kenar yeniden hesaplandı).
    act(() => mockHarita.son.onBolgeDegisti?.(orta));
    expect(kenardaki()).toMatchObject({ ad: AD, v40Bicim: 'pin' });
    expect(kenardaki()?.adSolda).toBeFalsy();

    // Geri kenara: yine solda.
    act(() => mockHarita.son.onBolgeDegisti?.(kenar));
    expect(kenardaki()?.adSolda).toBe(true);
  });
});
