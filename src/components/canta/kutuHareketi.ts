// #932 KK14: satır içi ekleme kutusunun açılıp kapanması, taşınması ve yeni satırın listeye girmesi: 200 ms yükseklik + solma,
// zıplama yok (yerel LayoutAnimation, UI iş parçacığında). "Hareketi azalt" açıkken animasyon kurulmaz (anında).
// TODO #921: değerler `ozellik/921-hareket-sistemi` dalındaki `src/ui/hareket.ts` `SURE.liste` · `LISTE_DEGISIMI` ·
// `listeDegisimiHazirla` ile birebir; #921 birleşince bu dosya kalkar, çağıranlar `@/ui/hareket`'ten alır.
import { AccessibilityInfo, LayoutAnimation, type LayoutAnimationConfig } from 'react-native';

/** Liste öğesi eklenip çıkarken (ms). */
export const LISTE_SURE = 200;

export const KUTU_DEGISIMI: LayoutAnimationConfig = {
  duration: LISTE_SURE,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
};

// "Hareketi azalt": `AccessibilityInfo` ile canlı okunur (#896 kuralı; uygulama açıkken değişirse de geçer).
// `isReduceMotionEnabled` eşzamansız: ilk değer uygulama açılırken (bu modül yüklenince) istenir.
let azalt = false;
let basladi = false;
function basla() {
  if (basladi) return;
  basladi = true;
  try {
    void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
      .then((v) => {
        azalt = !!v;
      })
      .catch(() => undefined);
    AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => {
      azalt = !!v;
    });
  } catch {
    // Web ya da test ortamında erişilebilirlik API'si olmayabilir: hareket açık kalır.
  }
}

// Projede ortak (canlı) bir "hareketi azalt" yardımcısı yok (#921 gelince o kullanılır); ayar modül yüklenirken okunmaya başlar,
// böylece ilk kutu açılışında da bilinir.
basla();

export function hareketiAzaltMi(): boolean {
  basla();
  return azalt;
}

/** Bir sonraki yerleşim değişikliğini 200 ms yükseklik + solma ile canlandırır; hareketi azaltta anında. */
export function kutuDegisimiHazirla(): void {
  if (hareketiAzaltMi()) return;
  LayoutAnimation.configureNext(KUTU_DEGISIMI);
}
