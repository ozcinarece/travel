// #1437: Plan'da pine dokununca açılan panelin başlığı, listede ve haritada görünen adla (bizim içerikteki ad) aynı.
// İçerikte ad yoksa Google adı; boş ya da yalnız boşluk içerik adı Google adına düşer.
import { describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import type { TamYer } from '@/features/yerler/api';

import { MekanPaneli } from '../MekanPaneli';

let mockYer: Partial<TamYer> = {};

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: jest.fn(), hataBildir: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/icerik/Kalp', () => ({ Kalp: () => null }));
jest.mock('@/features/icerik/sorgular', () => ({ useYerRehberi: () => ({ data: null, isPending: false, isError: false }) }));
jest.mock('@/features/yerler/api', () => {
  const bos = { data: undefined, isPending: true, isError: false, isFetching: false, error: null, refetch: () => undefined };
  return {
    placesHatasi: () => null,
    usePlaceFoto: () => bos,
    useTamYer: () => ({ ...bos, isPending: false, data: mockYer }),
    useYorumlar: () => bos,
    YorumSiniri: class extends Error {},
  };
});

function yer(ek: Partial<TamYer>): Partial<TamYer> {
  return {
    place_id: 'p1', ad: 'Kale', lat: 0, lng: 0, primary_type: 'museum', puan: 4.5, puan_sayisi: 10, acik: null, kapanis: null,
    acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null, ...ek,
  };
}

function ciz(y: Partial<TamYer>, icerikAdi?: string | null) {
  mockYer = y;
  const r = render(
    <MekanPaneli
      placeId="p1"
      icerikAdi={icerikAdi}
      dakika={60}
      onSure={() => undefined}
      baglam="program"
      icinde
      onCta={() => undefined}
      onYolTarifi={() => undefined}
      onKapat={() => undefined}
    />,
  );
  const kok = r.UNSAFE_root.findAll((n) => typeof (n.props as { onLayout?: unknown }).onLayout === 'function')[0];
  act(() => {
    (kok.props as { onLayout: (e: unknown) => void }).onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } });
  });
  return r;
}

function basliklar(r: ReturnType<typeof render>): string[] {
  return r.UNSAFE_root.findAll((n) => (n.props as { accessibilityRole?: string }).accessibilityRole === 'header' && typeof n.type === 'string')
    .map((n) => [n.props.children].flat().join(''));
}

describe('#1437 MekanPaneli başlığı', () => {
  it('içerik adı varsa başlık onu yazar, Google adını değil', () => {
    const b = basliklar(ciz(yer({ ad: 'Google Adı' }), 'Listedeki Ad'));
    expect(b).toContain('Listedeki Ad');
    expect(b).not.toContain('Google Adı');
  });

  it('içerik adı yoksa ya da boşsa Google adı', () => {
    expect(basliklar(ciz(yer({ ad: 'Google Adı' }), null))).toContain('Google Adı');
    expect(basliklar(ciz(yer({ ad: 'Google Adı' }), '  '))).toContain('Google Adı');
  });
});
