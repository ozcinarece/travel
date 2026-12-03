// #277 → #361: ana sayfanın hazır gezileri (Keşfet akışı sorgusu) — yalnız bizim hazır gezilerimiz. Kart verisi kendi içerik tablolarımızdan
// (`geziler`, `gezi_gunleri`, `gezi_duraklari` sayısı, `sehirler.ad`); Google'dan ad, fotoğraf, puan ya da saat yok, akışta
// Places çağrısı yok (PRD §7).
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Gezi } from '@/lib/tipler';

import type { Amac } from './amaclar';
import { geziYayinda, sehirGommesi, useYayinSuzgeci, yayinAnahtari } from './yayin';

/**
 * Akış kartı: gezi + günlerin durak sayıları (rota şeridi, 1. günden başlayarak). #1083 KK9: `ilkDuraklar` gezinin ilk durak
 * adları (gün ve durak sırasıyla, en çok `ILK_DURAK_EN_COK`; kendi içerik tablomuzdan, Google'dan değil).
 */
export type AkisGezisi = Gezi & { gunDuraklari: number[]; ilkDuraklar?: string[] };

/** Akışta taşınan ilk durak adı sayısı (Nereye listesindeki hazır gezi kartı en çok 3 gösterir). */
const ILK_DURAK_EN_COK = 3;

type HamGezi = Gezi & {
  gezi_gunleri?: { sira: number; gezi_duraklari?: { count: number }[]; duraklar?: { sira: number; ad: string }[] | null }[] | null;
};

const akisAlanlari = (suz: boolean) =>
  `id, sehir_id, baslik, slug, kapak_url, kapak_atif, ozet, yazar_ad, gun_sayisi, mekan_sayisi, sira, created_at, amaclar, ${sehirGommesi('ad, slug, kapak_url', suz)}, gezi_gunleri(sira, gezi_duraklari(count), duraklar:gezi_duraklari(sira, ad))`;

/** Ham satırdan kart verisi: günler sıraya dizilir, her günün durak sayısı alınır. */
export function akisGezisi(h: HamGezi): AkisGezisi {
  const { gezi_gunleri, ...gezi } = h;
  const gunler = [...(gezi_gunleri ?? [])].sort((a, b) => a.sira - b.sira);
  const gunDuraklari = gunler.map((g) => g.gezi_duraklari?.[0]?.count ?? 0);
  const ilkDuraklar = gunler
    .flatMap((g) => [...(g.duraklar ?? [])].sort((a, b) => a.sira - b.sira))
    .map((d) => d.ad)
    .slice(0, ILK_DURAK_EN_COK);
  return { ...gezi, gunDuraklari, ilkDuraklar };
}

/** Akışın gezileri: sıra, sonra yeni (her açılışta aynı; rastgelelik yok). */
export function useKesfetAkisi(etkin = true) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'kesfet-akisi', ...yayinAnahtari(suz)],
    enabled: etkin,
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      // #881: admin de yalnız yayındaki gezileri görür (BO'da `useYayindakiAkis` kendisi süzer).
      let q = supabase.from('geziler').select(akisAlanlari(suz));
      if (suz) q = geziYayinda(q);
      const { data, error } = await q.order('sira', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return (data as unknown as HamGezi[]).map(akisGezisi);
    },
  });
}

/**
 * #300 KK5 (kanvas 29a, 29h-A): akış çiplerinin amaçları, bu sırayla (veritabanındaki `public.amac_listesi()` ile aynı
 * değerler). "Sana göre" bunların dışında: süzgeç yok.
 */
export { AKIS_AMACLARI, type Amac } from './amaclar';

/** Seçili amaca göre süzgeç; null ("Sana göre") ya da artık boş olan amaç süzmez, sıra korunur. */
export function amacaGore<T extends Pick<Gezi, 'amaclar'>>(geziler: readonly T[], amac: Amac | null): T[] {
  if (!amac) return [...geziler];
  return geziler.filter((g) => g.amaclar?.includes(amac));
}
