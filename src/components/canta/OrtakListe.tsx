// #968 Çanta v37 (UX önerileri kanvası r47 `Canta_v37_Ortak`, not `nHarita37` ORTAK LİSTE): ortak liste Benim çantam düzeninde.
// - Üstte tek satır özet "7 eşyadan 2'si üstlenilmedi" (13 `#5B6178`) ve sağda "Sadece benimkiler" süzgeci (13/700 Gece); iç
//   boşluk 10/16 (KK2).
// - v29 renkli kategori bantları (ikon + BÜYÜK HARF ad + sayı), bantta artı ve bandın altında #932 satır içi kutu: ortak listeye,
//   o kategoriye, üstlenilmemiş ekler (KK1).
// - Kompakt satır: 8/16 iç boşluk, kare onay kutusu (20) + ad 15; çantadaysa ad üstü çizili `#5B6178`. "Çantada"yı yalnız getiren
//   koyar: onay kutusu yalnız kendi satırımda çalışır (veritabanı kuralı); diğer satırlarda dokununca "Ortak eşya" açılır.
// - Satır sağı (KK3): üstlenen kişinin hapı (28 pt, köşe 14, `#F6F7FA`; 22 pt yüz + ad 13/700) ya da küçük kırmızı "Üstlenilmedi"
//   (22 pt, yatay 8, köşe 11, `#FDE8E8` zemin, `#C53B3B` 12/700) + "Ben getiririm" (28 pt, yatay 10, 1,5 Gece çerçeve, 12/800).
// - Benim üstlendiğim satırda hap "Sen ⌄" (`#EEF3FF` zemin, Gece yazı, 12 pt chevron): dokununca "Kim getirecek?" (KK4). Gezi
//   yöneticisi başkasının hapına da dokunup değiştirebilir; değiştirebildiği her hapta ⌄ var. Diğerleri başkasının hapına dokununca
//   sayfa açılmaz, alttaki bantta 5 sn "{kişi} getiriyor · yalnız {kişi} ya da gezi yöneticisi değiştirebilir" (KK5).
// - Özet sıfırda "Hepsi üstlenildi". "Sadece benimkiler" açıkken süzgeç "Tümünü göster", özet "Senin getirdiğin {n} eşya"; boşsa
//   bant yok, özet "Üstlendiğin ortak eşya yok" (Ürün kararı, #992).
// - Listenin altında Benim çantam'daki gibi küçük turuncu "+ Ortak listeye ekle" (Hızlı ekle'yi açar).
// Kaydırınca ikonsuz kırmızı "Sil" (#817 KK6; #1025 KK1: yalnız silme yetkim varsa). Hata ve Geri al alttaki koyu bantta (`bant`). Boşken #817 KK1 boş hali.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { Ikon } from '@/components/ui/Ikon';
import {
  geciciMi,
  getireniDegistirebilir,
  grupSecimi,
  ortakGruplari,
  ortakOzeti,
  getirenAyrildi,
  ortakSilinebilir,
  sadeceBenimkiler,
  vurguAnahtari,
  yenilerOnde,
  type CantaKisi,
  type CantaMaddesi,
} from '@/features/canta/canta';
import { t } from '@/i18n';
import { iyelikEkli } from '@/lib/ek';
import { klavyeyiKapatanAlan } from '@/lib/klavye';
import { cantaV20, cantaV37, renk, yazi } from '@/theme';

import { AlansizBant, AltAlan, cantaStil, KareOnay, KisiYuzu, KucukTuruncuDugme, TuruncuDugme, useBantBoslugu } from './CantaParcalari';
import { EklendiYazisi, RenkliKategoriBandi, SatirIciKutu, useKlavyeOrtusmesi, useKutuKaydirma, vurguZemini, type useKategoriyeEkle, type Vurgu } from './KategoriyeEkle';

type Props = {
  ortak: CantaMaddesi[];
  kisiler: CantaKisi[];
  benId: string | undefined;
  /** #968 KK5: gezi yöneticisi (sahip) başkasının üstlendiğini de değiştirir. */
  yonetici?: boolean;
  /** Başlık ve seçici (ekran verir). */
  ust: ReactNode;
  /** Alttaki koyu bant (hata ya da Geri al; `CantaBandi`). */
  bant?: ReactNode;
  onUstlen: (m: CantaMaddesi) => void;
  /** #1053 KK5: az önce boşaltılan eşya; satırındaki "Ben getiririm" kısa süre dokunuşa kapalı. */
  ustlenKapali?: string | null;
  onIsaretle: (m: CantaMaddesi) => void;
  /** "Ortak eşya" (ad ve getiren) sayfası. */
  onAc: (m: CantaMaddesi) => void;
  /** #968 KK4: "Kim getirecek?" sayfası (benim satırımda "Sen ⌄"; yöneticide her üstlenilmiş satırda). */
  onKimGetirecek: (m: CantaMaddesi) => void;
  /** #968 KK5: değiştiremediğim (başkasının) hapa dokununca kimin getirdiği alttaki bantta söylenir. */
  onKimGetiriyor: (m: CantaMaddesi) => void;
  onSil: (m: CantaMaddesi) => void;
  onEkle: () => void;
  /** #968 KK1: bant artısı ve satır içi kutu (durum ekranda, `useKategoriyeEkle`). */
  ekleme?: ReturnType<typeof useKategoriyeEkle>;
};

export function OrtakListe({ ortak, kisiler, benId, yonetici = false, ust, bant, onUstlen, ustlenKapali = null, onIsaretle, onAc, onKimGetirecek, onKimGetiriyor, onSil, onEkle, ekleme }: Props) {
  const ozet = ortakOzeti(ortak);
  const [benimkiler, setBenimkiler] = useState(false);
  const gorunen = sadeceBenimkiler(ortak, benId, benimkiler);
  const gruplar = ortakGruplari(gorunen);
  // Ürün kararı (#992 madde 1 · 4): süzgeç açıkken özet benim eşyalarımı sayar (boşsa bant yok, ayrı metin); sıfırda "Hepsi
  // üstlenildi".
  const ozetMetni = benimkiler
    ? gorunen.length > 0
      ? t('canta.v37.benimOzet', { n: gorunen.length })
      : t('canta.v37.benimBos')
    : ozet.ustlenilmedi === 0
      ? t('canta.v37.hepsiUstlenildi')
      : t('canta.v37.ozet', { m: ozet.toplam, n: iyelikEkli(ozet.ustlenilmedi) });
  const suzgecMetni = benimkiler ? t('canta.v37.tumunuGoster') : t('canta.v37.sadeceBenimkiler');
  const kisi = (id: string | null) => kisiler.find((k) => k.id === id);
  // #822 KK3: bant görünürken son satır bandın altında kalmasın.
  const { altBosluk, olcum } = useBantBoslugu(bant);
  // #932 KK6 (Benim çantam ile aynı): açık kutu klavyenin ya da alttaki alanın üstünde kalır.
  const kok = useRef<View>(null);
  const { ortusme: klavye, yerlesti } = useKlavyeOrtusmesi(kok);
  const { kaydirma, kaydirmaOlaylari, grupYerlesti, kutuYerlesti, satirYerlesti, satiraKaydir } = useKutuKaydirma(ekleme?.acik?.anahtar ?? null, klavye > 0 ? klavye : altBosluk);
  const listeAlti = klavye > 0 ? Math.max(altBosluk, klavye + 8) : altBosluk;
  const varUyari = ekleme?.uyari ?? null;
  useEffect(() => {
    if (varUyari) satiraKaydir(varUyari.anahtar);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız yeni "zaten var" olayında
  }, [varUyari]);

  if (ortak.length === 0) {
    // #817 KK1 (kanvas r40 `Canta_v21_Ortak` 1): alt alan yok; ortada tek satır ve turuncu düğme.
    return (
      <View style={s.ekran}>
        {ust}
        <ScrollView contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false}>
          <View style={s.bos}>
            <Text style={s.bosMetin}>{t('canta.ortak.bosMetin')}</Text>
            <View style={s.bosDugme}>
              <TuruncuDugme metin={t('canta.ortak.bosEkle')} arti yatay={24} onPress={onEkle} />
            </View>
          </View>
        </ScrollView>
        {bant ? <AlansizBant bant={bant} /> : null}
      </View>
    );
  }
  return (
    <View ref={kok} onLayout={yerlesti} style={cantaStil.ekran} {...(ekleme ? klavyeyiKapatanAlan : {})}>
      {ust}
      <ScrollView
        ref={kaydirma}
        {...kaydirmaOlaylari}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: listeAlti }}
        showsVerticalScrollIndicator={false}
        testID="ortak-liste">
        {/* KK2: "7 eşyadan 2'si üstlenilmedi" · "Sadece benimkiler" (açıkken "Senin getirdiğin 2 eşya" · "Tümünü göster"). */}
        <View style={s.ozet}>
          <Text style={s.ozetMetin} numberOfLines={1}>
            {ozetMetni}
          </Text>
          <Pressable
            // Görünen metin durumla değişir ("Tümünü göster"); ekran okuyucu da aynı metni düğme olarak okur.
            accessibilityRole="button"
            accessibilityLabel={suzgecMetni}
            onPress={() => {
              // Süzgeç açılırken açık satır içi kutu kapanır (eklenen satır süzgeçte görünmez).
              if (!benimkiler) ekleme?.kapat();
              setBenimkiler((x) => !x);
            }}
            // Dokunma alanı ≥ 44 (satır ≈ 17 + 14 + 14).
            hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
            testID="sadece-benimkiler">
            <Text style={s.suzgec}>{suzgecMetni}</Text>
          </Pressable>
        </View>

        {gruplar.map((g) => {
          const k = grupSecimi(g.anahtar);
          const acik = ekleme?.acik?.anahtar === g.anahtar ? ekleme.acik : null;
          return (
            <View key={g.anahtar} onLayout={grupYerlesti(g.anahtar)}>
              <RenkliKategoriBandi
                k={k}
                baslik={g.baslik}
                sayi={String(g.ogeler.length)}
                etiket={t('canta.v36.bantEtiketi', { kategori: g.baslik, n: g.ogeler.length })}
                onArti={
                  ekleme
                    ? () => {
                        // Öz-inceleme 3: süzgeç açıkken eklenen (üstlenilmemiş) eşya gizlenmesin; kutu açılınca süzgeç kapanır.
                        setBenimkiler(false);
                        ekleme.ac(k);
                      }
                    : undefined
                }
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
                  uyari={varUyari?.metin ?? null}
                />
              ) : null}
              {yenilerOnde(g.ogeler, ekleme?.yeniler ?? []).map((m) => {
                const vurgu = ekleme?.vurgular[vurguAnahtari(m)];
                const benim = !!benId && m.getiren_id === benId;
                const k2 = kisi(m.getiren_id);
                const degisir = getireniDegistirebilir(m, benId, yonetici);
                const ayrildi = getirenAyrildi(m, benId, yonetici, kisiler);
                // #1053 KK2: getiren gezide değilse hap uygulamanın her yerdeki terimiyle "Ayrılan üye" (`harcama.ayrilan`); rolden
                // bağımsız (yönetici de aynı adı görür, yalnız dokunuş farklı).
                const kimAdi = benim ? t('canta.ortak.sen') : m.getiren_id ? (k2?.ad ?? t('harcama.ayrilan')) : t('canta.ortak.ustlenilmedi');
                return (
                  <View key={m.id} onLayout={satirYerlesti(g.anahtar, vurguAnahtari(m))}>
                    <Satir
                      m={m}
                      kim={kimAdi}
                      benim={benim}
                      vurgu={vurgu}
                      onIsaretle={onIsaretle}
                      onAc={onAc}
                      onSil={ortakSilinebilir(m, benId, yonetici, kisiler) ? onSil : undefined}
                      // #1025 KK2: yönetici başkasının kutusuna dokununca bant değil, hapla aynı "Kim getirecek?" açılır.
                      onKutu={m.getiren_id && !benim ? () => (degisir ? onKimGetirecek(m) : onKimGetiriyor(m)) : undefined}
                      // #1032 KK1: yöneticide kutu bir eylem (düğme, hapla aynı ipucu ve basma tepkisi); diğer üyede yalnız gösterge.
                      // Etiket hapınkinden ayrı ("Kim getirecek? · Çadır"): ekran okuyucu aynı adlı iki düğme duymasın.
                      kutuEylem={m.getiren_id && !benim && degisir ? t('canta.ortak.kutuEtiketi', { ad: m.ad }) : undefined}
                      // #1053 KK3: getiren gezide değilse kutu dokunuşu da boşaltır; hap gibi basılı hal gösterir.
                      kutuTepki={ayrildi}
                      sag={
                        !m.getiren_id ? (
                          <>
                            <View style={s.ustlenilmedi}>
                              <Text style={s.ustlenilmediMetin} numberOfLines={1}>
                                {t('canta.ortak.ustlenilmedi')}
                              </Text>
                            </View>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${t('canta.ortak.benGetiririm')} · ${m.ad}`}
                              onPress={() => onUstlen(m)}
                              disabled={ustlenKapali === m.id}
                              hitSlop={{ top: 8, bottom: 8 }}
                              style={({ pressed }) => [s.benGetiririm, pressed && { opacity: 0.7 }]}>
                              <Text style={s.benGetiririmMetin} numberOfLines={1}>
                                {t('canta.ortak.benGetiririm')}
                              </Text>
                            </Pressable>
                          </>
                        ) : (
                          <KisiHapi
                            m={m}
                            kisi={k2}
                            benim={benim}
                            ad={kimAdi}
                            degisir={degisir}
                            ayrildi={ayrildi}
                            onPress={() => (degisir ? onKimGetirecek(m) : onKimGetiriyor(m))}
                          />
                        )
                      }
                    />
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      {/* Ürün kararı (#992 madde 3): Benim çantam ile aynı alt alan ve küçük turuncu düğme (`BenimCantam`); Hızlı ekle'yi açar. */}
      <AltAlan bant={bant} olcum={olcum}>
        <View style={s.alt}>
          <KucukTuruncuDugme metin={t('canta.ortak.ekle')} onPress={onEkle} />
        </View>
      </AltAlan>
    </View>
  );
}

/**
 * KK3 · KK4 · KK7: kişi hapı — 28 pt, köşe 14, sol 3 sağ 10, aralık 6; 22 pt yüz, ad 13/700. Benimse "Sen" Gece, `#EEF3FF`
 * zemin. Değiştirebiliyorsam (benimse ya da yöneticiysem) 12 pt chevron. Düğme: değiştirilebiliyorsa "Kim getirecek?" ("Kamp
 * ocağı ve tüp, sen getiriyorsun" + "Değiştirmek için iki kez dokun"); değilse (KK5) sayfa açılmaz, alttaki bantta kimin getirdiği
 * ("Çadır, Mert getiriyor" + "Kimin getirdiğini duymak için iki kez dokun").
 */
function KisiHapi({ m, kisi, benim, ad, degisir, ayrildi = false, onPress }: { m: CantaMaddesi; kisi: CantaKisi | undefined; benim: boolean; ad: string; degisir: boolean; ayrildi?: boolean; onPress: () => void }) {
  const etiket = benim ? t('canta.v37.hapSen', { ad: m.ad }) : t('canta.v37.hapKisi', { ad: m.ad, kisi: ad });
  const icerik = (
    <>
      {kisi ? <KisiYuzu kisi={kisi} boyut={22} /> : null}
      <Text style={[s.hapAd, benim && s.hapAdBen]} numberOfLines={1}>
        {ad}
      </Text>
      {degisir ? <Ikon ad="asagi" boyut={12} renk={cantaV37.chevron} kalinlik={2.6} /> : null}
    </>
  );
  const stil = [s.hap, benim && s.hapBen];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiket}
      // #1032 KK2: getiren gezide değilse dokunuş eşyayı boşaltır; ipucu bunu söyler.
      accessibilityHint={degisir ? t('canta.v37.hapIpucu') : ayrildi ? t('canta.v37.hapAyrildiIpucu') : t('canta.v37.hapKilitliIpucu')}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [...stil, pressed && { opacity: 0.7 }]}
      testID={`kisi-hapi-${m.id}`}>
      {icerik}
    </Pressable>
  );
}

/**
 * Kompakt satır: kare onay kutusu + ad (solda), `sag` (sağda). Kendi satırımda sol kısım onay kutusu ("çantada"yı yalnız getiren
 * koyar; uzun bas → "Ortak eşya"); diğer satırlarda dokununca "Ortak eşya". Kaydırınca "Sil" (ikonsuz, #817 KK6; #1025 KK1: yalnız silme yetkim varsa). Sağdaki öğeler
 * dokunma alanının kardeşi: ekran okuyucu ayrı ayrı ulaşır.
 */
function Satir({
  m,
  kim,
  benim,
  vurgu,
  sag,
  onIsaretle,
  onAc,
  onSil,
  onKutu,
  kutuEylem,
  kutuTepki = false,
}: {
  m: CantaMaddesi;
  /** Getirenin adı ("Sen") ya da "Üstlenilmedi": ekran okuyucu etiketine girer. */
  kim: string;
  benim: boolean;
  vurgu?: Vurgu;
  sag: ReactNode;
  onIsaretle: (m: CantaMaddesi) => void;
  onAc: (m: CantaMaddesi) => void;
  /** #1025 KK1: yoksa (silme yetkim yok) satır kaydırılmaz, "Sil" çıkmaz. */
  onSil?: (m: CantaMaddesi) => void;
  /**
   * #993 KK5: başkasının satırında kutu yalnız gösterge ("çantada"yı yalnız getiren koyar). Basma tepkisi yok, ekran okuyucu
   * ayrı öğe olarak duymaz (satır etiketi yeter); dokunuş #992'deki "{kişi} getiriyor" bandını açar, "Ortak eşya"yı değil.
   * #1025 KK2: gezi yöneticisinde bant yerine "Kim getirecek?" açılır (hapla aynı).
   */
  onKutu?: () => void;
  /**
   * #1032 KK1: kutu bir eylemse (gezi yöneticisi, "Kim getirecek?") ekran okuyucu etiketi. Varsa kutu hapla aynı düğme olur:
   * `button` rolü, bu etiket, "Değiştirmek için iki kez dokun" ipucu ve basma tepkisi. Yoksa #993 KK5 göstergesi aynen.
   */
  kutuEylem?: string;
  /** #1053 KK3: gösterge kutusu bir eylem yapıyorsa (getiren gezide değil, boşaltır) basılı hal; ekran okuyucu düzeni aynı. */
  kutuTepki?: boolean;
}) {
  const kutu = <KareOnay isaretli={m.cantada} v37 />;
  // #1032 KK1: eylem olan kutu satır düğmesinin kardeşi (içinde olsa iOS'ta satır düğmesi onu yutar, ekran okuyucu ulaşamaz).
  const kutuDugme = !!onKutu && !!kutuEylem && !geciciMi(m);
  const sol = (
    <>
      {kutuDugme ? null : onKutu ? (
        <Pressable onPress={onKutu} style={({ pressed }) => [s.kutuAlani, kutuTepki && pressed && { opacity: 0.7 }]} accessible={false} importantForAccessibility="no" testID={`kutu-gosterge-${m.id}`}>
          {kutu}
        </Pressable>
      ) : (
        kutu
      )}
      <Text style={[s.ad, m.cantada && s.adCantada]} numberOfLines={1}>
        {m.ad}
      </Text>
    </>
  );
  // #869: "↗ Ortak" ile geçmekte olan geçici satır: kaydırma, dokunma ve sağdaki düğme yok (gerçek kimlik henüz yok).
  if (geciciMi(m)) {
    return (
      <View style={s.satir} accessible accessibilityLabel={t('canta.ortak.satirEtiketi', { ad: m.ad, kim })} testID="ortak-gecici-satir">
        <View style={s.sol} pointerEvents="none">
          {sol}
        </View>
        <View style={s.sag} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {sag}
        </View>
      </View>
    );
  }
  const satir = (
    <View style={[s.satir, vurguZemini(vurgu)]}>
      {benim ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: m.cantada }}
          accessibilityLabel={m.ad}
          accessibilityHint={t('canta.v37.benimSatirIpucu')}
          accessibilityActions={[{ name: 'longpress', label: t('canta.v37.ortakEsya') }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'longpress') onAc(m);
          }}
          onPress={() => onIsaretle(m)}
          onLongPress={() => onAc(m)}
          style={s.sol}>
          {sol}
        </Pressable>
      ) : (
        <>
          {kutuDugme ? (
            // Görünüm aynı: kutu alanı satırın sol dolgusuna taşar, ada 12 aralık satırın `gap`'inden gelir.
            <Pressable
              onPress={onKutu}
              accessibilityRole="button"
              accessibilityLabel={kutuEylem}
              accessibilityHint={t('canta.v37.hapIpucu')}
              style={({ pressed }) => [s.kutuAlani, s.kutuDugmeAlani, pressed && { opacity: 0.7 }]}
              testID={`kutu-eylem-${m.id}`}>
              {kutu}
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('canta.ortak.satirEtiketi', { ad: m.ad, kim })}
            accessibilityHint={t('canta.v37.satirIpucu')}
            onPress={() => onAc(m)}
            style={[s.sol, kutuDugme && s.solKutusuz]}>
            {sol}
          </Pressable>
        </>
      )}
      {vurgu === 'eklendi' ? <EklendiYazisi /> : null}
      <View style={s.sag}>{sag}</View>
    </View>
  );
  // #1025 KK1: silme yetkim yoksa (RLS ile aynı kural, `ortakSilinebilir`) satır kaydırılmaz; ekran okuyucu da "Sil"i duymaz.
  if (!onSil) return satir;
  return (
    <KaydirilirSatir etiket={m.ad} metin={t('canta.listem.sil')} genislik={92} kose={0} ikon={false} onCikar={() => onSil(m)}>
      {satir}
    </KaydirilirSatir>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  // KK2: 10/16, 13 `#5B6178`; süzgeç 13/700 Gece.
  ozet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  ozetMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  suzgec: { fontFamily: yazi.kalin, fontSize: 13, color: renk.ana },
  // Kanvas: 8/16, aralık 12; kutu 20, ad 15; altta 1 pt `#E4E7EE` (sağdaki 28 pt hapla ≈ 45 pt).
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 45, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  // #993 öz-inceleme: dokunma alanı satırın dolgusuna taşar (üst/alt 8, sol 16; görünüm aynı). Android dokunuşu üst görünümün
  // sınırı dışına iletmediği için `hitSlop` yerine yerleşimle; içteki kutu alanı (KK5) da bu sınırın içinde ~42×44 olur.
  sol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 28, marginVertical: -8, paddingVertical: 8, marginLeft: -16, paddingLeft: 16 },
  // #1032 KK1: kutu kardeş düğmeyken ad alanı sol dolguya taşmaz (taşan alan kutunun).
  solKutusuz: { marginLeft: 0, paddingLeft: 0 },
  // Öz-inceleme: kutu düğmesinin alanı ada kadar uzar (aradaki 12 pt boşta kalmasın); görünüm aynı.
  kutuDugmeAlani: { marginRight: -12, paddingRight: 12 },
  kutuAlani: { marginVertical: -12, paddingVertical: 12, marginLeft: -16, paddingLeft: 16, marginRight: -6, paddingRight: 6 },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  sag: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  // KK3: "Üstlenilmedi" — 22 pt, yatay 8, köşe 11, `#FDE8E8`; `#C53B3B` 12/700 (kategori etiketi biçiminde).
  ustlenilmedi: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: cantaV37.ustlenilmediZemin, justifyContent: 'center' },
  ustlenilmediMetin: { fontFamily: yazi.kalin, fontSize: 12, color: cantaV37.ustlenilmedi },
  // KK3: "Ben getiririm" — 28 pt, yatay 10, köşe 14, 1,5 Gece çerçeve; Gece 12/800.
  benGetiririm: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: renk.ana, justifyContent: 'center' },
  benGetiririmMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  // KK3 · KK4: kişi hapı — 28 pt, köşe 14, sol 3 sağ 10, aralık 6; `#F6F7FA` (benimse `#EEF3FF`).
  hap: { height: 28, paddingLeft: 3, paddingRight: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: cantaV20.hapZemin, maxWidth: 150 },
  hapBen: { backgroundColor: cantaV37.benHapZemin },
  hapAd: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 13, color: renk.metin },
  hapAdBen: { color: renk.ana },
  // #817 KK1: üst 120, yan 32, ortalı, aralık 8; metin 15 `#5B6178` (satır 1,4); düğme 14 aşağıda, içeriği kadar geniş.
  bos: { paddingTop: 120, paddingHorizontal: 32, alignItems: 'center', gap: 8 },
  bosMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: cantaV20.ikincil, textAlign: 'center' },
  bosDugme: { marginTop: 14 },
  // Benim çantam'daki alt satır gibi (`BenimCantam` `alt`): düğme sağda, içeriği kadar geniş.
  alt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
});
