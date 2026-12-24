// #754 Gezilerim v17 (UX önerileri kanvası, satır r35: `Gezilerim_v17_Secim` · `Gezilerim_v17_SilOnay`, not `nSec17`): çoklu
// seçim modunun ekranı. Ölçüler kanvastan: üst satır (44 pt ✕ dairesi #F6F7FA, 20 pt ✕ 2,4; 22/800 "N seçildi"; 15/700 Gece
// "Tümünü seç"), satır (12 · 16 iç, 14 aralık; 26 pt seçim dairesi — seçili Gece + 15 pt beyaz tik 3, boşta 2 px #C3C8D4; 64 pt
// kapak köşe 14; 17/800 ad, 14 #5B6178 alt satır; seçili zemin #EEF1FA; alt çizgi #E4E7EE), alt çubuk (beyaz, üst çizgi
// #E4E7EE, 12 · 16 iç; 52 pt köşe 26 kırmızı #D93A3A 1,5 px çerçeveli "N geziyi sil", 18 pt çöp 2,2) ve onay sayfası (perde
// Lacivert %38, köşe 22, tutamaç 40 × 5 #D5DAE5; 20/800 başlık; 6 pt madde noktası, 15 / 21 madde, adlar kalın; 14 #5B6178 "Bu
// geri alınamaz."; 52 pt kırmızı dolu düğme, 15/700 Gece "Vazgeç"). Google fotoğrafı yok: kapak BO'dan ya da yer tutucu.
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { AltPencere } from '@/components/ui/AltPencere';
import { Foto } from '@/components/ui/Foto';
import type { Kapak } from '@/features/anasayfa/v9';
import { gecmisAltV14 } from '@/features/seyahatler/gezilerim';
import type { Parca, TopluSecim } from '@/features/seyahatler/topluSecim';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import type { SeyahatOzet } from '@/lib/tipler';
import { minDokunma, renk, yazi } from '@/theme';

/** Kanvas `Gezilerim_v17_*` renkleri. */
export const gezilerimV17 = {
  dugmeZemin: '#F6F7FA',
  seciliZemin: '#EEF1FA',
  bosDaire: '#C3C8D4',
  cizgi: '#E4E7EE',
  ikincil: '#5B6178',
  sil: '#D93A3A',
  tutamac: '#D5DAE5',
} as const;

/**
 * #763 KK2: mod ekranındaki kısa bildirimin alttan payı: alt çubuk (1 üst çizgi + 12 + 52 + güvenli alan, en az 12) ve 12 boşluk.
 * #794 KK1: üst çizginin 1 px'i de sayılır; bildirim çubuğun tam 12 pt üstünde durur.
 */
export function secimBildirimAlti(altGuvenli: number): number {
  return 1 + 12 + 52 + Math.max(12, altGuvenli) + 12;
}

/** Satırın alt yazısı: "Kasım · 5 gün · 3 kişi" (yalnızsan kişi yok). */
export function secimAlt(sy: SeyahatOzet): string {
  const parcalar = [gecmisAltV14(sy)];
  if (sy.members.length > 1) parcalar.push(t('seyahatler.kisi', { n: sy.members.length }));
  return parcalar.join(' · ');
}

function Tik({ boyut, renkli, kalinlik }: { boyut: number; renkli: string; kalinlik: number }) {
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke={renkli} strokeWidth={kalinlik} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

function Cop() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={gezilerimV17.sil} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Svg>
  );
}

/**
 * #763 KK4: "N seçildi" duyurulur. İlk açılış duyurulmaz.
 * #794 KK3: yalnız toplu değişiklikte (Tümünü seç); tek satıra dokununca ekran okuyucu checkbox durumunu zaten okuyor. Hata
 * sonrası duyuru sonuç metniyle birlikte `useTopluSecim`'de yapılır.
 * #840 KK6: Android'de de aynı kural: sayaç artık canlı bölge değil (her tek satır değişikliğini okuyordu); duyuru iki
 * platformda da buradan. Web'de (duyuru API'si yok) canlı bölge kalır.
 */
function useSayiDuyurusu(n: number, topluSurum: number) {
  const onceki = useRef(topluSurum);
  useEffect(() => {
    if (onceki.current === topluSurum) return;
    onceki.current = topluSurum;
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(t('gezilerimV17.secildi', { n }));
    // n bilerek bağımlılıkta yok: tek satır değişikliği duyurulmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topluSurum]);
}

/** KK2: üst satır — ✕ (moddan çık), "N seçildi", "Tümünü seç" / "Seçimi kaldır". #763 KK3: silme sürerken soluk ve kilitli. */
function SecimUstu({ secim }: { secim: TopluSecim }) {
  const sag = t(secim.hepsiSecili ? 'gezilerimV17.secimiKaldir' : 'gezilerimV17.tumunuSec');
  const kilitli = secim.calisiyor;
  useSayiDuyurusu(secim.secilen.length, secim.topluSurum);
  return (
    <View style={s.ust}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('gezilerimV17.cik')}
        accessibilityState={{ disabled: kilitli }}
        disabled={kilitli}
        onPress={() => secim.kapat()}
        style={({ pressed }) => [s.cik, pressed && s.basili, kilitli && s.kilitli]}
        testID="secim-cik">
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <Path d="M6 6l12 12M18 6L6 18" />
        </Svg>
      </Pressable>
      <Text style={s.sayac} accessibilityRole="header" accessibilityLiveRegion={Platform.OS === 'web' ? 'polite' : undefined}>
        {t('gezilerimV17.secildi', { n: secim.secilen.length })}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sag}
        accessibilityState={{ disabled: kilitli }}
        disabled={kilitli}
        onPress={secim.tumunu}
        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        style={kilitli ? s.kilitli : undefined}
        testID="secim-tumu">
        <Text style={s.tumu}>{sag}</Text>
      </Pressable>
    </View>
  );
}

/** KK1 · KK2: seçim satırı — dokunmak seçer ya da bırakır (gezi açılmaz). */
function SecimSatiri({
  seyahat,
  kapak,
  secili,
  kilitli,
  onPress,
  onLayout,
}: {
  seyahat: SeyahatOzet;
  kapak: Kapak | null;
  secili: boolean;
  kilitli: boolean;
  onPress: () => void;
  onLayout?: (y: number, h: number) => void;
}) {
  const ad = seyahatAdi(seyahat);
  const alt = secimAlt(seyahat);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${ad}, ${alt}`}
      accessibilityHint={t('gezilerimV17.secimIpucu')}
      accessibilityState={{ checked: secili, disabled: kilitli }}
      disabled={kilitli}
      onPress={onPress}
      onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y, e.nativeEvent.layout.height) : undefined}
      style={({ pressed }) => [s.satir, secili && s.satirSecili, pressed && s.basili, kilitli && s.kilitli]}
      testID={`secim-satir-${seyahat.id}`}>
      <View style={[s.daire, secili ? s.daireSecili : s.daireBos]}>{secili ? <Tik boyut={15} renkli={renk.zemin} kalinlik={3} /> : null}</View>
      <View style={s.foto}>
        {kapak ? <Foto source={{ uri: kapak.url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} /> : <SeyahatKapagi kimlik={seyahat.id} yukseklik={64} genislik={64} kose={14} />}
      </View>
      <View style={s.metinler}>
        <Text style={s.ad} numberOfLines={1}>
          {ad}
        </Text>
        <Text style={s.alt} numberOfLines={1}>
          {alt}
        </Text>
      </View>
    </Pressable>
  );
}

/** Seçimin tamamı ayrılmaysa "Ayrıl", değilse "N geziyi sil" (#761 inceleme 2). */
function silMetni(secim: TopluSecim): string {
  return secim.yalnizAyril ? t('gezilerimV17.ayril') : t('gezilerimV17.sil', { n: secim.secilen.length });
}

/** KK3: alt çubuk — kırmızı çerçeveli "N geziyi sil" (yalnız ayrılmada "Ayrıl"); yalnız 1 geçmiş gezi seçiliyse solunda ikincil "Tekrar kur". */
function AltCubuk({ secim, tekrarKur, altBosluk }: { secim: TopluSecim; tekrarKur?: () => void; altBosluk: number }) {
  const metin = silMetni(secim);
  return (
    <View style={[s.cubuk, { paddingBottom: Math.max(12, altBosluk) }]}>
      {tekrarKur ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('seyahatler.tekrarKur')} onPress={tekrarKur} style={({ pressed }) => [s.cubukDugme, s.tekrar, pressed && s.basili]} testID="secim-tekrar">
          <Text style={s.tekrarMetin}>{t('seyahatler.tekrarKur')}</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={metin} onPress={secim.onayAc} style={({ pressed }) => [s.cubukDugme, s.silCerceve, pressed && s.basili]} testID="secim-sil">
        <Cop />
        <Text style={s.silMetin}>{metin}</Text>
      </Pressable>
    </View>
  );
}

function Madde({ parcalar }: { parcalar: Parca[] }) {
  return (
    <View style={s.madde}>
      <View style={s.nokta} />
      <Text style={s.maddeMetin}>
        {parcalar.map((p, i) => (
          <Text key={i} style={p.kalin ? s.kalin : undefined}>
            {p.metin}
          </Text>
        ))}
      </Text>
    </View>
  );
}

/**
 * KK4: onay sayfası — "N gezi silinsin mi?", gruplar, "Bu geri alınamaz.", kırmızı "N geziyi sil", "Vazgeç". Seçimin tamamı
 * ayrılmaysa başlık "N geziden ayrılınsın mı?", düğme "Ayrıl" (aynı kırmızı).
 */
function TopluSilOnayi({ secim }: { secim: TopluSecim }) {
  const n = secim.secilen.length;
  const sil = silMetni(secim);
  return (
    <AltPencere acik={secim.onayAcik} onKapat={secim.onayKapat} kapatEtiketi={t('genel.vazgec')} gorunus="durak" kilitli={secim.calisiyor} kaydirilir>
      <Text style={s.onayBaslik} accessibilityRole="header">
        {t(secim.yalnizAyril ? 'gezilerimV17.onayBaslikAyril' : 'gezilerimV17.onayBaslik', { n })}
      </Text>
      <View style={s.maddeler}>
        {secim.maddeler.map((m, i) => (
          <Madde key={i} parcalar={m} />
        ))}
      </View>
      {/* #763 KK+3: yalnız ayrılmada geri dönüş yolu var: yeniden davet. */}
      <Text style={s.geriAlinamaz}>{t(secim.yalnizAyril ? 'gezilerimV17.davetGerekir' : 'gezilerimV17.geriAlinamaz')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={secim.calisiyor ? t(secim.yalnizAyril ? 'gezilerimV17.ayriliyor' : 'gezilerimV17.siliniyor') : sil}
        accessibilityState={{ busy: secim.calisiyor, disabled: secim.calisiyor }}
        disabled={secim.calisiyor}
        onPress={() => void secim.calistir()}
        style={({ pressed }) => [s.onayDugme, (pressed || secim.calisiyor) && s.basili]}
        testID="secim-onay-sil">
        {secim.calisiyor ? <ActivityIndicator color={renk.zemin} /> : <Text style={s.onayDugmeMetin}>{sil}</Text>}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('genel.vazgec')}
        accessibilityState={{ disabled: secim.calisiyor }}
        onPress={secim.onayKapat}
        disabled={secim.calisiyor}
        style={[s.vazgec, secim.calisiyor && s.kilitli]}
        testID="secim-onay-vazgec">
        <Text style={s.vazgecMetin}>{t('genel.vazgec')}</Text>
      </Pressable>
    </AltPencere>
  );
}

/**
 * Seçim modunun bütün ekranı: üst satır, gezi satırları, alt çubuk ve onay sayfası. `liste` ekranda seçilebilen geziler;
 * `tekrarKurulur` "Tekrar kur"un çıkabileceği (geçmiş) geziler. Alt menü modda gizlidir (kanvas `Gezilerim_v17_Secim`), alt çubuk
 * ekranın dibinde ve güvenli alan payını kendisi alır.
 */
export function SecimEkrani({
  secim,
  liste,
  kapak,
  tekrarKurulur,
  onTekrarKur,
}: {
  secim: TopluSecim;
  liste: readonly SeyahatOzet[];
  kapak?: (sy: SeyahatOzet) => Kapak | null;
  tekrarKurulur: ReadonlySet<string>;
  onTekrarKur: (id: string) => void;
}) {
  const alan = useSafeAreaInsets();
  const tek = secim.secilen.length === 1 && tekrarKurulur.has(secim.secilen[0].id) ? secim.secilen[0] : null;
  // #763 KK1: basılı tutulan gezinin satırı ekranın dışında kalıyorsa ortalanarak ona kaydırılır (bir kez, açılışta).
  // Hedef içerik boyuyla sınırlanır: iOS programla kaydırmayı kendisi sınırlamaz, son satırda altta boşluk kalırdı (#793 inceleme 1).
  const kaydirici = useRef<ScrollView>(null);
  const gorunurYukseklik = useRef(0);
  const icerikBoyu = useRef(0);
  const satirYeri = useRef<{ y: number; h: number } | null>(null);
  const kaydirildi = useRef(false);
  const gorunurYap = () => {
    const yer = satirYeri.current;
    if (kaydirildi.current || !yer || gorunurYukseklik.current === 0 || icerikBoyu.current === 0) return;
    kaydirildi.current = true;
    if (yer.y + yer.h <= gorunurYukseklik.current) return;
    const ortala = yer.y - (gorunurYukseklik.current - yer.h) / 2;
    const enCok = icerikBoyu.current - gorunurYukseklik.current;
    kaydirici.current?.scrollTo({ y: Math.max(0, Math.min(ortala, enCok)), animated: false });
  };
  return (
    <View style={s.ekran} testID="secim-modu">
      <SecimUstu secim={secim} />
      <ScrollView
        ref={kaydirici}
        contentContainerStyle={s.liste}
        onLayout={(e) => {
          gorunurYukseklik.current = e.nativeEvent.layout.height;
          gorunurYap();
        }}
        onContentSizeChange={(_w, h) => {
          icerikBoyu.current = h;
          gorunurYap();
        }}
        testID="secim-liste">
        {liste.map((sy) => (
          <SecimSatiri
            key={sy.id}
            seyahat={sy}
            kapak={kapak?.(sy) ?? null}
            secili={secim.seciliMi(sy.id)}
            kilitli={secim.calisiyor}
            onPress={() => secim.degistir(sy.id)}
            onLayout={
              sy.id === secim.ilkId
                ? (y, h) => {
                    satirYeri.current = { y, h };
                    gorunurYap();
                  }
                : undefined
            }
          />
        ))}
      </ScrollView>
      <AltCubuk
        secim={secim}
        altBosluk={alan.bottom}
        tekrarKur={
          tek
            ? () => {
                secim.kapat({ odakDon: false });
                onTekrarKur(tek.id);
              }
            : undefined
        }
      />
      <TopluSilOnayi secim={secim} />
    </View>
  );
}

const s = StyleSheet.create({
  basili: { opacity: 0.85 },
  kilitli: { opacity: 0.4 },
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ust: { paddingTop: 10, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cik: { width: minDokunma, height: minDokunma, borderRadius: minDokunma / 2, backgroundColor: gezilerimV17.dugmeZemin, alignItems: 'center', justifyContent: 'center' },
  sayac: { flex: 1, fontFamily: yazi.ekstra, fontSize: 22, color: renk.metin },
  tumu: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  liste: { paddingBottom: 12 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: gezilerimV17.cizgi },
  satirSecili: { backgroundColor: gezilerimV17.seciliZemin },
  daire: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  daireSecili: { backgroundColor: renk.ana },
  daireBos: { borderWidth: 2, borderColor: gezilerimV17.bosDaire },
  foto: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden' },
  metinler: { flex: 1, minWidth: 0, gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 14, color: gezilerimV17.ikincil },
  cubuk: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingHorizontal: 16, backgroundColor: renk.zemin, borderTopWidth: 1, borderTopColor: gezilerimV17.cizgi },
  cubukDugme: { flex: 1, height: 52, borderRadius: 26, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  silCerceve: { borderColor: gezilerimV17.sil },
  silMetin: { fontFamily: yazi.ekstra, fontSize: 16, color: gezilerimV17.sil },
  tekrar: { borderColor: renk.ana },
  tekrarMetin: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.ana },
  onayBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  maddeler: { paddingTop: 8 },
  madde: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  nokta: { width: 6, height: 6, borderRadius: 3, backgroundColor: renk.metin, marginTop: 8 },
  maddeMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: renk.metin },
  kalin: { fontFamily: yazi.kalin },
  geriAlinamaz: { paddingTop: 4, fontFamily: yazi.normal, fontSize: 14, color: gezilerimV17.ikincil },
  onayDugme: { marginTop: 18, height: 52, borderRadius: 26, backgroundColor: gezilerimV17.sil, alignItems: 'center', justifyContent: 'center' },
  onayDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.zemin },
  vazgec: { paddingTop: 14, minHeight: minDokunma, alignItems: 'center', justifyContent: 'center' },
  vazgecMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
});
