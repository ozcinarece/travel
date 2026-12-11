// #1374 (test kullanıcısı koşu 27, web 390×844, Bolu): Yer ekle › bölge seçiciden "Bolu Merkez" seçilince liste "Merkezde 11
// öneri" diyor, haritada önerilerin 8–9'u şehir merkezinde tek yumak; kadraj çok geniş (boş dağ, köy). Kök neden: bölge kadrajı
// (#1323) bölgenin BÜTÜN yerlerine, ortancanın çevresinde simetrik sığıyordu. Merkez'e küçük grup birleşimiyle katılan ~10 km
// ötedeki Akkaya kadrajı ~20 km'nin üstüne çıkarıyor, görünüm il (uzak) seviyesine düşüyor: hiçbir öneri adlı değil, şehirdeki
// noktalar birbirinin üstünde. Şimdi ortancadan `BOLGE_CEKIRDEK_M`'den (7 km, bölge grubunun yarıçapı) uzak yerler, en çok 2 ve
// bölgenin en çok dörtte biriyse kadrajı genişletmez (kanvas `Harita_v40_BolgeSecici`: "Seçince … harita o bölgeye yakınlaşır").
// Ürün (PR #1389, 11 Aralık): üçte bir sınırı Nevşehir Merkez'de 18 yerin 6'sını (şehir merkezi dahil) dışarıda bırakıyordu;
// bölge kadrajının zoomu en çok 15 (Göynük 17,3'e, iki yakın yer + uzak bir yer 20,3'e çıkıyordu).
// Koordinatlar `ilFiksturu`'nun elle verilmiş yaklaşık noktaları (Google verisi değil).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { yanPaylari } from '@/components/harita/cekirdek/kamera';
import { bolgeHesapla, mesafeM, sigdirmaKamerasi, v40Yaricap, zoomTavaniNoktalari } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, HaritaSigdirma, Konum } from '@/components/harita/tipler';
import { bolgeleriTuret } from '@/features/yerler/haritaV24';
import { haritaSeviyesi } from '@/features/yerler/haritaV32';
import { ayrismaOlcegi } from '@/features/yerler/haritaV39';
import { BOLGE_CEKIRDEK_M, BOLGE_KADRAJ_EN_COK_ZOOM, bolgeCekirdegi, bolgeKadrajNoktalari, bolgeKadrajYanPayi, v40Ekrani, v40OneriPini, v40Yerlesim } from '@/features/yerler/haritaV40';
import { BOLU_MERKEZ, boluYerleri, ilYerleri } from '@/testYardim/ilFiksturu';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { sigdir?: HaritaSigdirma; pinler?: HaritaPini[]; onBolgeDegisti?: (b: HaritaBolgesi) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const BOLU = boluYerleri();
const BOLGELER = bolgeleriTuret(BOLU, BOLU_MERKEZ);
const bolgeYerleri = (ad: string) => {
  const b = BOLGELER.find((x) => x.ad === ad)!;
  return { b, yerler: BOLU.filter((y) => b.yerler.includes(y.place_id)) };
};
const konumlar = (ys: readonly { lat: number | null; lng: number | null }[]): Konum[] => ys.map((y) => ({ lat: y.lat!, lng: y.lng! }));
const MERKEZ = bolgeYerleri('Merkez');
const MERKEZ_NOKTALARI = konumlar(MERKEZ.yerler);
const AKKAYA = MERKEZ.yerler.find((y) => y.ad === 'Akkaya Travertenleri')!;
const SEHIRDEKILER = MERKEZ.yerler.filter((y) => y !== AKKAYA);

/** Telefon 390 × 844; yüzen üst alan ~120, kısa sayfa 96 (bolgeKadraj1323 ile aynı varsayım). */
const EN = 390;
const YUKSEKLIK = 844;
const UST = 24 + 120;
const ALT = 16 + 96;

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const dunyaLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Sığdırma kamerası (fitBounds ile aynı hesap), görünen bölge ve ekrandaki nokta. `enCokZoom`: istekteki tavan (web ve native
 * kutuyu `zoomTavaniNoktalari` ile büyütür).
 */
function kamera(noktalar: Konum[], pay: number, enCokZoom?: number) {
  const yan = yanPaylari({ sol: pay, sag: pay }, EN);
  const olcu = { genislik: EN, yukseklik: YUKSEKLIK };
  const kenar = { top: UST, bottom: ALT, left: yan.sol, right: yan.sag };
  const kutu = enCokZoom === undefined ? noktalar : zoomTavaniNoktalari(noktalar, olcu, kenar, enCokZoom);
  const { merkez, zoom } = sigdirmaKamerasi(kutu, olcu, kenar, { kesirli: true });
  const olcek = 256 * 2 ** zoom;
  const my = dunyaY(merkez.lat);
  const latDelta = dunyaLat(my - YUKSEKLIK / 2 / olcek) - dunyaLat(my + YUKSEKLIK / 2 / olcek);
  const bolge = bolgeHesapla(merkez, latDelta, (EN / olcek) * 360, zoom);
  const ekranda = (k: Konum) => ({ x: EN / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: YUKSEKLIK / 2 + (dunyaY(k.lat) - dunyaY(merkez.lat)) * olcek });
  return { zoom, bolge, ekranda };
}

/** İki gövde kenarlarıyla en çok bu kadar (pt) iç içe girerse yine ayrı görünür (değen iki nokta). */
const KENAR_DEGMESI = 2;

/** Bölgenin haritadaki yerleşimi (kaymış konumlarla) ve birbirine binen gövde çiftleri (ekranda, pt). */
const PAY = bolgeKadrajYanPayi([{ v40Bicim: 'pin' as const }]);

function gorunum(noktalar: Konum[]) {
  const k = kamera(noktalar, PAY, BOLGE_KADRAJ_EN_COK_ZOOM);
  const seviye = haritaSeviyesi(k.bolge, 'uzak');
  const pinler = MERKEZ.yerler.map((y) => v40OneriPini({ ...y, lat: y.lat!, lng: y.lng! }, { enSevilen: false }));
  const yerlesim = v40Yerlesim({ pinler, olcek: ayrismaOlcegi(k.bolge, EN), uzak: seviye === 'uzak', ekran: v40Ekrani(k.bolge, EN) });
  const sehirde = yerlesim.filter((p) => p.id !== `o:${AKKAYA.place_id}`);
  let binen = 0;
  for (let i = 0; i < sehirde.length; i++) {
    for (let j = i + 1; j < sehirde.length; j++) {
      const a = k.ekranda(sehirde[i].konum);
      const b = k.ekranda(sehirde[j].konum);
      if (Math.hypot(a.x - b.x, a.y - b.y) < v40Yaricap(sehirde[i]) + v40Yaricap(sehirde[j]) - KENAR_DEGMESI) binen++;
    }
  }
  return { ...k, seviye, adli: sehirde.filter((p) => !!p.ad).length, binen };
}

const ortanca = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
};

/** #1323 kadrajı (çekirdek yokken): bütün yerler, ortancanın çevresinde en uzak yere kadar simetrik. */
function eskiKadraj(noktalar: Konum[]): Konum[] {
  const lat = noktalar.map((n) => n.lat);
  const lng = noktalar.map((n) => n.lng);
  const m = { lat: ortanca(lat), lng: ortanca(lng) };
  const yLat = Math.max(m.lat - Math.min(...lat), Math.max(...lat) - m.lat);
  const yLng = Math.max(m.lng - Math.min(...lng), Math.max(...lng) - m.lng);
  return [
    { lat: m.lat - yLat, lng: m.lng - yLng },
    { lat: m.lat + yLat, lng: m.lng + yLng },
  ];
}

describe('#1374 bölge çekirdeği (saf hesap)', () => {
  it('fikstür: Merkez 12 yer; Akkaya bölgenin ortancasından 7 km\'den uzak, kalan 11 şehirde (koşu 27 ile aynı biçim)', () => {
    expect(MERKEZ.yerler).toHaveLength(12);
    const m = { lat: ortanca(MERKEZ_NOKTALARI.map((n) => n.lat)), lng: ortanca(MERKEZ_NOKTALARI.map((n) => n.lng)) };
    expect(mesafeM(m, AKKAYA as Konum)).toBeGreaterThan(BOLGE_CEKIRDEK_M);
    expect(SEHIRDEKILER.every((y) => mesafeM(m, y as Konum) < 2_000)).toBe(true);
  });

  it('Merkez: çekirdek şehirdeki 11 yer; Akkaya kadrajı genişletmez', () => {
    expect(bolgeCekirdegi(MERKEZ_NOKTALARI)).toEqual(konumlar(SEHIRDEKILER));
    expect(bolgeKadrajNoktalari(MERKEZ_NOKTALARI)).toEqual(bolgeKadrajNoktalari(konumlar(SEHIRDEKILER)));
  });

  it('çekirdek 7 km: bölge grubunun yarıçapı', () => {
    const m = { lat: 40, lng: 31 };
    const kuzey = (km: number) => ({ lat: m.lat + km / 111.32, lng: m.lng });
    const kasaba = [m, m, m, m, m];
    expect(bolgeCekirdegi([...kasaba, kuzey(6.9)])).toHaveLength(6);
    expect(bolgeCekirdegi([...kasaba, kuzey(7.1)])).toEqual(kasaba);
  });

  it('koşu 27 biçimi: 11 yerin 2\'si uzak (iki ayrı yönde) — çekirdek şehirdeki 9 yer', () => {
    const m = { lat: 40, lng: 31 };
    const sehir = Array.from({ length: 9 }, (_, i) => ({ lat: m.lat + i * 0.0005, lng: m.lng + (i % 3) * 0.0007 }));
    const uzaklar = [
      { lat: 40.09, lng: 31 },
      { lat: 40, lng: 30.88 },
    ];
    expect(bolgeCekirdegi([...sehir, ...uzaklar])).toEqual(sehir);
  });

  it('uzak yer 2\'den ya da bölgenin dörtte birinden çoksa (tek çekirdek yok) bütün yerler kadrajda kalır (#1323)', () => {
    const m = { lat: 40, lng: 31 };
    const uzak = { lat: 40.2, lng: 31 };
    const tekrar = (n: number, k: Konum) => Array.from({ length: n }, () => k);
    // 8 yerin 2'si (dörtte biri) uzak: çekirdeğe sığar. 7 yerin 2'si: hepsi kalır. 12 yerin 3'ü (dörtte biri ama 2'den çok):
    // hepsi kalır. 3 yerin 1'i: hepsi kalır. İki kasaba (4 + 3): hepsi kalır.
    expect(bolgeCekirdegi([...tekrar(6, m), ...tekrar(2, uzak)])).toHaveLength(6);
    expect(bolgeCekirdegi([...tekrar(5, m), ...tekrar(2, uzak)])).toHaveLength(7);
    expect(bolgeCekirdegi([...tekrar(9, m), ...tekrar(3, uzak)])).toHaveLength(12);
    expect(bolgeCekirdegi([...tekrar(2, m), uzak])).toHaveLength(3);
    expect(bolgeCekirdegi([...tekrar(4, m), ...tekrar(3, uzak)])).toHaveLength(7);
    // Gölcük: 4 yerin ikisi ortancadan 7 km'den uzak — hepsi kalır.
    const golcuk = konumlar(bolgeYerleri('Gölcük').yerler);
    expect(bolgeCekirdegi(golcuk)).toEqual(golcuk);
  });

  it('Mudurnu (#1323: biri ~4 km ötede) değişmez; 4\'ten az yer aynen döner (dörtte biri aşağı yuvarlı 0: dışarıda yer kalamaz)', () => {
    const mudurnu = konumlar(bolgeYerleri('Mudurnu').yerler);
    expect(bolgeCekirdegi(mudurnu)).toEqual(mudurnu);
    const iki = [{ lat: 40, lng: 31 }, { lat: 41, lng: 31 }];
    expect(bolgeCekirdegi(iki)).toEqual(iki);
    const uc = [{ lat: 40, lng: 31 }, { lat: 40, lng: 31 }, { lat: 41, lng: 31 }];
    expect(bolgeCekirdegi(uc)).toEqual(uc);
  });
});

describe('#1374 Bolu Merkez kadrajı (390 × 844)', () => {
  it('eski kadraj (bütün yerler): il (uzak) görünümü, şehirde adlı öneri yok, noktalar üst üste (yumak)', () => {
    const eski = gorunum(eskiKadraj(MERKEZ_NOKTALARI));
    expect(eski.seviye).toBe('uzak');
    expect(eski.adli).toBe(0);
    expect(eski.binen).toBeGreaterThan(10);
  });

  it('yeni kadraj: harita şehre yakınlaşır (uzak değil), şehirdeki yerler kadrajın içinde, adlı ve ayrık', () => {
    const yeni = gorunum(bolgeKadrajNoktalari(MERKEZ_NOKTALARI));
    expect(yeni.seviye).not.toBe('uzak');
    expect(yeni.zoom).toBeGreaterThanOrEqual(14);
    for (const y of SEHIRDEKILER) {
      const n = yeni.ekranda(y as Konum);
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(EN);
      expect(n.y).toBeGreaterThanOrEqual(UST);
      expect(n.y).toBeLessThanOrEqual(YUKSEKLIK - ALT);
    }
    // Şehrin 11 önerisinin 4'ü adlı, kalanı ayrı nokta (#1291 nokta kuralı); hiçbir iki gövde üst üste değil.
    expect(yeni.adli).toBeGreaterThanOrEqual(4);
    expect(yeni.binen).toBe(0);
  });
});

describe('#1374 Ürün kararı (11 Aralık): en çok 2 yer dışarıda, zoom en çok 15', () => {
  const nevsehir = ilYerleri('nevsehir');
  const NEV_MERKEZ = (() => {
    const b = bolgeleriTuret(nevsehir.yerler, nevsehir.merkez).find((x) => x.ad === 'Merkez')!;
    return konumlar(nevsehir.yerler.filter((y) => b.yerler.includes(y.place_id)));
  })();

  it('Nevşehir Merkez: 18 yerin hepsi kadrajda (üçte bir sınırıyla 6\'sı, şehir merkezi dahil, dışarıda kalıyordu)', () => {
    expect(NEV_MERKEZ).toHaveLength(18);
    expect(bolgeCekirdegi(NEV_MERKEZ)).toEqual(NEV_MERKEZ);
    const k = kamera(bolgeKadrajNoktalari(NEV_MERKEZ), PAY, BOLGE_KADRAJ_EN_COK_ZOOM);
    const disarida = NEV_MERKEZ.filter((y) => {
      const n = k.ekranda(y);
      return n.x < 0 || n.x > EN || n.y < UST - 1 || n.y > YUKSEKLIK - ALT + 1;
    });
    expect(disarida).toEqual([]);
  });

  it('Göynük: iki göl dışarıda kalır, zoom en çok 15 (tavansız 17,3)', () => {
    const goynuk = konumlar(bolgeYerleri('Göynük').yerler);
    expect(goynuk.length - bolgeCekirdegi(goynuk).length).toBe(2);
    expect(kamera(bolgeKadrajNoktalari(goynuk), PAY).zoom).toBeGreaterThan(17);
    expect(kamera(bolgeKadrajNoktalari(goynuk), PAY, BOLGE_KADRAJ_EN_COK_ZOOM).zoom).toBeLessThanOrEqual(15);
  });

  it('3 yakın yer (yan yana iki yer, 150 m ötede bir yer): tavan kadrajı belirler — zoom 15 (tavansız 16\'nın üstü), hepsi kadrajda', () => {
    const a = { lat: 40.4, lng: 31.6 };
    const uc = [a, { lat: 40.4002, lng: 31.6003 }, { lat: 40.4 + 0.15 / 111.2, lng: 31.6 }];
    expect(bolgeCekirdegi(uc)).toEqual(uc);
    // Tavan fiilen zorlanır: tavansız sığdırma 16'yı aşar; tavanla tam 15'e iner (tavan 16 olsaydı 16 kalırdı).
    expect(kamera(bolgeKadrajNoktalari(uc), PAY).zoom).toBeGreaterThan(16);
    const k = kamera(bolgeKadrajNoktalari(uc), PAY, BOLGE_KADRAJ_EN_COK_ZOOM);
    expect(k.zoom).toBeCloseTo(15, 6);
    for (const y of uc) {
      const n = k.ekranda(y);
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(EN);
      expect(n.y).toBeGreaterThanOrEqual(UST - 1);
      expect(n.y).toBeLessThanOrEqual(YUKSEKLIK - ALT + 1);
    }
  });

  it('yan yana iki yer (çekirdek kuralı yok): zoom en çok 15, tavansız sokak seviyesi', () => {
    const iki = [{ lat: 40.4, lng: 31.6 }, { lat: 40.4002, lng: 31.6003 }];
    expect(kamera(bolgeKadrajNoktalari(iki), PAY).zoom).toBeGreaterThan(18);
    expect(kamera(bolgeKadrajNoktalari(iki), PAY, BOLGE_KADRAJ_EN_COK_ZOOM).zoom).toBeCloseTo(15, 6);
  });

  it('zoomTavaniNoktalari: tavanı aşmayan kutu aynen döner; aşan kutu ortası yerinde büyür', () => {
    const genis = [{ lat: 40.3, lng: 31.5 }, { lat: 40.5, lng: 31.7 }];
    const olcu = { genislik: EN, yukseklik: YUKSEKLIK };
    const kenar = { top: UST, bottom: ALT, left: 48, right: 48 };
    expect(zoomTavaniNoktalari(genis, olcu, kenar, 15)).toEqual(genis);
    const dar = [{ lat: 40.4, lng: 31.6 }, { lat: 40.4002, lng: 31.6003 }];
    const kutu = zoomTavaniNoktalari(dar, olcu, kenar, 15);
    expect(sigdirmaKamerasi(kutu, olcu, kenar, { kesirli: true }).zoom).toBeCloseTo(15, 6);
    expect((kutu[0].lng + kutu[1].lng) / 2).toBeCloseTo((dar[0].lng + dar[1].lng) / 2, 9);
    // Aynı yerdeki noktalar da (sıfır genişlikli kutu) tavana iner.
    expect(sigdirmaKamerasi(zoomTavaniNoktalari([dar[0], dar[0]], olcu, kenar, 15), olcu, kenar, { kesirli: true }).zoom).toBeCloseTo(15, 6);
  });
});

function Ekran() {
  return (
    <HaritaListe
      yerler={BOLU as HaritaListeYeri[]}
      kategoriler={['doga', 'yemek', 'tarih', 'carsi']}
      ipucuAnahtari="test1374"
      kategori={null}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={BOLU_MERKEZ}
      ilkMerkez={BOLU_MERKEZ}
      ilkZoom={9}
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      ust={(u: V40UstAlan): ReactNode => (
        <View>
          <Text>{u.aramaMetni}</Text>
          {u.bolgeHapi}
          {u.cipler}
        </View>
      )}
    />
  );
}

describe('#1374 bölge seçici › Bolu Merkez', () => {
  it('kadraj şehre sığar (Akkaya dışarıda); liste ve haritadaki öneriler aynı (Akkaya listede ve pin olarak kalır)', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId(`v40-secici-${MERKEZ.b.id}`));
    const k = mockHarita.son.sigdir!;
    expect(k.noktalar).toEqual(bolgeKadrajNoktalari(konumlar(SEHIRDEKILER)));
    for (const n of k.noktalar) expect(mesafeM(BOLU_MERKEZ, n)).toBeLessThan(BOLGE_CEKIRDEK_M);
    // Hiçbir öneri gizlenmez: Akkaya haritanın pinlerinde ve listede.
    expect(mockHarita.son.pinler?.some((p) => p.id === `o:${AKKAYA.place_id}`)).toBe(true);
    expect(screen.getAllByText(AKKAYA.ad).length).toBeGreaterThan(0);
    expect(k.enCokZoom).toBe(BOLGE_KADRAJ_EN_COK_ZOOM);
  });

  it('Göynük seçilince istek zoom tavanını taşır: kamera en çok 15', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId(`v40-secici-${bolgeYerleri('Göynük').b.id}`));
    const k = mockHarita.son.sigdir!;
    expect(k.enCokZoom).toBe(15);
    expect(kamera(k.noktalar, k.sol ?? 48, k.enCokZoom).zoom).toBeLessThanOrEqual(15);
  });
});
