// #908 (kanvas `Harita_v32_Secili` · `Harita_v32_Zoom`, not `nHarita32`): harita seçili durumu ve yakınlaştıkça ayrıntı — saf
// kurallar (seviye, bölge kümeleri, seviyeye göre pinler, yakında çakışma, ikinci satır), tek çekirdeğin seçili görünümü
// (`seciliGorunum`), pin görünümleri (iki satırlı hap, bölge kümesi, kısa adlı daire) ve ekran okuyucu metinleri.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { bolgeKumePini, pinBolgesi, pinTuru, seciliGorunum, v24YerPini } from '@/components/harita/cekirdek/pinler';
import { bolgeHesapla, daireAdGenisligi, gizliEtiketler, ikiSatirHapOlcusu, IKI_SATIR_PAY, pinZ, SECILI_OLCEK, v18Capasi } from '@/components/harita/geo';
import { isaretciPlani } from '@/components/harita/isaretciler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini } from '@/components/harita/tipler';
import { bolgeHapSatiri, bolgeleriTuret } from '@/features/yerler/haritaV24';
import { bolgeKumeleri, otelHapa, etkinSeviye, haritaSeviyesi, kumeErisimMetni, pinAltMetni, seviyeBicimi, seviyePinleri, UZAK_KM, YAKIN_KM } from '@/features/yerler/haritaV32';
import { okunurSure, pinErisimEtiketi } from '@/features/yerler/yerEkleV18';
import { t } from '@/i18n';
import { haritaV32, renk } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

/** Görünen alanın uzun kenarı ~km olan bölge (Bolu enleminde; enlem kenarı uzun). */
const bolgeKm = (km: number, merkez = { lat: 40.74, lng: 31.6 }) => bolgeHesapla(merkez, km / 111.32, km / 111.32 / 2);

const yer = (no: number, ad: string, lat: number, lng: number, ilce: string) => ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori: 'carsi' });
const YERLER = [yer(1, 'Kökez Çarşısı', 40.742, 31.611, 'Merkez'), yer(2, 'Kubbealtı', 40.736, 31.6, 'Merkez'), yer(3, 'Abant Gölü', 40.61, 31.28, 'Mudurnu'), yer(4, 'Mudurnu Arasta', 40.6, 31.3, 'Mudurnu')];
const OTEL = { lat: 40.735, lng: 31.607 };

describe('#908 KK5–KK7: seviye', () => {
  it('uzak > 40 km, yakın < 12 km, arası orta; eşik çevresinde seviye korunur', () => {
    expect(haritaSeviyesi(bolgeKm(UZAK_KM + 5))).toBe('uzak');
    expect(haritaSeviyesi(bolgeKm(20))).toBe('orta');
    expect(haritaSeviyesi(bolgeKm(YAKIN_KM - 3))).toBe('yakin');
    // Sınırın hemen öbür yanında önceki seviye kalır (gidip gelme yok).
    expect(haritaSeviyesi(bolgeKm(UZAK_KM - 2), 'uzak')).toBe('uzak');
    expect(haritaSeviyesi(bolgeKm(UZAK_KM + 2), 'orta')).toBe('orta');
    expect(haritaSeviyesi(bolgeKm(YAKIN_KM + 1), 'yakin')).toBe('yakin');
    expect(haritaSeviyesi(bolgeKm(YAKIN_KM - 1), 'orta')).toBe('orta');
    expect(haritaSeviyesi(null, 'yakin')).toBe('yakin');
    expect(haritaSeviyesi(null)).toBe('orta');
  });
  it('bölge yoksa uzak ortaya iner (anlamsız sayı kümesi yok); "Tüm {il}" seçiliyken yakın ortaya iner', () => {
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: false, tumIl: true })).toBe('orta');
    // #1057 ek (b): "Tüm {il}"de bölgeler kümeye inmez (uzak ortaya iner); bölge kümeleri yalnız elle uzaklaşınca.
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: true })).toBe('orta');
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false })).toBe('uzak');
    expect(etkinSeviye({ ham: 'yakin', bolgeVar: true, tumIl: true })).toBe('orta');
    expect(etkinSeviye({ ham: 'yakin', bolgeVar: true, tumIl: false })).toBe('yakin');
    // Kümeye / bölge hapına dokununca (bölge seçili) geniş bölge de uzak kalmaz: aynı bölge yine küme olarak görünmesin.
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false, bolgeSecili: true })).toBe('orta');
    expect(seviyeBicimi('uzak')).toBe('daire');
    expect(seviyeBicimi('orta')).toBe('daire');
    expect(seviyeBicimi('yakin')).toBe('hap');
  });
});

describe('#908 KK1: pinin ikinci satırı', () => {
  it('"kategori · ~N dk" (otele süre, km yok); otel yoksa yalnız kategori; konumsuz yer süresiz', () => {
    expect(pinAltMetni('Çarşı', { lat: 40.742, lng: 31.611 }, OTEL)).toMatch(/^Çarşı · ~\d+ dk$/);
    expect(pinAltMetni('Çarşı', { lat: 40.742, lng: 31.611 }, null)).toBe('Çarşı');
    expect(pinAltMetni(null, { lat: null, lng: null }, OTEL)).toBe('');
  });
});

describe('#908 KK5: bölge kümeleri', () => {
  // #975: küçük liste; 6 yer eşiği `haritaV24.test.ts`'de.
  const bolgeler = bolgeleriTuret(YERLER, OTEL, 1);
  it('her bölge için bir küme: sayı bölgedeki yer sayısı, konum yerlerin ortası, ekran okuyucu "Merkez, 2 yer, yakınlaştırmak için dokun"', () => {
    expect(bolgeler.map((b) => b.ad)).toEqual(['Merkez', 'Mudurnu']);
    const kumeler = bolgeKumeleri(bolgeler, YERLER);
    expect(kumeler).toHaveLength(2);
    const [merkez] = kumeler;
    expect(merkez).toEqual(expect.objectContaining({ tur: 'bolge', etiket: '2', hapMetin: 'Merkez', erisim: 'Merkez, 2 yer, yakınlaştırmak için dokun' }));
    expect(merkez.konum.lat).toBeCloseTo((40.742 + 40.736) / 2, 6);
    expect(pinBolgesi(merkez.id)).toBe(bolgeler[0].id);
    expect(pinBolgesi('o:p1')).toBeNull();
    expect(pinTuru(merkez)).toBe('oneri');
    // Kategori süzgeci bölgeyi boşaltırsa küme çizilmez.
    expect(bolgeKumeleri(bolgeler, YERLER.slice(0, 2))).toHaveLength(1);
    expect(kumeErisimMetni('Gölcük', 4)).toBe(t('kesfet.v32.kumeEtiket', { ad: 'Gölcük', n: 4 }));
  });

  it('#1051 KK2: küme sayısı = aynı bölgenin hap sayısı (`oneriSayisi`); konum yine yalnız konumlu yerlerden; 0 olan küme yok', () => {
    const konumsuz = { place_id: 'p9', ad: 'Konumsuz', no: 9, lat: null, lng: null, ilce: 'Merkez', kategori: 'carsi' };
    // Konumsuz yer bölgeye girmez (bolgeleriTuret yalnız konumlu); gecenler'de olması sayıyı ve konumu değiştirmez.
    const gecenler = [...YERLER, konumsuz];
    const listede = (id: string) => id === 'p1';
    const haplar = bolgeHapSatiri({ bolgeler, gecenler, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede });
    const kumeler = bolgeKumeleri(bolgeler, gecenler, listede);
    for (const k of kumeler) {
      const hap = haplar.find((h) => h.id === pinBolgesi(k.id))!;
      expect(k.etiket).toBe(String(hap.sayi));
      expect(k.erisim).toBe(kumeErisimMetni(k.hapMetin!, hap.sayi));
    }
    // Merkez: p1 eklendi → 1 öneri; konum iki konumlu yerin (p1, p2) ortası, eklenen yer konumda kalır.
    expect(kumeler[0]).toEqual(expect.objectContaining({ etiket: '1', hapMetin: 'Merkez' }));
    expect(kumeler[0].konum.lat).toBeCloseTo((40.742 + 40.736) / 2, 6);
    expect(kumeler[0].konum.lng).toBeCloseTo((31.611 + 31.6) / 2, 6);
    // Bölgenin bütün yerleri eklendi: hap yok (KK1), küme de yok; eklenen yerler uzakta kendi tikli pininde.
    const ekli = (id: string) => id === 'p3' || id === 'p4';
    expect(bolgeKumeleri(bolgeler, YERLER, ekli).map((k) => k.hapMetin)).toEqual(['Merkez']);
    const uzak = seviyePinleri({ yerler: YERLER, bolgeler, seviye: 'uzak', eklendi: ekli, listede: ekli, altMetin: () => '' });
    expect(uzak.map((p) => `${p.tur}:${p.id}`)).toEqual([`bolge:b:${bolgeler[0].id}`, 'kategori:o:p3', 'kategori:o:p4']);
    // Uzak seviyede küme sayısı da hapla aynı.
    expect(seviyePinleri({ yerler: YERLER, bolgeler, seviye: 'uzak', eklendi: listede, listede, altMetin: () => '' })[0].etiket).toBe('1');
  });

  it('#964: uzak: kümeler + bu ekranda eklenen yer (tik) ayrı + seçili yer; orta ve yakın: aynı numarasız kategori pini', () => {
    const ortak = { yerler: YERLER, bolgeler, eklendi: (id: string) => id === 'p3', altMetin: (id: string) => `alt-${id}` };
    const uzak = seviyePinleri({ ...ortak, seviye: 'uzak', secili: 'p4' });
    expect(uzak.map((p) => `${p.tur}:${p.id}`)).toEqual([`bolge:b:${bolgeler[0].id}`, `bolge:b:${bolgeler[1].id}`, 'kategori:o:p3', 'kategori:o:p4']);
    expect(uzak.find((p) => p.id === 'o:p3')?.hapRozet).toBe('tik');
    const orta = seviyePinleri({ ...ortak, seviye: 'orta' });
    expect(orta).toHaveLength(4);
    expect(orta[0]).toEqual(expect.objectContaining({ tur: 'kategori', ad: 'Kökez Çarşısı', hapMetin: 'Kökez Çarşısı', hapAlt: 'alt-p1', erisim: 'Kökez Çarşısı' }));
    expect(orta[0].etiket).toBeUndefined();
    expect(orta[0].hapRozet).toBeUndefined();
    expect(orta[2]).toEqual(expect.objectContaining({ hapRozet: 'tik', z: 999 }));
    const yakin = seviyePinleri({ ...ortak, seviye: 'yakin' });
    expect(yakin).toEqual(orta);
  });
});

describe('#908 KK6: çakışan ad', () => {
  it('orta seviyede çakışan kısa ad gizlenir, daire (numara) kalır; ad dairenin sağında engel kutusu alır', () => {
    const d = (no: number, lng: number) => v24YerPini({ id: `o:p${no}`, konum: { lat: 40.74, lng }, bicim: 'daire', ad: `Uzun Bir Yer Adı ${no}`, no, z: 1000 - no, daireAdi: true });
    const bolge = bolgeHesapla({ lat: 40.74, lng: 31.6 }, 0.1, 0.1);
    // ~40 px arayla iki daire: birincinin adı ikincinin dairesine biner → gizlenir; ikincinin adı sağda boş → görünür.
    const gizli = gizliEtiketler([d(1, 31.6), d(2, 31.6 + (40 / 390) * 0.1)], bolge, { genislik: 390, yukseklik: 760 });
    expect(gizli.etiket.has('o:p1')).toBe(true);
    expect(gizli.etiket.has('o:p2')).toBe(false);
  });
});

describe('#908 KK1: seçili görünüm (tek çekirdek)', () => {
  const daire = v24YerPini({ id: 'o:p5', konum: { lat: 0, lng: 0 }, bicim: 'daire', ad: 'Kökez Çarşısı', no: 5, z: 995, alt: 'Çarşı · ~4 dk', daireAdi: true });
  it('ikinci satırı olan daire seçilince iki satırlı hap olur (adı düşer, hapMetin kalır); seçili değilse aynı nesne', () => {
    expect(seciliGorunum(daire)).toBe(daire);
    const secili = seciliGorunum({ ...daire, secili: true });
    expect(secili).toEqual(expect.objectContaining({ tur: 'hap', hapMetin: 'Kökez Çarşısı', hapAlt: 'Çarşı · ~4 dk', etiket: '5', secili: true }));
    expect(secili.ad).toBeUndefined();
    // Seçili pin en önde.
    expect(pinZ(secili)).toBeGreaterThan(pinZ(bolgeKumePini({ bolgeId: 'x', konum: { lat: 0, lng: 0 }, ad: 'A', sayi: 3, erisim: '' })));
  });
  it('diğer pinler (durak, otel evi, ikinci satırsız hap) değişmez', () => {
    const durak: HaritaPini = { id: 'd', tur: 'durak', konum: { lat: 0, lng: 0 }, renk: '#000', secili: true };
    expect(seciliGorunum(durak)).toBe(durak);
    const ev: HaritaPini = { id: 'e', tur: 'daire', hapRozet: 'ev', konum: { lat: 0, lng: 0 }, renk: '#000', secili: true, hapAlt: '' };
    expect(seciliGorunum(ev)).toBe(ev);
    const hap = v24YerPini({ id: 'h', konum: { lat: 0, lng: 0 }, bicim: 'hap', ad: 'A', no: 1 });
    expect(seciliGorunum({ ...hap, secili: true }).tur).toBe('hap');
  });
  it('işaretçi planı seçimi `seciliId` ile işler: seçili daire iki satırlı hap olarak çizilir, diğerleri aynı anahtarla kalır', () => {
    const diger = v24YerPini({ id: 'o:p6', konum: { lat: 1, lng: 1 }, bicim: 'daire', ad: 'B', no: 6, alt: 'x', daireAdi: true });
    const bos = { etiket: new Set<string>(), detay: new Set<string>() };
    const once = isaretciPlani([daire, diger], bos, 12, true, null);
    const sonra = isaretciPlani([daire, diger], bos, 12, true, 'o:p5');
    expect(sonra[0].pin.tur).toBe('hap');
    expect(sonra[0].anahtar).not.toBe(once[0].anahtar);
    expect(sonra[1].anahtar).toBe(once[1].anahtar);
  });
  it('iki satırlı hapın çapası ucu (alt orta); seçili %12 büyük; bölge kümesinin çapası merkez', () => {
    const hap: HaritaPini = { ...seciliGorunum({ ...daire, secili: true }) };
    const o = ikiSatirHapOlcusu(hap);
    expect(o.olcek).toBe(SECILI_OLCEK);
    expect(o.boy).toBeCloseTo(38 * SECILI_OLCEK, 6);
    expect(v18Capasi(hap)).toEqual({ x: 0.5, y: (o.boy + IKI_SATIR_PAY) / (o.boy + 2 * IKI_SATIR_PAY) });
    expect(ikiSatirHapOlcusu({ ...hap, secili: false }).boy).toBe(38);
    expect(ikiSatirHapOlcusu({ hapMetin: 'A', hapAlt: '' }).boy).toBe(32);
    expect(v18Capasi({ tur: 'bolge' })).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('#908 KK8: otel her seviyede "Otel" hapı', () => {
  it('ek pinlerdeki ev dairesi hapa döner; diğer pinler ve değişiklik yoksa dizi aynı', () => {
    const ev: HaritaPini = { id: 'otel:1', tur: 'daire', hapRozet: 'ev', hapMetin: 'Otel', konum: { lat: 0, lng: 0 }, renk: renk.ana };
    const tik: HaritaPini = { id: 'm:1', tur: 'daire', hapRozet: 'tik', konum: { lat: 0, lng: 0 }, renk: renk.ana };
    expect(otelHapa([ev, tik]).map((p) => p.tur)).toEqual(['hap', 'daire']);
    const yalniz = [tik];
    expect(otelHapa(yalniz)).toBe(yalniz);
  });
});

describe('#908 KK10: ekran okuyucu', () => {
  it('seçili pin "seçili" diye okunur (ikinci satırıyla); küme "Merkez, 8 yer, yakınlaştırmak için dokun"', () => {
    const p = v24YerPini({ id: 'o:p5', konum: { lat: 0, lng: 0 }, bicim: 'daire', ad: 'Kökez Çarşısı', no: 5, erisim: '5, Kökez Çarşısı', alt: 'Çarşı · ~4 dk' });
    expect(pinErisimEtiketi(p)).toBe('5, Kökez Çarşısı');
    expect(pinErisimEtiketi(seciliGorunum({ ...p, secili: true }))).toBe(`5, Kökez Çarşısı, Çarşı · yaklaşık 4 dakika, ${t('harita.secili')}`);
    // "~" sesli okunmaz.
    expect(okunurSure('Doğa · ~1 sa 10 dk')).toBe('Doğa · yaklaşık 1 saat 10 dakika');
    const kume = bolgeKumePini({ bolgeId: 'bolge:p1', konum: { lat: 0, lng: 0 }, ad: 'Merkez', sayi: 8, erisim: kumeErisimMetni('Merkez', 8) });
    expect(pinErisimEtiketi(kume)).toBe('Merkez, 8 yer, yakınlaştırmak için dokun');
  });
});

describe('#908 pin görünümleri (kanvas ölçüleri)', () => {
  it('iki satırlı hap: beyaz, Lacivert rozet; seçili Lacivert zemin, beyaz rozet, #C9D2F2 alt satır, %12 büyük', () => {
    const p = v24YerPini({ id: 'o:p5', konum: { lat: 0, lng: 0 }, bicim: 'hap', ad: 'Kökez Çarşısı', no: 5, alt: 'Çarşı · ~4 dk' });
    const r = render(<PinIcerigi pin={p} />);
    expect(StyleSheet.flatten(r.getByTestId('pin-iki-satir').props.style).backgroundColor).toBe(renk.zemin);
    expect(r.getByText('Çarşı · ~4 dk')).toBeTruthy();
    const s = render(<PinIcerigi pin={{ ...p, secili: true }} />);
    const kutu = StyleSheet.flatten(s.getByTestId('pin-secili').props.style);
    expect(kutu.backgroundColor).toBe(renk.ana);
    expect(kutu.borderRadius).toBeCloseTo(16 * SECILI_OLCEK, 6);
    const alt = StyleSheet.flatten(s.getByText('Çarşı · ~4 dk').props.style);
    expect(alt.color).toBe(haritaV32.seciliAlt);
    expect(alt.fontSize).toBeCloseTo(11 * SECILI_OLCEK, 6);
  });
  it('bölge kümesi: Lacivert hap, beyaz dairede sayı + bölge adı', () => {
    const r = render(<PinIcerigi pin={bolgeKumePini({ bolgeId: 'b1', konum: { lat: 0, lng: 0 }, ad: 'Merkez', sayi: 8, erisim: '' })} />);
    expect(StyleSheet.flatten(r.getByTestId('bolge-kume').props.style).backgroundColor).toBe(renk.ana);
    expect(r.getByText('8')).toBeTruthy();
    expect(r.getByText('Merkez')).toBeTruthy();
  });
  it('orta seviye daire: kısa ad sağda (#2B3245), sabit genişlikte; solda görünmez eş yok; çapa dairenin merkezi', () => {
    const p = v24YerPini({ id: 'o:p7', konum: { lat: 0, lng: 0 }, bicim: 'daire', ad: 'Bolu Çikolatacısı', no: 7, daireAdi: true });
    const r = render(<PinIcerigi pin={p} />);
    const ad = StyleSheet.flatten(r.getByTestId('daire-ad').props.style);
    expect(ad.color).toBe(haritaV32.pinAdi);
    expect(ad.width).toBe(daireAdGenisligi('Bolu Çikolatacısı'));
    expect(r.getAllByText('Bolu Çikolatacısı')).toHaveLength(1);
    // Görünüm: pay 3 + daire 30 + 3 + ad + pay 3 → merkez soldan 18.
    expect(v18Capasi(p, true)).toEqual({ x: 18 / (3 + 30 + 3 + daireAdGenisligi('Bolu Çikolatacısı') + 3), y: 0.5 });
    expect(v18Capasi(p, false)).toEqual({ x: 0.5, y: 0.5 });
    const g = render(<PinIcerigi pin={p} etiketGizli />);
    expect(g.queryByTestId('daire-ad')).toBeNull();
    expect(g.getByText('7')).toBeTruthy();
  });
});
