// #932 KK14: satır içi ekleme kutusu #921'in liste geçişini kullanır (`@/ui/hareket`): 200 ms yükseklik + solma, zıplama yok;
// "Hareketi azalt" açıkken animasyon kurulmaz.
import { describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, LayoutAnimation } from 'react-native';

describe('#932 KK14 kutu hareketi', () => {
  it('hareketi azalt kapalıyken 200 ms yükseklik + solma; açıkken anında', () => {
    let dinleyici: ((v: boolean) => void) | undefined;
    const oku = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const dinle = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((olay: string, f: (v: boolean) => void) => {
      if (olay === 'reduceMotionChanged') dinleyici = f;
      return { remove: () => undefined };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    const kur = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => undefined);
    try {
      let modul!: typeof import('@/ui/hareket');
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- modül durumu (abonelik) her testte sıfırdan
        modul = require('@/ui/hareket');
      });
      modul.listeDegisimiHazirla();
      expect(kur).toHaveBeenCalledWith(expect.objectContaining({ duration: 200 }));
      expect(modul.LISTE_DEGISIMI.create).toEqual(expect.objectContaining({ property: LayoutAnimation.Properties.opacity }));
      expect(modul.LISTE_DEGISIMI.update).not.toHaveProperty('springDamping');

      kur.mockClear();
      dinleyici?.(true);
      modul.listeDegisimiHazirla();
      expect(kur).not.toHaveBeenCalled();
    } finally {
      oku.mockRestore();
      dinle.mockRestore();
      kur.mockRestore();
    }
  });
});
