// #800 Çanta v20 (UX önerileri kanvası `Canta_v20_Listem` · `Canta_v20_EsyaEkle` · `Canta_v20_Aktar` · `Canta_v20_Benim` ·
// `Canta_v20_Ortak` · `Canta_v20_KimGetirecek`): ortak parçalar — geri düğmesi, hap, etiket hapı, kategori grup başlığı, onay
// dairesi, alttaki turuncu düğme alanı; Parça 2: çanta başlığı, "Benim çantam / Ortak" seçici, ilerleme çubuğu, kişi yüzü.
// #806 (kanvas r38 `Canta_v20_Haller` · `Canta_v20_Duzenle`): ⋯ düğmesi, alttaki koyu bant (hata, Geri al), çerçeveli düğme.
// Ölçüler kanvastan.
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type AccessibilityRole } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { Ikon } from '@/components/ui/Ikon';
import { cantaAltSatiri, trBuyuk, type CantaKisi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { cantaV20, renk, yazi } from '@/theme';

/** 40 pt beyaz daire, gölge 0 1 4 Lacivert %12; ok 20 pt, çizgi 2,4. */
export function GeriDugmesi({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('canta.geri')} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.geri, pressed && { opacity: 0.8 }]}>
      <Ikon ad="geri" boyut={20} renk={renk.metin} kalinlik={2.4} />
    </Pressable>
  );
}

/** 40 pt beyaz daire, gölge 0 1 4 Lacivert %12; ⋯ 18 pt (kanvas r38 `Canta_v20_Benim` · `Canta_v20_Haller` 1, #806 KK+T1). */
export function MenuDugmesi({ onPress, etiket }: { onPress: () => void; etiket: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiket} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.geri, pressed && { opacity: 0.8 }]}>
      <Ikon ad="dahaV7" boyut={18} renk={renk.metin} kalinlik={2.2} />
    </Pressable>
  );
}

type HapRolu = Extract<AccessibilityRole, 'button' | 'checkbox' | 'radio'>;

/**
 * Hap: 34 pt, yatay 14, tam yuvarlak, 14/700. Seçili: Gece zemin, beyaz yazı (çoklu seçimde 13 pt ✓, çizgi 3). Seçili değil:
 * `#F6F7FA` zemin, Lacivert yazı.
 */
export function Hap({ metin, secili, onPress, tikli, rol = 'button' }: { metin: string; secili: boolean; onPress: () => void; tikli?: boolean; rol?: HapRolu }) {
  const durum = rol === 'checkbox' ? { checked: secili } : { selected: secili };
  return (
    <Pressable accessibilityRole={rol} accessibilityState={durum} accessibilityLabel={metin} onPress={onPress} hitSlop={{ top: 5, bottom: 5 }} style={[s.hap, secili ? s.hapSecili : s.hapBos]}>
      {secili && tikli ? <Ikon ad="tik" boyut={13} renk={renk.zemin} kalinlik={2.4} /> : null}
      <Text style={[s.hapMetin, secili && { color: renk.zemin }]} numberOfLines={1}>
        {metin}
      </Text>
    </Pressable>
  );
}

/** "+ Yeni": kesik kenarlı hap (1,5 `#C3C8D4`), Gece yazı. */
export function YeniHapi({ metin, onPress }: { metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={{ top: 5, bottom: 5 }} style={[s.hap, s.yeniHap]}>
      <Text style={[s.hapMetin, { color: renk.ana }]}>{metin}</Text>
    </Pressable>
  );
}

/** Satırdaki etiket hapı: 22 pt, yatay 8, `#F6F7FA`, `#5B6178` 12/600. */
export function EtiketHapi({ metin }: { metin: string }) {
  return (
    <View style={s.etiket}>
      <Text style={s.etiketMetin} numberOfLines={1}>
        {metin}
      </Text>
    </View>
  );
}

/** Kategori grup başlığı: Türkçe büyük harf 13/800 `#5B6178` (harf aralığı 0,04 em), sağda sayı 13; altta çizgi. */
export function GrupBasligi({ baslik, sayi, ustBosluk = 18 }: { baslik: string; sayi: string; ustBosluk?: number }) {
  return (
    <View style={[s.grup, { paddingTop: ustBosluk }]}>
      <Text accessibilityRole="header" style={s.grupBaslik} numberOfLines={1}>
        {trBuyuk(baslik)}
      </Text>
      <Text style={s.grupSayi}>{sayi}</Text>
    </View>
  );
}

/** Onay dairesi (yalnız görünüm; rolü satır taşır): 24 pt; işaretli Gece dolgu + beyaz ✓ 14 (çizgi 3), boş 2 pt `#C3C8D4` kenar. */
export function OnayDairesi({ isaretli }: { isaretli: boolean }) {
  return isaretli ? (
    <View style={[s.daire, s.daireDolu]}>
      <Ikon ad="tik" boyut={14} renk={renk.zemin} kalinlik={2.4} />
    </View>
  ) : (
    <View style={[s.daire, s.daireBos]} />
  );
}

/** Alt alanın iç alt boşluğu: en az `alt`, alt güvenli alan varsa onun 12 pt fazlası. */
const altIcBosluk = (alt: number, kenarAlt: number) => Math.max(alt, kenarAlt + 12);
/** Ölçülene kadar tek düğmeli alanın yüksekliği: çizgi 1 + üst 12 + düğme 52 (+ iç alt boşluk). */
const ALAN_VARSAYILAN = 65;

/** #822 KK3: `useBantBoslugu`'nun ölçüm geri çağrıları; `AltAlan`'a verilir. */
export type BantOlcumu = { onBant: (h: number) => void; onAlan: (h: number) => void };

/**
 * Altta sabit beyaz alan: üstte 1 pt çizgi, kenar 16, üst 12, alt 34 (Listeden doldur'da 26 ve arada 10). `bant` (#806 KK1,
 * KK+T4): alanın 12 pt üstünde, kenarlarda 16; liste ne kadar uzun olursa olsun görünür (kaydırılan alanın içinde değil).
 * `olcum` (#822 KK3): alanın ve bandın ölçülen yüksekliği kaydırma alanının alt boşluğuna gider.
 */
export function AltAlan({ children, alt = 34, bant, olcum }: { children: ReactNode; alt?: number; bant?: ReactNode; olcum?: BantOlcumu }) {
  const kenar = useSafeAreaInsets();
  const altBosluk = altIcBosluk(alt, kenar.bottom);
  const [yukseklik, setYukseklik] = useState(0);
  return (
    <>
      {bant ? (
        <View
          pointerEvents="box-none"
          testID="canta-bant-yeri"
          onLayout={olcum ? (e) => olcum.onBant(e.nativeEvent.layout.height) : undefined}
          style={[s.bantYeri, { bottom: (yukseklik || ALAN_VARSAYILAN + altBosluk) + 12 }]}>
          {bant}
        </View>
      ) : null}
      <View
        testID="canta-alt-alan"
        onLayout={(e) => {
          setYukseklik(e.nativeEvent.layout.height);
          olcum?.onAlan(e.nativeEvent.layout.height);
        }}
        style={[s.altAlan, { paddingBottom: altBosluk }]}>
        {children}
      </View>
    </>
  );
}

/**
 * #817 KK1: alt alan gizliyken (ortak liste boş) bant: alan görünseydi duracağı yerde (varsayılan alan yüksekliği + 12), kenarlarda
 * 16. Son ortak madde silinince "{ad} silindi · Geri al" bandı yerinden oynamaz.
 */
export function AlansizBant({ bant, alt = 34 }: { bant: ReactNode; alt?: number }) {
  const kenar = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" testID="canta-bant-yeri" style={[s.bantYeri, { bottom: ALAN_VARSAYILAN + altIcBosluk(alt, kenar.bottom) + 12 }]}>
      {bant}
    </View>
  );
}

/** Kaydırma alanının bugünkü alt boşluğu (alt alanın üstünde son satır görünür). */
export const LISTE_ALT_BOSLUK = 130;
/** Bant ölçülene kadar varsayılan yükseklik: iç 12 + 12, eylem 28. */
const BANT_VARSAYILAN = 52;

/**
 * #822 KK3: kaydırma alanının alt boşluğu; son satır ne alt alanın ne bandın altında kalır.
 * - Bantsız: `taban` (bugünkü görünüm), alt alan daha yüksekse (büyük alt güvenli alan) alanın yüksekliği.
 * - Bantlı: bandın üst kenarı alttan alan + 12 + bant; boşluk max(taban, alan + 12) + bant (varsayılanda 130 + 52 = 182).
 * Ölçülene kadar alan `65 + iç alt boşluk`, bant 52 sayılır. `olcum` `AltAlan`'a, `altBosluk` kaydırma alanına verilir.
 */
export function useBantBoslugu(bant: ReactNode, { taban = LISTE_ALT_BOSLUK, alt = 34 }: { taban?: number; alt?: number } = {}): { altBosluk: number; olcum: BantOlcumu } {
  const kenar = useSafeAreaInsets();
  const [bantH, setBantH] = useState(0);
  const [alanH, setAlanH] = useState(0);
  const [olcum] = useState<BantOlcumu>(() => ({ onBant: setBantH, onAlan: setAlanH }));
  const alan = alanH || ALAN_VARSAYILAN + altIcBosluk(alt, kenar.bottom);
  const altBosluk = bant ? Math.max(taban, alan + 12) + (bantH || BANT_VARSAYILAN) : Math.max(taban, alan);
  return { altBosluk, olcum };
}

/**
 * #806 KK+T4 · KK+T5 (kanvas r38 `Canta_v20_Haller` 4, `Canta_v20_Duzenle` 2): koyu bant — `#0E1430`, köşe 14, iç 12/16; metin
 * 13/700 beyaz ("Kaydedilemedi", "{ad} silindi"); eylem 13/800 Mandalina yazı ("Tekrar dene", "Geri al"; dokunma alanı 44).
 * Ekran okuyucu bant her açıldığında (`olay`) duyurur.
 */
export function CantaBandi({ metin, eylem, olay }: { metin: string; eylem?: { metin: string; onPress: () => void }; olay?: unknown }) {
  useOlayDuyurusu(eylem ? `${metin}. ${eylem.metin}` : metin, olay);
  return (
    <View style={s.bant} testID="canta-bandi">
      <Text style={s.bantMetin}>{metin}</Text>
      {eylem ? (
        <Pressable accessibilityRole="button" accessibilityLabel={eylem.metin} onPress={eylem.onPress} hitSlop={8} style={s.bantDugme}>
          <Text style={s.bantDugmeMetin}>{eylem.metin}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** #806 KK+T3 (kanvas r38 `Canta_v20_Haller` 2): çerçeveli düğme — 48 pt, yatay 22, tam yuvarlak, 1,5 Gece kenar, Gece 15/800. */
export function CerceveliDugme({ metin, onPress }: { metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={metin} onPress={onPress} style={({ pressed }) => [s.cerceveli, pressed && { opacity: 0.8 }]}>
      <Text style={s.cerceveliMetin} numberOfLines={1}>
        {metin}
      </Text>
    </Pressable>
  );
}

/**
 * Turuncu düğme: 52 pt, tam yuvarlak, Mandalina; Lacivert 16/700; isteğe bağlı + (18 pt, çizgi 2,6, sağda 6). `yatay`: yan iç
 * boşluk (varsayılan 20; #817 KK1 boş haldeki "Ortak eşya ekle" 24).
 */
export function TuruncuDugme({ metin, onPress, arti, pasif, mesgul, yatay }: { metin: string; onPress: () => void; arti?: boolean; pasif?: boolean; mesgul?: boolean; yatay?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={metin}
      accessibilityState={{ disabled: !!pasif, busy: !!mesgul }}
      disabled={pasif || mesgul}
      onPress={onPress}
      style={({ pressed }) => [s.turuncu, yatay !== undefined && { paddingHorizontal: yatay }, pasif && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}>
      {mesgul ? (
        <ActivityIndicator color={renk.metin} />
      ) : (
        <>
          {arti ? (
            <View style={{ marginRight: 6 }}>
              <Ikon ad="arti" boyut={18} renk={renk.metin} kalinlik={2.6} />
            </View>
          ) : null}
          <Text style={s.turuncuMetin} numberOfLines={1}>
            {metin}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Çanta başlığı: geri, "Çanta" 22/800 ve "Gezi · türler" 13 `#5B6178`; sağda isteğe bağlı ⋯ ("Çanta menüsü", #806 KK+T1). */
export function CantaBasligi({ geziAdi, turler, onGeri, onMenu }: { geziAdi: string; turler: string[]; onGeri: () => void; onMenu?: () => void }) {
  const kenar = useSafeAreaInsets();
  return (
    <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
      <GeriDugmesi onPress={onGeri} />
      <View style={s.baslikKutu}>
        <Text accessibilityRole="header" style={s.baslik}>
          {t('canta.benim.baslik')}
        </Text>
        <Text style={s.altBaslik} numberOfLines={1}>
          {cantaAltSatiri(geziAdi, turler)}
        </Text>
      </View>
      {onMenu ? <MenuDugmesi etiket={t('canta.benim.menu')} onPress={onMenu} /> : null}
    </View>
  );
}

export type CantaKipi = 'benim' | 'ortak';

/**
 * KK7 seçici: 40 pt, `#F6F7FA`, iç boşluk 4, köşe 20; seçili yarı beyaz (köşe 15, gölge 0 1 3 %12) 14/800 Lacivert, diğeri
 * 14/700 `#5B6178`. "Benim çantam (13)" · "Ortak (8 · 2 boşta)".
 * #822 KK1: her yarı tek `Text`; sığmazsa bütün yazı birlikte %85'e kadar küçülür (`minimumFontScale` 0,85), iki parçada iki
 * yazı boyutu görünmez. 375 pt'de "Ortak (12 · 10 boşta)" %85'te sığar.
 */
export function CantaSecici({ kip, benimSayi, ortakSayi, ustlenilmedi, onSec }: { kip: CantaKipi; benimSayi: number; ortakSayi: number; ustlenilmedi: number; onSec: (k: CantaKipi) => void }) {
  const secenekler: { k: CantaKipi; metin: string }[] = [
    { k: 'benim', metin: t('canta.secici.benim', { n: benimSayi }) },
    {
      k: 'ortak',
      metin: ustlenilmedi > 0 ? t('canta.secici.ortakBosta', { n: ortakSayi, m: ustlenilmedi }) : t('canta.secici.ortak', { n: ortakSayi }),
    },
  ];
  return (
    <View style={s.secici} accessibilityRole="tablist">
      {secenekler.map(({ k, metin }) => (
        <Pressable
          key={k}
          accessibilityRole="tab"
          accessibilityState={{ selected: kip === k }}
          accessibilityLabel={metin}
          onPress={() => onSec(k)}
          // 32 pt yarı + 6/6: dokunma alanı 44.
          hitSlop={{ top: 6, bottom: 6 }}
          style={[s.seciciYari, kip === k && s.seciciSecili]}>
          <Text style={[s.seciciMetin, kip === k && s.seciciMetinSecili]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {metin}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** İlerleme: 14/700 metin, altında 6 pt çubuk (`#F6F7FA` iz, Gece dolgu). */
export function IlerlemeCubugu({ metin, cantada, toplam, oran }: { metin: string; cantada: number; toplam: number; oran: number }) {
  return (
    <View style={s.ilerleme}>
      <Text style={s.ilerlemeMetin}>{metin}</Text>
      <View style={s.cubuk} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: Math.max(toplam, 1), now: cantada }} accessibilityLabel={metin}>
        <View style={[s.dolu, { width: `${Math.round(oran * 100)}%` }]} />
      </View>
    </View>
  );
}

/** Kişi yüzü harf boyutu: satırda 32 (13/800), "Kime verilsin?" listesinde 40 (15/800, #817 KK3), seçicide 48 (18/800). */
const YUZ_HARF = { 32: 13, 40: 15, 48: 18 } as const;

/** Kişi yüzü: tam daire, kanvas renkleri (önce ben); fotoğraf varsa o. */
export function KisiYuzu({ kisi, boyut }: { kisi: CantaKisi; boyut: 32 | 40 | 48 }) {
  return <Avatar ad={kisi.ad} url={kisi.foto} boyut={boyut} yuvarlak arkaPlan={kisi.zemin} harfRengi={kisi.harf} harfBoyutu={YUZ_HARF[boyut]} />;
}

export const cantaStil = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  satirCizgi: { borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  ikincil: { fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  baglanti: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  hapSirasi: { flexDirection: 'row', gap: 8 },
});

const s = StyleSheet.create({
  ust: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslikKutu: { flex: 1 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 22, color: renk.metin },
  altBaslik: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  secici: { marginTop: 14, marginHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: cantaV20.hapZemin, flexDirection: 'row', padding: 4 },
  seciciYari: { flex: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  seciciSecili: {
    backgroundColor: renk.zemin,
    shadowColor: cantaV20.golge,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 1,
  },
  seciciMetin: { fontFamily: yazi.kalin, fontSize: 14, color: cantaV20.ikincil },
  seciciMetinSecili: { fontFamily: yazi.ekstra, color: renk.metin },
  ilerleme: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4 },
  ilerlemeMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  cubuk: { marginTop: 8, height: 6, borderRadius: 3, backgroundColor: cantaV20.hapZemin, overflow: 'hidden' },
  dolu: { height: 6, borderRadius: 3, backgroundColor: renk.ana },
  geri: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: renk.zemin,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  hap: { height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  hapSecili: { backgroundColor: renk.ana },
  hapBos: { backgroundColor: cantaV20.hapZemin },
  yeniHap: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: cantaV20.bosKenar },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  etiket: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: cantaV20.hapZemin, justifyContent: 'center' },
  etiketMetin: { fontFamily: yazi.yari, fontSize: 12, color: cantaV20.ikincil },
  grup: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  grupBaslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.52, color: cantaV20.ikincil },
  grupSayi: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  daire: { width: 24, height: 24, borderRadius: 12, flexShrink: 0 },
  daireDolu: { backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  daireBos: { borderWidth: 2, borderColor: cantaV20.bosKenar },
  altAlan: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: renk.zemin, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: cantaV20.cizgi },
  bantYeri: { position: 'absolute', left: 16, right: 16 },
  bant: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  bantMetin: { flex: 1, fontFamily: yazi.kalin, fontSize: 13, color: renk.zemin },
  bantDugme: { minHeight: 28, justifyContent: 'center' },
  bantDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.vurgu },
  cerceveli: { marginTop: 14, height: 48, paddingHorizontal: 22, borderRadius: 24, borderWidth: 1.5, borderColor: renk.ana, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  cerceveliMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.ana },
  turuncu: { height: 52, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  turuncuMetin: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
});
