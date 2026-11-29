import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { GezilecekYerler } from '@/components/icerik/GezilecekYerler';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { Buton } from '@/components/ui/Buton';
import { ilSlugu, useIlYerleri } from '@/features/icerik/ilOnerileri';
import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { t } from '@/i18n';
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
  const sehir = seyahat.data ? sehirEslestir(sehirler.data, { ad: seyahat.data.city_label, lat: seyahat.data.lat, lng: seyahat.data.lng }) : undefined;
  const yerler = useIlYerleri(seyahat.data && !sehirler.isPending ? ilSlugu(sehir, seyahat.data.city_label) : null);
  const geri = () => (router.canGoBack() ? router.back() : id ? router.replace({ pathname: '/seyahat/[id]/rehber', params: { id } }) : undefined);
  const listeYok = !!seyahat.data && !sehirler.isPending && !yerler.isLoading && !yerler.isError && !yerler.data?.length;
  useEffect(() => {
    if (listeYok) geri();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listeYok]);
  if (!id || !seyahat.data) return <SeyahatYukleme sorgular={[seyahat]} kimlikYok={!id} />;
  if (yerler.isError && !yerler.data?.length) {
    return (
      <View style={s.ortala} testID="il-liste-hata">
        <Text style={s.metin}>{t('kesfet.oneriHata')}</Text>
        <Buton baslik={t('ilOneri.tekrarDene')} tur="ikincil" onPress={() => yerler.refetch()} yukleniyor={yerler.isFetching} />
      </View>
    );
  }
  if (!yerler.data || yerler.data.length === 0) {
    return (
      <View style={s.ortala}>
        <ActivityIndicator color={renk.ana} accessibilityLabel={t('ilOneri.listeYukleniyor')} />
      </View>
    );
  }
  return <GezilecekYerler seyahat={seyahat.data} il={sehir?.ad ?? seyahat.data.city_label} yerler={yerler.data} onGeri={geri} />;
}

const s = StyleSheet.create({
  ortala: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: bosluk.kenar, backgroundColor: renk.zemin },
  metin: { fontFamily: yazi.yari, fontSize: 14, color: renk.ikincil, textAlign: 'center' },
});
