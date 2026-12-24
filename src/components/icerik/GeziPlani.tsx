// #97 B → #143 → #408 KK3 (UX önerileri kanvası `Sayfa_v6_HazirGezi_Harita` · `Sayfa_v5_HazirGezi_Kayik`): hazır gezinin
// Plan sekmesi. Bütün günler alt alta; her günün başında (#680 KK1: ilki de) "2. gün · Sazova ve Porsuk" (17/800) ve sağda
// "6 durak". Durak satırı: gün renginde 24 px numara dairesi (#310 yeni gün
// renkleri), 52 px foto ya da kamera, ad (15/700), "tür · süre" (13), sağda ince "+" ya da tik (`InceEkle`). Satırlar arasında
// 2 × 16 px çizgi ve "6 dk yürüyüş" / "12 dk araçla" (12). #192: süreler gerçek yoldan (gezi_rota_onbellek; gün başına bir kez
// hesaplanır, 30 gün saklanır); yol gelene kadar kestirim. Mini harita, gün çipleri ve gün özeti kalktı (harita üstte, KK1).
import { Foto } from '@/components/ui/Foto';
import { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { InceEkle, Kamera } from '@/components/ortak/YerSatiri';
import type { IcerikCanli } from '@/features/icerik/fotolar';
import { geziGunOzeti } from '@/features/icerik/gezi';
import { useGeziRotasi } from '@/features/icerik/geziRota';
import { t } from '@/i18n';
import { kategoriEtiketi, sureMetni } from '@/lib/kategori';
import { okunurSure } from '@/lib/okunur';
import type { GeziDetay, GeziDuragi, GeziGunu } from '@/lib/tipler';
import { anaV5, renk, yazi, yeniGunRengi } from '@/theme';

type Props = {
  gezi: GeziDetay;
  canli: Map<string, IcerikCanli> | undefined;
  listede: (d: GeziDuragi) => boolean;
  mesgulId: string | null;
  onDurakEkle: (d: GeziDuragi) => void;
  /** #388 KK5 (kanvas 23c): bağlantı yokken + / ✓ pasif (%40). */
  eklePasif?: boolean;
  /** Satıra dokunuldu (mekan rehberi). */
  onDurak?: (d: GeziDuragi) => void;
  /** #680 KK1: günün başlığının listedeki yeri (gün sırası `gezi_gunleri` dizinidir); gün hapı listeyi oraya kaydırır. */
  onGunY?: (gunDizini: number, y: number) => void;
  /** #702: günün başlık metni; gün hapından sonra ekran okuyucu odağı buraya taşınır. */
  onGunBaslik?: (gunDizini: number, baslik: Text | null) => void;
};

const WEB_ODAKLANIR = Platform.OS === 'web' ? ({ tabIndex: -1 } as object) : {};

export function GeziPlani({ gezi, onGunY, onGunBaslik, ...p }: Props) {
  return (
    <View style={s.kap}>
      {gezi.gezi_gunleri.map((g, i) => (
        <View key={g.id} onLayout={onGunY ? (e) => onGunY(i, e.nativeEvent.layout.y) : undefined}>
          <GunBolumu gun={g} {...p} baslikRef={onGunBaslik ? (b) => onGunBaslik(i, b) : undefined} />
        </View>
      ))}
    </View>
  );
}

function GunBolumu({
  gun,
  canli,
  listede,
  mesgulId,
  onDurakEkle,
  eklePasif,
  onDurak,
  baslikRef,
}: Omit<Props, 'gezi' | 'onGunY' | 'onGunBaslik'> & { gun: GeziGunu; baslikRef?: (b: Text | null) => void }) {
  const { rotalar } = useGeziRotasi(gun);
  const ozet = useMemo(() => geziGunOzeti(gun.gezi_duraklari, rotalar), [gun, rotalar]);
  const rengi = yeniGunRengi(gun.sira);
  return (
    <View>
      <View style={s.gunBaslik}>
        {/* #702: web'de odak alabilsin (sekme sırasına girmeden). */}
        <Text ref={baslikRef} style={s.gunAd} accessibilityRole="header" numberOfLines={1} {...WEB_ODAKLANIR}>
          {`${t('gezi.gunKisa', { n: gun.sira })}${gun.baslik ? ` · ${gun.baslik}` : ''}`}
        </Text>
        <Text style={s.gunSayi}>{t('gezi.v6.gunDurak', { n: gun.gezi_duraklari.length })}</Text>
      </View>
      {gun.gezi_duraklari.map((d, i) => {
        const c = canli?.get(d.id);
        const dk = i > 0 ? ozet.bacakDk[i - 1] : undefined;
        const meta = `${kategoriEtiketi(d.kategori)} · ${sureMetni(d.sure_dk)}`;
        const icinde = listede(d);
        const mesgul = mesgulId === d.id;
        const eylemVar = !!c?.place_id && !mesgul && !eklePasif;
        const bacakMetni = (): string => {
          if (dk === null) return t('gezi.yolBilinmiyor');
          const n = ozet.bacakKestirim[i - 1] ? t('gezi.tahmini', { n: dk ?? 0 }) : (dk ?? 0);
          return t(ozet.bacakMod[i - 1] === 'DRIVE' ? 'gezi.arac' : 'gezi.yuruyus', { n });
        };
        return (
          <View key={d.id}>
            {i > 0 ? (
              // #205 Parça 1: bir ucu konumsuz bacak — süre yok, "Yol süresi bilinmiyor".
              // #725 KK2: kestirimli bacak "~12 dk yürüyüş" ekran okuyucuda "yaklaşık 12 dakika yürüyüş" (görünen metin aynı).
              <View style={s.bacak} testID={dk === null ? 'gezi-bacak-bilinmiyor' : undefined} accessible accessibilityLabel={okunurSure(bacakMetni())}>
                <View style={s.bacakCizgi} />
                <Text style={s.bacakMetin}>{bacakMetni()}</Text>
              </View>
            ) : null}
            {/* #172 KK7: satır DB'den çizilir; panel için yalnız Google kimliği gerekir. #443 (YerSatiri gibi): iOS'ta satırın
                içindeki "+" ayrı odak almaz; ekle / çıkar satırın erişilebilirlik eylemi. Kimlik yoksa satır yine dokunulur, eylem yok. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${d.ad}, ${meta}`}
              accessibilityState={{ selected: icinde, busy: mesgul }}
              accessibilityHint={eklePasif ? t('ekleme.baglantiYokIpucu') : undefined}
              accessibilityActions={eylemVar ? [{ name: 'ekle', label: icinde ? t('ilOneri.eylemCikar') : t('ilOneri.eylemEkle') }] : undefined}
              onAccessibilityAction={(e) => {
                if (eylemVar && e.nativeEvent.actionName === 'ekle') onDurakEkle(d);
              }}
              disabled={!onDurak}
              onPress={() => onDurak?.(d)}
              style={({ pressed }) => [s.satir, pressed && { opacity: 0.85 }]}>
              <View style={[s.numara, { backgroundColor: rengi }]}>
                <Text style={s.numaraMetin}>{i + 1}</Text>
              </View>
              <View style={s.foto}>{c?.foto_uri ? <Foto source={{ uri: c.foto_uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Kamera />}</View>
              <View style={s.metin}>
                <Text style={s.ad} numberOfLines={1}>
                  {d.ad}
                </Text>
                <Text style={s.meta} numberOfLines={1}>
                  {meta}
                </Text>
              </View>
              <View style={s.dugmeAlani}>
                <InceEkle listede={icinde} mesgul={mesgul} pasif={eklePasif} ipucu={eklePasif ? t('ekleme.baglantiYokIpucu') : undefined} onPress={() => onDurakEkle(d)} />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { paddingTop: 8 },
  gunBaslik: { paddingTop: 16, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  gunAd: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  gunSayi: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  numara: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  numaraMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  foto: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  metin: { flex: 1, minWidth: 0, gap: 1 },
  ad: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  meta: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  // 32 px ince "+" 44 px dokunma alanında; görünür kenar satırın sağına hizalı.
  dugmeAlani: { width: 44, height: 44, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  // Kanvas: 24 px numaranın ortasından 2 × 16 px çizgi (11 px içeride), yazı 22 px sağında.
  bacak: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingLeft: 11 },
  bacakCizgi: { width: 2, height: 16, backgroundColor: anaV5.cizgi },
  bacakMetin: { fontFamily: yazi.normal, fontSize: 12, color: anaV5.ikincil },
});
