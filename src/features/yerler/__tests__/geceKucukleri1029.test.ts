// #1029 KK2–KK4: Mercator enlem sınırı, `diger` yolunda 4xx yeniden denenmez, paylaşılan modül import'suz ve tek `DigerYer`.
import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { MERCATOR_ENLEM_SINIRI, sigdirmaKamerasi, TEK_NOKTA_ZOOM } from '@/components/harita/geo';
import { birKezDene, digerYenidenDene, GunlukSinir } from '@/features/yerler/api';

import { DIGER_KESIN_HATA, digerGoogleHataDurumu } from '../../../../supabase/functions/_shared/digerYerler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const kok = path.resolve(__dirname, '../../../..');
const oku = (dosya: string) => readFileSync(path.join(kok, dosya), 'utf8');
const durumlu = (status: number) => Object.assign(new Error('x'), { context: { status } });

describe('#1029 KK2: Web Mercator enlem sınırı', () => {
  it('sınır atan(sinh(π)) ≈ 85,0511', () => {
    expect(MERCATOR_ENLEM_SINIRI).toBeCloseTo((Math.atan(Math.sinh(Math.PI)) * 180) / Math.PI, 4);
  });
  it('85 ile 85,0511 arasındaki iki nokta tek nokta sayılmaz (±85 kırpması ikisini aynı yere koyardı)', () => {
    const k = sigdirmaKamerasi([{ lat: 85.01, lng: 10 }, { lat: 85.04, lng: 10 }], { genislik: 400, yukseklik: 800 }, { top: 0, bottom: 0, left: 0, right: 0 });
    expect(k.zoom).not.toBe(TEK_NOKTA_ZOOM);
    expect(k.merkez.lat).toBeGreaterThan(85.01);
    expect(k.merkez.lat).toBeLessThan(85.04);
  });
});

describe('#1029 KK3: diger yolunda Google 4xx yeniden denenmez', () => {
  it('sunucu: Google 4xx → 422; Google 429 ve 5xx → 502', () => {
    expect(DIGER_KESIN_HATA).toBe(422);
    for (const d of [400, 403, 404]) expect(digerGoogleHataDurumu(d)).toBe(422);
    for (const d of [429, 500, 503]) expect(digerGoogleHataDurumu(d)).toBe(502);
  });
  it('istemci: 422 ve 400 yeniden denenmez; 502 ve durumsuz hata bir kez denenir; günlük sınır (429) hiç', () => {
    expect(digerYenidenDene(0, durumlu(422))).toBe(false);
    expect(digerYenidenDene(0, durumlu(400))).toBe(false);
    expect(digerYenidenDene(0, durumlu(502))).toBe(true);
    expect(digerYenidenDene(1, durumlu(502))).toBe(false);
    expect(digerYenidenDene(0, new Error('ağ'))).toBe(true);
    expect(digerYenidenDene(0, new GunlukSinir())).toBe(false);
    // Öteki sorguların kuralı değişmedi.
    expect(birKezDene(0, durumlu(422))).toBe(true);
  });
  it('useDigerYerler digerYenidenDene kullanır', () => {
    const api = oku('src/features/yerler/api.ts');
    const kanca = api.slice(api.indexOf('export function useDigerYerler'));
    expect(kanca.slice(0, kanca.indexOf('\n}\n'))).toContain('retry: digerYenidenDene');
  });
});

describe('#1029 KK4: paylaşılan modül', () => {
  const modul = oku('supabase/functions/_shared/digerYerler.ts');
  it('digerYerler.ts import içermez (uygulama paketine Deno\'ya özgü bağımlılık girmesin)', () => {
    expect(modul).not.toMatch(/^\s*import\b/m);
    expect(modul).not.toMatch(/\brequire\(|\bimport\(/);
    // Yeniden dışa verme (`export { x } from '…'`) de bağımlılık getirir.
    expect(modul).not.toMatch(/^\s*export\b[^;]*\bfrom\s*['"]/m);
  });
  it('DigerYer tipi yalnız paylaşılan modülde tanımlı', () => {
    expect(modul).toMatch(/^export type DigerYer = /m);
    expect(oku('src/features/yerler/api.ts')).not.toMatch(/type DigerYer = /);
  });
});
