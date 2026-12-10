// #1330 KK1: route-legs'te yürüyüşle aynı anda alınan araba yolu (paralel DRIVE) yürüyüş 40 dk'nın altında dönse de walk_cache
// satırına yazılır — istek zaten sayıldı ve ücretlendi; boşa gitmez. Satır saf yardımcıda (`yeniYuruyusSatiri`); ek Google isteği
// yoktur (yardımcı yalnız elindeki iki cevabı birleştirir). Değerler uydurmadır.
import { describe, expect, it, jest } from '@jest/globals';

type Parca = { seconds: number; meters: number; polyline: string };
type Satir = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: 'WALK' | 'DRIVE';
  polyline: string;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
};
type Modul = {
  TAKSI_ESIGI_SN: number;
  yeniYuruyusSatiri: (from_key: string, to_key: string, yuruyus: Parca, arac: Parca | null | undefined) => Satir;
};
// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
const { TAKSI_ESIGI_SN, yeniYuruyusSatiri } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

const YURUYUS_30DK: Parca = { seconds: 30 * 60, meters: 2400, polyline: 'yuruyus' };
const ARABA: Parca = { seconds: 9 * 60, meters: 3100, polyline: 'araba' };

describe('#1330 KK1 paralel araba yolu boşa gitmez (route-legs yeniYuruyusSatiri)', () => {
  it('yürüyüş 30 dk + paralel araba → satırda drive_* dolu, öneri yürüyüş', () => {
    expect(YURUYUS_30DK.seconds).toBeLessThanOrEqual(TAKSI_ESIGI_SN);
    const s = yeniYuruyusSatiri('a', 'b', YURUYUS_30DK, ARABA);
    expect(s).toEqual({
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
  });

  it('araba istenmedi (undefined) ya da yolu yok (null) → drive_* boş', () => {
    for (const arac of [undefined, null]) {
      const s = yeniYuruyusSatiri('a', 'b', YURUYUS_30DK, arac);
      expect([s.drive_seconds, s.drive_meters, s.drive_polyline]).toEqual([null, null, null]);
    }
  });

  it('yürüyüş 40 dk üstü → öneri araba; paralel araba yolu yine yazılır', () => {
    const s = yeniYuruyusSatiri('a', 'b', { seconds: TAKSI_ESIGI_SN + 1, meters: 5200, polyline: 'y' }, ARABA);
    expect(s.mode).toBe('DRIVE');
    expect(s.drive_polyline).toBe('araba');
  });
});
