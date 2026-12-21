import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IlYeri } from '@/features/yonetim/ilCalisma';
import type { PlanKurali } from '@/features/yonetim/ilCalismaSorgulari';
import { ty } from '@/features/yonetim/metin';
import { ORNEK_GUN, ilgiYerleri, ornekPlan, soru1Hali, soruSirasi, type IlgiAlaniEslemeli, type Oncelik } from '@/features/yonetim/ornekPlan';
import { yIl, yRenk } from '@/components/yonetim/tema';
import { yazi } from '@/theme';

import { IlDugme, Rozet, type RozetRengi, UstEtiket, yCalisma } from './IlCalismaOrtak';

type Props = {
  ilAdi: string;
  alanlar: IlgiAlaniEslemeli[];
  yerler: IlYeri[];
  kurallar: PlanKurali[] | undefined;
  kuralHata: boolean;
  onAcik: (id: string, acik: boolean) => Promise<void>;
  onYenile: () => void;
  yenileniyor: boolean;
};

/** Öncelik rozeti: kanvasta Mutlaka #E6F4EA/#137333, Tercihen #EEF3FF/#152A6B, Yer kalırsa #F1F3F6/#5B6178. */
const ONCELIK_RENGI: Record<Oncelik, RozetRengi> = { mutlaka: 'yesil', tercihen: 'mavi', yer_kalirsa: 'gri' };
/** Anahtar: açık #1E8E3E (kanvas); kapalı il önerileri tablosunun kapalı anahtarı (`yIl.kapali`, #401). */
const ANAHTAR_ACIK = '#1E8E3E';

/**
 * #1574 B4 (kanvas UX önerileri r56 `BO_v53_IlgiAlanlari`, not `nBO53`): İlgi alanları sekmesi. Üç sütun 300 · esnek · 330,
 * 18 aralık. Sol: "SORU 1 SEÇENEKLERİ (SIRALI)", satır 12 köşe, 10/12 boşluk, seçili 2 px #FF7A1A + #FFFAF5, ad 15 px 800,
 * "n yer" 13 px gri, 34 × 20 anahtar (Soru 1'de göster). Orta: seçili alanın plana soktuğu yerler ve öncelik rozeti. Sağ:
 * plan kuralları ve "Bu seçimle örnek plan (3 gün)": Soru 1'de görünen alanlardan anında (`ornekPlan`; kurallar uygulanmaz,
 * yaratıcı #1570 gelince o kurar), "Örnek planı yenile" veriyi tazeler. Anahtar 44 × 44 dokunma alanında (web'de hitSlop yok).
 * Kanvastaki sürükleme tutamacı, "+ İlgi alanı ekle" ve süre sütunu bu parçada yok (sıralama/ekleme ve süre verisi sonra).
 */
export function IlIlgiAlanlari({ ilAdi, alanlar, yerler, kurallar, kuralHata, onAcik, onYenile, yenileniyor }: Props) {
  const sirali = useMemo(() => [...alanlar].sort((a, b) => a.sira - b.sira), [alanlar]);
  const [seciliId, setSeciliId] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [hata, setHata] = useState(false);
  const yerHaritasi = useMemo(() => new Map(yerler.map((y) => [y.id, y] as const)), [yerler]);
  const plan = useMemo(() => ornekPlan(alanlar, yerler), [alanlar, yerler]);
  const secili = sirali.find((a) => a.id === seciliId) ?? sirali[0] ?? null;

  const anahtarla = async (a: IlgiAlaniEslemeli) => {
    if (mesgul) return;
    setMesgul(a.id);
    setHata(false);
    try {
      await onAcik(a.id, !a.acik);
    } catch {
      setHata(true);
    } finally {
      setMesgul(null);
    }
  };

  if (!sirali.length) return <Text style={s.bos}>{ty('ilCalisma.ilgi.bos')}</Text>;

  const seciliYerler = secili ? ilgiYerleri(secili, yerHaritasi) : [];
  const sira = secili ? soruSirasi(alanlar, yerHaritasi, secili.id) : null;
  const hal = secili ? soru1Hali(secili, yerHaritasi) : null;
  const yerMetni = sira ? ty('ilCalisma.ilgi.sirada', { n: sira }) : hal ? ty(`ilCalisma.ilgi.gorunmez.${hal}`) : '';

  return (
    <View style={s.izgara}>
      <View style={s.sol}>
        <UstEtiket>{ty('ilCalisma.ilgi.secenekler')}</UstEtiket>
        {sirali.map((a) => {
          const aktif = a.id === secili?.id;
          return (
            <View key={a.id} style={[s.secenek, aktif ? s.secenekSecili : s.secenekCerceve]}>
              <Pressable
                testID={`ilgi-${a.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: aktif }}
                onPress={() => setSeciliId(a.id)}
                style={s.secenekSec}>
                <Text style={s.secenekAd} numberOfLines={1}>
                  {a.ad}
                </Text>
                <Text style={s.secenekSayi}>{ty('ilCalisma.ilgi.yerSayisi', { n: ilgiYerleri(a, yerHaritasi).length })}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel={ty('ilCalisma.ilgi.acikErisim', { ad: a.ad })}
                accessibilityState={{ checked: a.acik, disabled: mesgul !== null, busy: mesgul === a.id }}
                disabled={mesgul !== null}
                onPress={() => void anahtarla(a)}
                style={[s.anahtarAlani, mesgul === a.id && s.basili]}>
                <View style={[s.anahtar, { backgroundColor: a.acik ? ANAHTAR_ACIK : yIl.kapali }]}>
                  <View style={[s.topuz, a.acik ? s.topuzSag : s.topuzSol]} />
                </View>
              </Pressable>
            </View>
          );
        })}
        {hata ? (
          <Text style={s.hata} accessibilityRole="alert">
            {ty('ilCalisma.kaydedilemedi')}
          </Text>
        ) : null}
      </View>

      <View style={s.orta}>
        {secili ? (
          <>
            <View style={s.ortaBaslik}>
              <Text style={s.alanAd}>{secili.ad}</Text>
              <Text style={s.alanAlt}>
                {secili.aciklama ? ty('ilCalisma.ilgi.altBaslik', { aciklama: secili.aciklama, sira: yerMetni }) : yerMetni}
              </Text>
            </View>
            <View style={s.girenler}>
              <UstEtiket>{ty('ilCalisma.ilgi.girenler')}</UstEtiket>
            </View>
            {seciliYerler.length ? (
              seciliYerler.map((e) => (
                <View key={e.oneri_id} style={s.yerSatiri} testID={`ilgi-yer-${e.oneri_id}`}>
                  <Text style={s.yerAd} numberOfLines={1}>
                    {e.yer.ad}
                  </Text>
                  <Rozet metin={ty(`ilCalisma.ilgi.oncelik.${e.oncelik}`)} renk={ONCELIK_RENGI[e.oncelik]} />
                </View>
              ))
            ) : (
              <Text style={s.bos}>{ty('ilCalisma.ilgi.yerYok')}</Text>
            )}
            <Text style={s.not}>{ty('ilCalisma.ilgi.oncelikNotu')}</Text>
          </>
        ) : null}
      </View>

      <View style={s.sag}>
        <View style={s.kutu} testID="ilgi-kurallar">
          <Text style={s.kutuBaslik}>{ty('ilCalisma.ilgi.kurallar', { il: ilAdi }).toLocaleUpperCase('tr-TR')}</Text>
          {kuralHata ? (
            <Text style={s.hata}>{ty('ilCalisma.ilgi.kuralHata')}</Text>
          ) : !kurallar ? (
            <Text style={s.kutuNot}>{ty('ilCalisma.yukleniyor')}</Text>
          ) : kurallar.length ? (
            <Text style={s.kutuMetin}>{kurallar.map((k) => ty('ilCalisma.ilgi.kural', { metin: k.metin })).join('\n')}</Text>
          ) : (
            <Text style={s.kutuNot}>{ty('ilCalisma.ilgi.kuralYok')}</Text>
          )}
        </View>
        <View style={s.kutu} testID="ilgi-ornek-plan">
          <Text style={s.kutuBaslik}>{ty('ilCalisma.ilgi.plan', { gun: ORNEK_GUN }).toLocaleUpperCase('tr-TR')}</Text>
          {plan.gunler.length ? (
            <Text style={s.kutuMetin}>
              {plan.gunler.map((g, i) => (
                <Text key={i}>
                  {i ? '\n' : ''}
                  <Text style={s.kalin}>{ty('ilCalisma.ilgi.gun', { n: i + 1 })}</Text> {g.yerler.map((y) => y.ad).join(' · ')}
                </Text>
              ))}
            </Text>
          ) : (
            <Text style={s.kutuNot}>{ty('ilCalisma.ilgi.planBos')}</Text>
          )}
          {plan.sigmayan ? <Text style={s.kutuNot}>{ty('ilCalisma.ilgi.sigmayan', { n: plan.sigmayan, gun: ORNEK_GUN })}</Text> : null}
          <View style={s.yenile}>
            <IlDugme baslik={ty('ilCalisma.ilgi.yenile')} yukleniyor={yenileniyor} onPress={onYenile} />
          </View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  izgara: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  sol: { width: 300, flexShrink: 0, gap: 8 },
  orta: { flex: 1, minWidth: 0 },
  sag: { width: 330, flexShrink: 0, gap: 14 },
  // Satır yüksekliği kanvastaki gibi kalsın diye 44 px anahtar alanı dikeyde boşluğa taşar (negatif kenar).
  secenek: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 12, paddingRight: 12, borderRadius: 12 },
  secenekSec: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  secenekSecili: { borderWidth: 2, borderColor: yCalisma.vurgu, backgroundColor: yCalisma.seciliSatir },
  secenekCerceve: { borderWidth: 1, borderColor: yCalisma.cizgi },
  secenekAd: { flex: 1, fontFamily: yazi.ekstra, fontSize: 15, color: yCalisma.metin },
  secenekSayi: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil },
  anahtarAlani: { width: 44, height: 44, marginVertical: -12, marginHorizontal: -5, alignItems: 'center', justifyContent: 'center' },
  anahtar: { width: 34, height: 20, borderRadius: 10 },
  topuz: { position: 'absolute', top: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF' },
  topuzSag: { right: 2 },
  topuzSol: { left: 2 },
  basili: { opacity: 0.7 },
  ortaBaslik: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  alanAd: { fontFamily: yazi.ekstra, fontSize: 18, color: yCalisma.metin },
  alanAlt: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil },
  girenler: { marginTop: 12, marginBottom: 2 },
  yerSatiri: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: yCalisma.cizgi },
  yerAd: { flex: 1, fontFamily: yazi.kalin, fontSize: 14, color: yCalisma.metin },
  not: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil, marginTop: 8 },
  bos: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.ikincil, paddingVertical: 12 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata, marginTop: 6 },
  kutu: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  kutuBaslik: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.4, color: yCalisma.ikincil, marginBottom: 10 },
  kutuMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 22, color: yCalisma.metin },
  kutuNot: { fontFamily: yazi.normal, fontSize: 12, color: yCalisma.ikincil, marginTop: 4 },
  kalin: { fontFamily: yazi.kalin },
  yenile: { marginTop: 8, flexDirection: 'row' },
});
