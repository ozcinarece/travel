// #737 KK2: kalkış şehri seçimi — ev şehri yoksa "Nasıl gidelim?" ilk açılışta sorar; şehir çipine dokununca da açılır.
// Arama Autocomplete (yalnız şehirler, istemcide izinli); seçimde yalnız place_id ve şehir adı alınır (Details isteği yok).
// Bu sayfanın kendi panosu kanvasta yok (tasarım bekliyor): sihirbazın "Nereye gidiyorsun?" arama kutusu ve satırlarıyla kuruldu.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AltPencere } from '@/components/ui/AltPencere';
import { Ikon } from '@/components/ui/Ikon';
import { GoogleAtfi } from '@/components/yerler/GoogleAtfi';
import type { Kalkis } from '@/features/yol/hesap';
import { placesHatasi, useSehirOnerileri, yeniOturumJetonu } from '@/features/yerler/api';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { baslikStili, minDokunma, renk, yazi, yolV15 } from '@/theme';

/**
 * `uyari`: seçim kabul edilmediyse (ör. gezinin kendi şehri) arama kutusunun altında kısa not; sayfa açık kalır.
 * #771 KK6: uyarı iki platformda da bir kez duyurulur (#403 tek duyuru kalıbı; iOS `accessibilityRole="alert"`ı kendiliğinden
 * okumaz). Arama metni değişince `onUyariSil` ile kalkar.
 */
export function KalkisSecici({
  acik,
  onKapat,
  onSec,
  uyari,
  onUyariSil,
}: {
  acik: boolean;
  onKapat: () => void;
  onSec: (k: Kalkis) => void;
  uyari?: string | null;
  onUyariSil?: () => void;
}) {
  const [sorgu, setSorgu] = useState('');
  useOlayDuyurusu(acik ? uyari : null);
  const yaz = (m: string) => {
    setSorgu(m);
    if (uyari) onUyariSil?.();
  };
  const [jeton, setJeton] = useState(yeniOturumJetonu);
  const listeAcik = acik && sorgu.trim().length >= 2;
  const oneriler = useSehirOnerileri(listeAcik ? sorgu : '', jeton);
  const sec = (k: Kalkis) => {
    setSorgu('');
    setJeton(yeniOturumJetonu());
    onSec(k);
  };
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('yol.kalkis.kapat')} klavye kaydirilir gorunus="durak">
      <View style={s.govde}>
        <Text accessibilityRole="header" style={s.baslik}>
          {t('yol.kalkis.baslik')}
        </Text>
        <View style={s.arama}>
          <Ikon ad="ara" boyut={20} renk={renk.ana} kalinlik={2.4} />
          <TextInput
            accessibilityLabel={t('yol.kalkis.ara')}
            placeholder={t('yol.kalkis.ara')}
            placeholderTextColor={renk.soluk}
            value={sorgu}
            onChangeText={yaz}
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="search"
            style={s.girdi}
          />
          {listeAcik && (oneriler.isFetching && !oneriler.isPlaceholderData) ? <ActivityIndicator color={renk.ikincil} /> : null}
        </View>
        {uyari ? (
          <Text style={s.uyari} {...webCanliBolge}>
            {uyari}
          </Text>
        ) : null}
        {listeAcik ? (
          <View>
            {oneriler.isError ? <Text style={s.bos}>{placesHatasi(oneriler.error, t('yol.kalkis.araHata'))}</Text> : null}
            {oneriler.data?.length === 0 ? <Text style={s.bos}>{t('yol.kalkis.sonucYok')}</Text> : null}
            {oneriler.data?.map((o) => (
              <Pressable key={o.place_id} accessibilityRole="button" onPress={() => sec({ place_id: o.place_id, ad: o.ana })} style={({ pressed }) => [s.satir, pressed && { opacity: 0.7 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.ana} numberOfLines={1}>
                    {o.ana}
                  </Text>
                  <Text style={s.ikincil} numberOfLines={1}>
                    {o.ikincil}
                  </Text>
                </View>
                <Text style={s.ok}>›</Text>
              </Pressable>
            ))}
            {oneriler.data && oneriler.data.length > 0 ? <GoogleAtfi /> : null}
          </View>
        ) : null}
      </View>
    </AltPencere>
  );
}

const s = StyleSheet.create({
  govde: { gap: 12, minHeight: 260 },
  baslik: { ...baslikStili(20), color: renk.metin },
  arama: { minHeight: 56, paddingVertical: 8, paddingLeft: 16, paddingRight: 10, borderRadius: 16, borderWidth: 2, borderColor: renk.ana, flexDirection: 'row', alignItems: 'center', gap: 10 },
  girdi: { flex: 1, fontFamily: yazi.yari, fontSize: 16, color: renk.metin, paddingVertical: 0 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: minDokunma, borderTopWidth: 1, borderTopColor: renk.ayrac },
  ana: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  ikincil: { fontFamily: yazi.normal, fontSize: 12, color: renk.ikincil },
  ok: { fontFamily: yazi.kalin, fontSize: 18, color: renk.soluk },
  // Yol ekranının not satırıyla aynı (12 pt, ikincil).
  uyari: { fontFamily: yazi.normal, fontSize: 12, color: yolV15.ikincil },
  bos: { fontFamily: yazi.normal, fontSize: 14, color: renk.ikincil, paddingVertical: 10 },
});
