// #898 KK5: boş alana dokununca klavye kapanır (RN'deki "ekranı TouchableWithoutFeedback ile sar" kalıbının görünüm hali). Görünüme
// yayılır; içindeki düğme, kutu ve kaydırılan liste dokunuşu önce alır (yanıtlayıcı en derinden sorulur), yalnız kimsenin
// almadığı dokunuş buraya düşer. Klavye kapalıyken `dismiss` bir şey yapmaz. Yeni native paket yok (RN `Keyboard`).
import { Keyboard } from 'react-native';

export const klavyeyiKapatanAlan = {
  onStartShouldSetResponder: () => true,
  onResponderRelease: () => Keyboard.dismiss(),
} as const;
