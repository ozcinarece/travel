// #800 Çanta v20 Parça 2 (UX önerileri kanvası `Canta_v20_KimGetirecek`): "Ortak listeye ekle" sayfası — ad ve "Kim getirecek?"
// (üye yüzleri, önce "Ben", sonunda kesik daire "Sonra"); seçilen başka biriyse altında "{ad} kendi adını listede görür; isterse
// başkasına bırakabilir." (KK8). Satıra dokununca aynı sayfa açılır: bırak ("Sonra") ya da devret.
// KK9 "Başkasına ver": aynı yüz satırı, yalnız diğer üyeler. Kanvasta olmayanlar (tasarım bekliyor): düzenleme başlığı
// "Ortak eşya", "Başkasına ver" sayfasının başlığı, alt satırı, "Ver" düğmesi ve kimse yokken metni.
// #806 KK+P2-6: ad alanı r38 `Canta_v20_Duzenle` kart 1 ve 4 gibi (yer tutucu "Eşyanın adı"; odaksız 1,5 `#C3C8D4`, odakta 2 Gece);
// kişi seçenekleri `radio` rolünde `checked`. KK+P2-3: "Başkasına ver" sayfası seçince kapanır; geri bildirim ekrandaki bantta.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AltPencere } from '@/components/ui/AltPencere';
import { AD_EN_COK, type CantaKisi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { KisiYuzu, TuruncuDugme } from './CantaParcalari';

/**
 * Yüz satırı: her kişi 60 genişlikte, 48 pt yüz, altında 12/600 `#5B6178` ad ("Ben"); seçili: 3 pt beyaz + 2 pt Gece halka, ad
 * 12/800 Lacivert. `sonra`: sonda 2 pt kesik `#9AA1B2` daire, "Sonra" (seçim = boş).
 */
export function KisiSecici({ kisiler, secili, onSec, sonra }: { kisiler: CantaKisi[]; secili: string | null; onSec: (id: string | null) => void; sonra?: boolean }) {
  const secenekler: { id: string | null; ad: string; kisi?: CantaKisi }[] = [
    ...kisiler.map((k) => ({ id: k.id, ad: k.ben ? t('canta.kim.ben') : k.ad, kisi: k })),
    ...(sonra ? [{ id: null, ad: t('canta.kim.sonra') }] : []),
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.yuzler} accessibilityRole="radiogroup">
      {secenekler.map((o) => {
        const sec = o.id === secili;
        return (
          <Pressable key={o.id ?? 'sonra'} accessibilityRole="radio" accessibilityState={{ checked: sec }} accessibilityLabel={o.ad} onPress={() => onSec(o.id)} style={s.kisi}>
            <View style={s.yuzKutu}>
              {sec ? <View style={s.halka} /> : null}
              {o.kisi ? <KisiYuzu kisi={o.kisi} boyut={48} /> : <View style={s.sonra} />}
            </View>
            <Text style={[s.kisiAd, sec && s.kisiAdSecili]} numberOfLines={1}>
              {o.ad}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Seçilen başka biriyse not: "{ad} kendi adını listede görür; isterse başkasına bırakabilir." */
function KisiNotu({ kisiler, secili }: { kisiler: CantaKisi[]; secili: string | null }) {
  const k = kisiler.find((x) => x.id === secili && !x.ben);
  return k ? <Text style={s.not}>{t('canta.kim.not', { ad: k.ad })}</Text> : null;
}

type OrtakProps = {
  acik: boolean;
  onKapat: () => void;
  /** Düzenlenen madde (adı ve getireni dolu gelir); yoksa yeni. Sayfa her açılışta `key` ile yeniden kurulur. */
  madde?: { ad: string; getiren_id: string | null } | null;
  kisiler: CantaKisi[];
  mesgul: boolean;
  hata?: string | null;
  onKaydet: (k: { ad: string; getiren_id: string | null }) => void;
};

/** KK8: "Ortak listeye ekle" (`Canta_v20_KimGetirecek`): başlık 20/800, ad alanı 52 pt, "Kim getirecek?" 15/800, "Ekle". */
export function OrtakSayfasi({ acik, onKapat, madde, kisiler, mesgul, hata, onKaydet }: OrtakProps) {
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
      <KisiSecici kisiler={kisiler} secili={secili} onSec={setSecili} sonra />
      <KisiNotu kisiler={kisiler} secili={secili} />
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
  /** Diğer üyeler (ben hariç). */
  kisiler: CantaKisi[];
  mesgul: boolean;
  hata?: string | null;
  onVer: (kisiId: string) => void;
};

/** KK9 "Başkasına ver": kişi seçilir, madde ortak listeye o kişi adına geçer. */
export function BaskasinaVerSayfasi({ acik, onKapat, maddeAdi, kisiler, mesgul, hata, onVer }: VerProps) {
  const [secili, setSecili] = useState<string | null>(null);
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('canta.esya.kapat')} gorunus="durak" kilitli={mesgul} stil={s.icerik}>
      <Text accessibilityRole="header" style={s.baslik}>
        {t('canta.ver.baslik')}
      </Text>
      <Text style={s.alt} numberOfLines={2}>
        {maddeAdi}
      </Text>
      {kisiler.length === 0 ? (
        <Text style={[s.not, { paddingTop: 18 }]}>{t('canta.ver.kimseYok')}</Text>
      ) : (
        <>
          <Text style={s.bolum}>{t('canta.kim.soru')}</Text>
          <KisiSecici kisiler={kisiler} secili={secili} onSec={setSecili} />
          <KisiNotu kisiler={kisiler} secili={secili} />
          {hata ? <Text style={s.hata}>{hata}</Text> : null}
          <View style={{ paddingTop: 18 }}>
            <TuruncuDugme metin={t('canta.ver.dugme')} onPress={() => secili && onVer(secili)} pasif={!secili} mesgul={mesgul} />
          </View>
        </>
      )}
    </AltPencere>
  );
}

const s = StyleSheet.create({
  icerik: { paddingBottom: 34 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  alt: { paddingTop: 4, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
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
});
