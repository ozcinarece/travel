// #1378 KK1: durak türü ve il kategorisi adı ayrı küçük modülde. Davet girişi (`paylasim/alici.ts`) yalnız bunları ister;
// `ilOnerileri.ts`'ten okununca il tablosu, harita geometrisi ve BO gezi modülleri de davet paketine giriyordu.
import { SUZGEC_SIRASI, type IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';

export function kategoriAdi(k: IlKategori): string {
  return t(`ilOneri.kategori.${k}`);
}

/**
 * #1256: durağın türü — yer il listesindeyse listede görünen kategori ("Doğa"), değilse birincil tipin etiketi. İl listesinden
 * eklenen yerin `primary_type`'ı boştur; yalnız tipten okununca "Mekan" yazıyordu.
 */
export function durakTuru(primaryType: string | null | undefined, ilKategori: string | null | undefined): string {
  return ilKategori && (SUZGEC_SIRASI as readonly string[]).includes(ilKategori) ? kategoriAdi(ilKategori as IlKategori) : kategoriEtiketi(primaryType);
}
