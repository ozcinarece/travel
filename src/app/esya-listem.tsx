import { useEffect } from 'react';

import { cantamaGit } from '@/features/profil/cantamaGit';
import { useOturum } from '@/lib/oturum';

/** #869 KK6: eski Profil › Ayarlar › Eşya listem adresi; eşya listesi artık Profil › Çantam sekmesinde. */
export default function EsyaListemEkrani() {
  const { session } = useOturum();
  const uid = session?.user.id;
  useEffect(() => {
    cantamaGit(uid, { yerine: true });
  }, [uid]);
  return null;
}
