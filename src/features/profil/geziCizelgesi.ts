// #869 KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`; not görselin önüne geçer): Profil › Geziler zaman
// çizelgesinin saf hesapları — yıl süzgeci, sıra, tarih rozeti (AY / YY), "Yaklaşan · N gün", kısa tarih aralığı, ilk 3 durak
// adı ve 3 fotoğraf karosu (önce sohbet fotoğrafı, sonra hazır gezi kapağı, sonra gün renkli boş karo; Google fotoğrafı yok).
// Seyahat zamanı gezinin saat diliminden (`trips.tz`, CLAUDE.md), cihaz saatinden değil.
import { trBuyuk } from '@/features/canta/canta';
import { gunFarki } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';
import { AYLAR_KISA, parcala } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { gunRengi } from '@/theme';

import type { ProfilGezisi } from './profilV12';

export type YilSuzgeci = 'tumu' | number;

/** Gezinin yılı: başlangıç tarihinin yılı. */
export const geziYili = (g: Pick<ProfilGezisi, 'start_date'>) => parcala(g.start_date).yil;

/** Süzgeçteki yıllar: gezilerin yılları, yeniden eskiye, tekil. */
export function gezilerYillari(geziler: readonly Pick<ProfilGezisi, 'start_date'>[]): number[] {
  return [...new Set(geziler.map(geziYili))].sort((a, b) => b - a);
}

/** Seçili yıl listede yoksa (ör. o yılın tek gezisi silindi) Tümü. */
export function gecerliYil(secili: YilSuzgeci, yillar: readonly number[]): YilSuzgeci {
  return secili === 'tumu' || yillar.includes(secili) ? secili : 'tumu';
}

/**
 * Zaman çizelgesi sırası: yeniden eskiye (kanvas: Ara 26 yaklaşan en üstte, sonra Eki, Eyl, Nis). Aynı başlangıçta önce geç biten,
 * sonra kimlik (kararlı).
 */
export function cizelgeSirasi<T extends Pick<ProfilGezisi, 'id' | 'start_date' | 'end_date'>>(geziler: readonly T[]): T[] {
  return [...geziler].sort(
    (a, b) => b.start_date.localeCompare(a.start_date) || b.end_date.localeCompare(a.end_date) || a.id.localeCompare(b.id),
  );
}

export function yilaGoreSuz<T extends Pick<ProfilGezisi, 'start_date'>>(geziler: readonly T[], yil: YilSuzgeci): T[] {
  return yil === 'tumu' ? [...geziler] : geziler.filter((g) => geziYili(g) === yil);
}

/** "Yaklaşan · N gün": gezi henüz başlamadıysa (gezinin yerel gününe göre) başlangıca kalan gün; başladıysa ya da bittiyse null. */
export function yaklasanGun(g: Pick<ProfilGezisi, 'start_date' | 'tz'>, an: Date = new Date()): number | null {
  const bugun = yerelTarih(an, g.tz);
  return bugun < g.start_date ? gunFarki(bugun, g.start_date) : null;
}

/** Sol kenardaki tarih rozeti: "ARA" / "26" (Türkçe büyük harf, yılın son iki hanesi). */
export function tarihRozeti(start: string): { ay: string; yil: string } {
  const { yil, ay } = parcala(start);
  return { ay: trBuyuk(AYLAR_KISA[ay - 1]), yil: String(yil % 100).padStart(2, '0') };
}

/** Kartın alt satırındaki kısa aralık: "18–20 Ara", "28 Eki – 2 Kas", "30 Ara 2026 – 2 Oca 2027", tek gün "18 Ara". */
export function kisaAralik(start: string, end: string): string {
  const b = parcala(start);
  const s = parcala(end);
  if (start === end) return `${b.gun} ${AYLAR_KISA[b.ay - 1]}`;
  if (b.yil === s.yil && b.ay === s.ay) return `${b.gun}–${s.gun} ${AYLAR_KISA[b.ay - 1]}`;
  if (b.yil === s.yil) return `${b.gun} ${AYLAR_KISA[b.ay - 1]} – ${s.gun} ${AYLAR_KISA[s.ay - 1]}`;
  return `${b.gun} ${AYLAR_KISA[b.ay - 1]} ${b.yil} – ${s.gun} ${AYLAR_KISA[s.ay - 1]} ${s.yil}`;
}

export type CizelgeDuragi = { place_id: string; primary_type: string | null };

/**
 * Açıklama satırı: ilk 3 durağın adı "Gölcük · Abant · Kökez". Ad bilinmiyorsa (bizim içeriğimizde ya da oturumun önbelleğinde
 * yoksa) kategori ("Müze"); aynı metin iki kez yazılmaz. Durak yoksa null (satır çizilmez).
 */
export function ilkDuraklar(duraklar: readonly CizelgeDuragi[] | undefined, ad: (placeId: string) => string | null): string | null {
  const adlar = [...new Set((duraklar ?? []).slice(0, 3).map((d) => ad(d.place_id) ?? kategoriEtiketi(d.primary_type)))];
  return adlar.length ? adlar.join(t('profilV12.cizelge.ayrac')) : null;
}

export type Karo = { tur: 'foto'; uri: string } | { tur: 'kapak'; uri: string } | { tur: 'bos'; renk: string };
export const KARO_SAYISI = 3;

/**
 * 3 karo, sırayla: önce gezinin sohbet fotoğrafları (imzalı adresi gelenler), sonra hazır gezi kapağı (bir kez), kalan yerler gün
 * renkli boş karo (1., 2., 3. günün rengi).
 */
export function fotoKarolari(g: Pick<ProfilGezisi, 'fotolar' | 'kapak'>, imzali: (yol: string) => string | null): Karo[] {
  const karolar: Karo[] = [];
  for (const yol of g.fotolar ?? []) {
    const uri = imzali(yol);
    if (uri && karolar.length < KARO_SAYISI) karolar.push({ tur: 'foto', uri });
  }
  if (g.kapak && karolar.length < KARO_SAYISI) karolar.push({ tur: 'kapak', uri: g.kapak });
  while (karolar.length < KARO_SAYISI) karolar.push({ tur: 'bos', renk: gunRengi(karolar.length + 1) });
  return karolar;
}
