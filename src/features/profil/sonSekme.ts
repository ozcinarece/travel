// #869 KK1 (UX önerileri kanvası r39 `Profil_v28_*`, not `nProf28`): kendi profilinde son seçilen sekme hatırlanır. Cihazda
// (AsyncStorage, karşılama kapağı sırası gibi; okuma/yazma hatası sessizce yutulur), kullanıcıya göre ayrı anahtarla: aynı
// cihazda başka hesap açılırsa öncekinin seçimini almaz. Oturum içinde bellekte de tutulur, profil yeniden açılınca beklemeden
// doğru sekmeyle gelir. Arkadaşın profili her zaman Özet'le açılır (Çantam sekmesi yok).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type ProfilSekmesi = 'ozet' | 'cantam' | 'geziler';
export const PROFIL_SEKMELERI: readonly ProfilSekmesi[] = ['ozet', 'cantam', 'geziler'];
/** Arkadaşın profilinde Çantam yok. */
export const ARKADAS_SEKMELERI: readonly ProfilSekmesi[] = ['ozet', 'geziler'];

/** Kullanıcıya özel AsyncStorage anahtarı. */
export const profilSekmeAnahtari = (kullanici: string) => `profil-son-sekme:${kullanici}`;

const bellekte = new Map<string, ProfilSekmesi>();

/** Yalnız testler için. */
export function sonSekmeSifirla() {
  bellekte.clear();
}

export const gecerliSekme = (ham: string | null | undefined): ProfilSekmesi | null =>
  PROFIL_SEKMELERI.includes(ham as ProfilSekmesi) ? (ham as ProfilSekmesi) : null;

/**
 * Seçili sekme ve değiştirici. `kullanici` kendi profilinde oturumdaki kullanıcı, arkadaşın profilinde `null` (kayıt okunmaz ve
 * yazılmaz). `hazir` false iken cihazdaki kayıt okunuyor (gövde çizilmez; önce Özet görünüp sekme atlamasın).
 */
export function useProfilSekmesi(kullanici: string | null): { sekme: ProfilSekmesi; sec: (s: ProfilSekmesi) => void; hazir: boolean } {
  const onceki = kullanici ? bellekte.get(kullanici) : undefined;
  const [sekme, setSekme] = useState<ProfilSekmesi>(onceki ?? 'ozet');
  const [hazir, setHazir] = useState(!kullanici || onceki !== undefined);
  useEffect(() => {
    if (hazir || !kullanici) return;
    let canli = true;
    const bitir = (ham: string | null | undefined) => {
      if (!canli) return;
      if (!bellekte.has(kullanici)) bellekte.set(kullanici, gecerliSekme(ham) ?? 'ozet');
      setSekme(bellekte.get(kullanici)!);
      setHazir(true);
    };
    try {
      AsyncStorage.getItem(profilSekmeAnahtari(kullanici)).then(bitir, () => bitir(null));
    } catch {
      bitir(null);
    }
    return () => {
      canli = false;
    };
  }, [hazir, kullanici]);
  const sec = (s: ProfilSekmesi) => {
    setSekme(s);
    setHazir(true);
    if (!kullanici) return;
    bellekte.set(kullanici, s);
    try {
      AsyncStorage.setItem(profilSekmeAnahtari(kullanici), s).catch(() => undefined);
    } catch {
      // Depolama yoksa yalnız oturumda hatırlanır.
    }
  };
  return { sekme, sec, hazir };
}
