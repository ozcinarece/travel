import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { IPUCU_MESAFE, KENAR, SOLMA, Sekme, SekmeSatiri, ipucuGerekli, ipucuSifirla, seciliKaydirma } from '../Sekme';

// #829: 360 px'te 5. sekme ekranın dışından başlıyor (x 366); solma tek başına kaydırılabildiğini göstermiyor.
const xler = [16, 120, 201, 293, 366];
const wler = [80, 57, 69, 50, 81];
const yerler = xler.map((x, i) => ({ x, w: wler[i] }));

describe('ipucuGerekli (#829 KK1, KK5)', () => {
  const temel = { yerler, icerik: 463, gorunen: 360, kaydirma: 0, hareketiAzalt: false };
  it('360 px: taşıyor ve yarım görünen sekme yok → ipucu', () => {
    expect(ipucuGerekli(temel)).toBe(true);
  });
  it('390 px: 5. sekme sağ kenarda yarım görünüyor → ipucu yok', () => {
    expect(ipucuGerekli({ ...temel, gorunen: 390 })).toBe(false);
  });
  it('solmanın saydam ucundaki birkaç piksel yarım görünen sayılmaz; yarım solma kadarı sayılır', () => {
    // 5. sekme 352'de başlıyor: 8 px görünür, hepsi solmanın en saydam yarısında.
    expect(ipucuGerekli({ ...temel, yerler: [...yerler.slice(0, 4), { x: 352, w: 81 }] })).toBe(true);
    // 348'de: 12 px (yarım solma) görünür.
    expect(ipucuGerekli({ ...temel, yerler: [...yerler.slice(0, 4), { x: 348, w: 81 }] })).toBe(false);
  });
  it('satır sığıyorsa ipucu yok', () => {
    expect(ipucuGerekli({ ...temel, yerler: yerler.slice(0, 3), icerik: 286 })).toBe(false);
  });
  it('"Hareketi azalt" açıksa ipucu yok', () => {
    expect(ipucuGerekli({ ...temel, hareketiAzalt: true })).toBe(false);
  });
  it('satır baştan kaydırılmışsa ipucu yok', () => {
    expect(ipucuGerekli({ ...temel, kaydirma: 40 })).toBe(false);
  });
});

describe('kenar boşluğu (#829 KK2)', () => {
  it('seçili sekme getirilirken kenar solma kadar: 24 px', () => {
    expect(KENAR).toBe(SOLMA);
    expect(KENAR).toBe(24);
    // Sağdaki 5. sekme: 366 + 81 + 24 − 360 = 111; sekmenin son pikseli solmanın iç kenarında.
    expect(seciliKaydirma(366, 81, 0, 360)).toBe(111);
  });
  it('baştaki ilk sekme için kaydırma yok (16 px iç boşluk 24 px kenardan dar)', () => {
    expect(seciliKaydirma(16, 80, 0, 360)).toBeNull();
  });
});

describe('SekmeSatiri ipucu (#829 KK1)', () => {
  const ad = ['Nasıl gezilir', 'Ne yenir', 'Mahalleler', 'İpuçları', 'Gece hayatı'];
  let kaydir: jest.SpiedFunction<(o: unknown) => void>;
  let azalt: jest.SpiedFunction<typeof AccessibilityInfo.isReduceMotionEnabled>;
  beforeEach(() => {
    jest.useFakeTimers();
    ipucuSifirla();
    kaydir = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    azalt = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    kaydir.mockRestore();
    azalt.mockRestore();
    jest.useRealTimers();
  });

  const agac = (anahtar = 'rehber', secili = 0) => (
    <SekmeSatiri aralik={24} etiket="Rehber bölümleri" ipucuAnahtari={anahtar}>
      {ad.map((b, i) => (
        <Sekme key={b} baslik={b} boyut={15} secili={i === secili} onPress={() => {}} />
      ))}
    </SekmeSatiri>
  );
  const ciz = (anahtar = 'rehber', secili = 0) => render(agac(anahtar, secili));
  const yerles = async (e: ReturnType<typeof ciz>, gorunen = 360, icerik = 463) => {
    await act(async () => {});
    const satir = e.getByLabelText('Rehber bölümleri');
    fireEvent(satir, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: gorunen, height: 45 } } });
    fireEvent(satir, 'contentSizeChange', icerik, 45);
    e.getAllByRole('tab').forEach((t, i) => fireEvent(t.parent!, 'layout', { nativeEvent: { layout: { x: xler[i], y: 0, width: wler[i], height: 44 } } }));
    return satir;
  };

  it('360 px: bir kez 48 px kayıp geri döner; aynı ekranda ikinci açılışta yok', async () => {
    const e = ciz();
    await yerles(e);
    expect(kaydir).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(500));
    expect(kaydir).toHaveBeenLastCalledWith({ x: IPUCU_MESAFE, animated: true });
    act(() => jest.advanceTimersByTime(300));
    expect(kaydir).toHaveBeenLastCalledWith({ x: 0, animated: true });
    expect(kaydir).toHaveBeenCalledTimes(2);
    e.unmount();

    const e2 = ciz();
    await yerles(e2);
    act(() => jest.advanceTimersByTime(2000));
    expect(kaydir).toHaveBeenCalledTimes(2);
  });

  it('başka ekranın anahtarı kendi ipucunu alır', async () => {
    await yerles(ciz('rehber'));
    act(() => jest.advanceTimersByTime(800));
    await yerles(ciz('sihirbaz'));
    act(() => jest.advanceTimersByTime(800));
    expect(kaydir).toHaveBeenCalledTimes(4);
  });

  it('dokunuş ipucunu hemen durdurur (geri dönüş de başlamaz)', async () => {
    const e = ciz();
    const satir = await yerles(e);
    act(() => jest.advanceTimersByTime(500));
    expect(kaydir).toHaveBeenCalledTimes(1);
    fireEvent(satir, 'touchStart');
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).toHaveBeenCalledTimes(1);
  });

  it('kaydırma başlarsa ipucu hiç başlamaz', async () => {
    const e = ciz();
    const satir = await yerles(e);
    fireEvent(satir, 'scrollBeginDrag');
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('"Hareketi azalt" açıksa kayma yok', async () => {
    azalt.mockResolvedValue(true);
    await yerles(ciz());
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('390 px: yarım görünen sekme varken kayma yok', async () => {
    await yerles(ciz(), 390);
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('ekran kapanınca zamanlayıcılar temizlenir', async () => {
    const e = ciz();
    await yerles(e);
    e.unmount();
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('seçili sekme ekran dışındaysa yalnız getirilir, ipucu yok; kaydırma içeriğin sonunu geçmez', async () => {
    await yerles(ciz('rehber', 4));
    act(() => jest.advanceTimersByTime(1000));
    // 366 + 81 + 24 − 360 = 111, ama içerik 463 − 360 = 103'te biter.
    expect(kaydir.mock.calls).toEqual([[{ x: 103, animated: true }]]);
  });

  it('ipucu sırasında seçili sekme getirilirse geri dönüş iptal olur', async () => {
    const e = ciz();
    await yerles(e);
    act(() => jest.advanceTimersByTime(500));
    e.rerender(agac('rehber', 4));
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).toHaveBeenLastCalledWith({ x: 103, animated: true });
    expect(kaydir).not.toHaveBeenCalledWith({ x: 0, animated: true });
  });

  it('ilk anda sığan satır sonradan taşarsa ipucu yine gelir', async () => {
    const e = ciz();
    const satir = await yerles(e, 360, 300);
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
    fireEvent(satir, 'contentSizeChange', 463, 45);
    act(() => jest.advanceTimersByTime(800));
    expect(kaydir).toHaveBeenCalledTimes(2);
  });

  it('"Hareketi azalt" yanıtı yerleşimden sonra gelirse de karar verilir', async () => {
    let coz: (a: boolean) => void = () => {};
    azalt.mockReturnValue(new Promise<boolean>((r) => (coz = r)));
    const e = ciz();
    const satir = e.getByLabelText('Rehber bölümleri');
    fireEvent(satir, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 45 } } });
    fireEvent(satir, 'contentSizeChange', 463, 45);
    e.getAllByRole('tab').forEach((t, i) => fireEvent(t.parent!, 'layout', { nativeEvent: { layout: { x: xler[i], y: 0, width: wler[i], height: 44 } } }));
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).not.toHaveBeenCalled();
    await act(async () => coz(false));
    act(() => jest.advanceTimersByTime(800));
    expect(kaydir).toHaveBeenCalledTimes(2);
  });
});
