// #680 KK4: BO'daki telefon önizlemesinin plan sayfası, #408'deki yeni durak satırlarını eski başlık ("Eskişehir · 2 gün",
// "Sayfa 2 / 2 …") ve eski siyah "Seyahatime al" çubuğuyla karıştırmaz; yalnız uygulamanın durak listesini gösterir.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { GeziOnizleme } from '@/components/yonetim/gezi/GeziOnizleme';
import type { GeziDetay } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/icerik/geziRota', () => ({ ...jest.requireActual<object>('@/features/icerik/geziRota'), useGeziRotasi: () => ({ rotalar: new Map() }) }));

const durak = (id: string, gun: string, sira: number, ad: string) => ({ id, gezi_gun_id: gun, sira, place_id: null, ad, kategori: 'museum', sure_dk: 60, lat: 39.7, lng: 30.5 });
const GEZI = {
  id: 'g1',
  slug: 'deneme',
  baslik: 'Deneme gezisi',
  gun_sayisi: 2,
  mekan_sayisi: 3,
  created_at: '2026-11-01T10:00:00Z',
  yazi_md: '',
  gezi_gunleri: [
    { id: 'd1', gezi_id: 'g1', sira: 1, baslik: 'Odunpazarı', gezi_duraklari: [durak('a', 'd1', 1, 'Kurşunlu Camii'), durak('b', 'd1', 2, 'Cam Müzesi')] },
    { id: 'd2', gezi_id: 'g1', sira: 2, baslik: 'Sazova', gezi_duraklari: [durak('c', 'd2', 1, 'Sazova Parkı')] },
  ],
} as unknown as GeziDetay;

describe('#680 KK4 BO gezi önizlemesi, plan sayfası', () => {
  it('yalnız durak listesi: gün başlıkları ve duraklar var; eski başlık ve alt çubuk yok', () => {
    render(<GeziOnizleme gezi={GEZI} sehirAdi="Eskişehir" sayfa={1} />);
    expect(screen.getByText('1. gün · Odunpazarı')).toBeTruthy();
    expect(screen.getByText('2. gün · Sazova')).toBeTruthy();
    expect(screen.getByText('Kurşunlu Camii')).toBeTruthy();
    expect(screen.getByText('Sazova Parkı')).toBeTruthy();
    expect(screen.queryByText('Seyahatime al')).toBeNull();
    expect(screen.queryByText(/^Eskişehir · /)).toBeNull();
    expect(screen.queryByText(/^Sayfa 2 \/ 2/)).toBeNull();
  });
});
