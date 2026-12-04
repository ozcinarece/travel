import { describe, expect, it } from '@jest/globals';

import { baskaGuneTasiIpucu } from '@/components/plan/tasiIpucu';
import { t } from '@/i18n';

describe('#1122 KK1: "Başka güne taşı" ipucu TalkBack ve VoiceOver için ayrı', () => {
  it('Android (TalkBack): eylemler menüsü', () => {
    expect(baskaGuneTasiIpucu('android')).toBe('Taşımak için eylemler menüsünü aç');
  });
  it('iOS (VoiceOver): menü değil, yukarı/aşağı kaydırma; metin tr.json\'da', () => {
    expect(baskaGuneTasiIpucu('ios')).toBe(t('plan.baskaGuneTasiIpucuIos'));
    expect(baskaGuneTasiIpucu('ios')).not.toMatch(/menü/);
    expect(baskaGuneTasiIpucu('ios')).toMatch(/kaydır/);
  });
  it('web ve diğerleri Android metnini kullanır; ipucu eylemin adını tekrarlamaz', () => {
    expect(baskaGuneTasiIpucu('web')).toBe(t('plan.baskaGuneTasiIpucu'));
    for (const os of ['android', 'ios', 'web']) expect(baskaGuneTasiIpucu(os)).not.toBe(t('plan.baskaGuneTasi'));
  });
});
