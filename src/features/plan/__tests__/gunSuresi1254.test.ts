// #1254: aynı gün için Plan sekmesi ve gün ekranı aynı saati gösterir. Koşu 14 (Bolu, 2 gün): 1. gün Plan'da "9 / 8 sa", gün
// ekranında önce "09:00 – 16:11" (ilk yolculuk "hesaplanıyor…"), gerçek yol gelince "09:00 – 13:31", Plan'a dönünce "4,5 / 8 sa".
// Kök neden: (1) gerçek yol gelmeden araç bacağının yedek tahmini (`kestirimTaksiSn`) yolun tamamını şehir içi hızla (25 km/sa)
// sayıyordu; şehir dışı günde süre iki katına çıkıyordu (gün programı artık `kestirimAracSn`). (2) Plan'ın gün kartı ayrı bir
// tempo hesabından geliyordu (açılışı bekleyen durağın boşluğu yok), gün ekranının üst satırı program hesabından. (3) Gün ekranı
// yol hesaplanırken tahmini bitişi gösteriyordu.
import { describe, expect, it } from '@jest/globals';

import type { GunUcNoktalari, Konaklama } from '@/features/konaklama/plan';
import { gunBitisiHesaplaniyor, gunKartiAlt, gunKartiOzeti, gunKartSureleri, gunSaatCipi, programKartSuresi } from '@/features/plan/genelBakis';
import { gunProgramiHesapla } from '@/features/program/useProgram';
import { t } from '@/i18n';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import type { Periyot } from '@/schedule/acilis';
import type { YuruyusKaynagi } from '@/schedule/program';
import { dakikaSaat, kestirimAracSn, kestirimTaksiSn, tempoHesapla } from '@/schedule/tempo';

const seyahat = { id: 't', tz: 'Europe/Istanbul', day_start: '09:00:00', day_end: '20:00:00' } as Seyahat;
const gun: Gun = { id: 'g1', trip_id: 't', index: 1, date: '2027-01-07', start_time: null, end_time: null, order_manual: true, start_stay_id: 's1', end_stay_id: 's1' } as Gun;
const mekan = (id: string, lat: number, lng: number): Mekan => ({
  id,
  trip_id: 't',
  place_id: `p-${id}`,
  primary_type: 'park',
  lat,
  lng,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: null,
  note: null,
  created_at: '',
});
const durak = (id: string, place_ref: string, order_key: string, minutes: number): Durak =>
  ({ id, trip_id: 't', day_id: 'g1', place_ref, order_key, minutes, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }) as Durak;

// Bolu: otel merkezde; merkezde bir durak (yürüme), Gölcük (~9 km) ve Abant (~30 km) araçla.
const OTEL = { key: 'stay:s1', lat: 40.7356, lng: 31.6061, konaklama: { id: 's1' } as Konaklama };
const merkez = mekan('merkez', 40.7395, 31.6085);
const golcuk = mekan('golcuk', 40.656, 31.628);
const abant = mekan('abant', 40.609, 31.278);
const mekanlar = [merkez, golcuk, abant];
const duraklar = [durak('d1', 'merkez', 'a', 30), durak('d2', 'golcuk', 'b', 60), durak('d3', 'abant', 'c', 60)];
const uclar: GunUcNoktalari = { baslangic: OTEL, bitis: OTEL };

/** Gerçek yol (route-legs sonrası): merkez yürüme 6 dk; araç bacakları Google'ın şehir dışı süreleri gibi. */
const GERCEK: Record<string, { sn: number; m: number; taksi?: { sn: number; m: number } }> = {
  'stay:s1>p-merkez': { sn: 6 * 60, m: 500 },
  'p-merkez>p-golcuk': { sn: 150 * 60, m: 11_000, taksi: { sn: 20 * 60, m: 12_000 } },
  'p-golcuk>p-abant': { sn: 480 * 60, m: 36_000, taksi: { sn: 47 * 60, m: 40_000 } },
  'p-abant>stay:s1': { sn: 470 * 60, m: 35_000, taksi: { sn: 41 * 60, m: 38_000 } },
};
const gercek: YuruyusKaynagi = (a, b) => GERCEK[`${a}>${b}`] ?? null;
const bos: YuruyusKaynagi = () => null;

const an = new Date('2026-12-09T10:00:00Z');
const program = (yuruyus: YuruyusKaynagi, saatler?: Record<string, { periyotlar?: Periyot[] | null }>) =>
  gunProgramiHesapla({ seyahat, gun, duraklar, mekanlar, yuruyus, an, uclar, saatler })!;
const sure = (p: { baslangicDk: number; bitisDk: number }) => (p.bitisDk - p.baslangicDk) / 60;

describe('#1254: yedek araç tahmini şehir dışı bacakta gerçeğe yakın', () => {
  it('~30 km kuş uçuşu bacak (Bolu merkez → Abant) bir saati geçmez; şehir içi kısa bacak değişmedi', () => {
    const dk = kestirimAracSn(OTEL, { lat: abant.lat!, lng: abant.lng! }) / 60;
    expect(dk).toBeGreaterThan(35);
    expect(dk).toBeLessThanOrEqual(60);
    // 2 km kuş uçuşu (2,8 km yol): eskisi gibi ÷ 25 km/sa + 3 dk ("Planı kur"un tahminiyle aynı).
    const yakin = { lat: OTEL.lat + 2000 / 111_195, lng: OTEL.lng };
    expect(kestirimAracSn(OTEL, yakin)).toBeCloseTo((2000 * 1.4) / (25_000 / 3600) + 180, 0);
    expect(kestirimAracSn(OTEL, yakin)).toBeCloseTo(kestirimTaksiSn(OTEL, yakin), 6);
  });

  it('Koşu 14: gerçek yol 4,5 sa (09:00 – 13:31 gibi); yol gelmeden tahmin taşmaz ve gerçeğe yarım saat kadar yakın', () => {
    const g = program(gercek).canli;
    const k = program(bos).canli;
    expect(sure(g)).toBeGreaterThanOrEqual(4.25);
    expect(sure(g)).toBeLessThan(4.75);
    expect(k.kestirimVar).toBe(true);
    // Eski tahmin ~6,8 sa (09:00 – 15:4x); şimdi gerçeğin en çok 45 dk üstünde, 8 saati hiç aşmaz.
    expect(sure(k)).toBeLessThanOrEqual(8);
    expect(Math.abs(k.bitisDk - g.bitisDk)).toBeLessThanOrEqual(45);
  });
});

describe('#1254: Plan gün kartı ile gün ekranının üst satırı aynı hesaptan', () => {
  // Merkezdeki durak 09:30'da açılıyor: gün ekranı 09:06 varışta 24 dk bekler (#140 KK1). Eski kart (tempo) bunu saymıyordu.
  const her = (ac: string, kapa: string): Periyot[] => [0, 1, 2, 3, 4, 5, 6].map((gun) => ({ gun, ac, kapaGun: gun, kapa }));
  const saatler = { 'p-merkez': { periyotlar: her('09:30', '18:00') } };

  it('kartın "X / 8 sa"sı gün ekranının "bas – bit" aralığıyla aynı (yol gelmeden de, gelince de)', () => {
    for (const yuruyus of [bos, gercek]) {
      const baslik = program(yuruyus, saatler).canli;
      const kart = gunKartSureleri({ seyahat, gunler: [gun], duraklar, mekanlar, yuruyus, an, gunUclari: new Map([[gun.id, uclar]]), saatler });
      const k = kart.canli.get(gun.id)!;
      expect(k).toEqual({ durakSayisi: 3, baslangic: dakikaSaat(baslik.baslangicDk), bitis: dakikaSaat(baslik.bitisDk), sureDk: baslik.bitisDk - baslik.baslangicDk, kestirim: baslik.kestirimVar });
      expect(gunKartiOzeti(gun, k).saat).toBe(Math.round(sure(baslik) * 2) / 2);
      expect(kart.plan.get(gun.id)).toEqual(k);
    }
  });

  it('açılışı bekleyen durakla gerçek yolda kart ve gün ekranı aynı bitiş; eski tempo hesabı farklı bitiş verirdi', () => {
    const anahtar = (k: { lat: number; lng: number }) => (k.lat === OTEL.lat && k.lng === OTEL.lng ? OTEL.key : `p-${mekanlar.find((m) => m.lat === k.lat && m.lng === k.lng)!.id}`);
    const baslik = program(gercek, saatler).canli;
    const kart = gunKartSureleri({ seyahat, gunler: [gun], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[gun.id, uclar]]), saatler });
    expect(dakikaSaat(baslik.bitisDk)).toBe(kart.canli.get(gun.id)!.bitis);
    // Eski tempo hesabı bekleme boşluğunu saymazdı: aynı gün kartta farklı bitiş.
    const eskiKart = tempoHesapla({
      duraklar: duraklar.map((d) => {
        const m = mekanlar.find((x) => x.id === d.place_ref)!;
        return { id: d.place_ref, konum: { lat: m.lat!, lng: m.lng! }, dakika: d.minutes };
      }),
      otel: OTEL,
      bitisOtel: OTEL,
      baslangic: '09:00',
      bitis: '20:00',
      sira: ['merkez', 'golcuk', 'abant'],
      bacak: (a, b) => {
        const c = gercek(anahtar(a), anahtar(b))!;
        return { yuruyusSn: c.sn, taksiSn: c.taksi?.sn ?? null, kestirim: false };
      },
    });
    expect(eskiKart.bitis).not.toBe(dakikaSaat(baslik.bitisDk));
    expect(gunKartiAlt(gunKartiOzeti(gun, kart.canli.get(gun.id)))).toBe(`3 durak · ${String(Math.round(sure(baslik) * 2) / 2).replace('.', ',')} / 8 sa`);
  });
});

describe('#1254: gün ekranı yol hesaplanırken tahmini bitişi göstermez', () => {
  it('tahminli bacak varken matris ya da yol yükleniyorsa "hesaplanıyor"; yol gelince ya da istek yoksa saat', () => {
    const k = program(bos).canli;
    const g = program(gercek).canli;
    expect(gunBitisiHesaplaniyor(k, { matrisYukleniyor: false, rotaYukleniyor: true })).toBe(true);
    expect(gunBitisiHesaplaniyor(k, { matrisYukleniyor: true, rotaYukleniyor: false })).toBe(true);
    expect(gunBitisiHesaplaniyor(g, { matrisYukleniyor: false, rotaYukleniyor: true })).toBe(false);
    // Plan sekmesi (istek yok) ya da yol alınamadı: tahmin gösterilir, "hesaplanıyor" sonsuza dek kalmaz.
    expect(gunBitisiHesaplaniyor(k, { matrisYukleniyor: false, rotaYukleniyor: false })).toBe(false);
  });

  it('metinler: üst şerit "09:00 – hesaplanıyor… · 3 durak", gün detayı aralığı "09:00 – hesaplanıyor…" (#1267 KK5)', () => {
    expect(t('program.liste.ozetHesaplaniyor', { bas: '09:00', n: 3 })).toBe('09:00 – hesaplanıyor… · 3 durak');
    // #1267 KK5: "hesaplanıyor…" boşluklu tireyle (üst şerit gibi); saat aralığı boşluksuz kalır ("09:30–14:25").
    expect(t('plan.saatAraligiHesaplaniyor', { bas: '09:00' })).toBe('09:00 – hesaplanıyor…');
    expect(t('plan.saatAraligi', { bas: '09:30', bit: '14:25' })).toBe('09:30–14:25');
  });

  it('öz-inceleme 1: harita modundaki saat çipi de şeritle aynı kuralla "hesaplanıyor…" der; süre gelince bitiş', () => {
    const k = program(bos).canli;
    const g = program(gercek).canli;
    expect(gunSaatCipi(k, gunBitisiHesaplaniyor(k, { matrisYukleniyor: false, rotaYukleniyor: true }))).toBe('09:00 – hesaplanıyor…');
    expect(gunSaatCipi(g, gunBitisiHesaplaniyor(g, { matrisYukleniyor: false, rotaYukleniyor: true }))).toBe(`09:00 – ${dakikaSaat(g.bitisDk)}`);
  });

  it('öz-inceleme 2: davetiye kartı (saatsiz) oturum önbelleğindeki açılış saatlerine göre oynamaz', () => {
    const saatler = { 'p-merkez': { periyotlar: [0, 1, 2, 3, 4, 5, 6].map((gun) => ({ gun, ac: '09:30', kapaGun: gun, kapa: '18:00' })) } };
    const ortak = { seyahat, gunler: [gun], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[gun.id, uclar]]) };
    const saatsiz = gunKartSureleri(ortak).plan.get(gun.id);
    expect(gunKartSureleri({ ...ortak, saatler: {} }).plan.get(gun.id)).toEqual(saatsiz);
    // Saatli (Plan kartı) bekleme boşluğunu sayar; davetiye saatsiz hesaplandığı için kararlı.
    expect(gunKartSureleri({ ...ortak, saatler }).plan.get(gun.id)).not.toEqual(saatsiz);
  });
});

describe('#1254 (Ürün değişiklik 1): yolu gelmemiş günün kartı "~" önekli tahmin', () => {
  const kart = (yuruyus: YuruyusKaynagi) =>
    gunKartiOzeti(gun, gunKartSureleri({ seyahat, gunler: [gun], duraklar, mekanlar, yuruyus, an, gunUclari: new Map([[gun.id, uclar]]) }).canli.get(gun.id));

  it('araç bacaklı günde gerçek yol yoksa "3 durak · ~X / 8 sa" (sayı tahminin kendisi, "hesaplanıyor" değil); çubuk aynı dolgu', () => {
    const k = kart(bos);
    expect(k.tahmini).toBe(true);
    const saat = Math.round(sure(program(bos).canli) * 2) / 2;
    expect(gunKartiAlt(k)).toBe(`3 durak · ~${String(saat).replace('.', ',')} / 8 sa`);
    expect(gunKartiAlt(k)).not.toContain(t('program.liste.hesaplaniyor'));
    expect(k.oran).toBe(Math.min(1, saat / 8));
  });

  it('bütün bacakların gerçek yolu varsa "~" yok', () => {
    const k = kart(gercek);
    expect(k.tahmini).toBeUndefined();
    expect(gunKartiAlt(k)).not.toContain('~');
    expect(t('planV13.kartAltTahmini', { n: 3, saat: '5', kapasite: 8 })).toBe('3 durak · ~5 / 8 sa');
  });
});

describe('#1254 (Ürün değişiklik 2): gece yarısını geçen gün kartta sıfıra düşmez', () => {
  it('20:00 → 01:00 (1500. dakika): süre dakika olarak taşınır, kart "5 / 8 sa"', () => {
    const s = programKartSuresi({ toplam: 2, baslangicDk: 20 * 60, bitisDk: 25 * 60, kestirimVar: false });
    expect(s.sureDk).toBe(300);
    const o = gunKartiOzeti(gun, s);
    expect(o.saat).toBe(5);
    expect(gunKartiAlt(o)).toBe('2 durak · 5 / 8 sa');
  });

  it("gerçek program: 22:00'de başlayan gün gece yarısını geçince kart süresi gün ekranıyla aynı", () => {
    const gec = { ...gun, start_time: '22:00:00', end_time: '23:59:00' } as Gun;
    const p = gunProgramiHesapla({ seyahat, gun: gec, duraklar, mekanlar, yuruyus: gercek, an, uclar })!.canli;
    expect(p.bitisDk).toBeGreaterThan(1440);
    const k = gunKartSureleri({ seyahat, gunler: [gec], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[gec.id, uclar]]) }).canli.get(gec.id)!;
    expect(gunKartiOzeti(gec, k).saat).toBe(Math.round(sure(p) * 2) / 2);
    expect(gunKartiOzeti(gec, k).saat).toBeGreaterThan(0);
  });
});
