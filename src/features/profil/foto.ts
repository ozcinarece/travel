// #1378 KK1: profil fotoğrafı seçme ve yükleme ayrı dosyada. `profil/sorgular.ts` uygulama kabuğundan davet girişi paketine de
// giriyor; ayırmanın sebebi davet paketinin `expo-image-picker`'ı almaması. Paket uygulamanın başka yerlerinde de statik
// alınıyor (`sohbet/sorgular.ts`, `harcama/sorgular.ts`); bu dosya yalnız profil tarafını davet yolundan uzak tutar.
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

/** PRD 0.2 KK3: fotoğraf isteğe bağlı. Galeriden seçilir, avatars/{uid}/avatar.jpg olarak yüklenir. */
export async function fotografSecVeYukle(uid: string): Promise<string | null> {
  const secim = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (secim.canceled) return null;
  const dosya = secim.assets[0];
  const govde = await fetch(dosya.uri).then((y) => y.arrayBuffer());
  const yol = `${uid}/avatar.jpg`;
  const { error } = await supabase.storage
    .from('avatars')
    .upload(yol, govde, { contentType: dosya.mimeType ?? 'image/jpeg', upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from('avatars').getPublicUrl(yol);
  // Aynı yol yeniden yüklenince önbellek kırılsın.
  return `${data.publicUrl}?v=${Date.now()}`;
}
