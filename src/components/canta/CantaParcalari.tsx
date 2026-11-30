// #800 Çanta v20 (UX önerileri kanvası `Canta_v20_Listem` · `Canta_v20_EsyaEkle` · `Canta_v20_Aktar` · `Canta_v20_Benim` ·
// `Canta_v20_Ortak` · `Canta_v20_KimGetirecek`): ortak parçalar — geri düğmesi, hap, etiket hapı, kategori grup başlığı, onay
// dairesi, alttaki turuncu düğme alanı; Parça 2: çanta başlığı, "Benim çantam / Ortak" seçici, ilerleme çubuğu, kişi yüzü.
// Ölçüler kanvastan.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type AccessibilityRole } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { Ikon } from '@/components/ui/Ikon';
import { cantaAltSatiri, trBuyuk, type CantaKisi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

/** 40 pt beyaz daire, gölge 0 1 4 Lacivert %12; ok 20 pt, çizgi 2,4. */
export function GeriDugmesi({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('canta.geri')} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.geri, pressed && { opacity: 0.8 }]}>
      <Ikon ad="geri" boyut={20} renk={renk.metin} kalinlik={2.4} />
    </Pressable>
  );
}

/** 40 pt beyaz daire, ⋯ (Benim çantam başlık menüsü; kanvasta yok: geri düğmesinin biçimi, kapak ⋯ ikonu). */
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

/** Altta sabit beyaz alan: üstte 1 pt çizgi, kenar 16, üst 12, alt 34 (Listeden doldur'da 26 ve arada 10). */
export function AltAlan({ children, alt = 34 }: { children: ReactNode; alt?: number }) {
  const kenar = useSafeAreaInsets();
  return <View style={[s.altAlan, { paddingBottom: Math.max(alt, kenar.bottom + 12) }]}>{children}</View>;
}

/** Turuncu düğme: 52 pt, tam yuvarlak, Mandalina; Lacivert 16/700; isteğe bağlı + (18 pt, çizgi 2,6, sağda 6). */
export function TuruncuDugme({ metin, onPress, arti, pasif, mesgul }: { metin: string; onPress: () => void; arti?: boolean; pasif?: boolean; mesgul?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={metin}
      accessibilityState={{ disabled: !!pasif, busy: !!mesgul }}
      disabled={pasif || mesgul}
      onPress={onPress}
      style={({ pressed }) => [s.turuncu, pasif && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}>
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

/** Çanta başlığı: geri, "Çanta" 22/800 ve "Gezi · türler" 13 `#5B6178`; sağda isteğe bağlı ⋯ (kanvasta yok: tasarım bekliyor). */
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
 * 14/700 `#5B6178`. "Benim çantam (13)" · "Ortak (8 · 2 üstlenilmedi)".
 */
export function CantaSecici({ kip, benimSayi, ortakSayi, ustlenilmedi, onSec }: { kip: CantaKipi; benimSayi: number; ortakSayi: number; ustlenilmedi: number; onSec: (k: CantaKipi) => void }) {
  const secenekler: { k: CantaKipi; metin: string }[] = [
    { k: 'benim', metin: t('canta.secici.benim', { n: benimSayi }) },
    { k: 'ortak', metin: ustlenilmedi > 0 ? t('canta.secici.ortakUstlenilmedi', { n: ortakSayi, u: ustlenilmedi }) : t('canta.secici.ortak', { n: ortakSayi }) },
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
          <Text style={[s.seciciMetin, kip === k && s.seciciMetinSecili]} numberOfLines={1}>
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

/** Kişi yüzü: tam daire, kanvas renkleri (önce ben); fotoğraf varsa o. Satırda 32 (harf 13/800), seçicide 48 (harf 18/800). */
export function KisiYuzu({ kisi, boyut }: { kisi: CantaKisi; boyut: 32 | 48 }) {
  return <Avatar ad={kisi.ad} url={kisi.foto} boyut={boyut} yuvarlak arkaPlan={kisi.zemin} harfRengi={kisi.harf} harfBoyutu={boyut === 32 ? 13 : 18} />;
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
  turuncu: { height: 52, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  turuncuMetin: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
});
