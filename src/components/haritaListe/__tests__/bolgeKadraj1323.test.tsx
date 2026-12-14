// #1323 (test kullanıcısı koşu 21, web 390×844, Bolu): Yer ekle › bölge seçiciden Mudurnu seçilince yerler kadrajın alt kenarına
// sıkışıyor, üst üçte ikisi boş kalıyor; 8 önerinin 1'i kadrajın dışında. Kök neden: bölge kadrajı yerlerin sınır kutusuna
// sığıyordu. Yerlerin çoğu kasabada, biri birkaç km ötedeyse kutunun ortası boş araziye düşer, kasabadakiler kadrajın bir
// köşesine sıkışır. Kenardaki pinin adı (dairenin sağında) ekrandan taşıyordu.
// Şimdi kamera bölgenin ortasında (yerlerin ortancası), bütün yerler içeride; yan pay sabit (en büyük daire + 16), kenardaki adı
// `v40Yerlesim` ekrana sığdırır: sağa sığmayan ad sola döner, sola da sığmazsa yer noktaya iner. Ada göre pay (162'ye kadar) dar
// telefonda zoom'u il görünümüne düşürüyordu (Ürün incelemesi).
// Koordinatlar `ilFiksturu`'nun elle verilmiş yaklaşık noktaları (Google verisi değil).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import { yanPaylari } from '@/components/harita/cekirdek/kamera';
import { bolgeHesapla, daireAdGenisligi, sigdirmaKamerasi, V40, v40AdKutusu } from '@/components/harita/geo';
import { YAN_KENAR, type HaritaBolgesi, type HaritaPini, type HaritaSigdirma, type Konum } from '@/components/harita/tipler';
import { bolgeleriTuret } from '@/features/yerler/haritaV24';
import { haritaSeviyesi } from '@/features/yerler/haritaV32';
import { ayrismaOlcegi } from '@/features/yerler/haritaV39';
import { bolgeKadrajNoktalari, bolgeKadrajYanPayi, KADRAJ_KENARI, v40Ekrani, v40OneriPini, v40Yerlesim, type V40Ekran } from '@/features/yerler/haritaV40';
import { BOLU_MERKEZ, boluYerleri } from '@/testYardim/ilFiksturu';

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
const MUDURNU = BOLGELER.find((b) => b.ad === 'Mudurnu')!;
const MUDURNU_YERLERI = BOLU.filter((y) => MUDURNU.yerler.includes(y.place_id));
const NOKTALAR: Konum[] = MUDURNU_YERLERI.map((y) => ({ lat: y.lat!, lng: y.lng! }));
const PAY = bolgeKadrajYanPayi(MUDURNU_YERLERI.map(() => ({ v40Bicim: 'pin' as const })));

/** Telefon 390 (ya da 360) × 844; yüzen üst alan (arama + hap + çipler) ~120, kısa sayfa 96 (kosu7_1057 ile aynı varsayım). */
const YUKSEKLIK = 844;
const UST = 24 + 120;
const ALT = 16 + 96;
const BANT = { ust: UST, alt: YUKSEKLIK - ALT };

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const dunyaLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Sığdırma kamerası (fitBounds / fitToCoordinates ile aynı hesap; yan paylar haritadaki gibi `yanPaylari` kısıtıyla), görünen
 * bölge ve bir yerin ekrandaki noktası.
 */
function kamera(noktalar: Konum[], sol: number, sag: number, en = 390) {
  const yan = yanPaylari({ sol, sag }, en);
  const { merkez, zoom } = sigdirmaKamerasi(noktalar, { genislik: en, yukseklik: YUKSEKLIK }, { top: UST, bottom: ALT, left: yan.sol, right: yan.sag }, { kesirli: true });
  const olcek = 256 * 2 ** zoom;
  const ekranda = (k: Konum) => ({ x: en / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: YUKSEKLIK / 2 + (dunyaY(k.lat) - dunyaY(merkez.lat)) * olcek });
  const my = dunyaY(merkez.lat);
  const latDelta = dunyaLat(my - YUKSEKLIK / 2 / olcek) - dunyaLat(my + YUKSEKLIK / 2 / olcek);
  const bolge = bolgeHesapla(merkez, latDelta, (en / olcek) * 360, zoom);
  return { zoom, bolge, ekranda, en };
}
type Kamera = ReturnType<typeof kamera>;

const ortanca = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
};
/** Kasaba: yerlerin ortancası (çoğunluk). */
const KASABA = { lat: ortanca(NOKTALAR.map((n) => n.lat)), lng: ortanca(NOKTALAR.map((n) => n.lng)) };

/** Pin dairesi (ve `ad` verilirse adı: sağda ya da `solda`) görünür alanda mı. */
function gorunur(k: Kamera, i: number, ad?: { solda: boolean }) {
  const n = k.ekranda(NOKTALAR[i]);
  const r = V40.pin / 2;
  const w = ad ? V40.adBosluk + daireAdGenisligi(MUDURNU_YERLERI[i].ad) : 0;
  const [x1, x2] = ad?.solda ? [n.x - r - w, n.x + r] : [n.x - r, n.x + r + w];
  return x1 >= 0 && x2 <= k.en && n.y - r >= BANT.ust && n.y + r <= BANT.alt;
}

/** Haritanın yerleşimi (ölçek ve ekranın kenarı kameranın görünen bölgesinden). */
function yerlesim(k: Kamera, ekranli = true) {
  const pinler = MUDURNU_YERLERI.map((y) => v40OneriPini({ ...y, lat: y.lat!, lng: y.lng! }, { enSevilen: false }));
  return v40Yerlesim({ pinler, olcek: ayrismaOlcegi(k.bolge, k.en), uzak: false, ekran: ekranli ? v40Ekrani(k.bolge, k.en) : null });
}

/** Adı ekrandan taşan pinler. */
function tasanlar(k: Kamera, pinler: HaritaPini[]) {
  return pinler.filter((p) => {
    if (!p.ad) return false;
    const i = MUDURNU_YERLERI.findIndex((y) => `o:${y.place_id}` === p.id);
    return !gorunur(k, i, { solda: !!p.adSolda });
  });
}

describe('#1323 bölge kadrajı (saf hesap)', () => {
  // #1442 (Ürün kararı a, https://github.com/ozcinarece/travel/issues/1442#issuecomment-7656670249): Bolu 46 → 45, Mudurnu 8 → 7
  // YALNIZ o37 (Mudurnu Demirciler Caddesi) yüzünden. o37'nin place_id'si başka bir yere çıkıyordu (KK3b, null); caddesi OSM'de
  // bu adla bulunamadı (`osm` koşuları 48993129860, 48993461763, 48993139785, 48993473536). Konumu doğrulanmayan satır ne listede
  // ne haritada (liste = harita, #1056): `icerik/iller/bolu.json` o37 `gorunur: false`. OSM'de cadde düzeltilirse `osm` yeniden
  // koşar, o37'ye `osm` yazılıp `gorunur` kaldırılır ve Mudurnu 8'e döner (Bolu toplamı 44; o6/o48 kimliksiz, #1442).
  it('fikstür: Mudurnu 7 yer, biri kasabadan km ötede (koşu 21 ile aynı biçim)', () => {
    expect(NOKTALAR).toHaveLength(7);
    const uzak = NOKTALAR.filter((n) => Math.abs(n.lat - KASABA.lat) > 0.01 || Math.abs(n.lng - KASABA.lng) > 0.01);
    expect(uzak).toHaveLength(1);
  });

  it('eski kadraj (sınır kutusu, yanlar 48): kasaba kadrajın ortasında değil, en doğudaki ad ekrandan taşıyor', () => {
    const k = kamera(NOKTALAR, YAN_KENAR, YAN_KENAR);
    const ortaY = (BANT.ust + BANT.alt) / 2;
    // Kasaba görünür alanın alt üçte birinde; üstü boş.
    expect(k.ekranda(KASABA).y - ortaY).toBeGreaterThan((BANT.alt - BANT.ust) / 6);
    expect(NOKTALAR.every((_, i) => gorunur(k, i, { solda: false }))).toBe(false);
  });

  it('yan pay sabit: en büyük daire + 16 (öneri 28, listende 29), ada bağlı değil', () => {
    expect(PAY).toBe(KADRAJ_KENARI + V40.pin / 2);
    expect(PAY).toBe(28);
    expect(bolgeKadrajYanPayi([])).toBe(28);
    expect(bolgeKadrajYanPayi([{ v40Bicim: 'pin' }, { v40Bicim: 'listende' }])).toBe(KADRAJ_KENARI + V40.listende / 2);
  });

  it.each([360, 390])('%i pt: Mudurnu "uzak" görünüme düşmez, zoom eski kadrajdan en çok ~1 kademe düşük', (en) => {
    const eski = kamera(NOKTALAR, YAN_KENAR, YAN_KENAR, en);
    const yeni = kamera(bolgeKadrajNoktalari(NOKTALAR), PAY, PAY, en);
    // "Tüm Bolu"dan (uzak) gelinir: eşiğin uzak tarafındaki pay da hesaba katılır.
    expect(haritaSeviyesi(yeni.bolge, 'uzak')).not.toBe('uzak');
    expect(haritaSeviyesi(yeni.bolge)).toBe('orta');
    expect(eski.zoom - yeni.zoom).toBeLessThanOrEqual(1);
    // Ada göre pay (en uzun ad: 162) il görünümüne düşürüyordu.
    expect(haritaSeviyesi(kamera(bolgeKadrajNoktalari(NOKTALAR), 162, 162, en).bolge, 'uzak')).toBe('uzak');
  });

  it.each([360, 390])('yeni kadraj (%i pt): kasaba ortada, bütün pinler içeride, her ad ekranda (sağda, solda ya da nokta)', (en) => {
    const k = kamera(bolgeKadrajNoktalari(NOKTALAR), PAY, PAY, en);
    const ortaY = (BANT.ust + BANT.alt) / 2;
    expect(Math.abs(k.ekranda(KASABA).x - en / 2)).toBeLessThan(1);
    expect(Math.abs(k.ekranda(KASABA).y - ortaY)).toBeLessThan(1);
    for (let i = 0; i < NOKTALAR.length; i++) {
      expect(gorunur(k, i)).toBe(true);
      // Daire ekranın kenarından en az 16 pt içeride.
      const x = k.ekranda(NOKTALAR[i]).x;
      expect(x - V40.pin / 2).toBeGreaterThanOrEqual(KADRAJ_KENARI - 0.5);
      expect(x + V40.pin / 2).toBeLessThanOrEqual(en - KADRAJ_KENARI + 0.5);
    }
    const pinler = yerlesim(k);
    // Hiçbir öneri gizlenmez; hiçbir ad ekrandan taşmaz.
    expect(pinler).toHaveLength(NOKTALAR.length);
    expect(tasanlar(k, pinler)).toEqual([]);
  });

  it('ekranın kenarını bilmeyen yerleşimde kenardaki ad ekrandan taşardı', () => {
    const k = kamera(bolgeKadrajNoktalari(NOKTALAR), PAY, PAY);
    expect(tasanlar(k, yerlesim(k, false)).length).toBeGreaterThan(0);
  });
});

describe('#1323 v40Yerlesim: ekranın kenarı', () => {
  // Ekran 0,01 boylam, 400 px; ölçek ekranınkiyle aynı.
  const EKRAN: V40Ekran = { bati: 31, dogu: 31.01, en: 400 };
  const OLCEK = 400 / 0.01;
  const pin = (lngPx: number, ad: string, listende = false): HaritaPini =>
    v40OneriPini({ place_id: 'a', ad, no: 1, lat: 40.5, lng: 31 + lngPx / OLCEK, ilce: null, kategori: 'doga' }, { enSevilen: false, listende });
  const tek = (p: HaritaPini, ekran: V40Ekran | null = EKRAN) => v40Yerlesim({ pinler: [p], olcek: OLCEK, uzak: false, ekran })[0];
  const AD = 'Sünnet Göleti';
  const w = V40.pin / 2 + V40.adBosluk + daireAdGenisligi(AD);

  it('ortadaki ad sağda; sağa sığmayan ad sola döner', () => {
    const orta = tek(pin(200, AD));
    expect(orta).toMatchObject({ ad: AD, v40Bicim: 'pin' });
    expect(orta.adSolda).toBeUndefined();
    const sagda = tek(pin(400 - w + 1, AD));
    expect(sagda).toMatchObject({ ad: AD, adSolda: true });
    expect(v40AdKutusu(sagda, 400 - w + 1, 0, true).x1).toBeGreaterThanOrEqual(0);
  });

  it('kenar bilinmiyorsa eskisi gibi sağda', () => {
    expect(tek(pin(400 - w + 1, AD), null).adSolda).toBeUndefined();
  });

  it('sola da sığmazsa nokta (adsız; gizlenmez)', () => {
    const en = w * 1.5;
    const p = tek(pin(en / 2, AD), { bati: 31, dogu: 31 + en / OLCEK, en });
    expect(p.v40Bicim).toBe('nokta');
    expect(p.ad).toBeUndefined();
  });

  it('dairesi ekranın dışındaki pin kenar kuralına girmez (kaydırınca girecek)', () => {
    const p = tek(pin(420, AD));
    expect(p.ad).toBe(AD);
    expect(p.adSolda).toBeUndefined();
  });

  it('listende (hiç nokta olmaz): sağa sığmazsa solda, adı kalır', () => {
    expect(tek(pin(400 - w + 1, AD, true))).toMatchObject({ ad: AD, adSolda: true, v40Bicim: 'listende' });
  });

  it('v40Ekrani: merkez ± boylam açıklığının yarısı; bölge ya da en yoksa yok', () => {
    expect(v40Ekrani({ merkez: { lat: 40, lng: 31 }, lngDelta: 0.2 }, 390)).toEqual({ bati: 30.9, dogu: 31.1, en: 390 });
    expect(v40Ekrani(null, 390)).toBeNull();
    expect(v40Ekrani({ merkez: { lat: 40, lng: 31 }, lngDelta: 0.2 }, 0)).toBeNull();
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
  it('kamera bölgenin ortasına, iki yanda sabit payla sığar; "Tüm Bolu" açılış kadrajında kalır', () => {
    render(<Ekran />);
    const tum = mockHarita.son.sigdir;
    expect(tum?.sag).toBeUndefined();
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId(`v40-secici-${MUDURNU.id}`));
    const k = mockHarita.son.sigdir!;
    expect(k.noktalar).toEqual(bolgeKadrajNoktalari(NOKTALAR));
    expect(k.sol).toBe(PAY);
    expect(k.sag).toBe(PAY);
    // Kasaba kadrajın ortasında.
    const ekranda = kamera(k.noktalar, k.sol!, k.sag!).ekranda;
    expect(Math.abs(ekranda(KASABA).y - (BANT.ust + BANT.alt) / 2)).toBeLessThan(1);
    expect(Math.abs(ekranda(KASABA).x - 390 / 2)).toBeLessThan(1);

    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId('v40-secici-tum'));
    expect(mockHarita.son.sigdir?.sag).toBeUndefined();
    expect(mockHarita.son.sigdir?.sol).toBeUndefined();
  });

  it('kaydırınca (ekranın kenarı değişir) yerleşimi değişmeyen pin aynı nesne kalır', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
    fireEvent.press(screen.getByTestId(`v40-secici-${MUDURNU.id}`));
    const k = kamera(mockHarita.son.sigdir!.noktalar, PAY, PAY);
    act(() => mockHarita.son.onBolgeDegisti?.(k.bolge));
    const once = new Map((mockHarita.son.pinler ?? []).map((x) => [x.id, x] as const));
    // Biraz kaydır (ölçek aynı): kenardan uzak pinler aynı nesne.
    act(() => mockHarita.son.onBolgeDegisti?.({ ...k.bolge, merkez: { ...k.bolge.merkez, lng: k.bolge.merkez.lng + k.bolge.lngDelta * 0.001 } }));
    const sonra = mockHarita.son.pinler ?? [];
    const ayni = sonra.filter((x) => once.get(x.id) === x);
    expect(ayni.length).toBeGreaterThan(0);
    expect(ayni.length).toBe(sonra.filter((x) => once.has(x.id)).length);
  });
});
