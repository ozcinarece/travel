// #800 KK4 (UX önerileri kanvası `Canta_v20_EsyaEkle`): "Eşya ekle" sayfası — ad, Kategori (tek seçim; "+ Yeni" kategori adı ister),
// "Hangi gezilerde?" (çoklu; hiçbiri seçilmezse her gezi), Kaydet. KK3: satıra dokununca aynı sayfa düzenlemek için açılır, "Sil" ile.
// KK6: gezide (`canta`) aynı sayfa gezi maddesi ekler; "Eşya listeme de kaydet" açıksa eşya profildeki listeye de yazılır.
// #806 (kanvas r38 `Canta_v20_Duzenle`): "Eşyayı düzenle" başlığı, "Sil" Kaydet'in altında (KK+T5); "+ Yeni" yerinde yazı alanına
// döner (KK+T6); ad alanı odaksız 1,5 `#C3C8D4`, odakta 2 Gece, yer tutucu "Eşyanın adı"; gezide "Eşya listeme de kaydet" anahtarı
// varsayılan açık, açıkken "Hangi gezilerde?" gezinin türleri seçili ve önde (KK+T7); "Kaydedilemedi." Kaydet'in 12 pt üstünde (KK+T4).
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { AltPencere } from '@/components/ui/AltPencere';
import { AD_EN_COK, ETIKETLER, hapSirasi, KATEGORI_AD_EN_COK, SECICI_KATEGORILERI, etiketAdi, type Esya, type KategoriSecimi, type OzelKategori } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { Hap, TuruncuDugme, YeniHapi } from './CantaParcalari';

export type EsyaKaydi = { ad: string; etiketler: string[]; listemeKaydet: boolean } & KategoriSecimi;

type Props = {
  acik: boolean;
  onKapat: () => void;
  /** Düzenlenen eşya (yoksa yeni). Sayfa her açılışta `key` ile yeniden kurulur. */
  esya?: Esya | null;
  ozelKategoriler: OzelKategori[];
  /** `canta`: gezi maddesi ekler; "Eşya listeme de kaydet" anahtarı görünür, etiketler yalnız o açıkken sorulur. */
  mod: 'liste' | 'canta';
  /** `canta`: gezinin türleri ("Hangi gezilerde?"de seçili ve önde gelir). */
  geziTurleri?: string[];
  mesgul: boolean;
  hata?: string | null;
  onKaydet: (k: EsyaKaydi) => void;
  onSil?: () => void;
  onKategoriEkle: (ad: string) => Promise<OzelKategori>;
};

export function EsyaSayfasi({ acik, onKapat, esya, ozelKategoriler, mod, geziTurleri, mesgul, hata, onKaydet, onSil, onKategoriEkle }: Props) {
  const ilkEtiketler = esya?.etiketler ?? (mod === 'canta' ? (geziTurleri ?? []) : []);
  const [ad, setAd] = useState(esya?.ad ?? '');
  const [adOdakta, setAdOdakta] = useState(!esya);
  const [secim, setSecim] = useState<KategoriSecimi | null>(esya ? (esya.kategori ? { kategori: esya.kategori, kategori_id: null } : { kategori: null, kategori_id: esya.kategori_id ?? '' }) : null);
  const [etiketler, setEtiketler] = useState<string[]>(ilkEtiketler);
  const [listemeKaydet, setListemeKaydet] = useState(mod === 'canta');
  const [yeniAcik, setYeniAcik] = useState(false);
  const [yeniAd, setYeniAd] = useState('');
  const [kategoriHatasi, setKategoriHatasi] = useState(false);
  // Gezi hapları: açılıştaki seçililer önde (kanvas: Deniz tatili, Kamp ✓, sonra Şehir …); dokunuşta yer değiştirmez.
  const [etiketSirasi] = useState(() => hapSirasi(ilkEtiketler));
  const etiketSor = mod === 'liste' || listemeKaydet;
  const hazir = ad.trim().length > 0 && !!secim;

  const etiketDegistir = (e: string) => setEtiketler((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]));
  const yeniKategori = async () => {
    const temiz = yeniAd.trim();
    if (!temiz) {
      setYeniAcik(false);
      return;
    }
    try {
      const k = await onKategoriEkle(temiz);
      setSecim({ kategori: null, kategori_id: k.id });
      setKategoriHatasi(false);
      setYeniAd('');
      setYeniAcik(false);
    } catch {
      setKategoriHatasi(true);
    }
  };
  const kaydet = () => {
    if (!hazir || !secim) return;
    onKaydet({ ad: ad.trim(), ...secim, etiketler: etiketSor ? ETIKETLER.filter((e) => etiketler.includes(e)) : [], listemeKaydet: mod === 'canta' && listemeKaydet });
  };

  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('canta.esya.kapat')} kaydirilir klavye gorunus="durak" kilitli={mesgul} stil={s.icerik}>
      <Text accessibilityRole="header" style={s.baslik}>
        {esya ? t('canta.esya.baslikDuzenle') : t('canta.esya.baslikEkle')}
      </Text>
      <TextInput
        accessibilityLabel={t('canta.esya.ad')}
        placeholder={t('canta.esya.ad')}
        placeholderTextColor={cantaV20.ikincil}
        value={ad}
        onChangeText={setAd}
        onFocus={() => setAdOdakta(true)}
        onBlur={() => setAdOdakta(false)}
        maxLength={AD_EN_COK}
        autoFocus={!esya}
        returnKeyType="done"
        style={[s.girdi, adOdakta ? s.girdiOdakta : null]}
        selectionColor={renk.ana}
      />

      <Text style={s.bolum}>{t('canta.esya.kategori')}</Text>
      <View style={s.haplar} accessibilityRole="radiogroup">
        {/* #869: "Diğer" en sonda (tahminle eklenen eşya düzenlenince seçili görünür). */}
        {SECICI_KATEGORILERI.map((k) => (
          <Hap key={k} rol="radio" metin={t(`canta.kategoriler.${k}`)} secili={secim?.kategori === k} onPress={() => setSecim({ kategori: k, kategori_id: null })} />
        ))}
        {ozelKategoriler.map((k) => (
          <Hap key={k.id} rol="radio" metin={k.ad} secili={secim?.kategori_id === k.id} onPress={() => setSecim({ kategori: null, kategori_id: k.id })} />
        ))}
        {yeniAcik ? (
          <TextInput
            accessibilityLabel={t('canta.esya.yeniKategoriAd')}
            placeholder={t('canta.esya.yeniKategoriAd')}
            placeholderTextColor={cantaV20.ikincil}
            value={yeniAd}
            onChangeText={setYeniAd}
            maxLength={KATEGORI_AD_EN_COK}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={yeniKategori}
            onBlur={() => {
              if (!yeniAd.trim()) setYeniAcik(false);
            }}
            style={s.yeniGirdi}
            selectionColor={renk.ana}
          />
        ) : (
          <YeniHapi metin={t('canta.esya.yeniKategori')} onPress={() => setYeniAcik(true)} />
        )}
      </View>
      {kategoriHatasi ? (
        <Text accessibilityRole="alert" style={s.hata}>
          {t('canta.esya.kategoriEklenemedi')}
        </Text>
      ) : null}

      {mod === 'canta' ? (
        <View style={s.anahtarSatiri}>
          <View style={s.anahtarMetinler}>
            <Text style={s.anahtarMetin}>{t('canta.esya.listemeKaydet')}</Text>
            <Text style={s.anahtarAlt}>{t('canta.esya.listemeKaydetAlt')}</Text>
          </View>
          <Switch
            value={listemeKaydet}
            onValueChange={setListemeKaydet}
            trackColor={{ true: renk.ana, false: cantaV20.cizgi }}
            thumbColor={renk.zemin}
            accessibilityLabel={t('canta.esya.listemeKaydet')}
          />
        </View>
      ) : null}

      {etiketSor ? (
        <>
          <Text style={[s.bolum, s.bolumNotlu]}>{t('canta.esya.hangiGeziler')}</Text>
          <Text style={s.not}>{t('canta.esya.hangiGezilerNot')}</Text>
          <View style={s.haplar}>
            {etiketSirasi.map((e) => (
              <Hap key={e} rol="checkbox" tikli metin={etiketAdi(e)} secili={etiketler.includes(e)} onPress={() => etiketDegistir(e)} />
            ))}
          </View>
        </>
      ) : null}

      {hata ? (
        <Text accessibilityRole="alert" style={[s.hata, { paddingTop: 12 }]}>
          {hata}
        </Text>
      ) : null}
      <View style={{ paddingTop: hata ? 12 : 20 }}>
        <TuruncuDugme metin={t('canta.esya.kaydet')} onPress={kaydet} pasif={!hazir} mesgul={mesgul} />
      </View>
      {onSil ? (
        <Pressable accessibilityRole="button" onPress={onSil} disabled={mesgul} style={s.sil}>
          <Text style={s.silMetin}>{t('canta.esya.sil')}</Text>
        </Pressable>
      ) : null}
    </AltPencere>
  );
}

const s = StyleSheet.create({
  icerik: { paddingBottom: 34 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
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
  bolum: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin, paddingTop: 18, paddingBottom: 8 },
  bolumNotlu: { paddingBottom: 2 },
  not: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil, paddingBottom: 8 },
  haplar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // #806 KK+T6: 34 pt, en az 170, 2 pt Gece kenar.
  yeniGirdi: {
    height: 34,
    minWidth: 170,
    paddingHorizontal: 14,
    paddingVertical: 0,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: renk.ana,
    fontFamily: yazi.kalin,
    fontSize: 14,
    color: renk.metin,
  },
  // Kanvas: üst 18 + çizgi + 14, aralık 12, en az 44; başlık 15/800, alt satır 13 `#5B6178`.
  anahtarSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: cantaV20.cizgi, minHeight: 44 },
  anahtarMetinler: { flex: 1, gap: 2 },
  anahtarMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  anahtarAlt: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  hata: { fontFamily: yazi.yari, fontSize: 13, color: renk.uyari, paddingTop: 8 },
  sil: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, marginTop: 6 },
  silMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.uyari },
});
