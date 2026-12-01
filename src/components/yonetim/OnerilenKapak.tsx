import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import type { KapakAtfi } from '@/features/icerik/kapakAtfi';
import { oneriAtfi, sonrakiOneri, type KapakHedefi, type KapakOnerisi } from '@/features/yonetim/kapakOneri';
import { kapakOnerileriniReddet, kapakOnerisiOnayla, useKapakOneriYenile, useKapakOnerileri } from '@/features/yonetim/kapakOneriSorgulari';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { Hap } from './Hap';
import { KapakAtifSatiri } from './KapakAtifSatiri';
import { yRenk } from './tema';

type Props = {
  oneriler: KapakOnerisi[];
  /** Yol → imzalı önizleme adresi (özel `kapak-aday` kovası). */
  adresler: Record<string, string>;
  onOnayla: (o: KapakOnerisi) => Promise<void>;
  /** Tek sayfada "Hiçbiri" (hepsi reddedilir), toplu sayfada "Geç" (karar yok, sıradaki hedef). */
  ikincil: { baslik: string; onPress: () => Promise<void> | void };
  /** Başlığın altındaki açıklama (ör. mevcut kapak uyarısı). */
  not?: string;
  /** "Başkasını göster" (tek sayfa) ya da "Başkası" (toplu sayfa, KK4). */
  baskasiBaslik?: string;
};

/**
 * #882 KK3 (KK4 de kullanır): "Önerilen kapak" — büyük önizleme, altında lisans ve atıf (editörün mevcut atıf satırı,
 * `KapakAtifSatiri`: "Foto: {yazar} · {lisans}" + kaynak sayfası), "1 / 3" sayaç ve düğmeler: Onayla (vurgu), Başkasını
 * göster, Hiçbiri / Geç. Görsel dil BO'nun mevcut parçalarından (IcerikFotolari satır kutusu, Hap, üst etiket); kanvasta
 * bu kartın çizimi yok (tasarım bekliyor).
 */
export function OnerilenKapak({ oneriler, adresler, onOnayla, ikincil, not, baskasiBaslik = ty('kapakOneri.baskasi') }: Props) {
  const [indeks, setIndeks] = useState(0);
  const [mesgul, setMesgul] = useState<'onay' | 'ikincil' | null>(null);
  const [hata, setHata] = useState(false);
  // Önizlemenin yüklenme durumu adrese bağlı: adres değişince (başka öneri, toplu sayfada sıradaki hedef, yenilenen imza)
  // durum kendiliğinden "yükleniyor"a döner. Onayla yalnız görülen fotoğrafta açık.
  const [yukleme, setYukleme] = useState<{ uri: string; durum: 'tamam' | 'hata' } | null>(null);
  if (!oneriler.length) return null;
  const o = oneriler[Math.min(indeks, oneriler.length - 1)];
  const uri = adresler[o.yol];
  const onizleme: 'yukleniyor' | 'tamam' | 'hata' = !uri ? 'hata' : yukleme?.uri === uri ? yukleme.durum : 'yukleniyor';
  const atif = oneriAtfi(o);
  const calistir = async (tur: 'onay' | 'ikincil', is: () => Promise<void> | void) => {
    setMesgul(tur);
    setHata(false);
    try {
      await is();
    } catch {
      setHata(true);
    } finally {
      setMesgul(null);
    }
  };

  return (
    <View style={s.kap} testID="onerilen-kapak">
      <View style={s.ust}>
        <Text style={s.etiket}>{ty('kapakOneri.baslik').toLocaleUpperCase('tr-TR')}</Text>
        {oneriler.length > 1 ? (
          <Text style={s.etiket}>{ty('kapakOneri.sayac', { n: indeks + 1, toplam: oneriler.length })}</Text>
        ) : null}
      </View>
      <View style={s.onizleme}>
        {uri ? (
          <Foto
            key={uri}
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            accessibilityLabel={ty('kapakOneri.onizleme', { atif: o.atif })}
            onLoad={() => setYukleme({ uri, durum: 'tamam' })}
            onError={() => setYukleme({ uri, durum: 'hata' })}
          />
        ) : null}
        {onizleme === 'hata' ? (
          <View style={s.onizlemeHata}>
            <Text style={s.hata}>{ty('kapakOneri.onizlemeYuklenemedi')}</Text>
          </View>
        ) : null}
      </View>
      <KapakAtifSatiri atif={atif} />
      {not ? <Text style={s.not}>{not}</Text> : null}
      {hata ? <Text style={s.hata}>{ty('kapakOneri.islemHata')}</Text> : null}
      <View style={s.dugmeler}>
        {/* Bir işlem sürerken diğer düğmeler de basılmaz (çift onay ya da onay sırasında başka öneriye geçme olmasın). */}
        {/* Önizleme yüklenmeden (ya da yüklenemediyse) Onayla kapalı: görülmeyen fotoğraf kapak olmasın. */}
        <Hap tur="vurgu" baslik={ty('kapakOneri.onayla')} yukleniyor={mesgul === 'onay'} devreDisi={!!mesgul || onizleme !== 'tamam'} onPress={() => void calistir('onay', () => onOnayla(o))} />
        {oneriler.length > 1 ? <Hap baslik={baskasiBaslik} devreDisi={!!mesgul} onPress={() => setIndeks((i) => sonrakiOneri(i, oneriler.length))} /> : null}
        <Hap baslik={ikincil.baslik} yukleniyor={mesgul === 'ikincil'} devreDisi={!!mesgul} onPress={() => void calistir('ikincil', ikincil.onPress)} />
      </View>
    </View>
  );
}

/**
 * KK3: gezi ve şehir düzenleme sayfasında (Fotoğraflar sekmesi, kapak satırının üstünde) hedefin bekleyen önerileri.
 * Öneri yoksa hiçbir şey çizilmez. Onaylanınca `onKapak` editörün taslağına yeni kapağı ve atfı yazar (otomatik kayıt eski
 * kapağı geri yazmasın diye).
 */
export function HedefinOnerilenKapagi({ hedef, id, onKapak }: { hedef: KapakHedefi; id: string; onKapak: (k: { kapak_url: string; kapak_atif: KapakAtfi }) => void }) {
  const sorgu = useKapakOnerileri(hedef, id);
  const yenile = useKapakOneriYenile();
  const oneriler = sorgu.data?.oneriler ?? [];
  if (sorgu.isError) return <Text style={s.hata}>{ty('kapakOneri.yuklenemedi')}</Text>;
  if (!oneriler.length) return null;
  return (
    <OnerilenKapak
      key={oneriler.map((o) => o.id).join()}
      oneriler={oneriler}
      adresler={sorgu.data?.adresler ?? {}}
      not={ty('kapakOneri.not')}
      onOnayla={async (o) => {
        onKapak(await kapakOnerisiOnayla(o));
        await yenile();
      }}
      ikincil={{
        baslik: ty('kapakOneri.hicbiri'),
        onPress: async () => {
          if (!window.confirm(ty('kapakOneri.hicbiriOnay', { n: oneriler.length }))) return;
          await kapakOnerileriniReddet(hedef, id);
          await yenile();
        },
      }}
    />
  );
}

const s = StyleSheet.create({
  kap: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: yRenk.ayrac },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  etiket: { fontFamily: yazi.ekstra, fontSize: 11, color: yRenk.ikincil },
  onizleme: { width: '100%', maxWidth: 560, aspectRatio: 3 / 2, borderRadius: 12, overflow: 'hidden', backgroundColor: yRenk.yuzey },
  onizlemeHata: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 12 },
  not: { fontFamily: yazi.normal, fontSize: 11.5, lineHeight: 16.7, color: yRenk.ikincil },
  hata: { fontFamily: yazi.yari, fontSize: 11.5, color: yRenk.hata },
  dugmeler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
