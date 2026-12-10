// #1324 KK3 (#1316'da gelen yolların testi): "Hareketi azalt" açıkken bölge seçicinin ekran perdesi ile sekme çubuğu perdesi aynı
// süreyle solar — 150 ms açılış, 200 ms kapanış (`SolanPerde`). Sekme düzeni expo-router olmadan kurulur (`SekmePerdesiSaglayici`
// + `SeyahatMenusu`): expo-router'ın test kütüphanesi Reanimated taklidini kendisininkiyle değiştirir. Google'a istek yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Text, View, type ColorValue } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { SekmePerdesiSaglayici } from '@/components/ui/sekmePerdesi';
import { SeyahatMenusu } from '@/components/ui/SeyahatMenusu';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { SURE } from '@/ui/hareket';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), useHareketiAzalt: () => true, hareketiAzaltMi: () => true }));
// Her `withTiming` çağrısı: hedef, süre ve çağıran dosya (yığından). Perdenin iki örneği (ekran, sekme çubuğu) `sekmePerdesi.tsx`'te.
const mockCagrilar: { hedef: number; sure?: number; yigin: string }[] = [];
jest.mock('react-native-reanimated', () => {
  const gercek = jest.requireActual<Record<string, unknown>>('react-native-reanimated/mock');
  return {
    ...gercek,
    withTiming: (hedef: number, ayar?: { duration?: number }, cb?: (bitti: boolean) => void) => {
      mockCagrilar.push({ hedef, sure: ayar?.duration, yigin: new Error().stack ?? '' });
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
      ipucuAnahtari="test1324hareket"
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

/** Sekme düzeninin perde bağı (`(sekmeler)/_layout.tsx` ile aynı): ekran perdeyi bildirir, çubuk aynı perdeyi çizer. */
function SekmeDuzeni() {
  const [perde, setPerde] = useState<ColorValue | null>(null);
  return (
    <SekmePerdesiSaglayici value={setPerde}>
      <Ekran />
      <SeyahatMenusu aktif="kesfet" onSec={() => undefined} perde={perde} />
    </SekmePerdesiSaglayici>
  );
}

const perdeCagrilari = () => mockCagrilar.splice(0).filter((c) => c.yigin.includes('sekmePerdesi'));
const gizli = { includeHiddenElements: true };

describe('#1324 KK3 hareketi azaltta perdeler aynı süreyle solar', () => {
  afterEach(() => {
    mockCagrilar.length = 0;
  });

  it('ekran perdesi ve sekme çubuğu perdesi: açılış 150 ms, kapanış 200 ms (ikisi de)', () => {
    render(<SekmeDuzeni />);
    mockCagrilar.length = 0;
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    expect(screen.getByTestId('v40-secici-ekran-perdesi', gizli)).toBeTruthy();
    expect(screen.getByTestId('sekme-perdesi', gizli)).toBeTruthy();
    const acilis = perdeCagrilari();
    expect(acilis).toHaveLength(2);
    for (const c of acilis) expect(c).toMatchObject({ hedef: 1, sure: SURE.azalt });
    expect(SURE.azalt).toBe(150);

    fireEvent.press(screen.getByTestId('v40-secici-kapat'));
    const kapanis = perdeCagrilari();
    // İki perde de kapanış solmasını başlatır (etki taklitte yeniden çalışabilir; her çağrı aynı süre).
    expect(kapanis.length).toBeGreaterThanOrEqual(2);
    for (const c of kapanis) expect(c).toMatchObject({ hedef: 0, sure: SURE.kapanis });
    expect(SURE.kapanis).toBe(200);
    // Solma bitince ikisi de kalkar.
    expect(screen.queryByTestId('v40-secici-ekran-perdesi', gizli)).toBeNull();
    expect(screen.queryByTestId('sekme-perdesi', gizli)).toBeNull();
  });
});
