// #1378 KK3: çevrimiçine dönüş penceresini (#1131 KK1) açıp kapatan tek yer `baglantiyiIzle`. Pencere çevrimdışıyken ağdan ilk
// başarıyla açılır; ağ hatası, ikinci başarı (çevrimiçi), dönüş süresinin dolması, dinlemeyi bırakma ve sıfırlamada kapanır.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient } from '@tanstack/react-query';

import { baglantiyiIzle, baglantiyiSifirla, cevrimdisiMi } from '../baglanti';
import { donuyorMu } from '../donusDurumu';

const AG = { message: 'TypeError: Network request failed', details: '', hint: '', code: '' };

describe('dönüş penceresi (#1378 KK3)', () => {
  let birak: (() => void) | null = null;
  let qc: QueryClient;
  afterEach(() => {
    birak?.();
    birak = null;
    baglantiyiSifirla();
    qc?.clear();
    jest.useRealTimers();
  });

  const kur = (donusMs = 60_000) => {
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    birak = baglantiyiIzle(qc, { yoklamaMs: 600_000, donusMs });
  };
  const dus = (k: string) => qc.fetchQuery({ queryKey: [k], queryFn: () => Promise.reject(AG) }).catch(() => undefined);
  const gel = (k: string) => qc.fetchQuery({ queryKey: [k], queryFn: () => Promise.resolve(1) });

  it('çevrimiçiyken başarı pencere açmaz; çevrimdışıyken ilk başarı açar, ağ hatası kapatır', async () => {
    kur();
    await gel('a');
    expect(donuyorMu()).toBe(false);
    await dus('b');
    expect(cevrimdisiMi()).toBe(true);
    expect(donuyorMu()).toBe(false);
    await gel('c');
    expect(donuyorMu()).toBe(true);
    await dus('d');
    expect(cevrimdisiMi()).toBe(true);
    expect(donuyorMu()).toBe(false);
  });

  it('ikinci başarıda çevrimiçi olunca pencere kapanır', async () => {
    kur();
    await dus('a');
    await gel('b');
    expect(donuyorMu()).toBe(true);
    await gel('c');
    expect(cevrimdisiMi()).toBe(false);
    expect(donuyorMu()).toBe(false);
  });

  it('dönüş süresi dolunca (çevrimiçi) pencere kapanır', async () => {
    kur(3_000);
    await dus('a');
    jest.useFakeTimers();
    await gel('b');
    expect(donuyorMu()).toBe(true);
    jest.advanceTimersByTime(2_999);
    expect(cevrimdisiMi()).toBe(true);
    expect(donuyorMu()).toBe(true);
    jest.advanceTimersByTime(1);
    expect(cevrimdisiMi()).toBe(false);
    expect(donuyorMu()).toBe(false);
  });

  it('dinlemeyi bırakınca ve sıfırlayınca pencere kapanır', async () => {
    kur();
    await dus('a');
    await gel('b');
    expect(donuyorMu()).toBe(true);
    birak?.();
    birak = null;
    expect(donuyorMu()).toBe(false);
    qc.clear();

    kur();
    await dus('c');
    await gel('d');
    expect(donuyorMu()).toBe(true);
    baglantiyiSifirla();
    expect(donuyorMu()).toBe(false);
  });
});
