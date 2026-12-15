// #383 KK4 (tek söz): Grup › Son değişiklikler'de kimi boş kayıt (silinmiş hesap, `changes.user_id` null) "Ayrılan üye" okunur,
// düz "?" değil. Kancalar sahte; yalnız pencerenin metni denenir.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Degisiklik, Mekan, Seyahat, Uye } from '@/lib/tipler';

import { GrupPenceresi } from '../GrupPenceresi';

let mockDegisiklikler: Degisiklik[] = [];
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('@/components/ui/AltPencere', () => ({ AltPencere: ({ children }: { children: ReactNode }) => children }));
jest.mock('../ProfilOnayi', () => ({ ProfilOnayi: () => null }));
jest.mock('@/features/program/sorgular', () => ({ useDegisiklikler: () => ({ data: mockDegisiklikler, isPending: false }) }));
jest.mock('@/features/gunler/sorgular', () => ({ useDuraklar: () => ({ data: [] }), useGunler: () => ({ data: [] }) }));
jest.mock('@/features/harcama/sorgular', () => ({ useHarcamalar: () => ({ data: [] }) }));
jest.mock('@/features/listem/sorgular', () => ({ useDegisikligiGeriAl: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/program/useProgram', () => ({ useSimdi: () => new Date('2026-11-29T12:00:00Z') }));
jest.mock('@/features/seyahatler/sorgular', () => ({ useSeyahatSil: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/davet/sorgular', () => ({ useSeyahattenAyril: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/features/davet/paylas', () => ({ useDavetPaylas: () => ({ paylas: jest.fn(), onayAcik: false }) }));
jest.mock('@/features/yerler/api', () => ({ useHafifYerler: () => ({ data: {} }) }));

const seyahat = { id: 't1', name: 'Eskişehir Gezisi', city_label: 'Eskişehir' } as unknown as Seyahat;
const uyeler = [
  { trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z', photo_url: null },
  { trip_id: 't1', user_id: 'ayse', guest: false, display_name: 'Ayşe', role: 'member', joined_at: '2026-10-02T00:00:00Z', photo_url: null },
] as unknown as Uye[];
const satir = (id: number, user_id: string | null, at: string): Degisiklik =>
  ({ id, user_id, entity: 'days', entity_id: `g${id}`, field: null, old: null, new: { id: `g${id}` }, at }) as unknown as Degisiklik;

describe('#383 Grup › Son değişiklikler: silinen kişi', () => {
  it('kimi boş kayıt "Ayrılan üye" okunur; üyenin adı değişmez; "?" görünmez', () => {
    mockDegisiklikler = [satir(2, null, '2026-11-29T11:00:00Z'), satir(1, 'ayse', '2026-11-29T10:00:00Z')];
    const { getByText, getAllByText, queryByText } = render(<GrupPenceresi acik onKapat={() => undefined} seyahat={seyahat} uyeler={uyeler} mekanlar={[] as Mekan[]} />);
    expect(getByText('Ayrılan üye')).toBeTruthy();
    // Üye listesi + kendi kaydı.
    expect(getAllByText('Ayşe')).toHaveLength(2);
    expect(queryByText('?')).toBeNull();
    expect(queryByText('Biri')).toBeNull();
  });

  it('gruptan ayrılmış kişinin (user_id dolu, üye listesinde yok) kaydı da "Ayrılan üye" okunur', () => {
    mockDegisiklikler = [satir(3, 'mert', '2026-11-29T11:30:00Z')];
    const { getByText, queryByText } = render(<GrupPenceresi acik onKapat={() => undefined} seyahat={seyahat} uyeler={uyeler} mekanlar={[] as Mekan[]} />);
    expect(getByText('Ayrılan üye')).toBeTruthy();
    expect(queryByText('?')).toBeNull();
  });
});
