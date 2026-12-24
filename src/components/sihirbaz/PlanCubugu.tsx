// #139 KK4 (kanvas 7): alt çubuk — "N mekan / K bölge · ~S saat" + Mandalina "Planı kur →". Hiç mekan yoksa "Haritaya geç".
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FotoKutusu } from '@/components/gezi/GeziParcalari';
import { useIlFotolari } from '@/features/icerik/ilOnerileri';
import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import { GUN_KAPASITE_SA } from '@/features/plan/genelBakis';
import { anaV5, baslikStili, gunRengi, kose, renk, yazi } from '@/theme';

type Props = {
  ozet: { mekan: number; bolge: number; saat: number };
  onPlaniKur: () => void;
  onHaritayaGec: () => void;
  yukleniyor?: boolean;
  /**
   * #401 (`Ekran07cIlOnerileri` A–B): il listesi olan şehirde "N yer · doluluk" ve gün çubukları (gün renkleri,
   * sırayla dolar). Verilmezse bugünkü "N mekan / K bölge · ~S saat". #443 inceleme 3: 390 px'ten dar ekranda ya da büyük
   * yazıda doluluk metni "N yer"in altına iner (2 satır); 390 px ve üstünde kanvastaki gibi tek satır.
   * #445 (`Ekran07dDolulukTasma`): `sigmayan` = "Planı kur"un bugünkü kuralıyla hiçbir güne sığmayacak yer sayısı
   * (`planiHesapla(...).atanmamis`). ≥ 1 ise taşma hali: "G gün doldu · K yer sığmıyor" (her genişlikte alt satırda), gün
   * çubukları tam dolu ve arkalarında sabit 24 px kırmızı parça. Taşma yokken doluluk gün sayısına ulaştıysa "G gün dolu".
   * #1038 KK1 (kanvas `Sihirbaz_v24_AltCubuk`, not `nDoluluk1038`): kısmi dolulukta ondalık oran yerine Plan sekmesinin dili,
   * "{saat} / {toplam} sa" (`saatMetni`); `saat` seçimin süresi saate yuvarlı (en az 1).
   * #635 KK1: `sigmayan` `undefined` = öncelik henüz yükleniyor; o sırada yalnız "N yer" yazar, doluluk ve taşma metni (ve
   * erişilebilirlik etiketi) yok. Sayı gelince bugünkü hal.
   */
  doluluk?: { gun: number; dolu: number; saat: number; cubuklar: number[]; sigmayan?: number };
  /**
   * #835 KK8–KK9 (UX önerileri kanvası `Sihirbaz_v24_AltCubuk`): il listesi düzeni. Boşken "Beğendiğin yerleri + ile ekle" ve
   * gri "Planı kur" ("Haritaya geç" yok); seçilince en çok 3 küçük fotoğraf (30 pt, köşe 9, 2 pt beyaz kenar, −8 bindirme; foto
   * yoksa kategori karosu `FotoKutusu`) + "N yer" (16/800) + doluluk satırı (13, #5B6178) + 52 pt Mandalina "Planı kur ›".
   */
  v24?: { secilenler: { id: string; tip: string | null }[] };
};

/**
 * #1038 KK1: "1 / 16 sa" — dolu saat / gün sayısı × günün saati (Plan sekmesinin gün kartıyla aynı ölçü, `GUN_KAPASITE_SA`;
 * kanvas notu `nDoluluk1038`: "toplam = gün × 8 sa"). Ekran okuyucu da bu metni okur.
 */
export function saatMetni(d: { gun: number; saat: number }): string {
  return t('sihirbaz.onerilenler.ozetSaat', { dolu: d.saat, toplam: d.gun * GUN_KAPASITE_SA });
}

/** #443 inceleme 3: kanvas genişliği; altında ya da büyük yazıda doluluk metni ikinci satıra iner. */
export const DOLULUK_TEK_SATIR_GENISLIK = 390;

export function PlanCubugu({ ozet, onPlaniKur, onHaritayaGec, yukleniyor, doluluk, v24 }: Props) {
  const bos = ozet.mekan === 0;
  const { width, fontScale } = useWindowDimensions();
  if (v24) return <PlanCubugu24 ozet={ozet} doluluk={doluluk} secilenler={v24.secilenler} onPlaniKur={onPlaniKur} yukleniyor={yukleniyor} />;
  const hesapBekliyor = !!doluluk && doluluk.sigmayan === undefined;
  const tasma = !!doluluk && (doluluk.sigmayan ?? 0) > 0;
  const tamDolu = !!doluluk && !hesapBekliyor && !tasma && doluluk.dolu >= doluluk.gun;
  // #445 KK4: taşmada metin her genişlikte "N yer"in altına iner.
  const dar = tasma || width < DOLULUK_TEK_SATIR_GENISLIK || fontScale > 1;
  const cubukEtiketi = !doluluk || hesapBekliyor
    ? undefined
    : tasma
      ? t('sihirbaz.onerilenler.dolulukEtiketTasma', { gun: doluluk.gun, k: doluluk.sigmayan ?? 0 })
      : tamDolu
        ? t('sihirbaz.onerilenler.dolulukEtiketTam', { gun: doluluk.gun })
        : undefined;
  return (
    <View style={s.cubuk}>
      <View style={{ flex: 1, gap: doluluk && !bos ? 6 : 1 }}>
        {doluluk && !bos ? (
          <>
            <View style={dar ? s.satirDar : s.satir} testID={dar ? 'doluluk-dar' : 'doluluk-tek'}>
              <Text style={s.baslik}>{t('sihirbaz.onerilenler.ozetYer', { n: ozet.mekan })}</Text>
              {/* #450 inceleme 1: taşmada satır sınırı yok; büyük yazıda kırmızı "K yer sığmıyor" kesilmesin. */}
              {hesapBekliyor ? null : <Text style={s.doluluk} numberOfLines={tasma ? undefined : dar ? 2 : 1}>
                {tasma ? (
                  <>
                    {t('sihirbaz.onerilenler.ozetDoldu', { gun: doluluk.gun })}
                    <Text style={s.sigmiyor}>{t('sihirbaz.onerilenler.ozetSigmiyor', { k: doluluk.sigmayan ?? 0 })}</Text>
                  </>
                ) : tamDolu ? (
                  t('sihirbaz.onerilenler.ozetDolulukTam', { gun: doluluk.gun })
                ) : (
                  saatMetni(doluluk)
                )}
              </Text>}
            </View>
            {/* #445 KK5: tam dolu ve taşmada çubuk grubu tek öğe ("2 gün doldu, 3 yer sığmıyor"); kısmi dolulukta metin yeterli. */}
            <View
              style={s.cubuklar}
              testID="gun-cubuklari"
              {...(cubukEtiketi
                ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: cubukEtiketi }
                : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}>
              {doluluk.cubuklar.map((o, i) => (
                <View key={i} style={s.gunCubugu}>
                  <View style={{ width: `${tasma ? 100 : Math.round(o * 100)}%`, backgroundColor: gunRengi(i + 1) }} />
                </View>
              ))}
              {tasma ? <View testID="tasma-parcasi" style={s.tasmaParcasi} /> : null}
            </View>
          </>
        ) : (
          <Text style={s.baslik}>{bos ? t('sihirbaz.onerilenler.ozetBos') : t('sihirbaz.onerilenler.ozetMekan', { n: ozet.mekan })}</Text>
        )}
        {doluluk && !bos ? null : bos ? (
          <Text onPress={onHaritayaGec} accessibilityRole="button" style={s.baglanti}>
            {t('sihirbaz.onerilenler.haritayaGec')}
          </Text>
        ) : (
          <Text style={s.alt}>{t('sihirbaz.onerilenler.ozetAlt', { bolge: ozet.bolge, saat: ozet.saat })}</Text>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: bos || !!yukleniyor, busy: !!yukleniyor }} disabled={bos || !!yukleniyor} onPress={onPlaniKur} style={({ pressed }) => [s.dugme, bos && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}>
        {yukleniyor ? (
          <ActivityIndicator color={renk.metin} />
        ) : (
          <>
            <Text style={s.dugmeMetin}>{t('sihirbaz.onerilenler.planiKur')}</Text>
            <View style={{ transform: [{ rotate: '180deg' }] }}>
              <Ikon ad="geri" boyut={16} renk={renk.metin} kalinlik={2.8} />
            </View>
          </>
        )}
      </Pressable>
    </View>
  );
}

function PlanCubugu24({ ozet, doluluk, secilenler, onPlaniKur, yukleniyor }: { ozet: Props['ozet']; doluluk: Props['doluluk']; secilenler: { id: string; tip: string | null }[]; onPlaniKur: () => void; yukleniyor?: boolean }) {
  const bos = ozet.mekan === 0;
  // KK9: ilk 3 seçilenin fotoğrafı (il listesinin ortak foto önbelleği); yoksa kategori karosu.
  const ilk = secilenler.slice(0, 3);
  const fotoVerisi = useIlFotolari(ilk.map((x) => x.id)).data;
  const fotolar = ilk.map((x) => ({ ...x, uri: fotoVerisi?.[x.id] ?? null }));
  const tasma = !!doluluk && (doluluk.sigmayan ?? 0) > 0;
  const tamDolu = !!doluluk && !tasma && doluluk.dolu >= doluluk.gun;
  // #635 KK1: öncelik yüklenirken (`sigmayan` undefined) doluluk metni yok; yalnız "N yer". Satırın yeri boş tutulur
  // (ekran okuyucuya gizli), sayı gelince "N yer" kaymasın.
  const dolulukGoster = !!doluluk && doluluk.sigmayan !== undefined;
  return (
    <View style={s.cubuk24} testID="plan-cubugu-v24">
      {bos ? null : (
        <View style={s.fotolar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {fotolar.slice(0, 3).map((f, i) => (
            <FotoKutusu key={f.id} uri={f.uri} tip={f.tip} boyut={30} kose={9} stil={[s.foto24, i > 0 && { marginLeft: -8 }]} />
          ))}
        </View>
      )}
      <View style={s.metin24}>
        {bos ? (
          <Text style={s.baslik24}>{t('sihirbaz.onerilenler.ozetBosV24')}</Text>
        ) : (
          <>
            <Text style={s.baslik24}>{t('sihirbaz.onerilenler.ozetYer', { n: ozet.mekan })}</Text>
            {doluluk && !dolulukGoster ? (
              <Text testID="doluluk-yer-tutucu" style={s.doluluk24} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {' '}
              </Text>
            ) : null}
            {doluluk && dolulukGoster ? (
              <Text style={s.doluluk24}>
                {tasma ? (
                  <>
                    {t('sihirbaz.onerilenler.ozetDoldu', { gun: doluluk.gun })}
                    <Text style={s.sigmiyor}>{t('sihirbaz.onerilenler.ozetSigmiyor', { k: doluluk.sigmayan ?? 0 })}</Text>
                  </>
                ) : tamDolu ? (
                  t('sihirbaz.onerilenler.ozetDolulukTam', { gun: doluluk.gun })
                ) : (
                  saatMetni(doluluk)
                )}
              </Text>
            ) : null}
          </>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('sihirbaz.onerilenler.planiKur')} accessibilityState={{ disabled: bos || !!yukleniyor, busy: !!yukleniyor }} disabled={bos || !!yukleniyor} onPress={onPlaniKur} style={({ pressed }) => [s.dugme24, bos && s.dugme24Bos, pressed && { opacity: 0.85 }]}>
        {yukleniyor ? (
          <ActivityIndicator color={renk.metin} />
        ) : (
          <>
            <Text style={[s.dugmeMetin24, bos && { color: anaV5.ikincil }]}>{t('sihirbaz.onerilenler.planiKur')}</Text>
            {bos ? null : <Ikon ad="ileri" boyut={16} renk={renk.metin} kalinlik={2.6} />}
          </>
        )}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  // Kanvas: 12 üst / 30 alt (kabuğun 10'una 20 eklenir).
  cubuk24: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: anaV5.cizgi, marginHorizontal: -16, paddingHorizontal: 16 },
  fotolar: { flexDirection: 'row' },
  foto24: { borderWidth: 2, borderColor: renk.zemin },
  metin24: { flex: 1, minWidth: 0 },
  baslik24: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  doluluk24: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  dugme24: { height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dugme24Bos: { backgroundColor: anaV5.cizgi },
  dugmeMetin24: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  cubuk: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: renk.ayrac },
  baslik: { ...baslikStili(18), color: renk.metin },
  satir: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  satirDar: { gap: 1 },
  doluluk: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 13, color: anaV5.ikincil },
  cubuklar: { flexDirection: 'row', gap: 4 },
  sigmiyor: { color: anaV5.tasma },
  // #445 KK3: gün çubuklarından 8 px sonra (gap 4 + 4), boyu K ile değişmeyen sabit parça.
  tasmaParcasi: { width: 24, height: 6, borderRadius: 3, marginLeft: 4, flexShrink: 0, backgroundColor: anaV5.tasma },
  gunCubugu: { flex: 1, height: 6, borderRadius: 3, backgroundColor: renk.ayrac, overflow: 'hidden', flexDirection: 'row' },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
  baglanti: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  dugme: { height: 54, paddingHorizontal: 22, borderRadius: kose.dugme, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dugmeMetin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
});
