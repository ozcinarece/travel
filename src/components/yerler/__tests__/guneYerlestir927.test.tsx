// #927 KK1 · KK2 · KK4 (#924 takibi): gün kutularına dokunurken / kaydırırken 6 sn sayacı durur, parmak kalkınca baştan başlar;
// "N. güne eklendi" 2,5 sn görünür; sohbetteki mekan kartının gün önerisi "Hangi güne koyalım?" bildirimiyle aynı gün.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';

import { GuneYerlestirBildirimi } from '@/components/yerler/GuneYerlestirBildirimi';
import { onerilenGun, YERLESTIR_BILDIRIMI_MS, YERLESTIRILDI_MS, yerlestirmeGunleri, type YerlestirmeKutusu } from '@/features/yerler/gunBaglami';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { kestirimYuruyusSn } from '@/schedule/tempo';

const gun = (index: number): Gun => ({ id: `g${index}`, index, date: null }) as unknown as Gun;
const kutu = (index: number, durakSayisi: number): YerlestirmeKutusu => ({ gun: gun(index), durakSayisi });

describe('#927 KK1 · KK2 GuneYerlestirBildirimi süreleri', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const ortak = { onSec: jest.fn(), onGeriAl: jest.fn(), mesgul: false, ad: 'Abant Gölü', onerilenId: 'g1', eklenenGun: null, olay: 1 };

  it('KK1: kutulara dokunurken sayaç durur; parmak kalkınca 6 sn baştan başlar', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={[kutu(1, 0), kutu(2, 1)]} />);
    const kutular = ekran.getByTestId('gune-yerlestir-kutular');
    act(() => jest.advanceTimersByTime(5000));
    fireEvent(kutular, 'touchStart');
    act(() => jest.advanceTimersByTime(20000));
    expect(onKapat).not.toHaveBeenCalled();
    fireEvent(kutular, 'touchEnd');
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS - 1));
    expect(onKapat).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('KK1: dokunma iptal edilince de sayaç baştan başlar', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={[kutu(1, 0)]} />);
    const kutular = ekran.getByTestId('gune-yerlestir-kutular');
    fireEvent(kutular, 'touchStart');
    act(() => jest.advanceTimersByTime(10000));
    fireEvent(kutular, 'touchCancel');
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('KK1: yatay kaydırma (savrulma dahil) sürerken sayaç durur, kaydırma bitince baştan başlar', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={[1, 2, 3, 4, 5, 6].map((n) => kutu(n, 0))} />);
    const kayan = ekran.getByTestId('gune-yerlestir-kayan');
    fireEvent(kayan, 'scrollBeginDrag');
    act(() => jest.advanceTimersByTime(10000));
    // Parmak hızla kalktı: savrulma başlar, sayaç hâlâ durur.
    fireEvent(kayan, 'scrollEndDrag');
    fireEvent(kayan, 'momentumScrollBegin');
    act(() => jest.advanceTimersByTime(10000));
    expect(onKapat).not.toHaveBeenCalled();
    fireEvent(kayan, 'momentumScrollEnd');
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS - 1));
    expect(onKapat).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('KK1: savrulmasız bırakılan kaydırma sayacı hemen baştan başlatır', () => {
    const onKapat = jest.fn();
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={[1, 2, 3, 4, 5].map((n) => kutu(n, 0))} />);
    const kayan = ekran.getByTestId('gune-yerlestir-kayan');
    fireEvent(kayan, 'scrollBeginDrag');
    act(() => jest.advanceTimersByTime(8000));
    fireEvent(kayan, 'scrollEndDrag');
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('KK1: biten olayı gelmeyen kaydırma yeni yerde sayacı kilitlemez', () => {
    const onKapat = jest.fn();
    const kutular = [1, 2, 3, 4, 5].map((n) => kutu(n, 0));
    const ekran = render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={kutular} />);
    fireEvent(ekran.getByTestId('gune-yerlestir-kayan'), 'momentumScrollBegin');
    // momentumScrollEnd gelmedi (iOS'ta savrulmayı dokunarak durdurmak); arka arkaya ikinci yer eklendi.
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={kutular} ad="Gölcük" olay={2} />);
    act(() => jest.advanceTimersByTime(YERLESTIR_BILDIRIMI_MS));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });

  it('KK2: "N. güne eklendi" 2,5 sn görünür, sonra kapanır', () => {
    expect(YERLESTIRILDI_MS).toBe(2500);
    const onKapat = jest.fn();
    render(<GuneYerlestirBildirimi {...ortak} onKapat={onKapat} kutular={[kutu(1, 1)]} eklenenGun={1} />);
    act(() => jest.advanceTimersByTime(2499));
    expect(onKapat).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(onKapat).toHaveBeenCalledTimes(1);
  });
});

describe('#927 KK4 onerilenGun (sohbet mekan kartı)', () => {
  const mekan = (id: string, lat: number | null) => ({ id, lat, lng: lat === null ? null : 31.6 }) as unknown as Pick<Mekan, 'id' | 'lat' | 'lng'>;
  const durak = (gunId: string, ref: string, key: string, minutes = 60, skipped = false) => ({ day_id: gunId, place_ref: ref, order_key: key, minutes, skipped }) as Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>;

  it('en yakın durak 1. günde ama 1. gün dolu: kart da bildirimle aynı günü (2. gün) söyler', () => {
    // 1. gün: yere çok yakın, ama 10 saat planlı (dolu). 2. gün: biraz daha uzak (≈1,1 km), az dolu.
    const mekanlar = [mekan('a', 40.7301), mekan('b', 40.7302), mekan('c', 40.74)];
    const duraklar = [durak('g1', 'a', 'a0', 300), durak('g1', 'b', 'a1', 300), durak('g2', 'c', 'a0', 60)];
    const konum = { lat: 40.73, lng: 31.6 };
    const gunler = [gun(1), gun(2)];
    const { onerilenId } = yerlestirmeGunleri(gunler, duraklar, mekanlar, konum);
    const oneri = onerilenGun(gunler, duraklar, mekanlar, konum, kestirimYuruyusSn);
    expect(onerilenId).toBe('g2');
    expect(oneri?.gunIndex).toBe(2);
    // Dakika önerilen günün en yakın durağına (1. günün durağına değil).
    expect(oneri?.dk).toBe(Math.max(1, Math.round(kestirimYuruyusSn(konum, { lat: 40.74, lng: 31.6 }) / 60)));
  });

  it('önerilen gün boşsa gün sırası var, dakika yok (kart dakikasız gün yazmaz)', () => {
    const s = onerilenGun([gun(1), gun(2)], [durak('g1', 'a', 'a0')], [mekan('a', 40.73)], { lat: 40.9, lng: 31.6 }, kestirimYuruyusSn);
    expect(s).toEqual({ gunIndex: 2, dk: null, durakSayisi: 0 });
  });

  it('gün yoksa null; atlanan ve konumsuz durak dakikaya girmez', () => {
    expect(onerilenGun([], [], [], { lat: 40.73, lng: 31.6 }, kestirimYuruyusSn)).toBeNull();
    const s = onerilenGun(
      [gun(1)],
      [durak('g1', 'a', 'a0', 60, true), durak('g1', 'k', 'a1'), durak('g1', 'b', 'a2')],
      [mekan('a', 40.7301), mekan('k', null), mekan('b', 40.74)],
      { lat: 40.73, lng: 31.6 },
      kestirimYuruyusSn,
    );
    expect(s?.gunIndex).toBe(1);
    expect(s?.dk).toBe(Math.max(1, Math.round(kestirimYuruyusSn({ lat: 40.73, lng: 31.6 }, { lat: 40.74, lng: 31.6 }) / 60)));
  });
});
