// #1355 (#1354 takibi): "Boş başla"nın bekleme yolu.
// KK1: türsüz (bütün tür hapları kaldırılmış) bekleyen dokunuş liste boş gelince uygulanmaz (#817 KK8 3d: "Çantaya geç" pasif).
// KK2: liste geldiğinde eşyalar ekleniyorsa (`mesgul`) dokunuş en çok 2 sn bekler, sonra düşer (geç geçiş yok).
// KK5: `delayPressIn` yalnız web'de; native'de düğmeye bilinmeyen prop gitmez.
// KK4: `Sekme` kullanan her ekran sekmeleri `SekmeSatiri`nın `tablist` kabıyla sarar.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import type { ReactTestInstance } from 'react-test-renderer';

import { Sekme, SekmeSatiri } from '@/components/ortak/Sekme';
import { etiketAdi, type Esya } from '@/features/canta/canta';
import { t } from '@/i18n';

import { BOS_BASLA_BEKLEME_MS, ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

afterEach(() => {
  jest.useRealTimers();
});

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
const sehirHapi = () => screen.getByRole('checkbox', { name: etiketAdi('sehir') });

describe('#1355 KK1 türsüz "Boş başla" bekleme yolunda da pasif', () => {
  it('yüklenirken bütün türler kaldırılıp basılırsa liste boş gelince çantaya geçilmez; sonra tür seçilse de geç geçiş yok', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent.press(sehirHapi());
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([], onBosBasla));
    // 3d: "Çantaya geç" pasif, ipucu görünür; bekleyen dokunuş uygulanmadı.
    expect(screen.getByText(t('canta.doldur.enAzBirTur'))).toBeTruthy();
    expect(onBosBasla).not.toHaveBeenCalled();
    // Dokunuş düştü: tür yeniden seçilince kendiliğinden geçilmez.
    fireEvent.press(sehirHapi());
    expect(onBosBasla).not.toHaveBeenCalled();
  });

  it('tür seçiliyken aynı yol uygulanır (koruma: süzgeç türlü dokunuşu düşürmez)', () => {
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([], onBosBasla));
    expect(onBosBasla).toHaveBeenCalledTimes(1);
    expect(onBosBasla).toHaveBeenLastCalledWith(['sehir']);
  });
});

describe('#1355 KK2 uzun `mesgul` sonrası geç geçiş yok', () => {
  it(`mesgul ${BOS_BASLA_BEKLEME_MS} ms'den uzun sürerse saklanan dokunuş düşer`, () => {
    jest.useFakeTimers();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(BOS_BASLA_BEKLEME_MS - 500);
    });
    // Arada yeniden çizim süreyi uzatmaz.
    ekran.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(501);
    });
    ekran.rerender(ciz([], onBosBasla, false));
    expect(onBosBasla).not.toHaveBeenCalled();
  });

  it(`mesgul ${BOS_BASLA_BEKLEME_MS} ms içinde biterse dokunuş uygulanır`, () => {
    jest.useFakeTimers();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    ekran.rerender(ciz([], onBosBasla, true));
    act(() => {
      jest.advanceTimersByTime(BOS_BASLA_BEKLEME_MS - 1);
    });
    ekran.rerender(ciz([], onBosBasla, false));
    expect(onBosBasla).toHaveBeenCalledTimes(1);
  });
});

describe('#1355 KK2 tür değişiminden sonra geç geçiş yok', () => {
  it('mesgul sürerken tür seçilip liste dolarsa dokunuş düşer; sonra tür kaldırılınca kendiliğinden geçilmez', () => {
    jest.useFakeTimers();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const kamp: Esya = { id: 'e1', ad: 'Çadır', kategori: 'kamp', kategori_id: null, etiketler: ['kamp'], created_at: '2026-11-30T10:00:00Z' };
    const ekran = render(ciz(null, onBosBasla));
    fireEvent(bosBasla(), 'pressIn');
    // Liste geldi, şehre uyan eşya yok (alt boş), eşyalar ekleniyor.
    ekran.rerender(ciz([kamp], onBosBasla, true));
    // Aynı adla birden çok öğe çıkabiliyor; ilki tür hapı (mutasyonla doğrulandı: düzeltme kaldırılınca test düşüyor).
    const kampHapi = () => screen.getAllByRole('checkbox', { name: etiketAdi('kamp') })[0];
    fireEvent.press(kampHapi());
    ekran.rerender(ciz([kamp], onBosBasla, false));
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    fireEvent.press(kampHapi());
    expect(onBosBasla).not.toHaveBeenCalled();
  });
});

describe('#1355 KK5 `delayPressIn` yalnız web\'de', () => {
  it('native: "Boş başla" düğmesinde `delayPressIn` yok', () => {
    render(ciz(null, jest.fn()));
    for (let n: ReactTestInstance | null = bosBasla(); n; n = n.parent) expect(n.props.delayPressIn).toBeUndefined();
  });
});

/** `src` altındaki .tsx dosyaları (testler hariç). */
function tsxDosyalari(kok: string): string[] {
  return readdirSync(kok).flatMap((ad) => {
    const yol = join(kok, ad);
    if (statSync(yol).isDirectory()) return ad === '__tests__' ? [] : tsxDosyalari(yol);
    return ad.endsWith('.tsx') ? [yol] : [];
  });
}

describe('#1355 KK4 `Sekme`ler `tablist` kabında', () => {
  it('SekmeSatiri: sekmeler `tablist` rolündeki kabın içinde', () => {
    render(
      <SekmeSatiri etiket="Bölümler">
        <Sekme baslik="A" secili onPress={jest.fn()} />
        <Sekme baslik="B" secili={false} onPress={jest.fn()} />
      </SekmeSatiri>,
    );
    // Kap (yatay ScrollView) kendisi odaklanmaz; RNTL'nin `getByRole`'ü onu görmez, adından bulunur.
    const liste = screen.getByLabelText('Bölümler');
    expect(liste.props.accessibilityRole).toBe('tablist');
    expect(within(liste).getAllByRole('tab')).toHaveLength(2);
  });

  // Metin koruması: yeni bir ekran `Sekme`yi kapsız kullanırsa düşer (kabın gerçekten sardığını yukarıdaki test sınar).
  it('`<Sekme` kullanan her ekran `SekmeSatiri` (ya da kendi `tablist` kabını) kullanır', () => {
    const kok = join(__dirname, '../../..');
    const kullananlar = tsxDosyalari(kok).filter((f) => /<Sekme\s/.test(readFileSync(f, 'utf8')) && !f.endsWith(join('ortak', 'Sekme.tsx')));
    // KategoriSekmeleri, SehirRehberi, HaritaListe, kaydettiklerim (#1355 KK4'ün saydıkları) en azından.
    expect(kullananlar.length).toBeGreaterThanOrEqual(4);
    const kapsiz = kullananlar.filter((f) => {
      const kod = readFileSync(f, 'utf8');
      return !kod.includes('<SekmeSatiri') && !kod.includes('accessibilityRole="tablist"') && !kod.includes('role="tablist"');
    });
    expect(kapsiz).toEqual([]);
  });
});
