import { describe, expect, it, jest } from '@jest/globals';

import { tekrarSehri } from '../girisler';
import { sehirKonumu } from '../sihirbaz';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const simdi = new Date('2026-11-28T12:00:00.000Z');
const gunOnce = (n: number) => new Date(simdi.getTime() - n * 24 * 60 * 60 * 1000).toISOString();
const satir = { city_place_id: 'c1', city_label: 'Bursa', country_code: 'TR', tz: 'Europe/Istanbul', lat: 40.18, lng: 29.06 };

describe('#663 KK4: Tekrar kur kaynağın şehir damgasını taşır', () => {
  it('seçim kaynağın damgasıyla gelir; yeni seyahat bu damgayla yazılır (now() değil)', () => {
    const secim = tekrarSehri({ ...satir, google_fetched_at: gunOnce(20) }, simdi);
    expect(secim).toEqual({ place_id: 'c1', ad: 'Bursa', ikincil: '', lat: 40.18, lng: 29.06, tz: 'Europe/Istanbul', country_code: 'TR', google_fetched_at: gunOnce(20) });
    expect(sehirKonumu(secim!, simdi)).toEqual({ lat: 40.18, lng: 29.06, google_fetched_at: gunOnce(20) });
  });

  it('damga 30 günü geçtiyse merkez boşalmış sayılır (şehir yeniden seçilir; null merkezle seyahat doğmaz)', () => {
    expect(tekrarSehri({ ...satir, google_fetched_at: gunOnce(31) }, simdi)).toBeNull();
  });

  it('gelecek tarihli damga şimdiye iner', () => {
    const secim = tekrarSehri({ ...satir, google_fetched_at: gunOnce(-5) }, simdi);
    expect(sehirKonumu(secim!, simdi).google_fetched_at).toBe(simdi.toISOString());
  });
});
