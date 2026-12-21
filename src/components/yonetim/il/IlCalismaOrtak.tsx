import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { IlKategori } from '@/features/yonetim/ilOneri';
import { yazi } from '@/theme';

import { yIl } from '../tema';

/**
 * #1574 B2a: İl çalışma alanının ortak parçaları, ölçü ve renkleri kanvas UX önerileri r56 `BO_v53_*` ve r57 `BO_v54_Yerler`
 * panolarından birebir (Figtree; metin #0E1430, gri #5B6178, çizgi #E4E7EE, başlık zemini #F6F7FA).
 */
export const yCalisma = {
  metin: yIl.metin,
  ikincil: yIl.ikincil,
  cizgi: yIl.cizgi,
  baslikZemin: yIl.baslikZemin,
  /** Seçili tablo satırı. */
  seciliSatir: '#FFFAF5',
  vurgu: '#FF7A1A',
  lacivert: '#152A6B',
  notr: '#F1F3F6',
  rozet: {
    yesil: { zemin: '#E6F4EA', metin: '#137333' },
    mavi: { zemin: '#EEF3FF', metin: '#152A6B' },
    turuncu: { zemin: '#FFF4EB', metin: '#B3500A' },
    gri: { zemin: '#F1F3F6', metin: '#5B6178' },
  },
} as const;

export type RozetRengi = keyof typeof yCalisma.rozet;

/**
 * Kategori çipi renkleri: `BO_v54_Yerler`'de çizilen beşi kanvastan; çizilmeyen üçü (Çarşı, Tatlı-kahve, Manzara) il önerileri
 * tablosunun mevcut renkleri (`yIl.kategori`, #401). Yeni renk yok.
 */
export const KATEGORI_RENGI: Record<IlKategori, { zemin: string; metin: string }> = {
  ...yIl.kategori,
  doga: { zemin: '#E6F4EA', metin: '#137333' },
  tarih: { zemin: '#EEF3FF', metin: '#152A6B' },
  yemek: { zemin: '#FFF1E6', metin: '#B3500A' },
  muze: { zemin: '#F3EEFF', metin: '#5B3BB0' },
  aktivite: { zemin: '#E3F4F8', metin: '#0B6E7F' },
};

/** Durum rozeti: 24 px, 12 köşe, 9 yan, 12 px 800. */
export function Rozet({ metin, renk }: { metin: string; renk: RozetRengi }) {
  const r = yCalisma.rozet[renk];
  return (
    <View style={[s.rozet, { backgroundColor: r.zemin }]}>
      <Text numberOfLines={1} style={[s.rozetMetin, { color: r.metin }]}>
        {metin}
      </Text>
    </View>
  );
}

/** Süzgeç çipi: rozet ölçüsünde; seçili #0E1430 + beyaz, diğerleri #F1F3F6 + #0E1430. */
export function SuzgecCipi({ etiket, secili, onPress }: { etiket: string; secili: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: secili }}
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 3, right: 3 }}
      style={[s.rozet, { backgroundColor: secili ? yCalisma.metin : yCalisma.notr }]}>
      <Text numberOfLines={1} style={[s.rozetMetin, { color: secili ? '#FFFFFF' : yCalisma.metin }]}>
        {etiket}
      </Text>
    </Pressable>
  );
}

/**
 * Düğme: küçük 32 px / 16 köşe / 12 yan / 13 px 800; büyük (başlık) 40 px / 20 köşe / 16 yan / 14 px 800. Vurgu #FF7A1A + #0E1430 yazı (kontrast, Ürün #1581),
 * diğeri beyaz + 1 px #E4E7EE + #0E1430. `secili`: durum düğmelerinde bulunulan durum (vurgu görünümü).
 */
export function IlDugme({
  baslik,
  onPress,
  vurgu,
  buyuk,
  yukleniyor,
  devreDisi,
  erisimEtiketi,
  secili,
}: {
  baslik: string;
  onPress: () => void;
  /** Durum düğmelerinde bulunulan durum: ekran okuyucu "seçili" okur. */
  secili?: boolean;
  vurgu?: boolean;
  buyuk?: boolean;
  yukleniyor?: boolean;
  devreDisi?: boolean;
  erisimEtiketi?: string;
}) {
  const metin = yCalisma.metin;
  const kapali = !!yukleniyor || !!devreDisi;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={erisimEtiketi}
      accessibilityState={{ disabled: kapali, busy: !!yukleniyor, ...(secili === undefined ? {} : { selected: secili }) }}
      disabled={kapali}
      onPress={onPress}
      hitSlop={buyuk ? 4 : 6}
      style={({ pressed }) => [s.dugme, buyuk && s.dugmeBuyuk, vurgu ? s.dugmeVurgu : s.dugmeCerceve, (pressed || kapali) && s.basili]}>
      {yukleniyor ? <ActivityIndicator size="small" color={metin} /> : null}
      <Text numberOfLines={1} style={[s.dugmeMetin, buyuk && s.dugmeMetinBuyuk, { color: metin }]}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/** Metin bağlantısı (kanvas "↻ Yeni aday ara", "Tüm ayrıntılar ›"): 13 px 700 #152A6B. */
export function MetinBaglanti({ baslik, onPress, erisimEtiketi }: { baslik: string; onPress: () => void; erisimEtiketi?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={erisimEtiketi} onPress={onPress} hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}>
      <Text style={s.baglanti}>{baslik}</Text>
    </Pressable>
  );
}

/** Üst etiket (kanvas "FOTOĞRAF ADAYLARI · 3", "NEDEN GİDİLİR"): 12 px 800, .4 harf aralığı, gri. */
export function UstEtiket({ children }: { children: string }) {
  return <Text style={s.ustEtiket}>{children.toLocaleUpperCase('tr-TR')}</Text>;
}

export type Sekme<K extends string> = { anahtar: K; etiket: string; rozet?: number };

/**
 * İl sayfası sekmeleri: 20 aralık, alt çizgi 1 px #E4E7EE; sekme 15 px, 10 alt boşluk, 3 px alt çizgi. Seçili 800 #0E1430 +
 * #0E1430 çizgi, diğerleri 600 gri. Rozet (Onaylar sayısı) 11 px 800 #0E1430, #FF7A1A, 8 köşe.
 */
export function IlSekmeleri<K extends string>({ sekmeler, secili, onSec }: { sekmeler: Sekme<K>[]; secili: K; onSec: (k: K) => void }) {
  return (
    <View style={s.sekmeler} accessibilityRole="tablist">
      {sekmeler.map((t) => {
        const aktif = t.anahtar === secili;
        return (
          <Pressable
            key={t.anahtar}
            accessibilityRole="tab"
            accessibilityState={{ selected: aktif }}
            onPress={() => onSec(t.anahtar)}
            style={[s.sekme, aktif && s.sekmeAktif]}>
            <Text style={[s.sekmeMetin, aktif && s.sekmeMetinAktif]}>{t.etiket}</Text>
            {t.rozet ? (
              <View style={s.sekmeRozet}>
                <Text style={s.sekmeRozetMetin}>{t.rozet}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  rozet: { height: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  rozetMetin: { fontFamily: yazi.ekstra, fontSize: 12 },
  dugme: { height: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dugmeBuyuk: { height: 40, paddingHorizontal: 16, borderRadius: 20 },
  dugmeVurgu: { backgroundColor: yCalisma.vurgu },
  dugmeCerceve: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: yCalisma.cizgi },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  dugmeMetinBuyuk: { fontSize: 14 },
  basili: { opacity: 0.7 },
  baglanti: { fontFamily: yazi.kalin, fontSize: 13, color: yCalisma.lacivert },
  ustEtiket: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: yCalisma.ikincil },
  sekmeler: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, borderBottomWidth: 1, borderBottomColor: yCalisma.cizgi },
  sekme: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 10, borderBottomWidth: 3, borderBottomColor: 'transparent', marginBottom: -1 },
  sekmeAktif: { borderBottomColor: yCalisma.metin },
  sekmeMetin: { fontFamily: yazi.yari, fontSize: 15, color: yCalisma.ikincil },
  sekmeMetinAktif: { fontFamily: yazi.ekstra, color: yCalisma.metin },
  sekmeRozet: { backgroundColor: yCalisma.vurgu, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 },
  sekmeRozetMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: yCalisma.metin },
});
