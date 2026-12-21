// #1572 Kur v52 P2 (kanvas `Kur_v52_IlTanitim`): ilin tanıtım sayfası verisi. BO › İl çalışma alanı › Tanıtım'da onaylanan alanlar
// `il_tanitimi_oku(p_il)` RPC'sinden gelir (#1574 B1): yalnız yayındaki il listesinin onaylı alanları; onaylanmamış alan nesnede
// yok. Kapak bu nesnede yok, şehrin BO kapağından (`sehir_kapaklari`, #895).
//
// Ne zaman: Nereye'de vurgulu il satırı için tek istek (il başına), 1 sa önbellek; dokunuşta çoğunlukla hazır. Google'a istek yok.
// RPC henüz yoksa (B1 birleşmeden) ya da düşerse sayfa atlanır: bugünkü akış sürer (KK2).
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** Ayın mevsim işareti (BO `iyi_aylar`; 12 öğe, Ocak'tan başlar). */
export type AyMevsimi = 'kis' | 'ilkbahar' | 'sonbahar' | 'yok';

/** `il_tanitimi_oku` dönüşü; onaylanmamış alan yok. */
export type IlTanitimi = {
  tema?: string[];
  ideal_sure?: { gun: number; not?: string | null };
  bolge?: string;
  havalimani?: string;
  iyi_aylar?: AyMevsimi[];
  mevsim_notu?: string;
  one_cikan?: { id: string; ad: string }[];
};

/** Sayfada çizilen hâli: boş alan `null` (KK2 "alan boşsa satır çıkmaz"). */
export type TanitimSatirlari = {
  tema: string[];
  idealGun: number | null;
  idealNot: string | null;
  bolge: string | null;
  havalimani: string | null;
  mevsimler: Exclude<AyMevsimi, 'yok'>[];
  oneCikan: string[];
};

const dolu = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;

/** Kanvastaki sıra: İlkbahar · Sonbahar · Kış. */
const MEVSIM_SIRASI: Exclude<AyMevsimi, 'yok'>[] = ['ilkbahar', 'sonbahar', 'kis'];

/**
 * KK1–KK2: RPC nesnesinden satırlar. Hiçbir satır dolu değilse `null` (sayfa atlanır). Öne çıkanlar en çok 3. Mevsim notu bu
 * sayfada çizilmez (kanvas; yıl şeridinin altında, #1571 KK2) ve tek başına sayfayı açmaz.
 */
export function tanitimSatirlari(v: IlTanitimi | null | undefined): TanitimSatirlari | null {
  if (!v || typeof v !== 'object') return null;
  const tema = Array.isArray(v.tema) ? v.tema.filter(dolu).map((x) => x.trim()) : [];
  const gun = v.ideal_sure && typeof v.ideal_sure.gun === 'number' && v.ideal_sure.gun > 0 ? Math.round(v.ideal_sure.gun) : null;
  const not = gun !== null && dolu(v.ideal_sure?.not) ? v.ideal_sure!.not!.trim() : null;
  const aylar = Array.isArray(v.iyi_aylar) ? v.iyi_aylar : [];
  const mevsimler = MEVSIM_SIRASI.filter((m) => aylar.includes(m));
  const oneCikan = Array.isArray(v.one_cikan) ? v.one_cikan.map((y) => y?.ad).filter(dolu).map((x) => x.trim()).slice(0, 3) : [];
  const s: TanitimSatirlari = {
    tema,
    idealGun: gun,
    idealNot: not,
    bolge: dolu(v.bolge) ? v.bolge.trim() : null,
    havalimani: dolu(v.havalimani) ? v.havalimani.trim() : null,
    mevsimler,
    oneCikan,
  };
  const bos = !s.tema.length && s.idealGun === null && !s.bolge && !s.havalimani && !s.mevsimler.length && !s.oneCikan.length;
  return bos ? null : s;
}

/** İlin tanıtımı (`ilSlug` = `sehirler.slug`); yoksa, alınamazsa ya da boşsa `null`. */
export function useIlTanitimi(ilSlug: string | null | undefined) {
  return useQuery({
    queryKey: ['il-tanitimi', ilSlug],
    enabled: !!ilSlug,
    staleTime: 60 * 60 * 1000,
    // Hata (B1 #1574 birleşmeden RPC yok, ağ) sayfayı atlatır, akış durmaz; dokunuş yeniden denemeyi beklemesin. Hata önbelleğe
    // veri olarak yazılmaz: sonraki açılış yeniden ister.
    retry: false,
    queryFn: async (): Promise<TanitimSatirlari | null> => {
      const { data, error } = await supabase.rpc('il_tanitimi_oku', { p_il: ilSlug });
      if (error) throw error;
      return tanitimSatirlari(data as IlTanitimi | null);
    },
  });
}
