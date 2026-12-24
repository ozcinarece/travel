// #725 KK2: tahmini bacaktaki "~" ekran okuyucuda "tilde" diye okunmasın; görünen metin aynı kalır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';

import type { SeciciSecenegi } from '@/features/program/bacakSecimi';
import { t } from '@/i18n';
import { okunurSure } from '@/lib/okunur';
import { BacakSecici, BacakSegmenti } from '@/components/program/BacakSecici';
import { SiralaListesi } from '@/components/program/SiralaListesi';
import { Text } from 'react-native';

const yaklasik = t('harita.yaklasik');

describe('#725 KK2 okunurSure', () => {
  it('hazır gezi bacağı: "~12 dk yürüyüş" → "yaklaşık 12 dakika yürüyüş"', () => {
    const gorunen = t('gezi.yuruyus', { n: t('gezi.tahmini', { n: 12 }) });
    expect(gorunen).toBe('~12 dk yürüyüş');
    expect(okunurSure(gorunen)).toBe(`${yaklasik} ${t('harita.dakika', { n: 12 })} yürüyüş`);
    expect(okunurSure(gorunen)).not.toContain('~');
  });
  it('Plan ve Program bacağı: "~6 dk · 450 m" tilde olmadan, mesafe aynı', () => {
    expect(okunurSure('~6 dk · 450 m')).toBe(`${yaklasik} ${t('harita.dakika', { n: 6 })} · 450 m`);
  });
  it('saatli süre: "~1 sa 10 dk" → "yaklaşık 1 saat 10 dakika"; "hesaplanıyor…" ve km aynı', () => {
    expect(okunurSure('~1 sa 10 dk')).toBe(`${yaklasik} ${t('harita.saat', { n: 1 })} ${t('harita.dakika', { n: 10 })}`);
    expect(okunurSure(t('program.liste.hesaplaniyor'))).toBe(t('program.liste.hesaplaniyor'));
    expect(okunurSure('1,2 km')).toBe('1,2 km');
  });
  it('kestirimsiz bacakta "yaklaşık" eklenmez', () => {
    expect(okunurSure(t('gezi.arac', { n: 9 }))).toBe(`${t('harita.dakika', { n: 9 })} araçla`);
  });
});

describe('#725 KK2 bacak seçicisi', () => {
  const secenekler: SeciciSecenegi[] = [
    { mod: 'yurume', dk: 12, kestirim: true, secili: true, pasif: false },
    { mod: 'araba', dk: null, kestirim: false, secili: false, pasif: false },
    { mod: 'toplu', dk: null, kestirim: false, secili: false, pasif: true },
  ];
  it.each([
    ['BacakSecici', () => <BacakSecici baslik="1 → 2" secenekler={secenekler} onSec={() => undefined} />],
    ['BacakSegmenti', () => <BacakSegmenti mesafe="900 m" secenekler={secenekler} onSec={() => undefined} />],
  ])('%s: "~12 dk" sözle, süre gelirken "hesaplanıyor…", toplu "yakında"', (_ad, ciz) => {
    const r = render(ciz());
    expect(r.getByLabelText(`${t('program.bacak.yurume')}, ${yaklasik} ${t('harita.dakika', { n: 12 })}`)).toBeTruthy();
    expect(r.getByLabelText(`${t('program.bacak.araba')}, ${t('program.liste.hesaplaniyor')}`)).toBeTruthy();
    expect(r.getByLabelText(`${t('program.bacak.toplu')}, ${t('program.bacak.yakinda')}`)).toBeTruthy();
    expect(r.queryByText(/~12 dk/)).toBeTruthy();
  });
});

describe('#725 KK2 Program sıralama listesi bacak hapı', () => {
  it('"~6 dk · 450 m" → "Yürüyerek yaklaşık 6 dakika, 450 m"; araçta "Araçla"', () => {
    const satirlar = [
      { id: 'a', ad: 'Müze', saat: '09:30', alt: 'Müze · 1 sa', numara: 1 },
      { id: 'b', ad: 'Park', saat: '10:42', alt: 'Park · 1 sa', numara: 2, bacak: { metin: '~6 dk · 450 m', ikon: 'yurume' as const, id: 'a>b' } },
      { id: 'c', ad: 'Kafe', saat: '12:00', alt: 'Kafe · 1 sa', numara: 3, bacak: { metin: '9 dk · 3,2 km', ikon: 'araba' as const, id: 'b>c' } },
    ];
    const r = render(<SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={() => undefined} />);
    expect(r.getByLabelText(`${t('plan.bacakYuru')} ${yaklasik} ${t('harita.dakika', { n: 6 })}, 450 m`)).toBeTruthy();
    expect(r.getByLabelText(`${t('plan.bacakArac')} ${t('harita.dakika', { n: 9 })}, 3,2 km`)).toBeTruthy();
    expect(r.getByText('~6 dk · 450 m')).toBeTruthy();
  });
});
