// #1285 Harita v40 (UX önerileri kanvası r52 `Harita_v40_Genel` · `_Uzak` · `_Kategori` · `_Secili` · `_PinDili`, not
// `nHarita40`): saf kurallar ve pin görünümü. KK2 renkler ve en sevilenler; KK3 hiçbir öneri gizlenmez (haritadaki nokta + pin
// sayısı = kadrajdaki liste sayısı); KK4 ad önceliği ve çakışmasızlık, yakınlaştıkça daha çok ad; KK5 uzakta yalnız en
// sevilenlerin adı, bölge adları, küme yok; KK6 listende / otel her zoomda adlı; KK7 seçili kırmızı damla. Yer adları ve
// konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { v24OtelPini, v37KategoriPini, v40GooglePini } from '@/components/harita/cekirdek/pinler';
import { bolgeHesapla, enYakinPin, gizliEtiketler, isaretciImzasi, pinZ, v18Capasi, V40, v40AdKutusu, v40GovdeKutusu } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { alandakiler, gorunurPinler, type V24Yer } from '@/features/yerler/haritaV24';
import { bolgeAdiPinleri, enSevilenler, v40eCevir, v40Gorunumu, v40OneriIsaretleri, v40OneriPini, v40Yerlesim } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { haritaV40, renk } from '@/theme';

/** Ölçek: 1 boylam derecesi = 10 000 pt. Enlem 0'da (cos = 1) pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const yer = (id: string, k: Konum, ek: Partial<Omit<V24Yer, 'lat' | 'lng'>> = {}): V24Yer & Konum => ({ place_id: id, ad: `Yer ${id}`, no: Number(id.replace(/\D/g, '')) || 1, ilce: null, kategori: 'yemek', primary_type: null, ...ek, ...k });
const oneri = (y: V24Yer & Konum, ek: { enSevilen?: boolean; listende?: boolean } = {}) => v40OneriPini(y, { enSevilen: !!ek.enSevilen, listende: ek.listende, z: 1000 - y.no });
const bul = (pinler: readonly HaritaPini[], id: string) => pinler.find((p) => p.id === id)!;
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.01 && a.x2 > b.x1 + 0.01 && a.y1 < b.y2 - 0.01 && a.y2 > b.y1 + 0.01;

/** Deterministik sözde rastgele (LCG): test her koşuda aynı yerleri üretir. */
function rastgele(tohum: number) {
  let s = tohum;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}
/** Bolu çevresinde ~0,4° × 0,4° alana dağılmış n yer (kalabalık bir merkez + dağınık ilçeler). */
function ilYerleri(n: number): (V24Yer & Konum)[] {
  const r = rastgele(1285);
  const kategoriler = ['doga', 'yemek', 'tarih', 'muze', 'carsi', 'tatli_kahve'];
  return Array.from({ length: n }, (_, i) => {
    const merkezde = i % 3 !== 0;
    const yay = merkezde ? 0.03 : 0.4;
    return { place_id: `p${i + 1}`, ad: `Yer ${i + 1} Adı`, no: i + 1, ilce: null, kategori: kategoriler[i % kategoriler.length], primary_type: null, lat: 40.73 + (r() - 0.5) * yay, lng: 31.6 + (r() - 0.5) * yay };
  });
}
/** Ekranın öneri pinleri: v40Yerlesim'in kendi izdüşümüyle aynı (boylam doğrusal, enlem 1 / cos). */
function ekranPt(p: HaritaPini, olcek: number, latRef: number) {
  return { x: p.konum.lng * olcek, y: (-p.konum.lat * olcek) / Math.cos((latRef * Math.PI) / 180) };
}
/** Haritadaki öğenin bütün kutuları (gövde + görünen ad). */
function kutulari(p: HaritaPini, olcek: number, latRef: number, seciliId: string | null): Kutu[] {
  const { x, y } = ekranPt(p, olcek, latRef);
  const g = p.id === seciliId ? { ...p, secili: true } : p;
  const govde = v40GovdeKutusu(g, x, y);
  if (g.secili) return [govde, v40AdKutusu(g, x, y, false)];
  if (p.v40Bicim === 'nokta' || p.v40Bicim === 'bolgeAdi' || !p.ad) return [govde];
  return [govde, v40AdKutusu(p, x, y, !!p.adSolda)];
}

describe('#1285 KK2: kategori renkleri ve en sevilenler', () => {
  it('Doğa yeşil, Yemek turuncu, Tarih ve Müze camgöbeği, Tatlı/Kahve kahve, Çarşı mavi', () => {
    expect(v40Gorunumu('doga').renk).toBe('#1E8E3E');
    expect(v40Gorunumu('yemek').renk).toBe('#E8710A');
    expect(v40Gorunumu('tarih').renk).toBe('#129EAF');
    expect(v40Gorunumu('muze').renk).toBe('#129EAF');
    expect(v40Gorunumu('tatli_kahve').renk).toBe('#B3611B');
    expect(v40Gorunumu('carsi').renk).toBe('#1A73E8');
    // İl listesi olmayan yer birincil tipten (restoran → Yemek).
    expect(v40Gorunumu(null, 'restaurant').renk).toBe('#E8710A');
  });

  it('il listesinin en üst ~%20\'si en sevilen; Google önerilerinde yok', () => {
    const yerler = ilYerleri(10).reverse();
    const s = enSevilenler(yerler, true);
    expect([...s].sort()).toEqual(['p1', 'p2']);
    expect(enSevilenler(yerler, false).size).toBe(0);
    expect(enSevilenler(ilYerleri(3), true).size).toBe(1);
  });

  it('en sevilen öneri pininin sağ üstünde turuncu nokta; adı kategori renginde', () => {
    const p = { ...oneri(yer('p1', pt(0)), { enSevilen: true }), ad: 'Kubbealtı' };
    const { getByTestId, getByText } = render(<PinIcerigi pin={{ ...p, kategori: undefined } as HaritaPini} />);
    expect(StyleSheet.flatten(getByTestId('v40-en-sevilen').props.style).backgroundColor).toBe(haritaV40.enSevilen);
    expect(StyleSheet.flatten(getByTestId('v40-pin').props.style).width).toBe(24);
    expect(StyleSheet.flatten(getByText('Kubbealtı').props.style).color).toBe('#E8710A');
  });
});

describe('#1285 KK3: hiçbir öneri gizlenmez — haritadaki nokta + pin sayısı = kadrajdaki liste sayısı', () => {
  const yerler = ilYerleri(200);
  const latRef = yerler[0].lat;
  const pinler = yerler.map((y) => oneri(y, { enSevilen: y.no <= 40 }));
  // Zoom ~10 (uzak, il) → ~16 (sokak): her ölçekte ve hem uzak hem yakın kuralla.
  const olcekler = [400, 1600, 6400, 25_600, 102_400];
  for (const olcek of olcekler) {
    for (const uzak of [true, false]) {
      it(`ölçek ${olcek} pt/°, ${uzak ? 'uzak' : 'yakın'}: her öneri tam bir kez (ad + pin ya da nokta), kadrajda liste = harita`, () => {
        const sonuc = v40Yerlesim({ pinler, olcek, uzak });
        const isaretler = v40OneriIsaretleri(sonuc);
        expect(isaretler).toHaveLength(200);
        expect(new Set(isaretler.map((p) => p.id)).size).toBe(200);
        // Kadraj: 390 × 600 pt'lik ekran, merkez Bolu.
        const bolge = bolgeHesapla({ lat: 40.73, lng: 31.6 }, (600 / olcek) * Math.cos((latRef * Math.PI) / 180), 390 / olcek);
        const listede = alandakiler(yerler, bolge);
        // Nokta aynı yerdeki başka noktadan ya da bir addan ayrılmak için birkaç pt kayabilir: kadraj yerin kendi konumundan.
        const kadrajda = new Set(listede.map((y) => `o:${y.place_id}`));
        const haritada = isaretler.filter((p) => kadrajda.has(p.id));
        expect(haritada.length).toBe(listede.length);
        // Görünür pin süzgeci (yarım ekran pay) kadrajdakileri düşürmez.
        const gorunen = gorunurPinler(sonuc, bolge, new Set());
        expect(v40OneriIsaretleri(gorunen).filter((p) => haritada.some((h) => h.id === p.id))).toHaveLength(listede.length);
      });
    }
  }

  it('listende (bu ekranda eklenen) ve seçili öneri de sayılır: 200 satır = 200 işaret', () => {
    const karisik = yerler.map((y) => oneri(y, { enSevilen: y.no <= 40, listende: y.no % 9 === 0 }));
    for (const olcek of [1600, 25_600]) {
      const sonuc = v40Yerlesim({ pinler: karisik, olcek, uzak: false, seciliId: 'o:p18' });
      const isaretler = v40OneriIsaretleri(sonuc);
      expect(isaretler).toHaveLength(200);
      expect(isaretler.filter((p) => p.v40Bicim === 'listende')).toHaveLength(22);
      expect(isaretler.some((p) => p.id === 'o:p18')).toBe(true);
    }
  });

  it('aynı konumdaki iki nokta tek nokta gibi görünmez (biri birkaç pt kayar); zorunlu adın altındaki nokta adın dışına kayar', () => {
    const a = oneri(yer('p1', pt(0)));
    const b = oneri(yer('p2', pt(0)));
    const l = oneri(yer('p3', pt(-30, 0)), { listende: true });
    const sonuc = v40Yerlesim({ pinler: [l, a, b], olcek: 400, uzak: true });
    const [na, nb] = [bul(sonuc, 'o:p1'), bul(sonuc, 'o:p2')];
    expect(na.v40Bicim).toBe('nokta');
    expect(nb.v40Bicim).toBe('nokta');
    expect(Math.hypot((na.konum.lng - nb.konum.lng) * 400, (na.konum.lat - nb.konum.lat) * 400)).toBeGreaterThanOrEqual(3);
    // Listendenin adı (p3'ün sağında) noktaların üstünden geçer: noktalar adın dışında.
    const lAd = v40AdKutusu(bul(sonuc, 'o:p3'), -30 / OLCEK * 400, 0, !!bul(sonuc, 'o:p3').adSolda);
    for (const n of [na, nb]) expect(cakisir(v40GovdeKutusu(n, n.konum.lng * 400, -n.konum.lat * 400), lAd)).toBe(false);
  });

  it('bölge henüz bilinmiyorsa (ölçek yok) öneriler nokta, yine hepsi haritada', () => {
    const sonuc = v40Yerlesim({ pinler, olcek: null, uzak: false });
    expect(v40OneriIsaretleri(sonuc)).toHaveLength(200);
    expect(sonuc.every((p) => p.v40Bicim === 'nokta')).toBe(true);
  });
});

describe('#1285 KK4: ad önceliği, hiçbir şey üst üste binmez, yakınlaştıkça daha çok ad', () => {
  it('çakışmada: listende > en sevilen > öneri; kaybeden noktaya iner (adsız)', () => {
    const a = oneri(yer('p5', pt(0)));
    const b = oneri(yer('p9', pt(0, 20)), { enSevilen: true });
    const c = oneri(yer('p7', pt(5, 10)), { listende: true });
    const sonuc = v40Yerlesim({ pinler: [a, b, c], olcek: OLCEK, uzak: false });
    expect(bul(sonuc, 'o:p7')).toMatchObject({ v40Bicim: 'listende', ad: 'Yer p7' });
    expect(bul(sonuc, 'o:p9').v40Bicim).toBe('nokta');
    expect(bul(sonuc, 'o:p5').v40Bicim).toBe('nokta');
    expect(bul(sonuc, 'o:p5').ad).toBeUndefined();
    // Liste dışı: aynı ikili listende olmadan — en sevilen adını alır, sıradan öneri noktaya iner.
    const iki = v40Yerlesim({ pinler: [a, b], olcek: OLCEK, uzak: false });
    expect(bul(iki, 'o:p9').v40Bicim).toBe('pin');
    expect(bul(iki, 'o:p5').v40Bicim).toBe('nokta');
  });

  it('seçili > otel: seçili damla adıyla, otel "Otelin" — ikisi de adlı; yakındaki öneri noktaya iner', () => {
    const otel = v40eCevir(v24OtelPini('otel:1', pt(0), 'daire'));
    const s = oneri(yer('p3', pt(10, 0)));
    const o = oneri(yer('p4', pt(-20, 0)), { enSevilen: true });
    const sonuc = v40Yerlesim({ pinler: [otel, s, o], olcek: OLCEK, uzak: false, seciliId: 'o:p3' });
    expect(bul(sonuc, 'otel:1')).toMatchObject({ v40Bicim: 'otel', ad: t('kesfet.v40.otelin') });
    expect(bul(sonuc, 'o:p3').ad).toBe('Yer p3');
    expect(bul(sonuc, 'o:p4').v40Bicim).toBe('nokta');
  });

  it('adı sağa sığmayan öneri (sağında başka bir yer var) adını sola yazar', () => {
    const a = oneri(yer('p1', pt(0)));
    const b = oneri(yer('p2', pt(40, 0)));
    const sonuc = v40Yerlesim({ pinler: [a, b], olcek: OLCEK, uzak: false });
    expect(bul(sonuc, 'o:p1')).toMatchObject({ v40Bicim: 'pin', adSolda: true });
    expect(bul(sonuc, 'o:p2')).toMatchObject({ v40Bicim: 'pin' });
    expect(bul(sonuc, 'o:p2').adSolda).toBeUndefined();
  });

  it('200 yerde, her ölçekte: adlar, pinler ve noktalar birbirine binmez (noktalar yalnız noktalara binebilir)', () => {
    const yerler = ilYerleri(200);
    const latRef = yerler[0].lat;
    const otel = v40eCevir(v24OtelPini('otel:1', { lat: 40.73, lng: 31.6 }, 'daire'));
    const pinler = [otel, ...yerler.map((y) => oneri(y, { enSevilen: y.no <= 40, listende: y.no % 37 === 0 }))];
    // #1326 KK3: zorunlu kutuyla çakışan nokta oranı — 1600 ve 6400'de ≤ %5, 25 600 ve 102 400'de 0 (#1304'teki ≤ %40 ara sınırı kalktı).
    const GIZLI_NOKTA_SINIRI: Record<number, number> = { 1600: 0.05, 6400: 0.05, 25_600: 0, 102_400: 0 };
    const gizliOranlar: string[] = [];
    for (const olcek of [1600, 6400, 25_600, 102_400]) {
      const sonuc = v40Yerlesim({ pinler, olcek, uzak: false, seciliId: 'o:p11' });
      const kalabalik = new Set<string>();
      const ogeler = sonuc.map((p) => ({ p, k: kutulari(p, olcek, latRef, 'o:p11') }));
      const zorunlu = (p: HaritaPini) => p.id === 'o:p11' || p.v40Bicim === 'otel' || p.v40Bicim === 'listende';
      for (let i = 0; i < ogeler.length; i += 1) {
        for (let j = i + 1; j < ogeler.length; j += 1) {
          const [a, b] = [ogeler[i], ogeler[j]];
          if (a.p.v40Bicim === 'nokta' && b.p.v40Bicim === 'nokta') continue;
          // Zorunlu adlılar (seçili, otel, listende) birbirine binebilir; başka hiçbir şeye bir şey binmez.
          if (zorunlu(a.p) && zorunlu(b.p)) continue;
          const binen = a.k.some((x) => b.k.some((y) => cakisir(x, y)));
          // Kalabalıkta boş yer kalmayan nokta zorunlu adın (seçili, otel, listende) altında kalabilir; oranı aşağıda sınırlı
          // (#1326: 32 pt'ye kadar kayar, yoksa kutunun kenarına iğnelenir). Öneri adlarına hiç binmez.
          const nokta = a.p.v40Bicim === 'nokta' ? a : b.p.v40Bicim === 'nokta' ? b : null;
          if (binen && nokta && zorunlu((nokta === a ? b : a).p)) {
            kalabalik.add(nokta.p.id);
            continue;
          }
          if (binen) throw new Error(`ölçek ${olcek}: ${a.p.id} (${a.p.v40Bicim}) ile ${b.p.id} (${b.p.v40Bicim}) üst üste`);
        }
      }
      // #1326 KK1 · KK2: 20 pt'den çok kayan nokta yalnız gerçek konumunda zorunlu bir kutuyla (ad ya da gövde) çakışandır; ya
      // 32 pt içindedir ya da o kutunun kenarına yapışıktır (kutunun dışında, kenardan en çok 2 pt). Kaymış nokta da nokta: ölçüsü
      // aynı, çizgi yok (KK4).
      const ilk = new Map(pinler.map((p) => [p.id, p.konum] as const));
      const zorunluKutular = ogeler.filter((o) => zorunlu(o.p)).flatMap((o) => o.k);
      // Pay 0,5 pt: testin izdüşümü ilk yerin enlemiyle, v40Yerlesim'inki ilk v40 pininin (otel) enlemiyle.
      const PAY = 0.5;
      let genis = 0;
      let igneli = 0;
      let enCok = 0;
      let enCokIgneli = 0;
      // Zorunlu kutuyla çakışan ya da gerçek konumunda onun altında olan nokta, zorunlu öğelerin (seçili, otel, listende) altında
      // çizilir (#1291 KK4).
      const enAltZorunluZ = Math.min(...ogeler.filter((o) => zorunlu(o.p)).map((o) => pinZ(o.p.id === 'o:p11' ? { ...o.p, secili: true } : o.p)));
      let altta = 0;
      for (const n of sonuc.filter((p) => p.v40Bicim === 'nokta')) {
        const gercek = ekranPt({ ...n, konum: ilk.get(n.id)! }, olcek, latRef);
        const simdi = ekranPt(n, olcek, latRef);
        const kayma = Math.hypot(simdi.x - gercek.x, simdi.y - gercek.y);
        enCok = Math.max(enCok, kayma);
        const ilkKutu = v40GovdeKutusu(n, gercek.x, gercek.y);
        const altindaydi = zorunluKutular.filter((z) => cakisir(ilkKutu, z));
        if (altindaydi.length > 0 || kalabalik.has(n.id)) {
          altta += 1;
          expect(pinZ(n)).toBeLessThan(enAltZorunluZ);
        }
        if (kayma <= 20 + PAY) continue;
        expect(altindaydi.length).toBeGreaterThan(0);
        if (kayma <= 32 + PAY) {
          genis += 1;
          continue;
        }
        igneli += 1;
        enCokIgneli = Math.max(enCokIgneli, kayma);
        const k = v40GovdeKutusu(n, simdi.x, simdi.y);
        const yapisik = altindaydi.some((z) => !cakisir(k, z) && Math.min(Math.abs(k.y2 - z.y1), Math.abs(k.y1 - z.y2), Math.abs(k.x2 - z.x1), Math.abs(k.x1 - z.x2)) <= 2 + PAY);
        expect(yapisik).toBe(true);
      }
      // #1304 KK2 → #1326 KK3: zorunlu adın altında kalan noktaların oranı. #1291'den (kayma ≤ 20 pt) sonra ölçülen 1600 → 53/154
      // (%34); #1326 kuralıyla (32 pt + kenara iğneleme) 1600 ve 6400'de ≤ %5, 25 600 ve üstünde 0. Kural kalkarsa test düşer.
      const noktaSayisi = sonuc.filter((p) => p.v40Bicim === 'nokta').length;
      const oran = noktaSayisi === 0 ? 0 : kalabalik.size / noktaSayisi;
      gizliOranlar.push(`ölçek ${olcek}: ${kalabalik.size}/${noktaSayisi} = %${(oran * 100).toFixed(1)} · 20–32 pt kayan ${genis}, kenara iğnelenen ${igneli} (en çok ${enCokIgneli.toFixed(1)} pt), en çok ${enCok.toFixed(1)} pt`);
      expect(oran).toBeLessThanOrEqual(GIZLI_NOKTA_SINIRI[olcek]);
      // #1338 KK3: kenara iğnelenen nokta gerçek konumundan en çok 50 pt uzakta (Bolu 1600'de bugün 49,2 pt). Uzun adın altındaki
      // nokta adın ucuna iğnelenip yerinden kopmasın; sınır aşılırsa test düşer.
      expect(enCokIgneli).toBeLessThanOrEqual(50);
      // Kalabalık ölçekte z sırası denetimi gerçekten bir şeye bakar.
      if (olcek === 1600) expect(altta).toBeGreaterThan(0);
      // #1338 KK3: kalabalık ölçekte kayma sınırı gerçekten iğnelenen noktalara bakar.
      if (olcek === 1600) expect(igneli).toBeGreaterThan(0);
    }
    // Oran her koşuda yazdırılır (gerilerse PR'da görünsün).
    console.log(`#1326 KK3 · zorunlu adın altında kalan noktalar\n${gizliOranlar.join('\n')}`);
  });

  it('yakınlaştıkça daha çok ad çıkar', () => {
    const yerler = ilYerleri(120);
    const pinler = yerler.map((y) => oneri(y, { enSevilen: y.no <= 24 }));
    const adli = (olcek: number) => v40Yerlesim({ pinler, olcek, uzak: false }).filter((p) => p.v40Bicim === 'pin').length;
    const sayilar = [1600, 6400, 25_600, 102_400].map(adli);
    for (let i = 1; i < sayilar.length; i += 1) expect(sayilar[i]).toBeGreaterThanOrEqual(sayilar[i - 1]);
    expect(sayilar[3]).toBeGreaterThan(sayilar[0]);
  });

  it('kaydırmada (aynı ölçek) aynı sonuç — pinler titremez', () => {
    const pinler = ilYerleri(80).map((y) => oneri(y));
    expect(v40Yerlesim({ pinler, olcek: 6400, uzak: false })).toEqual(v40Yerlesim({ pinler, olcek: 6400, uzak: false }));
  });

  it('çekirdek v40 adını gizlemez; yalnız yerleştirir (üst katmanın altındaki hariç)', () => {
    const sonuc = v40Yerlesim({ pinler: [oneri(yer('p1', pt(0))), oneri(yer('p2', pt(40, 0)))], olcek: OLCEK, uzak: false });
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 600 / OLCEK, 390 / OLCEK);
    const gizli = gizliEtiketler(sonuc, bolge, { genislik: 390, yukseklik: 600 });
    expect(gizli.etiket.size).toBe(0);
    expect([...gizli.sol!]).toEqual(['o:p1']);
    // Üst katmanın (arama + çipler) altında kalan ad çizilmez; pin kalır.
    const ust = gizliEtiketler(v40Yerlesim({ pinler: [oneri(yer('p3', pt(0, -290)))], olcek: OLCEK, uzak: false }), bolge, { genislik: 390, yukseklik: 600 }, 120);
    expect([...ust.etiket]).toEqual(['o:p3']);
  });
});

describe('#1285 KK5: uzak zoom — küme yok, her öneri nokta, yalnız en sevilenlerin adı, bölge adları', () => {
  it('uzakta sıradan öneri hep nokta, en sevilen yer varsa adlı; sayı balonu / küme / yığın yok', () => {
    const a = oneri(yer('p1', pt(0)), { enSevilen: true });
    const b = oneri(yer('p2', pt(300, 0)));
    const sonuc = v40Yerlesim({ pinler: [a, b], olcek: OLCEK, uzak: true });
    expect(bul(sonuc, 'o:p1').v40Bicim).toBe('pin');
    expect(bul(sonuc, 'o:p2').v40Bicim).toBe('nokta');
    expect(sonuc.some((p) => p.tur === 'bolge' || p.tur === 'kume' || p.tur === 'kuyruk')).toBe(false);
    // Uzak değilken aynı öneri adını alır.
    expect(bul(v40Yerlesim({ pinler: [a, b], olcek: OLCEK, uzak: false }), 'o:p2').v40Bicim).toBe('pin');
  });

  it('bölge adı BÜYÜK gri harf, bölgenin ortasında; dokunulmaz; bir ada binerse yukarı / aşağı kayar, yer yoksa düşer', () => {
    const yerler = [yer('p1', pt(0)), yer('p2', pt(20, 0))];
    const [ad] = bolgeAdiPinleri([{ id: 'abant', ad: 'Abant', yerler: ['p1', 'p2'] }], yerler);
    expect(ad).toMatchObject({ v40Bicim: 'bolgeAdi', hapMetin: 'ABANT', renk: haritaV40.bolgeAdi });
    expect(ad.konum.lng).toBeCloseTo(10 / OLCEK);
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 600 / OLCEK, 390 / OLCEK);
    expect(enYakinPin([ad], bolge, { genislik: 390, yukseklik: 600 }, ad.konum)).toBeNull();
    // Listendeki yerin adı bölge adının yerindeyse (yer adı öncelikli) bölge adı 20 pt yukarı kayar; ada binmez.
    const l = oneri(yer('p3', pt(-30, 0)), { listende: true });
    const sonuc = v40Yerlesim({ pinler: [ad, l], olcek: OLCEK, uzak: true });
    const kayan = sonuc.find((p) => p.v40Bicim === 'bolgeAdi')!;
    expect(-kayan.konum.lat * OLCEK).toBeCloseTo(-20);
    const lAd = v40AdKutusu(bul(sonuc, 'o:p3'), -30, 0, false);
    expect(cakisir(v40GovdeKutusu(kayan, 10, -20), lAd)).toBe(false);
    // Her yer doluysa düşer (öneri değil; gizlenmesi serbest).
    const dolu = [-40, -20, 0, 20, 40].map((dy, i) => oneri(yer(`p${10 + i}`, pt(-30, dy)), { listende: true }));
    expect(v40Yerlesim({ pinler: [ad, ...dolu], olcek: OLCEK, uzak: true }).some((p) => p.v40Bicim === 'bolgeAdi')).toBe(false);
    expect(v40Yerlesim({ pinler: [ad], olcek: OLCEK, uzak: true })).toHaveLength(1);
  });
});

describe('#1285 KK6: listende ve otel', () => {
  it('listende: 26 pt turuncu daire + Gece tik, Gece ad; her zoomda (uzakta da) adlı', () => {
    const l = oneri(yer('p1', pt(0)), { listende: true });
    const yakin = oneri(yer('p2', pt(2, 0)), { enSevilen: true });
    const sonuc = v40Yerlesim({ pinler: [yakin, l], olcek: 400, uzak: true });
    expect(bul(sonuc, 'o:p1')).toMatchObject({ v40Bicim: 'listende', ad: 'Yer p1' });
    const { getByTestId, getByText } = render(<PinIcerigi pin={bul(sonuc, 'o:p1')} />);
    const daire = StyleSheet.flatten(getByTestId('v40-listende').props.style);
    expect(daire).toMatchObject({ width: 26, backgroundColor: renk.vurgu });
    expect(StyleSheet.flatten(getByText('Yer p1').props.style).color).toBe(renk.metin);
  });

  it('ekranın v37 tikli pini listende, otel daire / hapı "Otelin" karesi olur', () => {
    const tikli = v40eCevir(v37KategoriPini({ id: 'm:x', konum: pt(0), ad: 'Gölcük', renk: '#000', glif: 'doga', eklendi: true, erisim: 'Gölcük, listende' }));
    expect(tikli).toMatchObject({ tur: 'v40', v40Bicim: 'listende', ad: 'Gölcük' });
    const otel = v40eCevir(v24OtelPini('otel:1', pt(0), 'hap'));
    expect(otel).toMatchObject({ tur: 'v40', v40Bicim: 'otel', ad: 'Otelin', renk: haritaV40.otel });
    const { getByTestId } = render(<PinIcerigi pin={otel} />);
    expect(StyleSheet.flatten(getByTestId('v40-otel').props.style)).toMatchObject({ width: 28, borderRadius: 8, backgroundColor: haritaV40.otel });
  });

  it('çizim sırası: konum > seçili > otel > listende > bölge adı (#1285 KK6c) > en sevilen > öneri > nokta', () => {
    const p = oneri(yer('p1', pt(0)));
    const z = (ek: Partial<HaritaPini>) => pinZ({ ...p, ...ek });
    expect(z({ secili: true })).toBeGreaterThan(z({ v40Bicim: 'otel' }));
    expect(z({ v40Bicim: 'otel' })).toBeGreaterThan(z({ v40Bicim: 'listende' }));
    expect(z({ v40Bicim: 'listende' })).toBeGreaterThan(z({ v40Bicim: 'bolgeAdi' }));
    expect(z({ v40Bicim: 'bolgeAdi' })).toBeGreaterThan(z({ enSevilen: true }));
    expect(z({ enSevilen: true })).toBeGreaterThan(z({}));
    expect(z({})).toBeGreaterThan(z({ v40Bicim: 'nokta' }));
  });
});

describe('#1285 KK7: seçili kırmızı damla', () => {
  it('damla (#E5483B, kenar #B3261E) + beyaz kategori ikonu + kırmızı ad; çapa damlanın ucu', () => {
    const nokta = { ...v40Yerlesim({ pinler: [oneri(yer('p1', pt(0)))], olcek: null, uzak: true })[0] };
    expect(nokta.v40Bicim).toBe('nokta');
    const secili = { ...nokta, secili: true };
    const { getByTestId, getByText } = render(<PinIcerigi pin={secili} />);
    expect(getByTestId('v40-damla')).toBeTruthy();
    // Noktaya inmiş yer seçilince de adı damlanın yanında (ad `hapMetin`'den).
    expect(StyleSheet.flatten(getByText('Yer p1').props.style).color).toBe(haritaV40.seciliKenar);
    const capa = v18Capasi(secili, true)!;
    expect(capa.y).toBeCloseTo((V40.pay + V40.damla.boy) / (2 * V40.pay + V40.damla.boy));
    // Seçim görünümü işaretçi imzasını değiştirir (Android bitmap yeniden alınır).
    expect(isaretciImzasi(secili, false, false)).not.toBe(isaretciImzasi(nokta, false, false));
    // Dokunuş damlanın başına (uçtan 32 pt yukarı) düşer.
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 600 / OLCEK, 390 / OLCEK);
    expect(enYakinPin([secili], bolge, { genislik: 390, yukseklik: 600 }, pt(0, -(V40.damla.boy - V40.damla.basY)))).toBe('o:p1');
  });

  it('noktaya dokunmak da pin kimliği verir (kart açılır)', () => {
    const sonuc = v40Yerlesim({ pinler: [oneri(yer('p1', pt(0))), oneri(yer('p2', pt(3, 0)))], olcek: OLCEK, uzak: false });
    const nokta = sonuc.find((p) => p.v40Bicim === 'nokta')!;
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 600 / OLCEK, 390 / OLCEK);
    expect(enYakinPin([nokta], bolge, { genislik: 390, yukseklik: 600 }, nokta.konum)).toBe(nokta.id);
  });
});

describe('#1285 KK12: başarım', () => {
  it('200 yerin ad / nokta yerleşimi bir zoom değişiminde hızlı (jest vekil ölçümü, cihaz değil; CI ortamında oynamasın diye geniş sınır: < 250 ms)', () => {
    const pinler = ilYerleri(200).map((y) => oneri(y, { enSevilen: y.no <= 40 }));
    v40Yerlesim({ pinler, olcek: 6400, uzak: false });
    const bas = Date.now();
    for (let i = 0; i < 5; i += 1) v40Yerlesim({ pinler, olcek: 6400 * (1 + i / 10), uzak: false, seciliId: 'o:p3' });
    expect((Date.now() - bas) / 5).toBeLessThan(250);
  });

  // #1338 KK4: #1323'ten beri ekranın kenarı (`ekran`) her kaydırma sonunda değişir ve `v40Yerlesim`'i yeniden çalıştırır (ölçek
  // aynı). Ölçüm: en çok önerisi olan il (`icerik/iller`: Antalya, İzmir, Mersin, Nevşehir — 50 öneri), aynısı + kategori
  // seçiliyken en çok 20 gri Google pini (70) ve 1000 yerlik yoğun örnek; her biri 1600 ve 6400 pt/° ölçekte, 390 pt ekranın
  // 20 farklı kaydırma sonunda. Jest vekil ölçümü (cihaz değil); süreler her koşuda yazdırılır. Sınır CI'da oynamasın diye geniş.
  it('kaydırma sonu (ekran kenarı değişir, ölçek aynı): 50 · 70 · 1000 yerde süre', () => {
    const EN = 390;
    const satirlar: string[] = [];
    const ortanca: Record<number, number> = {};
    for (const n of [50, 70, 1000]) {
      // 70: 50 öneri + 20 gri Google pini (Yakındaki diğer yerler; uydurma ad ve konum).
      const yerler = ilYerleri(n === 70 ? 50 : n);
      const pinler = [
        ...yerler.map((y) => oneri(y, { enSevilen: y.no <= Math.ceil(yerler.length / 5), listende: y.no % 37 === 0 })),
        ...(n === 70 ? ilYerleri(70).slice(50).map((y) => v40GooglePini(`d:${y.place_id}`, { lat: y.lat, lng: y.lng }, y.ad, y.ad)) : []),
      ];
      expect(pinler).toHaveLength(n);
      for (const olcek of [1600, 6400]) {
        const genislik = EN / olcek;
        const ekran = (i: number) => {
          const bati = 31.6 - genislik / 2 + ((i % 10) - 5) * (genislik / 8);
          return { bati, dogu: bati + genislik, en: EN };
        };
        // Isınma (JIT).
        for (let i = 0; i < 3; i += 1) v40Yerlesim({ pinler, olcek, uzak: false, seciliId: 'o:p3', ekran: ekran(i) });
        const sureler: number[] = [];
        for (let i = 0; i < 20; i += 1) {
          // hrtime: jest ortamında performance.now() 1 ms'ye yuvarlı.
          const bas = process.hrtime.bigint();
          v40Yerlesim({ pinler, olcek, uzak: false, seciliId: 'o:p3', ekran: ekran(i) });
          sureler.push(Number(process.hrtime.bigint() - bas) / 1e6);
        }
        sureler.sort((a, b) => a - b);
        const med = sureler[10];
        ortanca[n] = Math.max(ortanca[n] ?? 0, med);
        satirlar.push(`N ${n}, ölçek ${olcek}: ortanca ${med.toFixed(2)} ms, en çok ${sureler[sureler.length - 1].toFixed(2)} ms`);
      }
    }
    console.log(`#1338 KK4 · v40Yerlesim kaydırma sonu süresi\n${satirlar.join('\n')}`);
    // Gerçekçi N (≤ 70) için KK4 hedefi 16 ms (ölçülen < 1 ms, CI için bol pay); 1000 yalnız gözlem için daha geniş: #1344 KK3 500 ms (sonsuz döngü / üstel büyüme yakalanır).
    expect(ortanca[50]).toBeLessThan(16);
    expect(ortanca[70]).toBeLessThan(16);
    expect(ortanca[1000]).toBeLessThan(500);
  });
});
