// #1077 (#1074 incelemesinin küçükleri; kanvas `Harita_v39_Kart`, yeni görsel yok): KK3 adsız yığın hapı "· N" değil "N yer"
// (sayı dairesi + "yer"; metin tr.json'da), KK4 çakışma hesabında seçili pin 34 pt daire + ad hapıyla ölçülür, komşu daire seçili
// pinin altında kalmaz. Konumlar uydurmadır; saf hesap, Google isteği yok.
import { describe, expect, it } from '@jest/globals';

import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { KATEGORI_PIN, KATEGORI_SECILI, kategoriSeciliKutusu } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { HALKA_EN_COK_KAYMA, komsuSeciliyeBiner, pinleriAyristir, seciliyiAyir, yiginAdsizMetni } from '@/features/yerler/haritaV39';
import { t } from '@/i18n';
import { haritaV37 } from '@/theme';

/** Ölçek: 1 boylam derecesi = 10 000 pt; enlem 0'da pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const pin = (id: string, k: Konum): HaritaPini => v37KategoriPini({ id, konum: k, ad: `Yer ${id}`, renk: haritaV37.carsi, glif: 'carsi', erisim: `Yer ${id}`, z: 990 });
const ekran = (p: HaritaPini) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
const yigin = (n: number) => Array.from({ length: n }, (_, i) => pin(`o:y${i}`, pt(100 + (i % 3), 100 + (i % 2))));
const haplar = (pinler: readonly HaritaPini[]) => pinler.filter((p) => p.id.startsWith('y:'));

describe('#1077 KK3: adsız yığın hapı', () => {
  it('bölge ve ilçe adı yoksa hap "yer" yazar (sayı dairesiyle "6 yer"); metin tr.json\'da, ekran okuyucu "6 yer, …"', () => {
    expect(yiginAdsizMetni()).toBe(t('kesfet.v39.yiginAdsiz'));
    expect(t('kesfet.v39.yiginAdsiz')).toBe('yer');
    for (const ad of ['', '   ']) {
      const a = pinleriAyristir({ pinler: yigin(6), olcek: OLCEK, yiginAdi: () => ad });
      const [hap] = haplar(a.pinler);
      expect(hap.etiket).toBe('6');
      expect(hap.hapMetin).toBe('yer');
      expect(`${hap.etiket} ${hap.hapMetin}`).toBe('6 yer');
      expect(hap.hapMetin).not.toMatch(/^·|^\s*$/);
      expect(hap.erisim).toBe(t('kesfet.v18.kumeEtiket', { n: 6 }));
    }
  });

  it('adlı hap değişmez ("Merkez", ekran okuyucu "Merkez, 6 yer, …")', () => {
    const a = pinleriAyristir({ pinler: yigin(6), olcek: OLCEK, yiginAdi: () => 'Merkez' });
    const [hap] = haplar(a.pinler);
    expect(hap.hapMetin).toBe('Merkez');
    expect(hap.erisim).toBe(t('kesfet.v32.kumeEtiket', { ad: 'Merkez', n: 6 }));
  });

  it('seçimde yığından pin çıkınca kalan adsız hap da "yer" ve sayıyla okunur ("yer, 5 yer" değil)', () => {
    const temel = pinleriAyristir({ pinler: yigin(6), olcek: OLCEK, yiginAdi: () => '' });
    const a = seciliyiAyir(temel, 'o:y0');
    const [hap] = haplar(a.pinler);
    expect(hap.etiket).toBe('5');
    expect(hap.hapMetin).toBe('yer');
    expect(hap.erisim).toBe(t('kesfet.v18.kumeEtiket', { n: 5 }));
  });
});

describe('#1077 KK4: seçili pin 34 pt daire + ad hapıyla ölçülür', () => {
  const n = { x: 0, y: 0 };
  const s = { sag: 106 };
  const r = KATEGORI_PIN.cap / 2;
  const daireEsigi = KATEGORI_SECILI.cap / 2 + r;

  it('eşik: daire–daire 17 + 13 = 30 pt (eskiden 26); ad hapı (6 pt aralıktan sağ kenara, 26 pt boy) da sayılır', () => {
    expect(daireEsigi).toBe(30);
    // Sol / üst / alt: 26 pt (eski eşik) yetmez, 30 pt yeter.
    expect(komsuSeciliyeBiner(n, s, { x: -27, y: 0 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: 0, y: -28 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: -30, y: 0 })).toBe(false);
    expect(komsuSeciliyeBiner(n, s, { x: 0, y: 30 })).toBe(false);
    // Sağda ad hapı: 50 pt ötedeki komşu (daireler ayrık) hapın altında.
    expect(komsuSeciliyeBiner(n, s, { x: 50, y: 0 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: 106 + 12, y: 0 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: 106 + 13, y: 0 })).toBe(false);
    // Hapın üstü / altı: hap 26 pt boyunda → merkezden 13 + 13 = 26 pt.
    expect(komsuSeciliyeBiner(n, s, { x: 60, y: 25 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: 60, y: 26 })).toBe(false);
    // Çaprazda: daireler ayrık (≈ 34 pt) ama komşu hapın sol üst köşesine biner.
    expect(komsuSeciliyeBiner(n, s, { x: 24, y: -24 })).toBe(true);
    expect(komsuSeciliyeBiner(n, s, { x: 20, y: -30 })).toBe(false);
  });

  it('sabit örnek: yığından çıkan seçili pin, ad hapının altına komşu daire düşen yeri (26 pt yukarı) değil, temiz yeri seçer', () => {
    // 5 pinlik yığın (100, 100); komşu (180, 62): seçili pin 26 pt yukarı (100, 74) çıksaydı komşu ad hapının altında kalırdı
    // (daireler 81 pt arada; eski eşik 26 pt bunu görmüyordu).
    const komsu = pin('o:k', pt(180, 62));
    const temel = pinleriAyristir({ pinler: [komsu, ...yigin(5)], olcek: OLCEK, yiginAdi: () => 'Merkez' });
    const kutu = kategoriSeciliKutusu(pin('o:y0', pt(0)));
    expect(komsuSeciliyeBiner({ x: 100, y: 74 }, kutu, ekran(komsu))).toBe(true);
    const a = seciliyiAyir(temel, 'o:y0');
    const secili = a.pinler.find((p) => p.id === 'o:y0' && p.tur === 'kategori')!;
    const k = ekran(a.pinler.find((p) => p.id === 'o:k')!);
    expect(k).toEqual(ekran(komsu));
    expect(komsuSeciliyeBiner(ekran(secili), kutu, k)).toBe(false);
    // Kayma yine 52 pt içinde (#1093 / #1118 sırası bozulmaz).
    const kuyruk = a.pinler.find((p) => p.id === 'k:o:y0')!.kuyruk!;
    expect(Math.hypot(kuyruk.dx, kuyruk.dy)).toBeLessThanOrEqual(HALKA_EN_COK_KAYMA + 0.05);
  });

  it('SINIR (#1093 · D3, kapsam dışı): yığında OLMAYAN seçili pin kaymaz, komşular da kaymaz — 40 pt sağdaki komşu daire ad hapının altında kalır', () => {
    // İki pin 40 pt arada: daireler ayrık (≥ 26 pt), ayrışma yok, yığın yok. Seçili pin (dokunulan yer parmağın altında kalır, Ürün
    // kararı #1093) ve komşu (seçim komşuları kaydırmaz, D3) yerinde; KK4 yalnız yığından çıkan seçili pine uygulanır.
    const secili = pin('o:a', pt(100, 100));
    const komsu = pin('o:b', pt(140, 100));
    const temel = pinleriAyristir({ pinler: [secili, komsu], olcek: OLCEK, yiginAdi: () => 'Merkez' });
    expect(temel.uyeler.size).toBe(0);
    const a = seciliyiAyir(temel, 'o:a');
    const s = a.pinler.find((p) => p.id === 'o:a' && p.tur === 'kategori')!;
    const k = a.pinler.find((p) => p.id === 'o:b')!;
    expect(ekran(s)).toEqual(ekran(secili));
    expect(ekran(k)).toEqual(ekran(komsu));
    expect(a.pinler.some((p) => p.id === 'k:o:a')).toBe(false);
    expect(komsuSeciliyeBiner(ekran(s), kategoriSeciliKutusu(s), ekran(k))).toBe(true);
  });

  it('rastgele 1000 dağılım (5–30 pin, 120–220 pt kutu, yığından bir pin seçili): komşu dairesi seçili görünümün altında kalan seçim ≤ %3; kayma ≤ 104 pt', () => {
    let tohum = 1077;
    const rnd = () => {
      tohum = (tohum * 16807) % 2147483647;
      return tohum / 2147483647;
    };
    let secim = 0;
    let altinda = 0;
    for (let d = 0; d < 1000; d += 1) {
      const n = 5 + Math.floor(rnd() * 26);
      const en = 120 + rnd() * 100;
      const pinler = Array.from({ length: n }, (_, i) => pin(`o:${i}`, pt(rnd() * en, rnd() * en)));
      const temel = pinleriAyristir({ pinler, olcek: OLCEK, yiginAdi: () => 'Merkez' });
      const uye = [...temel.uyeler.values()][0]?.[0];
      if (!uye) continue;
      secim += 1;
      const a = seciliyiAyir(temel, uye.id);
      const secili = a.pinler.find((p) => p.id === uye.id && p.tur === 'kategori')!;
      const kutu = kategoriSeciliKutusu(secili);
      if (a.pinler.some((p) => p.tur === 'kategori' && p.id !== uye.id && komsuSeciliyeBiner(ekran(secili), kutu, ekran(p)))) altinda += 1;
      const k = a.pinler.find((p) => p.id === `k:${uye.id}`)?.kuyruk;
      if (k) expect(Math.hypot(k.dx, k.dy)).toBeLessThanOrEqual(104 + 0.05);
    }
    if (process.env.OLCUM) process.stdout.write(`#1077 KK4: ${secim} seçim, komşu altında ${altinda}\n`);
    expect(secim).toBeGreaterThan(500);
    expect(altinda / secim).toBeLessThanOrEqual(0.03);
  });
});
