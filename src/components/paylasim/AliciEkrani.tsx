// #432 2/3b (KK5, KK6, KK8): paylaşılan gezinin alıcı ekranı — kanvas `Sos_v6_Alici` (açık link) ve `Sos_v6_Kapali`
// (kapalı ya da bilinmeyen link). #803: aynı ekran hazır gezi linkini (`/r/h/{slug}`) de gösterir; görünüm burada, veri ve
// eylemler rotada (`src/app/r/g/[token].tsx`, `src/app/r/h/[slug].tsx`). Salt okunur: başlık, "N gün · N durak · N kişi
// gezdi", "Haritada gör" (basınca 220 px harita; günlük sınır doluysa gri satır), gün çipleri, durak listesi (adı yoksa
// "Durak 3" + tür adı), altta "Seyahatime al". Harita yalnız "Haritada gör"e basınca yüklenir (açılış başına en çok 1 yükleme).
// Paylaşan adı (`paylasan`) yoksa "Ayşe paylaştı" satırı, kişi sayısı 1'den küçük/eşitse "N kişi gezdi" yazılmaz (hazır gezi).
// #515 inceleme: logo dokunulabilir, girişliyi ana sayfaya, girişsizi girişe götürür (uygulama kapalıyken açılan linkte yığında
// başka ekran yok).
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { gunCizgisi } from '@/components/harita/cekirdek/cizgiler';
import { kadraj } from '@/components/harita/cekirdek/kamera';
import { gunDuragiPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaCizgisi, HaritaPini, Konum } from '@/components/harita/tipler';
// #550: yerelde doğrudan harita çekirdeği; web'de ayrı parça (PaylasimHaritasi.web.tsx).
import { PaylasimHaritasi } from '@/components/paylasim/PaylasimHaritasi';
import { paylasimOzeti } from '@/features/paylasim/baslik';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import { LogoYazi } from '@/components/ui/Logo';
import { adsizDurakVar, aliciBasligi, durakSatiri, type AcikPaylasimOzeti, type PaylasimDuragi } from '@/features/paylasim/alici';
import { t } from '@/i18n';
import { acilisKarariniKapat } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';
import { anaV5, paylasimGunRengi, renk, yazi } from '@/theme';

type HaritaDurumu = 'kapali' | 'soruluyor' | 'acik' | 'yok';

const konumlu = (d: PaylasimDuragi): d is PaylasimDuragi & Konum =>
  typeof d.lat === 'number' && typeof d.lng === 'number' && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;

export function AliciYukleniyor() {
  return (
    <SafeAreaView style={s.ekran}>
      <ActivityIndicator color={renk.metin} style={{ marginTop: 120 }} />
    </SafeAreaView>
  );
}

export type AliciGovdesiProps = {
  /** Kapak tonunun kimliği (paylaşımda token, hazır gezide slug). */
  kapakKimligi: string;
  o: AcikPaylasimOzeti;
  /** Adsız durağın ekranda çözülen adı (#519; hazır gezide hep null). */
  canliAd: (d: PaylasimDuragi) => string | null;
  /** "Haritada gör": sunucudaki günlük sınır; false → gri satır, harita yüklenmez. */
  haritaIzni: () => Promise<boolean>;
  onAl: () => void;
  alMesgul: boolean;
  alHata: boolean;
};

export function AliciGovdesi({ kapakKimligi, o, canliAd, haritaIzni, onAl, alMesgul, alHata }: AliciGovdesiProps) {
  const { hesapli } = useOturum();
  const kenar = useSafeAreaInsets();
  const [gunSira, setGunSira] = useState(0);
  const [harita, setHarita] = useState<HaritaDurumu>('kapali');
  const [altH, setAltH] = useState(96);

  const gun = o.gunler[gunSira] ?? o.gunler[0];
  const gunNo = gun?.gun ?? 1;
  const duraklar = useMemo(() => gun?.duraklar ?? [], [gun]);
  const pinler = useMemo<HaritaPini[]>(
    () => duraklar.flatMap((d, i): HaritaPini[] => (konumlu(d) ? [gunDuragiPini({ id: `pd:${gunNo}:${i}`, konum: { lat: d.lat, lng: d.lng }, gunNo, sira: i + 1 })] : [])),
    [duraklar, gunNo],
  );
  // #907 KK3: paylaşım özetinde yol verisi yok (Google verisi paylaşılmaz) — çizgi çekirdeğin "rota gelmedi" kuralıyla: gün
  // renginde ince kesik kuş uçuşu (bugünkü görünüm), bacak bacak.
  const cizgiler = useMemo<HaritaCizgisi[]>(
    () => pinler.slice(1).map((p, i) => gunCizgisi({ id: `pc:${gunNo}:${i}`, a: pinler[i].konum, z: p.konum, gunNo, mod: 'yuru', rota: null })),
    [pinler, gunNo],
  );
  const haritaVar = o.gunler.some((g) => g.duraklar.some(konumlu));

  const haritadaGor = async () => {
    setHarita('soruluyor');
    setHarita((await haritaIzni()) ? 'acik' : 'yok');
  };

  return (
    <SafeAreaView edges={['top']} style={s.ekran}>
      <UstLogo />
      <ScrollView contentContainerStyle={{ paddingBottom: altH + 16 }}>
        <View style={s.baslikSatiri}>
          <SeyahatKapagi kimlik={kapakKimligi} yukseklik={64} genislik={64} kose={12} />
          <View style={s.baslikMetinleri}>
            {o.paylasan ? <Text style={s.paylasti}>{t('paylasim.paylasti', { ad: o.paylasan })}</Text> : null}
            <Text accessibilityRole="header" style={s.baslik}>
              {aliciBasligi(o)}
            </Text>
            <Text style={s.ozet}>{paylasimOzeti(o.gun_sayisi, o.durak_sayisi, o.kisi_sayisi, o.kisi_kip ?? 'gezdi')}</Text>
          </View>
        </View>

        {haritaVar ? (
          harita === 'acik' ? (
            <View style={s.harita} testID="paylasim-harita">
              {pinler.length > 0 ? (
                <PaylasimHaritasi
                  merkez={pinler[0].konum}
                  zoom={13}
                  katmanlar={[{ ad: 'gunDuraklari', pinler }, { ad: 'gunCizgisi', cizgiler }]}
                  kadraj={kadraj(pinler.map((p) => p.konum), 24, 24)}
                />
              ) : null}
            </View>
          ) : harita === 'yok' ? (
            <Text style={s.haritaYok}>{t('paylasim.haritaYok')}</Text>
          ) : (
            <View style={s.haritaKap}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: harita === 'soruluyor', disabled: harita === 'soruluyor' }}
                disabled={harita === 'soruluyor'}
                onPress={haritadaGor}
                style={({ pressed }) => [s.haritaDugme, pressed && s.basili]}>
                {harita === 'soruluyor' ? (
                  <ActivityIndicator color={renk.metin} />
                ) : (
                  <>
                    <Ikon ad="harita" boyut={18} renk={renk.metin} kalinlik={2.2} />
                    <Text style={s.haritaDugmeMetin}>{t('paylasim.haritadaGor')}</Text>
                  </>
                )}
              </Pressable>
            </View>
          )
        ) : null}

        {o.gunler.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cipler}>
            {o.gunler.map((g, i) => {
              const secili = i === gunSira;
              return (
                <Pressable
                  key={g.gun}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: secili }}
                  onPress={() => setGunSira(i)}
                  hitSlop={{ top: 5, bottom: 5 }}
                  style={[s.cip, secili && s.cipSecili]}>
                  <View style={[s.cipNokta, { backgroundColor: paylasimGunRengi(g.gun) }]} />
                  <Text style={[s.cipMetin, secili && s.cipMetinSecili]}>{t('paylasim.gunCip', { n: g.gun })}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View style={s.liste}>
          {duraklar.length === 0 ? <Text style={s.gunBos}>{t('paylasim.gunBos')}</Text> : null}
          {duraklar.map((d, i) => {
            const ad = canliAd(d);
            const satir = durakSatiri(d, i + 1, ad);
            return (
              <View key={i} style={[s.durak, i < duraklar.length - 1 && s.durakCizgi]} accessible accessibilityLabel={d.ad || ad ? `${i + 1}. ${satir.ust}, ${satir.alt}` : `${satir.ust}, ${satir.alt}`}>
                <View style={[s.no, { backgroundColor: paylasimGunRengi(gunNo) }]}>
                  <Text style={s.noMetin}>{i + 1}</Text>
                </View>
                <View style={s.durakMetinleri}>
                  <Text style={s.durakAd}>{satir.ust}</Text>
                  <Text style={s.durakAlt}>{satir.alt}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={[s.alt, { paddingBottom: Math.max(kenar.bottom, 12) + 18 }]} onLayout={(e) => setAltH(e.nativeEvent.layout.height)}>
        {alHata ? (
          // #759 KK3: hata kutusu uyarı olarak okunur (PaylasimCekmecesi'ndeki kutu gibi).
          // Web'de `alert` zaten canlı bölge; iç metin yalnız Android'de canlı bölge (iki kez okunmasın).
          <View style={s.hataKutu} accessibilityRole="alert" testID="alici-al-hata">
            <Text style={s.hataMetin} accessibilityLiveRegion={Platform.OS === 'web' ? undefined : 'polite'}>
              {t('paylasim.alHata')}
            </Text>
          </View>
        ) : null}
        <View style={[s.altSatir, hesapli && s.altSatirGirisli]}>
          {!hesapli ? (
            // #519 KK3 (kanvas `Sos_v6_Alici`, tek cümle): adsız durak varsa satır adları söyler, yoksa bugünkü metin.
            <Text style={s.altNot}>{t(adsizDurakVar(o) ? 'paylasim.girisNotAdlar' : 'paylasim.girisNot')}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: alMesgul, disabled: alMesgul }}
            disabled={alMesgul}
            onPress={onAl}
            style={({ pressed }) => [s.alDugme, pressed && s.basili]}>
            {alMesgul ? <ActivityIndicator color={renk.metin} /> : <Text style={s.alDugmeMetin}>{t('paylasim.seyahatimeAl')}</Text>}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * `Sos_v6_Kapali`: kapalı ya da bilinmeyen link; "Hazır gezilere bak" girişliyi hazır gezilere, girişsizi girişe götürür.
 * `onDugme` verilirse düğme onu çağırır (#809 KK+2: uygulama içinden açılan hazır gezi yığındaki listeye döner).
 */
export function KapaliEkran({ baslik, metin, onDugme }: { baslik: string; metin: string; onDugme?: () => void }) {
  const { hesapli } = useOturum();
  const git = () => {
    acilisKarariniKapat();
    if (onDugme) onDugme();
    else router.replace(hesapli ? '/geziler' : '/giris');
  };
  return <BilgiEkrani ikon="kirikBag" baslik={baslik} metin={metin} dugme={t('paylasim.hazirGeziler')} onDugme={git} />;
}

/**
 * Logo (görünüm aynı): yığında önceki ekran varsa (ör. Arkadaşlar akışından açıldı) ona döner (#533 incelemesi 3); yoksa
 * girişli kişiyi ana sayfaya, girişsizi girişe götürür.
 */
/** Çizimde yığın sorgusu: gezinme henüz hazır değilse (kök kurulurken) false; logo yine ana sayfa bağlantısı okunur. */
function yiginVar(): boolean {
  try {
    return router.canGoBack();
  } catch {
    return false;
  }
}

function UstLogo() {
  const { hesapli } = useOturum();
  // #850 KK5: yığında önceki ekran varsa logo geri gider; ekran okuyucu da "Geri" okur.
  const geri = yiginVar();
  const git = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    acilisKarariniKapat();
    router.replace(hesapli ? '/(tabs)' : '/giris');
  };
  return (
    <View style={s.ust}>
      <Pressable accessibilityRole={geri ? 'button' : 'link'} accessibilityLabel={t(geri ? 'paylasim.logoGeriEtiket' : 'paylasim.logoEtiket')} onPress={git} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} style={s.logo}>
        <LogoYazi boyut={36} />
      </Pressable>
    </View>
  );
}

export function BilgiEkrani({ ikon, baslik, metin, dugme, onDugme, mesgul }: { ikon: IkonAdi; baslik: string; metin: string; dugme: string; onDugme: () => void; mesgul?: boolean }) {
  const kenar = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top']} style={s.ekran}>
      <UstLogo />
      <View style={s.bilgi}>
        <View style={s.bilgiIkon} accessible={false} importantForAccessibility="no-hide-descendants">
          <Ikon ad={ikon} boyut={30} renk={anaV5.ikincil} kalinlik={2} />
        </View>
        <Text accessibilityRole="header" style={s.bilgiBaslik}>
          {baslik}
        </Text>
        <Text style={s.bilgiMetin}>{metin}</Text>
      </View>
      <View style={[s.bilgiAlt, { paddingBottom: Math.max(kenar.bottom, 12) + 18 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: !!mesgul, disabled: !!mesgul }}
          disabled={mesgul}
          onPress={onDugme}
          style={({ pressed }) => [s.genisDugme, pressed && s.basili]}>
          {mesgul ? <ActivityIndicator color={renk.metin} /> : <Text style={s.alDugmeMetin}>{dugme}</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Ağ hatası ("Bağlanamadık · Tekrar dene"); alıcı ekranlarının ortak hali. */
export function AgHatasi({ onTekrar, mesgul }: { onTekrar: () => void; mesgul: boolean }) {
  return <BilgiEkrani ikon="wifiKapali" baslik={t('paylasim.agBaslik')} metin={t('paylasim.agMetin')} dugme={t('paylasim.tekrarDene')} onDugme={onTekrar} mesgul={mesgul} />;
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ust: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  logo: { minHeight: 44, justifyContent: 'center' },
  baslikSatiri: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslikMetinleri: { flex: 1, gap: 2 },
  paylasti: { fontFamily: yazi.kalin, fontSize: 13, color: anaV5.adim },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, lineHeight: 23, letterSpacing: -0.2, color: renk.metin },
  ozet: { fontFamily: yazi.normal, fontSize: 15, color: anaV5.ikincil },
  haritaKap: { paddingHorizontal: 16, paddingBottom: 14 },
  haritaDugme: {
    height: 44,
    borderWidth: 1.5,
    borderColor: anaV5.inceKenar,
    borderRadius: 22,
    backgroundColor: renk.zemin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  haritaDugmeMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  harita: { height: 220, marginBottom: 14, backgroundColor: renk.haritaZemin, overflow: 'hidden' },
  haritaYok: { paddingHorizontal: 16, paddingBottom: 14, fontFamily: yazi.normal, fontSize: 14, lineHeight: 19, color: anaV5.ikincil },
  cipler: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  cip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: anaV5.satirZemin, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cipSecili: { backgroundColor: renk.metin },
  cipNokta: { width: 8, height: 8, borderRadius: 4 },
  cipMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  cipMetinSecili: { color: renk.zemin },
  liste: { paddingTop: 4, paddingHorizontal: 16 },
  gunBos: { paddingVertical: 16, fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil },
  durak: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  durakCizgi: { borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  no: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  noMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  durakMetinleri: { flex: 1, gap: 1, paddingVertical: 8 },
  durakAd: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  durakAlt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  alt: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16, backgroundColor: renk.zemin, borderTopWidth: 1, borderTopColor: anaV5.cizgi, gap: 8 },
  altSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  altSatirGirisli: { justifyContent: 'flex-end' },
  altNot: { flex: 1, fontFamily: yazi.normal, fontSize: 14, lineHeight: 18, color: anaV5.ikincil },
  alDugme: { height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  alDugmeMetin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  // Çekmecedeki hata kutusuyla aynı (`PaylasimCekmecesi`).
  hataKutu: { padding: 10, borderRadius: 12, backgroundColor: renk.uyariZemin },
  hataMetin: { fontFamily: yazi.yari, fontSize: 12, color: renk.uyariMetin, textAlign: 'center' },
  basili: { opacity: 0.8 },
  bilgi: { flex: 1, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bilgiIkon: { width: 72, height: 72, borderRadius: 36, backgroundColor: anaV5.satirZemin, alignItems: 'center', justifyContent: 'center' },
  bilgiBaslik: { marginTop: 4, fontFamily: yazi.ekstra, fontSize: 22, letterSpacing: -0.2, textAlign: 'center', color: renk.metin },
  bilgiMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 22, textAlign: 'center', color: anaV5.ikincil },
  bilgiAlt: { paddingTop: 12, paddingHorizontal: 16 },
  genisDugme: { height: 52, borderRadius: 26, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
});
