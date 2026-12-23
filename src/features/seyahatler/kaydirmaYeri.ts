// #763 KK1: seçim modu ekranı tümden değiştirir (liste ekrandan kalkar). Moddan çıkınca liste eski kaydırma yerine dönsün diye
// son kaydırma yeri (kaydırma bitince) tutulur; liste yeniden çizilip içerik boyu belli olunca oraya kaydırılır (animasyonsuz).
// Silmeden sonra liste kısaldıysa yer içerik boyuyla sınırlanır (iOS programla kaydırmayı kendisi sınırlamaz).
// #794 KK4: kırpılmamış hedef saklanır. İlk içerik boyunda hedefe yetişilemediyse (kırpıldıysa) içerik büyüdükçe en çok 2 kez
// daha denenir (yalnız içerik gerçekten büyüyünce); hedefe varınca ya da kullanıcı kendisi kaydırınca denemeler biter.
// #840 KK1: Android programla yapılan `scrollTo`'dan sonra da `onMomentumScrollEnd` gönderir; bu olay "kullanıcı kaydırdı"
// sayılmaz: bayrak programla gidilen yeri tutar, o yerde biten momentum bizimdir. Başka yerde biten (ekran okuyucuyla kaydırma)
// kullanıcınındır. Bayrak, olay hiç gelmezse sonraki gerçek kaydırmayı yutmasın diye kısa sürede kendiliğinden iner.
// #840 KK2: kalan denemeler moddan çıkıştan sonra en çok `DENEME_SURESI` geçerli; dakikalar sonra gelen bir yenileme
// (içerik büyüdü) listeyi eski yere sıçratmaz.
import { useEffect, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

/** İlk deneme + içerik büyüdükçe en çok 2 deneme daha. */
const DENEME = 3;
/** #840 KK2: moddan çıktıktan sonra kırpılmış hedefe dönüş denemeleri bu süre (ms) içinde yapılır. */
export const DENEME_SURESI = 3000;
/** #840 KK1: programla kaydırmanın kendi momentum olayını bekleme süresi (ms). */
export const PROGRAM_BAYRAK_SURESI = 500;

export function useKaydirmaYeri(modAcik: boolean) {
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  const gorunur = useRef(0);
  const hedef = useRef(0);
  const kalanDeneme = useRef(0);
  const sonBoy = useRef(0);
  const sonTarih = useRef(0);
  /** #840 KK1: programla gidilen yer (bayrak); null = programla kaydırma yok. */
  const programla = useRef<number | null>(null);
  const bayrakZamani = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!modAcik) {
      // Moddan çıkış (ilk açılışta kalan deneme yoktur): denemelerin süresi şimdi başlar.
      sonTarih.current = Date.now() + DENEME_SURESI;
      return;
    }
    hedef.current = y.current;
    kalanDeneme.current = y.current > 0 ? DENEME : 0;
    sonBoy.current = 0;
  }, [modAcik]);
  useEffect(
    () => () => {
      if (bayrakZamani.current) clearTimeout(bayrakZamani.current);
    },
    [],
  );
  // Kullanıcı kendisi kaydırdı (parmakla ya da ekran okuyucuyla): kalan denemeler onun yerini ezmesin.
  const yerTut = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    kalanDeneme.current = 0;
    programla.current = null;
    y.current = e.nativeEvent.contentOffset.y;
  };
  const momentumBitti = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const yer = e.nativeEvent.contentOffset.y;
    if (programla.current !== null && Math.abs(yer - programla.current) < 1) {
      // Bizim `scrollTo`'muzun olayı: yer kaydedilir ama kalan denemeler sürer.
      programla.current = null;
      y.current = yer;
      return;
    }
    yerTut(e);
  };
  return {
    ref,
    onScrollEndDrag: yerTut,
    onMomentumScrollEnd: momentumBitti,
    onLayout: (e: LayoutChangeEvent) => {
      gorunur.current = e.nativeEvent.layout.height;
    },
    onContentSizeChange: (_w: number, h: number) => {
      // Aynı boyla (ya da yalnız genişlik değişince) gelen olay hak yemez.
      if (kalanDeneme.current === 0 || h <= sonBoy.current) return;
      if (Date.now() > sonTarih.current) {
        kalanDeneme.current = 0;
        return;
      }
      sonBoy.current = h;
      kalanDeneme.current -= 1;
      const enCok = Math.max(0, h - gorunur.current);
      if (hedef.current <= enCok) kalanDeneme.current = 0;
      const git = Math.min(hedef.current, enCok);
      programla.current = git;
      if (bayrakZamani.current) clearTimeout(bayrakZamani.current);
      bayrakZamani.current = setTimeout(() => {
        programla.current = null;
      }, PROGRAM_BAYRAK_SURESI);
      ref.current?.scrollTo({ y: git, animated: false });
    },
  };
}
