import { describe, expect, it, jest } from '@jest/globals';

import { kestirimTaksiSn, kestirimYuruyusSn } from '@/schedule/tempo';

import { geziGunCizgileri, geziGunOzeti } from '../gezi';
import { GEZI_GUNLERI_GOMME } from '../gommeler';
import { gunTamMi, rotaHaritasi, type GeziRotaBacagi } from '../geziRota';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// #311: bacak modu içerikten (`gelis`). gezi-rota (Deno) modülü saf; tipi burada yazılıp çalışma anında yüklenir.
type Modul = {
  geziBacakModu: (gelis: string | null | undefined, yuruyusSn: number | null) => 'WALK' | 'DRIVE';
  gelisleCelisir: (gelis: string | null | undefined, mod: string) => boolean;
  TAKSI_ESIGI_SN: number;
};
const sunucu = jest.requireActual<Modul>('../../../../supabase/functions/_shared/geziRotaCiftleri');

// Kasaba arası günü: A → B yürüyüş (yakın), B → C araç (uzak), C → D yürüyüş (yakın), D → E gelis yok (uzak; 40 dk kuralı).
const A = { id: 'A', lat: 38.64, lng: 34.83, sure_dk: 60 };
const B = { id: 'B', lat: 38.645, lng: 34.83, sure_dk: 45, gelis: 'yuru' as const };
const C = { id: 'C', lat: 38.72, lng: 34.95, sure_dk: 90, gelis: 'arac' as const };
const D = { id: 'D', lat: 38.722, lng: 34.95, sure_dk: 30 };
const kus = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => [
  { lat: a.lat, lng: a.lng },
  { lat: b.lat, lng: b.lng },
];
const dk = (sn: number) => Math.max(1, Math.round(sn / 60));

const satir = (kimden: string, kime: string, ek: Partial<GeziRotaBacagi> = {}): GeziRotaBacagi => ({
  kimden_durak_id: kimden,
  kime_durak_id: kime,
  mod: 'WALK',
  polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
  saniye: 600,
  metre: 700,
  arac_saniye: null,
  arac_metre: null,
  arac_polyline: null,
  fetched_at: '2026-11-28T08:00:00Z',
  ...ek,
});

describe('#311 KK2 gezi-rota bacak modu (sunucu)', () => {
  it('gelis doluysa o; boşsa 40 dk eşiği', () => {
    expect(sunucu.TAKSI_ESIGI_SN).toBe(40 * 60);
    expect(sunucu.geziBacakModu('arac', 300)).toBe('DRIVE');
    expect(sunucu.geziBacakModu('yuru', 5000)).toBe('WALK');
    expect(sunucu.geziBacakModu(null, 2400)).toBe('WALK');
    expect(sunucu.geziBacakModu(undefined, 2401)).toBe('DRIVE');
    expect(sunucu.geziBacakModu(null, null)).toBe('WALK');
  });
  it('önbellek satırı gelis ile çelişirse yeniden hesaplanır', () => {
    expect(sunucu.gelisleCelisir('arac', 'WALK')).toBe(true);
    expect(sunucu.gelisleCelisir('yuru', 'DRIVE')).toBe(true);
    expect(sunucu.gelisleCelisir('arac', 'DRIVE')).toBe(false);
    expect(sunucu.gelisleCelisir(null, 'DRIVE')).toBe(false);
    expect(sunucu.gelisleCelisir(undefined, 'WALK')).toBe(false);
  });
});

describe('#311 KK5 yürüyüş ve araç karışık gün', () => {
  it('rota geldi: yürüyüş bacakları yürüyüş yolu, araç bacağı araç süresi ve araç çizgisi', () => {
    const rotalar = rotaHaritasi([
      satir('A', 'B'),
      satir('B', 'C', { mod: 'DRIVE', saniye: 9000, metre: 14000, arac_saniye: 1200, arac_metre: 16000 }),
      satir('C', 'D', { saniye: 240, metre: 300 }),
    ]);
    const o = geziGunOzeti([A, B, C, D], rotalar);
    expect(o.bacakMod).toEqual(['WALK', 'DRIVE', 'WALK']);
    expect(o.bacakDk).toEqual([10, 20, 4]);
    expect(o.yuruyusM).toBe(700 + 300);
    expect(o.toplamDk).toBe(60 + 45 + 90 + 30 + 10 + 20 + 4);
    expect(o.kestirim).toBe(false);

    const [ab, bc, cd] = geziGunCizgileri([A, B, C, D], 0, rotalar);
    expect(ab.kesik).toBeFalsy();
    expect(ab.arac).toBeFalsy();
    // Satır var, araç yolu yok: araba çizgisi (4,5 dp kesik kuş uçuşu).
    expect(bc).toEqual(expect.objectContaining({ id: 'gc:B>C', kesik: true, arac: true, noktalar: kus(B, C) }));
    expect(bc.ince).toBeFalsy();
    expect(cd.kesik).toBeFalsy();
  });

  it('gelis önbellekteki eski moddan önce gelir: "yuru" DRIVE satırında yürüyüş, "arac" WALK satırında araç', () => {
    const rotalar = rotaHaritasi([
      satir('A', 'B', { mod: 'DRIVE', saniye: 3000, arac_saniye: 500 }),
      satir('B', 'C', { saniye: 9000, metre: 14000 }),
    ]);
    const o = geziGunOzeti([A, B, C], rotalar);
    expect(o.bacakMod).toEqual(['WALK', 'DRIVE']);
    expect(o.bacakDk).toEqual([50, dk(kestirimTaksiSn(B, C))]);
    expect(o.yuruyusM).toBe(700);
    const [ab, bc] = geziGunCizgileri([A, B, C], 0, rotalar);
    expect(ab.arac).toBeFalsy();
    expect(bc).toEqual(expect.objectContaining({ kesik: true, arac: true }));
  });

  it('gelis boşsa bugünkü kural değişmez (satır DRIVE ve araç süresi varsa araç)', () => {
    const E = { id: 'E', lat: 38.9, lng: 35.2, sure_dk: 45 };
    const o = geziGunOzeti([D, E], rotaHaritasi([satir('D', 'E', { mod: 'DRIVE', saniye: 9000, arac_saniye: 1500 })]));
    expect(o.bacakMod).toEqual(['DRIVE']);
    expect(o.bacakDk).toEqual([25]);
  });
});

describe('#311 KK3 rota yok', () => {
  it('araç bacağı yürüyüş tahminine düşmez: süre araç kestirimiyle, çizgi kesik düz araç çizgisi', () => {
    const o = geziGunOzeti([A, B, C, D]);
    expect(o.bacakMod).toEqual(['WALK', 'DRIVE', 'WALK']);
    expect(o.bacakDk[1]).toBe(dk(kestirimTaksiSn(B, C)));
    expect(o.bacakDk[1]).toBeLessThan(dk(kestirimYuruyusSn(B, C)));
    expect(o.bacakDk[0]).toBe(dk(kestirimYuruyusSn(A, B)));
    expect(o.kestirim).toBe(true);
    // Araç bacağının mesafesi yürüyüşe eklenmez.
    expect(o.yuruyusM).toBeLessThan(2000);

    const [ab, bc, cd] = geziGunCizgileri([A, B, C, D], 0);
    expect(ab).toEqual(expect.objectContaining({ kesik: true, ince: true }));
    expect(ab.arac).toBeFalsy();
    // #907 KK3: rotası gelmemiş araç bacağı her ekranda tek kuralla 3 dp kesik kuş uçuşu (docs/05 §3); araç bayrağı kalır.
    expect(bc).toEqual(expect.objectContaining({ id: 'gc:B>C', kesik: true, arac: true, ince: true, noktalar: kus(B, C) }));
    expect(cd).toEqual(expect.objectContaining({ kesik: true, ince: true }));
  });

  it('araç yolu alınamamış DRIVE satırı (yalnız yürüyüş yolu var): araç bacağı yine araç kestirimiyle', () => {
    const o = geziGunOzeti([B, C], rotaHaritasi([satir('B', 'C', { mod: 'DRIVE', saniye: 9000, metre: 14000 })]));
    expect(o.bacakMod).toEqual(['DRIVE']);
    expect(o.bacakDk).toEqual([dk(kestirimTaksiSn(B, C))]);
    expect(o.yuruyusM).toBe(0);
    expect(o.kestirim).toBe(true);
  });

  it('günün ilk durağındaki gelis yok sayılır (bacak yok)', () => {
    expect(geziGunOzeti([C, D]).bacakMod).toEqual(['WALK']);
  });
});

describe('#311 önbellek tamlığı (istemci)', () => {
  it('satırın modu gelis ile çelişirse gün tam sayılmaz (gezi-rota yeniden hesaplar)', () => {
    const simdi = Date.parse('2026-11-29T00:00:00Z');
    const d = [A, B, C];
    expect(gunTamMi(d, [satir('A', 'B'), satir('B', 'C', { mod: 'DRIVE' })], simdi)).toBe(true);
    expect(gunTamMi(d, [satir('A', 'B'), satir('B', 'C')], simdi)).toBe(false);
    expect(gunTamMi(d, [satir('A', 'B', { mod: 'DRIVE' }), satir('B', 'C', { mod: 'DRIVE' })], simdi)).toBe(false);
  });
});

describe('#311 A1 sütun yok (migration uygulanmadan giden JS)', () => {
  it('gömme `gelis`i adıyla istemez (PostgREST 42703 olmaz); duraklar `*` ile', () => {
    expect(GEZI_GUNLERI_GOMME).toContain('gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey(*)');
    expect(GEZI_GUNLERI_GOMME).not.toMatch(/gelis/);
  });
  it('durakta gelis alanı hiç yoksa bugünkü davranış: satırın modu (40 dk kuralı), rota yoksa yürüyüş tahmini', () => {
    const yalin = [A, B, C, D].map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, sure_dk: x.sure_dk }));
    const rotalar = rotaHaritasi([
      satir('A', 'B', { mod: 'DRIVE', saniye: 3000, arac_saniye: 500 }),
      satir('B', 'C', { saniye: 9000, metre: 14000 }),
    ]);
    const o = geziGunOzeti(yalin, rotalar);
    expect(o.bacakMod).toEqual(['DRIVE', 'WALK', 'WALK']);
    expect(o.bacakDk.slice(0, 2)).toEqual([dk(500), 150]);
    expect(o.bacakDk[2]).toBe(dk(kestirimYuruyusSn(C, D)));
    const [ab, bc, cd] = geziGunCizgileri(yalin, 0, rotalar);
    expect(ab).toEqual(expect.objectContaining({ kesik: true, arac: true }));
    expect(bc.arac).toBeFalsy();
    expect(cd).toEqual(expect.objectContaining({ kesik: true, ince: true }));
    expect(gunTamMi(yalin, rotalar.size ? [...rotalar.values()] : [], Date.parse('2026-11-29T00:00:00Z'))).toBe(false);
    expect(gunTamMi(yalin.slice(0, 3), [...rotalar.values()], Date.parse('2026-11-29T00:00:00Z'))).toBe(true);
    expect(sunucu.geziBacakModu(undefined, 3000)).toBe('DRIVE');
    expect(sunucu.geziBacakModu(undefined, 600)).toBe('WALK');
  });
});
