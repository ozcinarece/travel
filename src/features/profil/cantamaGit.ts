// #869 KK6: Ayarlar'daki "Eşya listem" satırı kalktı; eşya listesi Profil › Çantam sekmesinde. Çantadaki "Eşya listeme git" ve
// eski `/esya-listem` adresi kendi profilini Çantam sekmesiyle açar.
// #898 KK1: çantadan gelince (`it`) profil gezi ekranlarını kapatmaz; kök yığına itilir (`/kisi/[id]`, kendi kimliğinle: aynı
// Profil v12 ekranı, `kendi` sunucudan; Çantam `sekme` parametresiyle) ve Geri çantaya döner. Eski adres (`yerine`) ve diğer girişler eskisi gibi.
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { profilSekmesiniSec } from './sonSekme';

/** #934 KK2: gezinme sürerken (geçiş animasyonu) ikinci basış ikinci bir profil itmesin. */
export const ITME_KILIDI_MS = 800;
/**
 * #957 KK1: kilit gezinmeye bağlı. İtince kurulur. Çanta ekranı odağı bırakınca (`ayrildi`) süre ne olursa olsun kapalı kalır,
 * çanta yeniden odaklanınca açılır (`useCantamaGitKilidi`). Böylece geçişi 800 ms'yi aşan yavaş cihazda ikinci itme olmaz,
 * 800 ms içinde geri dönüp yeniden basmak da yutulmaz. Çanta hiç odak bırakmadıysa (itme gerçekleşmedi) kilit 800 ms sonra açılır.
 * Odak bırakma gezinme durumu değişince gelir (geçiş animasyonunu beklemez); bu yüzden 800 ms'lik pencere ona yeter.
 */
let kilit: { zaman: number; ayrildi: boolean } | null = null;

/** Yalnız testler için. */
export function itmeKilidiniSifirla() {
  kilit = null;
}

function kilitli(simdi: number) {
  if (!kilit) return false;
  if (kilit.ayrildi) return true;
  // Saat geri alınırsa (fark eksi) kilit açılır; düğme ölü kalmaz.
  return simdi >= kilit.zaman && simdi - kilit.zaman < ITME_KILIDI_MS;
}

/** #957 KK1: "Eşya listeme git"i gösteren ekran (çanta) çağırır. Odak dönünce kilit açılır, odak giderken kilit kalıcılaşır. */
export function useCantamaGitKilidi() {
  useFocusEffect(
    useCallback(() => {
      kilit = null;
      return () => {
        if (kilit) kilit.ayrildi = true;
      };
    }, []),
  );
}

export function cantamaGit(kullanici: string | undefined, { yerine = false, it = false }: { yerine?: boolean; it?: boolean } = {}) {
  // #898 KK1: itilen ekran sekmeyi kendi parametresiyle alır; alttaki açık profil ve son sekme kaydı değişmez.
  if (it && kullanici) {
    const simdi = Date.now();
    if (kilitli(simdi)) return;
    kilit = { zaman: simdi, ayrildi: false };
    return router.push({ pathname: '/kisi/[id]', params: { id: kullanici, sekme: 'cantam' } });
  }
  if (kullanici) profilSekmesiniSec(kullanici, 'cantam');
  if (yerine) router.replace('/(tabs)/profil');
  else router.navigate('/(tabs)/profil');
}
