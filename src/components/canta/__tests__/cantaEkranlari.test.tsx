// #800 Çanta v20 Parça 1 (UX önerileri kanvası `Canta_v20_Aktar` · `Canta_v20_Benim` · `Canta_v20_EsyaEkle`): listeden doldur (KK5),
// benim çantam (KK6), eşya ekle sayfası (KK4); onay daireleri checkbox rolüyle (KK11).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Esya } from '@/features/canta/canta';

import { CantaBasligiV28, CantaSekmeleri } from '../CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from '../EsyaSayfasi';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

let n = 0;
const esya = (ad: string, kategori: string, etiketler: string[] = []): Esya => ({ id: `e${++n}`, ad, kategori, kategori_id: null, etiketler, created_at: '2026-11-30T10:00:00Z' });
/** Gezi etiketi hapı (adı tam eşleşen checkbox; satır etiketleri de aynı adları içerir). */
const hap = (ad: string) => {
  const h = screen.getAllByRole('checkbox').find((x) => x.props.accessibilityLabel === ad);
  if (!h) throw new Error(`hap yok: ${ad}`);
  return h;
};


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
    expect(screen.getByRole('tab', { name: 'Benim bavulum (16)' }).props.accessibilityState).toEqual({ selected: true });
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
