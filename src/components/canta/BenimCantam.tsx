// #800 KK6 · #869 KK8 (UX önerileri kanvası r39 `Canta_v28_Benim`, not `nProf28`): Benim çantam — başlık ve sekmeler ekrandan
// (`ust`: gezi adı, "N / M hazır" ve ince çubuk; "Benim çantam (N) · Ortak liste (N)"). En üstte "Üstlendiğin ortak eşyalar"
// (#800 KK9; işaret ortak listedekiyle aynı), sonra ince gri kategori bantları "KATEGORİ x/y" ve sık satırlar: kare onay kutusu
// (işaretli madde üstü çizili), sağda "↗ Ortak" (tek dokunuş → ortak listeye, getiren = ben; Geri al ekranın bandında). Kaydırınca
// "Ver" ve "Bu geziden çıkar"; uzun basınca "Başkasına ver" (#817 KK2; gezide başka üye yoksa yok). Altta solda "Profil listenden
// otomatik doldu" (yalnız ilk açılışta), sağda "+ Eşya ekle" (→ Hızlı ekle). Boşken (#806 KK+T3) ortada "Çantan boş", açıklama ve
// çerçeveli "Listemden doldur". Hata ve Geri al alttaki koyu bantta (`bant`).
// #932 (kanvas r46 `Canta_v36_GeziArti`, #900 v29 renkleri): kategori bantları kategori renginde (ikon + BÜYÜK HARF ad + x/y);
// `ekleme` verilince bandın sağında artı ve bandın altında satır içi kutu (KK11; "Hangi gezilerde?" yok). Eklenen satır 1,5 sn açık
// yeşil + "Eklendi" (KK8). Liste, açık kutu klavyenin ya da alttaki alanın üstünde kalacak şekilde kayar (KK6).
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { geciciMi, grupSecimi, kategoriGruplari, vurguAnahtari, yenilerOnde, type CantaMaddesi, type OzelKategori } from '@/features/canta/canta';
import { t } from '@/i18n';
import { klavyeyiKapatanAlan } from '@/lib/klavye';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, cantaStil, CerceveliDugme, KareOnay, KategoriBandi, KucukTuruncuDugme, useBantBoslugu } from './CantaParcalari';
import { EklendiYazisi, RenkliKategoriBandi, SatirIciKutu, useKlavyeOrtusmesi, useKutuKaydirma, vurguZemini, type useKategoriyeEkle } from './KategoriyeEkle';

type Props = {
  maddeler: CantaMaddesi[];
  /** #800 KK9: getireni ben olan ortak maddeler ("Üstlendiğin ortak eşyalar"). */
  ustlendiklerim?: CantaMaddesi[];
  ozelKategoriler: OzelKategori[];
  /** Başlık ve sekmeler (ekran verir). */
  ust: ReactNode;
  /** Alttaki koyu bant (hata ya da Geri al; `CantaBandi`). */
  bant?: ReactNode;
  /** #869 KK8: "Profil listenden otomatik doldu" (yalnız ilk açılışta). */
  otomatikDoldu?: boolean;
  /** Boş haldeki "Listemden doldur". */
  onDoldur: () => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onCikar: (m: CantaMaddesi) => void;
  /** #869 KK8 "↗ Ortak": madde ortak listeye geçer, getiren = ben. */
  onOrtaga: (m: CantaMaddesi) => void;
  /** KK9 · #817 KK2: kaydırınca "Ver" ve uzun bas → "Başkasına ver"; gezide başka üye yoksa verilmez. */
  onVer?: (m: CantaMaddesi) => void;
  onEsyaEkle: () => void;
  /** #932 KK11: bant artısı ve satır içi kutu (durum ekranda, `useKategoriyeEkle`). */
  ekleme?: ReturnType<typeof useKategoriyeEkle>;
};

// #959 KK1: "Üstlendiğin ortak eşyalar" grubunun kaydırma anahtarı (kategori anahtarlarıyla çakışmaz).
const USTLENILEN = '#ustlenilen';
const ustlenilenSatiri = (anahtar: string) => `${USTLENILEN}|${anahtar}`;

const sayi = (ogeler: CantaMaddesi[]) => t('canta.benim.grupSayi', { n: ogeler.filter((m) => m.cantada).length, m: ogeler.length });

export function BenimCantam({ maddeler, ustlendiklerim = [], ozelKategoriler, ust, bant, otomatikDoldu, onDoldur, onIsaretle, onCikar, onOrtaga, onVer, onEsyaEkle, ekleme }: Props) {
  const bos = maddeler.length + ustlendiklerim.length === 0;
  const gruplar = kategoriGruplari(maddeler, ozelKategoriler);
  // #822 KK3: bant görünürken son satır bandın altında kalmasın.
  const { altBosluk, olcum } = useBantBoslugu(bant);
  // #932 KK6: klavye açıkken liste klavyenin örttüğü kadar uzar; açık kutu klavyenin (Android'de küçülen pencerede alttaki alanın)
  // üstünde kalır.
  const kok = useRef<View>(null);
  const { ortusme: klavye, yerlesti } = useKlavyeOrtusmesi(kok);
  const { kaydirma, kaydirmaOlaylari, grupYerlesti, kutuYerlesti, satirYerlesti, satiraKaydir } = useKutuKaydirma(ekleme?.acik?.anahtar ?? null, klavye > 0 ? klavye : altBosluk);
  const listeAlti = klavye > 0 ? Math.max(altBosluk, klavye + 8) : altBosluk;
  // KK10: "zaten var" satırı görünür alana kayar; kutunun altında kısa uyarı (satır görünse de). #959 KK1: satır
  // "Üstlendiğin ortak eşyalar"daysa o satır vurgulanır ve (klavye kapalıysa) oraya kayılır; metni ekran verir (`varMetni`).
  // Ad kategori bandında da varsa yalnız oradaki satır vurgulanır ve oraya kayılır.
  const cizilenler = new Set(gruplar.flatMap((g) => g.ogeler.map(vurguAnahtari)));
  const ustlenilenler = new Set(ustlendiklerim.map(vurguAnahtari));
  const varUyari = ekleme?.uyari ?? null;
  useEffect(() => {
    if (!varUyari) return;
    if (cizilenler.has(varUyari.anahtar)) satiraKaydir(varUyari.anahtar);
    // #978 KK4: klavye açıkken kayılmaz (odaktaki kutu ve altındaki metin ekrandan çıkardı); vurgu ve metin yeter. Android'de
    // (adjustResize) ve web'de örtüşme klavye açıkken de 0 olabilir: kutu odaktaysa da klavye açık sayılır.
    // #986: `isFocused()`, Ekle'den sonra odağın kutuda kaldığına güvenir (Ekle kutuyu kapatmaz, odağı bırakmaz).
    else if (ustlenilenler.has(varUyari.anahtar) && klavye === 0 && !ekleme?.kutu.current?.isFocused()) satiraKaydir(ustlenilenSatiri(varUyari.anahtar));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız yeni "zaten var" olayında
  }, [varUyari]);
  const uyari = varUyari?.metin ?? null;
  const onay = (m: CantaMaddesi) => (
    <Pressable
      accessibilityRole="checkbox"
      // #869: "↗ Ortak" ile geçmekte olan geçici satır yazılana kadar işaretlenmez.
      {...(geciciMi(m) ? { disabled: true, accessibilityState: { checked: m.cantada, disabled: true } } : { accessibilityState: { checked: m.cantada } })}
      accessibilityLabel={m.ad}
      accessibilityHint={onVer ? t('canta.benim.satirIpucu') : undefined}
      onPress={() => onIsaretle(m)}
      onLongPress={onVer ? () => onVer(m) : undefined}
      // Ekran okuyucuda uzun basma yerine "Başkasına ver" eylemi.
      accessibilityActions={onVer && !geciciMi(m) ? [{ name: 'longpress', label: t('canta.ver.baslik') }] : undefined}
      onAccessibilityAction={(e) => {
        if (onVer && !geciciMi(m) && e.nativeEvent.actionName === 'longpress') onVer(m);
      }}
      style={s.onay}>
      <KareOnay isaretli={m.cantada} v37 />
      <Text style={[s.ad, m.cantada && s.adCantada]} numberOfLines={1}>
        {m.ad}
      </Text>
    </Pressable>
  );
  return (
    <View ref={kok} onLayout={yerlesti} style={cantaStil.ekran} {...(ekleme ? klavyeyiKapatanAlan : {})}>
      {ust}

      <ScrollView
        ref={kaydirma}
        {...kaydirmaOlaylari}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: listeAlti }}
        showsVerticalScrollIndicator={false}
        testID="benim-cantam-liste">
        {bos ? (
          <View style={s.bos}>
            <Text accessibilityRole="header" style={s.bosBaslik}>
              {t('canta.benim.bosBaslik')}
            </Text>
            <Text style={s.bosMetin}>{t('canta.benim.bosMetin')}</Text>
            <CerceveliDugme metin={t('canta.benim.listedenDoldur')} onPress={onDoldur} />
          </View>
        ) : null}

        {ustlendiklerim.length > 0 ? (
          <View testID="grup-ustlenilen" onLayout={grupYerlesti(USTLENILEN)}>
            <KategoriBandi baslik={t('canta.benim.ustlendiklerin')} sayi={sayi(ustlendiklerim)} />
            {/* Ortak madde buradan silinmez ve yeniden ortağa geçmez (ortak listeden yönetilir); kaydırma yok. */}
            {ustlendiklerim.map((m) => (
              <View
                key={m.id}
                testID={`ustlenilen-${m.id}`}
                onLayout={satirYerlesti(USTLENILEN, ustlenilenSatiri(vurguAnahtari(m)))}
                style={[s.satir, vurguZemini(cizilenler.has(vurguAnahtari(m)) ? undefined : ekleme?.vurgular[vurguAnahtari(m)])]}>
                {onay(m)}
              </View>
            ))}
          </View>
        ) : null}

        {gruplar.map((g) => {
          const k = grupSecimi(g.anahtar);
          const acik = ekleme?.acik?.anahtar === g.anahtar ? ekleme.acik : null;
          return (
            <View key={g.anahtar} onLayout={grupYerlesti(g.anahtar)}>
              <RenkliKategoriBandi
                k={k}
                baslik={g.baslik}
                sayi={sayi(g.ogeler)}
                etiket={t('canta.v36.bantEtiketiGezi', { kategori: g.baslik, n: g.ogeler.filter((m) => m.cantada).length, m: g.ogeler.length })}
                onArti={ekleme ? () => ekleme.ac(k) : undefined}
              />
              {ekleme && acik ? (
                <SatirIciKutu
                  key={acik.n}
                  k={k}
                  baslik={g.baslik}
                  kutu={ekleme.kutu}
                  ad={ekleme.ad}
                  onAd={ekleme.adYaz}
                  onEkle={ekleme.gonder}
                  onFocus={() => ekleme.odakGeldi(acik.n)}
                  onBlur={() => ekleme.odakGitti(acik.n)}
                  mesgul={ekleme.mesgul}
                  onLayout={kutuYerlesti}
                  uyari={uyari}
                />
              ) : null}
              {yenilerOnde(g.ogeler, ekleme?.yeniler ?? []).map((m) => {
                const vurgu = ekleme?.vurgular[vurguAnahtari(m)];
                return (
                  <View key={m.id} onLayout={satirYerlesti(g.anahtar, vurguAnahtari(m))}>
                    <KaydirilirSatir
                      etiket={m.ad}
                      metin={t('canta.benim.cikar')}
                      genislik={104}
                      kose={0}
                      onCikar={() => onCikar(m)}
                      ek={onVer ? { metin: t('canta.ver.dugme'), zemin: renk.ana, genislik: 92, onPress: () => onVer(m) } : undefined}>
                      <View style={[s.satir, vurguZemini(vurgu)]}>
                        {onay(m)}
                        {vurgu === 'eklendi' ? <EklendiYazisi /> : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('canta.v28.ortagaEtiket', { ad: m.ad })}
                          onPress={() => onOrtaga(m)}
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                          style={({ pressed }) => [s.ortak, pressed && { opacity: 0.6 }]}>
                          <Text style={s.ortakMetin}>{t('canta.v28.ortaga')}</Text>
                        </Pressable>
                      </View>
                    </KaydirilirSatir>
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      <AltAlan bant={bant} olcum={olcum}>
        <View style={s.alt}>
          <Text style={s.altNot} numberOfLines={1}>
            {otomatikDoldu ? t('canta.v28.otomatikDoldu') : ''}
          </Text>
          <KucukTuruncuDugme metin={t('canta.esyaEkle')} onPress={onEsyaEkle} />
        </View>
      </AltAlan>
    </View>
  );
}

const s = StyleSheet.create({
  // Kanvas: sık satır ≈ 38 pt; kare kutu 20, aralık 12, ad 15; altta 1 pt `#E4E7EE`.
  satir: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  onay: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  ortak: { height: 28, justifyContent: 'center', flexShrink: 0 },
  // Kanvas `Canta_v36_GeziArti`: "↗ Ortak" 13/700 Lacivert.
  ortakMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.ana },
  alt: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  altNot: { flex: 1, fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  // Kanvas: üst 120, yan 32, ortalı, aralık 8; başlık 20/800, açıklama 15 `#5B6178` (satır 1,4).
  bos: { paddingTop: 120, paddingHorizontal: 32, alignItems: 'center', gap: 8 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin, textAlign: 'center' },
  bosMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: cantaV20.ikincil, textAlign: 'center' },
});
