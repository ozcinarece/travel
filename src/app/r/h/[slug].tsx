// #803: hazır gezi paylaş linki (`/r/h/{slug}`; uygulama + web, giriş korumasının dışında).
// KK2: girişli kişi mevcut hazır gezi ekranına (`gezi/[slug]`) gider. Yığında önceki ekran varsa onun yerine açılır; yoksa
// (uygulama linkle açıldı, ya da web davet girişi) ana sayfaya gidilir ve ana sayfa hazır geziyi üstüne açar: geri tuşu ana
// sayfaya döner. Web'de `/gezi/{slug}` adresi `/r/h/{slug}?eski=1`'e 301'lendiği için tam uygulamaya ana sayfadan geçilir.
// KK3–KK6: girişsiz kişi alıcı ekranını (kanvas `Sos_v6_Alici`) hazır gezi verisiyle görür; paylaşan adı ve "N kişi gezdi"
// yok. Bulunmayan / yayında olmayan slug: "Bu link açılmıyor" (`Sos_v6_Kapali`). "Seyahatime al" → giriş; girişten sonra
// aynı hazır gezi Seyahatime al çekmecesi açık açılır (`bekleyenHaziriYaz`). Girişten sonra hem ana sayfa hem yığında kalan
// bu ekran bekleyen kaydı arar; kaydı yalnız biri alır (`bekleyenHaziriAl`), hazır gezi bir kez açılır. Kaydı ana sayfa
// aldıysa bu ekran odağa gelince kendini yığından çıkarır (#809 KK3): çıkış bu ekranın route key'ine bağlı, yığının üstünü
// (az önce açılan hazır gezi) kapatmaz.
// KK9: girişsiz açılışta olay yazılmaz; girişli açılışın olayını hazır gezi ekranı yazar (`paylasim=1`). Eski `/gezi/`
// linkinden (`eski=1`) gelende olay yok.
import { router, useFocusEffect, useLocalSearchParams, useNavigation, useRoute } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { AgHatasi, AliciGovdesi, AliciYukleniyor, KapaliEkran } from '@/components/paylasim/AliciEkrani';
import { bekleyenHaziriAl, bekleyenHaziriYaz, hazirGeziHedefi, hazirHaritaIzniAl, useHazirOzeti } from '@/features/paylasim/hazir';
import type { AcikPaylasimOzeti } from '@/features/paylasim/alici';
import { t } from '@/i18n';
import { acilisKarariniKapat } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';

const ilk = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function HazirPaylasimEkrani() {
  const p = useLocalSearchParams<{ slug: string | string[]; eski?: string | string[] }>();
  const slug = ilk(p.slug) ?? '';
  const paylasim = ilk(p.eski) !== '1';
  const { hesapli, hazir } = useOturum();
  // Bu ekrandan girişe gidildi: girişten sonraki yönlendirmeyi bekleyen kaydı alan yapar (ana sayfa ya da bu ekran).
  const [girisBekleniyor, setGirisBekleniyor] = useState(false);
  if (!hazir) return <AliciYukleniyor />;
  if (hesapli) return <GirisliYonlendirme slug={slug} paylasim={paylasim} girisBekleniyor={girisBekleniyor} />;
  return <GirissizEkran slug={slug} paylasim={paylasim} onGiriseGidiyor={() => setGirisBekleniyor(true)} />;
}

/** KK2 · KK5: girişliyi hazır gezi ekranına götürür (bir kez). */
function GirisliYonlendirme({ slug, paylasim, girisBekleniyor }: { slug: string; paylasim: boolean; girisBekleniyor: boolean }) {
  const gitti = useRef(false);
  // #809 KK3: girişten dönüşte hazır geziyi ana sayfa açtıysa bu ekranın işi biter; yığında yükleme olarak kalmaz.
  const [cik, setCik] = useState(false);
  useEffect(() => {
    if (gitti.current) return;
    gitti.current = true;
    void (async () => {
      const b = await bekleyenHaziriAl(slug);
      // Girişten dönüşte kaydı ana sayfa aldıysa hazır geziyi o açtı; bu ekran ikinci kez açmaz.
      if (!b && girisBekleniyor) {
        setCik(true);
        return;
      }
      const hedef = { slug, al: b?.al ?? false, paylasim: b?.paylasim ?? paylasim };
      acilisKarariniKapat();
      if (Platform.OS !== 'web' && router.canGoBack()) {
        router.replace(hazirGeziHedefi(hedef.slug, hedef.al, hedef.paylasim));
        return;
      }
      // Yığın boş: ana sayfa açılır ve kaydı alıp hazır geziyi üstüne açar (bu ekran yerini ana sayfaya bırakır).
      await bekleyenHaziriYaz(hedef);
      router.replace('/(tabs)');
    })();
  }, [slug, paylasim, girisBekleniyor]);
  // KK3: hazır gezi bu ekranın üstünde açık; geri tuşuyla buraya dönülünce (odak) ekran kendini yığından çıkarır. Çıkış
  // `back` değil, bu ekranın kendi route key'iyle POP: ana sayfa hazır geziyi bu ekran odaktayken üstüne itse de yalnız bu
  // ekran kalkar, itilen hazır gezi açık kalır. Yığında altında ekran yoksa ana sayfaya geçilir.
  const gezinme = useNavigation();
  const rota = useRoute();
  useFocusEffect(
    useCallback(() => {
      if (!cik) return;
      const durum = gezinme.getState();
      const sira = durum?.routes.findIndex((r) => r.key === rota.key) ?? -1;
      if (durum && sira > 0) gezinme.dispatch({ ...StackActions.pop(), source: rota.key, target: durum.key });
      else router.replace('/(tabs)');
    }, [cik, gezinme, rota.key]),
  );
  // Çıkana kadar yükleme görünür (zeminsiz boş kare yok).
  return <AliciYukleniyor />;
}

function GirissizEkran({ slug, paylasim, onGiriseGidiyor }: { slug: string; paylasim: boolean; onGiriseGidiyor: () => void }) {
  const ozet = useHazirOzeti(slug, true);
  if (ozet.isPending) return <AliciYukleniyor />;
  if (ozet.isError) return <AgHatasi onTekrar={() => ozet.refetch()} mesgul={ozet.isFetching} />;
  if (!ozet.data) return <KapaliEkran baslik={t('paylasim.gecersizBaslik')} metin={t('paylasim.gecersizMetin')} />;
  return <AcikEkran slug={slug} paylasim={paylasim} o={ozet.data} onGiriseGidiyor={onGiriseGidiyor} />;
}

const adYok = () => null;

function AcikEkran({ slug, paylasim, o, onGiriseGidiyor }: { slug: string; paylasim: boolean; o: AcikPaylasimOzeti; onGiriseGidiyor: () => void }) {
  // KK5: "Giriş yapınca bu geziye geri dönersin": girişten sonra bu hazır gezi çekmece açık açılır.
  const seyahatimeAl = async () => {
    await bekleyenHaziriYaz({ slug, al: true, paylasim });
    onGiriseGidiyor();
    router.push('/giris');
  };
  return <AliciGovdesi kapakKimligi={slug} o={o} canliAd={adYok} haritaIzni={() => hazirHaritaIzniAl(slug)} onAl={seyahatimeAl} alMesgul={false} alHata={false} />;
}
