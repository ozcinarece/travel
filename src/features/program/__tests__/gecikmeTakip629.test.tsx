// #629: Yolda planı değiştir takibi — tek gecikme eşiği (KK1), ölü anahtarlar (KK2), çevrimdışı ipucu (KK4), taşınan atlanmış
// durak (KK5), iyimser "Gezdim" (KK6).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { GecikmeBandi } from '@/components/gezi/SeyahatV7';
import { gecikmeBandiGorunur as geziBandi } from '@/features/gezi/durakCekmecesi';
import { useDuragaAta, useDuraklariTasi } from '@/features/gunler/sorgular';
import tr from '@/i18n/tr.json';
import type { Durak, Mekan } from '@/lib/tipler';

import { gecikmeBandiGorunur, planGeriBandi } from '../geriKalma';
import { useDurakGuncelle } from '../sorgular';

const mockYazilan: Record<string, unknown>[] = [];
let mockCevap: () => Promise<{ error: unknown }> = async () => ({ error: null });
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (alanlar: Record<string, unknown>) => {
        mockYazilan.push(alanlar);
        return { eq: () => mockCevap() };
      },
    }),
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

beforeEach(() => {
  mockYazilan.length = 0;
  mockCevap = async () => ({ error: null });
});

describe('#629 KK1: Plan ve Gezi aynı gecikme eşiği', () => {
  it('12 dk: iki sekmede de bant yok', () => {
    expect(geziBandi(12)).toBe(false);
    expect(planGeriBandi({ dk: 12, burada: false })).toBeNull();
  });
  it('16 dk: iki sekmede de bant var', () => {
    expect(geziBandi(16)).toBe(true);
    expect(planGeriBandi({ dk: 16, burada: false })).toBe('kaydir');
  });
  it('eşik tek sabit: Gezi sayfasının yardımcısı geriKalma.ts dekiyle aynı', () => {
    expect(geziBandi).toBe(gecikmeBandiGorunur);
    expect(planGeriBandi({ dk: 15, burada: false })).toBeNull();
  });
  it('buradayken eşik altında yalnız bilgi satırı (düğmesiz)', () => {
    expect(planGeriBandi({ dk: 12, burada: true })).toBe('bilgi');
    expect(planGeriBandi(null)).toBeNull();
  });
});

describe('#629 KK2: kullanılmayan Gezi anahtarları silindi', () => {
  it('geziSayfasi.atla, baskaGune, hangiGune yok', () => {
    const g = (tr as unknown as { geziSayfasi: Record<string, unknown> }).geziSayfasi;
    expect(g.atla).toBeUndefined();
    expect(g.baskaGune).toBeUndefined();
    expect(g.hangiGune).toBeUndefined();
  });
});

describe('#629 KK4: çevrimdışı pasif "Saatleri kaydır" nedenini söyler', () => {
  it('pasifken ipucu var, etkinken yok', () => {
    const { rerender } = render(<GecikmeBandi metin="16 dk gerideyiz" onKaydir={() => {}} pasif />);
    expect(screen.getByTestId('gecikme-kaydir').props.accessibilityHint).toBe('Bağlantı yokken saatler kaydırılamaz');
    rerender(<GecikmeBandi metin="16 dk gerideyiz" onKaydir={() => {}} />);
    expect(screen.getByTestId('gecikme-kaydir').props.accessibilityHint).toBeUndefined();
  });
});

const kap = (qc: QueryClient) =>
  function Kap({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };

describe('#629 KK5: atlanmış durak başka güne taşınınca atlanmış görünmez', () => {
  const MEKAN = { id: 'm1', default_minutes: 60 } as Mekan;
  const atlanmis = { id: 'd1', day_id: 'g1', order_key: 'a', skipped: true, place_ref: 'm1' } as Durak;
  it('yarına taşıma skipped=false yazar', async () => {
    const { result } = renderHook(() => useDuragaAta('t1'), { wrapper: kap(new QueryClient()) });
    await result.current.mutateAsync({ mekan: MEKAN, gunId: 'g2', mevcut: atlanmis, gunDuraklari: [] });
    expect(mockYazilan[0]).toMatchObject({ day_id: 'g2', skipped: false });
  });
  it('aynı gün içinde yazımda atlanma bilgisine dokunulmaz', async () => {
    const { result } = renderHook(() => useDuragaAta('t1'), { wrapper: kap(new QueryClient()) });
    await result.current.mutateAsync({ mekan: MEKAN, gunId: 'g1', mevcut: atlanmis, gunDuraklari: [atlanmis] });
    expect(mockYazilan[0]).not.toHaveProperty('skipped');
  });
});

describe('#1364 KK1: gün menüsünün "Durakları başka güne taşı"sı atlanma bilgisini tek durak taşımayla aynı kuralla yazar', () => {
  const atlanmis = { id: 'd1', day_id: 'g1', order_key: 'a', skipped: true, place_ref: 'm1' } as Durak;
  const olagan = { id: 'd2', day_id: 'g1', order_key: 'b', skipped: false, place_ref: 'm2' } as Durak;
  it('başka güne taşınan her durağa skipped=false yazılır', async () => {
    const { result } = renderHook(() => useDuraklariTasi('t1'), { wrapper: kap(new QueryClient()) });
    await result.current.mutateAsync({ duraklar: [olagan, atlanmis], hedefGunId: 'g2', hedefDuraklar: [] });
    expect(mockYazilan).toHaveLength(2);
    for (const y of mockYazilan) expect(y).toMatchObject({ day_id: 'g2', skipped: false });
  });
  it('aynı güne yazımda atlanma bilgisine dokunulmaz', async () => {
    const { result } = renderHook(() => useDuraklariTasi('t1'), { wrapper: kap(new QueryClient()) });
    await result.current.mutateAsync({ duraklar: [atlanmis], hedefGunId: 'g1', hedefDuraklar: [olagan] });
    expect(mockYazilan[0]).toMatchObject({ day_id: 'g1' });
    expect(mockYazilan[0]).not.toHaveProperty('skipped');
  });
});

describe('#629 KK6: Gezdim iyimser', () => {
  const ANAHTAR = ['duraklar', 't1'];
  const durak = { id: 'd1', day_id: 'g1', order_key: 'a', skipped: false, completed_at: null } as unknown as Durak;

  it('yazım bitmeden satır gezildi görünür', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ANAHTAR, [durak]);
    let bitir: (v: { error: unknown }) => void = () => {};
    mockCevap = () => new Promise((r) => (bitir = r));
    const { result } = renderHook(() => useDurakGuncelle('t1'), { wrapper: kap(qc) });
    act(() => {
      result.current.mutate({ id: 'd1', completed_at: '2026-12-10T10:00:00.000Z', completed_by: 'ben', auto_completed: false, iyimser: true });
    });
    await waitFor(() => expect(qc.getQueryData<Durak[]>(ANAHTAR)?.[0].completed_at).toBe('2026-12-10T10:00:00.000Z'));
    expect(mockYazilan[0]).not.toHaveProperty('iyimser');
    await act(async () => bitir({ error: null }));
  });

  it('hata olursa satır geri döner ve çağıranın onError bildirimi çalışır', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ANAHTAR, [durak]);
    mockCevap = async () => ({ error: { message: 'ağ' } });
    const kaydedilemedi = jest.fn();
    const { result } = renderHook(() => useDurakGuncelle('t1'), { wrapper: kap(qc) });
    act(() => {
      result.current.mutate({ id: 'd1', completed_at: '2026-12-10T10:00:00.000Z', completed_by: 'ben', auto_completed: false, iyimser: true }, { onError: kaydedilemedi });
    });
    await waitFor(() => expect(kaydedilemedi).toHaveBeenCalled());
    expect(qc.getQueryData<Durak[]>(ANAHTAR)?.[0].completed_at).toBeNull();
  });

  it('iyimser istenmeyen yazım (otomatik tamamlama) önbelleği yazım bitmeden değiştirmez', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ANAHTAR, [durak]);
    let bitir: (v: { error: unknown }) => void = () => {};
    mockCevap = () => new Promise((r) => (bitir = r));
    const { result } = renderHook(() => useDurakGuncelle('t1'), { wrapper: kap(qc) });
    act(() => {
      result.current.mutate({ id: 'd1', completed_at: '2026-12-10T10:00:00.000Z', completed_by: null, auto_completed: true });
    });
    await waitFor(() => expect(mockYazilan.length).toBe(1));
    expect(qc.getQueryData<Durak[]>(ANAHTAR)?.[0].completed_at).toBeNull();
    await act(async () => bitir({ error: null }));
  });
});
