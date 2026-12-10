// #1324 KK5: oturum geçişi (çıkış ya da başka bir kullanıcıya geçiş) — modül düzeyinde bellekte tutulan, kullanıcıya ait küçük
// kayıtlar (ör. sohbetin duyurulan "Gönderilemedi" mesajları) bu anda temizlenir. Bildirim `OturumSaglayici`'dan, sorgu önbelleğinin
// sıfırlandığı koşulda gelir. Bağımlılığı yok: kaydolan modül Supabase istemcisini yüklemez.

const temizleyiciler = new Set<() => void>();

/** Oturum geçişinde çağrılacak temizliği kaydeder; dönen işlev kaydı siler. */
export function oturumGecisindeTemizle(temizle: () => void): () => void {
  temizleyiciler.add(temizle);
  return () => {
    temizleyiciler.delete(temizle);
  };
}

/** `OturumSaglayici`: çıkış ya da kullanıcı değişimi oldu — kayıtlı temizlikler çalışır. */
export function oturumGecisiniBildir(): void {
  for (const temizle of temizleyiciler) temizle();
}
