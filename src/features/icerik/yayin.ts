// #881: uygulamanın içerik sorguları, admin dahil herkes için yalnız yayındaki içeriği okur. Herkese açık okuma kuralları
// (`geziler_select`, `yerler_select`, `sehirler_select`, `sehir_rehberi_select`) bu şartları zaten koyar; ama `*_admin`
// kuralları admin hesabına bütün satırları açar. Kural burada, tek yerde: her uygulama sorgusu aynı şartı kendisi de koyar.
// BO (`/yonetim`) ve önizlemeleri `TaslakGorunur` ile sarılır; orada süzgeç yok (KK2).
import { createContext, useContext } from 'react';

/** true: taslaklar da görünür (yalnız BO kabuğu verir). Uygulamada her zaman false. */
export const TaslakGorunur = createContext(false);

/** Süzgeç uygulanacak mı: uygulamada evet, BO'da hayır. */
export function useYayinSuzgeci(): boolean {
  return !useContext(TaslakGorunur);
}

/** Sorgu anahtarının sonuna: BO'nun süzgeçsiz sonucu uygulamanınkiyle aynı önbellek kaydına düşmesin. */
export function yayinAnahtari(suz: boolean): string[] {
  return suz ? [] : ['taslak'];
}

/** Gömülü `sehirler(...)`: süzgeçte iç birleşim + `yayin` (şehri yayında olmayan satır düşer). */
export function sehirGommesi(alanlar: string, suz: boolean): string {
  return suz ? `sehirler!inner(${alanlar}, yayin)` : `sehirler(${alanlar})`;
}

// PostgREST süzgeç zinciri (tipsiz istemci; yalnız kullandığımız iki yöntem).
type Suzgecli = {
  eq(sutun: string, deger: unknown): Suzgecli;
  or(kosul: string, secenek?: { referencedTable?: string }): Suzgecli;
};

/** `geziler_select` ile aynı şart: yayında, yayın anı gelmiş. `tablo`: gömülü `geziler` için (ör. şehirdeki gezi sayısı). */
export function geziYayinda<Q>(q: Q, { tablo, simdi = new Date(), sehirle = true }: { tablo?: string; simdi?: Date; sehirle?: boolean } = {}): Q {
  const on = tablo ? `${tablo}.` : '';
  let s = (q as unknown as Suzgecli)
    .eq(`${on}yayin`, true)
    .or(`yayin_at.is.null,yayin_at.lte.${simdi.toISOString()}`, tablo ? { referencedTable: tablo } : undefined);
  // Şehri yayında: select'te `sehirGommesi(…, true)` olmalı.
  if (sehirle) s = s.eq(`${on}sehirler.yayin`, true);
  return s as unknown as Q;
}

/** `yerler_select` ile aynı şart: yayında, şehri yayında (select'te `sehirGommesi(…, true)`). */
export function yerYayinda<Q>(q: Q): Q {
  return (q as unknown as Suzgecli).eq('yayin', true).eq('sehirler.yayin', true) as unknown as Q;
}

/** `sehirler_select` ile aynı şart. */
export function sehirYayinda<Q>(q: Q): Q {
  return (q as unknown as Suzgecli).eq('yayin', true) as unknown as Q;
}
