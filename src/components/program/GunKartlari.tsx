import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import { AYLAR, AYLAR_KISA, GUNLER, GUNLER_KISA, haftaGunu, parcala } from '@/lib/takvim';
import type { Durak, Gun } from '@/lib/tipler';
import { bosluk, gunRengi, kose, renk, yazi } from '@/theme';

type Props = {
  gunler: Gun[];
  duraklar: Durak[];
  seciliId: string | undefined;
  /** Bugünün indeksi (aktif seyahatte tarih turuncu). */
  bugunIndex?: number | null;
  onSec: (id: string) => void;
  /** Uzun basma: gün menüsü (#905 KK1; "Bu günü kaldır"). */
  onUzunBas?: (gun: Gun) => void;
  onEkle?: () => void;
  ekleniyor?: boolean;
};

/** "Pzt 12 Eki" */
export function kisaGunTarihi(tarih: string): string {
  const { ay, gun } = parcala(tarih);
  return `${GUNLER_KISA[haftaGunu(tarih)]} ${gun} ${AYLAR_KISA[ay - 1]}`;
}

/** #55 §D12: kısa gün adı — tarihli "Cum 16 Eki", tarihsiz "1. gün" (panel başlığı). */
export function gunEtiketKisa(gun: Gun): string {
  return gun.date ? kisaGunTarihi(gun.date) : t('program.gunSec', { n: gun.index });
}

/** #55 §D12: uzun gün adı — tarihli "Cuma, 16 Ekim", tarihsiz "1. gün" (başlık alt satırı). */
export function gunEtiketUzun(gun: Gun): string {
  if (!gun.date) return t('program.gunSec', { n: gun.index });
  const { ay, gun: g } = parcala(gun.date);
  return `${GUNLER[haftaGunu(gun.date)]}, ${g} ${AYLAR[ay - 1]}`;
}

/** #1439 KK1 (kanvas `Plan_v13_Gun` / `Plan_v13_Genel`): gün haritası başlığı — tarihli "Cmt 26 Aralık" (kısa gün, virgülsüz),
 * tarihsiz "1. gün". */
export function gunEtiketBaslik(gun: Gun): string {
  if (!gun.date) return t('program.gunSec', { n: gun.index });
  const { ay, gun: g } = parcala(gun.date);
  return `${GUNLER_KISA[haftaGunu(gun.date)]} ${g} ${AYLAR[ay - 1]}`;
}

/** #1439 KK4: başlığın ekran okuyucu metni — tam gün adıyla "Cumartesi 26 Aralık"; tarihsiz "1. gün". */
export function gunEtiketOkunur(gun: Gun): string {
  if (!gun.date) return t('program.gunSec', { n: gun.index });
  const { ay, gun: g } = parcala(gun.date);
  return `${GUNLER[haftaGunu(gun.date)]} ${g} ${AYLAR[ay - 1]}`;
}

/** #55 §D12: hücre — tarihli üstte "Cum 16", altta "Eki"; tarihsiz üstte "1. gün", altta "5 durak" / "boş". */
export function gunHucresi(gun: Gun, durakSayisi: number): { ust: string; alt: string } {
  if (gun.date) {
    const { ay, gun: g } = parcala(gun.date);
    return { ust: `${GUNLER_KISA[haftaGunu(gun.date)]} ${g}`, alt: AYLAR_KISA[ay - 1] };
  }
  return { ust: t('program.gunSec', { n: gun.index }), alt: durakSayisi > 0 ? t('gunler.durakSayisi', { n: durakSayisi }) : t('gunler.bosKisa') };
}

/**
 * #53 §4 → #140 (kanvas 10): gün seçici — ayrı beyaz çipler (40 px, köşe 12, gölge) yatay şeritte: "Cum 16" / "1. gün".
 * Seçili gün kendi renginde dolu (yazı beyaz); diğerlerinde durak varsa gün rengi nokta, boş günün yazısı soluk.
 * Sonda "+" (gün ekle); uzun bas → gün menüsü ("Bu günü kaldır"). Bugünün çipinde altı çizili tarih.
 */
export function GunKartlari({ gunler, duraklar, seciliId, bugunIndex, onSec, onUzunBas, onEkle, ekleniyor }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.icerik} keyboardShouldPersistTaps="handled" style={s.serit}>
      {gunler.map((g) => {
        const aktif = g.id === seciliId;
        const rengi = gunRengi(g.index);
        const n = duraklar.filter((d) => d.day_id === g.id).length;
        const hucre = gunHucresi(g, n);
        return (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityState={{ selected: aktif }}
            accessibilityLabel={`${t('program.gunSec', { n: g.index })} · ${t('gunler.durakSayisi', { n })}`}
            onPress={() => onSec(g.id)}
            onLongPress={onUzunBas ? () => onUzunBas(g) : undefined}
            // #1018 KK7: uzun basmanın açtığı gün menüsü ekran okuyucuya ayrı eylem olarak duyurulur.
            accessibilityActions={onUzunBas ? [{ name: 'longpress', label: t('gunMenusu.eylem') }] : undefined}
            onAccessibilityAction={onUzunBas ? (e) => e.nativeEvent.actionName === 'longpress' && onUzunBas(g) : undefined}
            style={({ pressed }) => [s.cip, s.golge, aktif && { backgroundColor: rengi }, pressed && { opacity: 0.85 }]}>
            {!aktif && n > 0 ? <View style={[s.nokta, { backgroundColor: rengi }]} /> : null}
            <Text style={[s.metin, aktif ? { color: renk.zemin } : n === 0 && s.soluk, g.index === bugunIndex && s.bugun]}>{hucre.ust}</Text>
          </Pressable>
        );
      })}
      {onEkle ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('gunler.gunEkle')} disabled={ekleniyor} onPress={onEkle} style={({ pressed }) => [s.cip, s.golge, s.arti, pressed && { opacity: 0.85 }]}>
          <Ikon ad="yeni" boyut={18} renk={renk.ana} kalinlik={2.6} />
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  // HaritaEkrani üst katmanı 20 px iç boşluklu; şerit kenardan kenara kayar.
  serit: { marginHorizontal: -bosluk.kenar, flexGrow: 0 },
  icerik: { flexDirection: 'row', gap: 6, paddingHorizontal: bosluk.kenar, paddingBottom: 10 },
  golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 4 },
  cip: { height: 40, paddingHorizontal: 12, borderRadius: kose.alan, backgroundColor: renk.zemin, flexDirection: 'row', alignItems: 'center', gap: 6 },
  nokta: { width: 8, height: 8, borderRadius: 4 },
  metin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  soluk: { color: renk.ikincil },
  bugun: { textDecorationLine: 'underline' },
  arti: { width: 40, paddingHorizontal: 0, justifyContent: 'center' },
});
