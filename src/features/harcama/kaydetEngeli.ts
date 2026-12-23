// #224 KK2 (kanvas 25d-B): Kaydet kullanılamıyorsa nedeni tek satırla söylenir. Saf; sıra kullanıcının formu doldurma sırasıdır
// (önce tutar, sonra döviz kuru, sonra bölüşüm). Kaydetme ya da fiş yüklemesi sürerken neden yazılmaz (düğmede yükleniyor var).
import type { BolusumModu } from './hesap';

export type KaydetEngeli =
  | { tur: 'tutar' }
  | { tur: 'kur' }
  | { tur: 'kalan'; kurus: number }
  | { tur: 'fazla'; kurus: number }
  | { tur: 'kisi' }
  /** #771 KK1: pay modunda kişi seçili ama bütün paylar 0. */
  | { tur: 'pay' }
  | null;

export function kaydetEngeli(g: {
  /** Harcama para biriminde tutar (kuruş); geçersizse null. */
  tutar: number | null;
  /** TRY dışında geçerli kur; TRY'de 1. */
  kur: number | null;
  mod: BolusumModu;
  /** Tutar modunda dağıtılmamış (+) ya da fazla (−) kuruş. */
  kalan: number;
  /** Bölüşüme dahil (işaretli) kişi sayısı. */
  seciliKisi: number;
  /** Hesaplanan ₺ payı olan kişi sayısı. */
  payliKisi: number;
}): KaydetEngeli {
  if (!g.tutar) return { tur: 'tutar' };
  if (!g.kur) return { tur: 'kur' };
  // Kimse seçili değilse tutar kutuları da yok: yapılacak tek şey kişi seçmek.
  if (g.seciliKisi === 0) return { tur: 'kisi' };
  if (g.mod === 'tutar' && g.kalan > 0) return { tur: 'kalan', kurus: g.kalan };
  if (g.mod === 'tutar' && g.kalan < 0) return { tur: 'fazla', kurus: -g.kalan };
  if (g.payliKisi === 0) return g.mod === 'pay' ? { tur: 'pay' } : { tur: 'kisi' };
  return null;
}
