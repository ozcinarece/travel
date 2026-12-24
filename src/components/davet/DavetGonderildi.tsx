// #573 KK5 (UX önerileri kanvası `Davet_v1_Gonderildi`): davet eden taraf, "Geziyi oluştur"dan sonra açılan çekmece.
// "{Gezi} hazır" (24/800), "{Adlar}'e davet gitti." (15, ikincil, satır 1,45), kişi listesi (satır en az 48, 40 pt yuvarlak yüz,
// 16/700 ad, sağda 14/600 durum: Bekliyor / Katıldı / Gelemiyor), birincil "Geziye git" (Mandalina, 52 pt, köşe 26, 16/700)
// ve ikincil "Linki de paylaş" (48 pt, Gece yazı 15/700, 18 px bağlantı ikonu). Çekmece: perde Lacivert %38, köşe 22.
// #608 KK4 (kanvas `Davet_v2_Gonderildi`): Katıldı Yeşil 14/700 önünde 16 px tik; Bekliyor 14/600 `#5B6178`; geri çeviren
// "Gelemiyor" (kırmızı yok): ad ve durum `#5B6178`, yüz %50 soluk. Özet cümlesi duruma göre (`gonderildiOzeti`).
// Bileşen yalnız görünüş; #574 "Geziyi oluştur" sonrası bağlar: kişiler `arkadaslarim()` adları + `useGonderilenDavetler`
// durumları (`kisiDurumu`), "Linki de paylaş" mevcut davet linkiyle sistem paylaşım menüsü (`useDavetPaylas`).
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { kisiYuzu } from '@/components/geziKur/RotaKarti';
import { AltPencere } from '@/components/ui/AltPencere';
import { Avatar } from '@/components/ui/Avatar';
import { durumMetni, gonderildiOzeti, type GosterilenDurum } from '@/features/davet/uygulamaIci';
import { t } from '@/i18n';
import { anaV5, renk, yazi } from '@/theme';

export type GonderilenKisi = { id: string; ad: string; foto?: string | null; durum: GosterilenDurum };

type Props = {
  acik: boolean;
  /** Gezinin adı (yoksa şehir). */
  gezi: string;
  kisiler: GonderilenKisi[];
  onGeziyeGit: () => void;
  onLinkiPaylas: () => void;
  onKapat: () => void;
  /** #614 madde 2: seyahat verisi gelene kadar "Linki de paylaş" meşgul görünür; veri gelince paylaşım kendiliğinden açılır. */
  linkMesgul?: boolean;
  /** #714 KK2: kendiliğinden açılan link paylaşımı seyahati okuyamadı; hata "Linki de paylaş"ın altında satır olarak yazılır. */
  linkHatasi?: string | null;
};

export function DavetGonderildi({ acik, gezi, kisiler, onGeziyeGit, onLinkiPaylas, onKapat, linkMesgul = false, linkHatasi = null }: Props) {
  // #714 KK2: yeni çizilen satırın canlı bölgesi iOS'ta yok, Android'de çoğu zaman okunmuyor; hata ayrıca duyurulur.
  useEffect(() => {
    if (linkHatasi) AccessibilityInfo.announceForAccessibility(linkHatasi);
  }, [linkHatasi]);
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('davet.gonderildi.kapat')} gorunus="davet">
      <Text accessibilityRole="header" style={s.baslik}>
        {t('davet.gonderildi.baslik', { gezi })}
      </Text>
      <Text style={s.metin}>{gonderildiOzeti(kisiler)}</Text>
      <View style={s.liste}>
        {kisiler.map((k) => {
          // #714 KK1: yüz rengi kimlikten (`kisiYuzu`); "Kimlerle?"de seçilen kişi burada da aynı renkte.
          const [zemin, harf] = kisiYuzu(k.id);
          const gelemiyor = k.durum === 'reddetti';
          return (
            <View key={k.id} style={s.satir} accessible accessibilityLabel={`${k.ad}, ${durumMetni(k.durum)}`} testID={`gonderilen-${k.id}`}>
              {k.foto ? (
                <View style={gelemiyor && s.soluk} testID={`gonderilen-yuz-${k.id}`}>
                  <Avatar ad={k.ad} url={k.foto} boyut={40} yuvarlak />
                </View>
              ) : (
                <View style={[s.yuz, { backgroundColor: zemin }, gelemiyor && s.soluk]} testID={`gonderilen-yuz-${k.id}`}>
                  <Text style={[s.yuzHarf, { color: harf }]}>{k.ad.trim().charAt(0).toLocaleUpperCase('tr') || '?'}</Text>
                </View>
              )}
              <Text style={[s.ad, gelemiyor && s.adSoluk]} numberOfLines={1}>
                {k.ad}
              </Text>
              {k.durum === 'katildi' ? (
                <View style={s.katildi} testID={`gonderilen-katildi-${k.id}`}>
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.basariMetin} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <Path d="M5 12.5l4.5 4.5L19 7.5" />
                  </Svg>
                  <Text style={s.katildiMetin}>{durumMetni(k.durum)}</Text>
                </View>
              ) : (
                <Text style={s.durum}>{durumMetni(k.durum)}</Text>
              )}
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" onPress={onGeziyeGit} style={({ pressed }) => [s.birincil, pressed && s.basili]} testID="davet-geziye-git">
        <Text style={s.birincilMetin}>{t('davet.gonderildi.geziyeGit')}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: linkMesgul, busy: linkMesgul }}
        disabled={linkMesgul}
        onPress={onLinkiPaylas}
        style={({ pressed }) => [s.ikincil, pressed && s.basili]}
        testID="davet-linki-paylas">
        {linkMesgul ? (
          // Veri beklenirken bağlantı ikonunun yerinde Gece döner gösterge (metin aynı kalır).
          <View style={s.ikonYeri}>
            <ActivityIndicator size="small" color={renk.ana} />
          </View>
        ) : (
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
            <Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </Svg>
        )}
        <Text style={s.ikincilMetin}>{t('davet.gonderildi.linkiPaylas')}</Text>
      </Pressable>
      {linkHatasi ? (
        <Text style={s.hata} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="davet-link-hatasi">
          {linkHatasi}
        </Text>
      ) : null}
    </AltPencere>
  );
}

const s = StyleSheet.create({
  baslik: { marginTop: 4, fontFamily: yazi.ekstra, fontSize: 24, letterSpacing: -0.24, color: renk.metin },
  metin: { paddingTop: 6, fontFamily: yazi.normal, fontSize: 15, lineHeight: 22, color: renk.ikincil },
  liste: { paddingTop: 16, gap: 4 },
  satir: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  yuz: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  yuzHarf: { fontFamily: yazi.ekstra, fontSize: 14 },
  ad: { flex: 1, fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  adSoluk: { color: anaV5.ikincil },
  soluk: { opacity: 0.5 },
  durum: { fontFamily: yazi.yari, fontSize: 14, color: anaV5.ikincil },
  katildi: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  katildiMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.basariMetin },
  basili: { opacity: 0.85 },
  birincil: { marginTop: 20, height: 52, borderRadius: 26, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  birincilMetin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  ikincil: { marginTop: 8, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  // Gösterge ikonun 18 pt yerinde durur; metin kaymaz.
  ikonYeri: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  ikincilMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  // #714 KK2: beyaz zeminde 12/600 hata satırı (#B42318, kontrast ≥ 4,5:1; paylaşım çekmecesindeki hata satırıyla aynı), ortalı.
  hata: { marginTop: 4, fontFamily: yazi.yari, fontSize: 12, lineHeight: 17, color: renk.uyariMetin, textAlign: 'center' },
});
