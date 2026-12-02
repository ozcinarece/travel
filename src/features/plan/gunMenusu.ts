// #905 (UX önerileri kanvası `Plan_v31_GunKaldir`, not `nHata31`): gün menüsünün ve "Geri al" bandının metinleri (saf; testli).
import { t } from '@/i18n';
import { okunurGun } from '@/lib/takvim';
import type { Gun } from '@/lib/tipler';

/** KK3 · KK4: "N. gün kaldırıldı / eklendi · Geri al" bandının süresi. */
export const GUN_GERI_AL_MS = 5000;

/** KK1: sayfa başlığı "3. gün · 9 Ocak Cumartesi"; tarihsiz gezide "3. gün". */
export function gunMenusuBasligi(g: Pick<Gun, 'index' | 'date'>): string {
  return g.date ? t('planV13.gunBaslik', { n: g.index, tarih: okunurGun(g.date) }) : t('planV13.gunNo', { n: g.index });
}

/**
 * KK1: alttaki açıklama — "Kaldırınca K durak listene döner; gezi M güne iner. 5 saniye içinde geri alabilirsin." Durak yoksa
 * durak cümlesi yok; tek günlük gezide (KK2: kaldırma pasif) neden kaldırılamadığı.
 */
export function gunMenusuAciklamasi(durakSayisi: number, gunSayisi: number): string {
  if (gunSayisi <= 1) return t('gunMenusu.tekGun');
  return durakSayisi > 0 ? t('gunMenusu.aciklama', { n: durakSayisi, m: gunSayisi - 1 }) : t('gunMenusu.aciklamaBos', { m: gunSayisi - 1 });
}

/** KK3 · KK4: bant metni. */
export function gunGeriAlMetni(tur: 'kaldirildi' | 'eklendi', gunNo: number): string {
  return tur === 'kaldirildi' ? t('gunMenusu.kaldirildi', { n: gunNo }) : t('gunMenusu.eklendi', { n: gunNo });
}
