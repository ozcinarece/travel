// #1307 KK1 (kanvas `Harita_v40_BolgeSecici`: perde z7, üst alan z9): bölge seçici kapanırken Gece %32 perdesi 200 ms solar; bu
// sürede üst alan (arama, açık hap, çipler) perdenin üstünde kalır, solma bitince eski katmanına iner. Ayrı dosya: kapanış
// solmasının ortası `withTiming`'in bitiş geri çağrısı bekletilerek görülür (expo-router'ın test kütüphanesi Reanimated
// taklidini kendisininkiyle değiştirdiği için burada kullanılmaz). Google'a istek yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
// `bekletilsin` açıkken `withTiming`'in bitiş geri çağrısı bekletilir (perde ve Modal solmayı bitirmemiş sayılır).
const mockSolma: { bekletilsin: boolean; bekleyen: ((bitti: boolean) => void)[] } = { bekletilsin: false, bekleyen: [] };
jest.mock('react-native-reanimated', () => {
  const gercek = jest.requireActual<Record<string, unknown>>('react-native-reanimated/mock');
  return {
    ...gercek,
    useReducedMotion: () => false,
    withTiming: (hedef: number, ayar?: unknown, cb?: (bitti: boolean) => void) => {
      if (mockSolma.bekletilsin && cb) {
        mockSolma.bekleyen.push(cb);
        return hedef;
      }
      return (gercek.withTiming as (...a: unknown[]) => unknown)(hedef, ayar, cb);
    },
  };
});

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `M${i + 1}`, 40.735 + i * 0.001, 31.607, 'Merkez', 'yemek')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mu${i + 1}`, 40.47 + i * 0.001, 31.21, 'Mudurnu', 'doga')),
];

function Ekran() {
  const [kategori, setKategori] = useState<IlSekmesi>(null);
  return (
    <HaritaListe
      yerler={YERLER}
      kategoriler={['doga', 'yemek']}
      ipucuAnahtari="test1307katman"
      kategori={kategori}
      onKategori={setKategori}
      ilAdi="Bolu"
      otel={null}
      merkez={{ lat: 40.735, lng: 31.607 }}
      ilkMerkez={{ lat: 40.735, lng: 31.607 }}
      ilkZoom={9}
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

const zIndexOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style).zIndex as number;

describe('#1307 KK1 kapanış solmasında katman sırası', () => {
  afterEach(() => {
    mockSolma.bekletilsin = false;
    mockSolma.bekleyen = [];
  });

  it('perde solarken üst alan (arama, hap, çipler) perdenin üstünde kalır; solma bitince eski katmanına iner', () => {
    render(<Ekran />);
    const kapaliZ = zIndexOf('harita-ust-alan');
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(zIndexOf('harita-ust-alan')).toBeGreaterThan(zIndexOf('v40-secici-ekran-perdesi'));

    mockSolma.bekletilsin = true;
    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    // Kapanış sürüyor: perde hâlâ çizili ve üst alan onun üstünde.
    expect(mockSolma.bekleyen.length).toBeGreaterThan(0);
    expect(zIndexOf('harita-ust-alan')).toBeGreaterThan(zIndexOf('v40-secici-ekran-perdesi'));

    act(() => mockSolma.bekleyen.splice(0).forEach((cb) => cb(true)));
    expect(screen.queryByTestId('v40-secici-ekran-perdesi', { includeHiddenElements: true })).toBeNull();
    expect(zIndexOf('harita-ust-alan')).toBe(kapaliZ);
  });
});
