import { StyleSheet, Text, View } from 'react-native';

import { ty } from '@/features/yonetim/metin';
import { useYerFotoAdaylari, useYerFotoYenile, yerFotoAdaylariniReddet, yerFotoOnayla } from '@/features/yonetim/yerFotoSorgulari';
import { yazi } from '@/theme';

import { OnerilenKapak } from '../OnerilenKapak';
import { yIl, yRenk } from '../tema';

/**
 * #1318 KK3: BO › İl önerileri — fotoğraf adayı bekleyen her yer için bir kart: büyük önizleme, lisans ve yazar
 * (`KapakAtifSatiri`), Onayla · Başkasını göster · Hepsini reddet. Desen kapak önerisi kartının (`OnerilenKapak`) aynısı;
 * yeni görsel yok. Aday yoksa hiçbir şey çizilmez. Reddedilen dosyalar sonraki aday aramasında gelmez, yenileri gelir.
 */
export function YerFotoAdaylari({ il }: { il: string }) {
  const sorgu = useYerFotoAdaylari(il);
  const yenile = useYerFotoYenile();
  const yerler = sorgu.data?.yerler ?? [];
  if (sorgu.isError) return <Text style={s.hata}>{ty('yerFoto.yuklenemedi')}</Text>;
  if (!yerler.length) return null;
  return (
    <View style={s.kap} testID="yer-foto-adaylari">
      <Text style={s.baslik} accessibilityRole="header">
        {ty('yerFoto.baslik', { n: yerler.length })}
      </Text>
      <Text style={s.not}>{ty('yerFoto.not')}</Text>
      {yerler.map((y) => (
        <View key={y.oneri_id} style={s.yer}>
          <Text style={s.yerAdi} accessibilityRole="header" aria-level={3}>
            {ty('yerFoto.yer', { sira: y.sira, ad: y.ad })}
          </Text>
          <OnerilenKapak
            key={y.adaylar.map((a) => a.id).join()}
            oneriler={y.adaylar}
            adresler={sorgu.data?.adresler ?? {}}
            baslik={ty('yerFoto.oneri')}
            onizlemeEtiketi={(atif) => ty('yerFoto.onizleme', { ad: y.ad, atif })}
            onOnayla={async (a) => {
              await yerFotoOnayla(a);
              await yenile();
            }}
            ikincil={{
              baslik: ty('yerFoto.hepsiniReddet'),
              erisimEtiketi: ty('yerFoto.hepsiniReddetErisim', { ad: y.ad }),
              onPress: async () => {
                if (!window.confirm(ty('yerFoto.reddetOnay', { n: y.adaylar.length, ad: y.ad }))) return;
                await yerFotoAdaylariniReddet(y.oneri_id);
                await yenile();
              },
            }}
          />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { gap: 12 },
  baslik: { fontFamily: yazi.kalin, fontSize: 15, color: yIl.metin },
  not: { fontFamily: yazi.normal, fontSize: 13, color: yIl.ikincil },
  yer: { gap: 6 },
  yerAdi: { fontFamily: yazi.kalin, fontSize: 13, color: yIl.metin },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
});
