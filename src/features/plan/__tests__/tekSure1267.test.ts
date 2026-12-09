// #1267: süre tahmini tek kaynakta. Sihirbaz ("Planı kur"), Güne yerleştir, Gezi sekmesinin gün kartları ve gezi modu, Plan'ın
// gün kartıyla (#1254) aynı araç tahminini (`kestirimAracSn`) ve aynı gün süresini kullanır. Bolu senaryosu (koşu 14).
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { mesafeM } from '@/components/harita/geo';
import type { GunUcNoktalari, Konaklama } from '@/features/konaklama/plan';
import { gunKartlari } from '@/features/gezi/geziOzeti';
import { useGeziProgramVerisi } from '@/features/gezi/useGeziProgramVerisi';
import { gunKartiAlt, gunKartiOzeti, gunKartSureleri } from '@/features/plan/genelBakis';
import { planHazirCubuklari } from '@/features/plan/planHazir';
import { useGunSureleri } from '@/features/plan/useGunSureleri';
import { kartSekmesi, type DurakKarti } from '@/features/program/durakKarti';
import { geziKartiYolu } from '@/features/program/geziKarti';
import { useBacakModlari, type BacakModlari, type RotaBacagi } from '@/features/program/sorgular';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { bacakDk } from '@/features/sihirbaz/planKur';
import { yerlestirmeGunleri } from '@/features/yerler/gunBaglami';
import { t } from '@/i18n';
import { mesafeMetni } from '@/lib/mesafe';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import type { Periyot } from '@/schedule/acilis';
import type { YuruyusKaynagi } from '@/schedule/program';
import { DOLU_GUN_DK, kestirimAracSn, kestirimTaksiSn, planliDk, tempoHesapla } from '@/schedule/tempo';

// Sunucu çağrıları: hangi tabloya istek gittiği kaydedilir; her sorgu boş cevap alır.
const mockTablolar: string[] = [];
jest.mock('@/lib/supabase', () => {
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'in', 'is', 'limit']) z[m] = () => z;
    z.single = z.maybeSingle = () => Promise.resolve({ data: null, error: null });
    z.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
    return z;
  };
  return {
    supabase: {
      from: (tablo: string) => {
        mockTablolar.push(tablo);
        return zincir();
      },
    },
  };
});
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
// Ekranlar `ag: false`: matris ve route-legs istenmez (#1254 testindeki gibi); bacaklar rota önbelleğinden.
jest.mock('@/features/program/sorgular', () => {
  const gercek = jest.requireActual<typeof import('@/features/program/sorgular')>('@/features/program/sorgular');
  const bos = { rotalar: {}, yukleniyor: false, hata: false };
  return {
    ...gercek,
    useYuruyusMatrisi: () => ({ yuruyus: () => null, yukleniyor: false, hata: false, sinir: false, eksik: false }),
    useRotaBacaklari: () => bos,
  };
});

const seyahat = { id: 't', tz: 'Europe/Istanbul', day_start: '09:00:00', day_end: '20:00:00' } as Seyahat;
const gun = (id: string, index: number, ek: Partial<Gun> = {}): Gun =>
  ({ id, trip_id: 't', index, date: '2027-01-07', start_time: null, end_time: null, order_manual: true, start_stay_id: 's1', end_stay_id: 's1', ...ek }) as Gun;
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
const durak = (id: string, day_id: string, place_ref: string, order_key: string, minutes: number): Durak =>
  ({ id, trip_id: 't', day_id, place_ref, order_key, minutes, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }) as Durak;

const OTEL = { key: 'stay:s1', lat: 40.7356, lng: 31.6061, konaklama: { id: 's1' } as Konaklama };
const merkez = mekan('merkez', 40.7395, 31.6085);
const golcuk = mekan('golcuk', 40.656, 31.628);
const abant = mekan('abant', 40.609, 31.278);
const mekanlar = [merkez, golcuk, abant];
const k = (m: Mekan) => ({ lat: m.lat!, lng: m.lng! });
const uclar: GunUcNoktalari = { baslangic: OTEL, bitis: OTEL };
const otelsiz: GunUcNoktalari = { baslangic: null, bitis: null };

/** Gerçek yol (route-legs sonrası), #1254 testindeki gibi. */
const GERCEK: Record<string, { sn: number; m: number; taksi?: { sn: number; m: number } }> = {
  'stay:s1>p-merkez': { sn: 6 * 60, m: 500 },
  'p-merkez>p-golcuk': { sn: 150 * 60, m: 11_000, taksi: { sn: 20 * 60, m: 12_000 } },
  'p-golcuk>p-abant': { sn: 480 * 60, m: 36_000, taksi: { sn: 47 * 60, m: 40_000 } },
  'p-abant>stay:s1': { sn: 470 * 60, m: 35_000, taksi: { sn: 41 * 60, m: 38_000 } },
};
const gercek: YuruyusKaynagi = (a, b) => GERCEK[`${a}>${b}`] ?? null;
const an = new Date('2026-12-09T10:00:00Z');

describe('#1267 KK1: araç bacağında tek tahmin (`kestirimAracSn`)', () => {
  // Bolu merkez → Abant (~30 km kuş uçuşu): eski tahmin (`kestirimTaksiSn`) yolun tamamını 25 km/sa sayıyordu.
  const A = k(merkez);
  const B = k(abant);
  it('iki tahmin şehir dışı bacakta ayrışır (testlerin ayırt ediciliği)', () => {
    expect(Math.abs(kestirimAracSn(A, B) - kestirimTaksiSn(A, B)) / 60).toBeGreaterThan(30);
  });

  it('"Planı kur" (`bacakDk`) ve planlı süre (`planliDk`) araç bacağını gün programının tahminiyle sayar', () => {
    expect(bacakDk(A, B)).toEqual({ dk: kestirimAracSn(A, B) / 60, araba: true });
    expect(planliDk([{ dakika: 60, konum: A }, { dakika: 60, konum: B }])).toBeCloseTo(120 + kestirimAracSn(A, B) / 60, 6);
  });

  it('gezi modu: sıradaki kartın kalan yolu (Plan kartı sekmesi ve Gezi kartı) aynı araç tahmini', () => {
    const dk = Math.max(1, Math.ceil(kestirimAracSn(A, B) / 60));
    const mesafe = mesafeMetni(Math.round(mesafeM(A, B) / 10) * 10);
    const kart = { numara: 2, durum: 'siradaki', konum: B, gelis: { mod: 'taksi', metin: 'x', dk: 40, m: 40_000 } } as unknown as DurakKarti;
    expect(kartSekmesi(kart, { gezi: true, konum: A, tz: seyahat.tz }).metin).toBe(t('program.kart.siradakiAyrinti', { ayrinti: t('program.kart.kalan', { dk, mesafe }) }));
    expect(geziKartiYolu(kart, A)).toBe(t('geziKarti.yolAraba', { dk, mesafe }));
  });
});

describe('#1267 KK2: Güne yerleştir günü Plan kartının süresiyle "dolu" sayar', () => {
  // İki gün: 1. gün Bolu (merkez, Gölcük, Abant), 2. gün boş. Yeni yer merkezin dibinde: 1. gün dolu değilse oraya önerilir.
  const yeniYer = { lat: merkez.lat! + 0.001, lng: merkez.lng! };
  const g1 = gun('g1', 1);
  const g2 = gun('g2', 2);
  const kur = (dk: [number, number, number]) => {
    const duraklar = [durak('d1', 'g1', 'merkez', 'a', dk[0]), durak('d2', 'g1', 'golcuk', 'b', dk[1]), durak('d3', 'g1', 'abant', 'c', dk[2])];
    const sureler = gunKartSureleri({ seyahat, gunler: [g1, g2], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[g1.id, uclar], [g2.id, uclar]]) }).canli;
    return { duraklar, sureler };
  };

  it('koşu 14: Plan\'da 4,5 / 8 sa görünen gün öneride dolu sayılmaz', () => {
    const { duraklar, sureler } = kur([30, 60, 60]);
    expect(gunKartiAlt(gunKartiOzeti(g1, sureler.get('g1')))).toBe('3 durak · 4,5 / 8 sa');
    expect(yerlestirmeGunleri([g1, g2], duraklar, mekanlar, yeniYer, sureler).onerilenId).toBe('g1');
  });

  it('Plan kartı ~7 saati geçen gün (otel bacakları dahil) önerilmez; eski kestirim (otelsiz) aynı günü boş sanardı', () => {
    const { duraklar, sureler } = kur([30, 150, 150]);
    expect(sureler.get('g1')!.sureDk).toBeGreaterThan(DOLU_GUN_DK);
    // Eski hesap: durak süreleri + duraklar arası kestirim (otel bacağı yok) eşiğin altında kalıyordu.
    expect(planliDk([30, 150, 150].map((dakika, i) => ({ dakika, konum: k(mekanlar[i]) })))).toBeLessThanOrEqual(DOLU_GUN_DK);
    expect(yerlestirmeGunleri([g1, g2], duraklar, mekanlar, yeniYer, sureler).onerilenId).toBe('g2');
  });
});

describe('#1267 KK3: Gezi sekmesinin gün kartları Plan kartının kaynağından', () => {
  // Merkezdeki durak 09:30'da açılıyor: program 24 dk bekler; eski tempo hesabı bunu saymıyordu.
  const her = (ac: string, kapa: string): Periyot[] => [0, 1, 2, 3, 4, 5, 6].map((g) => ({ gun: g, ac, kapaGun: g, kapa }));
  const saatler = { 'p-merkez': { periyotlar: her('09:30', '18:00') } };
  const g1 = gun('g1', 1);
  const duraklar = [durak('d1', 'g1', 'merkez', 'a', 30), durak('d2', 'g1', 'golcuk', 'b', 60), durak('d3', 'g1', 'abant', 'c', 60)];

  it('aynı gün Gezi kartında ve Plan kartında aynı bitiş (açılış bekleme boşluğu dahil)', () => {
    const plan = gunKartSureleri({ seyahat, gunler: [g1], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[g1.id, uclar]]), saatler }).canli;
    const kart = gunKartlari({ gunler: [g1], duraklar, mekanlar, sureler: plan, ad: () => null })[0];
    const p = plan.get('g1')!;
    expect(kart.saat).toBe(`${p.baslangic}–${p.bitis}`);
    // Eski kaynak (tempo, bekleme yok) başka bitiş verirdi.
    const eski = tempoHesapla({
      duraklar: duraklar.map((d) => ({ id: d.place_ref, konum: k(mekanlar.find((m) => m.id === d.place_ref)!), dakika: d.minutes })),
      otel: OTEL,
      bitisOtel: OTEL,
      baslangic: '09:00',
      bitis: '20:00',
      sira: ['merkez', 'golcuk', 'abant'],
    });
    expect(eski.bitis).not.toBe(p.bitis);
  });

  it('elle "yürüme" seçilen bacakta da Gezi kartının bitişi Plan kartınınkiyle aynı (ekranların hook\'larıyla)', () => {
    // Merkez → Gölcük: yürüyüş 150 dk, araç 20 dk. Otomatik araç sayar; kullanıcı Plan'da "yürüme" seçti.
    const bacak = (from_key: string, to_key: string, sn: number, aracSn: number | null): RotaBacagi => ({
      from_key,
      to_key,
      seconds: sn,
      meters: sn,
      mode: aracSn ? 'DRIVE' : 'WALK',
      polyline: 'x',
      drive_seconds: aracSn,
      drive_meters: aracSn ? aracSn * 10 : null,
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
    qc.setQueryData(['rota-onbellek', 't', 'eski'], {
      'stay:s1>p-merkez': bacak('stay:s1', 'p-merkez', 6 * 60, null),
      'p-merkez>p-golcuk': bacak('p-merkez', 'p-golcuk', 150 * 60, 20 * 60),
      'p-golcuk>p-abant': bacak('p-golcuk', 'p-abant', 30 * 60, null),
      'p-abant>stay:s1': bacak('p-abant', 'stay:s1', 30 * 60, null),
    });
    const modlar: BacakModlari = new Map([['p-merkez>p-golcuk', 'yurume']]);
    qc.setQueryData(['bacak-modlari', 't'], modlar);
    const sarmal = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    const konaklamalar = [{ id: 's1', trip_id: 't', place_id: null, lat: OTEL.lat, lng: OTEL.lng, label: 'Otel' } as Konaklama];
    const ortak = { seyahat, gunler: [g1], duraklar, mekanlar, seciliGun: undefined, konaklamalar, ag: false };
    // Plan sekmesi (`program.tsx`): modlar `useBacakModlari`ndan. Gezi sekmesi (`gezi.tsx`): `useGeziProgramVerisi`.
    const plan = renderHook(() => useProgramVerisi({ ...ortak, modlar: useBacakModlari('t').data }), { wrapper: sarmal }).result.current;
    const gezi = renderHook(() => useGeziProgramVerisi({ ...ortak, rotaAg: false }), { wrapper: sarmal }).result.current;
    const bitis = (v: typeof plan) => gunKartSureleri({ seyahat, gunler: [g1], duraklar, mekanlar, yuruyus: v.kartYuruyus, an, gunUclari: v.gunUclari }).canli.get('g1')!.bitis;
    // Ayırt edicilik: yürüme seçimi bitişi gerçekten değiştiriyor (modsuz hesap araç sayar).
    const modsuz = renderHook(() => useProgramVerisi(ortak), { wrapper: sarmal }).result.current;
    expect(bitis(modsuz)).not.toBe(bitis(plan));
    expect(gunKartlari({ gunler: [g1], duraklar, mekanlar, sureler: gunKartSureleri({ seyahat, gunler: [g1], duraklar, mekanlar, yuruyus: gezi.kartYuruyus, an, gunUclari: gezi.gunUclari }).canli, ad: () => null })[0].saat).toMatch(
      new RegExp(`–${bitis(plan)}$`),
    );
    expect(bitis(gezi)).toBe(bitis(plan));
  });
});

describe('#1267 öz-inceleme: kapalı `useGunSureleri` konaklama ve bacak modu istemez', () => {
  const kur = async (etkin: boolean) => {
    mockTablolar.length = 0;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const sarmal = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    const ekran = renderHook(() => useGunSureleri('t', etkin), { wrapper: sarmal });
    // İstekler gidene kadar bekle (kapalıda da: seyahat, gün ve durak sorguları yine istenir).
    await waitFor(() => expect(mockTablolar).toEqual(expect.arrayContaining(['days'])));
    ekran.unmount();
    qc.clear();
    return new Set(mockTablolar);
  };

  it('etkin=false: stays ve bacak_modlari istenmez; etkin=true: istenir', async () => {
    const kapali = await kur(false);
    expect(kapali.has('stays')).toBe(false);
    expect(kapali.has('bacak_modlari')).toBe(false);
    const acik = await kur(true);
    expect(acik.has('stays')).toBe(true);
    expect(acik.has('bacak_modlari')).toBe(true);
  });
});

describe('#1267 KK4: gece yarısını aşan gün', () => {
  const gec = gun('g1', 1, { start_time: '23:00:00', end_time: '23:59:00', start_stay_id: null, end_stay_id: null } as Partial<Gun>);
  const duraklar = [durak('d1', 'g1', 'merkez', 'a', 120)];

  it("23:00'te başlayan 2 saatlik gün kartta \"2 / 8 sa\"; bitiş yine \"01:00\" yazılır", () => {
    const s = gunKartSureleri({ seyahat, gunler: [gec], duraklar, mekanlar, yuruyus: () => null, an, gunUclari: new Map([[gec.id, otelsiz]]) }).canli;
    const o = gunKartiOzeti(gec, s.get('g1'));
    expect(gunKartiAlt(o)).toBe('1 durak · 2 / 8 sa');
    expect(o.oran).toBe(2 / 8);
    expect(gunKartlari({ gunler: [gec], duraklar, mekanlar, sureler: s, ad: () => null })[0].saat).toBe('23:00–01:00');
  });

  it('süresi taşınmayan kart girdisinde de ("23:00" – "01:00") süre dakika üzerinden: 2 sa, sıfır değil', () => {
    expect(gunKartiOzeti(gec, { durakSayisi: 1, baslangic: '23:00', bitis: '01:00' }).saat).toBe(2);
  });

  it('tempo: 23:00 – 01:00 gün penceresi 120 dk (doluluk 1 saatlik durakla %50)', () => {
    const tp = tempoHesapla({ duraklar: [{ id: 'a', konum: null, dakika: 60 }], otel: null, baslangic: '23:00', bitis: '01:00' });
    expect(tp.doluluk).toBeCloseTo(0.5, 6);
    expect(tp.etiket).toBe('rahat');
  });
});

describe('#1267 KK5: "Planın hazır" çubukları ve "hesaplanıyor" metni', () => {
  const her = (ac: string, kapa: string): Periyot[] => [0, 1, 2, 3, 4, 5, 6].map((g) => ({ gun: g, ac, kapaGun: g, kapa }));
  const g1 = gun('g1', 1);
  const duraklar = [durak('d1', 'g1', 'merkez', 'a', 30), durak('d2', 'g1', 'golcuk', 'b', 60), durak('d3', 'g1', 'abant', 'c', 60)];
  const ortak = { seyahat, gunler: [g1], duraklar, mekanlar, yuruyus: gercek, an, gunUclari: new Map([[g1.id, uclar]]) };

  it('ekrandaki çubuk Plan kartıyla aynı (açılış saatli); sunucuya giden davetiye saatsiz', () => {
    // Merkez 09:50'de açılıyor: Plan kartı ~45 dk bekler; saatsiz davetiye beklemez.
    const plan = gunKartSureleri({ ...ortak, saatler: { 'p-merkez': { periyotlar: her('09:50', '18:00') } } }).canli;
    const davetiye = gunKartSureleri(ortak).plan;
    const r = planHazirCubuklari({ gunler: [g1], ekran: plan, davetiye, toplamDurak: () => 3 });
    expect(r.cubuklar[0].saat).toBe(gunKartiOzeti(g1, plan.get('g1')).saat);
    expect(r.davetiye[0].saat).toBe(gunKartiOzeti(g1, davetiye.get('g1')).saat);
    expect(r.cubuklar[0].saat).not.toBe(r.davetiye[0].saat);
  });

  it('gün detayı: "09:00 – hesaplanıyor…" (boşluklu tire)', () => {
    expect(t('plan.saatAraligiHesaplaniyor', { bas: '09:00' })).toBe('09:00 – hesaplanıyor…');
  });
});
