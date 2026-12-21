import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { IlArastirma } from '@/components/yonetim/il/IlArastirma';
import {
  adimHalleri,
  adimIlerlemesi,
  arastirmaGorunumu,
  arastirmaZamani,
  istekGirdisi,
  type ArastirmaIstegi,
} from '@/features/yonetim/ilArastirma';

const istek = (ek: Partial<ArastirmaIstegi> = {}): ArastirmaIstegi => ({
  id: 'i1',
  durum: 'calisiyor',
  adim: 4,
  adim_sayac: 39,
  adim_toplam: 41,
  aday_sayisi: 41,
  odak: ['muze'],
  odak_notu: 'Tatvan restoranlarına bak',
  istendi_at: '2026-12-20T16:35:00Z',
  baslandi_at: '2026-12-20T16:40:00Z',
  bitti_at: null,
  hata: null,
  ...ek,
});
const SIMDI = Date.parse('2026-12-21T10:00:00Z');

describe('#1574 B3a saf kurallar', () => {
  it('adım hâlleri: biten, şu anki, sıradaki; hatada kalan adım', () => {
    expect(adimHalleri(null)).toEqual(Array(6).fill('sirada'));
    expect(adimHalleri(istek({ durum: 'istendi', adim: 0 }))).toEqual(Array(6).fill('sirada'));
    expect(adimHalleri(istek())).toEqual(['bitti', 'bitti', 'bitti', 'simdi', 'sirada', 'sirada']);
    expect(adimHalleri(istek({ durum: 'hata', adim: 2 }))).toEqual(['bitti', 'hata', 'sirada', 'sirada', 'sirada', 'sirada']);
    expect(adimHalleri(istek({ durum: 'bitti', adim: 6 }))).toEqual(Array(6).fill('bitti'));
  });
  it('ilerleme yalnız şu anki adımda ve iki sayı varken', () => {
    expect(adimIlerlemesi(istek(), 4)).toEqual({ sayac: 39, toplam: 41 });
    expect(adimIlerlemesi(istek(), 3)).toBeNull();
    expect(adimIlerlemesi(istek({ adim_toplam: null }), 4)).toBeNull();
    expect(adimIlerlemesi(istek({ durum: 'hata' }), 4)).toBeNull();
  });
  it('görünüm: başlat, bekliyor, çalışıyor, bugün, yenile, hata', () => {
    expect(arastirmaGorunumu(null, SIMDI)).toEqual({ tur: 'baslat' });
    expect(arastirmaGorunumu(istek({ durum: 'istendi' }), SIMDI)).toEqual({ tur: 'bekliyor' });
    expect(arastirmaGorunumu(istek(), SIMDI)).toEqual({ tur: 'calisiyor' });
    expect(arastirmaGorunumu(istek({ durum: 'bitti' }), SIMDI)).toEqual({ tur: 'bugun' });
    expect(arastirmaGorunumu(istek({ durum: 'bitti', istendi_at: '2026-12-20T09:59:00Z' }), SIMDI)).toEqual({ tur: 'yenile' });
    expect(arastirmaGorunumu(istek({ durum: 'hata', hata: null }), SIMDI)).toEqual({ tur: 'hata', kod: 'bilinmiyor' });
  });
  it('istek girdisi: yalnız bilinen odak, sabit sıra; not kırpılır, boşsa null', () => {
    expect(istekGirdisi(['kis', 'google', 'yemek', 'kis'], '  not  ')).toEqual({ odak: ['yemek', 'kis'], not: 'not' });
    expect(istekGirdisi([], '   ')).toEqual({ odak: [], not: null });
    expect(istekGirdisi([], 'a'.repeat(400)).not).toHaveLength(300);
  });
  it('zaman İstanbul saatiyle', () => {
    expect(arastirmaZamani('2026-12-20T16:40:00Z')).toBe('20 Aralık 19:40');
  });
});

const ciz = (p: Partial<Parameters<typeof IlArastirma>[0]> = {}) => {
  const onOdak = jest.fn();
  const onTekrar = jest.fn();
  render(
    <IlArastirma istek={null} odak={[]} not="" onOdak={onOdak} onNot={() => {}} onTekrar={onTekrar} mesgul={false} hata={false} {...p} />,
  );
  return { onOdak, onTekrar };
};

describe('#1574 B3a Araştırma sekmesi', () => {
  it('istek yokken altı adım, maliyet ve seçilebilir odak', () => {
    const { onOdak } = ciz();
    expect(screen.getByText('ARAŞTIRMA · 6 ADIM · ~25 DK')).toBeTruthy();
    for (const b of ['İl kimliği', 'Aday yerler', 'Yer ayrıntıları', 'Konum eşleme', 'İlgi alanları', 'Örnek planlar']) expect(screen.getByText(b)).toBeTruthy();
    expect(screen.getByText('ek ücret yok (Claude planı içinde)')).toBeTruthy();
    expect(screen.getByText('ücretsiz')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Müzeler' }));
    expect(onOdak).toHaveBeenCalledWith('muze');
    expect(screen.getByLabelText('Odak notu')).toBeTruthy();
  });
  it('çalışırken ilerleme görünür, odak kilitli', () => {
    ciz({ istek: istek() });
    expect(screen.getByText('ARAŞTIRMA · 20 ARALIK 19:40 BAŞLADI · ~25 DK')).toBeTruthy();
    expect(screen.getByLabelText('4. adım sürüyor: Konum eşleme · 39/41')).toBeTruthy();
    expect(screen.getByLabelText('2. adım bitti: Aday yerler · 41 aday')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Müzeler' })).toBeNull();
    expect(screen.getByText('Not: Tatvan restoranlarına bak')).toBeTruthy();
    expect(screen.getByText('Müzeler')).toBeTruthy();
    expect(screen.queryByLabelText('Odak notu')).toBeNull();
  });
  it('hatada mesaj ve Tekrar dene', () => {
    const { onTekrar } = ciz({ istek: istek({ durum: 'hata', hata: 'yarida', bitti_at: '2026-12-20T17:00:00Z' }) });
    expect(screen.getByText('Araştırma yarıda kesildi.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(onTekrar).toHaveBeenCalled();
  });
  it('başlat var olan isteği döndürdüyse söylenir', () => {
    ciz({ istek: istek({ durum: 'bitti', adim: 6, bitti_at: '2026-12-20T17:05:00Z' }), mevcut: true });
    expect(screen.getByText('ARAŞTIRMA · 20 ARALIK 20:05 BİTTİ')).toBeTruthy();
    expect(screen.getByText('Bu ilde açık ya da bugün biten bir araştırma var; yeni araştırma açılmadı, odağın eklenmedi.')).toBeTruthy();
  });
  it('sıra bekliyor ve başlatılamadı metinleri', () => {
    ciz({ istek: istek({ durum: 'istendi', adim: 0, baslandi_at: null }), hata: true });
    expect(screen.getByText('Sıra bekliyor. Editör kuyruğa saatte bir bakar; araştırma başlayınca adımlar burada ilerler.')).toBeTruthy();
    expect(screen.getByText('Araştırma başlatılamadı, tekrar dene.')).toBeTruthy();
  });
  it('#1574 B3b: aylık tavan metni', () => {
    ciz({ hata: true, tavan: true });
    expect(screen.getByText('Bu ay 10 il için araştırma açıldı. Bu ay araştırılan illeri yeniden isteyebilirsin; yeni il gelecek ay.')).toBeTruthy();
    expect(screen.queryByText('Araştırma başlatılamadı, tekrar dene.')).toBeNull();
  });
});
