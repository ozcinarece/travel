// #401 KK5–KK6 (Marka kimliği kanvası, `Ekran07cIlOnerileri` A–D): il listesinin gövdesi — sihirbaz (A–B), Yer ekle (C) ve
// Şehir rehberi › Gezilecek yerler (D) aynı bileşeni kullanır. Satırlar v5 sade yer satırı ("Kategori · İlçe · N km" + neden,
// ★ yok), sıra her zaman `sira`, seçili sekmeye göre süzülür. En altta kapalı "Yakındaki diğer yerler": dokununca o sekmenin
// Google yakın araması çalışır (kapalıyken 0 istek), satırlarda ★ puan kalır; alınamazsa hata metni ve "Tekrar dene".
// Sekme satırı ve süzme durumu ekranın elinde (sekme satırı listenin dışında, sabit; harita da aynı sekmeyle süzülür).
import { useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Buton } from '@/components/ui/Buton';
import { YerSatiri } from '@/components/ortak/YerSatiri';
import { googleAltSatiri, ilYeriAltSatiri, ilYeriMekani, sekmeyeGore, useIlFotolari, YAKIN_CIP, yakindakiDigerleri, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { googleMekani, useGoogleListesi, type OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { t } from '@/i18n';
import { anaV5, minDokunma, renk, yazi } from '@/theme';

/** Fotoğraf ilk bu kadar satır için istenir; kaydırdıkça bu kadar büyür (Pro foto maskesi). */
export const FOTO_PARCASI = 20;
const KENAR = 16;

type Props = {
  /** İlin bütün yayındaki listesi (Google sonuçlarından ayıklamak için); görünen satırlar `sekme` ile süzülür. */
  yerler: readonly IlYeri[];
  sekme: IlSekmesi;
  /** "Yakındaki diğer yerler" isteğinin önbellek anahtarı (seyahat kimliği). */
  anahtar: string;
  /** Google yakın aramasının merkezi; yoksa istek atılmaz. */
  merkez: { lat: number; lng: number } | null;
  listede: (placeId: string) => boolean;
  /** #720 KK2: listede ama güne atanamadı (Yer ekle gün bağlamı); ✓ "{ad}, güne eklenemedi. Tekrar dene." okunur. */
  bekleyen?: (placeId: string) => boolean;
  /** #736 KK1–KK2: gün bağlamında listede, seçili günde ve bekleyende olmayan yerin ✓'ü dokununca güne ekler: seçili günün sırası
   * (yoksa null — ✓ "listende, çıkarmak için dokun"). */
  guneEklenir?: (placeId: string) => number | null;
  mesgulId: string | null;
  /** + / ✓. İl satırında `neden` = 'rehber', Google satırında null ya da 'oneCikan'. */
  onDegistir: (m: OnerilenMekan) => void;
  /** Satıra dokunma (mekan paneli). */
  onAc: (m: OnerilenMekan) => void;
  /** Listenin üstünde, listeyle birlikte kayan içerik (sihirbazda mini harita). */
  ust?: ReactElement | null;
  /** Çekmece içinde: yükseklik ve kaydırma bildirimi (`useSayfaKaydirma`). */
  stil?: StyleProp<ViewStyle>;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  cekmece?: boolean;
};

export function IlYerListesi({ yerler, sekme, anahtar, merkez, listede, bekleyen, guneEklenir, mesgulId, onDegistir, onAc, ust, stil, onScroll, cekmece }: Props) {
  const [yakinAcik, setYakinAcik] = useState(false);
  const [fotoSiniri, setFotoSiniri] = useState(FOTO_PARCASI);
  const gorunen = useMemo(() => sekmeyeGore(yerler, sekme), [yerler, sekme]);
  const fotoIdleri = useMemo(() => gorunen.slice(0, fotoSiniri).flatMap((y) => (y.place_id ? [y.place_id] : [])), [gorunen, fotoSiniri]);
  const fotolar = useIlFotolari(fotoIdleri);
  const ilIdleri = useMemo(() => new Set(yerler.flatMap((y) => (y.place_id ? [y.place_id] : []))), [yerler]);

  // Yakındaki diğer yerler: yalnız açıkken istek (sekmenin kümesi; 24 sa önbellek).
  const google = useGoogleListesi(anahtar, YAKIN_CIP[sekme ?? 'hepsi'], merkez, yakinAcik);
  const digerleri = useMemo(() => yakindakiDigerleri(google.data ?? [], ilIdleri), [google.data, ilIdleri]);

  const alt = (
    // #700 inceleme (`Ekran07cIlOnerileri` C/B): kapalıyken gri düğme (#F6F7FA, köşe 14, en az 48, üstte 6); açıkken 6 px
    // ayraç çizgisi altında saydam başlık.
    <View style={yakinAcik ? s.yakinAcik : s.yakinKapali} testID="yakin-kutu">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: yakinAcik }}
        onPress={() => setYakinAcik((a) => !a)}
        testID="yakin-baslik"
        style={({ pressed }) => [yakinAcik ? s.yakinBaslik : s.yakinDugme, pressed && { opacity: 0.8 }]}>
        <Text style={s.yakinMetin}>{t('ilOneri.yakindaki')}</Text>
        <Text style={s.atif}>{t('ilOneri.googleAtif')}</Text>
        <Svg testID={yakinAcik ? 'yakin-ok-yukari' : 'yakin-ok-asagi'} width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d={yakinAcik ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
        </Svg>
      </Pressable>
      {yakinAcik ? (
        google.isPending ? (
          <ActivityIndicator color={renk.ana} style={{ marginVertical: 16 }} accessibilityLabel={t('ilOneri.yakinYukleniyor')} />
        ) : google.isError ? (
          // #443 inceleme 4: uygulamadaki hata kalıbı — metin ve altında "Tekrar dene".
          <View style={s.hata} testID="yakin-hata">
            <Text style={s.bos}>{t('ilOneri.yakinHata')}</Text>
            <Buton baslik={t('ilOneri.tekrarDene')} tur="ikincil" onPress={() => google.refetch()} yukleniyor={google.isFetching} />
          </View>
        ) : digerleri.length === 0 ? (
          <Text style={s.bos}>{t('sihirbaz.onerilenler.bos')}</Text>
        ) : (
          digerleri.map((y, i) => {
            const m = googleMekani(y, false);
            return (
              <YerSatiri
                key={y.place_id}
                ad={y.ad}
                alt={googleAltSatiri(y, merkez)}
                foto={y.foto_uri}
                ayrac={i < digerleri.length - 1}
                ekle={{ listede: listede(y.place_id), bekliyor: bekleyen?.(y.place_id), gunNo: guneEklenir?.(y.place_id), mesgul: mesgulId === y.place_id, onPress: () => onDegistir(m) }}
                onPress={() => onAc(m)}
              />
            );
          })
        )
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={gorunen}
      keyExtractor={(y) => y.id}
      style={stil}
      onScroll={onScroll}
      scrollEventThrottle={onScroll ? 16 : undefined}
      bounces={cekmece ? false : undefined}
      overScrollMode={cekmece ? 'never' : undefined}
      contentContainerStyle={s.liste}
      ListHeaderComponent={ust}
      ListFooterComponent={alt}
      ListEmptyComponent={<Text style={s.bos}>{t('sihirbaz.onerilenler.bos')}</Text>}
      keyboardShouldPersistTaps="handled"
      onEndReachedThreshold={0.5}
      onEndReached={() => setFotoSiniri((n) => (n < gorunen.length ? n + FOTO_PARCASI : n))}
      renderItem={({ item, index }) => {
        const m = ilYeriMekani(item, item.place_id ? fotolar.data?.[item.place_id] : null);
        return (
          <YerSatiri
            ad={item.ad}
            alt={ilYeriAltSatiri(item)}
            neden={item.neden}
            foto={m?.foto_uri}
            ayrac={index < gorunen.length - 1}
            ekle={m ? { listede: listede(m.place_id), bekliyor: bekleyen?.(m.place_id), gunNo: guneEklenir?.(m.place_id), mesgul: mesgulId === m.place_id, onPress: () => onDegistir(m) } : undefined}
            onPress={m ? () => onAc(m) : undefined}
          />
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  liste: { paddingHorizontal: KENAR, paddingBottom: 16 },
  hata: { alignItems: 'center', gap: 4, paddingBottom: 16 },
  yakinAcik: { marginTop: 14, paddingTop: 12, borderTopWidth: 6, borderTopColor: anaV5.satirZemin },
  yakinKapali: { marginTop: 6 },
  yakinBaslik: { minHeight: minDokunma, flexDirection: 'row', alignItems: 'center', gap: 10 },
  yakinDugme: { minHeight: 48, borderRadius: 14, backgroundColor: anaV5.satirZemin, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  yakinMetin: { flex: 1, fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  atif: { fontFamily: yazi.normal, fontSize: 11, color: renk.soluk },
  bos: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil, textAlign: 'center', paddingVertical: 24 },
});
