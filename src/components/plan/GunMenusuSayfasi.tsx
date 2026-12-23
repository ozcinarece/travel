// #905 KK1 (UX önerileri kanvası `Plan_v31_GunKaldir`, not `nHata31`): gün detayının "Düzenle"si (ve genel bakışın ⋯ "Günü kaldır"ı,
// haritada gün çipine uzun basma) gün menüsünü sayfa olarak açar. Kanvas ölçüleri: perde %38 Gece; beyaz sayfa, üst köşeler 22, iç
// boşluk 10 16 34; tutamak 40 × 5 (#D5DAE5, alt 12); başlık satırı 10 pt gün rengi nokta + "N. gün · tarih" 20/800 (aralık 8);
// "K durak" 14 #5B6178 (2 0 8); satırlar 20 pt çizgi ikon (2,2) + 16/700 metin (aralık 14, dikey 15, alt çizgi 1 #E4E7EE):
// "Durakları başka güne taşı", kırmızı (#D93A3A) "Bu günü kaldır"; en altta 13 #5B6178 açıklama (üst 10). Vazgeç düğmesi yok:
// perdeye dokunma ya da aşağı çekme kapatır. "Güne ad ver" satırı yok: KK1'de "varsa mevcut"; uygulamada gün adı yok.
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { V7P_PERDE, v7pCekmece } from '@/components/program/SecimMenusu';
import { HareketliModal, useKapanisTutucu } from '@/components/ui/HareketliModal';
import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import { CekilenSayfa, modalKokuStili } from '@/components/ui/sayfaCekme';
import { t } from '@/i18n';
import { gunMenusuV31 as r, renk, yazi } from '@/theme';

type Props = {
  acik: boolean;
  baslik: string;
  /** Gün rengi (`gunRengi`). */
  renkNokta: string;
  durakSayisi: number;
  aciklama: string;
  /** Günde durak yoksa ya da başka gün yoksa pasif. */
  tasiPasif: boolean;
  /** KK2: 1 günlük gezide pasif (#1005 KK2: "Durakları başka güne taşı"nın ipucu da buna göre). */
  kaldirPasif: boolean;
  onTasi: () => void;
  onKaldir: () => void;
  onKapat: () => void;
  /** Modal tamamen kapandı (iOS `onDismiss`, #570 KK8: üstüne gün seçimi açılabilsin). */
  onKapandi?: () => void;
};

function Satir(p: { ikon: IkonAdi; metin: string; tehlike?: boolean; pasif: boolean; ipucu?: string; onPress: () => void }) {
  const renkSatir = p.tehlike ? r.kaldir : renk.metin;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={p.pasif}
      accessibilityState={p.pasif ? { disabled: true } : undefined}
      accessibilityHint={p.ipucu}
      onPress={p.onPress}
      style={({ pressed }) => [s.satir, pressed && { backgroundColor: renk.yuzey }, p.pasif && { opacity: 0.4 }]}>
      <Ikon ad={p.ikon} boyut={20} renk={renkSatir} kalinlik={2.2} />
      <Text style={[s.satirMetin, { color: renkSatir }]}>{p.metin}</Text>
    </Pressable>
  );
}

/** Sayfanın gösterdiği gün bilgisi (#939 KK2: kapanırken son açık hali tutulur). */
type Icerik = Pick<Props, 'baslik' | 'renkNokta' | 'durakSayisi' | 'aciklama' | 'tasiPasif' | 'kaldirPasif'>;

/** Pasif "Durakları başka güne taşı"nın sebebi: #1005 KK2 tek günlük gezide "Taşıyacak başka gün yok.", boş günde "Bu günde durak yok.". */
function tasiIpucu(p: Icerik): string | undefined {
  if (!p.tasiPasif) return undefined;
  if (p.kaldirPasif) return t('gunMenusu.duraklariTasiTekGun');
  return p.durakSayisi === 0 ? t('gunMenusu.duraklariTasiIpucu') : undefined;
}

export function GunMenusuSayfasi(p: Props) {
  // #939 KK2: kapanırken (200 ms solma) çağıranın boşalttığı gün yerine son açık günün başlığı, durak sayısı ve metni kalır.
  const { acik, baslik, renkNokta, durakSayisi, aciklama, tasiPasif, kaldirPasif } = p;
  const acikIcerik = useMemo<Icerik | null>(
    () => (acik ? { baslik, renkNokta, durakSayisi, aciklama, tasiPasif, kaldirPasif } : null),
    [acik, baslik, renkNokta, durakSayisi, aciklama, tasiPasif, kaldirPasif],
  );
  const g = useKapanisTutucu(acikIcerik).son ?? { baslik, renkNokta, durakSayisi, aciklama, tasiPasif, kaldirPasif };
  return (
    <HareketliModal visible={p.acik} onRequestClose={p.onKapat} onDismiss={p.onKapandi} perde={V7P_PERDE}>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={v7pCekmece.perde}>
          <Pressable style={StyleSheet.absoluteFill} onPress={p.onKapat} accessibilityLabel={t('genel.vazgec')} />
          <CekilenSayfa onKapat={p.onKapat} style={s.kutu}>
            <View style={s.tutamac} />
            <View style={s.baslikSatir}>
              <View style={[s.nokta, { backgroundColor: g.renkNokta }]} />
              <Text accessibilityRole="header" style={s.baslik} numberOfLines={2}>
                {g.baslik}
              </Text>
            </View>
            <Text style={s.alt}>{t('gunMenusu.durakSayisi', { n: g.durakSayisi })}</Text>
            <Satir
              ikon="duraklariTasi"
              metin={t('gunMenusu.duraklariTasi')}
              pasif={g.tasiPasif}
              ipucu={tasiIpucu(g)}
              onPress={p.onTasi}
            />
            <Satir ikon="cop" metin={t('gunMenusu.kaldir')} tehlike pasif={g.kaldirPasif} ipucu={g.kaldirPasif ? t('gunler.sonGun') : undefined} onPress={p.onKaldir} />
            <Text style={s.aciklama}>{g.aciklama}</Text>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  kutu: { backgroundColor: renk.zemin, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 34 },
  tutamac: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: r.tutamak, marginBottom: 12 },
  baslikSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nokta: { width: 10, height: 10, borderRadius: 5 },
  baslik: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 14, color: r.ikincil, paddingTop: 2, paddingBottom: 8 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: r.cizgi },
  satirMetin: { fontFamily: yazi.kalin, fontSize: 16 },
  aciklama: { fontFamily: yazi.normal, fontSize: 13, color: r.ikincil, paddingTop: 10 },
});
