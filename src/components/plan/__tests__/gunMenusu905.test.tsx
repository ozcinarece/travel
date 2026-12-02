// #905 (UX önerileri kanvası `Plan_v31_GunKaldir`, not `nHata31`): gün menüsü sayfası, metinleri ve geçmiş kaydı.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GunMenusuSayfasi } from '@/components/plan/GunMenusuSayfasi';
import { GUN_GERI_AL_MS, gunGeriAlMetni, gunMenusuAciklamasi, gunMenusuBasligi } from '@/features/plan/gunMenusu';
import { degisiklikMetni } from '@/features/program/degisiklikMetni';
import { SOHBETE_DUSMEYEN } from '@/features/sohbet/sorgular';
import { t } from '@/i18n';
import type { Degisiklik } from '@/lib/tipler';
import { gunMenusuV31 } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const ciz = (ek: Partial<Parameters<typeof GunMenusuSayfasi>[0]> = {}) => {
  const p = {
    acik: true,
    baslik: '3. gün · 9 Ocak Cumartesi',
    renkNokta: '#b3305e',
    durakSayisi: 4,
    aciklama: gunMenusuAciklamasi(4, 3),
    tasiPasif: false,
    kaldirPasif: false,
    onTasi: jest.fn(),
    onKaldir: jest.fn(),
    onKapat: jest.fn(),
    ...ek,
  };
  return { ...render(<GunMenusuSayfasi {...p} />), p };
};

describe('#905 gün menüsü', () => {
  it('KK1: başlık "N. gün · gün ay haftagünü", tarihsiz "N. gün"', () => {
    expect(gunMenusuBasligi({ index: 3, date: '2027-01-09' })).toBe('3. gün · 9 Ocak Cumartesi');
    expect(gunMenusuBasligi({ index: 2, date: null })).toBe('2. gün');
  });

  it('KK1: açıklama kanvastaki cümle; durak yoksa durak cümlesi yok; tek günde neden', () => {
    expect(gunMenusuAciklamasi(4, 3)).toBe('Kaldırınca 4 durak listene döner; gezi 2 güne iner. 5 saniye içinde geri alabilirsin.');
    expect(gunMenusuAciklamasi(0, 3)).toBe('Kaldırınca gezi 2 güne iner. 5 saniye içinde geri alabilirsin.');
    expect(gunMenusuAciklamasi(2, 1)).toBe(t('gunMenusu.tekGun'));
  });

  it('KK3 · KK4: bant metinleri ve 5 sn', () => {
    expect(gunGeriAlMetni('kaldirildi', 3)).toBe('3. gün kaldırıldı');
    expect(gunGeriAlMetni('eklendi', 3)).toBe('3. gün eklendi');
    expect(GUN_GERI_AL_MS).toBe(5000);
  });

  it('KK1: sayfa — gün rengi nokta, başlık, "K durak", iki satır (kırmızı kaldır), açıklama; Vazgeç düğmesi yok', () => {
    const { getByText, getByRole, queryByText, p, UNSAFE_root } = ciz();
    expect(getByRole('header').props.children).toBe('3. gün · 9 Ocak Cumartesi');
    expect(getByText('4 durak')).toBeTruthy();
    expect(getByText('Kaldırınca 4 durak listene döner; gezi 2 güne iner. 5 saniye içinde geri alabilirsin.')).toBeTruthy();
    expect(StyleSheet.flatten(getByText(t('gunMenusu.kaldir')).props.style).color).toBe(gunMenusuV31.kaldir);
    expect(queryByText(t('genel.vazgec'))).toBeNull();
    const nokta = UNSAFE_root.findAll((n) => StyleSheet.flatten(n.props.style)?.backgroundColor === '#b3305e' && StyleSheet.flatten(n.props.style)?.width === 10);
    expect(nokta.length).toBeGreaterThan(0);
    fireEvent.press(getByText(t('gunMenusu.duraklariTasi')));
    expect(p.onTasi).toHaveBeenCalled();
    fireEvent.press(getByText(t('gunMenusu.kaldir')));
    expect(p.onKaldir).toHaveBeenCalled();
  });

  it('KK2: 1 günlük gezide "Bu günü kaldır" pasif (dokunulmaz, devre dışı okunur, sebebi ipucunda)', () => {
    const { getByLabelText, getAllByRole, p } = ciz({ kaldirPasif: true, aciklama: gunMenusuAciklamasi(4, 1) });
    const dugme = getAllByRole('button').find((b) => b.props.accessibilityHint === t('gunMenusu.tekGun'))!;
    expect(dugme.props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(dugme);
    expect(p.onKaldir).not.toHaveBeenCalled();
    expect(getByLabelText(t('genel.vazgec'))).toBeTruthy();
  });

  it('KK1: durağı olmayan günde "Durakları başka güne taşı" pasif', () => {
    const { getAllByRole, p } = ciz({ durakSayisi: 0, tasiPasif: true });
    const dugme = getAllByRole('button').find((b) => b.props.accessibilityHint === t('gunMenusu.duraklariTasiIpucu'))!;
    fireEvent.press(dugme);
    expect(p.onTasi).not.toHaveBeenCalled();
  });

  it('KK5: geçmişte "N. günü kaldırdı" / "N. günü geri koydu"; ikisi de sohbete düşmez', () => {
    const kayit = (entity: string, yeni: unknown) => ({ id: 1, user_id: 'u', entity, entity_id: 'g', field: null, old: null, new: yeni, at: '' }) as unknown as Degisiklik;
    const ad = () => '';
    expect(degisiklikMetni(kayit('gun_kaldir', { index: 3, durak: 4 }), ad)).toBe('3. günü kaldırdı');
    expect(degisiklikMetni(kayit('gun_kaldir_geri', { index: 3 }), ad)).toBe('3. günü geri koydu');
    expect(SOHBETE_DUSMEYEN).toEqual(expect.arrayContaining(['gun_kaldir', 'gun_kaldir_geri', 'harcama_paylari']));
  });
});
