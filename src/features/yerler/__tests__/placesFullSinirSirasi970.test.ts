// #970 KK2: places-full önce Photo sınırını, sonra Details sayacını dener (places-light'taki sıra, #226). Photo reddederse
// Details hakkı boşa gitmez. Sahte sayaçla sınanır (Google'a gidilmez, gerçek veri yok; yalnız sayılar).
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { PLACES_FULL_SINIRLARI, siraylaSinir } from '../../../../supabase/functions/_shared/sinirSirasi';

type SinirKategorisi = (typeof PLACES_FULL_SINIRLARI)[number];

/** Kovaları sayan sahte sınır: `dolu` kovası reddeder (sayaç artmaz), diğerleri sayılır. */
function sahteSayac(dolu?: SinirKategorisi) {
  const sayilan: SinirKategorisi[] = [];
  const kontrol = async (k: SinirKategorisi) => {
    if (k === dolu) return '429';
    sayilan.push(k);
    return null;
  };
  return { kontrol, sayilan };
}

describe('#970 KK2: places-full sınır sırası', () => {
  it('önce photo, sonra details', () => {
    expect(PLACES_FULL_SINIRLARI).toEqual(['photo', 'details']);
  });

  it("photo sınırı doluysa ret döner ve details sayılmaz", async () => {
    const s = sahteSayac('photo');
    expect(await siraylaSinir(PLACES_FULL_SINIRLARI, s.kontrol)).toBe('429');
    expect(s.sayilan).toEqual([]);
  });

  it('details sınırı doluysa photo sayılmış olur, ret döner', async () => {
    const s = sahteSayac('details');
    expect(await siraylaSinir(PLACES_FULL_SINIRLARI, s.kontrol)).toBe('429');
    expect(s.sayilan).toEqual(['photo']);
  });

  it('ikisi de sığarsa null; her kova bir kez sayılır', async () => {
    const s = sahteSayac();
    expect(await siraylaSinir(PLACES_FULL_SINIRLARI, s.kontrol)).toBeNull();
    expect(s.sayilan).toEqual(['photo', 'details']);
  });

  it('places-full bu sırayı kullanır (kaynakta doğrudan sinirKontrol sırası yok)', () => {
    const kaynak = readFileSync(path.resolve(__dirname, '../../../../supabase/functions/places-full/index.ts'), 'utf8');
    expect(kaynak).toContain('siraylaSinir(PLACES_FULL_SINIRLARI');
    expect(kaynak).not.toMatch(/sinirKontrol\(k, '(details|photo)'\)/);
  });
});
