// #1322: güne eklenen yer günün yolunu en az uzatan yere girer (otomatik günde de); rota geri dönmez ("V" yok).
import { describe, expect, it } from '@jest/globals';

import type { GunUcNoktalari, Konaklama } from '@/features/konaklama/plan';
import type { Durak, Mekan } from '@/lib/tipler';
import { arasindaAnahtar } from '@/schedule/sira';

import { gunEklemeIndeksi } from '../eklemeYeri';

// Kuzey–güney bir hat: güneydeki ilçe (S) — göl (G) — kuzeydeki milli park (K).
const mekan = (id: string, lat: number, lng = 31.6): Mekan => ({
  id,
  trip_id: 't1',
  place_id: `p-${id}`,
  primary_type: null,
  lat,
  lng,
  google_fetched_at: '2026-12-01T00:00:00Z',
  default_minutes: 60,
  added_by: null,
  note: null,
  created_at: '2026-12-01T00:00:00Z',
});
const GOL = mekan('gol', 40.66);
const PARK = mekan('park', 40.94);
const ILCE = mekan('ilce', 40.41);
const ORTA = mekan('orta', 40.8);
const durak = (id: string, m: Mekan, order_key: string, ek: Partial<Durak> = {}): Durak => ({
  id,
  trip_id: 't1',
  day_id: 'g1',
  place_ref: m.id,
  order_key,
  minutes: 60,
  arrived_at: null,
  arrived_by: null,
  completed_at: null,
  completed_by: null,
  auto_completed: false,
  skipped: false,
  ...ek,
});
const mekanIle = new Map([GOL, PARK, ILCE, ORTA].map((m) => [m.id, m]));
/** Günün başlangıç oteli; `bitisLat` verilirse gün başka otelde biter (taşınma günü, #56). */
const otel = (lat: number, bitisLat?: number): GunUcNoktalari => {
  const nokta = (id: string, y: number) => {
    const k = { id, trip_id: 't1', place_id: null, lat: y, lng: 31.6, label: null, takma_ad: null } as Konaklama;
    return { key: `stay:${id}`, lat: y, lng: 31.6, konaklama: k };
  };
  const bas = nokta('s1', lat);
  return { baslangic: bas, bitis: bitisLat === undefined ? bas : nokta('s2', bitisLat) };
};

describe('#1322 gunEklemeIndeksi', () => {
  it('bildirilen durum: göl → kuzeydeki park günü; güneydeki ilçe ikinci değil ilk durak olur', () => {
    const gunDuraklari = [durak('d1', GOL, 'a'), durak('d2', PARK, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE })).toBe(0);
    // Yazılan anahtar gölün önünde: sıra ilçe → göl → park.
    const k = arasindaAnahtar(undefined, 'a');
    expect([k, 'a', 'b'].slice().sort()).toEqual([k, 'a', 'b']);
  });
  it('iki durağın arasındaki yer araya girer; uzaktaki uca', () => {
    const gunDuraklari = [durak('d1', ILCE, 'a'), durak('d2', PARK, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ORTA })).toBe(1);
    expect(gunEklemeIndeksi({ gunDuraklari: [durak('d1', GOL, 'a'), durak('d2', ORTA, 'b')], mekanIle, yeni: PARK })).toBe(2);
  });
  it('sıra order_key ile okunur (gelen liste sırasız olabilir)', () => {
    const gunDuraklari = [durak('d2', PARK, 'b'), durak('d1', GOL, 'a')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE })).toBe(0);
  });
  it('günün başlangıç ve bitiş oteli hesaba girer', () => {
    // Kuzeyde başlayıp güneyde biten gün: otel → park → göl → (ilçe) → güneydeki otel.
    const gunDuraklari = [durak('d1', PARK, 'a'), durak('d2', GOL, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE, uclar: otel(41.0, 40.3) })).toBe(2);
    // Güneyde başlayıp kuzeyde biten gün: otel → (ilçe) → göl → park → kuzeydeki otel.
    expect(gunEklemeIndeksi({ gunDuraklari: [durak('d1', GOL, 'a'), durak('d2', PARK, 'b')], mekanIle, yeni: ILCE, uclar: otel(40.3, 41.0) })).toBe(0);
    // Aynı otele dönen gün (otel parkın yanında): gölün batısındaki yer gölden sonra, otele dönüşten önce girer
    // (otel → park → göl → yer → otel).
    const donus = gunEklemeIndeksi({ gunDuraklari: [durak('d1', PARK, 'a'), durak('d2', GOL, 'b')], mekanIle, yeni: mekan('bati', 40.6, 31.3), uclar: otel(40.95) });
    expect(donus).toBe(2);
  });
  it('varılan ya da tamamlanan durağın önüne girmez', () => {
    const tamam = [durak('d1', GOL, 'a', { completed_at: '2026-12-10T08:00:00Z' }), durak('d2', PARK, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari: tamam, mekanIle, yeni: ILCE })).toBe(1);
    const varildi = [durak('d1', GOL, 'a', { arrived_at: '2026-12-10T08:00:00Z' }), durak('d2', PARK, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari: varildi, mekanIle, yeni: ILCE })).toBe(1);
  });
  it('atlanan durak hesaba girmez; dönen indeks atlananlar dahil sıradaki yerdir', () => {
    // ilçe · (atlanan park) · göl — orta, ilçe ile göl arasında değil gölden sonra; ama atlanan park hesapta yok.
    const gunDuraklari = [durak('d1', ILCE, 'a'), durak('d2', PARK, 'b', { skipped: true }), durak('d3', GOL, 'c')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ORTA })).toBe(3);
    // Göl atlanmışken ilçe ile park arasına giren orta, atlanan gölün önüne (parkın hemen önü değil, ilçenin hemen ardı).
    const ikinci = [durak('d1', ILCE, 'a'), durak('d3', GOL, 'b', { skipped: true }), durak('d2', PARK, 'c')];
    expect(gunEklemeIndeksi({ gunDuraklari: ikinci, mekanIle, yeni: ORTA })).toBe(1);
  });
  it('boş gün 0; konumu boşalmış yeni yer sona', () => {
    expect(gunEklemeIndeksi({ gunDuraklari: [], mekanIle, yeni: ILCE })).toBe(0);
    const konumsuz = { ...ILCE, lat: null, lng: null };
    expect(gunEklemeIndeksi({ gunDuraklari: [durak('d1', GOL, 'a'), durak('d2', PARK, 'b')], mekanIle, yeni: konumsuz })).toBe(2);
  });
  it('yerin kendi durağı (aynı günde) hesaba girmez', () => {
    const gunDuraklari = [durak('d1', GOL, 'a'), durak('d2', PARK, 'b'), durak('d9', ILCE, 'c')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE })).toBe(0);
  });
  it('eşitlikte sonraki yer: tek duraklı otelsiz günde yeni yer günün başlangıcını değiştirmez', () => {
    expect(gunEklemeIndeksi({ gunDuraklari: [durak('d1', GOL, 'a')], mekanIle, yeni: ILCE })).toBe(1);
    expect(gunEklemeIndeksi({ gunDuraklari: [durak('d1', GOL, 'a')], mekanIle, yeni: PARK })).toBe(1);
  });
  it('#579 KK3: gezi sırasında hangi gün seçiliyse onun sonuna (undefined); gezi dışında en ucuz yere', () => {
    const gunDuraklari = [durak('d1', GOL, 'a'), durak('d2', PARK, 'b')];
    // Gezi sırasında bugün de, başka bir gün (yarın) de sona.
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE, geziSirasinda: true })).toBeUndefined();
    expect(gunEklemeIndeksi({ gunDuraklari: gunDuraklari.map((d) => ({ ...d, day_id: 'g2' })), mekanIle, yeni: ILCE, geziSirasinda: true })).toBeUndefined();
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ILCE, geziSirasinda: false })).toBe(0);
  });
  it('Plan ve Listem yazımı: atlanan durak varken dönen indeksle verilen anahtar doğru iki durağın arasına düşer', () => {
    // Sıra: ilçe (a) · atlanan göl (b) · park (c). Orta, ilçe ile park arasında → ilçe ile atlanan gölün arasına (indeks 1).
    const gunDuraklari = [durak('d1', ILCE, 'a'), durak('d3', GOL, 'b', { skipped: true }), durak('d2', PARK, 'c')];
    const i = gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: ORTA })!;
    const sirali = ['a', 'b', 'c'];
    const k = arasindaAnahtar(sirali[i - 1], sirali[i]);
    expect(k > 'a' && k < 'c').toBe(true);
    // Eski hata (Plan / Listem): atlanmayanlar arasındaki indeks bütün listeye uygulanıyordu. Atlanan durak başta: göl (a, atlandı) ·
    // ilçe (b) · orta (c); yeni yer ilçe ile orta arasında → indeks 2 ('b'–'c'), atlanmayanlardaki 1 değil ('a'–'b', ilçenin önü).
    const basta = [durak('d3', GOL, 'a', { skipped: true }), durak('d1', ILCE, 'b'), durak('d2', ORTA, 'c')];
    expect(gunEklemeIndeksi({ gunDuraklari: basta, mekanIle, yeni: mekan('arada', 40.6) })).toBe(2);
  });
});
