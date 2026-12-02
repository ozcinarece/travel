// #353 → #321: places-full'ın tek kayıtlık okuması sahte Details ucuyla sınanır (Google içeriği yok; yalnız sayılar).
// #321 KK1: sunucu önbelleği yok — token'lı seçim her zaman Google'a gider ve oturumu kapatır; sınır her çağrıda sayılır.
import { describe, expect, it } from '@jest/globals';

import { tekOku } from '../../../../supabase/functions/_shared/oturum';

type Yer = { place_id: string };
const TOKEN = 'jeton12345678';

function kur(red: string | null = null) {
  const cagrilar: (string | undefined)[] = [];
  let sinirSayisi = 0;
  const calistir = () =>
    tekOku<Yer, string>({
      oturum: TOKEN,
      sinir: async () => {
        sinirSayisi++;
        return red;
      },
      detay: async (o) => {
        cagrilar.push(o);
        return { place_id: 'yeni' };
      },
    });
  return { calistir, cagrilar, sinir: () => sinirSayisi };
}

describe('#353 / #321 places-full okuması', () => {
  it("token'lı tek istek gider (oturumu kapatır), sınır bir kez sayılır", async () => {
    const t = kur();
    expect(await t.calistir()).toEqual({ deger: { place_id: 'yeni' } });
    expect(t.cagrilar).toEqual([TOKEN]);
    expect(t.sinir()).toBe(1);
  });

  it('#321 KK1: aynı yer ikinci kez istenince yine Google\'a gidilir ve yine sayılır (önbellek yok)', async () => {
    const t = kur();
    await t.calistir();
    await t.calistir();
    expect(t.cagrilar).toHaveLength(2);
    expect(t.sinir()).toBe(2);
  });

  it("KK4: sınır doluysa Google'a gidilmez, ret cevabı aynen döner", async () => {
    const t = kur('sinir');
    expect(await t.calistir()).toEqual({ red: 'sinir' });
    expect(t.cagrilar).toEqual([]);
  });
});
