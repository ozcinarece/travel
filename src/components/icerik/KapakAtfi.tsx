import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';

import { googleYazarBaglantisi, lisansKisaAdi, tripmateMi, type KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import { t } from '@/i18n';
import { anaV5, renk, yazi } from '@/theme';

import { KapakAtfiPenceresi } from './KapakAtfiPenceresi';

/** Kanvas 29i: kutu kapağın sağ alt köşesinde, sağdan 16, alttan 12. Başlık bu kadar yukarıda durur (üst üste binmez). */
export const ATIF_BASLIK_BOSLUGU = 44;

/**
 * #569 KK2: `sade` — kutusuz, 10 px beyaz %85 yazı (kanvas `Ana_v9_*` seyahat kartı, sağ üst, sağdan 12 · üstten 10);
 * dokunma alanı 44 pt (iç boşlukla), pencere aynı.
 * #345 KK4 (kanvas 29i · A/B/C/E): kapak fotoğrafının atfı — 22 px kutu, köşe 8, #0E1430 %62, beyaz Figtree 600 12 px;
 * en çok 220 px, yazar "…" ile kısalır, lisans kesilmez. Commons fotoğrafında dokununca "Fotoğraf hakkında" (E) açılır;
 * "Foto: Tripmate" dokunulmaz. Dokunma alanı 44 pt (görünmez dolgu).
 */
export function KapakAtfi({ atif, stil, sade = false, satir = false, dokunmaPayi }: { atif: Atif; stil?: StyleProp<ViewStyle>; sade?: boolean; satir?: boolean; /** Yalnız `satir`: dokunma payı (varsayılan üst/alt 14; 44 pt). */ dokunmaPayi?: Insets }) {
  const [acik, setAcik] = useState(false);
  if (satir) return <AtifSatiri atif={atif} stil={stil} dokunmaPayi={dokunmaPayi} />;
  const konum = [s.konum, sade && s.sadeKonum, stil];
  if (tripmateMi(atif)) {
    return (
      <View style={konum} accessible accessibilityLabel={t('kapak.erisimTripmate')}>
        <View style={sade ? s.sadeKutu : s.kutu}>
          <Text style={sade ? s.sadeMetin : s.metin} numberOfLines={1}>
            {t('kapak.atifTripmate')}
          </Text>
        </View>
      </View>
    );
  }
  const kisa = lisansKisaAdi(atif.lisans);
  const temel = atif.lisans ? t('kapak.erisim', { yazar: atif.yazar, lisans: atif.lisans }) : t('kapak.erisimLisanssiz', { yazar: atif.yazar });
  const kutu = <AtifKutusu yazar={atif.yazar} ek={kisa ? t('kapak.atifLisans', { lisans: kisa }) : null} sade={sade} />;
  if (!atif.kaynak_url) {
    return (
      <View style={konum} accessible accessibilityLabel={temel}>
        {kutu}
      </View>
    );
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('kapak.erisimKaynak', { atif: temel })} onPress={() => setAcik(true)} hitSlop={sade ? undefined : { top: 11, bottom: 11, left: 8, right: 8 }} style={konum} testID="kapak-atfi">
        {kutu}
      </Pressable>
      <KapakAtfiPenceresi atif={atif} acik={acik} onKapat={() => setAcik(false)} />
    </>
  );
}

/**
 * Google fotoğrafı (yalnız canlı gösterim: mekan paneli, galeri): aynı kutu, "Foto: {yazar} · Google Maps".
 * #351 KK2: Google yazarın sayfası (`uri`) geldiyse kutuya dokununca tarayıcıda açılır; görünüm aynı, dokunma alanı 44 pt.
 * `uri` yoksa dokunulmaz (bugünkü gibi).
 */
export function GoogleFotoAtfi({ yazar, uri, stil }: { yazar: string | null | undefined; uri?: string | null; stil?: StyleProp<ViewStyle> }) {
  const y = yazar?.trim();
  const baglanti = googleYazarBaglantisi(y, uri);
  if (y && baglanti) {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('kapak.erisimGoogleBaglanti', { atif: t('kapak.erisimGoogle', { yazar: y }) })}
        onPress={() => {
          WebBrowser.openBrowserAsync(baglanti).catch(() => {});
        }}
        hitSlop={{ top: 11, bottom: 11, left: 8, right: 8 }}
        style={[s.konum, stil]}
        testID="google-foto-atfi">
        <AtifKutusu yazar={y} ek={t('kapak.atifGoogle')} />
      </Pressable>
    );
  }
  return (
    <View style={[s.konum, stil]} pointerEvents="none" accessible accessibilityLabel={y ? t('kapak.erisimGoogle', { yazar: y }) : t('kapak.atifGoogleYazarsiz')}>
      {y ? (
        <AtifKutusu yazar={y} ek={t('kapak.atifGoogle')} />
      ) : (
        <View style={s.kutu}>
          <Text style={s.metin} numberOfLines={1}>
            {t('kapak.atifGoogleYazarsiz')}
          </Text>
        </View>
      )}
    </View>
  );
}

/**
 * #681 KK2 (kanvas `HazirGezi_v7_Plan`): hazır gezide atıf kutusuz, başlık bloğunun son satırı — 12 px `#5B6178`, ince alt
 * çizgi (`#C3C9D6`, kabın alt kenarı). Metin ve ekran okuyucu etiketi kutuyla aynı; yazar "…" ile kısalır, lisans kesilmez. Dokununca
 * "Fotoğraf hakkında" açılır; kaynak yoksa (ör. "Foto: Tripmate") dokunulmaz ve alt çizgi yok. Dokunma alanı 44 pt.
 */
function AtifSatiri({ atif, stil, dokunmaPayi = SATIR_PAYI }: { atif: Atif; stil?: StyleProp<ViewStyle>; dokunmaPayi?: Insets }) {
  const [acik, setAcik] = useState(false);
  const tripmate = tripmateMi(atif);
  const kisa = tripmate ? null : lisansKisaAdi(atif.lisans);
  const etiket = tripmate ? t('kapak.erisimTripmate') : atif.lisans ? t('kapak.erisim', { yazar: atif.yazar, lisans: atif.lisans }) : t('kapak.erisimLisanssiz', { yazar: atif.yazar });
  const dokunulur = !tripmate && !!atif.kaynak_url;
  const metin = s.satirMetin;
  // #681 inceleme 1: alt çizgi metin süsü değil kabın alt kenarı (Android `textDecorationColor`'ı yok saymaz, iki platform aynı).
  const icerik = (
    <View style={[s.satirKap, dokunulur && s.satirCizgi]} testID="kapak-atif-satir-kap">
      <Text style={[metin, s.yazar]} numberOfLines={1} ellipsizeMode="tail">
        {tripmate ? t('kapak.atifTripmate') : t('kapak.atif', { yazar: atif.yazar })}
      </Text>
      {kisa ? <Text style={[metin, s.ek]}>{` ${t('kapak.atifLisans', { lisans: kisa })}`}</Text> : null}
    </View>
  );
  if (!dokunulur) {
    return (
      <View style={[s.satir, stil]} accessible accessibilityLabel={etiket} testID="kapak-atif-satiri">
        {icerik}
      </View>
    );
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('kapak.erisimKaynak', { atif: etiket })} onPress={() => setAcik(true)} hitSlop={dokunmaPayi} style={[s.satir, stil]} testID="kapak-atif-satiri">
        {icerik}
      </Pressable>
      <KapakAtfiPenceresi atif={atif} acik={acik} onKapat={() => setAcik(false)} />
    </>
  );
}

const SATIR_PAYI: Insets = { top: 14, bottom: 14 };

function AtifKutusu({ yazar, ek, sade = false }: { yazar: string; ek: string | null; sade?: boolean }) {
  const metin = sade ? s.sadeMetin : s.metin;
  return (
    <View style={sade ? s.sadeKutu : s.kutu}>
      <Text style={[metin, s.yazar]} numberOfLines={1} ellipsizeMode="tail">
        {t('kapak.atif', { yazar })}
      </Text>
      {ek ? <Text style={[metin, s.ek]}>{ek}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  konum: { position: 'absolute', right: 16, bottom: 12 },
  kutu: { height: 22, maxWidth: 220, paddingHorizontal: 8, borderRadius: 8, backgroundColor: 'rgba(14,20,48,0.62)', flexDirection: 'row', alignItems: 'center', gap: 4 },
  metin: { fontFamily: yazi.yari, fontSize: 12, lineHeight: 16, color: renk.zemin },
  // #569 KK2 (kanvas `Ana_v9_*`): seyahat kartında kutusuz atıf — 10 px, beyaz %85, kartın sağ üstünde (konumu çağıran verir).
  // Dokunma alanı 44 pt kartın içinde kalır (Android'de kart dışına taşan hitSlop dokunmaz): kutu kartın sağ üst köşesinde,
  // yazı içeride sağdan 12, üstten 10.
  sadeKonum: { right: 0, top: 0, bottom: undefined, minHeight: 44, minWidth: 44, paddingTop: 10, paddingRight: 12, paddingLeft: 12, alignItems: 'flex-end' },
  sadeKutu: { maxWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 3 },
  sadeMetin: { fontFamily: yazi.normal, fontSize: 10, lineHeight: 13, color: 'rgba(255,255,255,0.85)' },
  yazar: { flexShrink: 1, minWidth: 0 },
  satir: { alignSelf: 'flex-start', maxWidth: '100%', paddingTop: 2 },
  satirKap: { flexDirection: 'row', alignItems: 'center' },
  satirMetin: { fontFamily: yazi.normal, fontSize: 12, lineHeight: 16, color: anaV5.ikincil },
  satirCizgi: { borderBottomWidth: 1, borderBottomColor: anaV5.inceKenar, paddingBottom: 2 },
  ek: { flexShrink: 0 },
});
