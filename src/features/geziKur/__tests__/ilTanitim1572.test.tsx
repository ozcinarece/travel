// #1572 Kur v52 · P2 (UX önerileri kanvası r55 `Kur_v52_IlTanitim`, not `nKur52`): ilin tanıtım sayfası ve iki yol.
// KK1 satırlar; KK2 boş alan satırı çıkmaz, hepsi boşsa sayfa atlanır (RPC yoksa ya da düşerse de); KK3 iki düğme.
// Veri sentetik (elle yazılmış), Google verisi değil.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { IlTanitimKapisi, IlTanitimSayfasi } from '@/components/geziKur/IlTanitimSayfasi';
import { tanitimSatirlari, type IlTanitimi } from '@/features/geziKur/ilTanitimi';
import { t } from '@/i18n';

const mockRpc = jest.fn<(ad: string, arg?: unknown) => Promise<{ data: unknown; error: unknown }>>();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (ad: string, arg?: unknown) => mockRpc(ad, arg) } }));
jest.mock('expo-router', () => ({ useFocusEffect: (f: () => (() => void) | void) => { const { useEffect } = jest.requireActual<typeof import('react')>('react'); useEffect(f, [f]); } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const TAM: IlTanitimi = {
  tema: ['Doğa ve göller', 'Tarih'],
  ideal_sure: { gun: 3 },
  bolge: 'Deneme Bölgesi · göl kıyısı',
  havalimani: 'Yok · en yakın Deneme Havalimanı, ~1 sa',
  iyi_aylar: ['kis', 'kis', 'kis', 'ilkbahar', 'ilkbahar', 'yok', 'yok', 'yok', 'sonbahar', 'sonbahar', 'yok', 'kis'],
  mevsim_notu: 'kayak sezonu',
  one_cikan: [
    { id: 'a', ad: 'Birinci Yer' },
    { id: 'b', ad: 'İkinci Yer' },
    { id: 'c', ad: 'Üçüncü Yer' },
    { id: 'd', ad: 'Dördüncü Yer' },
  ],
};

describe('#1572 KK1–KK2 tanıtım satırları', () => {
  it('dolu nesne: mevsimler kanvas sırasıyla (İlkbahar · Sonbahar · Kış), öne çıkan en çok 3', () => {
    const s = tanitimSatirlari(TAM)!;
    expect(s.mevsimler).toEqual(['ilkbahar', 'sonbahar', 'kis']);
    expect(s.oneCikan).toEqual(['Birinci Yer', 'İkinci Yer', 'Üçüncü Yer']);
    expect(s.idealGun).toBe(3);
    expect(s.tema).toEqual(['Doğa ve göller', 'Tarih']);
  });

  it('hepsi boş (ya da yalnız mevsim notu) → null; null/boş nesne → null', () => {
    expect(tanitimSatirlari(null)).toBeNull();
    expect(tanitimSatirlari({})).toBeNull();
    expect(tanitimSatirlari({ mevsim_notu: 'x', tema: ['  '], iyi_aylar: Array(12).fill('yok'), one_cikan: [] })).toBeNull();
  });

  it('boş alanın satırı çıkmaz', () => {
    const s = tanitimSatirlari({ tema: ['Tarih'] })!;
    render(<IlTanitimSayfasi ilAdi="Deneme" tanitim={s} kapak={null} onGeri={jest.fn()} onTripmate={jest.fn()} onKendim={jest.fn()} />);
    expect(screen.getByText('Tarih')).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.ilTanitim.idealSure'))).toBeNull();
    expect(screen.queryByText(t('sihirbaz.ilTanitim.havalimani'))).toBeNull();
    expect(screen.queryByText(t('sihirbaz.ilTanitim.oneCikanlar'))).toBeNull();
    expect(screen.queryByText(t('sihirbaz.ilTanitim.mevsimBaslik'))).toBeNull();
  });
});

describe('#1572 KK1 · KK3 sayfa', () => {
  it('il adı, bölge, satırlar ve iki düğme; düğmeler kendi yolunu çağırır', () => {
    const onTripmate = jest.fn();
    const onKendim = jest.fn();
    render(<IlTanitimSayfasi ilAdi="Deneme" tanitim={tanitimSatirlari(TAM)!} kapak={null} onGeri={jest.fn()} onTripmate={onTripmate} onKendim={onKendim} />);
    expect(screen.getByText('Deneme')).toBeTruthy();
    expect(screen.getByText('Deneme Bölgesi · göl kıyısı')).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.ilTanitim.gun', { n: 3 }))).toBeTruthy();
    expect(screen.getByText('🌸 İlkbahar · 🍂 Sonbahar · ❄️ Kış')).toBeTruthy();
    expect(screen.getByText('Birinci Yer · İkinci Yer · Üçüncü Yer')).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.ilTanitim.tripmateAlt'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('tanitim-tripmate'));
    expect(onTripmate).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText(t('sihirbaz.ilTanitim.kendim')));
    expect(onKendim).toHaveBeenCalledTimes(1);
  });
});

function sarmal(c: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={qc}>{c}</QueryClientProvider>;
}

describe('#1572 KK2 kapı', () => {
  it('RPC hata verirse (B1 birleşmeden) sayfa atlanır', async () => {
    mockRpc.mockImplementation(async (ad) => (ad === 'il_tanitimi_oku' ? { data: null, error: { message: 'yok' } } : { data: [], error: null }));
    const onAtla = jest.fn();
    render(sarmal(<IlTanitimKapisi il="bitlis" onGeri={jest.fn()} onTripmate={jest.fn()} onKendim={jest.fn()} onAtla={onAtla} />));
    await waitFor(() => expect(onAtla).toHaveBeenCalledTimes(1));
    expect(mockRpc).toHaveBeenCalledWith('il_tanitimi_oku', { p_il: 'bitlis' });
  });

  it('veri varsa sayfa çizilir, atlanmaz; kapak şehrin BO kapağından (slug)', async () => {
    mockRpc.mockImplementation(async (ad) =>
      ad === 'il_tanitimi_oku' ? { data: TAM, error: null } : { data: [{ id: 's1', ad: 'Bitlis', slug: 'bitlis', lat: null, lng: null, kapak_url: 'https://example.com/k.jpg', kapak_atif: { yazar: 'Tripmate' } }], error: null },
    );
    const onAtla = jest.fn();
    render(sarmal(<IlTanitimKapisi il="bitlis" onGeri={jest.fn()} onTripmate={jest.fn()} onKendim={jest.fn()} onAtla={onAtla} />));
    expect(await screen.findByText('Bitlis')).toBeTruthy();
    expect(screen.getByTestId('il-tanitim')).toBeTruthy();
    expect(onAtla).not.toHaveBeenCalled();
  });
});
