// #869 KK9 (UX önerileri kanvası r39 `Canta_v28_HizliEkle`, not `nProf28`): Hızlı ekle — başlık "{gezi} · Çantaya ekle" (ortak
// listede "{gezi} · Ortak listeye ekle"), sağda "Hızlı ekle". Arama kutusu (odakta 1,5 Gece kenar, büyüteç, ×). Yazılınca
// "PROFİL LİSTENDEN EŞLEŞENLER  N" bandı ve satırlarında "+ Ekle"; "YENİ EŞYA OLARAK EKLE" bandı: kategori (addan tahmin,
// seçiciyle değişir), ☑ Profilime de kaydet, ☐ Ortak listeye ekle (yalnız Benim çantam'dan), geniş "“x” ekle" düğmesi: eşleşme
// varken ikincil (Buz zemin, Gece yazı), yoksa turuncu. Ekleyince ekran kapanmaz, kutu boşalır, klavye açık kalır; altta "AZ ÖNCE
// EKLENDİ" satırları birikir. Kategori ve eşya adları loglara yazılmaz; Google ya da AI isteği yok.
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SecimMenusu } from '@/components/program/SecimMenusu';
import { Ikon } from '@/components/ui/Ikon';
import { AD_EN_COK, adAnahtari, kategoriAdi, SECICI_KATEGORILERI, type Esya, type KategoriSecimi, type OzelKategori } from '@/features/canta/canta';
import { kategoriTahmini, sade } from '@/features/canta/kategoriTahmini';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { CantaBandi, CantaBasligiV28, cantaStil, KareOnay, KategoriBandi } from './CantaParcalari';

export type HizliKip = 'benim' | 'ortak';
export type YeniEsya = { ad: string; secim: KategoriSecimi; profilimeKaydet: boolean; ortaga: boolean };

type Props = {
  kip: HizliKip;
  geziAdi: string;
  /** Profil eşya listesi (yüklenmediyse boş). */
  esyalar: Esya[];
  ozelKategoriler: OzelKategori[];
  /** Hedef listedeki adlar (Benim çantam: kişisel maddeler ve üstlendiğim ortaklar; Ortak liste: ortak maddeler). */
  mevcutAdlar: string[];
  /** Hedef listedeki maddelerin kaynak eşyaları (Benim çantam). */
  mevcutEsyaIdleri: string[];
  onGeri: () => void;
  /** Eşleşen profil eşyasını ekler; hata atarsa satır eklenmez. */
  onEsyaEkle: (e: Esya) => Promise<void>;
  onYeniEkle: (y: YeniEsya) => Promise<void>;
};

type Eklenen = { anahtar: number; ad: string; kategori: string };

/** Yazılan, eşyanın adının bir kelimesinin başında geçiyorsa ("fen" → "Kafa feneri", "Kamp feneri (LED)"). */
export function eslesenler(esyalar: readonly Esya[], arama: string, mevcutAdlar: readonly string[], mevcutEsyaIdleri: readonly string[]): Esya[] {
  const q = sade(arama);
  if (!q) return [];
  const mevcut = new Set(mevcutAdlar.map(adAnahtari));
  const gorulen = new Set<string>();
  return esyalar.filter((e) => {
    const a = adAnahtari(e.ad);
    if (mevcut.has(a) || mevcutEsyaIdleri.includes(e.id) || gorulen.has(a)) return false;
    if (!` ${sade(e.ad)}`.includes(` ${q}`)) return false;
    gorulen.add(a);
    return true;
  });
}

/**
 * "“x” ekle"nin yolu: yazılan ad eşleşen bir profil eşyasıyla birebir aynıysa yenisi açılmaz, o eşya eklenir (kaynağıyla,
 * kişisel çantaya). "Ortak listeye ekle" işaretliyse (yalnız Benim çantam) ad eşleşse de ortak listeye yeni madde olarak gider.
 */
export function hizliEkleYolu(eslesen: readonly Esya[], ad: string, kip: HizliKip, ortaga: boolean): { tur: 'esya'; esya: Esya } | { tur: 'yeni' } {
  if (kip === 'benim' && ortaga) return { tur: 'yeni' };
  const ayni = eslesen.find((e) => adAnahtari(e.ad) === adAnahtari(ad));
  return ayni ? { tur: 'esya', esya: ayni } : { tur: 'yeni' };
}

export function HizliEkle({ kip, geziAdi, esyalar, ozelKategoriler, mevcutAdlar, mevcutEsyaIdleri, onGeri, onEsyaEkle, onYeniEkle }: Props) {
  const kutu = useRef<TextInput>(null);
  const [arama, setArama] = useState('');
  // Yazım sürerken kullanıcı yeni bir şey yazdıysa ekleme bitince kutu boşalmaz (son değer burada).
  const aramaRef = useRef('');
  const aramaYaz = (x: string) => {
    aramaRef.current = x;
    setArama(x);
  };
  const [odak, setOdak] = useState(true);
  // Elle seçilen kategori (yoksa addan tahmin). Ekleyince ve ad değişince tahmine döner.
  const [elle, setElle] = useState<KategoriSecimi | null>(null);
  const [profilime, setProfilime] = useState(kip === 'benim');
  const [ortaga, setOrtaga] = useState(false);
  const [seciciAcik, setSeciciAcik] = useState(false);
  const [eklenenler, setEklenenler] = useState<Eklenen[]>([]);
  const [hata, setHata] = useState<{ olay: number } | null>(null);
  const mesgul = useRef(false);
  const [mesgulDurum, setMesgulDurum] = useState(false);

  const ad = arama.trim().replace(/\s+/g, ' ');
  const eslesen = eslesenler(esyalar, ad, [...mevcutAdlar, ...eklenenler.map((e) => e.ad)], mevcutEsyaIdleri);
  const tahmin = kategoriTahmini(ad, esyalar);
  const secim: KategoriSecimi = elle ?? { kategori: tahmin, kategori_id: null };
  const secimAdi = kategoriAdi(secim, ozelKategoriler);
  const zatenVar = !!ad && [...mevcutAdlar, ...eklenenler.map((e) => e.ad)].some((x) => adAnahtari(x) === adAnahtari(ad));

  const odakla = () => kutu.current?.focus();
  const calistir = async (is: () => Promise<void>, eklenen: Omit<Eklenen, 'anahtar'>, temizle: boolean) => {
    if (mesgul.current) return;
    const gonderilen = aramaRef.current;
    mesgul.current = true;
    setMesgulDurum(true);
    setHata(null);
    try {
      await is();
      setEklenenler((x) => [{ ...eklenen, anahtar: Date.now() + x.length }, ...x]);
      if (temizle && aramaRef.current === gonderilen) {
        aramaYaz('');
        setElle(null);
      }
    } catch {
      setHata({ olay: Date.now() });
    } finally {
      mesgul.current = false;
      setMesgulDurum(false);
      odakla();
    }
  };
  const esyaEkle = (e: Esya) => void calistir(() => onEsyaEkle(e), { ad: e.ad, kategori: kategoriAdi(e, ozelKategoriler) }, true);
  const yeniEkle = () => {
    if (!ad || zatenVar) return;
    // Aynı adlı profil eşyası eşleşiyorsa yenisi açılmaz, o eklenir; "Ortak listeye ekle" işaretliyse ortağa gider.
    const yol = hizliEkleYolu(eslesen, ad, kip, ortaga);
    if (yol.tur === 'esya') {
      esyaEkle(yol.esya);
      return;
    }
    void calistir(() => onYeniEkle({ ad, secim, profilimeKaydet: profilime, ortaga: kip === 'benim' && ortaga }), { ad, kategori: secimAdi }, true);
  };

  const birincil = eslesen.length === 0;
  const kategoriSecenekleri = [
    ...SECICI_KATEGORILERI.map((k) => ({ etiket: t(`canta.kategoriler.${k}`), secili: !secim.kategori_id && secim.kategori === k, onPress: () => setElle({ kategori: k, kategori_id: null }) })),
    // Kullanıcının kategorileri yalnız kişisel maddede (ortak maddede özel kategori yok).
    ...(kip === 'benim' && !ortaga
      ? ozelKategoriler.map((k) => ({ etiket: k.ad, secili: secim.kategori_id === k.id, onPress: () => setElle({ kategori: null, kategori_id: k.id }) }))
      : []),
  ];

  return (
    <View style={cantaStil.ekran}>
      <CantaBasligiV28 baslik={t(kip === 'benim' ? 'canta.hizli.baslikBenim' : 'canta.hizli.baslikOrtak', { gezi: geziAdi })} onGeri={onGeri} sag={t('canta.hizli.etiket')} />
      <View style={s.aramaAlani}>
        <View style={[s.arama, odak && s.aramaOdak]}>
          <Ikon ad="ara" boyut={18} renk={renk.metin} kalinlik={2.2} />
          <TextInput
            ref={kutu}
            value={arama}
            onChangeText={(x) => {
              aramaYaz(x);
              setElle(null);
            }}
            autoFocus
            maxLength={AD_EN_COK}
            placeholder={t('canta.hizli.yerTutucu')}
            placeholderTextColor={cantaV20.ikincil}
            accessibilityLabel={t('canta.hizli.yerTutucu')}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={yeniEkle}
            onFocus={() => setOdak(true)}
            onBlur={() => setOdak(false)}
            style={s.aramaMetin}
          />
          {arama ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('canta.hizli.temizle')}
              hitSlop={10}
              onPress={() => {
                aramaYaz('');
                setElle(null);
                odakla();
              }}>
              <Ikon ad="kapat" boyut={18} renk={cantaV20.ikincil} kalinlik={2.2} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {eslesen.length > 0 ? (
          <View>
            <KategoriBandi baslik={t('canta.hizli.eslesenler')} sayi={String(eslesen.length)} />
            {eslesen.map((e) => (
              <View key={e.id} style={s.satir}>
                <Text style={s.satirMetin} numberOfLines={1}>
                  <Text style={s.satirAd}>{e.ad}</Text>
                  <Text style={s.satirAlt}>{t('canta.hizli.kategoriEk', { kategori: kategoriAdi(e, ozelKategoriler) })}</Text>
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('canta.hizli.ekleEtiket', { ad: e.ad })}
                  disabled={mesgulDurum}
                  onPress={() => esyaEkle(e)}
                  hitSlop={{ top: 8, bottom: 8 }}
                  style={({ pressed }) => [s.ekle, pressed && { opacity: 0.7 }]}>
                  <Text style={s.ekleMetin}>{t('canta.hizli.ekle')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {ad ? (
          <View>
            <KategoriBandi baslik={t('canta.hizli.yeni')} sayi="" />
            <View style={s.kategoriSatiri}>
              <Text style={s.kategoriEtiket}>{t('canta.esya.kategori')}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('canta.hizli.kategoriEtiket', { kategori: secimAdi })}
                onPress={() => setSeciciAcik(true)}
                style={({ pressed }) => [s.secici, pressed && { opacity: 0.8 }]}>
                <Text style={s.seciciMetin} numberOfLines={1}>
                  {secimAdi}
                </Text>
                <Ikon ad="asagi" boyut={16} renk={renk.metin} kalinlik={2.4} />
              </Pressable>
            </View>
            {/* #1159 KK5: işaret web'de `aria-checked` ile DOM'a çıkar (`accessibilityState` çıkmaz). */}
            <View style={s.secenekler}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: profilime }} aria-checked={profilime} accessibilityLabel={t('canta.hizli.profilime')} onPress={() => setProfilime((x) => !x)} hitSlop={{ top: 8, bottom: 8 }} style={s.secenek}>
                <KareOnay isaretli={profilime} boyut={18} />
                <Text style={s.secenekMetin}>{t('canta.hizli.profilime')}</Text>
              </Pressable>
              {kip === 'benim' ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ortaga }}
                  aria-checked={ortaga}
                  accessibilityLabel={t('canta.hizli.ortaga')}
                  onPress={() => {
                    setOrtaga((x) => !x);
                    // Ortak maddede özel kategori olmaz: seçiliyse tahmine döner.
                    if (elle?.kategori_id) setElle(null);
                  }}
                  hitSlop={{ top: 8, bottom: 8 }}
                  style={s.secenek}>
                  <KareOnay isaretli={ortaga} boyut={18} />
                  <Text style={s.secenekMetin}>{t('canta.hizli.ortaga')}</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={s.dugmeAlani}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('canta.hizli.yeniEkle', { ad })}
                accessibilityState={{ disabled: zatenVar || mesgulDurum, busy: mesgulDurum }}
                disabled={zatenVar || mesgulDurum}
                onPress={yeniEkle}
                testID="hizli-yeni-ekle"
                style={({ pressed }) => [s.genis, birincil ? s.genisTuruncu : s.genisIkincil, zatenVar && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}>
                <Text style={[s.genisMetin, !birincil && { color: renk.ana }]} numberOfLines={1}>
                  {t('canta.hizli.yeniEkle', { ad })}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {hata ? (
          <View style={s.hata}>
            <CantaBandi metin={t('canta.ortak.eklenemedi')} olay={hata.olay} />
          </View>
        ) : null}

        {eklenenler.length > 0 ? (
          <View style={s.eklenenler}>
            <KategoriBandi baslik={t('canta.hizli.azOnce')} sayi={String(eklenenler.length)} />
            {eklenenler.map((e) => (
              <View key={e.anahtar} style={s.satir}>
                <Ikon ad="tik" boyut={16} renk={cantaV20.yesil} kalinlik={2.6} />
                <Text style={s.satirMetin} numberOfLines={1}>
                  <Text style={s.satirAd}>{e.ad}</Text>
                  <Text style={s.satirAlt}>{t('canta.hizli.kategoriEk', { kategori: e.kategori })}</Text>
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <SecimMenusu acik={seciciAcik} gorunus="v7p" baslik={t('canta.esya.kategori')} onKapat={() => setSeciciAcik(false)} onKapandi={odakla} secenekler={kategoriSecenekleri} />
    </View>
  );
}

const s = StyleSheet.create({
  aramaAlani: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  // Kanvas: 40 pt, köşe 10; odakta 1,5 Gece kenar, değilse `#C3C8D4`; büyüteç 18, metin 16, × 18.
  arama: { height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: cantaV20.bosKenar, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  aramaOdak: { borderColor: renk.ana },
  aramaMetin: { flex: 1, height: 40, paddingVertical: 0, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  satirMetin: { flex: 1 },
  satirAd: { fontFamily: yazi.yari, fontSize: 15, color: renk.metin },
  satirAlt: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  // "+ Ekle": 28 pt, köşe 8, yatay 10, Buz zemin, Gece 13/800.
  ekle: { height: 28, paddingHorizontal: 10, borderRadius: 8, backgroundColor: renk.yuzey, justifyContent: 'center', flexShrink: 0 },
  ekleMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  kategoriSatiri: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, paddingHorizontal: 16 },
  kategoriEtiket: { fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  // Seçici: 32 pt, köşe 8, yatay 12, `#F6F7FA` zemin; 14/700 Lacivert ve ⌄ 16.
  secici: { height: 32, paddingHorizontal: 12, borderRadius: 8, backgroundColor: cantaV20.hapZemin, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  seciciMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin, flexShrink: 1 },
  secenekler: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 18, rowGap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  secenek: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  secenekMetin: { fontFamily: yazi.yari, fontSize: 13, color: renk.metin },
  dugmeAlani: { paddingHorizontal: 16 },
  // Geniş düğme: 44 pt, köşe 10; turuncu (Mandalina, Lacivert 15/700) ya da ikincil (Buz, Gece).
  genis: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  genisTuruncu: { backgroundColor: renk.vurgu },
  genisIkincil: { backgroundColor: renk.yuzey },
  genisMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  hata: { paddingHorizontal: 16, paddingTop: 12 },
  eklenenler: { marginTop: 20 },
});
