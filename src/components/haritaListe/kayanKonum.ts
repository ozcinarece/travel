// #985 KK-ek1: Google yerine dokunuşta işaret önce dokunuşun koordinatında çizilir (#964 KK6–KK7); `tam-yer` cevabı gelince
// Google'ın konumu birkaç metre öteye düşebilir. İşaret oraya sıçramaz: kamera ile aynı sürede (#921 `SURE.kamera`, yavaşlayan
// eğri) kayar. "Hareketi azalt" açıkken anında. Kayma yalnız aynı işaret (aynı anahtar) içinde; yeni yere dokunuş yeni başlangıç.
import { useEffect, useState } from 'react';
import { Easing } from 'react-native';

import type { Konum } from '@/components/harita/tipler';
import { EGRI_NOKTALARI, SURE, hareketiAzaltMi } from '@/ui/hareket';

const [x1, y1, x2, y2] = EGRI_NOKTALARI.yavaslayan;
const yavaslayan = Easing.bezier(x1, y1, x2, y2);

/** İki konum arası, `k` ∈ [0, 1] (eğri uygulanmış). */
export function araKonum(a: Konum, b: Konum, k: number): Konum {
  return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
}

const ayni = (a: Konum | null, b: Konum | null) => a === b || (!!a && !!b && a.lat === b.lat && a.lng === b.lng);

/**
 * `hedef` aynı `anahtar` içinde değişince gösterilen konum eskisinden yenisine `SURE.kamera` ms'de kayar; anahtar değişince ya da
 * hareketi azaltta hemen hedefe geçer. Dönen nesne hedef değişmedikçe aynıdır (pin dizisi gereksiz yere yeniden kurulmaz).
 */
export function useKayanKonum(anahtar: string | null, hedef: Konum | null): Konum | null {
  // Ayar kayma başlarken okunur (abonelik yok: ekran ayar değişince yeniden çizilmez; #965 sayacı da bunu bekler).
  const azalt = hareketiAzaltMi();
  const [gosterilen, setGosterilen] = useState<{ anahtar: string | null; konum: Konum | null }>({ anahtar, konum: hedef });

  const kaymali = !azalt && anahtar !== null && gosterilen.anahtar === anahtar && !!gosterilen.konum && !!hedef && !ayni(gosterilen.konum, hedef);
  // Kaymayacaksa (yeni işaret, işaret kalktı, hareketi azalt) gösterilen hemen hedef olur — çizim sırasında, ara kare yok.
  if (!kaymali && (gosterilen.anahtar !== anahtar || !ayni(gosterilen.konum, hedef))) setGosterilen({ anahtar, konum: hedef });

  useEffect(() => {
    const bas = gosterilen.konum;
    if (!kaymali || !hedef || !bas) return;
    const t0 = Date.now();
    let kare: ReturnType<typeof requestAnimationFrame> | null = null;
    const adim = () => {
      const k = Math.min(1, (Date.now() - t0) / SURE.kamera);
      setGosterilen({ anahtar, konum: k >= 1 ? hedef : araKonum(bas, hedef, yavaslayan(k)) });
      if (k < 1) kare = requestAnimationFrame(adim);
    };
    kare = requestAnimationFrame(adim);
    return () => {
      if (kare !== null) cancelAnimationFrame(kare);
    };
    // Kayma hedef değişince bir kez, o anda gösterilen konumdan başlar; ara kareler (gösterilen) onu yeniden başlatmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar, hedef?.lat, hedef?.lng, kaymali]);

  return gosterilen.anahtar === anahtar ? gosterilen.konum : hedef;
}
