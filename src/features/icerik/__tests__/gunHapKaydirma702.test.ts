// #702 (#704 incelemesi): gün hapı, başlık zaten görünüyorsa sayfayı kaydırmaz.
import { describe, expect, it } from '@jest/globals';

import { GUN_BASLIK_H, gunHapKaydirmaY } from '@/features/icerik/gunHapKaydirma';

const temel = { planY: 600, ustOrtu: 100, icerikH: 3000, gorunurH: 800, kaydirmaY: 0 };

describe('#702 gunHapKaydirmaY', () => {
  it('sayfa başında görünen 1. gün başlığı: kaydırma yok', () => {
    expect(gunHapKaydirmaY({ ...temel, gunY: 0 })).toBeNull();
  });

  it('ekranın altında kalan gün: başlık sabit satırın altına gelir', () => {
    expect(gunHapKaydirmaY({ ...temel, gunY: 900 })).toBe(600 + 900 - 100);
  });

  it('başlık yarım görünüyorsa (alt kenarı ekran dışında) kaydırır', () => {
    const gunY = 800 - 600 - GUN_BASLIK_H / 2;
    expect(gunHapKaydirmaY({ ...temel, gunY })).not.toBeNull();
  });

  it('başlık alttaki çubuğun arkasındaysa görünmez sayılır ve kaydırır', () => {
    // Başlık 700'de: 800'lük alanın içinde ama 88'lik alt çubuğun arkasında.
    expect(gunHapKaydirmaY({ ...temel, gunY: 100 })).toBeNull();
    expect(gunHapKaydirmaY({ ...temel, gunY: 100, altOrtu: 88 })).toBe(600);
  });

  it('başlık sabit satırın altında kalmışsa (yukarıda) geri kaydırır', () => {
    expect(gunHapKaydirmaY({ ...temel, gunY: 0, kaydirmaY: 1200 })).toBe(500);
  });

  it('kısa son gün: hedef en alt noktayı geçmez; zaten oradaysa kaydırma yok', () => {
    expect(gunHapKaydirmaY({ ...temel, gunY: 2300 })).toBe(3000 - 800);
    expect(gunHapKaydirmaY({ ...temel, gunY: 2300, kaydirmaY: 2200 })).toBeNull();
  });

  it('ölçü yokken (görünür yükseklik 0) eski davranış: hedefe kaydırır', () => {
    expect(gunHapKaydirmaY({ ...temel, gorunurH: 0, icerikH: 0, gunY: 0 })).toBe(500);
  });
});
