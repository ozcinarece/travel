// #863 KK1 · KK2: uygulamada yeniden deneme tek fiille, "Tekrar dene"; hazır gezi yükleme metni iki duruma da uyar.
import { describe, expect, it } from '@jest/globals';

import { t } from '@/i18n';
import tr from '@/i18n/tr.json';

function metinler(o: unknown, yol = ''): [string, string][] {
  if (typeof o === 'string') return [[yol, o]];
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => metinler(v, yol ? `${yol}.${k}` : k));
  return [];
}

describe('#863', () => {
  it('KK1: tr.json\'da "yeniden dene" fiili yok; düğmeler "Tekrar dene"', () => {
    expect(metinler(tr).filter(([, m]) => /yeniden dene(?!n)/i.test(m))).toEqual([]);
    expect(t('genel.tekrarDene')).toBe('Tekrar dene');
    expect(t('genel.hataMetin')).toBe('Beklenmedik bir hata oldu. Tekrar deneyebilirsin; sorun sürerse uygulamayı kapatıp aç.');
  });

  it('KK2: hazır gezi yüklenemedi metni sunucu hatasında da doğru', () => {
    expect(t('paylasim.agMetin')).toBe('Gezinin bilgileri yüklenemedi. Birazdan tekrar dene.');
  });
});
