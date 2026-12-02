// #964 Harita v37 (UX önerileri kanvası r47 `Harita_v37_Isimli` · `Harita_v37_Liste`, not `nHarita37`): saf kurallar ve pin
// görünümü — KK1 numarasız kategori pini (renk + glif + ad), KK2 ad çakışınca solda ya da gizli (pin kalır), KK3 başlık,
// KK4 listedeki yer düşer / bu ekranda eklenen kalır, KK5 kart yukarı çekilince büyük sayfa, KK6 seçili pin yerinde kalır,
// KK7 Google yer adları gri, KK8 ekran okuyucuda sıra numarası yok.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { pinTuru, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { bolgeHesapla, daireAdGenisligi, gizliEtiketler, KATEGORI_PIN, KATEGORI_SECILI, kategoriCapasi, kategoriSeciliOlcusu, kategoriSeciliPaylari, pinKutusu, pinZ, v18Capasi } from '@/components/harita/geo';
import { isaretciPlani } from '@/components/harita/isaretciler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini } from '@/components/harita/tipler';
import { kategoriGorunumu, onerilerdeKalanlar, V37_GLIFLER, v37Baslik, v37ErisimMetni } from '@/features/yerler/haritaV37';
import { kartAcilirMi, KART_ACMA_YOLU, FIRLATMA_HIZI } from '@/features/yerler/haritaV33';
import { pinErisimEtiketi } from '@/features/yerler/yerEkleV18';
import { t } from '@/i18n';
import { haritaV37, renk } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const pin = (id: string, lng: number, ek: Partial<Parameters<typeof v37KategoriPini>[0]> = {}): HaritaPini =>
  v37KategoriPini({ id, konum: { lat: 40.74, lng }, ad: `Uzun Bir Yer Adı ${id}`, renk: haritaV37.carsi, glif: 'carsi', erisim: id, z: 990, ...ek });
/** 390 pt genişlikte ~0,1° boylam: 1 pt ≈ 0,1 / 390 derece. */
const BOLGE = bolgeHesapla({ lat: 40.74, lng: 31.6 }, 0.1, 0.1);
const EKRAN = { genislik: 390, yukseklik: 760 };
const pt = (n: number) => (n / 390) * 0.1;

describe('#964 KK1: kategori görünümü', () => {
  it('il kategorisi kanvas rengi ve glifi; Müze Tarih renginde çerçeve ikonu; Manzara ve Aktivite kendi renkleri (r48 `Harita_v37_Renkler`)', () => {
    expect(kategoriGorunumu('doga')).toEqual({ renk: '#0E7A52', glif: 'doga' });
    expect(kategoriGorunumu('yemek')).toEqual({ renk: '#B4520A', glif: 'yemek' });
    expect(kategoriGorunumu('tatli_kahve')).toEqual({ renk: '#9A5B00', glif: 'tatli_kahve' });
    expect(kategoriGorunumu('tarih')).toEqual({ renk: '#7B4FE0', glif: 'tarih' });
    expect(kategoriGorunumu('carsi')).toEqual({ renk: '#2F5BD3', glif: 'carsi' });
    expect(kategoriGorunumu('muze')).toEqual({ renk: '#7B4FE0', glif: 'muze' });
    expect(kategoriGorunumu('manzara')).toEqual({ renk: '#0B7285', glif: 'manzara' });
    expect(kategoriGorunumu('aktivite')).toEqual({ renk: '#C2255C', glif: 'aktivite' });
    // Kanvas yolları: Müze çerçevesi (rect 4,5,16,14 r2 + dağ çizgisi), Aktivite bayrağı, Diğer konum ikonu.
    expect(V37_GLIFLER.muze).toEqual(['M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M8 15l3-4 2 3 2-2 2 3']);
    expect(V37_GLIFLER.aktivite).toEqual(['M6 21V4', 'M6 4h11l-2 4 2 4H6']);
    expect(V37_GLIFLER.diger[1]).toBe('M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z');
  });

  it('il listesi yokken (Google önerisi) birincil tipten tahmin; boş ya da bilinmeyen tip Diğer (Lacivert + konum), Tarih değil', () => {
    expect(kategoriGorunumu(null, 'restaurant')).toEqual(kategoriGorunumu('yemek'));
    expect(kategoriGorunumu(null, 'cafe')).toEqual(kategoriGorunumu('tatli_kahve'));
    expect(kategoriGorunumu(null, 'park')).toEqual(kategoriGorunumu('doga'));
    expect(kategoriGorunumu(null, 'shopping_mall')).toEqual(kategoriGorunumu('carsi'));
    expect(kategoriGorunumu(null, 'mosque')).toEqual(kategoriGorunumu('tarih'));
    expect(kategoriGorunumu(null, 'tourist_attraction')).toEqual(kategoriGorunumu('tarih'));
    const diger = { renk: '#152A6B', glif: 'diger' };
    expect(kategoriGorunumu(null, null)).toEqual(diger);
    expect(kategoriGorunumu(null, '')).toEqual(diger);
    expect(kategoriGorunumu(null, 'point_of_interest')).toEqual(diger);
    expect(kategoriGorunumu('bilinmeyen', null)).toEqual(diger);
  });

  it('pin: numara ve rozet yok; ad, ikinci satır, ekran okuyucu adı; eklendi turuncu tik ve en üstte; anlam türü öneri', () => {
    const p = v37KategoriPini({ id: 'o:p1', konum: { lat: 0, lng: 0 }, ad: 'Kökez Çarşısı', renk: haritaV37.carsi, glif: 'carsi', erisim: 'Kökez Çarşısı', z: 995, alt: 'Çarşı · ~4 dk' });
    expect(p).toEqual(expect.objectContaining({ tur: 'kategori', ad: 'Kökez Çarşısı', hapMetin: 'Kökez Çarşısı', hapAlt: 'Çarşı · ~4 dk', z: 995 }));
    expect(p.etiket).toBeUndefined();
    expect(p.hapRozet).toBeUndefined();
    expect(pinTuru(p)).toBe('oneri');
    const ekli = v37KategoriPini({ id: 'o:p1', konum: { lat: 0, lng: 0 }, ad: 'A', renk: haritaV37.carsi, glif: 'carsi', erisim: 'A', z: 995, eklendi: true });
    expect(ekli).toEqual(expect.objectContaining({ hapRozet: 'tik', z: 999 }));
    expect(pinZ(ekli)).toBeGreaterThan(pinZ(p));
  });

  it('görünüm (kanvas `Harita_v37_Isimli`): 26 pt kategori renginde daire, 2 pt beyaz kenar, beyaz glif; yanında ad 12/800; numara metni yok', () => {
    const p = pin('o:p1', 31.6, { ad: 'Kökez Çarşısı' });
    const r = render(<PinIcerigi pin={p} />);
    const daire = StyleSheet.flatten(r.getByTestId('kategori-daire').props.style);
    expect(daire).toEqual(expect.objectContaining({ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: renk.zemin, backgroundColor: haritaV37.carsi }));
    const ad = r.getByTestId('kategori-ad');
    expect(ad).toHaveTextContent('Kökez Çarşısı');
    expect(StyleSheet.flatten(ad.props.style)).toEqual(expect.objectContaining({ fontSize: 12, color: haritaV37.pinAdi, width: daireAdGenisligi('Kökez Çarşısı') }));
    expect(r.queryByText(/^\d+$/)).toBeNull();
    // Glif kanvasın yolları.
    expect(r.UNSAFE_root.findAll((n) => n.props.d === V37_GLIFLER.carsi[0]).length).toBeGreaterThan(0);
    // Eklendi: Mandalina daire + tik.
    const t2 = render(<PinIcerigi pin={{ ...p, hapRozet: 'tik' }} />);
    expect(StyleSheet.flatten(t2.getByTestId('kategori-daire-tik').props.style).backgroundColor).toBe(renk.vurgu);
  });
});

describe('#964 KK2: ad çakışırsa solda, sığmazsa gizli; pin kalır', () => {
  it('sağı boşsa sağda; sağda komşu pin varsa solda; iki yanda da varsa gizli', () => {
    // a'nın sağında 60 pt ötede b var → a'nın adı sola geçer; b'nin sağı boş → sağda.
    const a = pin('a', 31.6, { ad: 'Yer a' });
    const b = pin('b', 31.6 + pt(60), { ad: 'Yer b' });
    let g = gizliEtiketler([a, b], BOLGE, EKRAN);
    expect(g.sol?.has('a')).toBe(true);
    expect(g.etiket.has('a')).toBe(false);
    expect(g.sol?.has('b')).toBe(false);
    expect(g.etiket.has('b')).toBe(false);
    // a'nın iki yanında komşu: ad gizli, pin kalır (pinler listede aynen).
    const c = pin('c', 31.6 - pt(60), { ad: 'Yer c' });
    const pinler = [a, b, c];
    g = gizliEtiketler(pinler, BOLGE, EKRAN);
    expect(g.etiket.has('a')).toBe(true);
    expect(pinler).toHaveLength(3);
  });

  it('ekranın sağ kenarına taşan ad sola geçer', () => {
    const kenar = pin('k', 31.6 + pt(170));
    const g = gizliEtiketler([kenar], BOLGE, EKRAN);
    expect(g.sol?.has('k')).toBe(true);
  });

  it('seçili pinin adı hiç gizlenmez', () => {
    const a = { ...pin('a', 31.6), secili: true };
    const g = gizliEtiketler([a, pin('b', 31.6 + pt(30)), pin('c', 31.6 - pt(30))], BOLGE, EKRAN);
    expect(g.etiket.has('a')).toBe(false);
  });

  it('işaretçi planı soldaki adı pine işler (görünüm anahtarı değişir); seçili pinde solda değil', () => {
    const a = pin('a', 31.6);
    const plan = isaretciPlani([a], { etiket: new Set(), detay: new Set(), sol: new Set(['a']) }, 13, true, null);
    expect(plan[0].pin.adSolda).toBe(true);
    const sag = isaretciPlani([a], { etiket: new Set(), detay: new Set() }, 13, true, null);
    expect(sag[0].anahtar).not.toBe(plan[0].anahtar);
    const secili = isaretciPlani([a], { etiket: new Set(), detay: new Set(), sol: new Set(['a']) }, 13, true, 'a');
    expect(secili[0].pin.adSolda).toBeUndefined();
  });

  it('çapa her halde dairenin merkezi: ad sağda, solda, gizli', () => {
    const a = pin('a', 0, { ad: 'Kökez Çarşısı' });
    const en = 2 * KATEGORI_PIN.pay + KATEGORI_PIN.cap + KATEGORI_PIN.bosluk + daireAdGenisligi('Kökez Çarşısı');
    expect(v18Capasi(a, true)).toEqual({ x: (KATEGORI_PIN.pay + 13) / en, y: 0.5 });
    expect(v18Capasi({ ...a, adSolda: true }, true)).toEqual({ x: (en - KATEGORI_PIN.pay - 13) / en, y: 0.5 });
    expect(v18Capasi(a, false)).toEqual({ x: 0.5, y: 0.5 });
    const r = render(<PinIcerigi pin={{ ...a, adSolda: true }} />);
    expect(r.getByTestId('kategori-ad-sol')).toHaveTextContent('Kökez Çarşısı');
  });
});

describe('#964 KK6: seçili pin yerinde kalır, üstüne ayrı işaret binmez', () => {
  it('daire aynı yerde, arkasında Lacivert hap sağa uzanır: ad + "kategori · süre"; çapa dairenin merkezi', () => {
    const p = { ...pin('o:p1', 0, { ad: 'Kökez Çarşısı', alt: 'Çarşı · ~4 dk' }), secili: true };
    const r = render(<PinIcerigi pin={p} />);
    const hap = r.getByTestId('pin-secili');
    expect(StyleSheet.flatten(hap.props.style).backgroundColor).toBe(renk.ana);
    expect(r.getByTestId('kategori-daire')).toBeTruthy();
    expect(r.getByText('Kökez Çarşısı')).toBeTruthy();
    expect(r.getByText('Çarşı · ~4 dk')).toBeTruthy();
    const o = kategoriSeciliOlcusu(p);
    const pay = kategoriSeciliPaylari(p);
    const capa = kategoriCapasi(p, true);
    expect(capa.y).toBe(0.5);
    expect(capa.x * (pay.sol + o.en + pay.sag)).toBeCloseTo(pay.sol + KATEGORI_SECILI.dolguSol + 13, 6);
    // r48 `Harita_v37_Secili`: hap %12 büyür, büyüme dairenin merkezinden; görünüm büyümüş hapı kesmeyecek kadar pay taşır.
    const stil = StyleSheet.flatten(hap.props.style);
    expect(stil.transform).toEqual([{ scale: 1.12 }]);
    expect(stil.transformOrigin).toEqual([o.daireX, o.boy / 2, 0]);
    // Kanvas birebir: padding 5px 11px 5px 5px, köşe 18, transform-origin 18px 50%, iki satırda yükseklik 38.
    expect(stil).toEqual(expect.objectContaining({ paddingLeft: 5, paddingRight: 11, paddingVertical: 5, borderRadius: 18, gap: 7 }));
    expect(o.daireX).toBe(18);
    expect(o.boy).toBe(38);
    expect(pay.sol - KATEGORI_SECILI.pay).toBeGreaterThanOrEqual(o.daireX * 0.12);
    expect(pay.sag - KATEGORI_SECILI.pay).toBeGreaterThanOrEqual((o.en - o.daireX) * 0.12);
    // Engel kutusu büyümüş hap: dairenin merkezinden sola daireX × 1,12, sağa (en − daireX) × 1,12; konumun üstüne taşmaz.
    const k = pinKutusu(p, 0, 0);
    expect(k.x1).toBeCloseTo(-o.daireX * 1.12, 6);
    expect(k.x2).toBeCloseTo((o.en - o.daireX) * 1.12, 6);
    expect(k.y1).toBeCloseTo((-o.boy / 2) * 1.12, 6);
  });
});

describe('#964 KK8: ekran okuyucu — sıra numarası yok', () => {
  it('pin ve satır yalnız adla; listedeyse "listende"; seçili pinde ikinci satır ve "seçili"', () => {
    expect(v37ErisimMetni('Kökez Çarşısı', false)).toBe('Kökez Çarşısı');
    expect(v37ErisimMetni('Kökez Çarşısı', true)).toBe(t('kesfet.v24.pinListedeNumarasiz', { ad: 'Kökez Çarşısı' }));
    const p = v37KategoriPini({ id: 'o:p1', konum: { lat: 0, lng: 0 }, ad: 'Kökez Çarşısı', renk: haritaV37.carsi, glif: 'carsi', erisim: v37ErisimMetni('Kökez Çarşısı', false), z: 969, alt: 'Çarşı · ~4 dk' });
    expect(pinErisimEtiketi(p)).toBe('Kökez Çarşısı');
    expect(pinErisimEtiketi({ ...p, secili: true })).toBe(`Kökez Çarşısı, Çarşı · ${t('harita.yaklasik')} ${t('harita.dakika', { n: 4 })}, ${t('harita.secili')}`);
    expect(pinErisimEtiketi(p)).not.toMatch(/\d/);
  });
});

describe('#964 KK3 · KK4: liste = harita', () => {
  it('başlık "… öneri": bölge, Merkez, il, elle gezinme, eksiz ad', () => {
    expect(v37Baslik({ bolgeAdi: 'Merkez', merkez: true, sayi: 14 })).toBe('Merkezde 14 öneri');
    expect(v37Baslik({ bolgeAdi: 'Bolu', merkez: false, sayi: 23 })).toBe("Bolu'da 23 öneri");
    expect(v37Baslik({ bolgeAdi: 'Gölcük', merkez: false, sayi: 4 })).toBe("Gölcük'te 4 öneri");
    expect(v37Baslik({ bolgeAdi: null, merkez: false, sayi: 8 })).toBe('Bu alanda 8 öneri');
  });

  it('listede olan yer düşer; bu ekranda eklenen kalır; sıra korunur', () => {
    const yerler = [{ place_id: 'a' }, { place_id: 'b' }, { place_id: 'c' }, { place_id: 'd' }];
    const listede = (id: string) => id === 'b' || id === 'c';
    expect(onerilerdeKalanlar(yerler, listede, new Set()).map((y) => y.place_id)).toEqual(['a', 'd']);
    expect(onerilerdeKalanlar(yerler, listede, new Set(['c'])).map((y) => y.place_id)).toEqual(['a', 'c', 'd']);
  });
});

describe('#964 KK5: kart yukarı çekilince büyük sayfa', () => {
  it('yukarı yol ya da hız eşiği aşılınca açılır; az çekiş açmaz', () => {
    expect(kartAcilirMi(KART_ACMA_YOLU, 0)).toBe(true);
    expect(kartAcilirMi(10, FIRLATMA_HIZI)).toBe(true);
    expect(kartAcilirMi(10, 100)).toBe(false);
    expect(kartAcilirMi(-80, -900)).toBe(false);
  });
});
