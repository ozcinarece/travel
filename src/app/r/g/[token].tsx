// #432 2/3b (KK5, KK6, KK8): paylaşılan gezi — linki açan arkadaşın ekranı (uygulama + web, girişsiz de açılır).
// Kanvas `Sos_v6_Alici` (açık link) ve `Sos_v6_Kapali` (kapalı link; bilinmeyen linkte başlık "Bu link açılmıyor").
// Görünüm `AliciEkrani`'nda (#803: hazır gezi linki `/r/h/{slug}` aynı ekranı kullanır); burada veri ve eylemler.
// Girişsiz kişi "Seyahatime al"da girişe gider, sonra buraya döner. #519: girişli kişide adsız durakların adı places-light
// ile ekranda çözülür (oturum başına en çok 1 istek, ≤ 25 kimlik; `useDurakAdlari`).
// #515 inceleme: girişli açılışta bekleyen link silinir (girişten sonra ana sayfa bir daha buraya atmasın).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { AgHatasi, AliciGovdesi, AliciYukleniyor, KapaliEkran } from '@/components/paylasim/AliciEkrani';
import { olayYaz } from '@/features/icerik/sorgular';
import {
  bekleyenPaylasimiSil,
  bekleyenPaylasimiYaz,
  haritaIzniAl,
  kimlikMi,
  useDurakAdlari,
  usePaylasimdanAl,
  usePaylasimOzeti,
  type AcikPaylasimOzeti,
} from '@/features/paylasim/alici';
import { t } from '@/i18n';
import { acilisKarariniKapat } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';

export default function PaylasimEkrani() {
  const { token: ham } = useLocalSearchParams<{ token: string | string[] }>();
  const token = Array.isArray(ham) ? ham[0] : ham;
  const { hesapli, hazir } = useOturum();
  const ozet = usePaylasimOzeti(token, hesapli, hazir);
  const [kapandi, setKapandi] = useState(false);

  if (ozet.isPending) return <AliciYukleniyor />;
  if (ozet.isError) return <AgHatasi onTekrar={() => ozet.refetch()} mesgul={ozet.isFetching} />;
  const o = ozet.data;
  if (!o || o.kapali || kapandi) {
    const kapali = kapandi || !!o?.kapali;
    // #533 incelemesi 4: akıştan (kimlikle) açılan kapalı paylaşımda metin linkten söz etmez.
    const akistan = kapali && !!token && kimlikMi(token);
    const ad = (o?.kapali ? o.paylasan : null) ?? t('seyahatV7.adsiz');
    const metin = akistan ? t('arkadaslar.kapattiMetin', { ad }) : t(kapali ? 'paylasim.kapaliMetin' : 'paylasim.gecersizMetin');
    return <KapaliEkran baslik={t(kapali ? 'paylasim.kapaliBaslik' : 'paylasim.gecersizBaslik')} metin={metin} />;
  }
  return <AcikEkran token={token!} o={o} onKapandi={() => setKapandi(true)} />;
}

function AcikEkran({ token, o, onKapandi }: { token: string; o: AcikPaylasimOzeti; onKapandi: () => void }) {
  const { hesapli } = useOturum();
  const al = usePaylasimdanAl();
  const canliAd = useDurakAdlari(o, hesapli);
  const [alHata, setAlHata] = useState(false);

  // Girişten sonra bu ekrana dönen kişi için bekleyen link artık gerekmez; kalırsa ana sayfa onu yeniden buraya atar.
  useEffect(() => {
    if (hesapli) void bekleyenPaylasimiSil();
  }, [hesapli]);

  // KK8: girişli açılış olayı (bir kez); girişsiz açılış yalnız sunucudaki sayaçta.
  const yazildi = useRef(false);
  useEffect(() => {
    if (!hesapli || yazildi.current) return;
    yazildi.current = true;
    void olayYaz('paylasim_acildi', o.id);
  }, [hesapli, o.id]);

  const seyahatimeAl = async () => {
    setAlHata(false);
    if (!hesapli) {
      // "Giriş yapınca bu geziye geri dönersin": ana sayfa girişten sonra bu linke döner.
      await bekleyenPaylasimiYaz(token);
      router.push('/giris');
      return;
    }
    try {
      const id = await al.mutateAsync(token);
      acilisKarariniKapat();
      router.replace({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id } });
    } catch (e) {
      if ((e as { code?: string } | null)?.code === 'P0002') onKapandi();
      else setAlHata(true);
    }
  };

  return <AliciGovdesi kapakKimligi={token} o={o} canliAd={canliAd} haritaIzni={() => haritaIzniAl(token)} onAl={seyahatimeAl} alMesgul={al.isPending} alHata={alHata} />;
}
