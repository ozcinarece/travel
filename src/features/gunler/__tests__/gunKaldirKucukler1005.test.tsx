// #1005 (#905 incelemesinden kalan küçükler): tek ad, taşı ipucu, Gezilerim tarihi, gün ekleme / geri alma RPC'leri.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { GunMenusuSayfasi } from '@/components/plan/GunMenusuSayfasi';
import { useGunEkle, useGunEklemeyiGeriAl, useGunKaldirmayiGeriAl, useGunuKaldir } from '@/features/gunler/sorgular';
import { gunMenusuAciklamasi } from '@/features/plan/gunMenusu';
import { t } from '@/i18n';

const mockRpc = jest.fn(async (ad: string, _args: unknown) => ({ data: ad === 'gun_ekle' ? { id: 'g4', index: 4, bitis: '2027-01-09' } : 7, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (ad: string, args: unknown) => mockRpc(ad, args) } }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

const menu = (ek: Partial<Parameters<typeof GunMenusuSayfasi>[0]>) =>
  render(
    <GunMenusuSayfasi
      acik
      baslik="1. gün"
      renkNokta="#b3305e"
      durakSayisi={3}
      aciklama={gunMenusuAciklamasi(3, 1)}
      tasiPasif={false}
      kaldirPasif={false}
      onTasi={() => undefined}
      onKaldir={() => undefined}
      onKapat={() => undefined}
      {...ek}
    />,
  );

describe('#1005', () => {
  it('KK1: ⋯ menüsündeki satır açtığı sayfadaki eylemle aynı fiil: "Günü kaldır"', () => {
    expect(t('gunler.gunuSil')).toBe('Günü kaldır');
    expect(t('gunMenusu.kaldir')).toBe('Bu günü kaldır');
    // ⋯ satırı ve tek günlük gezideki ipucu aynı fiili kullanır: "kaldır"; "sil" geçmez.
    expect(t('gunler.sonGun')).toBe('Tek gün kaldırılamaz.');
    for (const metin of [t('gunler.gunuSil'), t('gunler.sonGun'), t('gunMenusu.kaldir'), t('gunMenusu.tekGun')]) {
      expect(metin).toMatch(/kaldır/i);
      expect(metin).not.toMatch(/sil/i);
    }
  });

  it('KK2: tek günlük gezide pasif "Durakları başka güne taşı"nın ipucu "Taşıyacak başka gün yok." (durak olsa da)', () => {
    expect(t('gunMenusu.duraklariTasiTekGun')).toBe('Taşıyacak başka gün yok.');
    const tek = menu({ tasiPasif: true, kaldirPasif: true });
    const satir = tek.getAllByRole('button').find((b) => b.props.accessibilityHint === t('gunMenusu.duraklariTasiTekGun'));
    expect(satir?.props.accessibilityState).toEqual({ disabled: true });
    tek.unmount();
    // Çok günlü gezide boş gün: eski ipucu; etkin satırda ipucu yok.
    const bos = menu({ durakSayisi: 0, tasiPasif: true });
    expect(bos.getAllByRole('button').some((b) => b.props.accessibilityHint === t('gunMenusu.duraklariTasiIpucu'))).toBe(true);
    bos.unmount();
    const etkin = menu({});
    expect(etkin.getAllByRole('button').some((b) => b.props.accessibilityHint === t('gunMenusu.duraklariTasiTekGun'))).toBe(false);
  });

  it('KK3 · KK5: gün kaldırma, geri alma, gün ekleme ve eklemeyi geri alma Gezilerim\'i (["seyahatler"]) de yeniler', async () => {
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const yenilenen = jest.spyOn(qc, 'invalidateQueries');
    const sar = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(
      () => ({ kaldir: useGunuKaldir('t1'), geri: useGunKaldirmayiGeriAl('t1'), ekle: useGunEkle('t1'), ekleGeri: useGunEklemeyiGeriAl('t1') }),
      { wrapper: sar },
    );
    const calistir = async (f: () => Promise<unknown>) => {
      yenilenen.mockClear();
      await act(async () => {
        await f();
      });
      const anahtarlar = yenilenen.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
      expect(anahtarlar).toEqual(expect.arrayContaining(['["seyahatler"]', '["seyahat","t1"]', '["gunler","t1"]', '["degisiklikler","t1"]']));
    };
    await calistir(() => result.current.kaldir.mutateAsync('g2'));
    await calistir(() => result.current.geri.mutateAsync(7));
    let eklenen: Awaited<ReturnType<typeof result.current.ekle.mutateAsync>> | undefined;
    await calistir(async () => {
      eklenen = await result.current.ekle.mutateAsync();
    });
    expect(eklenen).toEqual({ id: 'g4', index: 4, bitis: '2027-01-09' });
    await calistir(() => result.current.ekleGeri.mutateAsync(eklenen!));
    expect(mockRpc.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['gunu_kaldir', { p_gun: 'g2' }],
      ['gun_kaldirmayi_geri_al', { p_kayit: 7 }],
      ['gun_ekle', { p_seyahat: 't1' }],
      // KK5: Geri al eklemeden önceki bitişi verir; sunucu yalnız eklemenin bıraktığı bitiş yerindeyse geri koyar.
      ['gun_eklemeyi_geri_al', { p_gun: 'g4', p_bitis: '2027-01-09' }],
    ]);
  });
});
