// #907 (KK1, KK4): tek harita çekirdeği. Sekiz harita ekranı haritayı bununla çizer; ekran yalnız hangi katmanları açacağını
// (gün durakları, diğer günler, otel, konum, öneriler, gün çizgisi, konum çizgisi) ve kadrajı seçer. Katmanların içeriği
// `cekirdek/` üreticilerinden gelir (pin türleri, gün rengi, rota çizgisi kuralı, kamera). Platform haritası (`Harita.native` /
// `Harita.web`) aynı kalır: pin görünümü, seçili durum, kümeleme yokluğu ve kamera geçişleri orada.
// v33 (#920, tam ekran harita + alt sayfa) için: `altBosluk` alt sayfanın yüksekliğidir, `kadraj`/`sigdir` sayfanın üstüne
// sığdırır, kart kamerası `kartKamerasi` ile; bu bileşen düzen bilmez (`HaritaEkrani` kabuğu düzeni kurar).
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { pinTurleri, EN_COK_PIN_TURU } from './cekirdek/pinler';
import { kadrajImzasi } from './cekirdek/kamera';
import { Harita } from './Harita';
import type { HaritaCizgisi, HaritaPini, HaritaProps, HaritaSigdirma } from './tipler';

/** Haritanın bir katmanı; `ad` yalnız okunurluk ve tanı için (KK4 uyarısı). Kapalı katman `null` / `false` verilir. */
export type HaritaKatmani = { ad: string; pinler?: readonly HaritaPini[]; cizgiler?: readonly HaritaCizgisi[] };

export type HaritaCekirdegiProps = Omit<HaritaProps, 'pinler' | 'cizgiler'> & {
  katmanlar: readonly (HaritaKatmani | null | false | undefined)[];
  /**
   * İçerik imzasıyla saklanan kadraj: aynı noktalar ve paylar aynı istek sayılır (ekran yeniden çizildikçe harita yeniden
   * kadrajlanmaz). Bilerek yeniden sığdırmak isteyen ekran (`Konumum`) `sigdir` ile yeni nesne verir; `sigdir` önce gelir.
   */
  kadraj?: HaritaSigdirma;
  /** Dokunuşa kapalı küçük harita (Plan, Gezi sayfası, hazır gezi, paylaşım): dokunuş sayfaya ya da üstteki düğmeye kalır. */
  statik?: boolean;
};

/** Bir haritada en çok bu kadar katman (sabit `useMemo` bağımlılığı için); fazlası geliştirmede uyarı verir. */
export const EN_COK_KATMAN = 6;

function birlestir<T>(parcalar: readonly (readonly T[] | undefined)[]): readonly T[] {
  const dolu = parcalar.filter((p): p is readonly T[] => !!p && p.length > 0);
  // Tek dolu katman olduğu gibi geçer (kimliği korunur).
  return dolu.length === 1 ? dolu[0] : dolu.flat();
}

/**
 * Katman dizileri aynı nesnelerse önceki birleşik dizi döner (harita pinleri ve çizgileri yeniden kurmaz). Bağımlılık listesi
 * sabit uzunlukta: katmanlar `EN_COK_KATMAN` yuvaya yerleşir.
 */
function useBirlesik<T>(parcalar: readonly (readonly T[] | undefined)[]): readonly T[] {
  const [p0, p1, p2, p3, p4, p5] = parcalar;
  return useMemo(() => birlestir([p0, p1, p2, p3, p4, p5]), [p0, p1, p2, p3, p4, p5]);
}

export function HaritaCekirdegi({ katmanlar, kadraj, statik, sigdir, ...harita }: HaritaCekirdegiProps) {
  const acik = katmanlar.filter((k): k is HaritaKatmani => !!k);
  const pinler = useBirlesik(acik.map((k) => k.pinler));
  const cizgiler = useBirlesik(acik.map((k) => k.cizgiler));
  const imza = kadrajImzasi(kadraj);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sabitKadraj = useMemo(() => kadraj, [imza]);
  // KK4: bir ekranda aynı anda en fazla üç pin türü — geliştirmede, türler değişince bir kez uyarı.
  const turImzasi = __DEV__ ? pinTurleri(pinler).join(',') : '';
  const katmanSayisi = acik.length;
  useEffect(() => {
    if (!__DEV__) return;
    const turler = turImzasi ? turImzasi.split(',') : [];
    if (turler.length > EN_COK_PIN_TURU) console.warn(`[harita] ${turler.length} pin türü (en çok ${EN_COK_PIN_TURU}): ${turler.join(', ')}`);
    if (katmanSayisi > EN_COK_KATMAN) console.warn(`[harita] ${katmanSayisi} katman (en çok ${EN_COK_KATMAN})`);
  }, [turImzasi, katmanSayisi]);
  const govde = <Harita {...harita} pinler={pinler as HaritaPini[]} cizgiler={cizgiler as HaritaCizgisi[]} sigdir={sigdir ?? sabitKadraj} />;
  return statik ? (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {govde}
    </View>
  ) : (
    govde
  );
}
