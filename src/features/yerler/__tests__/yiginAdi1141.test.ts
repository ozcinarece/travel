// #1141 (test kullanıcısı koşu 8, Bolu): şehir merkezindeki kalabalık pin yığınının hapı gezide bir yer varken "5 Merkez", o yer
// geziden çıkınca ve sihirbazda "6 {başka ilçe}" yazıyordu. Yığın adı yalnız bölgedeki yerlerden sayılıyordu: bölgesiz merkez
// yerleri oy vermiyor, başka bir bölgenin tek yeri yığına girince hap onun adını alıyordu. Eklenen (tikli) yer yığından çıktığı
// için ad gezideki yere bağlıydı. Kanvas: Harita v37 / v39 "Merkez · 8" hapı; yeni görsel yok. Konumlar uydurmadır (dosyada konum
// yok); saf hesap, Google isteği yok.
import { describe, expect, it } from '@jest/globals';

import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { bolgeleriTuret, pinYeri, type V24Yer } from '@/features/yerler/haritaV24';
import { pinleriAyristir, yiginAdiSec } from '@/features/yerler/haritaV39';
import { haritaV37 } from '@/theme';

import boluIl from '../../../../icerik/iller/bolu.json';

/** Ölçek: 1 boylam derecesi = 10 000 pt (diğer v39 testleriyle aynı). */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const pin = (id: string, k: Konum, eklendi = false): HaritaPini => v37KategoriPini({ id, konum: k, ad: id, renk: haritaV37.carsi, glif: 'carsi', erisim: id, z: 990, eklendi });
const hap = (pinler: readonly HaritaPini[]) => pinler.find((p) => p.id.startsWith('y:'));

/** Ekranın yığın adı hesabı (`HaritaListe`): pin kimliğinden yer, sonra `yiginAdiSec`. */
const adci = (bolgeler: Parameters<typeof yiginAdiSec>[1], yerler: Parameters<typeof yiginAdiSec>[2]) => (pinIdleri: readonly string[]) =>
  yiginAdiSec(pinIdleri.map(pinYeri).filter((id): id is string => !!id), bolgeler, yerler);

// Bolu: merkez 40.735, 31.607. Gerçek dosyadan yerler; her yer merkezden `merkeze_km` × 0,85 uzakta, ilçesinin yönünde
// (haritaV24 testindeki "gerçek Bolu verisi" fikstürüyle aynı yöntem).
const MERKEZ = { lat: 40.735, lng: 31.607 };
const nokta = (m: Konum, kmYol: number, aci: number): Konum => {
  const d = kmYol * 0.85;
  const r = (aci * Math.PI) / 180;
  return { lat: m.lat + (d * Math.cos(r)) / 111.2, lng: m.lng + (d * Math.sin(r)) / (111.2 * Math.cos((m.lat * Math.PI) / 180)) };
};
const YON: Record<string, number> = { Merkez: 190, Mudurnu: 265, Mengen: 20, Göynük: 255, Seben: 225, Yeniçağa: 85, Gerede: 80, Kıbrıscık: 215 };
const BOLU: V24Yer[] = boluIl.oneriler.map((o) => ({ place_id: `d${o.sira}`, ad: o.ad, no: o.sira, ...nokta(MERKEZ, o.merkeze_km, ({ 1: 235, 24: 235, 27: 235 } as Record<number, number>)[o.sira] ?? YON[o.ilce]), ilce: o.ilce, kategori: o.kategori }));
/** Şehir merkezindeki yerler (merkeze ≤ 2 km): Taşhan, Yıldırım Bayezid Camii, Bolu Müzesi, Hanzade, … */
const MERKEZDEKILER = boluIl.oneriler.filter((o) => o.ilce === 'Merkez' && o.merkeze_km <= 2).map((o) => `d${o.sira}`);

describe('#1141 · yığın hapının adı gezideki yere bağlı değil', () => {
  // Koşu 8'deki durum: merkezdeki beş yer hiçbir bölgede değil (ince grup, "Tüm Bolu"da), altıncı yer başka bir ilçenin bölgesinde.
  const yerler = [
    ...['m1', 'm2', 'm3', 'm4', 'm5'].map((id, i) => ({ place_id: id, ilce: 'Merkez', no: 10 + i })),
    { place_id: 'g1', ilce: 'Göynük', no: 3 },
    ...['g2', 'g3', 'g4', 'g5', 'g6'].map((id, i) => ({ place_id: id, ilce: 'Göynük', no: 20 + i })),
  ];
  const bolgeler = [{ ad: 'Göynük', yerler: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'] }];
  const yigin = (g1Gezide: boolean) => [...['m1', 'm2', 'm3', 'm4', 'm5'].map((id, i) => pin(`o:${id}`, pt(200 + i * 2, 200))), pin('o:g1', pt(205, 201), g1Gezide)];

  it('gezide yer yok (sihirbaz, yer geziden çıktı): "6 Merkez"; gezide yer var (tikli, yığın dışı): "5 Merkez" — ad aynı', () => {
    const disarida = hap(pinleriAyristir({ pinler: yigin(false), olcek: OLCEK, yiginAdi: adci(bolgeler, yerler) }).pinler);
    const gezide = hap(pinleriAyristir({ pinler: yigin(true), olcek: OLCEK, yiginAdi: adci(bolgeler, yerler) }).pinler);
    expect(disarida).toEqual(expect.objectContaining({ etiket: '6', hapMetin: 'Merkez' }));
    expect(gezide).toEqual(expect.objectContaining({ etiket: '5', hapMetin: 'Merkez' }));
  });

  it('bölgesiz yer ilçesiyle oy verir; çoğunluk bölge adını da ilçe adını da yenebilir', () => {
    expect(yiginAdiSec(['m1', 'm2', 'm3', 'm4', 'm5', 'g1'], bolgeler, yerler)).toBe('Merkez');
    expect(yiginAdiSec(['m1', 'g1', 'g2'], bolgeler, yerler)).toBe('Göynük');
  });

  it('eşitlikte önce bölge sırası (Merkez önde), sonra en önemli yer; bölge ve ilçe yoksa boş (#1077 KK3: "N yer")', () => {
    const b = [{ ad: 'Merkez', yerler: ['a'] }, { ad: 'Mudurnu', yerler: ['b'] }];
    const y = [{ place_id: 'a', ilce: 'Merkez', no: 9 }, { place_id: 'b', ilce: 'Mudurnu', no: 1 }, { place_id: 'c', ilce: 'Seben', no: 2 }, { place_id: 'd', ilce: 'Gerede', no: 5 }, { place_id: 'e', ilce: null, no: 3 }];
    expect(yiginAdiSec(['b', 'a'], b, y)).toBe('Merkez');
    expect(yiginAdiSec(['b', 'c'], b, y)).toBe('Mudurnu');
    expect(yiginAdiSec(['d', 'c'], b, y)).toBe('Seben');
    // "Merkez" bölgesinin yeri ile bölgesiz "Merkez" ilçesindeki yer aynı adla birlikte sayılır.
    expect(yiginAdiSec(['b', 'c', 'a', 'x'], b, [...y, { place_id: 'x', ilce: 'merkez', no: 7 }])).toBe('Merkez');
    expect(yiginAdiSec(['e'], b, y)).toBe('');
    expect(yiginAdiSec([], b, y)).toBe('');
  });

  it('gerçek Bolu dosyası, merkez il merkezinde (sihirbaz ve Yer ekle, otel yok): merkezdeki yığın gezide yer olsa da olmasa da "Merkez"', () => {
    const b = bolgeleriTuret(BOLU, MERKEZ);
    expect(b[0].ad).toBe('Merkez');
    expect(yiginAdiSec(MERKEZDEKILER, b, BOLU)).toBe('Merkez');
    // Gezideki yer (tikli) yığından çıkar: her biri tek tek çıkınca da ad aynı.
    for (const cikan of MERKEZDEKILER) expect(yiginAdiSec(MERKEZDEKILER.filter((id) => id !== cikan), b, BOLU)).toBe('Merkez');
  });

  it('gerçek Bolu dosyası, otel başka ilçede (Mudurnu, Abant): merkezdeki yığın yine "Merkez", otelin ilçesinin adını almaz', () => {
    for (const otel of [nokta(MERKEZ, 45, 265), nokta(MERKEZ, 31, 235)]) {
      const b = bolgeleriTuret(BOLU, otel);
      expect(yiginAdiSec(MERKEZDEKILER, b, BOLU)).toBe('Merkez');
      for (const cikan of MERKEZDEKILER) expect(yiginAdiSec(MERKEZDEKILER.filter((id) => id !== cikan), b, BOLU)).toBe('Merkez');
    }
  });
});
