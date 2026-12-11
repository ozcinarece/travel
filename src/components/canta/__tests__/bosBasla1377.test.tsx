// #1377 KK3 (#1370 takibi): "Boş başla"ya dokunulup 2 sn dolmadan tür değişirse ve alt hâlâ boş ve meşgulse, süre dolunca düşen
// dokunuş satırı bir kez çıkar ve bir kez duyurulur. Davranış değişmez (`ListedenDoldur.tsx`: süre `mesguldeBekliyor`a bağlı,
// tür değişimi yalnız çıkmış satırı kaldırır).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { etiketAdi } from '@/features/canta/canta';
import { t } from '@/i18n';

import { ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const ciz = (esyalar: [] | null, onBosBasla: (t: string[]) => void, mesgul = false) => (
  <ListedenDoldur
    geziAdi="Bolu"
    esyalar={esyalar}
    ozelKategoriler={[]}
    maddeler={[]}
    turler={['sehir', 'kamp']}
    mesgul={mesgul}
    onGeri={jest.fn()}
    onTurDegistir={jest.fn()}
    onListemeGit={jest.fn()}
    onEkle={jest.fn()}
    onBosBasla={onBosBasla}
  />
);
const dustuMetinleri = () => screen.queryAllByText(t('canta.doldur.gecisDustu'));

describe('#1377 KK3 süre dolmadan tür değişirse', () => {
  it('alt boş ve meşgul kalırsa süre dolunca satır bir kez çıkar, bir kez duyurulur; geçiş olmaz', () => {
    jest.useFakeTimers();
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const duyurular = () => duyur.mock.calls.filter(([m]) => m === t('canta.doldur.gecisDustu')).length;
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(screen.getByText(t('canta.doldur.bosBasla')), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(dustuMetinleri()).toHaveLength(0);

    // 1. saniyede bir tür kaldırılır; bir tür seçili, alt hâlâ boş ve meşgul.
    fireEvent.press(screen.getAllByRole('checkbox', { name: etiketAdi('kamp') })[0]);
    ekran.rerender(ciz([], onBosBasla, true));
    expect(dustuMetinleri()).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(999);
    });
    expect(dustuMetinleri()).toHaveLength(0);

    // Süre (ilk basıştan 2 sn) dolar: tek satır, tek duyuru.
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(dustuMetinleri()).toHaveLength(1);
    expect(duyurular()).toBe(1);

    // Sonraki çizimler ve meşgulün bitmesi satırı çoğaltmaz, yeniden duyurmaz, geç geçiş yapmaz.
    ekran.rerender(ciz([], onBosBasla, true));
    ekran.rerender(ciz([], onBosBasla, false));
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(dustuMetinleri()).toHaveLength(1);
    expect(duyurular()).toBe(1);
    expect(onBosBasla).not.toHaveBeenCalled();
  });
});
