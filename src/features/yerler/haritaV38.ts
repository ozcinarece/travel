// #1020 Harita v38 (UX önerileri kanvası r48 `Harita_v38_TumYerler` · `Harita_v38_Liste`, not `nHarita38`): Yer ekle ve sihirbaz
// listesinde önerilerimizin altındaki "Yakındaki diğer yerler" bölümünün saf kuralları — isteğin alanı (KK7: seçili bölgenin
// merkezi ve yarıçapı), sekme (KK6, eşleme tek yerde: `supabase/functions/_shared/digerYerler.ts`), tekrar süzgeci (KK8),
// satır alt metni (KK5: "tür · otele km") ve tembel yükleme eşiği (KK7: liste o bölüme kaydırılınca).
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';
import { mesafeMetni } from '@/lib/mesafe';

import { digerEslemesi, digerSekmesindeMi } from '../../../supabase/functions/_shared/digerYerler';

import type { DigerAlani, DigerYer } from './api';
import type { Bolge, V24Yer } from './haritaV24';

// ---------------------------------------------------------------- KK7 alan

/** Yarıçap sınırları (m): bölgenin yerlerini kapsar + pay; sunucu da 100 m – 15 km arasına sıkıştırır. */
export const DIGER_EN_AZ_M = 1000;
export const DIGER_EN_COK_M = 15_000;
const DIGER_PAY_M = 500;

const konumlu = <T extends { lat: number | null; lng: number | null }>(y: T): y is T & Konum => typeof y.lat === 'number' && typeof y.lng === 'number';

/**
 * KK7: bölüm isteğinin alanı — seçili bölge hapının (`tum` = bütün il) BÜTÜN yerlerinin (sekmeye göre süzülmemiş; sekme
 * değişince alan aynı kalsın) ağırlık merkezi ve en uzak yere uzaklık + 500 m (1–15 km). Elle gezinmede ya da il listesi
 * yokken (bölge yok) null: bölüm yok. Anahtar merkez (~10 m) ve yarıçapla: aynı bölge aynı anahtar.
 */
export function digerAlani(p: { yerler: readonly V24Yer[]; bolgeler: readonly Bolge[]; seciliBolge: string; elle: boolean; ilVar: boolean }): DigerAlani | null {
  if (p.elle || !p.ilVar) return null;
  const bolge = p.seciliBolge === 'tum' ? null : p.bolgeler.find((b) => b.id === p.seciliBolge);
  if (p.seciliBolge !== 'tum' && !bolge) return null;
  const ids = bolge ? new Set(bolge.yerler) : null;
  const noktalar = p.yerler.filter((y) => (!ids || ids.has(y.place_id)) && konumlu(y)) as (V24Yer & Konum)[];
  if (noktalar.length === 0) return null;
  const merkez = { lat: noktalar.reduce((a, y) => a + y.lat, 0) / noktalar.length, lng: noktalar.reduce((a, y) => a + y.lng, 0) / noktalar.length };
  const uzak = Math.max(...noktalar.map((y) => mesafeM(merkez, y)));
  const yaricapM = Math.round(Math.min(DIGER_EN_COK_M, Math.max(DIGER_EN_AZ_M, uzak + DIGER_PAY_M)));
  return { anahtar: `${merkez.lat.toFixed(4)},${merkez.lng.toFixed(4)},${yaricapM}`, merkez, yaricapM };
}

// ---------------------------------------------------------------- KK6 sekme

/** KK6: istemci sekmesi → istek sekmesi (`hepsi` ya da il kategorisi); bölümü olmayan sekmede (Manzara, Aktivite) null. */
export function digerSekmesi(kategori: IlSekmesi): string | null {
  const sekme = kategori ?? 'hepsi';
  return digerEslemesi(sekme) ? sekme : null;
}

// ---------------------------------------------------------------- KK8 tekrar yok

/**
 * KK6 · KK8: bölgenin tek cevabından (bütün türler) seçili sekmenin satırları — sekmeye girmeyen birincil tip düşer (eşleme tek
 * yerde, `digerSekmesindeMi`); önerilerimizde (`oneriler`: bu ekranın bütün öneri kimlikleri, sekmeden bağımsız) ya da listede
 * olan yer çıkmaz; aynı yer iki kez gelmez. Sıra (Google popülerliği) korunur. Sekme yoksa (bölümsüz sekme) boş.
 */
export function digerSatirlari(yerler: readonly DigerYer[], sekme: string | null, oneriler: ReadonlySet<string>, listede: (placeId: string) => boolean): DigerYer[] {
  if (!sekme) return [];
  const goruldu = new Set<string>();
  return yerler.filter((y) => {
    if (!y.place_id || goruldu.has(y.place_id) || oneriler.has(y.place_id) || listede(y.place_id)) return false;
    if (!digerSekmesindeMi(sekme, y.primary_type)) return false;
    goruldu.add(y.place_id);
    return true;
  });
}

// ---------------------------------------------------------------- KK5 satır metni

/**
 * KK5 (kanvas `Harita_v38_Liste`): "Müze · otele 1 km" — tür birincil tipten (Türkçe etiket), uzaklık kuş uçuşu (1 km altı
 * "450 m"); süre yok. Otel yoksa "merkeze X km", hedef yoksa yalnız tür.
 */
export function digerAltMetni(y: DigerYer, otel: Konum | null, merkez: Konum | null): string {
  const parcalar = [kategoriEtiketi(y.primary_type)];
  const hedef = otel ?? merkez;
  if (hedef) {
    const m = mesafeM(hedef, y);
    if (m < 950) parcalar.push(t(otel ? 'kesfet.v24.oteleMesafe' : 'kesfet.v24.merkezeMesafe', { mesafe: mesafeMetni(m) }));
    else parcalar.push(t(otel ? 'kesfet.v18.oteleKm' : 'kesfet.v18.merkezeKm', { km: Math.round(m / 1000) }));
  }
  return parcalar.join(' · ');
}

// ---------------------------------------------------------------- KK7 tembel yükleme

/**
 * KK7: bölümün kaydırma eşiği — liste bu konuma (`kaydirma` ≥ eşik) varınca ayraç listenin görünen alanına girmiştir ve bölüm
 * istenir. Eşik = ayracın liste içeriğindeki üstü (`ayracY`) − listenin görünen yüksekliği (`gorunenH`); ≤ 0 ise liste kaymadan
 * görünüyor. Denetim yok (null): bölüm zaten istendi, ayraç ölçülmedi, sayfa kısa yükseklikte (yalnız başlık görünür) ya da yer
 * kartı açık.
 */
export function digerEsigi(p: { istendi: boolean; hal: 'kisa' | 'yarim' | 'tam'; kartAcik: boolean; ayracY: number | null; gorunenH: number }): number | null {
  if (p.istendi || p.hal === 'kisa' || p.kartAcik || p.ayracY === null || p.gorunenH <= 0) return null;
  return p.ayracY - p.gorunenH;
}

/**
 * KK7 (inceleme düzeltmesi): ayracın liste içeriğindeki üstü. Bölüm FlatList'in altlığıdır ve listenin kendi sarmalayıcısında
 * durur (kendi `layout.y`'si hep 0); yeri içerik yüksekliğinden: içerik − alt pay (dolgu) − bölümün yüksekliği. Ölçülmeden null.
 */
export function digerAyracY(p: { icerikH: number; altPay: number; bolumH: number }): number | null {
  if (p.icerikH <= 0 || p.bolumH <= 0) return null;
  return Math.max(0, p.icerikH - p.altPay - p.bolumH);
}

/**
 * Başlığın sağındaki "+ yakındaki her yer": bölüm yüklenirken ve doluyken; boş ya da hatalıyken yazmaz (kanvasta yalnız dolu
 * hal çizili, `Harita_v38_TumYerler`).
 */
export function digerBaslikGorunur(durum: 'bekliyor' | 'hata' | 'hazir', satirSayisi: number): boolean {
  return durum === 'bekliyor' || (durum === 'hazir' && satirSayisi > 0);
}
