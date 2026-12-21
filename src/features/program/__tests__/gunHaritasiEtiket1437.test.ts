import { describe, expect, it, jest } from '@jest/globals';

import type { HafifYer } from '@/features/yerler/api';

import { gunHapiVerisi } from '../gunHapi';
import { programPinleri } from '../haritaVerisi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

// #1437: gün haritasında numaralı karenin altındaki ad, alt sayfadaki listede aynı numaralı durağın adı olmalı. Liste bizim
// içeriğimizdeki adı (il listesi, #1256 / #1273) Google adından önce yazar; pin de aynı sırayla okumalı.
const mekanlar = [
  { id: 'm1', place_id: 'p1', lat: 40.73, lng: 31.6, primary_type: null },
  { id: 'm2', place_id: 'p2', lat: 40.74, lng: 31.61, primary_type: null },
  { id: 'm3', place_id: 'p3', lat: 40.75, lng: 31.62, primary_type: null },
] as never;
const duraklar = [
  { id: 'd1', day_id: 'g1', place_ref: 'm1' },
  { id: 'd2', day_id: 'g1', place_ref: 'm2' },
  { id: 'd3', day_id: 'g1', place_ref: 'm3' },
] as never;
const gunler = [
  { id: 'g1', index: 1 },
  { id: 'g2', index: 2 },
] as never;
const tempolar = new Map([['g1', { sira: ['m1', 'm2', 'm3'] }]]) as never;
const hafif = (place_id: string, ad: string) => ({ place_id, ad, puan: null, puan_sayisi: null }) as unknown as HafifYer;
// Google'ın döndürdüğü adlar: 1. durağın kimliği için Google başka bir yerin adını veriyor.
const adlar: Record<string, HafifYer> = { p1: hafif('p1', 'Google Adı Bir'), p2: hafif('p2', 'Durak İki'), p3: hafif('p3', 'Durak Üç') };
// İl listesi (bizim içeriğimiz): yalnız 1. durak listede.
const icerik = new Map([['p1', 'İçerik Adı Bir']]);
const icerikAdi = (placeId: string) => icerik.get(placeId) ?? null;
// Alt sayfadaki listenin ad sırası (program.tsx `kartlar`: `gorunenAd(icerikAdi(placeId), k.ad)`, #1445).
const listeAdi = (placeId: string) => icerikAdi(placeId) ?? adlar[placeId]?.ad ?? '…';

describe('#1437 gün haritası: pin adı listedeki adla aynı', () => {
  it('her numaralı karenin altındaki ad, listede aynı numaralı durağın adı', () => {
    const pinler = programPinleri({ gunUclari: new Map(), mekanlar, duraklar, gunler, tempolar, adlar, icerikAdi, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null });
    const numarali = pinler.filter((p) => p.tur === 'durak' && p.etiket).map((p) => [p.etiket, p.ad]);
    expect(numarali).toEqual([
      ['1', listeAdi('p1')],
      ['2', listeAdi('p2')],
      ['3', listeAdi('p3')],
    ]);
    expect(numarali[0][1]).toBe('İçerik Adı Bir');
  });

  it('içerikte adı olmayan durakta Google adı; ikisi de yoksa "…"', () => {
    const pinler = programPinleri({ gunUclari: new Map(), mekanlar, duraklar, gunler, tempolar, adlar: { p2: adlar.p2 }, icerikAdi, seciliGunId: 'g1', seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null });
    expect(pinler.map((p) => p.ad)).toEqual(['İçerik Adı Bir', 'Durak İki', '…']);
  });

  it('diğer günün hapı da listedeki adı yazar', () => {
    const hap = gunHapiVerisi({
      mekanId: 'm1',
      durak: { id: 'd1', day_id: 'g2', place_ref: 'm1' } as never,
      konum: { lat: 40.73, lng: 31.6 },
      gunler: [{ id: 'g1', index: 1, date: null }, { id: 'g2', index: 2, date: null }] as never,
      seciliGunId: 'g1',
      hafif: adlar.p1,
      icerikAdi: icerikAdi('p1'),
      dugme: 'Güne git',
    });
    expect(hap?.metin).toContain('İçerik Adı Bir');
    expect(hap?.metin).not.toContain('Google Adı Bir');
  });
});
