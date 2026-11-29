import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import type { TaslakBolum } from '@/features/yonetim/anaSayfa';

import { BolumSatiri } from '../anaSayfa/BolumSatiri';

const KOVA = 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/';
const YUKLENEN = `${KOVA}anasayfa/b1-1.webp`;
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Bursa.jpg';
const ADRES = 'GÖRSEL ADRESİ (boşsa hedefin kapağı)';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// "Görsel yükle": dosya seçimi ve Storage yazımı taklit; dönen adres Tripmate deposunda.
jest.mock('@/features/yonetim/fotolar', () => ({
  ...jest.requireActual<typeof import('@/features/yonetim/fotolar')>('@/features/yonetim/fotolar'),
  anaSayfaGorseliYukle: async () => 'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/anasayfa/b1-1.webp',
}));
jest.mock('../surukle', () => ({
  ...jest.requireActual<typeof import('../surukle')>('../surukle'),
  dosyaSec: (_coklu: boolean, onDosyalar: (d: File[]) => void) => onDosyalar([{ name: 'kis.jpg' } as File]),
}));

const banner: TaslakBolum = { id: 'b1', tur: 'banner', baslik: 'Kış', sira: 1, acik: true, kaynak: 'elle', icerik: {}, baslangic_at: null, bitis_at: null };
const secenekler = { geziler: [], yerler: [], sehirler: [], raflar: [] };
const satir = (b: TaslakBolum, onGuncelle = jest.fn()) =>
  render(<BolumSatiri bolum={b} indeks={0} secenekler={secenekler} acik onAcKapa={() => {}} onGuncelle={onGuncelle} onSil={() => {}} onBirak={() => {}} />);
const sec = (el: { props: { onChange: (e: unknown) => void } }, value: string) => act(() => el.props.onChange({ target: { value } }));

describe('#439 KK3 · KK5: yüklenen görselde atıf "Tripmate", atıf alanları gizli', () => {
  it('"Görsel yükle" → yazar, lisans, kaynak gizli; kaydet atfı {yazar: Tripmate} yazar', async () => {
    const onGuncelle = jest.fn();
    const r = satir(banner, onGuncelle);
    expect(r.getByLabelText('FOTOĞRAFIN YAZARI')).toBeTruthy();
    fireEvent.press(r.getByRole('button', { name: 'Görsel yükle' }));
    await waitFor(() => expect(r.getByLabelText(ADRES).props.value).toBe(YUKLENEN));
    expect(r.queryByLabelText('FOTOĞRAFIN YAZARI')).toBeNull();
    expect(r.queryByLabelText('LİSANS')).toBeNull();
    expect(r.queryByLabelText('KAYNAK SAYFASI')).toBeNull();
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(onGuncelle).toHaveBeenLastCalledWith({ icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Tripmate' } } });
  });

  it('elle yazılan Tripmate deposu adresinde de alanlar gizli; önceden yazılmış yazar ve lisans atfa girmez', () => {
    const onGuncelle = jest.fn();
    const r = satir(banner, onGuncelle);
    fireEvent.changeText(r.getByLabelText('FOTOĞRAFIN YAZARI'), 'Ali Veli');
    fireEvent.changeText(r.getByLabelText('LİSANS'), 'CC BY-SA 4.0');
    fireEvent.changeText(r.getByLabelText(ADRES), YUKLENEN);
    expect(r.queryByLabelText('FOTOĞRAFIN YAZARI')).toBeNull();
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(onGuncelle).toHaveBeenLastCalledWith({ icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Tripmate' } } });
  });

  it('kayıtlı yüklenen görsel kirli sayılmaz; Commons adresinde alanlar görünür (KK5)', () => {
    const r = satir({ ...banner, icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Tripmate' } } });
    expect(r.queryByText('Görsel kaydedilmedi')).toBeNull();
    expect(r.queryByLabelText('FOTOĞRAFIN YAZARI')).toBeNull();
    const c = satir({ ...banner, icerik: { kapak_url: COMMONS, kapak_atif: { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0' } } });
    expect(c.getByLabelText('FOTOĞRAFIN YAZARI').props.value).toBe('Ali Veli');
    expect(c.getByLabelText('LİSANS').props.value).toBe('CC BY-SA 4.0');
    expect(c.getByLabelText('KAYNAK SAYFASI')).toBeTruthy();
  });
});

describe('#439 öz-inceleme: depo ↔ Commons geçişi ve kayıtlı atıf', () => {
  it('depodaki görselden Commons adresine geçince gizli "Tripmate" taşınmaz; Commons görseli "Tripmate" atfıyla kaydedilmez', () => {
    const onGuncelle = jest.fn();
    const r = satir({ ...banner, icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Tripmate' } } }, onGuncelle);
    fireEvent.changeText(r.getByLabelText(ADRES), COMMONS);
    expect(r.getByLabelText('FOTOĞRAFIN YAZARI').props.value).toBe('');
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(r.getByText('Görselin atfı için fotoğrafın yazarını yaz.')).toBeTruthy();
    fireEvent.changeText(r.getByLabelText('FOTOĞRAFIN YAZARI'), 'Tripmate');
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(r.getByText('Görselin atfı için fotoğrafın yazarını yaz.')).toBeTruthy();
    expect(onGuncelle).not.toHaveBeenCalled();
    fireEvent.changeText(r.getByLabelText('FOTOĞRAFIN YAZARI'), 'Ali Veli');
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(onGuncelle).toHaveBeenLastCalledWith({ icerik: { kapak_url: COMMONS, kapak_atif: { yazar: 'Ali Veli' } } });
  });

  it('depodaki görselin kayıtlı atfı "Tripmate" değilse kirli; kaydet atfı düzeltir', () => {
    const onGuncelle = jest.fn();
    const r = satir({ ...banner, icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0' } } }, onGuncelle);
    expect(r.getByText('Görsel kaydedilmedi')).toBeTruthy();
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(onGuncelle).toHaveBeenLastCalledWith({ icerik: { kapak_url: YUKLENEN, kapak_atif: { yazar: 'Tripmate' } } });
  });
});

describe('#439 KK-ek2: hedef boşken kaydedilmemiş görsel adresi varsa Raf\'a geçiş onay ister', () => {
  it('ilk seçimde onay, ikinci seçimde tür değişir', () => {
    const onGuncelle = jest.fn();
    const r = satir(banner, onGuncelle);
    fireEvent.changeText(r.getByLabelText(ADRES), COMMONS);
    sec(r.getByLabelText('TÜR') as never, 'raf');
    expect(onGuncelle).not.toHaveBeenCalled();
    expect(r.getByText('Tür değişince içerik silinir; değiştirmek için yeniden seç')).toBeTruthy();
    sec(r.getByLabelText('TÜR') as never, 'raf');
    expect(onGuncelle).toHaveBeenLastCalledWith({ tur: 'raf', kaynak: 'elle', icerik: { raf_turu: 'elle', gezi_idler: [] } });
  });

  it('onaydan "Vazgeç" ile çıkılır', () => {
    const onGuncelle = jest.fn();
    const r = satir(banner, onGuncelle);
    fireEvent.changeText(r.getByLabelText(ADRES), COMMONS);
    sec(r.getByLabelText('TÜR') as never, 'raf');
    fireEvent.press(r.getByRole('button', { name: 'Vazgeç' }));
    expect(r.queryByText('Tür değişince içerik silinir; değiştirmek için yeniden seç')).toBeNull();
    expect(onGuncelle).not.toHaveBeenCalled();
    // Vazgeçtikten sonra yeni seçim yeniden onay ister.
    sec(r.getByLabelText('TÜR') as never, 'raf');
    expect(onGuncelle).not.toHaveBeenCalled();
  });

  it('adres yazılmamışsa onay sorulmaz', () => {
    const onGuncelle = jest.fn();
    const r = satir(banner, onGuncelle);
    sec(r.getByLabelText('TÜR') as never, 'raf');
    expect(onGuncelle).toHaveBeenLastCalledWith({ tur: 'raf', kaynak: 'elle', icerik: { raf_turu: 'elle', gezi_idler: [] } });
  });
});

describe('#439 KK-ek3: adres hatası doğrulamayla aynı şeyi söyler', () => {
  it('metin Commons ya da Tripmate\'e yüklenen görsel der', () => {
    const r = satir(banner);
    fireEvent.changeText(r.getByLabelText(ADRES), 'https://lh3.googleusercontent.com/places/a.jpg');
    fireEvent.press(r.getByRole('button', { name: 'Görseli kaydet' }));
    expect(r.getByRole('alert').props.children).toMatch("Görsel Wikimedia Commons ya da Tripmate'e yüklenen görsel olmalı.");
  });
});
