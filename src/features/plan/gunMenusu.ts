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
  if (gunSayisi <= 1) return t('gunler.sonGun');
  return durakSayisi > 0 ? t('gunMenusu.aciklama', { n: durakSayisi, m: gunSayisi - 1 }) : t('gunMenusu.aciklamaBos', { m: gunSayisi - 1 });
}

/** KK3 · KK4: bant metni. */
export function gunGeriAlMetni(tur: 'kaldirildi' | 'eklendi', gunNo: number): string {
  return tur === 'kaldirildi' ? t('gunMenusu.kaldirildi', { n: gunNo }) : t('gunMenusu.eklendi', { n: gunNo });
}

/** `gun_ekle` ve `seyahat_tarihleri` sınırı (en çok 60 gün). */
export const GUN_EN_COK = 60;

/** Gün ekleme ve Geri al RPC'lerinin hata türü (#1018 KK4 · KK5). */
export type GunHataTuru = 'ekle' | 'geriAl';

/**
 * #1018 KK4 · KK5: gün ekleme / Geri al hatasının metni. `gun_ekle` 60 günü geçince 22023 'seyahat en çok 60 gün' döner: sihirbazın
 * mevcut sınır metni ("En çok 60 gün seçebilirsin"). Geri al'da gün artık yoksa (P0002 'gün yok', 42501) ya da kayıt geri alınamıyorsa
 * (22023 'geri alınamaz': süre doldu, zaten geri alındı, gün yerinde) "Bu değişiklik artık geri alınamaz.". Diğerleri genel metin.
 */
export function gunHataMetni(e: unknown, tur: GunHataTuru): string {
  const h = (e && typeof e === 'object' ? e : {}) as { code?: unknown; message?: unknown };
  const mesaj = typeof h.message === 'string' ? h.message : '';
  if (tur === 'ekle' && h.code === '22023' && mesaj.includes('en çok 60 gün')) return t('sihirbaz.nezaman.enCokGunIpucu', { gun: GUN_EN_COK });
  // Gün ya da kayıt artık yoksa RPC'ler üyelik denetiminden önce 42501 'yetki yok' döner (satır bulunamadı); Geri al yolunda bu da
  // "artık geri alınamaz" demektir (bandı gören kişi o an gezinin üyesiydi).
  if (tur === 'geriAl' && (h.code === 'P0002' || h.code === '42501' || (h.code === '22023' && mesaj.includes('geri alınamaz')))) return t('gunMenusu.geriAlinamaz');
  return t('program.hata');
}
