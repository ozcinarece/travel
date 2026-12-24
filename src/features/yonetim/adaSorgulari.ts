// #1574 B6b (#1599 Ece kararı B): 3B ada sayfasını BO'dan `ada` kovasına yükleme. RLS: kova herkese açık okunur, yazma ve
// `il_adalari` yalnız admin (migration 20270222100000). Yükleme her seferinde yeni dosyadır (`<il>/<damga>.html`), taslak
// olur; "Yayınla" taslağı yayına alır. Önceki dosyayı (taslak ya da yayın) fonksiyon döndürür, burada kovadan silinir.
//
// Varsayılan *.supabase.co alan adı HTML'i sayfa olarak sunmuyor; dosya `text/plain` yüklenir ve gösterilirken metni
// indirilip yalıtılmış çerçevede (srcdoc) açılır. Uygulamanın nasıl açacağı #1599'da.
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';

export const ADA_KOVA = 'ada';
/** Kova sınırıyla aynı (10 MB). */
export const ADA_EN_BUYUK = 10 * 1024 * 1024;

export type IlAdasi = {
  il_slug: string;
  taslak_yol: string | null;
  taslak_boyut: number | null;
  taslak_at: string | null;
  yayin_yol: string | null;
  yayinlandi_at: string | null;
  onceki_yol: string | null;
};

export const ilAdasiAnahtari = (il: string | undefined) => ['yonetim', 'il-adasi', il] as const;

export function useIlAdasi(il: string | undefined) {
  return useQuery({
    queryKey: ilAdasiAnahtari(il),
    enabled: !!il,
    queryFn: async (): Promise<IlAdasi | null> =>
      (await hataVer(supabase.from('il_adalari').select('*').eq('il_slug', il!).maybeSingle())) as IlAdasi | null,
  });
}

export type AdaDosyaHatasi = 'uzanti' | 'boyut' | 'bos';

/** Seçilen dosyanın kurallara uyup uymadığı (yalnız .html, 1 bayt–10 MB). Saf; testli. */
export function adaDosyasiHatasi(ad: string, boyut: number): AdaDosyaHatasi | null {
  if (!/\.html?$/i.test(ad)) return 'uzanti';
  if (boyut <= 0) return 'bos';
  if (boyut > ADA_EN_BUYUK) return 'boyut';
  return null;
}

/**
 * `<il>/<32 onaltılık>.html`: DB kısıtıyla aynı biçim (6–40 küçük harf/rakam). Kova herkese açık; taslak yolu tahmin
 * edilemesin diye rastgele (UUID, tiresiz).
 */
export function adaDosyaYolu(il: string, uuid: string = globalThis.crypto.randomUUID()): string {
  return `${il}/${uuid.replace(/-/g, '').toLowerCase()}.html`;
}

async function eskiyiSil(yol: string | null) {
  if (!yol) return;
  // Silme düşerse dosya kovada kalır; sayfa yine tek (tablo yalnız yeni yolu gösterir).
  await supabase.storage
    .from(ADA_KOVA)
    .remove([yol])
    .catch(() => {});
}

/** Dosyayı kovaya koyar, taslak olarak kaydeder, önceki taslağı siler. Kayıt düşerse yeni dosya geri silinir. */
export async function adaTaslakYukle(il: string, dosya: Blob, boyut: number): Promise<string> {
  const yol = adaDosyaYolu(il);
  await hataVer(supabase.storage.from(ADA_KOVA).upload(yol, dosya, { contentType: 'text/plain', upsert: false, cacheControl: '31536000' }));
  let eski: string | null;
  try {
    eski = (await hataVer(supabase.rpc('il_adasi_taslak_yaz', { p_il_slug: il, p_yol: yol, p_boyut: boyut }))) as string | null;
  } catch (e) {
    await eskiyiSil(yol);
    throw e;
  }
  await eskiyiSil(eski);
  return yol;
}

/** Taslak → Yayında. Bir önceki yayın dosyası bir yayın daha durur (eski yolu tutan açılış 404 almaz); ondan eskisi silinir. */
export async function adaYayinla(il: string): Promise<void> {
  const eski = (await hataVer(supabase.rpc('il_adasi_yayinla', { p_il_slug: il }))) as string | null;
  await eskiyiSil(eski);
}

/** Önizleme için dosyanın metni (herkese açık adres; içerik türünden bağımsız). */
export function useAdaMetni(yol: string | null) {
  return useQuery({
    queryKey: ['yonetim', 'ada-metni', yol],
    enabled: !!yol,
    // Yollar değişmez: aynı dosya ikinci kez indirilmez (il değiştirip dönünce de).
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async (): Promise<string> => {
      const { data } = supabase.storage.from(ADA_KOVA).getPublicUrl(yol!);
      const yanit = await fetch(data.publicUrl);
      if (!yanit.ok) throw new Error(`ada metni ${yanit.status}`);
      return yanit.text();
    },
  });
}
