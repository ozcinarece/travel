// #667 KK1 (UX önerileri kanvası › "Plan v13 · ONAYLI": `Plan_v13_Hazir`): "Planın hazır" tam ekran (eski #396 çekmecesinin
// yerine). Sol üstte X (22 px, çizgi 2,4); ortada 44 pt yeşil tik dairesi ve "Planın hazır" 26/800. Davetiye kartı (kenar 24,
// köşe 20, gölge 0 6 24 %12): 170 pt şehir kapağı (Commons kapağı ve atfı; yoksa seyahat kapağı yer tutucusu), gezi adı 21/800
// ve "7–9 Ocak · 3 gün" 14; gün çubukları (13/700 "1. gün", 8 pt çubuk: dolgu = süre / 8 sa gün renginde, boş gün 1,5 pt kesik
// #9AA6C8 ve 12/700 Gece "Boş"; alt satır 12 "4 durak · 5 sa"); davet edenin 32 pt yüzü, "Ece seni İzmir'e çağırıyor" 14/700 ve
// boş gün varsa "3. günü birlikte dolduralım" 13. Kartın altında "Arkadaşların bu kartı görecek" 13; turuncu "Davetiyeyi gönder"
// (52 pt) ve altında "Plana geç" 15/700 Gece.
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { TuruncuDugme } from '@/components/gezi/SeyahatV7';
import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Avatar } from '@/components/ui/Avatar';
import { Foto } from '@/components/ui/Foto';
import { Ikon } from '@/components/ui/Ikon';
import type { KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import { cubukEtiketi, type HazirCubugu } from '@/features/plan/planHazir';
import { t } from '@/i18n';
import { anaV5, minDokunma, planV13, renk, yazi } from '@/theme';

/** Kanvasta 3 gün tek satırda; daha uzun gezide çubuklar 3'erli satırlara iner (kanvasta yok, aynı çubuk). */
const SATIR_BASI = 3;

export type DavetEden = { ad: string; url: string | null; zemin: string; harf: string; metin: string };

type Props = {
  acik: boolean;
  /** Kapak: şehrin Commons kapağı ve atfı; `uri` yoksa seyahat kimliğinden yer tutucu tonu. */
  kapak: { uri: string | null; atif: Atif | null };
  kapakKimlik: string;
  ad: string;
  tarih: string;
  cubuklar: HazirCubugu[];
  /** Davet eden (oturumdaki üye); adı bilinmiyorsa satır yok. */
  davetEden: DavetEden | null;
  /** "3. günü birlikte dolduralım"; boş gün yoksa null. */
  bosMetni: string | null;
  onGonder: () => void;
  onPlanaGec: () => void;
  /** X (ve Android geri): Plan genel bakış. */
  onKapat: () => void;
  /** Modal göründü (`onShow`; iOS'ta kayma animasyonu bitti). Otomatik paylaşım bundan sonra açılır. */
  onGorundu?: () => void;
  /** Ekranın altında kısa bildirim (web'de "Link kopyalandı"). */
  bildirim?: string | null;
  /** Ekranın üstünde açılacak çekmeceler (profil onayı): tam ekran modalın içinde çizilir. */
  children?: ReactNode;
};

export function PlanHazirV13(p: Props) {
  const kenar = useSafeAreaInsets();
  const satirlar: HazirCubugu[][] = [];
  for (let i = 0; i < p.cubuklar.length; i += SATIR_BASI) satirlar.push(p.cubuklar.slice(i, i + SATIR_BASI));
  return (
    <Modal visible={p.acik} animationType="slide" onRequestClose={p.onKapat} onShow={p.onGorundu}>
      <View style={s.ekran} testID="plan-hazir">
        {/* Kanvas: X ikonunun üstü durum çubuğunun 5 altında, başlık bloğu 6 altında; 44'lük kutu dikeyde negatif boşlukla. */}
        <View style={[s.ust, { paddingTop: kenar.top + 5 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('planV13.hazir.kapat')} onPress={p.onKapat} style={({ pressed }) => [s.kapat, pressed && { opacity: 0.6 }]}>
            <Ikon ad="kapat" boyut={22} renk={renk.metin} kalinlik={2.4} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: Math.max(kenar.bottom, 16) + 16 }} showsVerticalScrollIndicator={false}>
          <View style={s.baslikBlok}>
            <View style={s.tikDaire}>
              <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
                <Path d="M5 12l4 4 10-10" stroke={planV13.hazir.tik} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </View>
            <Text accessibilityRole="header" style={s.baslik}>
              {t('planV13.hazir.baslik')}
            </Text>
          </View>

          <View style={s.kartGolge}>
            <View style={s.kart} accessible={false}>
              <View style={s.kapak}>
                {p.kapak.uri ? (
                  <Foto source={{ uri: p.kapak.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessible={false} />
                ) : (
                  <SeyahatKapagi kimlik={p.kapakKimlik} yukseklik={170} kose={0} />
                )}
                {p.kapak.uri && p.kapak.atif ? <KapakAtfi atif={p.kapak.atif} sade stil={s.atif} /> : null}
              </View>
              <View style={s.govde}>
                <View style={s.adBlok} accessible accessibilityLabel={t('planV13.hazir.kartEtiket', { ad: p.ad, tarih: p.tarih })}>
                  <Text style={s.ad} numberOfLines={2}>
                    {p.ad}
                  </Text>
                  <Text style={s.tarih}>{p.tarih}</Text>
                </View>
                {satirlar.map((satir, i) => (
                  <View key={i} style={s.cubuklar}>
                    {satir.map((c) => (
                      <View key={c.id} style={s.cubuk} accessible accessibilityLabel={cubukEtiketi(c)} testID={`hazir-cubuk-${c.index}`}>
                        <Text style={s.cubukEtiket}>{c.etiket}</Text>
                        {c.bos ? (
                          <View style={s.bosIz} testID={`hazir-bos-${c.index}`} />
                        ) : (
                          <View style={s.iz}>
                            <View testID={`hazir-dolgu-${c.index}`} style={[s.dolgu, { width: `${Math.round(c.oran * 100)}%`, backgroundColor: c.renk }]} />
                          </View>
                        )}
                        <Text style={c.bos ? s.bosAlt : s.cubukAlt}>{c.alt}</Text>
                      </View>
                    ))}
                    {/* Son satır eksikse çubuklar kanvastaki genişlikte kalsın. */}
                    {satirlar.length > 1 && satir.length < SATIR_BASI ? Array.from({ length: SATIR_BASI - satir.length }, (_, k) => <View key={`b${k}`} style={s.cubuk} />) : null}
                  </View>
                ))}
                {p.davetEden ? (
                  <View style={s.davet} accessible accessibilityLabel={[p.davetEden.metin, p.bosMetni].filter(Boolean).join('. ')}>
                    <Avatar ad={p.davetEden.ad} url={p.davetEden.url} boyut={32} yuvarlak arkaPlan={p.davetEden.zemin} harfRengi={p.davetEden.harf} harfBoyutu={13} />
                    <View style={s.davetMetin}>
                      <Text style={s.davetBaslik}>{p.davetEden.metin}</Text>
                      {p.bosMetni ? <Text style={s.davetAlt}>{p.bosMetni}</Text> : null}
                    </View>
                  </View>
                ) : p.bosMetni ? (
                  <Text style={s.davetAlt}>{p.bosMetni}</Text>
                ) : null}
              </View>
            </View>
          </View>
          <Text style={s.gorecek}>{t('planV13.hazir.gorecek')}</Text>

          <View style={s.eylemler}>
            <View style={s.tamGenislik}>
              <TuruncuDugme metin={t('planV13.hazir.gonder')} onPress={p.onGonder} />
            </View>
            <Pressable accessibilityRole="button" onPress={p.onPlanaGec} style={({ pressed }) => [s.planaGec, pressed && { opacity: 0.6 }]}>
              <Text style={s.planaGecMetin}>{t('planV13.hazir.planaGec')}</Text>
            </Pressable>
          </View>
        </ScrollView>
        {p.bildirim ? (
          <View style={[s.bildirim, { bottom: Math.max(kenar.bottom, 16) }]} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.bildirimMetin}>{p.bildirim}</Text>
          </View>
        ) : null}
        {p.children}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  // Kanvas: X sol 16'da; 44 pt dokunma alanı (ikon ortada) için kutu sola kayar.
  ust: { paddingHorizontal: 5, flexDirection: 'row', zIndex: 1 },
  // 22'lik ikon 44'lük kutunun ortasında: kutu dikeyde 11 taşar, satır kanvastaki gibi 22 yer kaplar.
  kapat: { width: minDokunma, height: minDokunma, marginVertical: -(minDokunma - 22) / 2, alignItems: 'center', justifyContent: 'center' },
  baslikBlok: { alignItems: 'center', gap: 10, paddingTop: 6 },
  tikDaire: { width: 44, height: 44, borderRadius: 22, backgroundColor: planV13.hazir.tikZemin, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontFamily: yazi.ekstra, fontSize: 26, letterSpacing: -0.26, color: renk.metin },
  kartGolge: { marginTop: 18, marginHorizontal: 24, borderRadius: 20, backgroundColor: renk.zemin, boxShadow: planV13.hazir.kartGolge },
  kart: { borderRadius: 20, overflow: 'hidden', backgroundColor: renk.zemin },
  kapak: { height: 170, backgroundColor: planV13.haritaZemin },
  atif: { top: undefined, bottom: 0, right: 0, paddingTop: 0, paddingBottom: 8, paddingRight: 10, justifyContent: 'flex-end' },
  govde: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  adBlok: { alignItems: 'center', gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 21, color: renk.metin, textAlign: 'center' },
  tarih: { fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil },
  cubuklar: { flexDirection: 'row', gap: 14 },
  cubuk: { flex: 1, gap: 6, alignItems: 'stretch' },
  cubukEtiket: { fontFamily: yazi.kalin, fontSize: 13, color: renk.metin, textAlign: 'center' },
  iz: { height: 8, borderRadius: 4, backgroundColor: planV13.hazir.cubukIz, overflow: 'hidden' },
  dolgu: { height: 8 },
  bosIz: { height: 8, borderRadius: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: planV13.bosKenar },
  cubukAlt: { fontFamily: yazi.normal, fontSize: 12, color: anaV5.ikincil, textAlign: 'center' },
  bosAlt: { fontFamily: yazi.kalin, fontSize: 12, color: renk.ana, textAlign: 'center' },
  davet: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
  davetMetin: { flex: 1, minWidth: 0 },
  davetBaslik: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  davetAlt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  gorecek: { textAlign: 'center', paddingTop: 12, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  eylemler: { paddingTop: 28, paddingHorizontal: 16, gap: 14, alignItems: 'center' },
  tamGenislik: { alignSelf: 'stretch' },
  // "Plana geç": yazı bağlantısı; dokunma alanı 44 (kanvasta 14 boşluk + satır).
  planaGec: { minHeight: minDokunma, minWidth: minDokunma, paddingHorizontal: 8, marginTop: -12, justifyContent: 'center', alignItems: 'center' },
  planaGecMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  // Gezi sayfasının bildirimiyle aynı (Lacivert zemin, beyaz 14/600).
  bildirim: { position: 'absolute', left: 20, right: 20, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.zemin, textAlign: 'center' },
});
