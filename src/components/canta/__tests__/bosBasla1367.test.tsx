// #1367 (#1365 takibi):
// KK1: düşen dokunuş satırı çıktıktan sonra seçili türler değişirse satır kalkar; yalnız yeni bir düşen dokunuşta yeniden çıkar ve
// yeniden duyurulur.
// KK2: `mesgul` sürerken "Çantaya geç" `TuruncuDugme`'nin mevcut yükleniyor haliyle görünür (ekran okuyucu "meşgul"); tür seçili
// değilken yalnız pasif.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, ActivityIndicator } from 'react-native';

import { etiketAdi } from '@/features/canta/canta';
import { t } from '@/i18n';

import { ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const ciz = (esyalar: [] | null, onBosBasla: (t: string[]) => void, mesgul = false, turler: string[] = ['sehir', 'kamp']) => (
  <ListedenDoldur
    geziAdi="Bolu"
    esyalar={esyalar}
    ozelKategoriler={[]}
    maddeler={[]}
    turler={turler}
    mesgul={mesgul}
    onGeri={jest.fn()}
    onTurDegistir={jest.fn()}
    onListemeGit={jest.fn()}
    onEkle={jest.fn()}
    onBosBasla={onBosBasla}
  />
);
const dustuMetni = () => screen.queryByText(t('canta.doldur.gecisDustu'));
const cantayaGec = () => screen.getByRole('button', { name: t('canta.doldur.cantayaGec') });
const turaBas = (tur: string) => fireEvent.press(screen.getAllByRole('checkbox', { name: etiketAdi(tur) })[0]);

describe('#1367 KK1 tür değişince düşen dokunuş satırı sıfırlanır', () => {
  it('tür değişince satır kalkar, kendiliğinden geri gelmez; yeni düşen dokunuşta yeniden çıkar ve yeniden duyurulur', () => {
    jest.useFakeTimers();
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const duyurular = () => duyur.mock.calls.filter(([m]) => m === t('canta.doldur.gecisDustu')).length;
    const onBosBasla = jest.fn<(t: string[]) => void>();
    // Yüklenirken basılır, liste boş gelir, eşyalar eklenmektedir; 2 sn dolar, dokunuş düşer.
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(screen.getByText(t('canta.doldur.bosBasla')), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(dustuMetni()).toBeTruthy();
    expect(duyurular()).toBe(1);

    // Bir tür kaldırılır (bir tür hâlâ seçili, alt hâlâ boş): satır kalkar ve yeniden çizimlerde geri gelmez.
    turaBas('kamp');
    expect(dustuMetni()).toBeNull();
    ekran.rerender(ciz([], onBosBasla, true));
    ekran.rerender(ciz([], onBosBasla, false));
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(dustuMetni()).toBeNull();
    expect(duyurular()).toBe(1);
    expect(onBosBasla).not.toHaveBeenCalled();

    // Yeni bir düşen dokunuş: yeniden yükleme (bileşen yeniden kurulur), basış, 2 sn meşgul.
    ekran.unmount();
    const ikinci = render(ciz(null, onBosBasla));
    fireEvent(screen.getByText(t('canta.doldur.bosBasla')), 'pressIn');
    ikinci.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(dustuMetni()).toBeTruthy();
    expect(duyurular()).toBe(2);
  });

  it('tür eklenince de satır kalkar', () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla, false, ['sehir']));
    fireEvent(screen.getByText(t('canta.doldur.bosBasla')), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true, ['sehir']));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(dustuMetni()).toBeTruthy();
    turaBas('kamp');
    expect(dustuMetni()).toBeNull();
  });
});

describe('#1367 KK2 meşgulde "Çantaya geç" yükleniyor hali', () => {
  it('mesgul sürerken düğme yükleniyor halinde, ekran okuyucu "meşgul" duyar ve basış geçmez; bitince metin döner', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz([], onBosBasla, true));
    expect(cantayaGec().props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(1);
    fireEvent.press(cantayaGec());
    expect(onBosBasla).not.toHaveBeenCalled();
    ekran.rerender(ciz([], onBosBasla, false));
    expect(cantayaGec().props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    expect(screen.getByText(t('canta.doldur.cantayaGec'))).toBeTruthy();
  });

  it('tür seçili değilken meşgulde yalnız pasif (yükleniyor hali yok)', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    render(ciz([], onBosBasla, true, []));
    expect(cantayaGec().props.accessibilityState).toMatchObject({ disabled: true, busy: false });
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  });
});
