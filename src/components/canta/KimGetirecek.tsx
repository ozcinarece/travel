// #800 Çanta v20 Parça 2 (UX önerileri kanvası `Canta_v20_KimGetirecek`): "Ortak listeye ekle" sayfası — ad ve "Kim getirecek?"
// (üye yüzleri, önce "Ben", sonunda kesik daire "Sonra"); seçilen başka biriyse altında "{ad} kendi adını listede görür; isterse
// başkasına bırakabilir." (KK8). Satıra dokununca aynı sayfa açılır: bırak ("Sonra") ya da devret.
// #817 KK3 (kanvas r40 `Canta_v21_Ver` 3a): "Başkasına ver" çekmecesi — "Kime verilsin?", madde adı, diğer üyeler (40 pt yüz, ad,
// tek seçim dairesi), altta "Ver" (seçim yokken pasif). KK5 (`Canta_v21_Ver` 5): düzenlemede başlık "Ortak eşya", kesik dairenin
// adı "Henüz kimse", altta "Kaydet"; silme yalnız kaydırmayla.
// #806 KK+P2-6: ad alanı r38 `Canta_v20_Duzenle` kart 1 ve 4 gibi (yer tutucu "Eşyanın adı"; odaksız 1,5 `#C3C8D4`, odakta 2 Gece);
// kişi seçenekleri `radio` rolünde `checked`. KK+P2-3: "Başkasına ver" sayfası seçince kapanır; geri bildirim ekrandaki bantta.
// #968 KK4 (kanvas r47 `Canta_v37_KimGetirecek`): "Kim getirecek?" alt sayfası (`KimGetirecekSayfasi`).
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AltPencere } from '@/components/ui/AltPencere';
import { Ikon } from '@/components/ui/Ikon';
import { AD_EN_COK, type CantaKisi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, cantaV37, renk, yazi } from '@/theme';

import { KisiYuzu, TuruncuDugme } from './CantaParcalari';

/**
 * Yüz satırı: her kişi 60 genişlikte, 48 pt yüz, altında 12/600 `#5B6178` ad ("Ben"); seçili: 3 pt beyaz + 2 pt Gece halka, ad
 * 12/800 Lacivert. `sonra`: sonda 2 pt kesik `#9AA1B2` daire, "Sonra" (seçim = boş).
 */
export function KisiSecici({
  kisiler,
  secili,
  onSec,
  sonra,
  kilitli,
}: {
  kisiler: CantaKisi[];
  secili: string | null;
  onSec: (id: string | null) => void;
  sonra?: string;
  /** #968 KK5: başkasının üstlendiği eşyada (getiren ya da yönetici değilsem) seçim değişmez; görünüm aynı. */
  kilitli?: boolean;
}) {
  const secenekler: { id: string | null; ad: string; kisi?: CantaKisi }[] = [
    ...kisiler.map((k) => ({ id: k.id, ad: k.ben ? t('canta.kim.ben') : k.ad, kisi: k })),
    ...(sonra ? [{ id: null, ad: sonra }] : []),
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.yuzler} accessibilityRole="radiogroup">
      {secenekler.map((o) => {
        const sec = o.id === secili;
        return (
          <Pressable
            key={o.id ?? 'sonra'}
            accessibilityRole="radio"
            accessibilityState={{ checked: sec, disabled: !!kilitli }}
            accessibilityLabel={o.ad}
            disabled={kilitli}
            onPress={() => onSec(o.id)}
            style={s.kisi}>
            <View style={s.yuzKutu}>
              {sec ? <View style={s.halka} /> : null}
              {o.kisi ? <KisiYuzu kisi={o.kisi} boyut={48} /> : <View style={s.sonra} />}
            </View>
            {/* Kanvas: 60 genişlikte ortalı, kesilmez ("Henüz kimse" iki satıra iner). */}
            <Text style={[s.kisiAd, sec && s.kisiAdSecili]} numberOfLines={2}>
              {o.ad}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Seçilen başka biriyse not: "{ad} kendi adını listede görür; isterse başkasına bırakabilir." Düzenlemede yalnız getiren
 * değişince (kanvas r40 `Canta_v21_Ver` 5: bugünkü getiren seçili gelir, not yok).
 */
function KisiNotu({ kisiler, secili, ilk }: { kisiler: CantaKisi[]; secili: string | null; ilk: string | null }) {
  const k = secili !== ilk ? kisiler.find((x) => x.id === secili && !x.ben) : undefined;
  return k ? <Text style={s.not}>{t('canta.kim.not', { ad: k.ad })}</Text> : null;
}

type OrtakProps = {
  acik: boolean;
  onKapat: () => void;
  /** Düzenlenen madde (adı ve getireni dolu gelir); yoksa yeni. Sayfa her açılışta `key` ile yeniden kurulur. */
  madde?: { ad: string; getiren_id: string | null } | null;
  kisiler: CantaKisi[];
  /** #968 KK5: getiren değiştirilemez (başkası üstlenmiş; ben getiren ya da yönetici değilim). */
  kisiKilitli?: boolean;
  mesgul: boolean;
  hata?: string | null;
  onKaydet: (k: { ad: string; getiren_id: string | null }) => void;
};

/** KK8: "Ortak listeye ekle" (`Canta_v20_KimGetirecek`): başlık 20/800, ad alanı 52 pt, "Kim getirecek?" 15/800, "Ekle". */
export function OrtakSayfasi({ acik, onKapat, madde, kisiler, kisiKilitli, mesgul, hata, onKaydet }: OrtakProps) {
  const [ad, setAd] = useState(madde?.ad ?? '');
  // Yeni maddede seçim "Sonra" (kimse atanmadan eklenir); düzenlemede bugünkü getiren.
  const [secili, setSecili] = useState<string | null>(madde?.getiren_id ?? null);
  const [odakta, setOdakta] = useState(!madde);
  const hazir = ad.trim().length > 0;
  const kaydet = () => {
    if (hazir) onKaydet({ ad: ad.trim(), getiren_id: secili });
  };
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('canta.esya.kapat')} kaydirilir klavye gorunus="durak" kilitli={mesgul} stil={s.icerik}>
      <Text accessibilityRole="header" style={s.baslik}>
        {madde ? t('canta.ortak.duzenle') : t('canta.ortak.ekle')}
      </Text>
      <TextInput
        accessibilityLabel={t('canta.esya.ad')}
        placeholder={t('canta.esya.ad')}
        placeholderTextColor={cantaV20.ikincil}
        value={ad}
        onChangeText={setAd}
        onFocus={() => setOdakta(true)}
        onBlur={() => setOdakta(false)}
        maxLength={AD_EN_COK}
        autoFocus={!madde}
        returnKeyType="done"
        style={[s.girdi, odakta ? s.girdiOdakta : null]}
        selectionColor={renk.ana}
      />
      <Text style={s.bolum}>{t('canta.kim.soru')}</Text>
      {/* KK8: yeni maddede "Sonra"; #817 KK5: düzenlemede "Henüz kimse". */}
      <KisiSecici kisiler={kisiler} secili={secili} onSec={setSecili} sonra={madde ? t('canta.kim.henuzKimse') : t('canta.kim.sonra')} kilitli={kisiKilitli} />
      <KisiNotu kisiler={kisiler} secili={secili} ilk={madde?.getiren_id ?? null} />
      {hata ? <Text style={s.hata}>{hata}</Text> : null}
      <View style={{ paddingTop: 18 }}>
        <TuruncuDugme metin={madde ? t('canta.esya.kaydet') : t('canta.ortak.ekleDugme')} onPress={kaydet} pasif={!hazir} mesgul={mesgul} />
      </View>
    </AltPencere>
  );
}

type VerProps = {
  acik: boolean;
  onKapat: () => void;
  maddeAdi: string;
  /** Verilecek üyeler (ben ve ortak maddede bugünkü getiren hariç); boşsa ekran sayfayı açmaz (#817 KK2). */
  kisiler: CantaKisi[];
  onVer: (kisiId: string) => void;
};

/**
 * #817 KK3 (kanvas r40 `Canta_v21_Ver` 3a): "Kime verilsin?" 20/800, altında madde adı 14 `#5B6178`; üyeler 56 pt satır (40 pt
 * yüz, ad 16/600, sağda 24 pt tek seçim dairesi; seçili 2 Gece kenar + 12 Gece nokta, değil 2 `#C3C8D4`), satır arası çizgi;
 * 18 altta "Ver" (seçim yokken pasif). Seçince sayfa kapanır; geri bildirim ekrandaki bantta (Geri al).
 */
export function BaskasinaVerSayfasi({ acik, onKapat, maddeAdi, kisiler, onVer }: VerProps) {
  const [secili, setSecili] = useState<string | null>(null);
  // Verilecek kimse yoksa (ekran zaten açmaz; ör. üye bu arada ayrıldı) boş çekmece çizilmez.
  if (kisiler.length === 0) return null;
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('canta.esya.kapat')} kaydirilir gorunus="durak" stil={s.icerik}>
      <Text accessibilityRole="header" style={s.baslik}>
        {t('canta.ver.kime')}
      </Text>
      <Text style={s.verAlt} numberOfLines={2}>
        {maddeAdi}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('canta.ver.kime')} style={s.uyeler}>
        {kisiler.map((k, i) => {
          const sec = k.id === secili;
          return (
            <Pressable
              key={k.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: sec }}
              accessibilityLabel={k.ad}
              onPress={() => setSecili(k.id)}
              style={[s.uye, i < kisiler.length - 1 && s.uyeCizgi]}>
              <KisiYuzu kisi={k} boyut={40} />
              <Text style={s.uyeAd} numberOfLines={1}>
                {k.ad}
              </Text>
              <View style={[s.secim, sec && s.secimSecili]}>{sec ? <View style={s.secimNokta} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ paddingTop: 18 }} testID="ver-cekmecesi-dugme">
        <TuruncuDugme metin={t('canta.ver.dugme')} onPress={() => secili && onVer(secili)} pasif={!secili} />
      </View>
    </AltPencere>
  );
}

type KimProps = {
  acik: boolean;
  onKapat: () => void;
  madde: { ad: string; getiren_id: string | null };
  /** Gezinin üyeleri (önce ben). */
  kisiler: CantaKisi[];
  /** Kişi başına üstlendiği ortak eşya sayısı. */
  sayilar: ReadonlyMap<string, number>;
  /** Seçilen kişi; `null` = "Kimse getirmesin (üstlenilmedi)". Bugünkü getiren seçilirse çağrılmaz, sayfa kapanır. */
  onSec: (kisiId: string | null) => void;
};

/**
 * #968 KK4 (kanvas r47 `Canta_v37_KimGetirecek`): başlık madde adı 20/800, altında "Kim getirecek?" 14 `#5B6178` (2/8); üyeler
 * (11 pt dikey, aralık 12, alt çizgi): 36 pt yüz, ad 16 (seçili 800, diğerleri 600), altında 13 `#5B6178` "3 eşya üstlendin" /
 * "1 eşya" / "Henüz yok"; seçilide sağda 18 pt Gece tik (çizgi 3). En altta (üst 12) 36 pt 2 pt kesik `#C3C8D4` daire ve
 * "Kimse getirmesin (üstlenilmedi)" 16/600 `#C53B3B`. Seçince hemen kapanır; geri bildirim ekrandaki bantta (Geri al).
 */
export function KimGetirecekSayfasi({ acik, onKapat, madde, kisiler, sayilar, onSec }: KimProps) {
  const sec = (id: string | null) => {
    if (id === madde.getiren_id) onKapat();
    else onSec(id);
  };
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('canta.esya.kapat')} kaydirilir gorunus="v11">
      <Text accessibilityRole="header" style={s.baslik} numberOfLines={2}>
        {madde.ad}
      </Text>
      <Text style={s.kimAlt}>{t('canta.kim.soru')}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('canta.kim.soru')}>
        {kisiler.map((k) => {
          const secili = k.id === madde.getiren_id;
          const n = sayilar.get(k.id) ?? 0;
          const ad = k.ben ? t('canta.ortak.sen') : k.ad;
          const alt = n === 0 ? t('canta.v37.henuzYok') : k.ben ? t('canta.v37.uyeSen', { n }) : t('canta.v37.uyeSayi', { n });
          return (
            <Pressable
              key={k.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: secili }}
              accessibilityLabel={t('canta.v37.uyeEtiketi', { ad, alt })}
              onPress={() => sec(k.id)}
              style={({ pressed }) => [s.kimUye, pressed && { opacity: 0.7 }]}>
              <KisiYuzu kisi={k} boyut={36} />
              <View style={s.kimMetin}>
                <Text style={[s.kimAd, secili && s.kimAdSecili]} numberOfLines={1}>
                  {ad}
                </Text>
                <Text style={s.kimSayi} numberOfLines={1}>
                  {alt}
                </Text>
              </View>
              {secili ? <Ikon ad="tik" boyut={18} renk={renk.ana} kalinlik={3} /> : null}
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: madde.getiren_id === null }}
          accessibilityLabel={t('canta.v37.kimse')}
          onPress={() => sec(null)}
          style={({ pressed }) => [s.kimse, pressed && { opacity: 0.7 }]}>
          <View style={s.kimseDaire} />
          <Text style={s.kimseMetin}>{t('canta.v37.kimse')}</Text>
        </Pressable>
      </View>
    </AltPencere>
  );
}

const s = StyleSheet.create({
  icerik: { paddingBottom: 34 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  verAlt: { paddingTop: 2, fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  uyeler: { marginTop: 12 },
  uye: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  uyeCizgi: { borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  uyeAd: { flex: 1, fontFamily: yazi.yari, fontSize: 16, color: renk.metin },
  secim: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: cantaV20.bosKenar, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  secimSecili: { borderColor: renk.ana },
  secimNokta: { width: 12, height: 12, borderRadius: 6, backgroundColor: renk.ana },
  girdi: {
    marginTop: 14,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: cantaV20.bosKenar,
    paddingHorizontal: 14,
    paddingVertical: 0,
    fontFamily: yazi.yari,
    fontSize: 17,
    color: renk.metin,
  },
  girdiOdakta: { borderWidth: 2, borderColor: renk.ana },
  bolum: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin, paddingTop: 18, paddingBottom: 12 },
  // Halka yüzün dışına taşar (kanvas: box-shadow 3 + 2); üstten ve yandan kırpılmasın diye 5 pt pay.
  yuzler: { gap: 6, paddingVertical: 5, paddingHorizontal: 5, marginHorizontal: -5 },
  kisi: { width: 60, alignItems: 'center', gap: 6 },
  yuzKutu: { width: 48, height: 48 },
  halka: { position: 'absolute', top: -5, left: -5, width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: renk.ana },
  sonra: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: cantaV20.kesik },
  kisiAd: { fontFamily: yazi.yari, fontSize: 12, color: cantaV20.ikincil, textAlign: 'center' },
  kisiAdSecili: { fontFamily: yazi.ekstra, color: renk.metin },
  not: { paddingTop: 12, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  hata: { fontFamily: yazi.yari, fontSize: 13, color: renk.uyari, paddingTop: 12 },
  kimAlt: { paddingTop: 2, paddingBottom: 8, fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  kimUye: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  kimMetin: { flex: 1 },
  kimAd: { fontFamily: yazi.yari, fontSize: 16, color: renk.metin },
  kimAdSecili: { fontFamily: yazi.ekstra },
  kimSayi: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  kimse: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, minHeight: 48 },
  kimseDaire: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: cantaV20.bosKenar },
  kimseMetin: { fontFamily: yazi.yari, fontSize: 16, color: cantaV37.ustlenilmedi },
});
