// #687 Gezilerim v14 (UX önerileri kanvası › "Gezilerim v14 · ONAYLI": `Gezilerim_v14_Dolu` · `Gezilerim_v14_Bos`, not
// `nGez14`): ekranın saf kuralları. "Bugün" her seyahatin kendi diliminde (`trips.tz`), cihaz saatiyle değil. Hepsi bizim
// veritabanımızdan; Google isteği yok.
import type { ArkadasPaylasimi } from '@/features/arkadaslar/sorgular';
import { bulunmaEki } from '@/features/davet/katilim';
import { davetAlt, type GelenDavet } from '@/features/davet/uygulamaIci';
import { ilkAd } from '@/features/paylasim/baslik';
import { biten, siniflandir } from '@/features/seyahatler/siniflandir';
import { gunFarki } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { ayAdi, tarihAraligi } from '@/lib/takvim';
import type { SeyahatOzet } from '@/lib/tipler';
import { kacinciGun, yerelTarih } from '@/lib/zaman';

/** KK2: en çok bu kadar davet görünür; fazlası "Tüm davetler"de. */
export const DAVET_EN_COK = 2;
/** KK5: Geçmiş'te ilk bu kadar gezi; hepsi "Tümü (N)"de. */
export const GECMIS_EN_COK = 3;

export type GezilerimBolumleri = {
  /** KK3: süren geziler (en geç başlayan önce). */
  simdi: SeyahatOzet[];
  /** KK4: yaklaşan ve planlanan; tarihliler tarih sırasıyla, tarihsizler ("Tarih bekliyor") en sonda. */
  yaklasan: SeyahatOzet[];
  /** KK5: biten gezilerin ilk 3'ü, yeniden eskiye. */
  gecmis: SeyahatOzet[];
  /** KK5: bütün biten gezilerin sayısı ("Tümü (N)"). */
  gecmisToplam: number;
};

export function gezilerimBolumleri(liste: readonly SeyahatOzet[], an: Date = new Date()): GezilerimBolumleri {
  const s = siniflandir([...liste], an);
  const tumGecmis = biten(s);
  return { simdi: s.aktif, yaklasan: [...s.yaklasan, ...s.planlanan], gecmis: tumGecmis.slice(0, GECMIS_EN_COK), gecmisToplam: tumGecmis.length };
}

/** KK6: hiç gezi yoksa boş hal. */
export function bosMu(b: GezilerimBolumleri): boolean {
  return b.simdi.length === 0 && b.yaklasan.length === 0 && b.gecmisToplam === 0;
}

/** KK2: görünen davetler (en çok 2) ve "Tüm davetler" bağlantısı gerekip gerekmediği. */
export function davetleriBol<T>(davetler: readonly T[]): { gorunen: T[]; fazla: boolean } {
  return { gorunen: davetler.slice(0, DAVET_EN_COK), fazla: davetler.length > DAVET_EN_COK };
}

/** KK2: "13–14 Aralık · 2 gün"; tarih yoksa "Tarih belli değil · 2 gün". */
export function davetAltV14(d: Pick<GelenDavet, 'start_date' | 'end_date' | 'gun_sayisi'>): string {
  if (d.start_date && d.end_date) return davetAlt(d);
  return [t('davet.tarihsiz'), d.gun_sayisi > 0 ? t('seyahatlerim.gun', { n: d.gun_sayisi }) : null].filter(Boolean).join(' · ');
}

/** KK3: "{şehir} · N. gün" — gün `trips.tz` ile (ilk gün 1). Süren gezi değilse yalnız şehir. */
export function simdiBasligi(sy: Pick<SeyahatOzet, 'city_label' | 'start_date' | 'end_date' | 'tz'>, an: Date = new Date()): string {
  const n = kacinciGun(sy, an);
  return n ? t('gezilerimV14.simdiBaslik', { sehir: sy.city_label, n }) : sy.city_label;
}

/** KK4: "12 Aralık · 14 gün kaldı" (gün `trips.tz` ile); tarihsizde "Tarih bekliyor". */
export function yaklasanAltV14(sy: Pick<SeyahatOzet, 'start_date' | 'tz'>, an: Date = new Date()): string {
  if (!sy.start_date) return t('gezilerimV14.tarihBekliyor');
  const kalan = gunFarki(yerelTarih(an, sy.tz), sy.start_date);
  const tarih = tarihAraligi(sy.start_date, sy.start_date);
  return kalan > 0 ? t('gezilerimV14.kalan', { tarih, n: kalan }) : tarih;
}

/** KK5: "Kasım · 6 gün" (bu yıldan değilse "Kasım 2025 · 6 gün"); tarihsizde yalnız "Tarihi belli değil". */
export function gecmisAltV14(sy: Pick<SeyahatOzet, 'start_date' | 'end_date' | 'tz'>, buYil?: number): string {
  if (!sy.end_date) return t('seyahatler.tarihBelliDegil');
  const parcalar = [ayAdi(sy.end_date, sy.tz, buYil)];
  if (sy.start_date) parcalar.push(t('seyahatlerim.gun', { n: gunFarki(sy.start_date, sy.end_date) + 1 }));
  return parcalar.join(' · ');
}

/**
 * KK7: "Bu ekiple yine git" — eski gezinin benden başka, misafir olmayan üyeleri (davet yalnız onlara gidebilir; `davet_gonder`
 * misafire yazmaz ve biri tutmazsa hiçbirini yazmaz). Boşsa ekip yok: satırda "Paylaş" kalır.
 */
export function ekipKisileri(sy: Pick<SeyahatOzet, 'members'>, benId: string | null | undefined): string[] {
  return sy.members.filter((m) => m.user_id !== benId && !m.guest).map((m) => m.user_id);
}

export type Yuz = { id: string; ad: string; foto?: string | null };

/**
 * #692 inceleme: yüz rengi kişiye sabit — kimliğin (`user_id`) FNV-1a karması paletin bir rengini seçer; kişi hangi kartta,
 * hangi sırada olursa olsun aynı rengi alır (kanvasta her kişinin rengi her kartta aynı).
 */
export function kisiRengi<T>(id: string, palet: readonly T[]): T {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return palet[(h >>> 0) % palet.length];
}

/** Kart yüzleri: ben önce, adı boş üye atlanır, en çok `n`. */
export function uyeYuzleri(uyeler: readonly { user_id: string; display_name: string }[], benId: string | null | undefined, n: number): Yuz[] {
  return [...uyeler]
    .sort((x, y) => Number(y.user_id === benId) - Number(x.user_id === benId))
    .filter((u) => u.display_name.trim())
    .slice(0, n)
    .map((u) => ({ id: u.user_id, ad: u.display_name.trim() }));
}

export type ArkadasNerede = { id: string; ad: string; foto: string | null; sehir: string };

/** KK6: "Arkadaşların nereye gitti" — akışın (yeniden eskiye) ilk 2 farklı kişisi. Akış boşsa boş (satır gizlenir). */
export function arkadaslarNerede(akis: readonly ArkadasPaylasimi[] | undefined): ArkadasNerede[] {
  const sonuc: ArkadasNerede[] = [];
  for (const p of akis ?? []) {
    if (sonuc.some((x) => x.id === p.paylasan)) continue;
    sonuc.push({ id: p.paylasan, ad: ilkAd(p.paylasan_ad) ?? t('davet.biri'), foto: p.foto, sehir: p.sehir });
    if (sonuc.length === 2) break;
  }
  return sonuc;
}

/** KK6: "Ayşe Mardin'de, Mert Safranbolu'da". */
export function arkadaslarNeredeMetni(kisiler: readonly ArkadasNerede[]): string {
  return kisiler.map((k) => t('gezilerimV14.arkadasNerede', { ad: k.ad, yerde: bulunmaEki(k.sehir) })).join(', ');
}
