// #700 inceleme: Şehir rehberi › Gezilecek yerler — il listesi alınamazsa sessizce rehbere dönülmez; metin ve "Tekrar dene"
// (uygulamadaki hata kalıbı); yükleme ve hata hallerinde üstte "Şehir rehberine dön". Liste gerçekten yoksa (boş) rehbere dönüş sürer.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import { t } from '@/i18n';

import GezilecekYerlerEkrani from '../../../app/seyahat/[id]/gezilecek';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true), push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/seyahatler/baglam', () => ({ useSeyahatId: () => 't1' }));
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahat: () => ({ data: { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul' }, isPending: false, isError: false, refetch: jest.fn() }),
}));
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirler: () => ({ data: [{ id: 's1', ad: 'Bolu', slug: 'bolu', lat: 40.7, lng: 31.6 }], isPending: false }),
  sehirEslestir: (liste: { ad: string }[]) => liste[0],
}));
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/icerik/GezilecekYerler', () => ({
  ...jest.requireActual<object>('@/components/icerik/GezilecekYerler'),
  GezilecekYerler: () => null,
}));
type IlSorgu = { data: unknown[] | undefined; isLoading: boolean; isError: boolean; isFetching: boolean; refetch: () => void; errorUpdatedAt?: number };
const mockRefetch = jest.fn();
let mockIl: IlSorgu;
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlYerleri: () => mockIl,
}));

describe('#700 Gezilecek yerler ekranı', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('il listesi alınamazsa hata metni ve Tekrar dene; rehbere dönmez', () => {
    mockIl = { data: undefined, isLoading: false, isError: true, isFetching: false, refetch: mockRefetch };
    render(<GezilecekYerlerEkrani />);
    expect(screen.getByText(t('ilOneri.listeHata'))).toBeTruthy();
    fireEvent.press(screen.getByText(t('ilOneri.tekrarDene')));
    expect(mockRefetch).toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('#702: hata metni uyarı rolünde ve bir kez duyurulur; yeni hata yeniden duyurulur', () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    mockIl = { data: undefined, isLoading: false, isError: true, isFetching: false, refetch: mockRefetch, errorUpdatedAt: 1 };
    const r = render(<GezilecekYerlerEkrani />);
    expect(screen.getByText(t('ilOneri.listeHata')).props.accessibilityRole).toBe('alert');
    expect(duyur).toHaveBeenCalledTimes(1);
    expect(duyur).toHaveBeenCalledWith(t('ilOneri.listeHata'));
    r.rerender(<GezilecekYerlerEkrani />);
    expect(duyur).toHaveBeenCalledTimes(1);
    mockIl = { ...mockIl, errorUpdatedAt: 2 };
    r.rerender(<GezilecekYerlerEkrani />);
    expect(duyur).toHaveBeenCalledTimes(2);
    duyur.mockRestore();
  });

  it('hata halinde üstte "Şehir rehberine dön" var ve geri götürür', () => {
    mockIl = { data: undefined, isLoading: false, isError: true, isFetching: false, refetch: mockRefetch };
    render(<GezilecekYerlerEkrani />);
    fireEvent.press(screen.getByLabelText(t('ilOneri.rehbereDon')));
    expect(router.back).toHaveBeenCalled();
  });

  it('yüklenirken de "Şehir rehberine dön" var', () => {
    mockIl = { data: undefined, isLoading: true, isError: false, isFetching: true, refetch: mockRefetch };
    render(<GezilecekYerlerEkrani />);
    expect(screen.getByLabelText(t('ilOneri.listeYukleniyor'))).toBeTruthy();
    fireEvent.press(screen.getByLabelText(t('ilOneri.rehbereDon')));
    expect(router.back).toHaveBeenCalled();
  });

  it('liste boşsa (yayında değil) rehbere döner', () => {
    mockIl = { data: [], isLoading: false, isError: false, isFetching: false, refetch: mockRefetch };
    render(<GezilecekYerlerEkrani />);
    expect(router.back).toHaveBeenCalled();
    expect(screen.queryByText(t('ilOneri.listeHata'))).toBeNull();
  });
});
