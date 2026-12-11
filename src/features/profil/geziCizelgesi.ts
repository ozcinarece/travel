// #869 KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`): Profil › Geziler zaman çizelgesinin saf hesapları ve
// verisi. Yıl süzgeci, tarih rozeti (AY / YY), "Yaklaşan · N gün", ilk 3 durak adı, 3 karo (sohbet fotoğrafı → #895 tek kapak
// kuralı: hazır gezi kapağı, yoksa şehrin BO kapağı → gün renkli boş karo), "N durak · tarih aralığı". Tarihler seyahatin saat
// dilimiyle (`trips.tz`), cihaz saatiyle değil.
//
// Google'a etki: istek yok (#893 Ürün kararı, maliyet). Durak adı yalnız bizim içeriğimizden (`icerik_mekan_bilgileri`) ve oturumda
// başka ekranın zaten aldığı places-light önbelleğinden; ikisinde de olmayan durak satırda atlanır. Google fotoğrafı yok:
// fotoğraflar kendi `sohbet` kovamızdan (imzalı adres).
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useIcerikMekanDb } from '@/features/icerik/mekanBilgileri';
import { kapakSec, type SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { hafifOnbellek } from '@/features/yerler/api';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { AYLAR_KISA, parcala } from '@/lib/takvim';
import { kacinciGun, yerelTarih } from '@/lib/zaman';
import { gunRengi } from '@/theme';

import type { ProfilGezisi } from './profilV12';

/** Kartta en çok 3 karo ve 3 durak adı. */
export const KARO_SAYISI = 3;

/** Yıl süzgeci: "Tümü" ya da bir yıl. */
export type YilSuzgeci = 'tumu' | number;

/** Gezinin yılı: başlangıç tarihinin yılı (yerel tarih, `YYYY-MM-DD`). */
export const geziYili = (g: Pick<ProfilGezisi, 'start_date'>) => parcala(g.start_date).yil;

/** Zaman çizelgesi sırası: yeniden eskiye (gelecek geziler üstte), eşitlikte bitiş, sonra kimlik. */
export function cizelgeSirasi(geziler: readonly ProfilGezisi[]): ProfilGezisi[] {
  return [...geziler].sort((a, b) => b.start_date.localeCompare(a.start_date) || b.end_date.localeCompare(a.end_date) || a.id.localeCompare(b.id));
}

/** Süzgeçteki yıllar: gezilerin yılları, yeniden eskiye, tekil. */
export function yillar(geziler: readonly ProfilGezisi[]): number[] {
  return [...new Set(geziler.map(geziYili))].sort((a, b) => b - a);
}

export function yilaGore(geziler: readonly ProfilGezisi[], suzgec: YilSuzgeci): ProfilGezisi[] {
  return suzgec === 'tumu' ? [...geziler] : geziler.filter((g) => geziYili(g) === suzgec);
}

/** Tarih rozeti: Türkçe büyük harfle kısa ay ("ARA", "EKİ") ve yılın son iki hanesi ("26"). */
export function tarihRozeti(baslangic: string): { ay: string; yil: string } {
  const { yil, ay } = parcala(baslangic);
  return { ay: AYLAR_KISA[ay - 1].replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase(), yil: String(yil).slice(-2).padStart(2, '0') };
}

/** Gelecek gezide başlangıca kalan gün (seyahatin saat diliminde); başladıysa ya da bittiyse null. */
export function yaklasanGun(g: Pick<ProfilGezisi, 'start_date' | 'tz'>, an: Date = new Date()): number | null {
  const bugun = yerelTarih(an, g.tz);
  if (bugun >= g.start_date) return null;
  const gun = (Date.parse(`${g.start_date}T00:00:00Z`) - Date.parse(`${bugun}T00:00:00Z`)) / 86_400_000;
  return Math.round(gun);
}

/** #898 KK2: başlamış ve bitmemiş gezide kaçıncı gün (1'den; seyahatin saat diliminde, `trips.tz`); değilse null. */
export function surenGun(g: Pick<ProfilGezisi, 'start_date' | 'end_date' | 'tz'>, an: Date = new Date()): number | null {
  return kacinciGun(g, an);
}

/**
 * Kartın üstündeki etiket (aynı hap): gelecek gezide "Yaklaşan · N gün", süren gezide "Bugün · N. gün" (#898 KK2), geçmişte
 * yok.
 */
export function geziEtiketi(g: Pick<ProfilGezisi, 'start_date' | 'end_date' | 'tz'>, an: Date = new Date()): string | null {
  const kalan = yaklasanGun(g, an);
  if (kalan !== null) return t('profilV12.cizelge.yaklasan', { n: kalan });
  const gun = surenGun(g, an);
  return gun !== null ? t('profilV12.cizelge.bugun', { n: gun }) : null;
}

/** Kısa tarih aralığı (kanvas "18–20 Ara"): aynı ay "18–20 Ara", farklı ay "28 Eki – 2 Kas", farklı yıl yıllı; tek gün "18 Ara". */
export function kisaTarihAraligi(baslangic: string, bitis: string): string {
  const b = parcala(baslangic);
  const s = parcala(bitis);
  if (baslangic === bitis) return `${b.gun} ${AYLAR_KISA[b.ay - 1]}`;
  if (b.yil === s.yil && b.ay === s.ay) return `${b.gun}–${s.gun} ${AYLAR_KISA[b.ay - 1]}`;
  if (b.yil === s.yil) return `${b.gun} ${AYLAR_KISA[b.ay - 1]} – ${s.gun} ${AYLAR_KISA[s.ay - 1]}`;
  return `${b.gun} ${AYLAR_KISA[b.ay - 1]} ${b.yil} – ${s.gun} ${AYLAR_KISA[s.ay - 1]} ${s.yil}`;
}

/** Kartın başlığı: gezinin adı, yoksa şehri. */
export const geziBasligi = (g: Pick<ProfilGezisi, 'ad' | 'sehir'>) => g.ad?.trim() || g.sehir;

/** Alt satır: "7 durak · 18–20 Ara". */
export function geziAltSatiri(g: Pick<ProfilGezisi, 'durak_sayisi' | 'start_date' | 'end_date'>): string {
  return t('profilV12.cizelge.altSatir', { n: g.durak_sayisi, tarih: kisaTarihAraligi(g.start_date, g.end_date) });
}

/** Açıklama satırı: ilk 3 durağın bilinen adları "Gölcük · Abant · Kökez"; adı bilinmeyen durak atlanır, hiçbiri yoksa null. */
export function durakSatiri(duraklar: readonly string[] | undefined, ad: (placeId: string) => string | null): string | null {
  const adlar = (duraklar ?? [])
    .slice(0, KARO_SAYISI)
    .map(ad)
    .filter((x): x is string => !!x);
  return adlar.length ? adlar.join(t('profilV12.cizelge.ayrac')) : null;
}

/**
 * #895 KK2: kartın kapak karosu — tek kapak kuralı (`kapakSec`): gezinin kendi kapağı (hazır geziden kurulduysa o gezinin
 * kapağı), yoksa şehrin BO kapağı (taslak şehir dahil, `useSehirKapaklari`; eşleşme `sehirEslestir`, adla), yoksa null (gün
 * renkli boş karo). Sohbet fotoğrafları bundan önce gelir (`karolar`). Google fotoğrafı yok; atıf kartta değil (KK4).
 */
export function cizelgeKapagi(
  g: Pick<ProfilGezisi, 'kapak' | 'sehir' | 'kapak_sehir'>,
  sehirler: readonly SehirKapagi[] | undefined,
): string | null {
  return kapakSec({ kapak_url: g.kapak }, { ad: g.sehir, yakinSehirId: g.kapak_sehir }, sehirler)?.url ?? null;
}

/**
 * #895: kapak karosu, gezinin sohbet fotoğraflarının adresleri gelene kadar gösterilmez (yoksa kapak 1. karoya oturur,
 * fotoğraflar gelince kayardı). Adres alınamayan fotoğraf beklenmez.
 */
export function fotoBekleniyor(yollar: readonly string[] | undefined, adres: (yol: string) => string | null | undefined): boolean {
  return (yollar ?? []).some((y) => adres(y) === undefined);
}

export type Karo = { tur: 'foto'; uri: string } | { tur: 'kapak'; uri: string } | { tur: 'bekliyor' } | { tur: 'bos'; renk: string };

/**
 * 3 karo: önce gezinin sohbet fotoğrafları (imzalı adresi gelenler), boş kalan ilk yere kapak (`cizelgeKapagi`), kalanlar gün
 * renkli boş karo (1., 2., 3. günün rengi). Google fotoğrafı yok.
 * #1050 KK3: kapak yokken şehir kapakları listesi hâlâ yükleniyorsa (`kapakBekleniyor`) kapağın gireceği karo `bekliyor`
 * (nötr zemin, tonsuz); liste gelince bir kez kapağa ya da (kapak yoksa) gün tonuna geçer. Diğer boş karolar hep tonlu.
 */
export function karolar(fotoAdresleri: readonly string[], kapak: string | null | undefined, kapakBekleniyor = false): Karo[] {
  const sonuc: Karo[] = fotoAdresleri.slice(0, KARO_SAYISI).map((uri) => ({ tur: 'foto', uri }));
  if (kapak && sonuc.length < KARO_SAYISI) sonuc.push({ tur: 'kapak', uri: kapak });
  else if (!kapak && kapakBekleniyor && sonuc.length < KARO_SAYISI) sonuc.push({ tur: 'bekliyor' });
  while (sonuc.length < KARO_SAYISI) sonuc.push({ tur: 'bos', renk: gunRengi(sonuc.length + 1) });
  return sonuc;
}

/**
 * Sohbet fotoğraflarının imzalı adresleri (kova yalnız üyeye açık; sunucu yalnız üyesi olunan gezinin yolunu döner). Bütün
 * yollar tek istekte; adresi alınamayan fotoğraf yok sayılır (karo kapağa ya da boşa düşer). Dönen işlev: adres; alınamadıysa
 * null; cevap henüz gelmediyse undefined (#895: o gezide kapak beklenir, fotoğraflar gelince kayma olmasın).
 */
export function useSohbetFotolari(yollar: readonly string[]) {
  const sirali = useMemo(() => [...new Set(yollar)].sort(), [yollar]);
  const q = useQuery({
    queryKey: ['sohbet-fotolari', sirali],
    enabled: sirali.length > 0,
    staleTime: 50 * 60 * 1000,
    retry: false,
    placeholderData: (onceki) => onceki,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('sohbet').createSignedUrls(sirali, 60 * 60);
      if (error) throw error;
      const harita = new Map<string, string>();
      for (const r of data ?? []) if (r.path && r.signedUrl && !r.error) harita.set(r.path, r.signedUrl);
      return harita;
    },
  });
  // Önceki anahtarın verisi (placeholder) bu yolu bilmiyorsa ya da cevap hiç gelmediyse: bekleniyor.
  const bekliyor = !q.isError && (!q.data || q.isPlaceholderData);
  return (yol: string): string | null | undefined => q.data?.get(yol) ?? (bekliyor ? undefined : null);
}

/**
 * Durak adları İSTEK ATILMADAN (#893): bizim içeriğimiz, sonra oturumdaki places-light önbelleği (başka ekranın aldığı). İkisinde
 * de yoksa null (durak satırda atlanır). Çevrimdışıyken yalnız bizim içeriğimiz (`useBilinenMekanlar` gibi).
 */
export function useDurakAdlari(geziler: readonly ProfilGezisi[], cevrimdisi: boolean): (placeId: string) => string | null {
  const ids = useMemo(() => [...new Set(geziler.flatMap((g) => (g.duraklar ?? []).slice(0, KARO_SAYISI)))], [geziler]);
  const db = useIcerikMekanDb(ids);
  return (id) => db.data?.get(id)?.ad ?? (cevrimdisi ? null : (hafifOnbellek.oku(id)?.ad ?? null));
}
