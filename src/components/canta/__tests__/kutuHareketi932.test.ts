// #932 KK14 öz-inceleme 7: "Hareketi azalt" modül yüklenirken okunur; ilk kutu açılışında da animasyon kurulmaz.
import { describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, LayoutAnimation } from 'react-native';

describe('#932 KK14 kutu hareketi', () => {
  it('ayar açıksa ilk açılışta da anında (LayoutAnimation kurulmaz); kapalıysa 200 ms yükseklik + solma', async () => {
    const ayar = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const kur = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => undefined);
    try {
      let modul!: typeof import('../kutuHareketi');
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- yalıtılmış modül yüklemesi
        modul = require('../kutuHareketi');
      });
      // Okuma modül yüklenirken başladı (çağrı beklenmeden).
      expect(ayar).toHaveBeenCalledTimes(1);
      await Promise.resolve();
      await Promise.resolve();
      modul.kutuDegisimiHazirla();
      expect(kur).not.toHaveBeenCalled();

      ayar.mockResolvedValue(false);
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- yalıtılmış modül yüklemesi
        modul = require('../kutuHareketi');
      });
      await Promise.resolve();
      await Promise.resolve();
      modul.kutuDegisimiHazirla();
      expect(kur).toHaveBeenCalledWith(expect.objectContaining({ duration: 200 }));
      expect(modul.KUTU_DEGISIMI.create).toEqual(expect.objectContaining({ property: LayoutAnimation.Properties.opacity }));
    } finally {
      ayar.mockRestore();
      kur.mockRestore();
    }
  });
});
