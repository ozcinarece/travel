// #1065 (#1064 takibi): Yer ekle haritasında da listedekiler, doğru başlık metni, adsız pin olmasın, bölge seçimi korunsun.
// Saf kurallar ve pin görünümü: KK2 · KK9 metinleri, KK3 · KK7 adsız tikli kategori pini, KK5 sekmeye uyan listedekiler, KK8 ad
// önbelleğe sonradan gelince haber, KK10 seçili adsız pinde hap yok, KK6 Google'a yeni istek yok. Ekran testleri:
// `kesfetIlListesi401` · `yerEkle902` · `kesfetGeriAl387` (KK1), `haritaV33920` (KK2 · KK9), `sihirbazHaritasi1056` (KK4 · KK5 · KK8).
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { kategoriCapasi, kategoriSeciliHapVar, kategoriSeciliKutusu, kategoriSeciliOlcusu, KATEGORI_SECILI, seciliHapMerkezi } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import { cipeUyar } from '@/features/sihirbaz/onerilenler';
import { HafifOnbellek } from '@/features/yerler/hafifOnbellek';
import type { HafifYer } from '@/features/yerler/api';
import type { V24Yer } from '@/features/yerler/haritaV24';
import { listedekiPinleri, type ListedekiYer } from '@/features/yerler/haritaV32';
import { ilKategorisi, kategoriGorunumu } from '@/features/yerler/haritaV37';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const MUZE: ListedekiYer = { place_id: 'g-muze', ad: null, lat: 40.74, lng: 31.61, primary_type: 'museum' };
const LOKANTA: ListedekiYer = { place_id: 'g-lokanta', ad: 'Mengen Aşçısı', lat: 40.741, lng: 31.611, primary_type: 'restaurant' };
const TIPSIZ: ListedekiYer = { place_id: 'g-tipsiz', ad: null, lat: 40.742, lng: 31.612, primary_type: null };
const oneri = (place_id: string, kategori: string, ad: string): V24Yer => ({ place_id, ad, no: 1, lat: 40.7, lng: 31.6, ilce: null, kategori, primary_type: null });
const pinler = (listedekiler: readonly ListedekiYer[], ek: { yerler?: V24Yer[]; kategori?: string | null; cizilen?: string[] } = {}) =>
  listedekiPinleri({ listedekiler, yerler: ek.yerler ?? [], cizilen: new Set(ek.cizilen ?? []), kategori: ek.kategori, altMetin: () => '' });

describe('#1065 KK2 · KK9: başlıktaki bilgi metni', () => {
  it('"Listendekiler gizli" yerine "Listendekiler haritada ✓ ile"; ekran okuyucu simge yerine "tikle işaretli" okur', () => {
    expect(t('kesfet.v37.listendekilerHaritada')).toBe('Listendekiler haritada ✓ ile');
    expect(t('kesfet.v37.listendekilerHaritadaEtiket')).toBe('Listendekiler haritada tikle işaretli');
    expect(t('kesfet.v37.listendekilerHaritadaEtiket')).not.toContain('✓');
  });
});

describe('#1065 KK3 · KK7: adı bellekte olmayan listedeki yer v37 tikli kategori pini', () => {
  it('kategori glifi ve tik (`hapRozet: "tik"`), kategori rengi; ad yok (saklanmaz), ekran okuyucu "Listendeki yer, Müze" (#1125 KK3); boş daire değil', () => {
    const [p] = pinler([MUZE]);
    const g = kategoriGorunumu(null, 'museum');
    expect(p).toEqual(expect.objectContaining({ id: 'm:g-muze', tur: 'kategori', glif: 'muze', renk: g.renk, hapRozet: 'tik', hapMetin: '', erisim: 'Listendeki yer, Müze' }));
    expect(g.glif).toBe('muze');
    expect(p.ad).toBeUndefined();
    // Boş daire değil: v37 kategori dairesi turuncu ve tikli çizilir.
    const r = render(<PinIcerigi pin={p} />);
    expect(r.getByTestId('kategori-daire-tik')).toBeTruthy();
    expect(r.queryByTestId('kategori-ad')).toBeNull();
  });

  it('tipi bilinmeyen adsız yer de tikli kategori pini ("Diğer" glifi); ekran okuyucu yalnız "Listendeki yer" (#1125 KK3)', () => {
    const [p] = pinler([TIPSIZ]);
    expect(p).toEqual(expect.objectContaining({ tur: 'kategori', glif: 'diger', hapRozet: 'tik', erisim: t('kesfet.v39.listedeAdsiz') }));
    // Tanınmayan tip ("Mekan") kategori diye okunmaz.
    const [q] = pinler([{ ...TIPSIZ, primary_type: 'bilinmeyen_tip' }]);
    expect(q.erisim).toBe(t('kesfet.v39.listedeAdsiz'));
  });

  it('#1125 KK3: adsız tikli pinin ekran okuyucu etiketi kategoriyi de okur; adı bellekteyse ad okunur (kategori değil)', () => {
    expect(t('kesfet.v39.listedeAdsizKategori', { kategori: 'Müze' })).toBe('Listendeki yer, Müze');
    expect(pinler([{ ...MUZE, place_id: 'g-kafe', primary_type: 'cafe' }])[0].erisim).toBe('Listendeki yer, Kafe');
    expect(pinler([LOKANTA])[0].erisim).toBe(t('kesfet.v24.pinListedeNumarasiz', { ad: 'Mengen Aşçısı' }));
  });
});

describe('#1065 KK5: listedeki tikli pinler seçili kategori sekmesine uyar', () => {
  it('"Yemek"te müze tiki yok, lokanta var; sekme yokken (Hepsi) hepsi', () => {
    expect(pinler([MUZE, LOKANTA], { kategori: 'yemek' }).map((p) => p.id)).toEqual(['m:g-lokanta']);
    expect(pinler([MUZE, LOKANTA], { kategori: 'muze' }).map((p) => p.id)).toEqual(['m:g-muze']);
    expect(pinler([MUZE, LOKANTA, TIPSIZ], { kategori: null }).map((p) => p.id)).toEqual(['m:g-muze', 'm:g-lokanta', 'm:g-tipsiz']);
    expect(pinler([MUZE, LOKANTA, TIPSIZ]).map((p) => p.id)).toEqual(['m:g-muze', 'm:g-lokanta', 'm:g-tipsiz']);
  });

  it('önerilerdeki listedeki yer satırın kategorisiyle; tipi bilinmeyen ("Diğer") hiçbir kategori sekmesinde yok', () => {
    const yerler = [oneri('il-1', 'tarih', 'Kadı Camii')];
    const listedeki: ListedekiYer = { place_id: 'il-1', ad: null, lat: 40.7, lng: 31.6, primary_type: 'restaurant' };
    expect(pinler([listedeki], { yerler, kategori: 'tarih' }).map((p) => p.id)).toEqual(['o:il-1']);
    expect(pinler([listedeki], { yerler, kategori: 'yemek' })).toEqual([]);
    expect(pinler([TIPSIZ], { kategori: 'tarih' })).toEqual([]);
    expect(ilKategorisi(null, 'park')).toBe('doga');
    expect(ilKategorisi(null, 'gas_station')).toBeNull();
    expect(ilKategorisi('carsi', 'museum')).toBe('carsi');
  });

  it('sihirbazın Google sekmeleri: Yemek · Kafe · Manzara kategori kuralıyla; Görmen gerekenler ve Rehberden hepsi', () => {
    expect(cipeUyar('yemek', 'museum')).toBe(false);
    expect(cipeUyar('yemek', 'restaurant')).toBe(true);
    expect(cipeUyar('kafe', 'cafe')).toBe(true);
    expect(cipeUyar('gormen', 'restaurant')).toBe(true);
    expect(cipeUyar('rehber', null)).toBe(true);
  });

  it('#1065 KK1: ekranın kendi çizdiği pinle (ör. arama sonucu) aynı kimlik ikinci kez çizilmez', () => {
    expect(pinler([MUZE, LOKANTA], { cizilen: ['m:g-muze'] }).map((p) => p.id)).toEqual(['m:g-lokanta']);
  });
});

describe('#1065 KK8 · KK6: ad önbelleğe sonradan girince haber verilir; Google isteği yok', () => {
  const yer = (place_id: string, ad: string): HafifYer => ({ place_id, ad, lat: 40.7, lng: 31.6, primary_type: 'museum', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' });

  it('yeni ad (ya da değişen ad) `adAbone` dinleyicisini çağırır ve sürümü artırır; aynı ad, saat ya da fotoğraf yazımı çağırmaz', () => {
    const getir = jest.fn(async () => [] as HafifYer[]);
    const o = new HafifOnbellek(getir);
    const dinleyici = jest.fn();
    const birak = o.adAbone(dinleyici);
    const s0 = o.adAnlik();
    o.yaz([yer('p1', 'Eti Müzesi')], 'pro');
    expect(dinleyici).toHaveBeenCalledTimes(1);
    expect(o.adAnlik()).toBe(s0 + 1);
    expect(o.oku('p1')?.ad).toBe('Eti Müzesi');
    // Aynı ad (ör. puan grubu yazımı) haber vermez: pinler boşuna yeniden kurulmaz.
    o.yaz([yer('p1', 'Eti Müzesi')], 'hafif');
    expect(dinleyici).toHaveBeenCalledTimes(1);
    o.yaz([yer('p1', 'Eti Arkeoloji Müzesi')], 'pro');
    expect(dinleyici).toHaveBeenCalledTimes(2);
    birak();
    o.yaz([yer('p2', 'Kubbealtı')], 'pro');
    expect(dinleyici).toHaveBeenCalledTimes(2);
    // KK6: dinlemek ve okumak istek atmaz.
    expect(getir).not.toHaveBeenCalled();
  });
});

describe('#1065 KK10: seçili adsız pinde Lacivert ad hapı yok, yalnız seçili daire', () => {
  const adsiz = { ...pinler([MUZE])[0], secili: true };

  it('görünüm: 34 pt seçili daire var, ad hapı yok', () => {
    const r = render(<PinIcerigi pin={adsiz} />);
    expect(r.getByTestId('pin-secili')).toBeTruthy();
    expect(r.getByTestId('kategori-daire-tik')).toBeTruthy();
    expect(r.queryByTestId('pin-secili-hap')).toBeNull();
    // Adlı seçili pinde hap yerinde kalır.
    const adli = { ...pinler([LOKANTA])[0], secili: true };
    expect(render(<PinIcerigi pin={adli} />).getByTestId('pin-secili-hap')).toHaveTextContent('Mengen Aşçısı');
  });

  it('ölçü, çapa ve kamera: yalnız daire (hap payı yok); çapa dairenin merkezi', () => {
    expect(kategoriSeciliHapVar(adsiz)).toBe(false);
    expect(kategoriSeciliOlcusu(adsiz)).toEqual({ en: KATEGORI_SECILI.cap, boy: KATEGORI_SECILI.cap, daireX: KATEGORI_SECILI.cap / 2 });
    expect(kategoriSeciliKutusu(adsiz)).toEqual({ sol: 17, sag: 17, yari: 17 });
    expect(kategoriCapasi(adsiz, false)).toEqual({ x: 0.5, y: 0.5 });
    expect(seciliHapMerkezi({ lat: 40, lng: 31 }, adsiz, 0.001)).toEqual({ lat: 40, lng: 31 });
  });
});
