// #1573 Kur v52 P3 (UX önerileri kanvası r55 `Kur_v52_Soru1`, `Kur_v52_SoruTempo`, `Kur_v52_Soru3`; not `nKur52`): "Planımı
// Tripmate hazırlasın" soruları. Sihirbaz kabuğunun (`AdimKabugu`, 4 nokta, "n/4") içinde çizilir.
// Seçenek satırı: 12/14 iç pay, köşe 16; seçili 2 pt Mandalina kenar ve #FFFAF5 zemin, değilse 1.5 pt #E4E7EE ve beyaz; solda 40 pt
// ikon kutusu (köşe 12; seçili #FFF4EB + Mandalina çizgi, değilse #EEF3FF + Gece çizgi), ad 16/800, alt satır 13 #5B6178; sağda
// 24 pt onay kutusu (köşe 7; seçili Mandalina + beyaz tik, değilse 2 pt #C8CDD9). Tempo satırında ikon yok, sağda 22 pt yuvarlak
// (seçili 7 pt Mandalina kenar). Çipler 40 pt, köşe 20, 15/700; seçili Gece + beyaz tik, değilse 1.5 pt #E4E7EE. Bölüm başlığı
// 13/800 büyük harf #5B6178. Örnek gün kutusu #EEF3FF, köşe 14; başlık 12/800, satırlar 13 (molalar kalın). Alt düğme 56 pt
// Mandalina, köşe 16, 17/800 + 12/600 özet (Mandalina üstünde koyu yazı, #1575 inceleme 1).
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import {
  ilgiIkonu,
  MOLALAR,
  OTEL_ETIKETLERI,
  TEMPOLAR,
  USLER,
  VARSAYILAN_TEMPO,
  type IlgiAlani,
  type IlgiIkonu,
  type Mola,
  type OnerilenUs,
  type OrnekGunOgesi,
  type OtelEtiketi,
  type Tempo,
  type Us,
} from '@/features/geziKur/kurTercihleri';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

const R = {
  metin: '#0E1430',
  gece: '#152A6B',
  ikincil: '#5B6178',
  cizgi: '#E4E7EE',
  bosKutu: '#C8CDD9',
  mandalina: '#FF7A1A',
  seciliZemin: '#FFFAF5',
  seciliIkonZemin: '#FFF4EB',
  ikonZemin: '#EEF3FF',
  rozetMetin: '#B3500A',
  beyaz: '#FFFFFF',
} as const;

// ---------------------------------------------------------------- ortak parçalar

function Tik({ boyut, renkK }: { boyut: number; renkK: string }) {
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renkK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

function OnayKutusu({ secili }: { secili: boolean }) {
  return secili ? (
    <View style={[s.kutu, s.kutuSecili]}>
      <Tik boyut={16} renkK={R.beyaz} />
    </View>
  ) : (
    <View style={[s.kutu, s.kutuBos]} />
  );
}

type IkonAdi = IlgiIkonu | 'konum' | 'tik';

function SecenekIkonu({ ad, secili }: { ad: IkonAdi; secili: boolean }) {
  const cizgi = secili ? R.mandalina : R.gece;
  const oz = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: cizgi, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <View style={[s.ikonKutu, { backgroundColor: secili ? R.seciliIkonZemin : R.ikonZemin }]}>
      <Svg {...oz} aria-hidden>
        {ad === 'harita' ? <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" /> : null}
        {ad === 'yaprak' ? <Path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l7-7" /> : null}
        {ad === 'yildiz' ? <Path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z" /> : null}
        {ad === 'yemek' ? (
          <>
            <Circle cx="12" cy="12" r="2.5" />
            <Path d="M12 9.5V5M12 19v-4.5M9.5 12H5M19 12h-4.5" />
            <Circle cx="12" cy="4" r="1.6" />
            <Circle cx="12" cy="20" r="1.6" />
            <Circle cx="4" cy="12" r="1.6" />
            <Circle cx="20" cy="12" r="1.6" />
          </>
        ) : null}
        {ad === 'dag' ? (
          <>
            <Path d="M3 20l6-10 4 6 3-4 5 8z" />
            <Circle cx="17" cy="6" r="2" />
          </>
        ) : null}
        {ad === 'konum' ? (
          <>
            <Path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" />
            <Circle cx="12" cy="11" r="2.2" />
          </>
        ) : null}
        {ad === 'tik' ? <Path d="M5 12.5l4.5 4.5L19 7.5" /> : null}
      </Svg>
    </View>
  );
}

function SecenekSatiri({ ad, alt, ikon, secili, onPress, tur, testID }: { ad: string; alt?: string | null; ikon?: IkonAdi; secili: boolean; onPress: () => void; tur: 'coklu' | 'tekli'; testID?: string }) {
  return (
    <Pressable
      accessibilityRole={tur === 'coklu' ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: secili }}
      accessibilityLabel={alt ? `${ad}, ${alt}` : ad}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [s.satir, secili ? s.satirSecili : s.satirBos, pressed && s.basili]}>
      {ikon ? <SecenekIkonu ad={ikon} secili={secili} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.satirAd}>{ad}</Text>
        {alt ? <Text style={s.satirAlt}>{alt}</Text> : null}
      </View>
      <OnayKutusu secili={secili} />
    </Pressable>
  );
}

function Cip({ metin, secili, onPress, testID }: { metin: string; secili: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: secili }} onPress={onPress} testID={testID} hitSlop={{ top: 2, bottom: 2 }} style={({ pressed }) => [s.cip, secili ? s.cipSecili : s.cipBos, pressed && s.basili]}>
      {secili ? <Tik boyut={15} renkK={R.beyaz} /> : null}
      <Text style={[s.cipMetin, { color: secili ? R.beyaz : R.metin }]}>{metin}</Text>
    </Pressable>
  );
}

/** Alt düğme: "Devam" / "Planımı hazırla" ve altında seçim özeti (kanvas: 56 pt, köşe 16). */
export function SoruDugmesi({ baslik, ozet, onPress, pasif, yukleniyor, testID }: { baslik: string; ozet?: string; onPress: () => void; pasif?: boolean; yukleniyor?: boolean; testID?: string }) {
  const kapali = !!pasif || !!yukleniyor;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ozet ? `${baslik}, ${ozet}` : baslik}
      accessibilityState={{ disabled: kapali, busy: !!yukleniyor }}
      disabled={kapali}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [s.dugme, pasif && s.pasif, pressed && s.basili]}>
      {yukleniyor ? (
        <ActivityIndicator color={renk.metin} />
      ) : (
        <>
          <Text style={s.dugmeMetin}>{baslik}</Text>
          {ozet ? <Text style={s.dugmeOzet}>{ozet}</Text> : null}
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------- 1/4 ilgi alanları

/** KK1: ilin ilgi alanları (her biri "açıklama · N yer"), çoklu seçim. Veri yoksa boş hali (Devam açık; plan önerilerden). */
export function AdimIlgi({ alanlar, yukleniyor, secilen, onDegistir, il }: { alanlar: readonly IlgiAlani[]; yukleniyor: boolean; secilen: readonly string[]; onDegistir: (id: string) => void; il: string }) {
  if (yukleniyor) return <ActivityIndicator color={renk.ana} style={{ marginTop: 40 }} accessibilityLabel={t('sihirbaz.kur.ilgi.yukleniyor')} />;
  if (!alanlar.length) return <Text style={s.bos}>{t('sihirbaz.kur.ilgi.bos', { il })}</Text>;
  return (
    <View style={s.liste}>
      {alanlar.map((a) => {
        const sayi = t('sihirbaz.kur.ilgi.yerSayisi', { n: a.yerler.length });
        return (
          <SecenekSatiri
            key={a.id}
            tur="coklu"
            ad={a.ad}
            alt={a.aciklama ? `${a.aciklama} · ${sayi}` : sayi}
            ikon={ilgiIkonu(a)}
            secili={secilen.includes(a.id)}
            onPress={() => onDegistir(a.id)}
            testID={`ilgi-${a.id}`}
          />
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- 2/4 tempo ve molalar

export function AdimTempo({ tempo, onTempo, molalar, onMola, ornek }: { tempo: Tempo; onTempo: (x: Tempo) => void; molalar: readonly Mola[]; onMola: (m: Mola) => void; ornek: readonly OrnekGunOgesi[] }) {
  // Kanvas: iki öğe bir satırda, " · " ile.
  const satirlar: OrnekGunOgesi[][] = [];
  ornek.forEach((o, i) => (i % 2 === 0 ? satirlar.push([o]) : satirlar[satirlar.length - 1].push(o)));
  return (
    <View>
      <View style={s.liste} accessibilityRole="radiogroup">
        {TEMPOLAR.map((x) => {
          const secili = x === tempo;
          return (
            <Pressable
              key={x}
              accessibilityRole="radio"
              accessibilityState={{ checked: secili }}
              accessibilityLabel={`${t(`sihirbaz.kur.tempo.${x}.ad`)}${x === VARSAYILAN_TEMPO ? `, ${t('sihirbaz.kur.tempo.onerilen')}` : ''}, ${t(`sihirbaz.kur.tempo.${x}.alt`)}`}
              onPress={() => onTempo(x)}
              testID={`tempo-${x}`}
              style={({ pressed }) => [s.satir, secili ? s.satirSecili : s.satirBos, pressed && s.basili]}>
              <View style={{ flex: 1 }}>
                <View style={s.tempoAdSatiri}>
                  <Text style={s.satirAd}>{t(`sihirbaz.kur.tempo.${x}.ad`)}</Text>
                  {x === VARSAYILAN_TEMPO ? (
                    <View style={s.rozet}>
                      <Text style={s.rozetMetin}>{t('sihirbaz.kur.tempo.onerilen')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={s.satirAlt}>{t(`sihirbaz.kur.tempo.${x}.alt`)}</Text>
              </View>
              <View style={[s.radyo, secili ? s.radyoSecili : s.radyoBos]} />
            </Pressable>
          );
        })}
      </View>
      <Text style={[s.bolumBaslik, { marginTop: 24 }]}>{t('sihirbaz.kur.tempo.molaBaslik')}</Text>
      <View style={s.cipler}>
        {MOLALAR.map((m) => (
          <Cip key={m} metin={t(`sihirbaz.kur.tempo.mola.${m}`)} secili={molalar.includes(m)} onPress={() => onMola(m)} testID={`mola-${m}`} />
        ))}
      </View>
      {ornek.length ? (
        <View style={s.ornek} testID="ornek-gun" accessibilityLiveRegion="polite">
          <Text style={s.ornekBaslik}>{t('sihirbaz.kur.tempo.ornekBaslik', { tempo: t(`sihirbaz.kur.tempo.${tempo}.buyuk`) })}</Text>
          <Text style={s.ornekMetin}>
            {satirlar.map((satir, i) => (
              <Text key={i}>
                {i > 0 ? '\n' : ''}
                {satir.map((o, j) => (
                  <Text key={j}>
                    {j > 0 ? ' · ' : ''}
                    {o.tur === 'mola' ? <Text style={s.ornekMola}>{`${o.saat} ${t(`sihirbaz.kur.tempo.ornekMola.${o.mola}`)}`}</Text> : `${o.saat} ${o.ad}`}
                  </Text>
                ))}
              </Text>
            ))}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** "Dengeli · 2 mola" (alt düğmenin özeti). */
export function tempoOzeti(tempo: Tempo, molalar: readonly Mola[]): string {
  const ad = t(`sihirbaz.kur.tempo.${tempo}.ad`);
  return molalar.length ? t('sihirbaz.kur.tempo.ozet', { tempo: ad, n: molalar.length }) : t('sihirbaz.kur.tempo.ozetMolasiz', { tempo: ad });
}

// ---------------------------------------------------------------- 4/4 otel

/** KK3: otel etiketleri (çoklu) ve nerede kalınacak (tek seçim: ilin önerdiği üsler, ilin merkezi ya da "Otelim var"). */
/** `etiketler`: ilde görünen etiketler (`otelEtiketleri`; "Göl manzaralı" yalnız göl ilgi alanı olan ilde). */
/** `usler`: ilin önerdiği üsler (`il_otel_usleri_oku`); kanvastaki gibi en üstte, konum ikonlu, alt satır "… · önerimiz". */
export function AdimOtel({
  otel,
  onOtel,
  us,
  onUs,
  il,
  etiketler = OTEL_ETIKETLERI,
  usler = [],
}: {
  otel: readonly OtelEtiketi[];
  onOtel: (x: OtelEtiketi) => void;
  us: Us;
  onUs: (x: Us) => void;
  il: string;
  etiketler?: readonly OtelEtiketi[];
  usler?: readonly OnerilenUs[];
}) {
  return (
    <View>
      <View style={s.cipler}>
        {etiketler.map((x) => (
          <Cip key={x} metin={t(`sihirbaz.kur.otel.etiket.${x}`)} secili={otel.includes(x)} onPress={() => onOtel(x)} testID={`otel-${x}`} />
        ))}
      </View>
      <Text style={[s.bolumBaslik, { marginTop: 14 }]}>{t('sihirbaz.kur.otel.usBaslik')}</Text>
      <View style={s.liste} accessibilityRole="radiogroup">
        {usler.map((u) => (
          <SecenekSatiri
            key={u.id}
            tur="tekli"
            ad={u.ad}
            alt={u.aciklama ? t('sihirbaz.kur.otel.usOnerimizAciklama', { aciklama: u.aciklama }) : t('sihirbaz.kur.otel.usOnerimiz')}
            ikon="konum"
            secili={us === u.id}
            onPress={() => onUs(u.id)}
            testID={`us-oneri-${u.id}`}
          />
        ))}
        {USLER.map((x) => (
          <SecenekSatiri
            key={x}
            tur="tekli"
            ad={t(`sihirbaz.kur.otel.us.${x}.ad`, { il })}
            alt={t(`sihirbaz.kur.otel.us.${x}.alt`)}
            ikon={x === 'otelim_var' ? 'tik' : 'konum'}
            secili={us === x}
            onPress={() => onUs(x)}
            testID={`us-${x}`}
          />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  liste: { gap: 10 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  satirSecili: { borderWidth: 2, borderColor: R.mandalina, backgroundColor: R.seciliZemin },
  satirBos: { borderWidth: 1.5, borderColor: R.cizgi, backgroundColor: R.beyaz },
  satirAd: { fontFamily: yazi.ekstra, fontSize: 16, color: R.metin },
  satirAlt: { fontFamily: yazi.normal, fontSize: 13, color: R.ikincil, marginTop: 2 },
  ikonKutu: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kutu: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  kutuSecili: { backgroundColor: R.mandalina },
  kutuBos: { borderWidth: 2, borderColor: R.bosKutu },
  radyo: { width: 22, height: 22, borderRadius: 11 },
  radyoSecili: { borderWidth: 7, borderColor: R.mandalina },
  radyoBos: { borderWidth: 2, borderColor: R.bosKutu },
  tempoAdSatiri: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rozet: { marginLeft: 4, borderRadius: 8, paddingVertical: 2, paddingHorizontal: 7, backgroundColor: R.seciliIkonZemin },
  rozetMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: R.rozetMetin },
  bolumBaslik: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.5, color: R.ikincil, marginBottom: 10 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap' },
  cip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, marginRight: 8, marginBottom: 10 },
  cipSecili: { backgroundColor: R.gece },
  cipBos: { borderWidth: 1.5, borderColor: R.cizgi },
  cipMetin: { fontFamily: yazi.kalin, fontSize: 15 },
  ornek: { marginTop: 6, borderRadius: 14, backgroundColor: R.ikonZemin, paddingVertical: 12, paddingHorizontal: 14 },
  ornekBaslik: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: R.ikincil },
  ornekMetin: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 22, marginTop: 6, color: R.metin },
  ornekMola: { fontFamily: yazi.kalin },
  bos: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: R.ikincil, marginTop: 8 },
  dugme: { height: 56, borderRadius: 16, backgroundColor: R.mandalina, alignItems: 'center', justifyContent: 'center' },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  dugmeOzet: { fontFamily: yazi.yari, fontSize: 12, color: renk.metin, opacity: 0.9 },
  pasif: { opacity: 0.4 },
  basili: { opacity: 0.85 },
});
