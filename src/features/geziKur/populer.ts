// #1571 KK1 (UX önerileri kanvası r55 `Kur_v52_Nereye`, not `nKur52`): Nereye'nin boş halindeki "POPÜLER ŞEHİRLER" listesi.
// Şehirler yayındaki rehberli şehirlerden (`useSehirler`, ek istek yok), hazır gezi sayısına göre çoktan aza; eşitlikte ada göre.
// Alt satır ilin öneri kategorilerinden ("Doğa · tarih"; en çok önerisi olan iki kategori). Kanvastaki "2 gün ideal" il tanıtım
// verisi (#1572, P2) gelince eklenir; o zamana kadar yazılmaz. Kategoriler için tek istek (en çok 4 il, kendi tablomuz; Google yok).
import { useQuery } from '@tanstack/react-query';

import { kategoriAdi } from '@/features/icerik/durakTuru';
import { ilEslesmesi } from '@/features/icerik/ilOnerileri';
import { birKezDene } from '@/features/yerler/api';
import { SUZGEC_SIRASI, type IlKategori } from '@/features/yonetim/ilOneri';
import { supabase } from '@/lib/supabase';
import type { Sehir } from '@/lib/tipler';

/** Kanvasta dört satır. */
export const POPULER_SAYISI = 4;

export type PopulerSehir = { sehir: Sehir; il: string | null };

/** Hazır gezi sayısı çoktan aza, eşitlikte Türkçe ad sırası; ilk `POPULER_SAYISI` şehir ve il slug'ı (il listesi yoksa null). */
export function populerSehirler(sehirler: readonly Sehir[] | undefined, n = POPULER_SAYISI): PopulerSehir[] {
  return [...(sehirler ?? [])]
    .sort((a, b) => (b.gezi_sayisi ?? 0) - (a.gezi_sayisi ?? 0) || a.ad.localeCompare(b.ad, 'tr'))
    .slice(0, n)
    .map((sehir) => ({
      sehir,
      il: ilEslesmesi(sehir, sehir.ad)?.slug ?? null,
    }));
}

/**
 * İlin teması: en çok önerisi olan iki kategori ("Doğa · tarih"); eşitlikte kanvas sırası (`SUZGEC_SIRASI`). İkinci kategori
 * küçük harfle (kanvas: "Doğa · göller"). Öneri yoksa null (satırda alt metin yok).
 */
export function ilTemasi(kategoriler: readonly IlKategori[]): string | null {
  const say = new Map<IlKategori, number>();
  for (const k of kategoriler) say.set(k, (say.get(k) ?? 0) + 1);
  const sirali = SUZGEC_SIRASI.filter((k) => say.has(k)).sort((a, b) => say.get(b)! - say.get(a)!);
  if (!sirali.length) return null;
  const [ilk, ikinci] = sirali;
  return ikinci ? `${kategoriAdi(ilk)} · ${kategoriAdi(ikinci).toLocaleLowerCase('tr')}` : kategoriAdi(ilk);
}

/** İl slug'ı → tema. Yalnız verilen illerin yayındaki görünür önerileri (tek istek, 1 sa önbellek). */
export function useIlTemalari(iller: readonly string[]) {
  const anahtar = [...iller].sort();
  return useQuery({
    queryKey: ['il-temalari', ...anahtar],
    enabled: anahtar.length > 0,
    staleTime: 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async (): Promise<Record<string, string | null>> => {
      const { data, error } = await supabase
        .from('il_oneriler')
        .select('il_slug, kategori, il_listeleri!inner(yayinda)')
        .in('il_slug', anahtar)
        .eq('gorunur', true)
        .eq('il_listeleri.yayinda', true);
      if (error) throw error;
      const ile = new Map<string, IlKategori[]>();
      for (const r of (data ?? []) as {
        il_slug: string;
        kategori: IlKategori;
      }[])
        ile.set(r.il_slug, [...(ile.get(r.il_slug) ?? []), r.kategori]);
      return Object.fromEntries(anahtar.map((il) => [il, ilTemasi(ile.get(il) ?? [])]));
    },
  });
}
