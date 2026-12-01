// #903 KK1 (kanvas `YerEkle_v31_GuneYerlestir`): "Hangi güne koyalım?" bildirimi — metinler, önerilen gün, dokununca o gün,
// "N. güne eklendi" ve kapanış, 6 sn zaman aşımı, arka arkaya eklemede süre baştan, 4'ten fazla günde yatay kaydırma.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { GuneYerlestirBildirimi, kutuAltMetni, YERLESTIRILDI_OKUYUCU_MS } from '@/components/yerler/GuneYerlestirBildirimi';
import { YERLESTIR_BILDIRIMI_MS, YERLESTIRILDI_MS, yerlestirmeGunleri, type YerlestirmeKutusu } from '@/features/yerler/gunBaglami';
import { t } from '@/i18n';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { guneYerlestirV31 } from '@/theme';

const gun = (index: number): Gun => ({ id: `g${index}`, index, date: null }) as unknown as Gun;
const kutu = (index: number, durakSayisi: number): YerlestirmeKutusu => ({ gun: gun(index), durakSayisi });

describe('#903 KK1 GuneYerlestirBildirimi', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const ortak = { onSec: jest.fn(), onGeriAl: jest.fn(), onKapat: jest.fn(), mesgul: false };

  it('metinler, gün kutuları ("N durak" / "boş"), önerilen gün turuncu çerçeve + "önerilen"', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} ad="Abant Gölü" kutular={[kutu(1, 3), kutu(2, 0), kutu(3, 1)]} onerilenId="g2" eklenenGun={null} olay={1} />);
    expect(ekran.getByText(t('guneYerlestir.geriAl'))).toBeTruthy();
    expect(ekran.getByText(t('guneYerlestir.soru'))).toBeTruthy();
    expect(ekran.getByText(t('guneYerlestir.kalsin'))).toBeTruthy();
    expect(ekran.getByText('Abant Gölü')).toBeTruthy();
    expect(ekran.getByText(t('guneYerlestir.durak', { n: 3 }))).toBeTruthy();
    expect(ekran.getByText(`${t('guneYerlestir.onerilen')} · ${t('guneYerlestir.bos')}`)).toBeTruthy();
    const onerilen = ekran.getByLabelText(`${t('guneYerlestir.gun', { n: 2 })}, ${t('guneYerlestir.onerilen')}, ${t('guneYerlestir.bos')}`);
    expect(StyleSheet.flatten(onerilen.props.style)).toMatchObject({ borderColor: guneYerlestirV31.onerilenCizgi, borderWidth: 2 });
    expect(ekran.queryByTestId('gune-yerlestir-kayan')).toBeNull();
  });

  it('dokununca o gün seçilir; "N. güne eklendi" görünür ve kısa süre sonra kapanır', () => {
    const onSec = jest.fn();
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onSec={onSec} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 3), kutu(2, 0)]} onerilenId="g2" eklenenGun={null} olay={1} />);
    fireEvent.press(ekran.getByText(t('guneYerlestir.gun', { n: 2 })));
    expect(onSec).toHaveBeenCalledWith(expect.objectContaining({ id: 'g2' }));
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} onSec={onSec} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 3), kutu(2, 1)]} onerilenId="g2" eklenenGun={2} olay={1} />);
    expect(ekran.getByText(t('guneYerlestir.eklendi', { n: 2 }))).toBeTruthy();
    expect(ekran.queryByText(t('guneYerlestir.soru'))).toBeNull();
    act(() => jest.advanceTimersByTime(YERLESTIRILDI_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('6 sn dokunulmazsa kapanır; arka arkaya eklemede süre baştan başlar ve son yer gösterilir', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 0)]} onerilenId="g1" eklenenGun={null} olay={1} />);
    expect(YERLESTIR_BILDIRIMI_MS).toBe(6000);
    act(() => jest.advanceTimersByTime(4000));
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Gölcük" kutular={[kutu(1, 0)]} onerilenId="g1" eklenenGun={null} olay={2} />);
    expect(ekran.getByText('Gölcük')).toBeTruthy();
    expect(ekran.queryByText('Abant Gölü')).toBeNull();
    act(() => jest.advanceTimersByTime(4000));
    expect(onKapat).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(2000));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('atama sürerken (mesgul) 6 sn süre işlemez; bitince baştan başlar', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 0)]} onerilenId="g1" eklenenGun={null} olay={1} mesgul />);
    act(() => jest.advanceTimersByTime(10000));
    expect(onKapat).not.toHaveBeenCalled();
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 0)]} onerilenId="g1" eklenenGun={null} olay={1} mesgul={false} />);
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('ekran okuyucu açıkken 6 sn kapanma yok; "eklendi" daha uzun kalır. "Kalsın" ≥ 44 pt, "Geri al" dokunma alanı ≥ 44 pt', async () => {
    const okuyucu = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 0)]} onerilenId="g1" eklenenGun={null} olay={1} />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => jest.advanceTimersByTime(60000));
    expect(onKapat).not.toHaveBeenCalled();
    const kalsin = ekran.getByText(t('guneYerlestir.kalsin')).parent?.parent;
    expect(StyleSheet.flatten(kalsin?.props.style).minHeight).toBeGreaterThanOrEqual(44);
    const geriAl = ekran.getByRole('button', { name: t('guneYerlestir.geriAl') });
    const pay = geriAl.props.hitSlop as { top: number; bottom: number };
    expect(19 + pay.top + pay.bottom).toBeGreaterThanOrEqual(44);
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} ad="Abant Gölü" kutular={[kutu(1, 1)]} onerilenId="g1" eklenenGun={1} olay={1} />);
    act(() => jest.advanceTimersByTime(YERLESTIRILDI_MS));
    expect(onKapat).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(YERLESTIRILDI_OKUYUCU_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
    okuyucu.mockRestore();
  });

  it('4\'ten fazla gün yatay kayar', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} ad="Abant Gölü" kutular={[1, 2, 3, 4, 5].map((n) => kutu(n, 0))} onerilenId="g1" eklenenGun={null} olay={1} />);
    expect(ekran.getByTestId('gune-yerlestir-kayan').props.horizontal).toBe(true);
  });

  it('kutu alt metni', () => {
    expect(kutuAltMetni(kutu(1, 2), false)).toBe(t('guneYerlestir.durak', { n: 2 }));
    expect(kutuAltMetni(kutu(1, 0), true)).toBe(`${t('guneYerlestir.onerilen')} · ${t('guneYerlestir.bos')}`);
  });
});

describe('#903 KK1 · KK2 yerlestirmeGunleri', () => {
  const mekan = (id: string, lat: number) => ({ id, lat, lng: 31.6 }) as Pick<Mekan, 'id' | 'lat' | 'lng'>;
  const durak = (gunId: string, ref: string, key: string, minutes = 60, skipped = false) => ({ day_id: gunId, place_ref: ref, order_key: key, minutes, skipped }) as Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>;
  it('2 günlük gezi: 1. gün dolu, 2. gün boş → yer (1. güne ~5 km) için 2. gün önerilir; kutularda durak sayısı', () => {
    const mekanlar = [mekan('a', 40.73), mekan('b', 40.731), mekan('c', 40.732)];
    const duraklar = [durak('g1', 'a', 'a0'), durak('g1', 'b', 'a1'), durak('g1', 'c', 'a2', 60, true)];
    const s = yerlestirmeGunleri([gun(2), gun(1)], duraklar, mekanlar, { lat: 40.775, lng: 31.6 });
    expect(s.kutular.map((k) => [k.gun.id, k.durakSayisi])).toEqual([
      ['g1', 2],
      ['g2', 0],
    ]);
    expect(s.onerilenId).toBe('g2');
  });
  it('yalnız konumsuz durağı olan gün boş sayılmaz: 1 durak gösterir, öneri gerçekten boş 2. gün', () => {
    const s = yerlestirmeGunleri([gun(1), gun(2)], [durak('g1', 'konumsuz', 'a0')], [{ id: 'konumsuz', lat: null, lng: null } as unknown as Pick<Mekan, 'id' | 'lat' | 'lng'>], { lat: 40.73, lng: 31.6 });
    expect(s.kutular.map((k) => k.durakSayisi)).toEqual([1, 0]);
    expect(s.onerilenId).toBe('g2');
  });
  it('yakın yer (<3 km) dolu güne önerilir', () => {
    const s = yerlestirmeGunleri([gun(1), gun(2)], [durak('g1', 'a', 'a0')], [mekan('a', 40.73)], { lat: 40.735, lng: 31.6 });
    expect(s.onerilenId).toBe('g1');
  });
});
