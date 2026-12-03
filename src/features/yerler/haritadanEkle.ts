// #909 (UX önerileri kanvası `Harita_v32_Haritadan`, not `nHarita32`; Ece'nin v33 kararı: kart = alt sayfanın yer kartı,
// `Harita_v33_Secili`): Yer ekle ve sihirbaz haritasında Google'ın kendi yerine (POI) dokunup ekleme. Dokunuştan YALNIZ
// `place_id` alınır (KK6); ad, tür ve konum mevcut yer kartı akışıyla (`useTamYer` → `places-full`, Edge Function) gelir ve
// yalnız bellekte durur. DB'ye mevcut ekleme yoluyla yalnız `place_id`, konum ve `primary_type` yazılır (PRD §7). Saf hesap.
import type { HaritaPini } from '@/components/harita/tipler';
import type { HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { kategoriEtiketi, varsayilanDakika } from '@/lib/kategori';

import type { HafifYer, TamYer } from './api';

/** Haritada dokunulan Google yerinin işaret kimliği öneki (öneri `o:`, listedeki `m:` pinlerinden ayrı). */
export const GOOGLE_PIN_ONEKI = 'gy:';

export const googlePinKimligi = (placeId: string) => `${GOOGLE_PIN_ONEKI}${placeId}`;
export const googlePiniMi = (pinId: string) => pinId.startsWith(GOOGLE_PIN_ONEKI);

/**
 * KK4: dokunulan Google yeri haritadaki kendi pinlerimizden biriyse (listedeki satır `o:` ya da listemizdeki yer `m:`) o pinin
 * kimliği — kart açılmaz, mevcut seçim yolu (#920 KK5: pine dokununca o satırın yer kartı) kullanılır. Değilse null. Satır
 * (`o:`) listedeki yer pininden (`m:`) önce gelir.
 */
export function haritadakiPin(placeId: string, pinler: readonly Pick<HaritaPini, 'id'>[]): string | null {
  const satir = `o:${placeId}`;
  const listede = `m:${placeId}`;
  let bulunan: string | null = null;
  for (const p of pinler) {
    if (p.id === satir) return satir;
    if (p.id === listede) bulunan = listede;
  }
  return bulunan;
}

/** KK3 (v33 kartı): Edge Function'dan gelen yerden yer kartının satırı — numarasız, kategori adı `primary_type`'tan. */
export function haritadanKartYeri(yer: Pick<TamYer, 'place_id' | 'ad' | 'lat' | 'lng' | 'primary_type'>): HaritaListeYeri {
  return { place_id: yer.place_id, ad: yer.ad, no: 0, lat: yer.lat, lng: yer.lng, ilce: null, kategori: yer.primary_type, kategoriAdi: kategoriEtiketi(yer.primary_type), primary_type: yer.primary_type };
}

/** Yer ekle'nin mekan paneli ("Ayrıntı") için eldeki hafif veri — `aramaSecimi`'ndeki dönüşümün aynısı (yalnız bellekte). */
export function tamdanHafif(yer: TamYer): HafifYer {
  return { place_id: yer.place_id, ad: yer.ad, lat: yer.lat, lng: yer.lng, primary_type: yer.primary_type, tz: null, puan: yer.puan, puan_sayisi: yer.puan_sayisi, acik: yer.acik, ulke_kodu: null };
}

/** Sihirbazın mekan paneli ("Ayrıntı") ve ekleme girdisi: önerilen mekan biçimi (neden rozeti yok, süre kategoriden). */
export function tamdanOnerilen(yer: TamYer): OnerilenMekan {
  return { place_id: yer.place_id, ad: yer.ad, primary_type: yer.primary_type, lat: yer.lat, lng: yer.lng, puan: yer.puan, puan_sayisi: yer.puan_sayisi, foto_uri: null, neden: null, dakika: varsayilanDakika(yer.primary_type) };
}
