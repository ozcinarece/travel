// #1348 KK1: route-legs bağlantısı — yeni bacakta yürüyüşle aynı anda alınan araba yolu (`arac`) satıra geçer
// (`yeniBacakYolu` → `yeniYuruyusSatiri`); Google'a ikinci araba isteği gitmez. Google çağrısı sahte `iste` ile sayılır.
// KK2 (Maliyet-Güvenlik notu 1): cevapta drive_* dolu gelen ama aracı araba seçilmemiş (mode WALK, elle seçim yok) bacak
// istemcide araba önerisine ya da araba moduna dönmez. Değerler uydurmadır.
import { describe, expect, it, jest } from '@jest/globals';

import type { Gun } from '@/lib/tipler';
import { bacakModu, type BacakKaynagi, type TempoSonucu } from '@/schedule/tempo';

import { seciciSecenekleri } from '../bacakSecimi';
import { programCizgileri } from '../haritaVerisi';
import { bacakKaynagi, type MatrisNoktasi, type RotaBacagi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

type Parca = { seconds: number; meters: number; polyline: string };
type Mod = 'WALK' | 'DRIVE';
type Satir = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: Mod;
  polyline: string;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
};
type YeniBacakYolu = (o: {
  from_key: string;
  to_key: string;
  iste: (mod: Mod) => Promise<Parca | null>;
  arabaHemen: boolean;
  aracGerekli: (yuruyusSn: number) => boolean;
  arabaSayildi: () => Promise<boolean>;
}) => Promise<{ satir: Satir } | { satir: null; arac: Parca | null | undefined }>;
type Modul = { TAKSI_ESIGI_SN: number; yeniBacakYolu: YeniBacakYolu };
// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
const { TAKSI_ESIGI_SN, yeniBacakYolu } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

const YURUYUS_30DK: Parca = { seconds: 30 * 60, meters: 2400, polyline: 'yuruyus' };
const YURUYUS_50DK: Parca = { seconds: 50 * 60, meters: 4100, polyline: 'yuruyus-uzun' };
const ARABA: Parca = { seconds: 9 * 60, meters: 3100, polyline: 'araba' };

/** Sahte Google: her moda verilen cevap; istekler `istekler`de sayılır. */
function sahteGoogle(cevap: Partial<Record<Mod, Parca | null>>) {
  const istekler: Mod[] = [];
  const iste = async (mod: Mod) => {
    istekler.push(mod);
    return cevap[mod] ?? null;
  };
  return { iste, istekler };
}

describe('#1348 KK1 route-legs: paralel araba yolu satıra geçer, ikinci araba isteği yok', () => {
  it('yürüyüş ≤ 40 dk + paralel araba yanıtı → drive_* dolu, mode WALK; Google\'a tek WALK + tek DRIVE', async () => {
    expect(YURUYUS_30DK.seconds).toBeLessThanOrEqual(TAKSI_ESIGI_SN);
    const g = sahteGoogle({ WALK: YURUYUS_30DK, DRIVE: ARABA });
    const arabaSayildi = jest.fn(async () => true);
    // Araba yolu istendi (seçici açık, `arac: true`): aracGerekli her süre için doğru — yine de ikinci istek gitmemeli.
    const y = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: g.iste, arabaHemen: true, aracGerekli: () => true, arabaSayildi });
    expect(y.satir).toEqual({
      from_key: 'a',
      to_key: 'b',
      seconds: 1800,
      meters: 2400,
      mode: 'WALK',
      polyline: 'yuruyus',
      drive_seconds: 540,
      drive_meters: 3100,
      drive_polyline: 'araba',
    });
    expect(g.istekler.filter((m) => m === 'DRIVE')).toHaveLength(1);
    expect(g.istekler.filter((m) => m === 'WALK')).toHaveLength(1);
    expect(arabaSayildi).not.toHaveBeenCalled();
  });

  it('paralel araba isteği yol döndürmediyse (null) yürüyüş 40 dk üstü olsa da yeniden sorulmaz', async () => {
    const g = sahteGoogle({ WALK: YURUYUS_50DK, DRIVE: null });
    const arabaSayildi = jest.fn(async () => true);
    const y = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: g.iste, arabaHemen: true, aracGerekli: (sn) => sn > TAKSI_ESIGI_SN, arabaSayildi });
    expect(y.satir).toMatchObject({ mode: 'DRIVE', drive_seconds: null, drive_polyline: null });
    expect(g.istekler).toEqual(['WALK', 'DRIVE']);
    expect(arabaSayildi).not.toHaveBeenCalled();
  });

  it('araba aynı anda istenmedi, yürüyüş ≤ 40 dk ve araba gerekmiyor → yalnız WALK, drive_* boş', async () => {
    const g = sahteGoogle({ WALK: YURUYUS_30DK, DRIVE: ARABA });
    const y = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: g.iste, arabaHemen: false, aracGerekli: (sn) => sn > TAKSI_ESIGI_SN, arabaSayildi: async () => true });
    expect(g.istekler).toEqual(['WALK']);
    expect(y.satir).toMatchObject({ mode: 'WALK', drive_seconds: null, drive_meters: null, drive_polyline: null });
  });

  it('araba aynı anda istenmedi, yürüyüş 40 dk üstü → araba yolu sonra bir kez (sayıldıysa); sınır doluysa hiç', async () => {
    const sigdi = sahteGoogle({ WALK: YURUYUS_50DK, DRIVE: ARABA });
    const y = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: sigdi.iste, arabaHemen: false, aracGerekli: (sn) => sn > TAKSI_ESIGI_SN, arabaSayildi: async () => true });
    expect(sigdi.istekler).toEqual(['WALK', 'DRIVE']);
    expect(y.satir).toMatchObject({ mode: 'DRIVE', drive_seconds: 540, drive_polyline: 'araba' });

    const dolu = sahteGoogle({ WALK: YURUYUS_50DK, DRIVE: ARABA });
    const z = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: dolu.iste, arabaHemen: false, aracGerekli: (sn) => sn > TAKSI_ESIGI_SN, arabaSayildi: async () => false });
    expect(dolu.istekler).toEqual(['WALK']);
    expect(z.satir).toMatchObject({ mode: 'DRIVE', drive_polyline: null });
  });

  it('yürüyüş yolu yoksa satır yok; aynı anda gelen araba yolu "rota yok" akışına geçer, yeniden istenmez', async () => {
    const g = sahteGoogle({ WALK: null, DRIVE: ARABA });
    const y = await yeniBacakYolu({ from_key: 'a', to_key: 'b', iste: g.iste, arabaHemen: true, aracGerekli: () => true, arabaSayildi: async () => true });
    expect(y).toEqual({ satir: null, arac: ARABA });
    expect(g.istekler).toEqual(['WALK', 'DRIVE']);
  });
});

describe('#1348 KK2 istemci: drive_* dolu ama araba seçilmemiş bacak yürüme kalır', () => {
  const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
  const B: MatrisNoktasi = { key: 'B', lat: 40.75, lng: 31.62 };
  const ara = { lat: 40.74, lng: 31.605 };
  const ara2 = { lat: 40.735, lng: 31.618 };
  // route-legs cevabı: yürüyüş 30 dk (mode WALK) + paralel araba yolu (drive_* dolu, #1330 KK1).
  const rota: RotaBacagi = {
    from_key: 'A',
    to_key: 'B',
    seconds: 1800,
    meters: 2400,
    mode: 'WALK',
    polyline: kodla([A, ara, B]),
    drive_seconds: 540,
    drive_meters: 3100,
    drive_polyline: kodla([A, ara2, B]),
  };
  const rotalar = { 'A>B': rota };
  const iceriyor = (noktalar: { lat: number; lng: number }[], n: { lat: number; lng: number }) =>
    noktalar.some((x) => Math.abs(x.lat - n.lat) < 1e-5 && Math.abs(x.lng - n.lng) < 1e-5);

  it('bacak kaynağı ve gün programı: elle seçim yok, mod yürüyüş (süre yürüyüşün)', () => {
    const c = bacakKaynagi(() => ({ sn: 1800, m: 2400 }), rotalar, new Map())('A', 'B');
    expect(c).toMatchObject({ sn: 1800, secim: null, taksi: { sn: 540, m: 3100 } });
    // useProgramVerisi / programHesapla ile aynı dönüşüm.
    const m = bacakModu(A, B, { yuruyusSn: c!.sn, taksiSn: c!.taksi?.sn ?? null, kestirim: false, secim: c!.secim ?? null });
    expect(m).toEqual({ mod: 'yuruyus', sn: 1800, kestirim: false });
  });

  it('seçici: yürüme seçili, araba seçili değil (araba yalnız süre olarak görünür)', () => {
    const s = seciciSecenekleri({ yurumeSn: 1800, arabaSn: rota.drive_seconds, arabaKestirimSn: 600, arabaYukleniyor: false, etkin: 'yuruyus' });
    expect(s.find((x) => x.mod === 'yurume')?.secili).toBe(true);
    expect(s.find((x) => x.mod === 'araba')?.secili).toBe(false);
  });

  it('harita: çizgi yürüme yolunu izler, araba stili ve araba yolu yok; hap yürüme süresi', () => {
    const gun = { id: 'g1', index: 1 } as unknown as Gun;
    const tempolar = new Map<string, TempoSonucu>([['g1', { sira: ['a', 'b'] } as unknown as TempoSonucu]]);
    const bacak: BacakKaynagi = () => ({ yuruyusSn: 1800, taksiSn: 540, kestirim: false, secim: null });
    const [c] = programCizgileri({ gunler: [gun], tempolar, seciliGunId: 'g1', seciliNoktalar: [A, B], rotalar, bacak, gecilenBacak: 0 });
    expect(c.arac).toBe(false);
    expect(c.kesik).toBeFalsy();
    expect(iceriyor(c.noktalar, ara)).toBe(true);
    expect(iceriyor(c.noktalar, ara2)).toBe(false);
    expect(c).toMatchObject({ etiket: '30 dk', etiketIkon: 'yuru' });
  });
});

/** Google kodlu polyline (hassasiyet 1e-5). */
function kodla(noktalar: { lat: number; lng: number }[]): string {
  let s = '';
  let lat = 0;
  let lng = 0;
  const sayi = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let c = '';
    while (n >= 0x20) {
      c += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return c + String.fromCharCode(n + 63);
  };
  for (const p of noktalar) {
    const la = Math.round(p.lat * 1e5);
    const ln = Math.round(p.lng * 1e5);
    s += sayi(la - lat) + sayi(ln - lng);
    lat = la;
    lng = ln;
  }
  return s;
}
