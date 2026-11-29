import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { YonetimSayfasi } from '@/components/yonetim/Kabuk';
import { Kart, ListeSatiri } from '@/components/yonetim/Ortak';
import { ty } from '@/features/yonetim/metin';

// #106 kabuk: başlık; içerik sonraki backoffice issue'larında (#107–#111).
// #737 KK16: "Yol fiyatları" Ayarlar'ın altında (/yonetim/ayarlar/yol-fiyatlari); sol menüye yeni öğe (ve ikonu) kanvasta yok.
export default function AyarlarSayfasi() {
  return (
    <YonetimSayfasi baslik={ty('menu.ayarlar')}>
      <Kart style={s.kart}>
        <ListeSatiri baslik={ty('yol.baslik')} aciklama={ty('yol.aciklama')} onPress={() => router.push('/yonetim/ayarlar/yol-fiyatlari')} />
      </Kart>
    </YonetimSayfasi>
  );
}

const s = StyleSheet.create({
  kart: { maxWidth: 720, paddingVertical: 8, paddingHorizontal: 12 },
});
