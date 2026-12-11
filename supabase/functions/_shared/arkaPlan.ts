// #1375 KK2: cevabı bekletmeyen yazım (ör. route-legs walk_cache önbelleği). Yazım cevaptan bağımsız başlar; Supabase Edge
// Runtime'da `EdgeRuntime.waitUntil` izolatı yazım bitene kadar açık tutar. `EdgeRuntime` yoksa (yerel Deno, Jest) yazım yine
// başlar, beklenmez. Yazım düşerse (`{ error }` ya da reddedilen / fırlatan söz) cevap etkilenmez; loga yalnız etiket ve hata
// kodu (PostgREST `code`) ya da hata türü (`TypeError` gibi) yazılır — satır içeriği, Google verisi, hata metni yazılmaz.
// Deno modülü; uygulamanın tsc denetimine girmez, Jest çalışma anında yükler (`arkaPlan1375.test.ts`).

declare const EdgeRuntime: { waitUntil(is: Promise<unknown>): void } | undefined;

/** Supabase istemcisi sonucunun yazım için gereken kısmı (`{ error }`). */
export type YazimSonucu = { error: { code?: string | null } | null };

/** Varsayılan bekletici: Edge Runtime varsa `waitUntil`, yoksa hiçbir şey (söz zaten başladı, kendi `catch`'i var). */
function varsayilanBekletici(is: Promise<unknown>) {
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime && typeof EdgeRuntime.waitUntil === 'function') EdgeRuntime.waitUntil(is);
}

/** Hatanın loga girecek kısmı: yalnız tür (içerik değil). #1396: route-legs'in diğer logları da kullanır. */
export function hataTuru(e: unknown): string {
  return e instanceof Error ? e.name : typeof e;
}

/**
 * `yaz`ı cevabı bekletmeden başlatır. Dönen söz hiçbir zaman reddedilmez (hata loglanır); çağıran onu beklemez —
 * yalnız test için döner. `bekletici` testte değiştirilir.
 */
export function arkaPlandaYaz(
  etiket: string,
  yaz: () => PromiseLike<YazimSonucu>,
  bekletici: (is: Promise<unknown>) => void = varsayilanBekletici,
): Promise<void> {
  // `Promise.resolve().then(yaz)`: `yaz` eşzamanlı fırlatsa da bu söze düşer; Supabase sorgu kurucusu (thenable) burada başlar.
  const is = Promise.resolve()
    .then(yaz)
    .then(
      (sonuc) => {
        if (sonuc?.error) console.error(etiket, 'yazılamadı', sonuc.error.code ?? 'kodsuz');
      },
      (e: unknown) => console.error(etiket, 'yazılamadı', hataTuru(e)),
    );
  try {
    bekletici(is);
  } catch (e) {
    // Bekletici düşse de yazım sürer; cevap etkilenmez.
    console.error(etiket, 'waitUntil', hataTuru(e));
  }
  return is;
}
