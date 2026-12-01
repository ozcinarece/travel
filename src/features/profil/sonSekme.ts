// #869 KK1 (UX önerileri kanvası r39 `Profil_v28_*`, not `nProf28`): kendi profilinde son seçilen sekme hatırlanır. Cihazda
// (AsyncStorage, karşılama kapağı sırası gibi; okuma/yazma hatası sessizce yutulur). Oturum içinde bellekte de tutulur, profil
// yeniden açılınca beklemeden doğru sekmeyle gelir. Arkadaşın profili her zaman Özet'le açılır (Çantam sekmesi yok).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type ProfilSekmesi = 'ozet' | 'cantam' | 'geziler';
export const PROFIL_SEKMELERI: readonly ProfilSekmesi[] = ['ozet', 'cantam', 'geziler'];
/** Arkadaşın profilinde Çantam yok. */
export const ARKADAS_SEKMELERI: readonly ProfilSekmesi[] = ['ozet', 'geziler'];

export const PROFIL_SEKME_ANAHTARI = 'profil-son-sekme';

let bellekte: ProfilSekmesi | null = null;

/** Yalnız testler için. */
export function sonSekmeSifirla() {
  bellekte = null;
}

export const gecerliSekme = (ham: string | null | undefined): ProfilSekmesi | null =>
  PROFIL_SEKMELERI.includes(ham as ProfilSekmesi) ? (ham as ProfilSekmesi) : null;

/**
 * Seçili sekme ve değiştirici. `hazir` false iken cihazdaki kayıt okunuyor (gövde çizilmez; önce Özet görünüp sekme atlamasın).
 * Kendi profili değilse kayıt okunmaz ve yazılmaz.
 */
export function useProfilSekmesi(kendi: boolean): { sekme: ProfilSekmesi; sec: (s: ProfilSekmesi) => void; hazir: boolean } {
  const [sekme, setSekme] = useState<ProfilSekmesi>(kendi ? (bellekte ?? 'ozet') : 'ozet');
  const [hazir, setHazir] = useState(!kendi || bellekte !== null);
  useEffect(() => {
    if (hazir) return;
    let canli = true;
    const bitir = (ham: string | null | undefined) => {
      if (!canli) return;
      const s = gecerliSekme(ham) ?? 'ozet';
      bellekte = bellekte ?? s;
      setSekme(bellekte);
      setHazir(true);
    };
    try {
      AsyncStorage.getItem(PROFIL_SEKME_ANAHTARI).then(bitir, () => bitir(null));
    } catch {
      bitir(null);
    }
    return () => {
      canli = false;
    };
  }, [hazir]);
  const sec = (s: ProfilSekmesi) => {
    setSekme(s);
    setHazir(true);
    if (!kendi) return;
    bellekte = s;
    try {
      AsyncStorage.setItem(PROFIL_SEKME_ANAHTARI, s).catch(() => undefined);
    } catch {
      // Depolama yoksa yalnız oturumda hatırlanır.
    }
  };
  return { sekme, sec, hazir };
}
