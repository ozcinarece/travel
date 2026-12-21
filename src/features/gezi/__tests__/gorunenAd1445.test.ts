// #1445 KK2: boş ya da yalnız boşluk olan içerik adı her yerde aynı kurala bağlı: içerik adı → Google adı → "…".
// Harita etiketi (haritaVerisi), gün hapı (gunHapi) ve kural yardımcısının kendisi sınanır; panel panelBaslik1437'de,
// Plan listesi ekran düzeyinde planAdlari1445'te.
import { describe, expect, it, jest } from '@jest/globals';

import type { HafifYer } from '@/features/yerler/api';
import { gunHapiVerisi } from '@/features/program/gunHapi';
import { programPinleri } from '@/features/program/haritaVerisi';

import { doluAd, gorunenAd } from '../gorunenAd';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

const hafif = (place_id: string, ad: string) => ({ place_id, ad, puan: null, puan_sayisi: null }) as unknown as HafifYer;
const BOSLAR: (string | null | undefined)[] = [undefined, null, '', '   ', '\n\t '];

describe('#1445 gorunenAd: tek kural', () => {
  it('dolu içerik adı önce (kırpılmış)', () => {
    expect(gorunenAd('  Bizim Ad ', 'Google Adı')).toBe('Bizim Ad');
  });
  it.each(BOSLAR)('boş içerik adı (%j) Google adına düşer', (bos) => {
    expect(gorunenAd(bos, 'Google Adı')).toBe('Google Adı');
  });
  it('ikisi de boşsa yedek; yedek verilmezse "…"', () => {
    expect(gorunenAd('  ', '')).toBe('…');
    expect(gorunenAd(null, '  ', '')).toBe('');
  });
  it('doluAd boşluğu null sayar', () => {
    expect(BOSLAR.map(doluAd)).toEqual(BOSLAR.map(() => null));
    expect(doluAd(' a ')).toBe('a');
  });
});

describe('#1445 KK2: harita etiketi ve gün hapı aynı kuralla', () => {
  const mekanlar = [{ id: 'm1', place_id: 'p1', lat: 40.73, lng: 31.6, primary_type: null }] as never;
  const duraklar = [{ id: 'd1', day_id: 'g1', place_ref: 'm1' }] as never;
  const gunler = [
    { id: 'g1', index: 1, date: null },
    { id: 'g2', index: 2, date: null },
  ] as never;
  const tempolar = new Map([['g1', { sira: ['m1'] }]]) as never;
  const adlar = { p1: hafif('p1', 'Google Adı') };

  it.each(BOSLAR)('pin etiketi: boş içerik adı (%j) → Google adı; Google adı da yoksa "…"', (bos) => {
    const pin = (a: Record<string, HafifYer>) =>
      programPinleri({ gunUclari: new Map(), mekanlar, duraklar, gunler, tempolar, adlar: a, icerikAdi: () => bos ?? null, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null })[0].ad;
    expect(pin(adlar)).toBe('Google Adı');
    expect(pin({})).toBe('…');
  });

  it.each(BOSLAR)('gün hapı: boş içerik adı (%j) → Google adı', (bos) => {
    const hap = gunHapiVerisi({
      mekanId: 'm1',
      durak: { id: 'd1', day_id: 'g2', place_ref: 'm1' } as never,
      konum: { lat: 40.73, lng: 31.6 },
      gunler,
      seciliGunId: 'g1',
      hafif: adlar.p1,
      icerikAdi: bos,
      dugme: 'Güne git',
    });
    expect(hap?.metin).toMatch(/ · Google Adı$/);
  });
});
