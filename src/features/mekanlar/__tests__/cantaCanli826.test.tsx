// #826 KK4: Realtime `canta_maddeleri` silme olayı süzgeçsiz gelir. Başka gezinin silmesi (kimlik önbellekteki ortak
// maddelerde yok) ortak liste sorgularını yenilemez; bu gezininki yeniler.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, type RenderHookResult } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { CantaMaddesi } from '@/features/canta/canta';

import { useSeyahatCanli } from '../sorgular';

type Olay = { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> };
const mockKanal: { cantaDinleyici: ((olay: Olay) => void) | null } = { cantaDinleyici: null };

jest.mock('@/lib/supabase', () => {
  const kanal = {
    on: (_tur: string, secenek: { table: string }, dinleyici: (olay: Olay) => void) => {
      if (secenek.table === 'canta_maddeleri') mockKanal.cantaDinleyici = dinleyici;
      return kanal;
    },
    subscribe: () => kanal,
  };
  return { supabase: { channel: () => kanal, removeChannel: () => undefined } };
});
// Gerçek modül Sentry'yi yükler (zamanlayıcı jest'i açık tutar); bu kanca kullanmaz.
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: jest.fn() }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const madde = (id: string): CantaMaddesi => ({ id, kapsam: 'ortak', ad: id, getiren_id: null }) as unknown as CantaMaddesi;
const sil = (id: string): Olay => ({ eventType: 'DELETE', new: {}, old: { id } });

let qc: QueryClient;
const sar = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const yenilendi = (anahtar: string) => qc.getQueryState([anahtar, 't1'])?.isInvalidated;
let kancalar: RenderHookResult<void, unknown>[] = [];
const bagla = () => {
  kancalar.push(renderHook(() => useSeyahatCanli('t1'), { wrapper: sar }));
};

beforeEach(() => {
  mockKanal.cantaDinleyici = null;
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  qc.setQueryData(['canta-ortak', 't1'], [madde('o1'), madde('o2')]);
  qc.setQueryData(['canta-ortak-sayi', 't1'], 2);
  qc.setQueryData(['canta', 't1', 'ben'], []);
});
afterEach(() => {
  for (const k of kancalar) k.unmount();
  kancalar = [];
  qc.clear();
});

describe('#826 KK4 çanta silme olayı', () => {
  it('başka gezinin silme olayı ortak listeyi ve sayıyı yenilemez', () => {
    bagla();
    mockKanal.cantaDinleyici!(sil('baska-gezinin-maddesi'));
    expect(yenilendi('canta-ortak')).toBe(false);
    expect(yenilendi('canta-ortak-sayi')).toBe(false);
    expect(qc.getQueryState(['canta', 't1', 'ben'])?.isInvalidated).toBe(false);
  });

  it('bu gezinin silme olayı ortak listeyi ve sayıyı yeniler', () => {
    bagla();
    mockKanal.cantaDinleyici!(sil('o2'));
    expect(yenilendi('canta-ortak')).toBe(true);
    expect(yenilendi('canta-ortak-sayi')).toBe(true);
  });

  it('ekleme ve güncelleme (süzgeçten geçer) her zaman yeniler', () => {
    bagla();
    mockKanal.cantaDinleyici!({ eventType: 'INSERT', new: { id: 'o3', kapsam: 'ortak', getiren_id: null }, old: {} });
    expect(yenilendi('canta-ortak')).toBe(true);
    expect(yenilendi('canta-ortak-sayi')).toBe(true);
  });

  it('ortak liste önbellekte yoksa ayırt edilemez, silme yenilenir', () => {
    qc.removeQueries({ queryKey: ['canta-ortak', 't1'] });
    bagla();
    mockKanal.cantaDinleyici!(sil('baska-gezinin-maddesi'));
    expect(yenilendi('canta-ortak-sayi')).toBe(true);
  });

  it('ortak liste geçersizse (eski olabilir) ayırt edilemez, silme yenilenir', () => {
    void qc.invalidateQueries({ queryKey: ['canta-ortak', 't1'] });
    bagla();
    mockKanal.cantaDinleyici!(sil('baska-gezinin-maddesi'));
    expect(yenilendi('canta-ortak-sayi')).toBe(true);
  });

  it('ekleme ortak listeyi geçersiz bıraktıysa (yeniden okunmadı) aynı maddenin silinmesi sayıyı yeniler', () => {
    bagla();
    mockKanal.cantaDinleyici!({ eventType: 'INSERT', new: { id: 'o3', kapsam: 'ortak', getiren_id: null }, old: {} });
    expect(yenilendi('canta-ortak')).toBe(true);
    // Sayı arada yeniden okundu; ortak liste hâlâ geçersiz ve o3'ü içermiyor.
    qc.setQueryData(['canta-ortak-sayi', 't1'], 3);
    expect(yenilendi('canta-ortak-sayi')).toBe(false);
    mockKanal.cantaDinleyici!(sil('o3'));
    expect(yenilendi('canta-ortak-sayi')).toBe(true);
  });
});
