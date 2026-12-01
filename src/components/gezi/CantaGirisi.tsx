// #869 KK10: gezi sayfasında gezi öncesi modunda görünür çanta girişi — "Çanta · N/M hazır · K eşya üstlenilmedi ›" (mevcut giriş
// satırıyla, `GirisSatiriV7`). Sayılar çanta ekranıyla aynı sorgulardan (önbellek ortak; Realtime yeniler). ⋯ menüsündeki "Çanta"
// satırı da kalır. Kişisel madde yalnız bana görünür (RLS); Google isteği yok.
import { router } from 'expo-router';

import { cantaGirisMetni } from '@/features/canta/canta';
import { useCantam, useOrtak } from '@/features/canta/sorgular';
import { t } from '@/i18n';
import { useOturum } from '@/lib/oturum';

import { GirisSatiriV7 } from './SeyahatV7';

export function CantaGirisi({ seyahatId }: { seyahatId: string }) {
  const { session } = useOturum();
  const cantam = useCantam(seyahatId);
  const ortak = useOrtak(seyahatId);
  const alt = cantaGirisMetni(cantam.data ?? [], ortak.data ?? [], session?.user.id);
  const baslik = t('canta.giris.baslik');
  return (
    <GirisSatiriV7
      ikon="canta"
      baslik={baslik}
      alt={alt}
      etiket={alt ? `${baslik}, ${alt}` : baslik}
      onPress={() => router.push({ pathname: '/seyahat/[id]/canta', params: { id: seyahatId } })}
    />
  );
}
