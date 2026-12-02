import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Hap } from '@/components/yonetim/Hap';
import { Aciklama, sutun, YonetimSayfasi } from '@/components/yonetim/Kabuk';
import { OnerilenKapak } from '@/components/yonetim/OnerilenKapak';
import { Rozet } from '@/components/yonetim/Ortak';
import { yRenk } from '@/components/yonetim/tema';
import { duzenlemeYolu, hicbiriOnayMetni, topluSayac, type KapakBekleyen } from '@/features/yonetim/kapakOneri';
import { kapakOnerileriniReddet, kapakOnerisiOnayla, useKapakBekleyenler } from '@/features/yonetim/kapakOneriSorgulari';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

/**
 * #882 KK4: Kapak bekleyenler (menüde "Kapaklar"). Kapağı olmayan ya da önerisi bekleyen bütün gezi ve şehirler sırayla gelir:
 * Onayla (kapak olur, sıradakine geçilir), Başkası (aynı hedefin sıradaki önerisi; KK4 metni), Geç (karar yok; bu oturumda sona kalır).
 * Sayaç başlıkta: "12 kapak bekliyor · 5'inin önerisi var" (#891 KK2). #891: kapağı olan hedefte önerinin yanında
 * "Şimdiki" kapak (KK1), tek sayfadaki gibi onaylı "Hiçbiri" (KK2); sorgu hatasında eski kart gizlenir (KK4). Görünüm
 * BO'nun mevcut parçalarıyla (kâğıt, Rozet, Hap, OnerilenKapak); kanvasta bu sayfanın çizimi yok (tasarım bekliyor).
 */
export default function KapaklarSayfasi() {
  const qc = useQueryClient();
  const sorgu = useKapakBekleyenler();
  const [gecilen, setGecilen] = useState<string[]>([]);
  // #933 KK2: Onayla / Hiçbiri sürerken "Düzenlemeye git" de kapalı (Geç gibi).
  const [mesgul, setMesgul] = useState(false);
  // #891 KK4: yenileme düşünce (hata + eski veri) eski kart ve sayaç gösterilmez; yalnız hata satırı kalır.
  const veri = sorgu.isError ? undefined : sorgu.data;
  const liste = veri?.liste ?? [];
  const sira = liste.filter((b) => !gecilen.includes(b.id));
  const simdiki = sira[0];
  const gec = (b: KapakBekleyen) => setGecilen((g) => [...g, b.id]);
  const yenile = () => qc.invalidateQueries({ queryKey: ['yonetim'] });

  return (
    <YonetimSayfasi
      baslik={ty('kapakOneri.toplu.baslik')}
      rozet={veri ? <Rozet tur={liste.length ? 'bekliyor' : 'basari'} etiket={topluSayac(liste)} /> : null}>
      {sorgu.isPending ? <Aciklama>{ty('kapakOneri.toplu.yukleniyor')}</Aciklama> : null}
      {sorgu.isError ? <Aciklama>{ty('kapakOneri.toplu.yuklenemedi')}</Aciklama> : null}
      {veri && !liste.length ? <Aciklama>{ty('kapakOneri.toplu.bitti')}</Aciklama> : null}
      {liste.length && !simdiki ? (
        <View style={s.satir}>
          <Aciklama>{ty('kapakOneri.toplu.sonu', { n: liste.length })}</Aciklama>
          <Hap kucuk baslik={ty('kapakOneri.toplu.basaDon')} onPress={() => setGecilen([])} />
        </View>
      ) : null}
      {simdiki ? (
        <View style={[sutun.kagit, s.kagit]} key={simdiki.id}>
          <View style={s.satir}>
            <View style={s.baslikKap}>
              <Text style={s.etiket}>
                {`${ty(`kapakOneri.toplu.hedef.${simdiki.hedef}`)} · ${ty(simdiki.yayin ? 'kapakOneri.toplu.yayinda' : 'kapakOneri.toplu.taslak')}`}
              </Text>
              <Text accessibilityRole="header" style={s.ad} numberOfLines={2}>
                {simdiki.ad}
              </Text>
            </View>
            <Hap kucuk baslik={ty('kapakOneri.toplu.duzenle')} devreDisi={mesgul} onPress={() => router.push(duzenlemeYolu(simdiki) as Href)} />
          </View>
          {simdiki.oneriler.length ? (
            <OnerilenKapak
              oneriler={simdiki.oneriler}
              adresler={veri?.adresler ?? {}}
              simdikiKapak={simdiki.kapak_url}
              not={simdiki.kapak_url ? ty('kapakOneri.mevcutKapak') : undefined}
              onMesgul={setMesgul}
              onOnayla={async (o) => {
                await kapakOnerisiOnayla(o);
                await yenile();
              }}
              baskasiBaslik={ty('kapakOneri.baskasiKisa')}
              ikincil={{
                baslik: ty('kapakOneri.hicbiri'),
                erisimEtiketi: ty('kapakOneri.hicbiriErisim'),
                onPress: async () => {
                  if (!window.confirm(hicbiriOnayMetni(simdiki.oneriler.length))) return;
                  await kapakOnerileriniReddet(simdiki.hedef, simdiki.id);
                  await yenile();
                },
              }}
              gec={{ baslik: ty('kapakOneri.gec'), onPress: () => gec(simdiki) }}
            />
          ) : (
            <>
              <Aciklama>{ty('kapakOneri.toplu.oneriYok')}</Aciklama>
              <View style={s.dugmeler}>
                <Hap baslik={ty('kapakOneri.gec')} onPress={() => gec(simdiki)} />
              </View>
            </>
          )}
        </View>
      ) : null}
    </YonetimSayfasi>
  );
}

const s = StyleSheet.create({
  kagit: { maxWidth: 680, width: '100%' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslikKap: { flex: 1, minWidth: 0, gap: 2 },
  etiket: { fontFamily: yazi.ekstra, fontSize: 11, color: yRenk.ikincil },
  ad: { fontFamily: yazi.ekstra, fontSize: 18, color: yRenk.metin },
  dugmeler: { flexDirection: 'row', gap: 8 },
});
