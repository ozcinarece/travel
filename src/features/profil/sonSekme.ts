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
/** Açık profil ekranları: dışarıdan sekme seçilince (`profilSekmesiniSec`) güncellenir. */
const dinleyiciler = new Set<(kullanici: string, s: ProfilSekmesi) => void>();

/** Yalnız testler için. */
export function sonSekmeSifirla() {
  bellekte.clear();
}

function kaydet(kullanici: string, s: ProfilSekmesi) {
  bellekte.set(kullanici, s);
  try {
    AsyncStorage.setItem(profilSekmeAnahtari(kullanici), s).catch(() => undefined);
  } catch {
    // Depolama yoksa yalnız oturumda hatırlanır.
  }
}

/**
 * #869 KK6: profili belli bir sekmeyle açmak için (Ayarlar'daki "Eşya listem" satırı kalktı; çantadaki "Eşya listeme git" ve eski
 * `/esya-listem` adresi Profil › Çantam'a gelir). Kayıt son seçilen sekme olarak yazılır; açık profil ekranı da o sekmeye geçer.
 */
export function profilSekmesiniSec(kullanici: string, s: ProfilSekmesi) {
  kaydet(kullanici, s);
  for (const d of [...dinleyiciler]) d(kullanici, s);
}

export const gecerliSekme = (ham: string | null | undefined): ProfilSekmesi | null =>
  PROFIL_SEKMELERI.includes(ham as ProfilSekmesi) ? (ham as ProfilSekmesi) : null;

/**
 * Seçili sekme ve değiştirici. `kullanici` kendi profilinde oturumdaki kullanıcı, arkadaşın profilinde `null` (kayıt okunmaz ve
 * yazılmaz). `hazir` false iken cihazdaki kayıt okunuyor (gövde çizilmez; önce Özet görünüp sekme atlamasın).
 * Kaydı yalnız `/(tabs)/profil` (Profil sekmesi) okur ve yazar. Yığına itilen kendi profili (`/kisi/<kendi id>`, `itilenEkran`)
 * `ilk` sekmeyle, yoksa Özet'le açılır; kaydı okumaz, yazmaz, dışarıdan seçimle de değişmez (#898, #934 KK1, #957 KK2).
 */
export function useProfilSekmesi(
  kullanici: string | null,
  ilk?: ProfilSekmesi | null,
  itilenEkran = false,
): { sekme: ProfilSekmesi; sec: (s: ProfilSekmesi) => void; hazir: boolean } {
  // #898: dışarıdan belli bir sekmeyle açılan ekran (çantadan "Eşya listeme git") o sekmeyle başlar; kayıt okunmaz, yazılmaz.
  // #934 KK1: o ekranda sekme değiştirmek de kaydı yazmaz (alttaki Profil sekmesi önceki sekmesinde kalır); dışarıdan seçim de onu değiştirmez.
  // #957 KK2: `sekme` parametresi olmadan ya da geçersiz parametreyle itilen kendi profili de böyle (Özet'le başlar).
  const [itilen] = useState(itilenEkran || ilk != null);
  const onceki = ilk ?? (itilen ? 'ozet' : kullanici ? bellekte.get(kullanici) : undefined);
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
  useEffect(() => {
    if (!kullanici || itilen) return;
    const dinle = (k: string, s: ProfilSekmesi) => {
      if (k !== kullanici) return;
      setSekme(s);
      setHazir(true);
    };
    dinleyiciler.add(dinle);
    return () => {
      dinleyiciler.delete(dinle);
    };
  }, [kullanici, itilen]);
  const sec = (s: ProfilSekmesi) => {
    setSekme(s);
    setHazir(true);
    if (kullanici && !itilen) kaydet(kullanici, s);
  };
  return { sekme, sec, hazir };
}
