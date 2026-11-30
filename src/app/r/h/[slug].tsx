// #803: hazır gezi paylaş linki (`/r/h/{slug}`; uygulama + web, giriş korumasının dışında).
// KK2: girişli kişi mevcut hazır gezi ekranına (`gezi/[slug]`) gider. Yığında önceki ekran varsa onun üstüne (yerine konur);
// yoksa (uygulama linkle açıldı, ya da web davet girişi) ana sayfaya gidilir ve ana sayfa hazır geziyi üstüne açar: geri
// tuşu ana sayfaya döner. Web'de `/gezi/{slug}` adresi `/r/h/{slug}`'a 301'lendiği için tam uygulamaya ana sayfadan geçilir.
// KK3–KK6: girişsiz kişi alıcı ekranını (kanvas `Sos_v6_Alici`) hazır gezi verisiyle görür; paylaşan adı ve "N kişi gezdi"
// yok. Bulunmayan / yayında olmayan slug: "Bu link açılmıyor" (`Sos_v6_Kapali`). "Seyahatime al" → giriş; girişten sonra
// ana sayfa aynı hazır geziyi Seyahatime al çekmecesi açık olarak açar (`bekleyenHaziriYaz`).
// KK9: girişsiz açılışta olay yazılmaz; girişli açılışın olayını hazır gezi ekranı yazar (`paylasim=1`).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { AgHatasi, AliciGovdesi, AliciYukleniyor, KapaliEkran } from '@/components/paylasim/AliciEkrani';
import { bekleyenHaziriYaz, hazirGeziHedefi, hazirHaritaIzniAl, useHazirOzeti } from '@/features/paylasim/hazir';
import type { AcikPaylasimOzeti } from '@/features/paylasim/alici';
import { t } from '@/i18n';
import { acilisKarariniKapat } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';

export default function HazirPaylasimEkrani() {
  const { slug: ham } = useLocalSearchParams<{ slug: string | string[] }>();
  const slug = (Array.isArray(ham) ? ham[0] : ham) ?? '';
  const { hesapli, hazir } = useOturum();
  if (!hazir) return <AliciYukleniyor />;
  return hesapli ? <GirisliYonlendirme slug={slug} /> : <GirissizEkran slug={slug} />;
}

/** KK2: girişliyi hazır gezi ekranına götürür (bir kez). */
function GirisliYonlendirme({ slug }: { slug: string }) {
  const gitti = useRef(false);
  useEffect(() => {
    if (gitti.current) return;
    gitti.current = true;
    acilisKarariniKapat();
    if (Platform.OS !== 'web' && router.canGoBack()) {
      router.replace(hazirGeziHedefi(slug));
      return;
    }
    void bekleyenHaziriYaz({ slug, al: false }).then(() => router.replace('/(tabs)'));
  }, [slug]);
  return <AliciYukleniyor />;
}

function GirissizEkran({ slug }: { slug: string }) {
  const ozet = useHazirOzeti(slug, true);
  if (ozet.isPending) return <AliciYukleniyor />;
  if (ozet.isError) return <AgHatasi onTekrar={() => ozet.refetch()} mesgul={ozet.isFetching} />;
  if (!ozet.data) return <KapaliEkran baslik={t('paylasim.gecersizBaslik')} metin={t('paylasim.gecersizMetin')} />;
  return <AcikEkran slug={slug} o={ozet.data} />;
}

const adYok = () => null;

function AcikEkran({ slug, o }: { slug: string; o: AcikPaylasimOzeti }) {
  // KK5: "Giriş yapınca bu geziye geri dönersin": ana sayfa girişten sonra bu hazır geziyi çekmece açık açar.
  const seyahatimeAl = async () => {
    await bekleyenHaziriYaz({ slug, al: true });
    router.push('/giris');
  };
  return <AliciGovdesi kapakKimligi={slug} o={o} canliAd={adYok} haritaIzni={() => hazirHaritaIzniAl(slug)} onAl={seyahatimeAl} alMesgul={false} alHata={false} />;
}
