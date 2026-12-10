// #1072 KK2: üye rolüyle gezi ⋯ menüsü "Geziden ayrıl" gösterir; menüde "seyahat" geçmez (aynı pencerede iki terim olmasın).
// KK1: grup penceresinin başlığı da "Gezidekiler · {n}".
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { GeziMenusu } from '@/components/gezi/GeziMenusu';
import { ortakSayiAnahtari } from '@/features/canta/sorgular';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), dismissTo: jest.fn() } }));

const SEYAHAT = { id: 't1', name: 'Bolu hafta sonu', city_label: 'Bolu', tz: 'Europe/Istanbul', start_date: null, end_date: null } as unknown as Seyahat;

let qc: QueryClient | null = null;
afterEach(() => {
  qc?.clear();
  qc = null;
});

const ciz = (sahip: boolean) => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(ortakSayiAnahtari('t1'), 0);
  render(
    <QueryClientProvider client={qc}>
      <GeziMenusu acik onKapat={() => undefined} seyahat={SEYAHAT} gunler={[]} duraklar={[]} sahip={sahip} uyeSayisi={3} onHata={() => undefined} onPaylas={() => undefined} />
    </QueryClientProvider>,
  );
};

/** Ekrandaki bütün metinler ve erişilebilirlik etiketleri (menü başlığı seyahatin kendi adı olduğu için dışarıda). */
const gorunenler = () => {
  const metinler = screen.UNSAFE_getAllByType(Text).flatMap((n) => {
    const c = n.props.children;
    return (Array.isArray(c) ? c : [c]).filter((x): x is string => typeof x === 'string');
  });
  const etiketler = screen.UNSAFE_root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel as string);
  return [...metinler, ...etiketler].filter((m) => m !== SEYAHAT.name);
};

describe('#1072 gezi menüsü ve grup penceresi terimi', () => {
  it('KK2: üye menüde "Geziden ayrıl" görür, "Geziyi sil" görmez; menüde "seyahat" geçmez', () => {
    ciz(false);
    expect(screen.getByText('Geziden ayrıl')).toBeTruthy();
    expect(screen.queryByText('Geziyi sil')).toBeNull();
    expect(gorunenler()).toEqual(expect.arrayContaining(['Geziden ayrıl', 'Çanta']));
    const seyahatli = gorunenler().filter((m) => /seyahat/i.test(m));
    expect(seyahatli).toEqual([]);
  });

  it('KK1: grup penceresi başlığı "Gezidekiler · {n}"', () => {
    expect(t('davet.grup.baslik', { n: 3 })).toBe('Gezidekiler · 3');
  });
});
