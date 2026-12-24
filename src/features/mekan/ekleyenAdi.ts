// #714 KK6: Program ve Keşfet'teki mekan panelinde "{ad} ekledi" satırının adı. Ekleyen seyahatten ayrıldıysa ya da hesabı
// silindiyse (`places.added_by` boş) ad boş kalmaz, her yerdeki söz "Ayrılan üye" yazılır. Üyeler yüklenirken boş döner (satır
// gizli kalır, sonradan yanlış ad görünmez).
import { t } from '@/i18n';

export function ekleyenAdi(
  uid: string | null,
  uyeler: readonly { user_id: string; display_name: string }[] | undefined,
  /** Program'da kendi eklediğin "Sen" okunur; verilmezse kendi adın. */
  sen?: { benId: string | undefined; metin: string },
): string {
  if (sen && uid && uid === sen.benId) return sen.metin;
  if (!uyeler) return '';
  return uyeler.find((u) => uid && u.user_id === uid)?.display_name ?? t('harcama.ayrilan');
}
