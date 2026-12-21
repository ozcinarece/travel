// #1574 B2a: BO › İl çalışma alanı › Yerler — Supabase okuma/yazma. RLS: `il_oneriler` taslağını ve gizli satırlarını yalnız
// admin okur ve yazar (#401). Fotoğraf adayları ve onay mantığı #1318/#1331'den (`yerFotoSorgulari`), yeniden yazılmaz.
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { ilSatiri, type IlYeri, type YerDurumu } from './ilCalisma';
import type { IlgiAlani, TanitimAlani, TanitimSatiri } from './ilOnaylar';
import { IL_LISTELERI } from './ilOneriSorgulari';
import type { IlgiAlaniEslemeli, IlgiEslemesi } from './ornekPlan';

/** `IL_LISTELERI` önekiyle: il önerileri sayfasının yazmaları da bunu tazeler (iki sayfa birleşene kadar ikisi de durur). */
export const ilYerleriAnahtari = (slug: string | undefined) => [...IL_LISTELERI, 'il-calisma', 'yerler', slug] as const;

// PRD §7: Google'dan yalnız place_id ve primary_type; ad Ece'nin (ya da Rehber'in) yazdığı içerik metni.
const ALANLAR =
  'id, il_slug, sira, ad, kategori, amaclar, ilce, merkeze_km, neden, place_id, osm, gorunur, durum, foto_url, foto_atif, konum_dogrulanamadi';

/** İlin BÜTÜN yerleri (öneri, aday, yeni, elendi), listedeki sırayla. */
export function useIlYerleri(slug: string | undefined) {
  return useQuery({
    queryKey: ilYerleriAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.from('il_oneriler').select(ALANLAR).eq('il_slug', slug!).order('sira'))) as IlYeri[],
  });
}

/** Durum düğmeleri (Öneri · Aday bırak · Ele): yalnız `yer_durumu` yazılır; `gorunur` tetikleyiciyle türer (#1578). */
export async function yerDurumuYaz(id: string, durum: YerDurumu): Promise<void> {
  await hataVer(supabase.from('il_oneriler').update({ yer_durumu: durum }).eq('id', id));
}

/** İl listesi (`/yonetim/il-calisma`): il başına satır, yerlerin yalnız durumu gömülü (il başına tek üst satır, 81 il). */
export function useIlCalismaListesi() {
  return useQuery({
    queryKey: [...IL_LISTELERI, 'il-calisma', 'liste'] as const,
    queryFn: async () => {
      const satirlar = (await hataVer(supabase.from('il_listeleri').select('il_slug, il, yayinda, il_oneriler(durum)').order('il'))) as unknown as Parameters<
        typeof ilSatiri
      >[0][];
      return satirlar.map(ilSatiri);
    },
  });
}

// ── #1574 B2b Onaylar ────────────────────────────────────────────────────────────────────────────────────────────────────
// Tanıtım ve ilgi alanı tabloları yalnız admin (RLS, #1578). Uygulama onaylı değeri `il_tanitimi_oku` / `il_ilgi_alanlari_oku`
// ile okur; yayındaki ilde onay hemen, taslak ilde "Uygulamada yayınla" ile geçer.

export const ilTanitimAnahtari = (slug: string | undefined) => [...IL_LISTELERI, 'il-calisma', 'tanitim', slug] as const;
export const ilIlgiAnahtari = (slug: string | undefined) => [...IL_LISTELERI, 'il-calisma', 'ilgi', slug] as const;

export function useIlTanitim(slug: string | undefined) {
  return useQuery({
    queryKey: ilTanitimAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.from('il_tanitim').select('alan, taslak, onayli, kaynaklar').eq('il_slug', slug!))) as TanitimSatiri[],
  });
}

/** İlin ilgi alanları, her birinde plana girebilen yer sayısı (Onaylar satırındaki "n yer"). */
export function useIlIlgiAlanlari(slug: string | undefined) {
  return useQuery({
    queryKey: ilIlgiAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => {
      const satirlar = (await hataVer(
        supabase
          .from('il_ilgi_alanlari')
          .select('id, sira, ad, aciklama, acik, durum, il_ilgi_alani_yerleri(il_oneriler(durum))')
          .eq('il_slug', slug!)
          .order('sira'),
      )) as unknown as (Omit<IlgiAlani, 'yer_sayisi'> & { il_ilgi_alani_yerleri: { il_oneriler: { durum: string } | null }[] | null })[];
      // Sayı uygulamanınkiyle aynı (`il_ilgi_alanlari_oku`): yalnız öneri ve aday yerler; yeni ve elendi sayılmaz.
      return satirlar.map(
        ({ il_ilgi_alani_yerleri, ...a }): IlgiAlani => ({
          ...a,
          yer_sayisi: (il_ilgi_alani_yerleri ?? []).filter((e) => e.il_oneriler?.durum === 'oneri' || e.il_oneriler?.durum === 'aday').length,
        }),
      );
    },
  });
}

/**
 * Tanıtım alanını onaylar. "Onayla": taslak onaylı olur. "Düzenle" sonrası: Ece'nin yazdığı değer hem taslak hem onaylı
 * olur (alan bekleyenden düşer; yeniden araştırma yalnız taslağı yazar, onaylıyı ezmez).
 */
export async function tanitimOnayla(slug: string, alan: TanitimAlani, deger: unknown, duzenlendi: boolean): Promise<void> {
  const alanlar = duzenlendi ? { taslak: deger, onayli: deger } : { onayli: deger };
  await hataVer(supabase.from('il_tanitim').update(alanlar).eq('il_slug', slug).eq('alan', alan));
}

/** İlgi alanı: Onayla → `durum = 'onayli'`; Reddet → `acik = false` (kayıt durur, uygulamaya çıkmaz; İlgi alanları sekmesinden açılabilir). */
export async function ilgiAlaniKarar(id: string, karar: 'onay' | 'ret'): Promise<void> {
  await hataVer(supabase.from('il_ilgi_alanlari').update(karar === 'onay' ? { durum: 'onayli' } : { acik: false }).eq('id', id));
}

// ── #1574 B4 İlgi alanları ve örnek plan ─────────────────────────────────────────────────────────────────────────────────
// Önek `ilIlgiAnahtari`: Onaylar'daki karar ve buradaki aç/kapa birbirini tazeler.

/** İlgi alanları yer eşlemesiyle (öncelik, sıra); örnek plan bunlardan ve `useIlYerleri`'nden anında hesaplanır. */
export function useIlIlgiEslemeleri(slug: string | undefined) {
  return useQuery({
    queryKey: [...ilIlgiAnahtari(slug), 'esleme'] as const,
    enabled: !!slug,
    queryFn: async () => {
      const satirlar = (await hataVer(
        supabase
          .from('il_ilgi_alanlari')
          .select('id, sira, ad, aciklama, acik, durum, il_ilgi_alani_yerleri(oneri_id, oncelik, sira)')
          .eq('il_slug', slug!)
          .order('sira'),
      )) as unknown as (Omit<IlgiAlaniEslemeli, 'yerler'> & { il_ilgi_alani_yerleri: IlgiEslemesi[] | null })[];
      return satirlar.map(({ il_ilgi_alani_yerleri, ...a }): IlgiAlaniEslemeli => ({ ...a, yerler: il_ilgi_alani_yerleri ?? [] }));
    },
  });
}

export type PlanKurali = { id: string; sira: number; tur: 'ilce_kumesi' | 'mevsim_kapanisi' | 'yemek' | 'otel_ussu' | 'diger'; metin: string };

export const ilPlanKurallariAnahtari = (slug: string | undefined) => [...IL_LISTELERI, 'il-calisma', 'plan-kurallari', slug] as const;

/** İlin plan kuralları (yalnız admin, #1578); İlgi alanları sekmesinde okunur. */
export function useIlPlanKurallari(slug: string | undefined) {
  return useQuery({
    queryKey: ilPlanKurallariAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.from('il_plan_kurallari').select('id, sira, tur, metin').eq('il_slug', slug!).order('sira'))) as PlanKurali[],
  });
}

/** Soru 1'de göster / gösterme: yalnız `acik`. Onaylar'da reddedilen alan buradan açılınca Onaylar'a geri düşer (durum değişmez). */
export async function ilgiAlaniAcikYaz(id: string, acik: boolean): Promise<void> {
  await hataVer(supabase.from('il_ilgi_alanlari').update({ acik }).eq('id', id));
}
