// #1361 (#1359 takibi): düşen "Boş başla" dokunuşu sessiz kalmaz; "Çantaya geç" meşgulde "Boş başla" ile aynı kuralı izler.
// KK1: 2 sn dolup dokunuş düşerse alttaki düğmenin üstünde tek bilgi satırı ve bir kez ekran okuyucu duyurusu.
// KK2: `mesgul` sürerken "Çantaya geç" pasif (dolu haldeki "Boş başla" gibi).
// KK3: süre sabiti testte kullanılmaz; sahte zamanlayıcıyla 2000 ms ölçülür (sabit değişirse test düşer).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { etiketAdi, type Esya } from '@/features/canta/canta';
import { t } from '@/i18n';

import { ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const SEHIR: Esya = { id: 'e1', ad: 'Şemsiye', kategori: 'giyim', kategori_id: null, etiketler: ['sehir'], created_at: '2026-11-30T10:00:00Z' };

const ciz = (esyalar: Esya[] | null, onBosBasla: (t: string[]) => void, mesgul = false) => (
  <ListedenDoldur
    geziAdi="Bolu"
    esyalar={esyalar}
    ozelKategoriler={[]}
    maddeler={[]}
    turler={['sehir']}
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

/** Yüklenirken "Boş başla"ya basılır, liste boş gelir ve eşyalar eklenmektedir (bekleme yolu başlar). */
function beklemeyeSok(onBosBasla: (t: string[]) => void) {
  const ekran = render(ciz(null, onBosBasla));
  fireEvent(screen.getByText(t('canta.doldur.bosBasla')), 'pressIn');
  ekran.rerender(ciz([], onBosBasla, true));
  return ekran;
}

describe('#1361 KK1 düşen dokunuş görünür ve bir kez duyurulur', () => {
  it('2000 ms dolunca bilgi satırı çıkar ve bir kez duyurulur; 1999 ms\'de henüz yok', () => {
    jest.useFakeTimers();
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = beklemeyeSok(onBosBasla);
    act(() => {
      jest.advanceTimersByTime(1999);
    });
    expect(dustuMetni()).toBeNull();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(dustuMetni()).toBeTruthy();
    // Yeniden çizimler ve `mesgul`ün bitmesi yeniden duyurmaz; geç geçiş de yok.
    ekran.rerender(ciz([], onBosBasla, true));
    ekran.rerender(ciz([], onBosBasla, false));
    expect(dustuMetni()).toBeTruthy();
    expect(duyur.mock.calls.filter(([m]) => m === t('canta.doldur.gecisDustu'))).toHaveLength(1);
    expect(onBosBasla).not.toHaveBeenCalled();
  });

  it('kullanıcı yeniden basınca satır kalkar ve çantaya geçilir', () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = beklemeyeSok(onBosBasla);
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    ekran.rerender(ciz([], onBosBasla, false));
    fireEvent.press(cantayaGec());
    expect(onBosBasla).toHaveBeenCalledTimes(1);
    expect(dustuMetni()).toBeNull();
  });

  it('süre içinde biten bekleme satır göstermez (dokunuş uygulanır)', () => {
    jest.useFakeTimers();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = beklemeyeSok(onBosBasla);
    act(() => {
      jest.advanceTimersByTime(1999);
    });
    ekran.rerender(ciz([], onBosBasla, false));
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(onBosBasla).toHaveBeenCalledTimes(1);
    expect(dustuMetni()).toBeNull();
  });

  it('alt dolunca (liste dolu, düğme yerinde) satır kalkar', () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = beklemeyeSok(onBosBasla);
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(dustuMetni()).toBeTruthy();
    ekran.rerender(ciz([SEHIR], onBosBasla, false));
    expect(dustuMetni()).toBeNull();
  });
});

describe('#1361 KK1 tür kalmayınca satır kalkar', () => {
  it('satır çıktıktan sonra bütün türler kaldırılırsa yalnız "En az bir tür seç" görünür', () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const onBosBasla = jest.fn<(t: string[]) => void>();
    beklemeyeSok(onBosBasla);
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(dustuMetni()).toBeTruthy();
    fireEvent.press(screen.getAllByRole('checkbox', { name: etiketAdi('sehir') })[0]);
    expect(screen.getByText(t('canta.doldur.enAzBirTur'))).toBeTruthy();
    expect(dustuMetni()).toBeNull();
  });
});

describe('#1361 KK2 "Çantaya geç" meşgulde "Boş başla" ile aynı kuralı izler', () => {
  it('mesgul sürerken "Çantaya geç" pasif ve basış geçmez; bitince geçer', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz([], onBosBasla, true));
    // #1367 KK2: basılamaz; görünümü "Ekle"nin yükleniyor hali (meşgul).
    expect(cantayaGec().props.accessibilityState).toMatchObject({ busy: true });
    fireEvent.press(cantayaGec());
    expect(onBosBasla).not.toHaveBeenCalled();
    ekran.rerender(ciz([], onBosBasla, false));
    expect(cantayaGec().props.accessibilityState).toMatchObject({ disabled: false, busy: false });
    fireEvent.press(cantayaGec());
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });

  it('dolu halde "Boş başla" da meşgulde pasif (iki düğme aynı)', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    render(ciz([SEHIR], onBosBasla, true));
    fireEvent.press(screen.getByText(t('canta.doldur.bosBasla')));
    expect(onBosBasla).not.toHaveBeenCalled();
  });
});
