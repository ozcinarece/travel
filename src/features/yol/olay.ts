// #795 KK2–KK3: "Nasıl gidelim?" ölçüm olayları. Meta yalnız { tur, kisi }: ad, tutar, şehir adı, konum yazılmaz. Veritabanı da
// başka alanı reddeder (`olaylar_yol_meta_check`). hedef_id: seyahat.
import { olayYaz } from '@/features/icerik/sorgular';

import { kisiSiniri, type YolSecenegi } from './hesap';

export type YolOlayTuru = 'yol_acildi' | 'yol_oy' | 'yol_taslak';
export type YolOlayMetasi = { tur: YolSecenegi; kisi: number };

/** Yalnız izinli iki alanla yeni nesne (çağıranın nesnesindeki başka alan sızmaz); kişi 1–12 tam sayı. */
export function yolOlayMetasi(tur: YolSecenegi, kisi: number): YolOlayMetasi {
  return { tur, kisi: kisiSiniri(kisi) };
}

/** Sessiz (olayYaz gibi hata yutulur); akışı beklemez. */
export function yolOlayiYaz(olay: YolOlayTuru, seyahatId: string, meta: YolOlayMetasi): Promise<void> {
  return olayYaz(olay, seyahatId, yolOlayMetasi(meta.tur, meta.kisi));
}
