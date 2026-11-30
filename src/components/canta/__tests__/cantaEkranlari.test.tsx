// #800 Çanta v20 Parça 1 (UX önerileri kanvası `Canta_v20_Aktar` · `Canta_v20_Benim` · `Canta_v20_EsyaEkle`): listeden doldur (KK5),
// benim çantam (KK6), eşya ekle sayfası (KK4); onay daireleri checkbox rolüyle (KK11).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { CantaMaddesi, Esya, UyanEsya } from '@/features/canta/canta';

import { BenimCantam } from '../BenimCantam';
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

describe('#800 KK5 Çantanı listenden doldur', () => {
  const ciz = (maddeler: CantaMaddesi[] = []) => {
    const onEkle = jest.fn<(e: UyanEsya[], t: string[]) => void>();
    const onBosBasla = jest.fn<(t: string[]) => void>();
    render(
      <ListedenDoldur
        geziAdi="Kazdağları hafta sonu"
        esyalar={LISTE}
        ozelKategoriler={[]}
        maddeler={maddeler}
        turler={['kamp', 'araba']}
        mesgul={false}
        onGeri={() => {}}
        onEkle={onEkle}
        onBosBasla={onBosBasla}
      />,
    );
    return { onEkle, onBosBasla };
  };

  it('başlık, "Bu gezi ne tür?" (kayıtlı türler seçili ve önde), uyan eşyalar işaretli; satır altında eşleşen etiketler', () => {
    ciz();
    expect(screen.getByText('Kazdağları hafta sonu')).toBeTruthy();
    expect(screen.getByText('Çantanı listenden doldur')).toBeTruthy();
    expect(screen.getByText('Bu gezi ne tür?')).toBeTruthy();
    const haplar = screen.getAllByRole('checkbox').filter((h) => ['Kamp', 'Araba yolculuğu', 'Şehir', 'Doğa yürüyüşü'].includes(h.props.accessibilityLabel));
    expect(haplar.slice(0, 2).map((h) => h.props.accessibilityLabel)).toEqual(['Kamp', 'Araba yolculuğu']);
    expect(hap('Kamp').props.accessibilityState).toEqual({ checked: true });
    expect(hap('Şehir').props.accessibilityState).toEqual({ checked: false });
    // Elektronik 3/3, Kamp ekipmanı 3/3, Kişisel bakım 1/1; Mayo ve Şnorkel (deniz) uymaz.
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    expect(screen.getByText('KAMP EKİPMANI')).toBeTruthy();
    expect(screen.getByText('KİŞİSEL BAKIM')).toBeTruthy();
    expect(screen.getAllByText('3/3')).toHaveLength(2);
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
    expect(screen.getByText('2/3')).toBeTruthy();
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
        onEkle={() => {}}
        onBosBasla={() => {}}
      />,
    );
    expect(screen.getByText('Eşya listen açılamadı.')).toBeTruthy();
    fireEvent.press(screen.getByText('Tekrar dene'));
    expect(onTekrar).toHaveBeenCalled();
  });
});

describe('#800 KK6 Benim çantam', () => {
  const maddeler = [
    madde('Telefon şarj aleti', 'elektronik', true),
    madde('Powerbank', 'elektronik', true),
    madde('Araç içi telefon tutucu', 'elektronik', false),
    madde('Uyku tulumu', 'kamp_ekipmani', true),
    madde('Kafa lambası', 'kamp_ekipmani', false),
  ];

  it('başlık ve tür, "N/M çantada", gruplar x/y, onay daireleri checkbox; dokununca işaret değişir', () => {
    const onIsaretle = jest.fn<(m: CantaMaddesi) => void>();
    const onMenu = jest.fn();
    const onEsyaEkle = jest.fn();
    render(
      <BenimCantam
        geziAdi="Kazdağları hafta sonu"
        turler={['araba', 'kamp']}
        maddeler={maddeler}
        ozelKategoriler={[]}
        onGeri={() => {}}
        onMenu={onMenu}
        onIsaretle={onIsaretle}
        onCikar={() => {}}
        onEsyaEkle={onEsyaEkle}
      />,
    );
    expect(screen.getByText('Çanta')).toBeTruthy();
    expect(screen.getByText('Kazdağları hafta sonu · Kamp, Araba yolculuğu')).toBeTruthy();
    expect(screen.getAllByText('3/5 çantada').length).toBeGreaterThan(0);
    expect(screen.getByText('ELEKTRONİK')).toBeTruthy();
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Powerbank' }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole('checkbox', { name: 'Kafa lambası' }).props.accessibilityState).toEqual({ checked: false });
    fireEvent.press(screen.getByRole('checkbox', { name: 'Kafa lambası' }));
    expect(onIsaretle).toHaveBeenCalledWith(expect.objectContaining({ ad: 'Kafa lambası', cantada: false }));
    // Kaydırınca çıkan düğme ekran okuyucuya da açık.
    expect(screen.getByLabelText('Bu geziden çıkar · Powerbank')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Çanta menüsü'));
    expect(onMenu).toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Eşya ekle'));
    expect(onEsyaEkle).toHaveBeenCalled();
  });
});

describe('#800 KK4 Eşya ekle sayfası', () => {
  it('ad ve kategori seçilmeden Kaydet pasif; kategori tek, gezi etiketleri çoklu; Kaydet seçimi verir', () => {
    const onKaydet = jest.fn<(k: EsyaKaydi) => void>();
    render(<EsyaSayfasi acik onKapat={() => {}} ozelKategoriler={[]} mod="liste" mesgul={false} onKaydet={onKaydet} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />);
    expect(screen.getAllByText('Eşya ekle').length).toBeGreaterThan(0);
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
    expect(screen.getAllByRole('radio').slice(0, 7).map((x) => x.props.accessibilityLabel)).toEqual(['Kişisel bakım', 'Kıyafet', 'Elektronik', 'Kamp ekipmanı', 'Sağlık', 'Plaj', 'Bebek']);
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

  it('gezide: "Eşya listeme de kaydet" kapalıyken etiket sorulmaz; açınca sorulur ve kayda geçer', () => {
    const onKaydet = jest.fn<(k: EsyaKaydi) => void>();
    render(<EsyaSayfasi acik onKapat={() => {}} ozelKategoriler={[]} mod="canta" mesgul={false} onKaydet={onKaydet} onKategoriEkle={async (ad) => ({ id: 'k', ad })} />);
    expect(screen.queryByText('Hangi gezilerde?')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Eşyanın adı'), 'Hoparlör');
    fireEvent.press(screen.getByRole('radio', { name: 'Elektronik' }));
    fireEvent(screen.getByLabelText('Eşya listeme de kaydet'), 'valueChange', true);
    fireEvent.press(hap('Kamp'));
    fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onKaydet).toHaveBeenCalledWith({ ad: 'Hoparlör', kategori: 'elektronik', kategori_id: null, etiketler: ['kamp'], listemeKaydet: true });
  });
});
