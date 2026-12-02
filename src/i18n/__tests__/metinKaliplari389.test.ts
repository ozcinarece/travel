import { describe, expect, it } from '@jest/globals';

import tr from '../tr.json';

// #389 (AI Denetçi #380): "tek dokunuşla / bir dokunuş uzakta" çeviri kalıbı kullanıcı metinlerinde geçmez.
type Dugum = { [k: string]: string | Dugum };

function yapraklar(d: Dugum, yol = ''): [string, string][] {
  return Object.entries(d).flatMap(([k, v]) => (typeof v === 'string' ? [[`${yol}${k}`, v] as [string, string]] : yapraklar(v, `${yol}${k}.`)));
}

describe('#389 metin kalıpları', () => {
  it('KK4: tr.json\'da "tek dokunuş" ve "bir dokunuş" geçmez', () => {
    // Türkçe küçük harfe çevrilir: "BİR DOKUNUŞ" da yakalanır (`/i` İ'yi i'ye eşlemez).
    const kalip = /(^|[^\p{L}])(tek|bir)\s+dokunuş/u;
    expect(yapraklar(tr as Dugum).filter(([, v]) => kalip.test(v.toLocaleLowerCase('tr'))).map(([k]) => k)).toEqual([]);
  });

  it('KK2 · KK5: yeni metinler', () => {
    expect(tr.harcama.bosMetin).toBe('Yol, yemek, bilet… Kim ne ödediyse ekle; kim kime ne borçlu, burada görürsünüz.');
    expect(tr.davet.og.aciklama).toBe('Günleri ve durakları gör, sen de katıl.');
  });
});
