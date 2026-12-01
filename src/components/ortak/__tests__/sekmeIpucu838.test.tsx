import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { IPUCU_MESAFE, Sekme, SekmeIpucuGizli, SekmeSatiri, ipucuGerekli, ipucuSifirla } from '../Sekme';

// #838: #829'daki 360 px örneği (5. sekme ekranın dışından başlıyor).
const xler = [16, 120, 201, 293, 366];
const wler = [80, 57, 69, 50, 81];
const ad = ['Hepsi', 'Müze', 'Doğa', 'Yemek', 'Gece hayatı'];

describe('#838 KK1: yarım görünen eşiği bir solma (24 px)', () => {
  const temel = { icerik: 463, gorunen: 360, kaydirma: 0, hareketiAzalt: false };
  const bes = (x: number) => [...xler.slice(0, 4).map((xx, i) => ({ x: xx, w: wler[i] })), { x, w: 81 }];
  it('384 px örneği: 18 px görünen sekme solmanın içinde, ipucu gelir', () => {
    expect(ipucuGerekli({ ...temel, gorunen: 384, icerik: 500, yerler: bes(366) })).toBe(true);
  });
  it('tam 24 px görünüyorsa yarım görünen sayılır, ipucu yok', () => {
    expect(ipucuGerekli({ ...temel, yerler: bes(336) })).toBe(false);
  });
  it('23 px görünüyorsa ipucu gelir', () => {
    expect(ipucuGerekli({ ...temel, yerler: bes(337) })).toBe(true);
  });
});

describe('SekmeSatiri #838', () => {
  let kaydir: jest.SpiedFunction<(o: unknown) => void>;
  let azalt: jest.SpiedFunction<typeof AccessibilityInfo.isReduceMotionEnabled>;
  let okuyucu: jest.SpiedFunction<typeof AccessibilityInfo.isScreenReaderEnabled>;
  beforeEach(() => {
    jest.useFakeTimers();
    ipucuSifirla();
    kaydir = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    azalt = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    okuyucu = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    kaydir.mockRestore();
    azalt.mockRestore();
    okuyucu.mockRestore();
    jest.useRealTimers();
  });

  const satir = (anahtar: string | undefined, onSec: (i: number) => void = () => {}) => (
    <SekmeSatiri aralik={22} etiket="Kategoriler" ipucuAnahtari={anahtar}>
      {ad.map((b, i) => (
        <Sekme key={b} baslik={b} secili={i === 0} onPress={() => onSec(i)} />
      ))}
    </SekmeSatiri>
  );
  const yerles = async (e: ReturnType<typeof render>) => {
    await act(async () => {});
    const s = e.getByLabelText('Kategoriler');
    fireEvent(s, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 45 } } });
    fireEvent(s, 'contentSizeChange', 463, 45);
    e.getAllByRole('tab').forEach((t, i) => fireEvent(t.parent!, 'layout', { nativeEvent: { layout: { x: xler[i], y: 0, width: wler[i], height: 44 } } }));
    return s;
  };

  describe('KK2: kayma sürerken dokunup bırakınca', () => {
    it('sürüklemeden bırakılırsa satır başa döner', async () => {
      const e = render(satir('kk2a'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      expect(kaydir).toHaveBeenLastCalledWith({ x: IPUCU_MESAFE, animated: true });
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchEnd');
      expect(kaydir).toHaveBeenLastCalledWith({ x: 0, animated: true });
      expect(kaydir).toHaveBeenCalledTimes(2);
      // Zamanlayıcının geri dönüşü ayrıca çalışmaz.
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
    it('sürüklenirse satır bırakılan yerde kalır', async () => {
      const e = render(satir('kk2b'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'scrollBeginDrag');
      fireEvent(s, 'touchEnd');
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).toHaveBeenCalledTimes(1);
    });
    it('dokunuşu başka hareket alırsa (touchCancel) satır başa döner', async () => {
      const e = render(satir('kk2e'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchCancel');
      act(() => jest.advanceTimersByTime(0));
      expect(kaydir).toHaveBeenLastCalledWith({ x: 0, animated: true });
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
    it('yatay sürüklemede cancel ile scrollBeginDrag hangi sırayla gelirse gelsin satır yerinde kalır', async () => {
      const e = render(satir('kk2f'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchCancel');
      fireEvent(s, 'scrollBeginDrag');
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).toHaveBeenCalledTimes(1);
    });
    it('yatay sürüklemede scrollBeginDrag cancel\'dan önce gelirse de satır yerinde kalır', async () => {
      const e = render(satir('kk2g'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'scrollBeginDrag');
      fireEvent(s, 'touchCancel');
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).toHaveBeenCalledTimes(1);
    });
    it('kayma başlamadan (bekleme sırasında) dokunuş yalnız durdurur, ek kaydırma yok', async () => {
      const e = render(satir('kk2c'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(200));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchEnd');
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).not.toHaveBeenCalled();
    });
    it('ipucu bittikten sonraki dokunuş satırı oynatmaz', async () => {
      const e = render(satir('kk2d'));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(1200));
      expect(kaydir).toHaveBeenCalledTimes(2);
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchEnd');
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
  });

  it('KK3: ekran okuyucu açıkken ipucu yok', async () => {
    okuyucu.mockResolvedValue(true);
    await yerles(render(satir('kk3')));
    act(() => jest.advanceTimersByTime(1500));
    expect(kaydir).not.toHaveBeenCalled();
  });

  it('KK3: ekran okuyucu sorusu hata verirse ipucu yine karar verir', async () => {
    okuyucu.mockRejectedValue(new Error('yok'));
    await yerles(render(satir('kk3b')));
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).toHaveBeenCalledTimes(2);
  });

  it('KK4: anahtarsız satırda ipucu yok; anahtarlı satır yine kendi ipucunu alır', async () => {
    await yerles(render(satir(undefined)));
    act(() => jest.advanceTimersByTime(1500));
    expect(kaydir).not.toHaveBeenCalled();
    // Anahtarlı satır kendi ipucunu alır.
    await yerles(render(satir('kk4')));
    act(() => jest.advanceTimersByTime(1000));
    expect(kaydir).toHaveBeenCalledTimes(2);
  });

  describe('KK5: gizli katman', () => {
    const agac = (gizli: boolean) => <SekmeIpucuGizli.Provider value={gizli}>{satir('kk5')}</SekmeIpucuGizli.Provider>;
    it('gizliyken çalışmaz ve gösterildi sayılmaz; görününce çalışır', async () => {
      const e = render(agac(true));
      await yerles(e);
      act(() => jest.advanceTimersByTime(1500));
      expect(kaydir).not.toHaveBeenCalled();
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1200));
      expect(kaydir.mock.calls).toEqual([[{ x: IPUCU_MESAFE, animated: true }], [{ x: 0, animated: true }]]);
      // Bir kez gösterildi: yeniden gizleyip açınca tekrar yok.
      e.rerender(agac(true));
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1500));
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
    it('kayma sürerken gizlenirse durur, satır başa döner; görününce ipucu baştan gelir', async () => {
      const e = render(agac(false));
      await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      e.rerender(agac(true));
      expect(kaydir).toHaveBeenLastCalledWith({ x: 0, animated: false });
      act(() => jest.advanceTimersByTime(1000));
      expect(kaydir).toHaveBeenCalledTimes(2);
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1200));
      expect(kaydir).toHaveBeenCalledTimes(4);
    });
    it('touchCancel ile başa döndükten sonra gizleyip açınca ipucu ikinci kez oynamaz', async () => {
      const e = render(agac(false));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchCancel');
      act(() => jest.advanceTimersByTime(0));
      expect(kaydir).toHaveBeenCalledTimes(2);
      e.rerender(agac(true));
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1500));
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
    it('touchCancel dönüşü çalışmadan gizlenirse satır görünmezken başa döner, ipucu tekrar oynamaz', async () => {
      const e = render(agac(false));
      const s = await yerles(e);
      act(() => jest.advanceTimersByTime(500));
      fireEvent(s, 'touchStart');
      fireEvent(s, 'touchCancel');
      e.rerender(agac(true));
      expect(kaydir).toHaveBeenLastCalledWith({ x: 0, animated: false });
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1500));
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
    it('gecikme sırasında gizlenirse "gösterildi" sayılmaz', async () => {
      const e = render(agac(false));
      await yerles(e);
      act(() => jest.advanceTimersByTime(200));
      e.rerender(agac(true));
      act(() => jest.advanceTimersByTime(1500));
      expect(kaydir).not.toHaveBeenCalled();
      e.rerender(agac(false));
      act(() => jest.advanceTimersByTime(1200));
      expect(kaydir).toHaveBeenCalledTimes(2);
    });
  });
});
