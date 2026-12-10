// #1318 KK3: il önerilerinin fotoğraf adayları — Supabase okuma/yazma. RLS: `yer_foto_onerileri` ve `kapak-aday` kovası yalnız
// admin. Desen kapak önerisiyle aynı (kapakOneriSorgulari): önizleme imzalı adresle; "Onayla" dosyayı `icerik/kapak/oneri/<yol>`a
// kopyalar, sonra tek işlemde fotoğraf + atıf öneri satırına yazılır.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { ADAY_KOVA, onayKapakUrl, onayYolu, oneriSirasi, type KapakOnerisi } from './kapakOneri';
import { IMZALI_SORGU, imzaliAdresler } from './kapakOneriSorgulari';

export const YER_FOTO_ADAYLARI = ['yonetim', 'yer-foto-adaylari'] as const;
export const yerFotoAdaylariAnahtari = (il: string | undefined) => [...YER_FOTO_ADAYLARI, il] as const;

/** Bir öneri yerinin bekleyen adayları (BO kartı). */
export type YerFotoBekleyen = { oneri_id: string; ad: string; sira: number; adaylar: KapakOnerisi[] };

type Satir = KapakOnerisi & { oneri_id: string; il_oneriler: { ad: string; sira: number } | null };

/** Satırları yere göre toplar: listedeki sırayla, her yerin adayları hattın sırasıyla. Saf; testli. */
export function yereGoreTopla(satirlar: Satir[]): YerFotoBekleyen[] {
  const yerler = new Map<string, YerFotoBekleyen>();
  for (const { oneri_id, il_oneriler, ...aday } of satirlar) {
    if (!il_oneriler) continue;
    const y = yerler.get(oneri_id) ?? { oneri_id, ad: il_oneriler.ad, sira: il_oneriler.sira, adaylar: [] };
    y.adaylar.push(aday);
    yerler.set(oneri_id, y);
  }
  return [...yerler.values()].map((y) => ({ ...y, adaylar: oneriSirasi(y.adaylar) })).sort((a, b) => a.sira - b.sira);
}

export function useYerFotoAdaylari(il: string | undefined) {
  return useQuery({
    queryKey: yerFotoAdaylariAnahtari(il),
    enabled: !!il,
    ...IMZALI_SORGU,
    queryFn: async (): Promise<{ yerler: YerFotoBekleyen[]; adresler: Record<string, string> }> => {
      const satirlar = (await hataVer(
        supabase
          .from('yer_foto_onerileri')
          .select('id, oneri_id, sira, yol, kaynak, sayfa_url, lisans, yazar, atif, created_at, il_oneriler!inner(ad, sira, il_slug)')
          .eq('durum', 'bekliyor')
          .eq('il_oneriler.il_slug', il!),
      )) as unknown as Satir[];
      const yerler = yereGoreTopla(satirlar);
      return { yerler, adresler: await imzaliAdresler(yerler.flatMap((y) => y.adaylar.map((a) => a.yol))) };
    },
  });
}

/** "Onayla": kopya + `yer_foto_onayla` (fotoğraf + atıf öneri satırına; aynı yerin diğer adayları reddedilir). */
export async function yerFotoOnayla(a: KapakOnerisi): Promise<void> {
  const hedefYol = onayYolu(a.yol);
  const { error } = await supabase.storage.from(ADAY_KOVA).copy(a.yol, hedefYol, { destinationBucket: 'icerik' });
  const yeniKopya = !error;
  if (error && !/exist/i.test(error.message ?? '')) throw error;
  try {
    await hataVer(supabase.rpc('yer_foto_onayla', { p_id: a.id, p_foto_url: onayKapakUrl(a.yol) }));
  } catch (e) {
    // Onay yazılamadıysa bu çağrının koyduğu kopya geri alınır (herkese açık kovada sahipsiz dosya kalmasın).
    if (yeniKopya) await supabase.storage.from('icerik').remove([hedefYol]).catch(() => {});
    throw e;
  }
}

/** "Hepsini reddet": yerin bekleyen bütün adayları. Sonraki aday aramasında bu dosyalar gelmez, yenileri gelir. */
export async function yerFotoAdaylariniReddet(oneriId: string): Promise<void> {
  await hataVer(supabase.from('yer_foto_onerileri').update({ durum: 'reddedildi' }).eq('oneri_id', oneriId).eq('durum', 'bekliyor'));
}

export function useYerFotoYenile() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: YER_FOTO_ADAYLARI }), [qc]);
}
