import { describe, expect, it } from '@jest/globals';

import type { IlYeri } from '../ilCalisma';
import {
  ayniDeger,
  bekleyenIlgi,
  bekleyenTanitim,
  duzenlemeDegeri,
  duzenlemeMetni,
  fotoBekleyenler,
  onaySayilari,
  tanitimMetni,
  topluOnayAdaylari,
  yeniYerler,
  type FotoBekleyen,
  type IlgiAlani,
  type TanitimSatiri,
} from '../ilOnaylar';

const yer = (id: string, durum: IlYeri['durum'], ek: Partial<IlYeri> = {}): IlYeri => ({
  id,
  il_slug: 'bitlis',
  sira: 1,
  ad: id,
  kategori: 'tarih',
  amaclar: [],
  ilce: null,
  merkeze_km: null,
  neden: null,
  place_id: null,
  gorunur: durum === 'oneri',
  durum,
  foto_url: null,
  foto_atif: null,
  konum_dogrulanamadi: false,
  ...ek,
});
const aday = (id: string) => ({ id, sira: 1, yol: `yer/bitlis/${id}.webp`, kaynak: 'commons' as const, sayfa_url: '', lisans: 'CC0', yazar: '', atif: '', created_at: '' });

describe('#1574 B2b Onaylar kuralları', () => {
  it('tanıtım: taslak dolu ve onaylıdan farklı olan bekler; anahtar sırası fark etmez; Tanıtım sırasıyla', () => {
    const t: TanitimSatiri[] = [
      { alan: 'mevsim_notu', taslak: 'Kışın kayak', onayli: null, kaynaklar: [] },
      { alan: 'ideal_sure', taslak: { not: 'merkez', gun: 3 }, onayli: { gun: 3, not: 'merkez' }, kaynaklar: [] },
      { alan: 'bolge', taslak: null, onayli: 'Doğu Anadolu', kaynaklar: [] },
      { alan: 'havalimani', taslak: 'Yok · Muş', onayli: 'Muş', kaynaklar: [] },
    ];
    expect(bekleyenTanitim(t).map((x) => x.alan)).toEqual(['havalimani', 'mevsim_notu']);
    expect(ayniDeger(['a', 'b'], ['b', 'a'])).toBe(false);
  });

  it('ilgi alanı: bekliyor ve açık olan bekler (reddedilen kapanır, düşer)', () => {
    const a = (id: string, sira: number, durum: IlgiAlani['durum'], acik: boolean): IlgiAlani => ({ id, sira, ad: id, aciklama: null, acik, durum, yer_sayisi: 0 });
    expect(bekleyenIlgi([a('c', 3, 'bekliyor', true), a('a', 2, 'onayli', true), a('b', 4, 'bekliyor', false), a('d', 1, 'bekliyor', true)]).map((x) => x.id)).toEqual(['d', 'c']);
  });

  it('fotoğraf: onaylı fotoğraflı ve elenen yer beklemez; sayım aday başına', () => {
    const yerler = [yer('y1', 'oneri'), yer('y2', 'aday'), yer('y3', 'elendi'), yer('y4', 'oneri', { foto_url: 'https://x/y.webp' }), yer('y5', 'yeni')];
    const bekleyen: FotoBekleyen[] = ['y1', 'y2', 'y3', 'y4'].map((id) => ({ oneri_id: id, ad: id, adaylar: [aday(`${id}a`), aday(`${id}b`)] }));
    const foto = fotoBekleyenler(yerler, bekleyen);
    expect(foto.map((b) => b.oneri_id)).toEqual(['y1', 'y2']);
    const s = onaySayilari({ yer: yeniYerler(yerler), foto, tanitim: [1, 2], ilgi: [1] });
    expect(s).toEqual({ yer: 1, foto: 4, tanitim: 2, ilgi: 1, hepsi: 8, fotoYer: 2 });
  });

  it('toplu onay yalnız önizlemesi görülen ilk adayı alır', () => {
    const b: FotoBekleyen[] = [
      { oneri_id: 'y1', ad: 'y1', adaylar: [aday('a1'), aday('a2')] },
      { oneri_id: 'y2', ad: 'y2', adaylar: [aday('b1')] },
    ];
    expect(topluOnayAdaylari(b, (a) => a.id === 'a1' || a.id === 'b2').map((x) => x.aday.id)).toEqual(['a1']);
  });

  it('değer metni: iyi aylar mevsime göre, öne çıkan bilinen yer adıyla, ideal süre gün + not', () => {
    const y = { ay: (i: number) => String(i + 1), mevsim: (m: string) => m, yerAdi: (id: string) => (id === 'k' ? 'Kale' : null), gun: (n: number) => `${n} gün` };
    const aylar = ['kis', 'kis', 'yok', 'ilkbahar', 'ilkbahar', 'yok', 'yok', 'yok', 'sonbahar', 'sonbahar', 'yok', 'kis'];
    expect(tanitimMetni('iyi_aylar', aylar, y)).toBe('ilkbahar: 4, 5 · sonbahar: 9, 10 · kis: 1, 2, 12');
    expect(tanitimMetni('one_cikan', ['k', 'z'], y)).toBe('Kale');
    expect(tanitimMetni('ideal_sure', { gun: 3, not: 'merkez' }, y)).toBe('3 gün · merkez');
    expect(tanitimMetni('tema', ['Doğa', 'Tarih'], y)).toBe('Doğa · Tarih');
  });

  it('düzenleme B1 değer denetimiyle aynı sınırlarda; geçersizse null', () => {
    expect(duzenlemeDegeri('tema', 'Doğa ve göller, Tarih ,')).toEqual(['Doğa ve göller', 'Tarih']);
    expect(duzenlemeDegeri('tema', 'a,b,c,d,e,f,g')).toBeNull();
    expect(duzenlemeDegeri('ideal_sure', ' merkez ', '3')).toEqual({ gun: 3, not: 'merkez' });
    expect(duzenlemeDegeri('ideal_sure', '', '15')).toBeNull();
    expect(duzenlemeDegeri('ideal_sure', '', '2')).toEqual({ gun: 2 });
    expect(duzenlemeDegeri('havalimani', '  ')).toBeNull();
    expect(duzenlemeDegeri('bolge', 'x'.repeat(121))).toBeNull();
    expect(duzenlemeDegeri('iyi_aylar', 'kis')).toBeNull();
    expect(duzenlemeMetni('ideal_sure', { gun: 3, not: 'n' })).toEqual({ metin: 'n', gun: '3' });
  });
});
