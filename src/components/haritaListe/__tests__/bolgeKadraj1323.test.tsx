// #1323 (test kullanıcısı koşu 21, web 390×844, Bolu): Yer ekle › bölge seçiciden Mudurnu seçilince yerler kadrajın alt kenarına
// sıkışıyor, üst üçte ikisi boş kalıyor; 8 önerinin 1'i kadrajın dışında. Kök neden: bölge kadrajı yerlerin sınır kutusuna
// sığıyordu. Yerlerin çoğu kasabada, biri birkaç km ötedeyse kutunun ortası boş araziye düşer, kasabadakiler kadrajın bir
// köşesine sıkışır. Yan paylar da 48 pt'ydi: kenardaki pinin adı (dairenin sağında, sığmazsa solunda) ekrandan taşıyordu.
// Şimdi kamera bölgenin ortasında (yerlerin ortancası), bütün yerler içeride, iki yanda pay en uzun pin adı kadar.
// Koordinatlar `ilFiksturu`'nun elle verilmiş yaklaşık noktaları (Google verisi değil).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { daireAdGenisligi, sigdirmaKamerasi, V40 } from '@/components/harita/geo';
import { YAN_KENAR, type HaritaPini, type HaritaSigdirma, type Konum } from '@/components/harita/tipler';
import { bolgeleriTuret } from '@/features/yerler/haritaV24';
import { bolgeKadrajAdPayi, bolgeKadrajNoktalari, KADRAJ_AD_KENARI } from '@/features/yerler/haritaV40';
import { BOLU_MERKEZ, boluYerleri } from '@/testYardim/ilFiksturu';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type HaritaP = { sigdir?: HaritaSigdirma; pinler?: HaritaPini[] };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const BOLU = boluYerleri();
const BOLGELER = bolgeleriTuret(BOLU, BOLU_MERKEZ);
const MUDURNU = BOLGELER.find((b) => b.ad === 'Mudurnu')!;
const MUDURNU_YERLERI = BOLU.filter((y) => MUDURNU.yerler.includes(y.place_id));
const NOKTALAR: Konum[] = MUDURNU_YERLERI.map((y) => ({ lat: y.lat!, lng: y.lng! }));
const ADLAR = MUDURNU_YERLERI.map((y) => y.ad);
const PAY = bolgeKadrajAdPayi(ADLAR.map((ad) => ({ ad, v40Bicim: 'pin' as const })));

/** Telefon 390 × 844; yüzen üst alan (arama + hap + çipler) ~120, kısa sayfa 96 (kosu7_1057 ile aynı varsayım). */
const EKRAN = { genislik: 390, yukseklik: 844 };
const UST = 24 + 120;
const ALT = 16 + 96;
const BANT = { ust: UST, alt: EKRAN.yukseklik - ALT };

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

/** Sığdırma kamerası (fitBounds / fitToCoordinates ile aynı hesap) ve bir yerin ekrandaki noktası. */
function kamera(noktalar: Konum[], sol: number, sag: number) {
  const { merkez, zoom } = sigdirmaKamerasi(noktalar, EKRAN, { top: UST, bottom: ALT, left: sol, right: sag }, { kesirli: true });
  const olcek = 256 * 2 ** zoom;
  return (k: Konum) => ({ x: EKRAN.genislik / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: EKRAN.yukseklik / 2 + (dunyaY(k.lat) - dunyaY(merkez.lat)) * olcek });
}

const ortanca = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
};
/** Kasaba: yerlerin ortancası (çoğunluk). */
const KASABA = { lat: ortanca(NOKTALAR.map((n) => n.lat)), lng: ortanca(NOKTALAR.map((n) => n.lng)) };

/** Pin dairesi ve adı (v40: dairenin 4 pt sağında; `solda`: solunda) görünür alanda mı. */
function gorunur(ekranda: (k: Konum) => { x: number; y: number }, i: number, solda = false) {
  const n = ekranda(NOKTALAR[i]);
  const r = V40.pin / 2;
  const ad = V40.adBosluk + daireAdGenisligi(ADLAR[i]);
  const [x1, x2] = solda ? [n.x - r - ad, n.x + r] : [n.x - r, n.x + r + ad];
  return x1 >= 0 && x2 <= EKRAN.genislik && n.y - r >= BANT.ust && n.y + r <= BANT.alt;
}

describe('#1323 bölge kadrajı (saf hesap)', () => {
  it('fikstür: Mudurnu 8 yer, biri kasabadan km ötede (koşu 21 ile aynı biçim)', () => {
    expect(NOKTALAR).toHaveLength(8);
    const uzak = NOKTALAR.filter((n) => Math.abs(n.lat - KASABA.lat) > 0.01 || Math.abs(n.lng - KASABA.lng) > 0.01);
    expect(uzak).toHaveLength(1);
  });

  it('eski kadraj (sınır kutusu, yanlar 48): kasaba kadrajın ortasında değil, en doğudaki ad ekrandan taşıyor', () => {
    const ekranda = kamera(NOKTALAR, YAN_KENAR, YAN_KENAR);
    const k = ekranda(KASABA);
    const ortaY = (BANT.ust + BANT.alt) / 2;
    // Kasaba görünür alanın alt üçte birinde; üstü boş.
    expect(k.y - ortaY).toBeGreaterThan((BANT.alt - BANT.ust) / 6);
    expect(NOKTALAR.every((_, i) => gorunur(ekranda, i))).toBe(false);
  });

  it('yeni kadraj: kasaba görünür alanın ortasında, bütün yerler içeride; ad sağda da solda da ekranda', () => {
    const ekranda = kamera(bolgeKadrajNoktalari(NOKTALAR), PAY, PAY);
    const k = ekranda(KASABA);
    const ortaY = (BANT.ust + BANT.alt) / 2;
    expect(Math.abs(k.x - EKRAN.genislik / 2)).toBeLessThan(1);
    expect(Math.abs(k.y - ortaY)).toBeLessThan(1);
    for (let i = 0; i < NOKTALAR.length; i++) {
      expect(gorunur(ekranda, i)).toBe(true);
      // `v40Yerlesim` adı sola çevirebilir (`adSolda`): en batıdaki yerin adı solda da taşmaz.
      expect(gorunur(ekranda, i, true)).toBe(true);
    }
  });

  it('yalnız sağa pay verilseydi en batıdaki yerin sola dönen adı taşardı', () => {
    const ekranda = kamera(bolgeKadrajNoktalari(NOKTALAR), YAN_KENAR, PAY);
    expect(NOKTALAR.every((_, i) => gorunur(ekranda, i, true))).toBe(false);
  });

  it('ortanca kutunun ortasıysa (tek küme, iki yer) noktalar olduğu gibi; tek yer tek nokta', () => {
    const iki = [{ lat: 40.1, lng: 31.1 }, { lat: 40.2, lng: 31.3 }];
    expect(bolgeKadrajNoktalari(iki)).toEqual(iki);
    const simetrik = [{ lat: 40, lng: 31 }, { lat: 40.1, lng: 31.1 }, { lat: 40.2, lng: 31.2 }];
    expect(bolgeKadrajNoktalari(simetrik)).toEqual(simetrik);
    expect(bolgeKadrajNoktalari([{ lat: 40, lng: 31 }])).toEqual([{ lat: 40, lng: 31 }]);
    // Ortanca kenara yakınsa köşeler ortancaya göre simetrik.
    const [a, b] = bolgeKadrajNoktalari([{ lat: 40, lng: 31 }, { lat: 40, lng: 31 }, { lat: 40.3, lng: 31.6 }]);
    expect(a).toEqual({ lat: 40 - 0.3, lng: 31 - 0.6 });
    expect(b.lat).toBeCloseTo(40.3);
    expect(b.lng).toBeCloseTo(31.6);
  });

  it('ad payı: pinin çizdiği metin (ad ?? hapMetin) + yarıçap + ad boşluğu + 16; adsızsa 48', () => {
    expect(bolgeKadrajAdPayi([])).toBe(YAN_KENAR);
    expect(bolgeKadrajAdPayi([{ ad: '' }, { ad: ' ' }])).toBe(YAN_KENAR);
    expect(bolgeKadrajAdPayi([{ ad: 'A', v40Bicim: 'pin' }])).toBe(YAN_KENAR);
    const uzun = 'Mudurnu Yıldırım Bayezid Camii';
    expect(bolgeKadrajAdPayi([{ ad: 'Ab', v40Bicim: 'pin' }, { ad: uzun, v40Bicim: 'pin' }])).toBe(KADRAJ_AD_KENARI + V40.pin / 2 + V40.adBosluk + daireAdGenisligi(uzun));
    expect(bolgeKadrajAdPayi([{ hapMetin: uzun, v40Bicim: 'pin' }])).toBe(KADRAJ_AD_KENARI + V40.pin / 2 + V40.adBosluk + daireAdGenisligi(uzun));
    // Listendeki pinin dairesi büyük (26): pay 1 pt artar.
    expect(bolgeKadrajAdPayi([{ ad: uzun, v40Bicim: 'listende' }])).toBe(KADRAJ_AD_KENARI + V40.listende / 2 + V40.adBosluk + daireAdGenisligi(uzun));
  });
});

function Ekran() {
  return (
    <HaritaListe
      yerler={BOLU as HaritaListeYeri[]}
      kategoriler={['doga', 'yemek', 'tarih', 'carsi']}
      ipucuAnahtari="test1323"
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

describe('#1323 bölge seçici › bölgeye git', () => {
  it('kamera bölgenin ortasına, sağda pin adına yer açarak sığar; "Tüm Bolu" açılış kadrajında kalır', () => {
    render(<Ekran />);
    const tum = mockHarita.son.sigdir;
    expect(tum?.sag).toBeUndefined();
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId(`v40-secici-${MUDURNU.id}`));
    const k = mockHarita.son.sigdir!;
    expect(k.noktalar).toEqual(bolgeKadrajNoktalari(NOKTALAR));
    // Pay pinlerin çizdiği metinden: haritadaki adlı her bölge pininin metni (ad ?? hapMetin) satırın adı; nokta olanlar adsız.
    // Hangi pinin noktaya ineceği zoom'a bağlı, pay hepsinin adına yer açar (çizilenlerin payından küçük değil).
    const adi = new Map<string, string>(MUDURNU_YERLERI.map((y) => [`o:${y.place_id}`, y.ad]));
    const cizilen = (mockHarita.son.pinler ?? []).filter((x) => adi.has(x.id));
    expect(cizilen.length).toBeGreaterThan(0);
    for (const x of cizilen) if (x.ad ?? x.hapMetin) expect(x.ad ?? x.hapMetin).toBe(adi.get(x.id));
    expect(k.sag).toBeGreaterThanOrEqual(bolgeKadrajAdPayi(cizilen));
    expect(k.sol).toBe(k.sag);
    expect(k.sag).toBe(PAY);
    expect(k.sag).toBeGreaterThan(YAN_KENAR);
    // Kasaba kadrajın ortasında.
    const ekranda = kamera(k.noktalar, k.sol!, k.sag!);
    expect(Math.abs(ekranda(KASABA).y - (BANT.ust + BANT.alt) / 2)).toBeLessThan(1);
    expect(Math.abs(ekranda(KASABA).x - EKRAN.genislik / 2)).toBeLessThan(1);

    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId('v40-secici-tum'));
    expect(mockHarita.son.sigdir?.sag).toBeUndefined();
    expect(mockHarita.son.sigdir?.sol).toBeUndefined();
  });
});
