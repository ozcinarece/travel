// #137 KK5: "Davet linkini gönder" — ilk kez basıldığında profil onayı alt sayfası, sonra sistem paylaşım sayfası.
// Web'de navigator.share; yoksa link panoya kopyalanır. Olay: davet_paylasildi (#110 sayacı).
import { useCallback, useRef, useState } from 'react';
import { Platform, Share } from 'react-native';

import { olayYaz } from '@/features/icerik/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { davetLinki } from '@/lib/davetLinki';
import { useOturum } from '@/lib/oturum';

import { kartYaziminiBitir, profilOnayiVerildiMi, profilOnayiniYaz } from './sorgular';

type SeyahatOzeti = { id: string; invite_token: string; name?: string | null; city_label: string };

export async function davetiPaylas(seyahat: SeyahatOzeti): Promise<'paylasildi' | 'kopyalandi' | 'vazgecildi'> {
  // #667 KK2: önizleme görseli linkle birlikte çekilir; bekleyen davetiye kartı önce sunucuya (kısa süre sınırıyla).
  await kartYaziminiBitir(seyahat.id);
  const link = davetLinki(seyahat.invite_token);
  const metin = t('davet.paylasMetin', { ad: seyahatAdi(seyahat), link });
  let sonuc: 'paylasildi' | 'kopyalandi' | 'vazgecildi' = 'vazgecildi';
  try {
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator as Navigator | undefined;
      const kopyala = async () => {
        await nav!.clipboard.writeText(link);
        sonuc = 'kopyalandi';
      };
      if (nav?.share) {
        try {
          await nav.share({ text: metin });
          sonuc = 'paylasildi';
        } catch (e) {
          // Tarayıcı paylaşımı reddetti (Safari: dokunuştan sonra kullanıcı etkinliği düştü): link panoya kopyalanır.
          // Kullanıcının kapattığı paylaşım (AbortError) vazgeçme sayılır.
          if ((e as { name?: string } | null)?.name !== 'NotAllowedError' || !nav.clipboard) throw e;
          await kopyala();
        }
      } else if (nav?.clipboard) {
        await kopyala();
      }
    } else {
      const r = await Share.share({ message: metin });
      sonuc = r.action === Share.dismissedAction ? 'vazgecildi' : 'paylasildi';
    }
  } catch {
    sonuc = 'vazgecildi';
  }
  if (sonuc !== 'vazgecildi') olayYaz('davet_paylasildi', seyahat.id, { kanal: Platform.OS === 'web' ? 'web' : 'app' });
  return sonuc;
}

/**
 * Paylaşım kart yazımını bekleyebilir: o arada ikinci dokunuş ikinci paylaşım sayfası açmaz. Dönen işlev, önceki iş
 * sürerken çağrılırsa hiçbir şey yapmaz.
 */
export function useTekSeferde() {
  const suruyor = useRef(false);
  return useCallback(async (is: () => Promise<void>) => {
    if (suruyor.current) return;
    suruyor.current = true;
    try {
      await is();
    } finally {
      suruyor.current = false;
    }
  }, []);
}

export function useDavetPaylas(seyahat: SeyahatOzeti, onSonuc?: (s: 'paylasildi' | 'kopyalandi' | 'vazgecildi') => void) {
  const { session } = useOturum();
  const kullaniciId = session?.user.id;
  const [onayAcik, setOnayAcik] = useState(false);
  const tekSeferde = useTekSeferde();
  // Sonuç önce alınır: `onSonuc?.(await …)` geri çağrı yoksa paylaşımı hiç çalıştırmıyordu (BunuSecCekmecesi).
  const gonder = () =>
    tekSeferde(async () => {
      const sonuc = await davetiPaylas(seyahat);
      onSonuc?.(sonuc);
    });
  const paylas = async () => {
    if (await profilOnayiVerildiMi(kullaniciId)) return gonder();
    setOnayAcik(true);
  };
  const onayla = async () => {
    setOnayAcik(false);
    await profilOnayiniYaz(kullaniciId);
    await gonder();
  };
  return { paylas, onayAcik, onayKapat: () => setOnayAcik(false), onayla };
}
