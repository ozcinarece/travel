// #1159 KK6: Listemden doldur'da liste yüklenirken "Boş başla"ya başlayan dokunuş kaybolmaz — liste boş gelip düğme "Çantaya
// geç"e dönse de "Boş başla" olarak uygulanır. KK5: `Sekme`, `SeyahatMenusu`, `CantaSekmeleri` ve Hızlı ekle kutuları seçimi
// `aria-*` ile verir (react-native-web `accessibilityState`'i DOM'a yazmaz, `aria-*`'yı yazar).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import type { Esya } from '@/features/canta/canta';
import { t } from '@/i18n';

import { Sekme } from '@/components/ortak/Sekme';
import { SeyahatMenusu } from '@/components/ui/SeyahatMenusu';

import { CantaSekmeleri } from '../CantaParcalari';
import { HizliEkle, type YeniEsya } from '../HizliEkle';
import { ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

const esya = (id: string, ad: string): Esya => ({ id, ad, kategori: 'elektronik', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' });

describe('#1159 KK6 "Boş başla" ilk dokunuşu', () => {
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
  const bosBasla = () => screen.getByText(t('canta.doldur.bosBasla'));

  it('yüklenirken basılıp liste boş gelince (düğme kalktı) "Boş başla" uygulanır, bir kez', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    expect(onBosBasla).not.toHaveBeenCalled();
    ekran.rerender(ciz([], onBosBasla));
    // Düğmenin yerinde artık "Çantaya geç" var; görünüm değişmedi (yeni bir şey çizilmedi).
    expect(screen.queryByText(t('canta.doldur.bosBasla'))).toBeNull();
    expect(screen.getByText(t('canta.doldur.cantayaGec'))).toBeTruthy();
    expect(onBosBasla).toHaveBeenCalledTimes(1);
    expect(onBosBasla).toHaveBeenLastCalledWith(['sehir']);
    ekran.rerender(ciz([], onBosBasla));
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });

  it('yüklenirken basılıp bırakılınca bir kez (onPress), liste gelince yeniden değil', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    fireEvent(bosBasla(), 'pressOut');
    fireEvent.press(bosBasla());
    expect(onBosBasla).toHaveBeenCalledTimes(1);
    ekran.rerender(ciz([], onBosBasla));
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });

  it('yüklenirken basılıp vazgeçilirse (bırakış yok) liste gelince uygulanmaz', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    fireEvent(bosBasla(), 'pressOut');
    ekran.rerender(ciz([], onBosBasla));
    expect(onBosBasla).not.toHaveBeenCalled();
  });

  it('liste dolu gelirse düğme yerinde kalır; dokunuş her zamanki gibi biter (erken uygulanmaz)', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([esya('e1', 'Powerbank')], onBosBasla));
    expect(onBosBasla).not.toHaveBeenCalled();
    fireEvent(bosBasla(), 'pressOut');
    fireEvent.press(bosBasla());
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });

  it('liste geldiğinde eşyalar ekleniyorsa (mesgul) bekler, bitince uygulanır', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true));
    expect(onBosBasla).not.toHaveBeenCalled();
    ekran.rerender(ciz([], onBosBasla, false));
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });

  it('dokunuş yokken liste gelince bir şey olmaz', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    ekran.rerender(ciz([], onBosBasla));
    expect(onBosBasla).not.toHaveBeenCalled();
  });
});

/** Ögenin bileşen ağacında verilen `aria-*` (native'de host görünüme `accessibilityState` olarak iner; web'de DOM'a yazılır). */
const aria = (ad: 'aria-selected' | 'aria-checked') => (oge: ReactTestInstance): unknown => {
  for (let n: ReactTestInstance | null = oge; n; n = n.parent) if (n.props[ad] !== undefined) return n.props[ad];
  return undefined;
};
const ariaSecili = aria('aria-selected');

describe('#1159 KK5 seçim web\'de aria-* ile', () => {
  it('Sekme: seçili olan aria-selected true', () => {
    render(
      <>
        <Sekme baslik="A" secili onPress={jest.fn()} />
        <Sekme baslik="B" secili={false} onPress={jest.fn()} />
      </>,
    );
    expect(screen.getAllByRole('tab').map(ariaSecili)).toEqual([true, false]);
  });

  it('SeyahatMenusu: aktif sekme aria-selected true', () => {
    render(<SeyahatMenusu aktif="program" onSec={jest.fn()} />);
    expect(screen.getAllByRole('tab').map(ariaSecili)).toEqual([false, true, false, false, false]);
  });

  it('Hızlı ekle: "Profilime de kaydet" aria-checked; Benim çantam\'da varsayılan işaretli, dokununca kalkar', () => {
    render(<HizliEkle kip="benim" geziAdi="Bolu" esyalar={[]} ozelKategoriler={[]} mevcutAdlar={[]} mevcutEsyaIdleri={[]} onGeri={jest.fn()} onEsyaEkle={jest.fn<(e: Esya) => Promise<void>>()} onYeniEkle={jest.fn<(y: YeniEsya) => Promise<void>>()} />);
    fireEvent.changeText(screen.getByLabelText(t('canta.hizli.yerTutucu')), 'Test şarj kablosu');
    const kutu = () => screen.getByRole('checkbox', { name: t('canta.hizli.profilime') });
    expect(aria('aria-checked')(kutu())).toBe(true);
    fireEvent.press(kutu());
    expect(aria('aria-checked')(kutu())).toBe(false);
    expect(aria('aria-checked')(screen.getByRole('checkbox', { name: t('canta.hizli.ortaga') }))).toBe(false);
  });

  it('CantaSekmeleri: seçili sekme aria-selected true, diğeri false', () => {
    render(<CantaSekmeleri kip="ortak" benimSayi={1} ortakSayi={2} onSec={jest.fn()} />);
    expect(screen.getAllByRole('tab').map(ariaSecili)).toEqual([false, true]);
    // Native'de aynı seçim (ekran okuyucu) korunur.
    expect(screen.getByRole('tab', { selected: true }).props.accessibilityLabel).toBe(t('canta.v28.sekmeOrtak', { n: 2 }));
  });
});
