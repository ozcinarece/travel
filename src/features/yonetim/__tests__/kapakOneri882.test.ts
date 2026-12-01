import { describe, expect, it } from '@jest/globals';

import { geziSekmesi } from '../gezi';
import { duzenlemeYolu, kapakBekleyenler, onayKapakUrl, onayYolu, oneriAtfi, oneriSirasi, sonrakiOneri, type KapakOnerisi } from '../kapakOneri';

const oneri = (ek: Partial<KapakOnerisi> = {}): KapakOnerisi => ({
  id: 'o1',
  sira: 1,
  yol: 'gezi/bursa-bir-gun/0123456789abcdef01234567.webp',
  kaynak: 'commons',
  sayfa_url: 'https://commons.wikimedia.org/wiki/File:K.jpg',
  lisans: 'CC BY-SA 4.0',
  yazar: 'Ayşe Y.',
  atif: 'Foto: Ayşe Y. · CC BY-SA 4.0',
  created_at: '2026-12-01T10:00:00Z',
  ...ek,
});

describe('#882 KK3–KK4 kapak önerileri (saf)', () => {
  it('onaylanan dosya icerik/kapak/oneri/<aynı yol>; atıf sayfa adresiyle', () => {
    expect(onayYolu('gezi/a/b.webp')).toBe('kapak/oneri/gezi/a/b.webp');
    expect(onayKapakUrl('gezi/a/b.webp')).toMatch(/\/storage\/v1\/object\/public\/icerik\/kapak\/oneri\/gezi\/a\/b\.webp$/);
    expect(oneriAtfi(oneri())).toEqual({ yazar: 'Ayşe Y.', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:K.jpg' });
  });

  it('sıra plandan, sonra ekleniş; "Başkası" sonda başa döner', () => {
    const l = oneriSirasi([oneri({ id: 'b', sira: 2 }), oneri({ id: 'c', sira: 1, created_at: '2026-12-02T00:00:00Z' }), oneri({ id: 'a', sira: 1 })]);
    expect(l.map((o) => o.id)).toEqual(['a', 'c', 'b']);
    expect([sonrakiOneri(0, 3), sonrakiOneri(2, 3), sonrakiOneri(0, 0)]).toEqual([1, 0, 0]);
  });

  it('KK4: kapağı olmayan ya da önerisi bekleyen; önerili önce, şehir sonra gezi, ada göre', () => {
    const l = kapakBekleyenler(
      [
        { id: 'g1', baslik: 'Zeugma', yayin: true, kapak_url: null, kapak_onerileri: [oneri()] },
        { id: 'g2', baslik: 'Amasra', yayin: false, kapak_url: null, kapak_onerileri: [] },
        { id: 'g3', baslik: 'Kapaklı', yayin: true, kapak_url: 'https://x/k.webp', kapak_onerileri: [] },
        { id: 'g4', baslik: 'Bursa', yayin: true, kapak_url: 'https://x/k.webp', kapak_onerileri: [oneri({ id: 'o4' })] },
      ],
      [
        { id: 's1', ad: 'İzmir', yayin: true, kapak_url: null, kapak_onerileri: null },
        { id: 's2', ad: 'Çanakkale', yayin: true, kapak_url: null, kapak_onerileri: [oneri({ id: 'o5' })] },
      ],
    );
    expect(l.map((b) => b.id)).toEqual(['s2', 'g4', 'g1', 's1', 'g2']);
    expect(duzenlemeYolu(l[0])).toBe('/yonetim/sehirler?id=s2&sekme=fotolar');
    expect(duzenlemeYolu(l[1])).toBe('/yonetim/geziler?id=g4&sekme=fotolar');
    // Gezi editörü adresteki sekmeyi açar (şehir editörüyle aynı kalıp); sekme yoksa ya da tanınmıyorsa Yazı.
    expect(geziSekmesi(new URLSearchParams(duzenlemeYolu(l[1]).split('?')[1]).get('sekme') ?? undefined)).toBe('fotolar');
    expect(geziSekmesi(undefined)).toBe('yazi');
    expect(geziSekmesi('x')).toBe('yazi');
  });
});
