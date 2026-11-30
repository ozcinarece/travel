// #822 KK4: tür yazımı art arda dokunuşta son seçimi yazar; önceki yazım bitmeden yenisi gönderilmez.
import { describe, expect, it, jest } from '@jest/globals';

import { sonYazilanKazanir } from '../sonYazilanKazanir';

/** Elle bitirilen yazımlar: her `gonder` çağrısı sıraya girer, `bitir(i)` ya da `dusur(i)` ile sonuçlanır. */
function sahteSunucu() {
  const cagrilar: { deger: string[]; coz: () => void; red: (e: unknown) => void }[] = [];
  const gonder = (deger: string[]) =>
    new Promise<void>((coz, red) => {
      cagrilar.push({ deger, coz, red });
    });
  const bekle = () => new Promise((r) => setTimeout(r, 0));
  return { cagrilar, gonder, bekle };
}

describe('#822 KK4 sonYazilanKazanir', () => {
  it('yazım sürerken gelenlerden yalnız sonuncusu, öncekinden sonra gönderilir; son yazılan son seçim', async () => {
    const { cagrilar, gonder, bekle } = sahteSunucu();
    const bitti = jest.fn();
    const sira = sonYazilanKazanir(gonder, bitti);
    sira.yaz(['kamp']);
    sira.yaz(['kamp', 'deniz']);
    sira.yaz(['deniz']);
    // İlk yazım sürüyor: ikincisi gönderilmedi.
    expect(cagrilar.map((c) => c.deger)).toEqual([['kamp']]);
    cagrilar[0].coz();
    await bekle();
    // Aradaki ['kamp', 'deniz'] atlandı; son seçim gönderildi.
    expect(cagrilar.map((c) => c.deger)).toEqual([['kamp'], ['deniz']]);
    expect(bitti).not.toHaveBeenCalled();
    cagrilar[1].coz();
    await bekle();
    expect(bitti).toHaveBeenCalledTimes(1);
    // Sıra boşken yeni yazım hemen gider.
    sira.yaz(['sehir']);
    expect(cagrilar.map((c) => c.deger)).toEqual([['kamp'], ['deniz'], ['sehir']]);
  });

  it('ara yazım düşerse ve sırada yenisi varsa hata bildirilmez; son yazım düşerse yalnız onun hatası', async () => {
    const { cagrilar, gonder, bekle } = sahteSunucu();
    const ilkHata = jest.fn();
    const sonHata = jest.fn();
    const sira = sonYazilanKazanir(gonder);
    sira.yaz(['kamp'], ilkHata);
    sira.yaz(['deniz'], sonHata);
    cagrilar[0].red(new Error('ağ'));
    await bekle();
    expect(ilkHata).not.toHaveBeenCalled();
    expect(cagrilar.map((c) => c.deger)).toEqual([['kamp'], ['deniz']]);
    cagrilar[1].red(new Error('ağ'));
    await bekle();
    expect(sonHata).toHaveBeenCalledTimes(1);
  });

  it('onError fırlatsa da sıra kilitli kalmaz: bitti çağrılır, sonraki yazım hemen gider', async () => {
    const { cagrilar, gonder, bekle } = sahteSunucu();
    const bitti = jest.fn();
    const konsol = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sira = sonYazilanKazanir(gonder, bitti);
    sira.yaz(['kamp'], () => {
      throw new Error('onError patladı');
    });
    cagrilar[0].red(new Error('ağ'));
    await bekle();
    expect(bitti).toHaveBeenCalledTimes(1);
    expect(konsol).toHaveBeenCalledWith('sonYazilanKazanir', expect.any(Error));
    sira.yaz(['deniz']);
    expect(cagrilar.map((c) => c.deger)).toEqual([['kamp'], ['deniz']]);
    konsol.mockRestore();
  });
});
