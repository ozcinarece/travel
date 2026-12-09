// #869 madde 4 (UX önerileri kanvası `Profil_v41_BosHaller` C): gezi türü çoklu seçicisinin açık hali — alt çekmece, başlık ve
// not, "Her gezi" + 8 pt ayraç + `ETIKETLER` sırasıyla 8 tür (uzun ad), satır en az 48, onay kutusu 22, Gece dolu "Tamam"; seçim kuralı.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ETIKETLER, geziTuruDokunus } from '@/features/canta/canta';

import { GeziTuruSecici } from '../GeziTuruSecici';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

describe('#869 madde 4 seçim kuralı', () => {
  it('"Her gezi" diğerlerini temizler; tür seçilince "Her gezi" kalkar; tür kalmazsa "Her gezi"; sonuç ETIKETLER sırasında', () => {
    expect(geziTuruDokunus(['kamp', 'araba'], null)).toEqual([]);
    expect(geziTuruDokunus([], null)).toEqual([]);
    expect(geziTuruDokunus([], 'araba')).toEqual(['araba']);
    expect(geziTuruDokunus(['araba'], 'kamp')).toEqual(['kamp', 'araba']);
    expect(geziTuruDokunus(['kamp', 'araba'], 'kamp')).toEqual(['araba']);
    expect(geziTuruDokunus(['araba'], 'araba')).toEqual([]);
  });
});

function Sarici({ ilk = [] as string[], onKapat = () => {} }) {
  const [secili, setSecili] = useState<string[]>(ilk);
  return <GeziTuruSecici acik secili={secili} onDegistir={setSecili} onKapat={onKapat} />;
}

const kutu = (ad: string) => screen.getByRole('checkbox', { name: ad });
const isaretli = () =>
  screen
    .getAllByRole('checkbox')
    .filter((c) => c.props.accessibilityState?.checked)
    .map((c) => c.props.accessibilityLabel);

describe('#869 madde 4 çekmece', () => {
  it('başlık (header) ve not; "Her gezi", ayraç, 8 tür uzun adla ETIKETLER sırasında; ölçüler kanvastan', () => {
    render(<Sarici ilk={['kamp', 'araba']} />);
    expect(screen.getByRole('header', { name: 'Gezi türü' })).toHaveStyle({ fontSize: 18, letterSpacing: -0.3 });
    expect(screen.getByText('Birden çok tür seçebilirsin.')).toHaveStyle({ fontSize: 13, color: '#4a5274' });
    expect(screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel)).toEqual([
      'Her gezi',
      'Şehir',
      'Deniz tatili',
      'Kamp',
      'Kaplıca',
      'Kış ve kayak',
      'Doğa yürüyüşü',
      'Yurt dışı',
      'Araba yolculuğu',
    ]);
    expect(ETIKETLER).toHaveLength(8);
    expect(screen.getByTestId('gezi-turu-ayrac')).toHaveStyle({ height: 8, marginHorizontal: -16, backgroundColor: '#f1f3f8' });
    expect(kutu('Şehir')).toHaveStyle({ minHeight: 48, borderBottomWidth: 1, borderBottomColor: '#E4E7EE' });
    expect(StyleSheet.flatten(kutu('Araba yolculuğu').props.style).borderBottomWidth).toBeUndefined();
    expect(screen.getByTestId('gezi-turu-sehir-kutu')).toHaveStyle({ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#C3C8D4' });
    expect(screen.getByTestId('gezi-turu-kamp-kutu')).toHaveStyle({ width: 22, height: 22, backgroundColor: '#152a6b' });
    expect(screen.getByText('Kamp')).toHaveStyle({ fontSize: 16, fontFamily: 'Figtree_600SemiBold' });
    expect(screen.getByText('Şehir')).toHaveStyle({ fontSize: 16, fontFamily: 'Figtree_400Regular' });
    const tamam = screen.getByTestId('gezi-turu-tamam');
    expect(tamam).toHaveStyle({ minHeight: 48, borderRadius: 24, backgroundColor: '#152a6b' });
    expect(screen.getByText('Tamam')).toHaveStyle({ color: '#ffffff', fontSize: 15 });
    expect(screen.queryByText('Vazgeç')).toBeNull();
  });

  it('dokunuş anında yazılır: tür "Her gezi"yi kaldırır, "Her gezi" türleri temizler, son tür kalkınca "Her gezi"; Tamam kapatır', () => {
    const kapat = jest.fn();
    render(<Sarici onKapat={kapat} />);
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(kutu('Deniz tatili'));
    fireEvent.press(kutu('Şehir'));
    expect(isaretli()).toEqual(['Şehir', 'Deniz tatili']);
    fireEvent.press(kutu('Her gezi'));
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(kutu('Kamp'));
    fireEvent.press(kutu('Kamp'));
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(screen.getByTestId('gezi-turu-tamam'));
    expect(kapat).toHaveBeenCalledTimes(1);
  });
});

describe('#1197 KK3 · KK4 büyük yazı boyutu', () => {
  it('çekmece en çok ekranın %85\'i; tür listesi kayan alanda, başlık ve "Tamam" onun dışında (sabit)', () => {
    render(<Sarici />);
    const liste = screen.getByTestId('gezi-turu-liste');
    expect(liste.type).toBe('RCTScrollView');
    expect(StyleSheet.flatten(liste.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1, marginHorizontal: -16 });
    // Bütün seçenekler listenin içinde; başlık ve Tamam dışında.
    expect(within(liste).getAllByRole('checkbox')).toHaveLength(ETIKETLER.length + 1);
    expect(within(liste).queryByRole('header')).toBeNull();
    expect(within(liste).queryByTestId('gezi-turu-tamam')).toBeNull();
    // Kayan alanı taşıyan çekmece kutusu %85 ile sınırlı; Tamam aynı kutuda, listeden sonra.
    let kutu = liste.parent;
    while (kutu && StyleSheet.flatten(kutu.props.style)?.maxHeight === undefined) kutu = kutu.parent;
    expect(StyleSheet.flatten(kutu!.props.style).maxHeight).toBe('85%');
    expect(within(kutu!).getByTestId('gezi-turu-tamam')).toBeTruthy();
    expect(within(kutu!).getByRole('header', { name: 'Gezi türü' })).toBeTruthy();
  });
});

// #822 KK-ek: Jest'te yerleşim motoru yok. Büyük yazı ölçeğini (375 × 667 ekran, fontScale 1 ve 2) çizilen ağacın kendi
// stilleriyle canlandıran küçük bir sütun yerleşimi: sabit `height` olduğu gibi, metin satırı `fontSize × 1,3 × ölçek`
// (sığmayan metin alt satıra kayar), dolgu, kenar boşluğu ve `gap` toplanır. Taşma yalnız `flexShrink > 0` çocuklardan
// düşülür (Yoga'da `flexShrink` varsayılanı 0); çekmece en çok `maxHeight` kadar, ekranın altına yaslı. `minHeight` alt sınırdır
// (#1262); satır (`row`) içindeki metin, sabit genişlikli kardeşleri ve `gap` düşülmüş genişlikte kırılır. Sınırlar: `flexBasis`
// ve mutlak konumlu çocuklar modellenmez; bunlar çekmeceye eklenirse model güncellenmeli.
const EKRAN = { genislik: 375, yukseklik: 667 };
type Dugum = ReactTestInstance;
type Stil = Record<string, unknown>;
const stil = (d: Dugum): Stil => (StyleSheet.flatten(d.props.style) ?? {}) as Stil;
const sayi = (v: unknown) => (typeof v === 'number' ? v : 0);
const ustDolgu = (st: Stil) => sayi(st.paddingTop ?? st.paddingVertical ?? st.padding);
const dikeyDolgu = (st: Stil) => ustDolgu(st) + sayi(st.paddingBottom ?? st.paddingVertical ?? st.padding);
const dikeyBosluk = (st: Stil) => sayi(st.marginTop ?? st.marginVertical ?? st.margin) + sayi(st.marginBottom ?? st.marginVertical ?? st.margin);
const yatayDolgu = (st: Stil) => sayi(st.paddingLeft ?? st.paddingHorizontal ?? st.padding) + sayi(st.paddingRight ?? st.paddingHorizontal ?? st.padding);

/** Bileşen sarmalayıcılarını atlayarak doğrudan yerel (host) çocuklar. */
function yerelCocuklar(d: Dugum): Dugum[] {
  return d.children.flatMap((c) => (typeof c === 'string' ? [] : typeof c.type === 'string' ? [c] : yerelCocuklar(c)));
}
function metin(d: Dugum): string {
  return d.children.map((c) => (typeof c === 'string' ? c : metin(c))).join('');
}
/** Kendi doğal yüksekliği (dış boşluk hariç); kaydırıcı için içerik yüksekliği. */
function dogal(d: Dugum, en: number, olcek: number): number {
  const st = stil(d);
  if (typeof st.height === 'number') return st.height;
  if ((d.type as unknown) === 'Text') {
    const boy = sayi(st.fontSize ?? 14) * olcek;
    const satir = Math.max(1, Math.ceil((metin(d).length * boy * 0.55) / en));
    return satir * boy * 1.3;
  }
  const ic = en - yatayDolgu(st);
  const cocuklar = yerelCocuklar(d);
  const enAz = sayi(st.minHeight);
  if (st.flexDirection === 'row') {
    const sabit = cocuklar.reduce((a, c) => a + sayi(stil(c).width), 0) + sayi(st.gap) * Math.max(0, cocuklar.length - 1);
    const boylar = cocuklar.map((c) => dogal(c, typeof stil(c).width === 'number' ? sayi(stil(c).width) : ic - sabit, olcek) + dikeyBosluk(stil(c)));
    return Math.max(enAz, dikeyDolgu(st) + Math.max(0, ...boylar));
  }
  const boylar = cocuklar.map((c) => dogal(c, ic, olcek) + dikeyBosluk(stil(c)));
  return Math.max(enAz, dikeyDolgu(st) + boylar.reduce((a, b) => a + b, 0) + sayi(st.gap) * Math.max(0, cocuklar.length - 1));
}

describe('#822 KK-ek · büyük yazı ölçeğinde çekmece', () => {
  it('fontScale 2\'de başlık büyür, çekmece %85\'te kalır; liste küçülüp kayar ama en az iki satır görünür; "Tamam" kayan alanın dışında, ekranda', () => {
    render(<Sarici ilk={['kamp']} />);
    const liste = screen.getByTestId('gezi-turu-liste');
    const tamam = screen.getByTestId('gezi-turu-tamam');
    let bulunan: Dugum | null = liste.parent;
    while (bulunan && stil(bulunan).maxHeight === undefined) bulunan = bulunan.parent;
    expect(bulunan).not.toBeNull();
    const kutu = bulunan as Dugum;
    const kst = stil(kutu);
    const sinir = (parseFloat(String(kst.maxHeight)) / 100) * EKRAN.yukseklik;
    const ic = EKRAN.genislik - yatayDolgu(kst);

    // Çekmece ekranın altına yaslı (perde `justifyContent: flex-end`).
    let perde: Dugum | null = kutu.parent;
    while (perde && (typeof perde.type !== 'string' || stil(perde).justifyContent === undefined)) perde = perde.parent;
    expect(perde).not.toBeNull();
    expect(stil(perde as Dugum).justifyContent).toBe('flex-end');

    // Çekmecenin yerel çocukları: tutamaç, başlık bloğu, liste, en sonda "Tamam". Yalnız liste küçülebilir.
    const cocuklar = yerelCocuklar(kutu);
    const listeSira = cocuklar.indexOf(liste);
    expect(listeSira).toBeGreaterThan(-1);
    expect(cocuklar.indexOf(tamam)).toBe(cocuklar.length - 1);
    expect(cocuklar.filter((c) => sayi(stil(c).flexShrink) > 0).map((c) => c.props.testID)).toEqual(['gezi-turu-liste']);

    // Yoga gibi: doğal toplam sınırı aşarsa taşma yalnız listeden düşülür.
    const yerlesim = (olcek: number) => {
      const boylar = cocuklar.map((c) => dogal(c, ic, olcek) + dikeyBosluk(stil(c)));
      const toplam = dikeyDolgu(kst) + boylar.reduce((a, b) => a + b, 0);
      const listeIcerik = dogal(liste, ic, olcek);
      return {
        ustBlok: boylar.slice(0, listeSira).reduce((a, b) => a + b, 0),
        toplam,
        listeIcerik,
        listeGorunen: listeIcerik - Math.max(0, toplam - sinir),
      };
    };
    const normal = yerlesim(1);
    const buyuk = yerlesim(2);

    // Ölçek gerçekten etkili: başlık bloğu belirgin büyür, liste için kalan yer azalır.
    expect(buyuk.ustBlok).toBeGreaterThan(normal.ustBlok * 1.4);
    expect(buyuk.listeGorunen).toBeLessThan(normal.listeGorunen);
    // Büyük yazıda çekmece %85'e sığmaz; liste kayar ama en az iki satır (2 × 48) görünür kalır.
    expect(buyuk.toplam).toBeGreaterThan(sinir);
    expect(buyuk.listeGorunen).toBeLessThan(buyuk.listeIcerik);
    expect(buyuk.listeGorunen).toBeGreaterThanOrEqual(48 * 2);
    // "Tamam" son çocuk, küçülmez ve liste görünür yüksekliği pozitif: çekmece %85 sınırında ve ekranın altına yaslı
    // olduğundan "Tamam"ın tamamı çekmecenin iç alanında, yani ekranda kalır.
    const tamamUst = ustDolgu(kst) + buyuk.ustBlok + buyuk.listeGorunen + sayi(stil(tamam).marginTop);
    expect(EKRAN.yukseklik - sinir + tamamUst).toBeGreaterThanOrEqual(EKRAN.yukseklik * 0.15);
  });
});

describe('#1262 satır metinle büyür', () => {
  const satirlar = () => [screen.getByTestId('gezi-turu-her'), ...ETIKETLER.map((e) => screen.getByTestId(`gezi-turu-${e}`))];
  // Satırın iç genişliği: ekran eksi çekmece kutusunun yatay dolgusu.
  const icGenislik = () => {
    let kutu: Dugum | null = screen.getByTestId('gezi-turu-liste').parent;
    while (kutu && stil(kutu).maxHeight === undefined) kutu = kutu.parent;
    return EKRAN.genislik - yatayDolgu(stil(kutu as Dugum));
  };

  it('KK1: sabit yükseklik yok, en az 48; ad kesilmiyor (numberOfLines yok), onay kutusu satır ortasında', () => {
    render(<Sarici ilk={['kamp']} />);
    for (const satir of satirlar()) {
      const st = stil(satir);
      expect(st.height).toBeUndefined();
      expect(st.minHeight).toBe(48);
      expect(st.alignItems).toBe('center');
      const ad = within(satir).getByText(metin(satir));
      expect(ad.props.numberOfLines).toBeUndefined();
      expect(stil(ad).flex).toBe(1);
    }
  });

  it('KK2: fontScale 1\'de satır 48; fontScale 2\'de 48\'den uzun ve metnin tamamını taşıyor', () => {
    render(<Sarici ilk={['kamp']} />);
    const en = icGenislik();
    for (const satir of satirlar()) {
      expect(dogal(satir, en, 1)).toBe(48);
      const buyuk = dogal(satir, en, 2);
      expect(buyuk).toBeGreaterThan(48);
      // Satır, metnin model yüksekliği + dikey dolgudan kısa değil: ad kırpılmaz.
      const ad = yerelCocuklar(satir).find((c) => (c.type as unknown) === 'Text') as Dugum;
      const kutuEn = sayi(stil(yerelCocuklar(satir)[0]).width);
      expect(buyuk).toBeGreaterThanOrEqual(dogal(ad, en - kutuEn - sayi(stil(satir).gap), 2) + dikeyDolgu(stil(satir)));
    }
  });

  it('KK2 (#1280 KK3): gerçek ekran genişliğinde (375) fontScale 3\'te sığmayan ad alt satıra geçer, satır onunla uzar', () => {
    render(<Sarici ilk={['kamp']} />);
    const satir = screen.getByTestId('gezi-turu-araba');
    const en = icGenislik();
    const ad = yerelCocuklar(satir).find((c) => (c.type as unknown) === 'Text') as Dugum;
    const adEn = en - sayi(stil(yerelCocuklar(satir)[0]).width) - sayi(stil(satir).gap);
    // Tek satırın model yüksekliği: Figtree 16 × 3 × 1,3. "Araba yolculuğu" 375 genişlikte fontScale 3'te en az iki satır.
    const tekSatir = sayi(stil(ad).fontSize) * 3 * 1.3;
    expect(dogal(ad, adEn, 3)).toBeGreaterThanOrEqual(tekSatir * 2);
    expect(dogal(satir, en, 3)).toBeGreaterThanOrEqual(tekSatir * 2 + dikeyDolgu(stil(satir)));
  });
});

describe('#1280 KK2 "Tamam" metinle büyür', () => {
  const icGenislik = () => {
    let kutu: Dugum | null = screen.getByTestId('gezi-turu-liste').parent;
    while (kutu && stil(kutu).maxHeight === undefined) kutu = kutu.parent;
    return EKRAN.genislik - yatayDolgu(stil(kutu as Dugum));
  };

  it('sabit yükseklik yok, en az 48 ve dikey dolgu; metin kesilmiyor', () => {
    render(<Sarici ilk={['kamp']} />);
    const st = stil(screen.getByTestId('gezi-turu-tamam'));
    expect(st.height).toBeUndefined();
    expect(st.minHeight).toBe(48);
    expect(sayi(st.paddingVertical)).toBeGreaterThan(0);
    expect(screen.getByText('Tamam').props.numberOfLines).toBeUndefined();
  });

  it('fontScale 1\'de 48; fontScale 3\'te 48\'den uzun ve metnin tamamını dolguyla taşıyor', () => {
    render(<Sarici ilk={['kamp']} />);
    const tamam = screen.getByTestId('gezi-turu-tamam');
    const metinDugum = screen.getByText('Tamam') as unknown as Dugum;
    const en = icGenislik();
    expect(dogal(tamam, en, 1)).toBe(48);
    const buyuk = dogal(tamam, en, 3);
    expect(buyuk).toBeGreaterThan(48);
    expect(buyuk).toBeGreaterThanOrEqual(dogal(metinDugum, en, 3) + dikeyDolgu(stil(tamam)));
  });
});
