// #873 (#871 takibi): kalan yol çizgiyle aynı yoldan (KK3), gün hapının ekran okuyucu etiketi (KK5), Geri al süresinde sıradaki (KK6).
import { describe, expect, it, jest } from '@jest/globals';

import { mesafeM } from '@/components/harita/geo';
import { mesafeMetni } from '@/lib/mesafe';
import { kestirimTaksiSn, kestirimYuruyusSn, yolAracSn, yolYuruyusSn } from '@/schedule/tempo';

import type { DurakKarti } from '../durakKarti';
import { geziKartiVerisi, geziKartiYolu, gizliyleSiradakiId, gunIlerlemesiEtiketi } from '../geziKarti';
import { konumCizgisi, konumYolu, yolUzunluguM } from '../haritaVerisi';
import type { MatrisNoktasi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

/** Google "encoded polyline" kodlayıcı (yalnız test; hassasiyet 1e-5). geziHaritasi310.test.ts ile aynı. */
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

// Eskişehir: A → B doğuya ~800 m, yol kuzeyden L biçiminde dolanıyor (geziHaritasi310 ile aynı).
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
const rota = (polyline: string) => ({ from_key: 'pA', to_key: 'pB', seconds: 700, meters: 1000, mode: 'WALK' as const, polyline, drive_seconds: null, drive_meters: null });
const temel = { hedef: { key: 'pB', konum: { lat: B.lat, lng: B.lng } }, seciliNoktalar: [H, A, B, H] };
const yoldaki = { lat: 39.7773, lng: 30.5146 };

const kart = (o: Partial<DurakKarti> = {}): DurakKarti => ({
  durakId: 'd1',
  mekanId: 'm1',
  placeId: 'pB',
  konum: { lat: B.lat, lng: B.lng },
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

describe('#873 KK3: kartın kalan yolu haritadaki çizgiyle aynı yoldan', () => {
  it('konumYolu: kullanıcı önbellekteki yolun yakınındaysa yoldan (noktalar = çizgi), değilse kuş uçuşu', () => {
    const r = { 'pA>pB': rota(kodla(YOL)) };
    const y = konumYolu({ ...temel, konum: yoldaki, rotalar: r })!;
    expect(y.yoldan).toBe(true);
    // Çizgi ile aynı noktalar.
    expect(konumCizgisi({ ...temel, konum: yoldaki, rotalar: r })!.noktalar).toEqual(y.noktalar);
    const uzak = { lat: 39.7735, lng: 30.517 };
    expect(konumYolu({ ...temel, konum: uzak, rotalar: r })).toEqual({ noktalar: [uzak, { lat: B.lat, lng: B.lng }], yoldan: false });
    expect(konumYolu({ ...temel, konum: yoldaki, rotalar: {} })!.yoldan).toBe(false);
    expect(konumYolu({ ...temel, konum: null, rotalar: r })).toBeNull();
  });

  it('yolUzunluguM: parçaların toplamı; yol kuş uçuşundan uzun', () => {
    const y = konumYolu({ ...temel, konum: yoldaki, rotalar: { 'pA>pB': rota(kodla(YOL)) } })!;
    const m = yolUzunluguM(y.noktalar);
    expect(m).toBeCloseTo(y.noktalar.slice(1).reduce((t, n, i) => t + mesafeM(y.noktalar[i], n), 0), 6);
    expect(m).toBeGreaterThan(mesafeM(yoldaki, B) + 50);
    expect(yolUzunluguM([yoldaki])).toBe(0);
  });

  it('kalan yol verilince kart mesafeyi ve süreyi o uzunluktan yazar (yürüme 4,5 km/sa; araba 25 km/sa + 3 dk)', () => {
    const y = konumYolu({ ...temel, konum: yoldaki, rotalar: { 'pA>pB': rota(kodla(YOL)) } })!;
    const m = yolUzunluguM(y.noktalar);
    const metin = (sn: number, mm: number, araba = false) => `${Math.max(1, Math.ceil(sn / 60))} dk ${araba ? 'araba' : 'yürüme'} · ${mesafeMetni(Math.round(mm / 10) * 10)}`;
    expect(geziKartiYolu(kart(), yoldaki, m)).toBe(metin(yolYuruyusSn(m), m));
    const taksi = kart({ gelis: { metin: '', mod: 'taksi', dk: 20, m: 9000 } });
    expect(geziKartiYolu(taksi, yoldaki, m)).toBe(metin(yolAracSn(m), m, true));
    expect(geziKartiVerisi(kart(), { kartlar: [kart()], konum: yoldaki, kalanYolM: m }).yol).toBe(metin(yolYuruyusSn(m), m));
  });

  it('yol yoksa (null) bugünkü gibi kuş uçuşu kestirimi; konum yoksa plandaki bacak; buradayken yok', () => {
    const kus = mesafeM(yoldaki, B);
    const metin = (sn: number) => `${Math.max(1, Math.ceil(sn / 60))} dk yürüme · ${mesafeMetni(Math.round(kus / 10) * 10)}`;
    expect(geziKartiYolu(kart(), yoldaki, null)).toBe(metin(kestirimYuruyusSn(yoldaki, B)));
    expect(geziKartiYolu(kart(), yoldaki)).toBe(metin(kestirimYuruyusSn(yoldaki, B)));
    expect(geziKartiYolu(kart(), null, 500)).toBe('12 dk yürüme · 850 m');
    expect(geziKartiYolu(kart({ durum: 'buradasin' }), yoldaki, 500)).toBeNull();
    // Kestirim yardımcıları değişmedi (kuş uçuşu × 1,3 / × 1,4).
    expect(kestirimYuruyusSn(A, B)).toBeCloseTo((mesafeM(A, B) * 1.3) / 1.25, 6);
    expect(kestirimTaksiSn(A, B)).toBeCloseTo((mesafeM(A, B) * 1.4) / (25_000 / 3600) + 180, 6);
  });
});

describe('#873 KK5: gün hapının ekran okuyucu etiketi', () => {
  it('"2. gün, 6 duraktan 2\'si gezildi"; sayının iyelik eki sayıya göre', () => {
    expect(gunIlerlemesiEtiketi(2, 2, 6)).toBe("2. gün, 6 duraktan 2'si gezildi");
    expect(gunIlerlemesiEtiketi(1, 1, 3)).toBe("1. gün, 3 duraktan 1'i gezildi");
    expect(gunIlerlemesiEtiketi(3, 3, 4)).toBe("3. gün, 4 duraktan 3'ü gezildi");
    expect(gunIlerlemesiEtiketi(1, 10, 12)).toBe("1. gün, 12 duraktan 10'u gezildi");
  });

  it('hiçbiri gezilmediyse "hiçbiri gezilmedi"; durak yoksa yalnız gün', () => {
    expect(gunIlerlemesiEtiketi(2, 0, 6)).toBe('2. gün, 6 duraktan hiçbiri gezilmedi');
    expect(gunIlerlemesiEtiketi(3, 0, 0)).toBe('3. gün');
  });

  it('#886 KK5: hepsi gezildiyse "2. gün, 6 durağın hepsi gezildi"', () => {
    expect(gunIlerlemesiEtiketi(2, 6, 6)).toBe('2. gün, 6 durağın hepsi gezildi');
    expect(gunIlerlemesiEtiketi(4, 1, 1)).toBe('4. gün, tek durak gezildi');
    expect(gunIlerlemesiEtiketi(1, 5, 6)).toBe("1. gün, 6 duraktan 5'i gezildi");
  });
});

describe('#873 KK6: Geri al süresinde sıradaki', () => {
  const satir = (id: string, durum: 'gecildi' | 'siradaki' | 'bekliyor' | 'atlandi' | 'buradasin') => ({ durak: { id }, durum });
  const satirlar = [satir('a', 'gecildi'), satir('b', 'siradaki'), satir('c', 'atlandi'), satir('d', 'bekliyor'), satir('e', 'bekliyor')];
  it('gizli durak sıradakiyse bir sonraki bekleyen durak (atlanan geçilir)', () => {
    expect(gizliyleSiradakiId(satirlar, 'b', 'b')).toBe('d');
  });
  it('gizli yoksa ya da sıradaki değilse sıradaki aynı; sonrası yoksa null', () => {
    expect(gizliyleSiradakiId(satirlar, 'b', null)).toBe('b');
    expect(gizliyleSiradakiId(satirlar, 'b', 'd')).toBe('b');
    expect(gizliyleSiradakiId(satirlar, null, 'd')).toBeNull();
    expect(gizliyleSiradakiId([satir('a', 'gecildi'), satir('b', 'siradaki')], 'b', 'b')).toBeNull();
  });
});
