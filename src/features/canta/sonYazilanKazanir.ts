// #822 KK4: art arda yazımlarda son değer kazanır. Bir yazım sürerken yenisi gönderilmez; beklerken gelen değerlerden yalnız
// sonuncusu, süren yazım bitince gönderilir (aradakiler atlanır). Sunucuya giden yazımlar sırayla biter, son yazılan son seçimdir.
// Hata yalnız sırada yeni değer yokken bildirilir (yeni değer eskisinin yerini alır); `bitti` sıra boşalınca bir kez çağrılır.
// `onError` fırlatsa da sıra kilitli kalmaz (`finally`): istisna konsola yazılır, sonraki yazım yine gider.

export type SonYazilanKazanir<T> = { yaz: (deger: T, onError?: () => void) => void };

export function sonYazilanKazanir<T>(gonder: (deger: T) => Promise<void>, bitti?: () => void): SonYazilanKazanir<T> {
  let suruyor = false;
  let sirada: { deger: T; onError?: () => void } | null = null;
  const calistir = async (is: { deger: T; onError?: () => void }) => {
    suruyor = true;
    try {
      let simdiki: typeof is | null = is;
      while (simdiki) {
        let hata = false;
        try {
          await gonder(simdiki.deger);
        } catch {
          hata = true;
        }
        if (hata && !sirada) simdiki.onError?.();
        simdiki = sirada;
        sirada = null;
      }
    } finally {
      suruyor = false;
      bitti?.();
    }
  };
  return {
    yaz: (deger, onError) => {
      if (suruyor) {
        sirada = { deger, onError };
        return;
      }
      calistir({ deger, onError }).catch((e: unknown) => console.error('sonYazilanKazanir', e));
    },
  };
}
