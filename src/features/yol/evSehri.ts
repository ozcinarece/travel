// #737 Parça 2 KK2 → #768 KK1: ev şehri cihazda kişiye bağlı tutulur (`yol-ev-sehri:{uid}`). Oturum kapanınca ve hesap
// silinince bu kayıt da silinir; aynı cihazda giren başka hesap ya da yeniden açılan hesap eski şehri görmez.
// Ayrı dosya: giriş/çıkış kodu yol sorgularının (React Query, Supabase tabloları) tamamını içe almasın.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const evSehriAnahtari = (uid: string) => `yol-ev-sehri:${uid}`;

/** Çıkışı ya da hesap silmeyi bekletmez, düşürmez: depolama okunamazsa kayıt zaten okunamaz. */
export async function evSehriniUnut(uid: string | undefined): Promise<void> {
  if (!uid) return;
  await AsyncStorage.removeItem(evSehriAnahtari(uid)).catch(() => undefined);
}
