// #709 (#706 ve #707 takibi): hazır gezide tahmini bacak "~" ile (KK1), gezi-rota durak sütunları açık listeyle (KK2), `gelis:
// "arac"` bacağında yürüyüş yolu çıkmasa da araç rotası (KK3). gezi-rota (Deno) modülü saf; tipi burada yazılıp yüklenir.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { GeziPlani } from '@/components/icerik/GeziPlani';
import { t } from '@/i18n';
import type { GeziDetay, GeziDuragi } from '@/lib/tipler';
import { kestirimTaksiSn, kestirimYuruyusSn } from '@/schedule/tempo';

import { geziGunOzeti } from '../gezi';
import { GEZI_DURAK_SUTUNLARI, GEZI_GUNLERI_GOMME } from '../gommeler';
import { geziRotaAnahtari, type GeziRotaBacagi, type GeziRotalari } from '../geziRota';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
let mockRotalar: GeziRotalari = new Map();
jest.mock('@/features/icerik/geziRota', () => ({
  ...jest.requireActual<object>('@/features/icerik/geziRota'),
  useGeziRotasi: () => ({ rotalar: mockRotalar }),
}));
jest.mock('@/components/ui/Foto', () => ({ Foto: () => null }));

type Yol = { seconds: number; meters: number; polyline: string };
type Modul = {
  GEZI_ROTA_DURAK_SUTUNLARI: string;
  rotaSatiriAlanlari: (mod: 'WALK' | 'DRIVE', yuruyus: Yol | null | undefined, arac: Yol | null | undefined) => Record<string, unknown> | null;
  geziBacakModu: (gelis: string | null | undefined, yuruyusSn: number | null) => 'WALK' | 'DRIVE';
};
const sunucu = jest.requireActual<Modul>('../../../../supabase/functions/_shared/geziRotaCiftleri');

const A = { id: 'A', lat: 38.64, lng: 34.83, sure_dk: 60 };
const B = { id: 'B', lat: 38.645, lng: 34.83, sure_dk: 45, gelis: 'yuru' as const };
const C = { id: 'C', lat: 38.72, lng: 34.95, sure_dk: 90, gelis: 'arac' as const };
const dk = (sn: number) => Math.max(1, Math.round(sn / 60));
const satir = (kimden: string, kime: string, ek: Partial<GeziRotaBacagi> = {}): GeziRotaBacagi => ({
  kimden_durak_id: kimden,
  kime_durak_id: kime,
  mod: 'WALK',
  polyline: '_p~iF~ps|U',
  saniye: 600,
  metre: 700,
  arac_saniye: null,
  arac_metre: null,
  arac_polyline: null,
  fetched_at: '2026-11-28T08:00:00Z',
  ...ek,
});

describe('#709 KK1 tahmini bacak "~" ile', () => {
  it('özet bacak bacak kestirimi söyler; konumsuz bacakta yok', () => {
    expect(geziGunOzeti([A, B, C]).bacakKestirim).toEqual([true, true]);
    const r = new Map([['A>B', satir('A', 'B')]]);
    expect(geziGunOzeti([A, B, C], r).bacakKestirim).toEqual([false, true]);
    const konumsuz = { ...B, lat: null, lng: null };
    expect(geziGunOzeti([A, konumsuz]).bacakKestirim).toEqual([false]);
  });

  const durak = (d: { id: string; lat: number; lng: number; sure_dk: number; gelis?: 'yuru' | 'arac' }, sira: number): GeziDuragi => ({
    gezi_gun_id: 'g1',
    sira,
    place_id: null,
    ad: d.id,
    kategori: 'muze',
    ...d,
  });
  const gezi = { id: 'z', gezi_gunleri: [{ id: 'g1', gezi_id: 'z', sira: 1, baslik: null, gezi_duraklari: [durak(A, 1), durak(B, 2), durak(C, 3)] }] } as unknown as GeziDetay;
  const ciz = () => render(<GeziPlani gezi={gezi} canli={undefined} listede={() => false} mesgulId={null} onDurakEkle={() => {}} />);

  it('rota yokken satır "~N dk yürüyüş" / "~N dk araçla" (Program\'daki gibi)', () => {
    mockRotalar = new Map();
    const e = ciz();
    expect(e.getByText(t('gezi.yuruyus', { n: `~${dk(kestirimYuruyusSn(A, B))}` }))).toBeTruthy();
    expect(e.getByText(t('gezi.arac', { n: `~${dk(kestirimTaksiSn(B, C))}` }))).toBeTruthy();
  });

  it('#725 KK2: tahmini bacak ekran okuyucuda "yaklaşık N dakika yürüyüş" ("~" okunmaz), görünen metin aynı', () => {
    mockRotalar = new Map();
    const e = ciz();
    const n = dk(kestirimYuruyusSn(A, B));
    expect(e.getByLabelText(`${t('harita.yaklasik')} ${t('harita.dakika', { n })} yürüyüş`)).toBeTruthy();
    expect(e.getByLabelText(`${t('harita.yaklasik')} ${t('harita.dakika', { n: dk(kestirimTaksiSn(B, C)) })} araçla`)).toBeTruthy();
    expect(e.getByText(t('gezi.yuruyus', { n: `~${n}` }))).toBeTruthy();
  });

  it('rota gelen bacakta "~" yok', () => {
    mockRotalar = new Map([
      ['A>B', satir('A', 'B', { saniye: 420 })],
      ['B>C', satir('B', 'C', { mod: 'DRIVE', arac_saniye: 900, arac_metre: 9000, arac_polyline: 'x' })],
    ]);
    const e = ciz();
    expect(e.getByText(t('gezi.yuruyus', { n: 7 }))).toBeTruthy();
    expect(e.getByText(t('gezi.arac', { n: 15 }))).toBeTruthy();
    expect(e.queryByText(/~/)).toBeNull();
  });
});

describe('#709 KK2 durak sütunları açık liste', () => {
  it('gezi-rota `*` değil, gelis dahil açık liste okur', () => {
    const sutunlar = sunucu.GEZI_ROTA_DURAK_SUTUNLARI.split(',').map((s) => s.trim());
    expect(sutunlar).toEqual(expect.arrayContaining(['id', 'sira', 'lat', 'lng', 'gelis']));
    expect(sutunlar).not.toContain('*');
  });
  it('#725 KK3: istemci gömmesi de `*` değil, gelis dahil açık liste (#644 sonrası sütun canlıda)', () => {
    const ic = /gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey\(([^)]*)\)/.exec(GEZI_GUNLERI_GOMME)?.[1] ?? '';
    const sutunlar = ic.split(',').map((s) => s.trim());
    expect(sutunlar).not.toContain('*');
    // Tablonun bugünkü bütün sütunları (BO gezi editörü de bu gömmeyi okur).
    expect(sutunlar).toEqual(['id', 'gezi_gun_id', 'sira', 'place_id', 'ad', 'kategori', 'sure_dk', 'lat', 'lng', 'konum_kaynagi', 'osm_id', 'google_fetched_at', 'gelis']);
    expect(GEZI_DURAK_SUTUNLARI.split(',').map((s) => s.trim())).toEqual(sutunlar);
  });
});

describe('#709 KK3 araç bacağında yürüyüş yolu yoksa da araç rotası', () => {
  const yuru = { seconds: 3000, meters: 3500, polyline: 'w' };
  const arac = { seconds: 600, meters: 8000, polyline: 'a' };
  it('gelis "arac": yürüyüş yolu yokken bacak DRIVE, satır araç yolundan yazılır', () => {
    const mod = sunucu.geziBacakModu('arac', null);
    expect(mod).toBe('DRIVE');
    expect(sunucu.rotaSatiriAlanlari(mod, null, arac)).toEqual({ mod: 'DRIVE', polyline: 'a', saniye: 600, metre: 8000, arac_saniye: 600, arac_metre: 8000, arac_polyline: 'a' });
  });
  it('ikisi de yoksa satır yok (istemci araç kestirimi); gelis boşken yürüyüş yolu yoksa WALK, satır yok', () => {
    expect(sunucu.rotaSatiriAlanlari('DRIVE', null, null)).toBeNull();
    expect(sunucu.geziBacakModu(null, null)).toBe('WALK');
    expect(sunucu.rotaSatiriAlanlari('WALK', null, arac)).toBeNull();
  });
  it('yürüyüş yolu varken bugünkü satır değişmez', () => {
    expect(sunucu.rotaSatiriAlanlari('DRIVE', yuru, arac)).toEqual({ mod: 'DRIVE', polyline: 'w', saniye: 3000, metre: 3500, arac_saniye: 600, arac_metre: 8000, arac_polyline: 'a' });
    expect(sunucu.rotaSatiriAlanlari('DRIVE', yuru, null)).toEqual(expect.objectContaining({ mod: 'DRIVE', saniye: 3000, arac_saniye: null }));
    expect(sunucu.rotaSatiriAlanlari('WALK', yuru, arac)).toEqual(expect.objectContaining({ mod: 'WALK', saniye: 3000, arac_saniye: null, arac_polyline: null }));
  });
  it('araç satırı istemcide araç süresiyle, "~"sız görünür', () => {
    const alan = sunucu.rotaSatiriAlanlari('DRIVE', null, arac)!;
    const r = new Map([['B>C', { kimden_durak_id: 'B', kime_durak_id: 'C', fetched_at: '2026-11-28T08:00:00Z', ...alan } as GeziRotaBacagi]]);
    const o = geziGunOzeti([B, C], r);
    expect(o.bacakMod).toEqual(['DRIVE']);
    expect(o.bacakDk).toEqual([10]);
    expect(o.bacakKestirim).toEqual([false]);
    expect(o.yuruyusM).toBe(0);
  });
});

describe('#709 gelis değişince rota önbelleği yeniden okunur', () => {
  it('sorgu anahtarı durağın gelis\'ini içerir', () => {
    const gun = (gelis?: 'yuru' | 'arac') => ({ id: 'g', gezi_duraklari: [{ id: 'A' }, { id: 'B', gelis }] as unknown as GeziDuragi[] });
    expect(geziRotaAnahtari(gun('arac'))).not.toEqual(geziRotaAnahtari(gun('yuru')));
    expect(geziRotaAnahtari(gun())[3]).toBe('A,B');
  });
});
