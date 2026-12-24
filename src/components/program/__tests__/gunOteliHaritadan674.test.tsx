// #674 KK8: gün oteli sayfasının "Haritadan seç"i Plan'dan ayrı bir sayfaya gider; gitmeden önce çağırana haber verir (Plan
// gün detayı ya da gün düzenleme görünümü dönüşte açık kalsın diye `yerEkleyeGidildi`).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { GunOteliSayfasi } from '@/components/program/GunOteliSayfasi';
import { t } from '@/i18n';
import type { Gun, Seyahat } from '@/lib/tipler';

const mockSira: string[] = [];
jest.mock('expo-router', () => ({
  router: { push: () => mockSira.push('push') },
  useFocusEffect: () => undefined,
}));
jest.mock('@/components/ui/HareketliModal', () => ({ HareketliModal: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ui/sayfaCekme', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  return { CekilenSayfa: ({ children }: { children: ReactNode }) => children, SayfaKaydirici: RN.ScrollView, modalKokuStili: {} };
});
jest.mock('@/features/yerler/api', () => ({
  useOtelOnerileri: () => ({ data: [], isFetching: false, isPlaceholderData: false }),
  hafifYerler: async () => [],
  linkCoz: async () => null,
  linkGibiMi: () => false,
  yeniOturumJetonu: () => 'oturum',
  placesHatasi: (_: unknown, yedek: string) => yedek,
}));

const seyahat = { id: 's1', start_date: null, end_date: null, city_lat: 39.77, city_lng: 30.52 } as unknown as Seyahat;
const gun = { id: 'g1', trip_id: 's1', index: 1, date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null } as Gun;

describe('Gün oteli › Haritadan seç (#674 KK8)', () => {
  it('ayrı sayfaya gitmeden önce onSayfadanCikis çağrılır', () => {
    const onSayfadanCikis = jest.fn(() => mockSira.push('haber'));
    const { getByText } = render(
      <GunOteliSayfasi seyahat={seyahat} gun={gun} gunler={[gun]} konaklamalar={[]} referans={null} onKapat={() => undefined} onSayfadanCikis={onSayfadanCikis} onKaydet={async () => undefined} />,
    );
    fireEvent.press(getByText(t('gunOteli.haritadan')));
    expect(onSayfadanCikis).toHaveBeenCalledTimes(1);
    expect(mockSira).toEqual(['haber', 'push']);
  });
});
