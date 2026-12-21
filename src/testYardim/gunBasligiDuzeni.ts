// #1439 → #1463 KK4: Program gün haritası alt sayfasının başlık satırı ölçüleri (program.tsx `serit`, `listeBaslik`, `gunNokta`,
// `ikonDugme`, `haritayaDon`, `haritayaDonMetin`). `gunBasligi1439.test.tsx` başlık sütununun genişliğini bunlardan hesaplar;
// `planSekmesi.test.tsx` gerçek ekranı çizip satırın bu ölçülerle çizildiğini denetler (kaynak metni okunmaz).
import { t } from '@/i18n';
import { yazi } from '@/theme';

import { metinGenisligi } from './yaziOlcumu';

export const LISTE_BASLIK_DUZENI = {
  seritYatay: 16,
  bosluk: 10,
  gunNokta: 10,
  ikonDugme: 40,
  hapYatay: 12,
  hapMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
} as const;

/** Ekran genişliğinde başlık sütununun genişliği: serit · gün noktası · [sütun] · ⋯ · "Haritaya dön" hapı, aralarında `gap`. */
export function gunBasligiSutunu(ekran: number): number {
  const d = LISTE_BASLIK_DUZENI;
  const hap = d.hapYatay * 2 + metinGenisligi(t('program.liste.haritayaDon'), d.hapMetin);
  return ekran - d.seritYatay * 2 - d.gunNokta - d.bosluk - d.bosluk - d.ikonDugme - d.bosluk - hap;
}
