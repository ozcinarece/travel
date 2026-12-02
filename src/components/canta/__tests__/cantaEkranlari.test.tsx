// #800 Çanta v20 Parça 1 (UX önerileri kanvası `Canta_v20_Aktar` · `Canta_v20_Benim` · `Canta_v20_EsyaEkle`): listeden doldur (KK5),
// benim çantam (KK6), eşya ekle sayfası (KK4); onay daireleri checkbox rolüyle (KK11).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import type { CantaMaddesi, Esya, UyanEsya } from '@/features/canta/canta';

import { BenimCantam } from '../BenimCantam';
import { CantaBandi, CantaBasligiV28, CantaSekmeleri } from '../CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from '../EsyaSayfasi';
import { ListedenDoldur } from '../ListedenDoldur';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

let n = 0;
const esya = (ad: string, kategori: string, etiketler: string[] = []): Esya => ({ id: `e${++n}`, ad, kategori, kategori_id: null, etiketler, created_at: '2026-11-30T10:00:00Z' });
const madde = (ad: string, kategori: string, cantada: boolean, esya_id: string | null = null): CantaMaddesi => ({
  id: `m-${ad}`,
  trip_id: 't1',
  kapsam: 'kisisel',
  sahip_id: 'ben',
  ad,
  kategori,
  kategori_id: null,
  cantada,
  getiren_id: null,
  esya_id,
  created_at: '2026-11-30T10:00:00Z',
});
/** Gezi etiketi hapı (adı tam eşleşen checkbox; satır etiketleri de aynı adları içerir). */
const hap = (ad: string) => {
  const h = screen.getAllByRole('checkbox').find((x) => x.props.accessibilityLabel === ad);
  if (!h) throw new Error(`hap yok: ${ad}`);
  return h;
};

const LISTE = [
  esya('Telefon şarj aleti', 'elektronik'),
  esya('Powerbank', 'elektronik'),
  esya('Araç içi telefon tutucu', 'elektronik', ['araba']),
  esya('Uyku tulumu', 'kamp_ekipmani', ['kamp']),
  esya('Kafa lambası', 'kamp_ekipmani', ['kamp', 'doga']),
  esya('Termos', 'kamp_ekipmani', ['kamp', 'araba']),
  esya('Diş fırçası ve macun', 'kisisel_bakim'),
  esya('Mayo', 'kiyafet', ['deniz', 'kaplica']),
  esya('Şnorkel', 'plaj', ['deniz']),
];

describe('#800 KK5 Listemden doldur', () => {
  const ciz = (maddeler: CantaMaddesi[] = [], esyalar: Esya[] = LISTE) => {
    const onEkle = jest.fn<(e: UyanEsya[], t: string[]) => void>();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    const onTurDegistir = jest.fn<(t: string[]) => void>();
    const onListemeGit = jest.fn();
    render(
      <ListedenDoldur
        geziAdi="Kazdağları hafta sonu"
        esyalar={esyalar}
        ozelKategoriler={[]}
        maddeler={maddeler}
        turler={['kamp', 'araba']}
        mesgul={false}
        onGeri={() => {}}
        onTurDegistir={onTurDegistir}
        onListemeGit={onListemeGit}
        onEkle={onEkle}
        onBosBasla={onBosBasla}
      />,
    );
    return { onEkle, onBosBasla, onTurDegistir, onListemeGit };
  };

  it('başlık, "Bu gezi ne tür?" (kayıtlı türler seçili ve önde), uyan eşyalar işaretli; satır altında eşleşen etiketler', () => {
    ciz();
    expect(screen.getByText('Kazdağları hafta sonu')).toBeTruthy();
    expect(screen.getByText('Listemden doldur')).toBeTruthy();
    expect(screen.getByText('Bu gezi ne tür?')).toBeTruthy();
    const haplar = screen.getAllByRole('checkbox').filter((h) => ['Kamp', 'Araba yolculuğu', 'Şehir', 'Doğa yürüyüşü'].includes(h.props.accessibilityLabel));
    expect(haplar.slice(0, 2).map((h) => h.props.accessibilityLabel)).toEqual(['Kamp', 'Araba yolculuğu']);
    expect(hap('Kamp').props.accessibilityState).toEqual({ checked: true });
    expect(hap('Şehir').props.accessibilityState).toEqual({ checked: false });
    // Elektronik 3/3, Kamp ekipmanı 3/3, Kişisel bakım 1/1; Mayo ve Şnorkel (deniz) uymaz.
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    expect(screen.getByText('KAMP EKİPMANI')).toBeTruthy();
    expect(screen.getByText('KİŞİSEL BAKIM')).toBeTruthy();
    expect(screen.getAllByText('3/3', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByText('Mayo')).toBeNull();
    expect(screen.getByText('Kamp, Araba yolculuğu')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Termos, Kamp, Araba yolculuğu' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByText('7 eşyayı çantama ekle')).toBeTruthy();
    expect(screen.getByText('Boş başla')).toBeTruthy();
  });

  it('işareti kaldırılan eklenmez; tür değişince liste değişir; ekle seçilenleri ve türü verir', () => {
    const { onEkle } = ciz();
    fireEvent.press(screen.getByRole('checkbox', { name: 'Termos, Kamp, Araba yolculuğu' }));
    expect(screen.getByText('6 eşyayı çantama ekle')).toBeTruthy();
    expect(screen.getByText('2/3', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.getByText('Mayo')).toBeTruthy();
    expect(screen.getByText('8 eşyayı çantama ekle')).toBeTruthy();
    fireEvent.press(screen.getByText('8 eşyayı çantama ekle'));
    const [secilen, turler] = onEkle.mock.calls[0];
    expect(secilen.map((e) => e.ad)).not.toContain('Termos');
    expect(secilen).toHaveLength(8);
    expect(turler).toEqual(['deniz', 'kamp', 'araba']);
  });

  it('çantada olan tekrar listelenmez; Boş başla seçili türü yazar', () => {
    const { onBosBasla } = ciz([madde('Powerbank', 'elektronik', false), madde('Termos', 'kamp_ekipmani', true, LISTE[5].id)]);
    expect(screen.queryByText('Powerbank')).toBeNull();
    expect(screen.queryByText('Termos')).toBeNull();
    expect(screen.getByText('5 eşyayı çantama ekle')).toBeTruthy();
    fireEvent.press(hap('Araba yolculuğu'));
    fireEvent.press(screen.getByText('Boş başla'));
    expect(onBosBasla).toHaveBeenCalledWith(['kamp']);
  });

  it('#806 KK2: tür hapına dokununca seçim hemen yazılır (sabit sırada)', () => {
    const { onTurDegistir } = ciz();
    fireEvent.press(hap('Deniz tatili'));
    expect(onTurDegistir).toHaveBeenLastCalledWith(['deniz', 'kamp', 'araba']);
    fireEvent.press(hap('Kamp'));
    expect(onTurDegistir).toHaveBeenLastCalledWith(['deniz', 'araba']);
  });

  it('#806 KK+T3: eklenecek eşya yoksa "Eklenecek eşya yok", duruma göre metin, "Eşya listeme git" ve "Çantaya geç"', () => {
    // #822 KK2: "Listendeki her şey çantanda." yalnız listedeki her eşya (türü uymayanlar da) çantadayken.
    const hepsi = LISTE.map((e) => madde(e.ad, e.kategori!, false));
    const { onBosBasla, onListemeGit } = ciz(hepsi);
    expect(screen.getByText('Eklenecek eşya yok')).toBeTruthy();
    expect(screen.getByText('Listendeki her şey çantanda.')).toBeTruthy();
    expect(screen.queryByText('Boş başla')).toBeNull();
    fireEvent.press(screen.getByText('Eşya listeme git'));
    expect(onListemeGit).toHaveBeenCalled();
    fireEvent.press(screen.getByText('Çantaya geç'));
    expect(onBosBasla).toHaveBeenCalledWith(['kamp', 'araba']);
  });

  it('#822 KK2 · #817 KK8 (3c): listede eşya var ama seçilen türlere uyan yoksa kutuda yalnız "Bu türlere uyan eşya yok." ve "Eşya listeme git"; tür hapları görünür kalır', () => {
    // Kamp ve araba eşyaları çantada; Mayo ve Şnorkel (deniz) çantada değil ama türe uymuyor.
    const kampAraba = LISTE.filter((e) => !e.etiketler.length || e.etiketler.some((x) => ['kamp', 'araba'].includes(x))).map((e) => madde(e.ad, e.kategori!, false));
    const { onBosBasla } = ciz(kampAraba);
    expect(screen.queryByText('Eklenecek eşya yok')).toBeNull();
    expect(screen.getByText('Bu türlere uyan eşya yok.').props.style).toEqual(expect.objectContaining({ fontSize: 15, color: '#5B6178' }));
    expect(screen.getByText('Eşya listeme git')).toBeTruthy();
    expect(screen.queryByText('En az bir tür seç')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Çantaya geç' }));
    expect(onBosBasla).toHaveBeenCalledWith(['kamp', 'araba']);
    expect(screen.queryByText('Listendeki her şey çantanda.')).toBeNull();
    expect(screen.queryByText('Türü değiştir')).toBeNull();
    // Haplar yerinde: deniz seçilince Mayo ve Şnorkel gelir.
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.getByText('Mayo')).toBeTruthy();
    expect(screen.getByText('2 eşyayı çantama ekle')).toBeTruthy();
  });

  it('#822 KK2: ilk açılış, çanta boş, bütün eşyalar başka türlerde etiketli: "Listendeki her şey çantanda." çıkmaz', () => {
    ciz([], [esya('Mayo', 'kiyafet', ['deniz']), esya('Şnorkel', 'plaj', ['deniz'])]);
    expect(screen.getByText('Bu türlere uyan eşya yok.')).toBeTruthy();
    expect(screen.queryByText('Listendeki her şey çantanda.')).toBeNull();
  });

  it('#817 KK8 (3d): hiç tür seçili değilse kutu yok; "Bu gezi ne tür?" altında "En az bir tür seç" (13 #5B6178), "Çantaya geç" pasif', () => {
    ciz([], [esya('Mayo', 'kiyafet', ['deniz']), esya('Şnorkel', 'plaj', ['deniz'])]);
    // Kayıtlı türler (kamp, araba) kaldırılır.
    fireEvent.press(hap('Kamp'));
    fireEvent.press(hap('Araba yolculuğu'));
    expect(screen.queryByText('Bu türlere uyan eşya yok.')).toBeNull();
    expect(screen.queryByText('Eşya listeme git')).toBeNull();
    expect(screen.getByText('En az bir tür seç').props.style).toEqual(expect.objectContaining({ fontSize: 13, color: '#5B6178' }));
    expect(screen.getByRole('button', { name: 'Çantaya geç' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    // Bir tür seçilince ipucu gider, eşyalar gelir.
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.queryByText('En az bir tür seç')).toBeNull();
    expect(screen.getByText('2 eşyayı çantama ekle')).toBeTruthy();
  });

  it('#817 KK8 (3d): tür seçili değil + eşya listesi boş: kutu yok, ipucu, "Çantaya geç" pasif', () => {
    render(
      <ListedenDoldur geziAdi="Kazdağları hafta sonu" esyalar={[]} ozelKategoriler={[]} maddeler={[]} turler={[]} mesgul={false} onGeri={jest.fn()} onTurDegistir={jest.fn()} onListemeGit={jest.fn()} onEkle={jest.fn()} onBosBasla={jest.fn()} />,
    );
    expect(screen.queryByText('Eşya listen boş.')).toBeNull();
    expect(screen.queryByText('Eşya listeme git')).toBeNull();
    expect(screen.getByText('En az bir tür seç')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Çantaya geç' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  });

  it('#817 KK8 (3d): tür seçili değil + türsüz ("her gezi") eşyalar: liste de yok, "N eşyayı çantama ekle" yerine pasif "Çantaya geç"', () => {
    render(
      <ListedenDoldur
        geziAdi="Kazdağları hafta sonu"
        esyalar={[esya('Telefon şarj aleti', 'elektronik'), esya('Mayo', 'kiyafet', ['deniz'])]}
        ozelKategoriler={[]}
        maddeler={[]}
        turler={[]}
        mesgul={false}
        onGeri={jest.fn()}
        onTurDegistir={jest.fn()}
        onListemeGit={jest.fn()}
        onEkle={jest.fn()}
        onBosBasla={jest.fn()}
      />,
    );
    expect(screen.queryByText('Telefon şarj aleti')).toBeNull();
    expect(screen.queryByText(/eşyayı çantama ekle/)).toBeNull();
    expect(screen.queryByText('Boş başla')).toBeNull();
    expect(screen.getByText('En az bir tür seç')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Çantaya geç' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    // Tür seçilince liste döner.
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.getByText('Telefon şarj aleti')).toBeTruthy();
    expect(screen.getByText('2 eşyayı çantama ekle')).toBeTruthy();
  });

  it('#806 KK+T3: eşya listesi boşsa "Eşya listen boş."', () => {
    ciz([], []);
    expect(screen.getByText('Eşya listen boş.')).toBeTruthy();
  });
});

describe('#800 KK5 eşya listesi okunamazsa', () => {
  it('sonsuz gösterge yerine "Eşya listen açılamadı." ve Tekrar dene', () => {
    const onTekrar = jest.fn();
    render(
      <ListedenDoldur
        geziAdi="Kazdağları hafta sonu"
        esyalar={null}
        esyaHatasi
        onTekrar={onTekrar}
        ozelKategoriler={[]}
        maddeler={[]}
        turler={[]}
        mesgul={false}
        onGeri={() => {}}
        onTurDegistir={() => {}}
        onListemeGit={() => {}}
        onEkle={() => {}}
        onBosBasla={() => {}}
      />,
    );
    expect(screen.getByText('Eşya listen açılamadı.')).toBeTruthy();
    fireEvent.press(screen.getByText('Tekrar dene'));
    expect(onTekrar).toHaveBeenCalled();
  });
});

describe('#800 KK6 · #869 KK8 Benim çantam', () => {
  const maddeler = [
    madde('Telefon şarj aleti', 'elektronik', true),
    madde('Powerbank', 'elektronik', true),
    madde('Araç içi telefon tutucu', 'elektronik', false),
    madde('Uyku tulumu', 'kamp_ekipmani', true),
    madde('Kafa lambası', 'kamp_ekipmani', false),
  ];

  it('ince gri kategori bantları "KATEGORİ x/y", kare onay kutuları checkbox, her satırda "↗ Ortak"; altta "+ Eşya ekle"', () => {
    const onIsaretle = jest.fn<(m: CantaMaddesi) => void>();
    const onOrtaga = jest.fn<(m: CantaMaddesi) => void>();
    const onEsyaEkle = jest.fn();
    render(
      <BenimCantam
        maddeler={maddeler}
        ozelKategoriler={[]}
        ust={null}
        onDoldur={() => {}}
        onIsaretle={onIsaretle}
        onCikar={() => {}}
        onOrtaga={onOrtaga}
        onEsyaEkle={onEsyaEkle}
      />,
    );
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    expect(screen.getByText('KAMP EKİPMANI')).toBeTruthy();
    expect(screen.getByText('2/3', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('1/2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Powerbank' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole('checkbox', { name: 'Kafa lambası' }).props.accessibilityState).toEqual({ checked: false });
    fireEvent.press(screen.getByRole('checkbox', { name: 'Kafa lambası' }));
    expect(onIsaretle).toHaveBeenCalledWith(expect.objectContaining({ ad: 'Kafa lambası', cantada: false }));
    // "↗ Ortak": her satırda, tek dokunuş.
    expect(screen.getAllByText('↗ Ortak')).toHaveLength(5);
    fireEvent.press(screen.getByRole('button', { name: 'Ortak listeye geçir · Uyku tulumu' }));
    expect(onOrtaga).toHaveBeenCalledWith(expect.objectContaining({ ad: 'Uyku tulumu' }));
    // Kaydırınca çıkan düğme ekran okuyucuya da açık.
    expect(screen.getByLabelText('Bu geziden çıkar · Powerbank')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Eşya ekle' }));
    expect(onEsyaEkle).toHaveBeenCalled();
    expect(screen.getByText('+ Eşya ekle')).toBeTruthy();
    // "Profil listenden otomatik doldu" yalnız ilk açılışta (ekran verir).
    expect(screen.queryByText('Profil listenden otomatik doldu')).toBeNull();
    expect(screen.queryByText('Çantan boş')).toBeNull();
    // Eski ⋯ menüsü yok (kanvas r39'da başlıkta yok).
    expect(screen.queryByLabelText('Çanta menüsü')).toBeNull();
  });

  it('"Profil listenden otomatik doldu" verilince altta, "Diğer" grubu en sonda; üstlendiğim ortak eşyada "↗ Ortak" yok', () => {
    const ortak = { ...madde('Çadır', 'kamp_ekipmani', false), id: 'o1', kapsam: 'ortak' as const, sahip_id: null, getiren_id: 'ben' };
    render(
      <BenimCantam
        maddeler={[madde('Şemsiyelik', 'diger', false), madde('Powerbank', 'elektronik', false)]}
        ustlendiklerim={[ortak]}
        ozelKategoriler={[]}
        ust={null}
        otomatikDoldu
        onDoldur={() => {}}
        onIsaretle={() => {}}
        onCikar={() => {}}
        onOrtaga={() => {}}
        onEsyaEkle={() => {}}
      />,
    );
    expect(screen.getByText('Profil listenden otomatik doldu')).toBeTruthy();
    const basliklar = screen.getAllByRole('header').map((h) => h.props.children);
    expect(basliklar).toEqual(['ÜSTLENDİĞİN ORTAK EŞYALAR', 'ELEKTRONİK', 'DİĞER']);
    expect(screen.queryByRole('button', { name: 'Ortak listeye geçir · Çadır' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Çadır' })).toBeTruthy();
  });

  it('#806 KK+T3: boşken "Çantan boş", açıklama ve "Listemden doldur"; KK1: bant alt alanın üstünde', () => {
    const onDoldur = jest.fn();
    render(
      <BenimCantam
        maddeler={[]}
        ozelKategoriler={[]}
        ust={null}
        bant={<CantaBandi metin="Kaydedilemedi" eylem={{ metin: 'Tekrar dene', onPress: () => {} }} />}
        onDoldur={onDoldur}
        onIsaretle={() => {}}
        onCikar={() => {}}
        onOrtaga={() => {}}
        onEsyaEkle={() => {}}
      />,
    );
    expect(screen.getByText('Çantan boş')).toBeTruthy();
    expect(screen.getByText('Listendeki uygun eşyaları tek seferde ekleyebilirsin.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Listemden doldur' }));
    expect(onDoldur).toHaveBeenCalled();
    // Bant kaydırılan listenin içinde değil: alt alanla aynı düzeyde, mutlak konumda (ölçülene kadar 1 + 12 + 52 + 34 = 99, +12).
    expect(screen.getByTestId('canta-bant-yeri').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ position: 'absolute', left: 16, right: 16 }), { bottom: 111 }]));
    expect(screen.getByTestId('canta-bandi')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
  });
});

describe('#822 KK3 bant son satırı örtmez', () => {
  const ekran = (bant: boolean) => (
    <BenimCantam
      maddeler={[madde('Powerbank', 'elektronik', false)]}
      ozelKategoriler={[]}
      ust={null}
      bant={bant ? <CantaBandi metin="Kaydedilemedi" eylem={{ metin: 'Tekrar dene', onPress: () => {} }} /> : null}
      onDoldur={() => {}}
      onIsaretle={() => {}}
      onCikar={() => {}}
      onOrtaga={() => {}}
      onEsyaEkle={() => {}}
    />
  );
  const altBosluk = () => screen.UNSAFE_getByType(ScrollView).props.contentContainerStyle.paddingBottom;
  const olc = (testID: string, height: number) => fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 343, height } } });

  it('bant yokken 130; bant görünürken bandın yüksekliği kadar artar (ölçülene kadar 52, ölçülünce ölçülen)', () => {
    const { rerender } = render(ekran(false));
    expect(altBosluk()).toBe(130);
    // Alt alan 99 (çizgi 1 + 12 + düğme 52 + alt 34): bantsız görünüm değişmez.
    olc('canta-alt-alan', 99);
    expect(altBosluk()).toBe(130);
    rerender(ekran(true));
    // Bant üst kenarı alttan 99 + 12 + 52 = 163: boşluk 130 + 52 = 182, son satır bandın üstünde kalır.
    expect(altBosluk()).toBe(182);
    olc('canta-bant-yeri', 70);
    expect(altBosluk()).toBe(200);
  });

  it('alt güvenli alan büyükse (alan 140) boşluk alanın ve bandın üst kenarına göre: bantsız 140, bantlı 140 + 12 + bant', () => {
    const { rerender } = render(ekran(false));
    olc('canta-alt-alan', 140);
    expect(altBosluk()).toBe(140);
    rerender(ekran(true));
    olc('canta-bant-yeri', 52);
    expect(altBosluk()).toBe(140 + 12 + 52);
  });
});

describe('#822 KK3 Listemden doldur: hata bandı son satırları örtmez', () => {
  it('bant yokken 170; bant görünürken 170 + bant', () => {
    const ciz = (bant: boolean) => (
      <ListedenDoldur
        geziAdi="Kazdağları hafta sonu"
        esyalar={LISTE}
        ozelKategoriler={[]}
        maddeler={[]}
        turler={['kamp']}
        mesgul={false}
        bant={bant ? <CantaBandi metin="Kaydedilemedi" eylem={{ metin: 'Tekrar dene', onPress: () => {} }} /> : null}
        onGeri={() => {}}
        onTurDegistir={() => {}}
        onListemeGit={() => {}}
        onEkle={() => {}}
        onBosBasla={() => {}}
      />
    );
    const dikey = () => screen.UNSAFE_getAllByType(ScrollView).find((x) => !x.props.horizontal)!.props.contentContainerStyle.paddingBottom;
    const { rerender } = render(ciz(false));
    expect(dikey()).toBe(170);
    rerender(ciz(true));
    expect(dikey()).toBe(170 + 52);
    fireEvent(screen.getByTestId('canta-bant-yeri'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 343, height: 60 } } });
    expect(dikey()).toBe(230);
  });
});

describe('#869 KK8 başlık ve sekmeler', () => {
  it('gezi adı, alt satır, "N / M hazır" ve ince çubuk', () => {
    render(<CantaBasligiV28 baslik="Kazdağları hafta sonu" alt="12–13 Aralık · Kamp · Araba yolculuğu" onGeri={() => {}} ilerleme={{ cantada: 6, toplam: 16, oran: 6 / 16 }} />);
    expect(screen.getByRole('header').props.children).toBe('Kazdağları hafta sonu');
    expect(screen.getByText('12–13 Aralık · Kamp · Araba yolculuğu')).toBeTruthy();
    expect(screen.getByText('6 / 16 hazır')).toBeTruthy();
    const cubuk = screen.getByRole('progressbar');
    expect(cubuk.props.accessibilityValue).toEqual({ min: 0, max: 16, now: 6 });
    expect(screen.getByRole('button', { name: 'Geri' })).toBeTruthy();
  });

  it('alt çizgili sekmeler "Benim çantam (N) · Ortak liste (N)": tab rolü, seçili çizgili; sığmazsa birlikte %85e kadar küçülür', () => {
    const onSec = jest.fn();
    render(<CantaSekmeleri kip="benim" benimSayi={16} ortakSayi={5} onSec={onSec} />);
    expect(screen.getByRole('tab', { name: 'Benim çantam (16)' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('tab', { name: 'Ortak liste (5)' }).props.accessibilityState).toEqual({ selected: false });
    const metin = screen.getByText('Ortak liste (5)');
    expect(metin.props.numberOfLines).toBe(1);
    expect(metin.props.minimumFontScale).toBe(0.85);
    fireEvent.press(screen.getByRole('tab', { name: 'Ortak liste (5)' }));
    expect(onSec).toHaveBeenCalledWith('ortak');
  });
});

describe('#869 Eşya düzenle: "Diğer"', () => {
  it('"Diğer" kategorili eşyada Diğer hapı en sonda ve seçili', () => {
    render(<EsyaSayfasi acik onKapat={() => {}} esya={esya('Şemsiyelik', 'diger')} ozelKategoriler={[]} mod="liste" mesgul={false} onKaydet={() => {}} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />);
    const radyolar = screen.getAllByRole('radio');
    expect(radyolar[radyolar.length - 1].props.accessibilityLabel).toBe('Diğer');
    expect(screen.getByRole('radio', { name: 'Diğer' }).props.accessibilityState).toEqual({ selected: true });
  });
});

describe('#800 KK4 Eşya ekle sayfası', () => {
  it('ad ve kategori seçilmeden Kaydet pasif; kategori tek, gezi etiketleri çoklu; Kaydet seçimi verir', () => {
    const onKaydet = jest.fn<(k: EsyaKaydi) => void>();
    render(<EsyaSayfasi acik onKapat={() => {}} ozelKategoriler={[]} mod="liste" mesgul={false} onKaydet={onKaydet} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />);
    expect(screen.getAllByText('Eşya ekle').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Eşyanın adı').props.placeholder).toBe('Eşyanın adı');
    expect(screen.getByText('Hangi gezilerde?')).toBeTruthy();
    expect(screen.getByText('Hiçbirini seçmezsen her geziye gelir')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kaydet' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), ' Güneş kremi ');
    fireEvent.press(screen.getByRole('radio', { name: 'Kıyafet' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Kişisel bakım' }));
    expect(screen.getByRole('radio', { name: 'Kıyafet' }).props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(hap('Kamp'));
    fireEvent.press(hap('Deniz tatili'));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onKaydet).toHaveBeenCalledWith({ ad: 'Güneş kremi', kategori: 'kisisel_bakim', kategori_id: null, etiketler: ['deniz', 'kamp'], listemeKaydet: false });
  });

  it('"+ Yeni" kategori adı ister, eklenen kategori seçilir', async () => {
    const onKaydet = jest.fn<(k: EsyaKaydi) => void>();
    const onKategoriEkle = jest.fn(async (ad: string) => ({ id: 'k9', ad }));
    render(<EsyaSayfasi acik onKapat={() => {}} ozelKategoriler={[]} mod="liste" mesgul={false} onKaydet={onKaydet} onKategoriEkle={onKategoriEkle} />);
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), 'Tripod');
    fireEvent.press(screen.getByText('+ Yeni'));
    // #806 KK+T6: yazı alanı 34 pt, en az 170, 2 pt Gece kenar.
    expect(screen.getByLabelText('Yeni kategorinin adı').props.style).toEqual(expect.objectContaining({ height: 34, minWidth: 170, borderWidth: 2, borderColor: '#152a6b' }));
    fireEvent.changeText(screen.getByLabelText('Yeni kategorinin adı'), 'Fotoğraf');
    await act(async () => {
      fireEvent(screen.getByLabelText('Yeni kategorinin adı'), 'submitEditing');
    });
    expect(onKategoriEkle).toHaveBeenCalledWith('Fotoğraf');
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onKaydet).toHaveBeenCalledWith({ ad: 'Tripod', kategori: null, kategori_id: 'k9', etiketler: [], listemeKaydet: false });
  });

  it('düzenlemede değerler dolu gelir ve "Sil" görünür', () => {
    const onSil = jest.fn();
    render(
      <EsyaSayfasi acik onKapat={() => {}} esya={esya('Mayo', 'kiyafet', ['deniz'])} ozelKategoriler={[]} mod="liste" mesgul={false} onKaydet={() => {}} onSil={onSil} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />,
    );
    expect(screen.getByText('Eşyayı düzenle')).toBeTruthy();
    // Kanvas sırası: seçili gezi hapları önde; kategoriler Kişisel bakım, Kıyafet, Elektronik, Kamp ekipmanı, Sağlık, Plaj, Bebek …
    const gezi = screen.getAllByRole('checkbox').map((x) => x.props.accessibilityLabel);
    expect(gezi.slice(0, 3)).toEqual(['Deniz tatili', 'Şehir', 'Kamp']);
    // #806 KK+T5: Eşya ekle ile aynı tam sıra.
    expect(screen.getAllByRole('radio').map((x) => x.props.accessibilityLabel)).toEqual([
      'Kişisel bakım', 'Kıyafet', 'Elektronik', 'Kamp ekipmanı', 'Sağlık', 'Plaj', 'Bebek', 'Belgeler', 'Çocuk', 'Yiyecek ve içecek', 'Diğer',
    ]);
    // Dokunuşta yer değiştirmez.
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.getAllByRole('checkbox')[0].props.accessibilityLabel).toBe('Deniz tatili');
    fireEvent.press(hap('Deniz tatili'));
    expect(screen.getByLabelText('Eşyanın adı').props.value).toBe('Mayo');
    expect(screen.getByRole('radio', { name: 'Kıyafet' }).props.accessibilityState).toEqual({ selected: true });
    expect(hap('Deniz tatili').props.accessibilityState).toEqual({ checked: true });
    fireEvent.press(screen.getByText('Sil'));
    expect(onSil).toHaveBeenCalled();
  });

  it('#806 KK+T7 gezide: "Eşya listeme de kaydet" varsayılan açık, alt satırlı; gezinin türleri seçili ve önde; kapatınca etiket sorulmaz', () => {
    const onKaydet = jest.fn<(k: EsyaKaydi) => void>();
    render(
      <EsyaSayfasi acik onKapat={() => {}} ozelKategoriler={[]} mod="canta" geziTurleri={['kamp', 'araba']} mesgul={false} onKaydet={onKaydet} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />,
    );
    expect(screen.getByText('Sonraki gezilerde de listende olur')).toBeTruthy();
    expect(screen.getByLabelText('Eşya listeme de kaydet').props.value).toBe(true);
    expect(screen.getByText('Hangi gezilerde?')).toBeTruthy();
    expect(screen.getAllByRole('checkbox').slice(0, 3).map((x) => x.props.accessibilityLabel)).toEqual(['Kamp', 'Araba yolculuğu', 'Şehir']);
    expect(hap('Araba yolculuğu').props.accessibilityState).toEqual({ checked: true });
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), 'Hoparlör');
    fireEvent.press(screen.getByRole('radio', { name: 'Elektronik' }));
    fireEvent.press(hap('Araba yolculuğu'));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onKaydet).toHaveBeenLastCalledWith({ ad: 'Hoparlör', kategori: 'elektronik', kategori_id: null, etiketler: ['kamp'], listemeKaydet: true });
    fireEvent(screen.getByLabelText('Eşya listeme de kaydet'), 'valueChange', false);
    expect(screen.queryByText('Hangi gezilerde?')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onKaydet).toHaveBeenLastCalledWith({ ad: 'Hoparlör', kategori: 'elektronik', kategori_id: null, etiketler: [], listemeKaydet: false });
  });

  it('#806 KK+T4/KK+P2-6: ad alanı odaksız 1,5 #C3C8D4, odakta 2 Gece; hata "Kaydedilemedi." uyarı rolünde', () => {
    render(<EsyaSayfasi acik onKapat={() => {}} esya={esya('Mayo', 'kiyafet')} ozelKategoriler={[]} mod="liste" mesgul={false} hata="Kaydedilemedi." onKaydet={() => {}} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />);
    const ad = screen.getByLabelText('Eşyanın adı');
    expect(ad.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ borderWidth: 1.5, borderColor: '#C3C8D4' })]));
    fireEvent(ad, 'focus');
    expect(screen.getByLabelText('Eşyanın adı').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ borderWidth: 2, borderColor: '#152a6b' })]));
    expect(screen.getByRole('alert').props.children).toBe('Kaydedilemedi.');
  });
});
