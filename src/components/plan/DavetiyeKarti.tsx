// #667 (UX önerileri kanvası › "Plan v13 · ONAYLI": `Plan_v13_Hazir`): davetiye kartının kendisi. KK1'de "Planın hazır" tam
// ekranında (PlanHazirV13) çizilir; KK2'de linki açan kişide (web davet sayfası /r/{token}) aynı bileşen, aynı ölçülerle.
// Kart (köşe 20, gölge 0 6 24 %12): 170 pt şehir kapağı (Commons kapağı ve atfı; yoksa seyahat kapağı yer tutucusu), gezi adı
// 21/800 ve "7–9 Ocak · 3 gün" 14; gün çubukları (13/700 "1. gün", 8 pt çubuk: dolgu = süre / 8 sa gün renginde, boş gün
// 1,5 pt kesik #9AA6C8 ve 12/700 Gece "Boş"; alt satır 12 "4 durak · 5 sa"); davet edenin 32 pt yüzü, "Ece seni İzmir'e
// çağırıyor" 14/700 ve boş gün varsa "3. günü birlikte dolduralım" 13. Önizleme görseli (Edge Function `davetiye-gorsel`)
// bu ölçüleri birebir kopyalar; burada bir ölçü değişirse oradaki `_shared/davetiyeKarti.ts` de değişir.
import { StyleSheet, Text, View } from 'react-native';

import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Avatar } from '@/components/ui/Avatar';
import { Foto } from '@/components/ui/Foto';
import type { KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import { cubukEtiketi, type HazirCubugu } from '@/features/plan/planHazir';
import { t } from '@/i18n';
import { anaV5, planV13, renk, yazi } from '@/theme';

/** Kanvasta 3 gün tek satırda; daha uzun gezide çubuklar 3'erli satırlara iner (kanvasta yok, aynı çubuk). */
export const SATIR_BASI = 3;

export type DavetEden = { ad: string; url: string | null; zemin: string; harf: string; metin: string };

export type DavetiyeKartiProps = {
  /** Kapak: şehrin Commons kapağı ve atfı; `uri` yoksa seyahat kimliğinden yer tutucu tonu. */
  kapak: { uri: string | null; atif: Atif | null };
  kapakKimlik: string;
  ad: string;
  tarih: string;
  cubuklar: HazirCubugu[];
  /** Davet eden; adı bilinmiyorsa satır yok. */
  davetEden: DavetEden | null;
  /** "3. günü birlikte dolduralım"; boş gün yoksa null. */
  bosMetni: string | null;
  /** Web davet sayfasında kartın adı sayfanın başlığıdır (ekran okuyucu başlıkla atlar); görünüm aynı. */
  baslik?: boolean;
};

export function DavetiyeKarti(p: DavetiyeKartiProps) {
  const satirlar: HazirCubugu[][] = [];
  for (let i = 0; i < p.cubuklar.length; i += SATIR_BASI) satirlar.push(p.cubuklar.slice(i, i + SATIR_BASI));
  return (
    <View style={s.kartGolge} testID="davetiye-karti">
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
          <View style={s.adBlok} accessible accessibilityRole={p.baslik ? 'header' : undefined} accessibilityLabel={t('planV13.hazir.kartEtiket', { ad: p.ad, tarih: p.tarih })}>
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
  );
}

const s = StyleSheet.create({
  kartGolge: { borderRadius: 20, backgroundColor: renk.zemin, boxShadow: planV13.hazir.kartGolge },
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
});
