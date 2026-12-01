import { describe, expect, it, jest } from '@jest/globals';

import type { Durak, Gun, Mekan } from '@/lib/tipler';
import type { TempoSonucu } from '@/schedule/tempo';
import { gunRenkleri, renk, rotaRenkleri } from '@/theme';

import { rotaYuvaKatmanlari, ROTA_OLCU } from '@/components/harita/rota';

import type { DurakKarti } from '../durakKarti';
import { geziKartiVerisi, geziKartiYolu, geziSaatAraligi, gunIlerlemesi } from '../geziKarti';
import { KONUM_CIZGI_EN_AZ_M, konumCizgisi, programPinleri } from '../haritaVerisi';
import type { MatrisNoktasi, RotaHaritasi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

/** Google "encoded polyline" kodlayıcı (yalnız test; hassasiyet 1e-5). */
function kodla(noktalar: { lat: number; lng: number }[]): string {
  let onceLat = 0;
  let onceLng = 0;
  const sayi = (d: number) => {
    let v = d < 0 ? ~(d << 1) : d << 1;
    let c = '';
    while (v >= 0x20) {
      c += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return c + String.fromCharCode(v + 63);
  };
  return noktalar
    .map((n) => {
      const lat = Math.round(n.lat * 1e5);
      const lng = Math.round(n.lng * 1e5);
      const k = sayi(lat - onceLat) + sayi(lng - onceLng);
      onceLat = lat;
      onceLng = lng;
      return k;
    })
    .join('');
}

// Eskişehir: A (önceki durak) → B (sıradaki) doğuya ~800 m, yol kuzeyden L biçiminde dolanıyor.
const A: MatrisNoktasi = { key: 'pA', lat: 39.776, lng: 30.51 };
const B: MatrisNoktasi = { key: 'pB', lat: 39.776, lng: 30.5194 };
const H: MatrisNoktasi = { key: 'hotel', lat: 39.774, lng: 30.505 };
const YOL = [
  { lat: 39.776, lng: 30.51 },
  { lat: 39.7772, lng: 30.51 },
  { lat: 39.7772, lng: 30.5147 },
  { lat: 39.7772, lng: 30.5194 },
  { lat: 39.776, lng: 30.5194 },
];
const rota = (polyline: string, mode: 'WALK' | 'DRIVE' = 'WALK') => ({ from_key: 'pA', to_key: 'pB', seconds: 700, meters: 1000, mode, polyline, drive_seconds: null, drive_meters: null });

describe('#310 KK2: konumdan sıradaki durağa çizgi', () => {
  const temel = { hedef: { key: 'pB', konum: { lat: B.lat, lng: B.lng } }, seciliNoktalar: [H, A, B, H] };

  it('önbellekte yürüme yolu varsa kullanıcı yolun yakınındayken çizgi yolun kalanını izler; Mandalina, kesik, konum çizgisi', () => {
    const konum = { lat: 39.7773, lng: 30.5146 };
    const c = konumCizgisi({ ...temel, konum, rotalar: { 'pA>pB': rota(kodla(YOL)) } });
    expect(c).not.toBeNull();
    expect(c!.renk).toBe(renk.vurgu);
    expect(c!.kesik).toBe(true);
    expect(c!.konum).toBe(true);
    expect(c!.noktalar[0]).toEqual(konum);
    // Yolun en yakın noktasından (köşeden sonraki orta nokta) durağa: geçilen ilk iki nokta yok.
    expect(c!.noktalar.slice(1)).toEqual(YOL.slice(2));
    expect(c!.etiket).toBeUndefined();
  });

  it('kullanıcı yoldan 120 m uzaksa, rota yoksa ya da eski araba satırıysa düz çizgi', () => {
    const uzak = { lat: 39.771, lng: 30.5146 };
    const duz = (r: RotaHaritasi, konum = uzak) => konumCizgisi({ ...temel, konum, rotalar: r })!.noktalar;
    expect(duz({ 'pA>pB': rota(kodla(YOL)) })).toEqual([uzak, { lat: B.lat, lng: B.lng }]);
    expect(duz({})).toEqual([uzak, { lat: B.lat, lng: B.lng }]);
    const yakin = { lat: 39.7773, lng: 30.5146 };
    expect(duz({ 'pA>pB': rota(kodla(YOL), 'DRIVE') }, yakin)).toEqual([yakin, { lat: B.lat, lng: B.lng }]);
  });

  it('konum, hedef konumu yoksa ya da durağa çok yakınsa çizgi yok', () => {
    expect(konumCizgisi({ ...temel, konum: null, rotalar: {} })).toBeNull();
    expect(konumCizgisi({ ...temel, hedef: { key: 'pB', konum: null }, konum: { lat: 39.77, lng: 30.5 }, rotalar: {} })).toBeNull();
    const cokYakin = { lat: B.lat + (KONUM_CIZGI_EN_AZ_M - 10) / 111_000, lng: B.lng };
    expect(konumCizgisi({ ...temel, konum: cokYakin, rotalar: {} })).toBeNull();
  });

  it('çizgi 6 dp kesik katmanda, rotanın üstünde (zIndex 4)', () => {
    const c = konumCizgisi({ ...temel, konum: { lat: 39.771, lng: 30.5146 }, rotalar: {} });
    const kesik = rotaYuvaKatmanlari(c).find((k) => k.ad === 'kesik')!;
    expect(kesik.genislik).toBe(ROTA_OLCU.konum);
    expect(ROTA_OLCU.konum).toBe(6);
    expect(kesik.zIndex).toBeGreaterThan(3);
    expect(rotaYuvaKatmanlari(c).filter((k) => k.ad !== 'kesik').every((k) => k.noktalar.length === 0)).toBe(true);
  });
});

describe('#310 KK1 · KK3 · KK4: gezi günü pinleri', () => {
  const gun = { id: 'g1', index: 2 } as unknown as Gun;
  const mekan = (id: string, lat: number): Mekan => ({ id, place_id: `p${id}`, lat, lng: 30.5 }) as unknown as Mekan;
  const mekanlar = [mekan('a', 39.77), mekan('b', 39.771), mekan('c', 39.772)];
  const duraklar = mekanlar.map((m) => ({ id: `d${m.id}`, place_ref: m.id, day_id: 'g1' }) as unknown as Durak);
  const tempolar = new Map<string, TempoSonucu>([['g1', { sira: ['a', 'b', 'c'] } as unknown as TempoSonucu]]);
  const pinler = (secenek: { seciliMekanId?: string | null; siradakiMekanId?: string | null; konum?: { lat: number; lng: number } | null }) =>
    programPinleri({
      gunUclari: new Map(),
      mekanlar,
      duraklar,
      gunler: [gun],
      tempolar,
      adlar: { pa: { ad: 'Kent Park' }, pb: { ad: 'Japon Bahçesi' }, pc: { ad: 'Hayvanat Bahçesi' } } as never,
      seciliGunId: 'g1',
      seciliMekanId: secenek.seciliMekanId ?? null,
      siradakiMekanId: secenek.siradakiMekanId,
      tamamlananMekanIds: new Set(['a']),
      konum: secenek.konum ?? null,
    });

  it('KK1: sıradaki durak, kart ya da panel seçimi olmadan seçili (Mandalina kare) ve adı taşır', () => {
    const p = pinler({ siradakiMekanId: 'b' });
    const b = p.find((x) => x.id === 'm:b')!;
    expect(b.secili).toBe(true);
    expect(b.etiket).toBe('2');
    expect(b.ad).toBe('Japon Bahçesi');
    expect(p.filter((x) => x.secili).map((x) => x.id)).toEqual(['m:b']);
    // Sıradaki verilmezse (plan günü) vurgu yok.
    expect(pinler({}).some((x) => x.secili)).toBe(false);
  });

  it('KK3 · KK8: gezilen durak yeşil tik (tamam), kalanlar gün renginde numaralı', () => {
    const p = pinler({ siradakiMekanId: 'b' });
    expect(p.find((x) => x.id === 'm:a')!.tamam).toBe(true);
    const c = p.find((x) => x.id === 'm:c')!;
    expect(c.tamam).toBe(false);
    expect(c.renk).toBe(gunRenkleri[1]);
    expect(c.etiket).toBe('3');
  });

  it('KK4: konum noktası Gece', () => {
    const k = pinler({ konum: { lat: 39.7, lng: 30.5 } }).find((x) => x.tur === 'konum')!;
    expect(k.renk).toBe('#0e1430');
  });
});

describe('#310 KK7: gün renkleri', () => {
  it('Ece\'nin onayladığı palet; rota tonu = gün rengi; turuncu ve yeşil yok; hex küçük harf', () => {
    expect([...gunRenkleri]).toEqual(['#2350c4', '#7a3fc0', '#b3305e', '#0e6a85', '#6b5a1e', '#3e4a63']);
    expect([...rotaRenkleri]).toEqual([...gunRenkleri]);
    for (const r of gunRenkleri) expect(r).toMatch(/^#[0-9a-f]{6}$/);
    expect(gunRenkleri).not.toContain(renk.vurgu);
    expect(gunRenkleri).not.toContain(renk.basari);
  });

  // Kanvas `Harita_GunRenkleri` değerleri bir ondalığa yuvarlı yazılmış: 3. gün (#b3305e) 5,998 → "6,0".
  it('her gün renginde beyaz numara en az 6,0:1 kontrast (bir ondalık)', () => {
    const parlaklik = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const r of gunRenkleri) expect(Math.round((1.05 / (parlaklik(r) + 0.05)) * 10) / 10).toBeGreaterThanOrEqual(6);
  });
});

describe('#310 KK6: gezi günü alt kartı', () => {
  const kart = (o: Partial<DurakKarti>): DurakKarti => ({
    durakId: 'd1',
    mekanId: 'm1',
    placeId: 'p1',
    konum: { lat: 39.776, lng: 30.5194 },
    sira: 1,
    numara: 3,
    ad: 'Japon Bahçesi',
    kategori: 'Park',
    dakika: 50,
    varisDk: 14 * 60 + 10,
    ayrilisDk: 15 * 60,
    puan: null,
    yorum: null,
    durum: 'siradaki',
    tamamlandi: false,
    gelis: { metin: '', mod: 'yuruyus', dk: 12, m: 847 },
    varildi: null,
    acik: true,
    ...o,
  });

  it('etiket "SIRADAKİ · 14:10–15:00"; buradayken "BURADASIN"', () => {
    expect(geziSaatAraligi(kart({}))).toBe('14:10–15:00');
    expect(geziKartiVerisi(kart({}), { kartlar: [kart({})], konum: null }).etiket).toBe('SIRADAKİ · 14:10–15:00');
    expect(geziKartiVerisi(kart({ durum: 'buradasin' }), { kartlar: [], konum: null }).etiket).toBe('BURADASIN · 14:10–15:00');
    expect(geziKartiVerisi(kart({ varisDk: null }), { kartlar: [], konum: null }).etiket).toBe('SIRADAKİ');
  });

  it('yürüme süresi ve mesafe: konum yoksa plandaki bacak, varsa konumdan; araba bacağında "araba"; buradayken yok', () => {
    expect(geziKartiYolu(kart({}), null)).toBe('12 dk yürüme · 850 m');
    expect(geziKartiYolu(kart({ gelis: { metin: '', mod: 'taksi', dk: 20, m: 9000 } }), null)).toBe('20 dk araba · 9,0 km');
    expect(geziKartiYolu(kart({ durum: 'buradasin' }), null)).toBeNull();
    expect(geziKartiYolu(kart({ gelis: null }), null)).toBeNull();
    expect(geziKartiYolu(kart({}), { lat: 39.776, lng: 30.51 })).toMatch(/^\d+ dk yürüme · 8\d0 m$/);
  });

  it('"Sonra" satırı sonraki atlanmamış durak: saat + ad', () => {
    const kartlar = [kart({}), kart({ durakId: 'd2', numara: null, ad: 'Atlanan' }), kart({ durakId: 'd3', ad: 'Hayvanat Bahçesi', varisDk: 15 * 60 + 20 })];
    expect(geziKartiVerisi(kartlar[0], { kartlar, konum: null }).sonra).toBe(' · 15:20 Hayvanat Bahçesi');
    expect(geziKartiVerisi(kartlar[2], { kartlar, konum: null }).sonra).toBeNull();
  });

  it('üst hap "2. gün · 2 / 6 gezildi"', () => {
    expect(gunIlerlemesi(2, 2, 6)).toBe('2. gün · 2 / 6 gezildi');
  });
});
