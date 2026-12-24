import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GezilecekYerler, RehbereDonUst } from '@/components/icerik/GezilecekYerler';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { Buton } from '@/components/ui/Buton';
import { ilEslesmesi, useIlYerleri } from '@/features/icerik/ilOnerileri';
import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { t } from '@/i18n';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { bosluk, renk, yazi } from '@/theme';

/**
 * #401 KK6 (`Ekran07cIlOnerileri` D): Şehir rehberi › Gezilecek yerler — rehberdeki "{il}'de gezilecek N yer · Listeyi gör"
 * satırından açılır; geri → şehir rehberi. İlin yayında listesi yoksa (ya da kalktıysa) rehbere döner; liste alınamadıysa
 * (#700 inceleme) rehbere dönmez: uygulamadaki hata kalıbı — metin ve altında "Tekrar dene".
 */
export default function GezilecekYerlerEkrani() {
  const id = useSeyahatId();
  const seyahat = useSeyahat(id);
  const sehirler = useSehirler();
  const kenar = useSafeAreaInsets();
  const sehir = seyahat.data ? sehirEslestir(sehirler.data, { ad: seyahat.data.city_label, lat: seyahat.data.lat, lng: seyahat.data.lng }) : undefined;
  const ilEs = seyahat.data && !sehirler.isPending ? ilEslesmesi(sehir, seyahat.data.city_label) : null;
  const yerler = useIlYerleri(ilEs);
  const geri = () => (router.canGoBack() ? router.back() : id ? router.replace({ pathname: '/seyahat/[id]/rehber', params: { id } }) : undefined);
  const listeYok = !!seyahat.data && !sehirler.isPending && !yerler.isLoading && !yerler.isError && !yerler.data?.length;
  useEffect(() => {
    if (listeYok) geri();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listeYok]);
  // #702 (#700 incelemesi): hata metni ekran okuyucuda duyurulur (native'de duyuru, web'de `alert` rolü); her yeni hata bir kez.
  const hataGorunur = !!seyahat.data && yerler.isError && !yerler.data?.length;
  useOlayDuyurusu(hataGorunur ? t('ilOneri.listeHata') : null, hataGorunur ? yerler.errorUpdatedAt : null);
  if (!id || !seyahat.data) return <SeyahatYukleme sorgular={[seyahat]} kimlikYok={!id} />;
  // #700: yükleme ve hata hallerinde de üstte "Şehir rehberine dön" (yığında başlık yok).
  if (!yerler.data || yerler.data.length === 0) {
    const hata = yerler.isError;
    return (
      <View style={[s.ekran, { paddingTop: kenar.top + 8 }]}>
        <RehbereDonUst onGeri={geri} />
        <View style={s.ortala} testID={hata ? 'il-liste-hata' : undefined}>
          {hata ? (
            <>
              <Text style={s.metin} accessibilityRole="alert">
                {t('ilOneri.listeHata')}
              </Text>
              <Buton baslik={t('ilOneri.tekrarDene')} tur="ikincil" onPress={() => yerler.refetch()} yukleniyor={yerler.isFetching} />
            </>
          ) : (
            <ActivityIndicator color={renk.ana} accessibilityLabel={t('ilOneri.listeYukleniyor')} />
          )}
        </View>
      </View>
    );
  }
  return <GezilecekYerler seyahat={seyahat.data} il={ilEs?.ad ?? sehir?.ad ?? seyahat.data.city_label} yerler={yerler.data} onGeri={geri} />;
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ortala: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: bosluk.kenar },
  metin: { fontFamily: yazi.yari, fontSize: 14, color: renk.ikincil, textAlign: 'center' },
});
