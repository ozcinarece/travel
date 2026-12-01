// #907 KK5: harita çekirdeğine geçişte gerileme yok — ekranların harita verisi (pin + çizgi) altın örnekle karşılaştırılır.
// Örnek ilk kez #907'den ÖNCEKİ kodla üretildi; çekirdeğe geçişte yalnız bilerek değişen alanlar (KK3 tek çizgi kuralı) güncellendi.
// Native ekran görüntüsü bu ortamda alınamadığı için "öncesi/sonrası" kanıtı veri düzeyindedir.
import { describe, expect, it, jest } from '@jest/globals';

import type { GunUcNoktalari } from '@/features/konaklama/plan';
import type { GeziRotaBacagi } from '@/features/icerik/geziRota';
import type { Durak, GeziDetay, Gun, Mekan } from '@/lib/tipler';
import type { TempoSonucu } from '@/schedule/tempo';

import { ustHaritaVerisi } from '@/features/gezi/ustHarita';
import { geziGunCizgileri, hazirGeziPinleri } from '@/features/icerik/gezi';
import { genelHaritaVerisi, gunHaritasiCizgileri } from '@/features/plan/genelBakis';
import { programCizgileri, programPinleri } from '@/features/program/haritaVerisi';
import type { MatrisNoktasi, RotaHaritasi } from '@/features/program/sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

// Google örnek polyline'ı (3 nokta) — yürüme ve araba yolu olarak kullanılır.
const POLY = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

const gun = (id: string, index: number) => ({ id, index, trip_id: 't', date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as Gun;
const mekan = (id: string, lat: number | null, lng = 30.5) => ({ id, place_id: `p${id}`, lat, lng: lat === null ? null : lng, primary_type: 'museum' }) as unknown as Mekan;
const durak = (id: string, day: string, mekanId: string, order: string, tamam = false) =>
  ({ id, day_id: day, place_ref: mekanId, order_key: order, skipped: false, completed_at: tamam ? '2026-11-25T08:00:00Z' : null }) as unknown as Durak;

const gunler = [gun('g1', 1), gun('g2', 2)];
const mekanlar = [mekan('a', 39.7), mekan('b', 39.71, 30.52), mekan('c', null), mekan('d', 39.9), mekan('e', 39.72, 30.53)];
const duraklar = [durak('1', 'g1', 'a', 'a'), durak('2', 'g1', 'b', 'b', true), durak('3', 'g1', 'c', 'c'), durak('5', 'g1', 'e', 'd'), durak('4', 'g2', 'd', 'a')];
const tempolar = new Map<string, TempoSonucu>([
  ['g1', { sira: ['a', 'b', 'c', 'e'] } as unknown as TempoSonucu],
  ['g2', { sira: ['d'] } as unknown as TempoSonucu],
]);
const otel = { key: 'stay:o1', lat: 39.705, lng: 30.505 };
const gunUclari = new Map<string, GunUcNoktalari>([
  ['g1', { baslangic: otel, bitis: otel } as unknown as GunUcNoktalari],
  ['g2', { baslangic: otel, bitis: null } as unknown as GunUcNoktalari],
]);
const N = (key: string, lat: number, lng: number): MatrisNoktasi => ({ key, lat, lng });
const seciliNoktalar = [N('stay:o1', 39.705, 30.505), N('pa', 39.7, 30.5), N('pb', 39.71, 30.52), N('pe', 39.72, 30.53), N('stay:o1', 39.705, 30.505)];
const rotalar: RotaHaritasi = {
  'stay:o1>pa': { from_key: 'stay:o1', to_key: 'pa', seconds: 600, meters: 700, mode: 'WALK', polyline: POLY, drive_seconds: null, drive_meters: null, drive_polyline: null },
  'pa>pb': { from_key: 'pa', to_key: 'pb', seconds: 3000, meters: 3600, mode: 'DRIVE', polyline: POLY, drive_seconds: 500, drive_meters: 4000, drive_polyline: POLY },
  'pb>pe': { from_key: 'pb', to_key: 'pe', seconds: 2900, meters: 3500, mode: 'DRIVE', polyline: POLY, drive_seconds: 480, drive_meters: 3800, drive_polyline: null },
};
const bacak = () => ({ yuruyusSn: 600, taksiSn: null, kestirim: true });

describe('#907 KK5 altın örnek: ekranların harita verisi', () => {
  it('Plan günü / tam ekran (programPinleri, programCizgileri, gün detayı çizgileri)', () => {
    const pinler = programPinleri({
      gunUclari,
      mekanlar,
      duraklar,
      gunler,
      tempolar,
      adlar: { pa: { ad: 'Abant', puan: 4.6, puan_sayisi: 120 } } as never,
      seciliGunId: 'g1',
      seciliMekanId: null,
      siradakiMekanId: 'b',
      tamamlananMekanIds: new Set(['a']),
      konum: { lat: 39.701, lng: 30.501 },
    });
    const cizgiler = programCizgileri({ gunler, tempolar, seciliGunId: 'g1', seciliNoktalar, rotalar, bacak, gecilenBacak: 1 });
    expect({ pinler, cizgiler, gunDetayi: gunHaritasiCizgileri(cizgiler) }).toMatchSnapshot();
  });

  it('Plan genel bakış (genelHaritaVerisi)', () => {
    expect(genelHaritaVerisi({ gunler, duraklar, mekanlar })).toMatchSnapshot();
  });

  it('Gezi sayfası üst haritası (ustHaritaVerisi: plan, gezi, boş)', () => {
    const ortak = { gunler, duraklar, mekanlar, bugunGunId: 'g1', konum: { lat: 39.75, lng: 30.5 }, otel: { lat: 39.76, lng: 30.51 }, oneriler: [{ id: 'x', konum: { lat: 39.7, lng: 30.4 } }] };
    const bugunCizgileri = programCizgileri({ gunler, tempolar, seciliGunId: 'g1', seciliNoktalar, rotalar, bacak, gecilenBacak: 0 });
    expect({
      plan: ustHaritaVerisi({ ...ortak, hal: 'plan', bugunCizgileri: [] }),
      gezi: ustHaritaVerisi({ ...ortak, hal: 'gezi', bugunCizgileri }),
      bos: ustHaritaVerisi({ ...ortak, hal: 'bos', bugunCizgileri: [] }),
    }).toMatchSnapshot();
  });

  it('Hazır gezi (hazirGeziPinleri, geziGunCizgileri)', () => {
    const d = (id: string, lat: number, lng: number, gelis: 'yuru' | 'arac' | null = null) => ({ id, ad: `Durak ${id}`, lat, lng, gelis, sure_dk: 30 });
    const gezi = { gezi_gunleri: [
      { id: 'G1', sira: 1, gezi_duraklari: [d('x1', 39.7, 30.5), d('x2', 39.71, 30.52), d('x3', 39.72, 30.53, 'arac'), d('x4', 39.73, 30.54)] },
      { id: 'G2', sira: 2, gezi_duraklari: [d('y1', 39.8, 30.6)] },
    ] } as unknown as GeziDetay;
    const bacakSatiri = (k: string, z: string, r: Partial<GeziRotaBacagi>): [string, GeziRotaBacagi] => [`${k}>${z}`, { kimden_durak_id: k, kime_durak_id: z, mod: 'WALK', polyline: POLY, saniye: 600, metre: 700, arac_saniye: null, arac_metre: null, arac_polyline: null, fetched_at: '2026-11-30T00:00:00Z', ...r } as GeziRotaBacagi];
    const geziRotalari = new Map([
      bacakSatiri('x1', 'x2', {}),
      bacakSatiri('x2', 'x3', { mod: 'DRIVE', arac_saniye: 400, arac_metre: 3000, arac_polyline: POLY }),
    ]);
    const g = gezi.gezi_gunleri[0];
    expect({ pinler: hazirGeziPinleri(gezi, 0), cizgiler: geziGunCizgileri(g.gezi_duraklari, g.sira, geziRotalari) }).toMatchSnapshot();
  });
});
