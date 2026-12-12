// #903 KK1 (UX önerileri kanvası `YerEkle_v31_GuneYerlestir`, not `nHata31`): gün bağlamı olmadan eklenen yerden sonra alttan
// koyu bildirim. Üst satır: Mandalina tik dairesi (22) + "{ad} listene eklendi" (15, ad kalın) + "Geri al" (14/800 Mandalina).
// "Hangi güne koyalım?" (13/700), gün kutuları (52 yükseklik, köşe 14, 1,5 çizgi; gün rengi 8 nokta + "N. gün" 14/800, alt satır
// "N durak" ya da "boş" 11/700). Önerilen gün 2 pt turuncu çerçeve ve "önerilen · …". En altta "Şimdilik listede kalsın".
// Kutuya dokununca o güne eklenir: bildirim "2. güne eklendi" olur ve kapanır. 6 sn dokunulmazsa kapanır (yer listede kalır).
// 4'ten fazla günde kutular yatay kayar (dördü sığacak genişlikte).
// #927 KK1: gün kutularına dokunurken ya da yatay kaydırırken 6 sn sayacı durur; parmak kalkınca baştan başlar.
// #927 KK3: web'de metinler `aria-live="polite"` bölgesinde (native'de duyuru `useOlayDuyurusu` ile).
// #961 KK2 · #976 KK1: yalnız `kayma` (sohbette fotoğraf Geri al bandı açılıp kapanınca 60 → 0) #921 liste süresiyle (`SURE.liste`,
// 200 ms, yavaşlayarak) kayar; hareketi azaltta anında. `alt` (klavye, yazı alanı yüksekliği) değişince bildirim anında yerine
// gelir, yazı alanına binmez.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Ikon } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import { YERLESTIR_BILDIRIMI_MS, YERLESTIRILDI_MS, type YerlestirmeKutusu } from '@/features/yerler/gunBaglami';
import type { Gun } from '@/lib/tipler';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { gunRengi, guneYerlestirV31 as r, yazi } from '@/theme';
import { SURE, useHareketiAzalt, zamanlama } from '@/ui/hareket';

type Props = {
  ad: string;
  kutular: YerlestirmeKutusu[];
  onerilenId: string | null;
  /** Güne konulduysa o günün sırası ("2. güne eklendi"); yoksa null. */
  eklenenGun: number | null;
  /** Her yeni eklemede değişir (arka arkaya eklemede tek bildirim son yerle güncellenir; süre yeniden başlar). */
  olay: unknown;
  mesgul: boolean;
  onSec: (g: Gun) => void;
  onGeriAl: () => void;
  /** "Şimdilik listede kalsın", 6 sn zaman aşımı ve "eklendi"den sonra kapanış. */
  onKapat: () => void;
  /** Ekranın altından (sekme çubuğunun üstünde) boşluk; değişince anında uygulanır. */
  alt?: number;
  /** `alt`'ın üstüne ek boşluk (sohbette fotoğraf Geri al bandı); değişince kayar (#976 KK1). */
  kayma?: number;
};

/** Ekran okuyucu açıkken "N. güne eklendi" duyurusunun okunabilmesi için. */
export const YERLESTIRILDI_OKUYUCU_MS = 5000;
/** "Geri al" (14 pt yazı, ~19 pt) dokunma alanı ≥ 44 pt; görünen düzen kanvastaki gibi kalır. */
const GERI_AL_PAYI = { top: 13, bottom: 13, left: 12, right: 12 };
/** Bildirimin yazı alanından (ve ekran kenarlarından) boşluğu; sohbet de aynı kaynaktan okur (#991 KK2). */
export const BILDIRIM_BOSLUGU = 12;
const KENAR = BILDIRIM_BOSLUGU;
const IC = 14;
const ARA = 8;

/** Kutunun alt satırı: "3 durak" / "boş"; önerilende "önerilen · …". */
export function kutuAltMetni(k: YerlestirmeKutusu, onerilen: boolean): string {
  const alt = k.durakSayisi > 0 ? t('guneYerlestir.durak', { n: k.durakSayisi }) : t('guneYerlestir.bos');
  return onerilen ? `${t('guneYerlestir.onerilen')} · ${alt}` : alt;
}

export function GuneYerlestirBildirimi({ ad, kutular, onerilenId, eklenenGun, olay, mesgul, onSec, onGeriAl, onKapat, alt = KENAR, kayma = 0 }: Props) {
  const { width } = useWindowDimensions();
  const azalt = useHareketiAzalt();
  // #961 KK2: ilk çizimde yerinde (giriş hareketi `BildirimKatmani`'nda); sonraki `kayma` değişimleri kayar. #976 KK1: `alt`
  // (klavye, yazı alanı) anında.
  const altDeger = useSharedValue(alt);
  const kaymaDeger = useSharedValue(kayma);
  useEffect(() => {
    altDeger.set(alt);
  }, [alt, altDeger]);
  // Yalnız `kayma` gerçekten değişince hareket kurulur (`alt` değişip yeniden çizilince değil).
  const oncekiKayma = useRef(kayma);
  useEffect(() => {
    if (oncekiKayma.current === kayma) return;
    oncekiKayma.current = kayma;
    kaymaDeger.set(azalt ? kayma : withTiming(kayma, zamanlama(SURE.liste)));
  }, [kayma, azalt, kaymaDeger]);
  const altStil = useAnimatedStyle(() => ({ bottom: altDeger.get() + kaymaDeger.get() }));
  const kapat = useRef(onKapat);
  useEffect(() => {
    kapat.current = onKapat;
  }, [onKapat]);
  // Ekran okuyucu açıkken 6 sn kapanma yok (kullanıcı kutulara ulaşmadan kapanmasın); "eklendi" de daha uzun kalır.
  const [okuyucu, setOkuyucu] = useState(false);
  useEffect(() => {
    let canli = true;
    // `Sekme.tsx` (#838) gibi: okunamazsa kapalı say.
    Promise.resolve()
      .then(() => AccessibilityInfo.isScreenReaderEnabled())
      .then(
        (v) => {
          if (canli) setOkuyucu(!!v);
        },
        () => undefined,
      );
    const abone = AccessibilityInfo.addEventListener?.('screenReaderChanged', (v: boolean) => setOkuyucu(v));
    return () => {
      canli = false;
      abone?.remove();
    };
  }, []);
  // #927 KK1: kutulara dokunma ya da yatay kaydırma sürerken 6 sn sayacı durur; parmak kalkınca (kaydırmanın savrulması da
  // bitince) süre baştan başlar.
  // Duraklama bu bildirime (`olay` + hal) bağlı: yeni yer gelir ya da hal değişirse kalan bir dokunma/kaydırma süreyi kilitlemez.
  const anahtar = `${String(olay)}:${eklenenGun ?? ''}`;
  const [dokunuyor, setDokunuyor] = useState<string | null>(null);
  const [kayiyor, setKayiyor] = useState<string | null>(null);
  const durdu = eklenenGun === null && (dokunuyor === anahtar || kayiyor === anahtar);
  // 6 sn dokunulmazsa kapanır; güne konunca kısa süre "N. güne eklendi" görünür, sonra kapanır. Yeni eklemede süre baştan.
  // Atama sürerken (mesgul) süre işlemez.
  useEffect(() => {
    if (mesgul || durdu) return;
    if (eklenenGun === null && okuyucu) return;
    const z = setTimeout(() => kapat.current(), eklenenGun === null ? YERLESTIR_BILDIRIMI_MS : okuyucu ? YERLESTIRILDI_OKUYUCU_MS : YERLESTIRILDI_MS);
    return () => clearTimeout(z);
  }, [olay, eklenenGun, mesgul, okuyucu, durdu]);
  const dokunmaOlaylari = {
    onTouchStart: () => setDokunuyor(anahtar),
    onTouchEnd: () => setDokunuyor(null),
    onTouchCancel: () => setDokunuyor(null),
  };
  const listeMetni = t('guneYerlestir.listeneEklendi', { ad });
  const ust = eklenenGun === null ? listeMetni : t('guneYerlestir.eklendi', { n: eklenenGun });
  useOlayDuyurusu(eklenenGun === null ? `${listeMetni}. ${t('guneYerlestir.soru')}` : ust, `${String(olay)}:${eklenenGun ?? ''}`);
  const kayar = kutular.length > 4;
  const kutuGenisligi = (width - 2 * KENAR - 2 * IC - 3 * ARA) / 4;
  const kutuListesi = kutular.map((k) => {
    const onerilen = k.gun.id === onerilenId;
    const altMetin = kutuAltMetni(k, onerilen);
    const gunMetni = t('guneYerlestir.gun', { n: k.gun.index });
    return (
      <Pressable
        key={k.gun.id}
        accessibilityRole="button"
        accessibilityLabel={`${gunMetni}, ${altMetin.replace(' · ', ', ')}`}
        accessibilityState={{ disabled: mesgul }}
        disabled={mesgul}
        onPress={() => onSec(k.gun)}
        style={({ pressed }) => [s.kutu, kayar ? { width: kutuGenisligi } : s.kutuEsnek, onerilen && s.kutuOnerilen, pressed && { opacity: 0.8 }]}>
        <View style={s.kutuUst}>
          <View style={[s.nokta, { backgroundColor: gunRengi(k.gun.index) }]} />
          <Text style={s.kutuGun} numberOfLines={1}>
            {gunMetni}
          </Text>
        </View>
        <Text style={[s.kutuAlt, onerilen && { color: r.onerilenAlt }]} numberOfLines={1}>
          {altMetin}
        </Text>
      </Pressable>
    );
  });
  return (
    // #1440: "N. güne eklendi" halinde düğme yok; bildirim dokunmayı geçirir (`KisaBildirim` gibi) — altındaki alt sayfa tutamağı
    // bu 2,5 sn içinde de sürüklenir. Soru halinde (Geri al, gün kutuları) dokunuşu kendisi alır.
    <BildirimKatmani style={[s.kap, altStil]} testID="gune-yerlestir-bildirimi" pointerEvents={eklenenGun === null ? 'auto' : 'none'}>
      <View style={s.ust}>
        <View style={s.tik}>
          <Ikon ad="tik" boyut={13} renk={r.tik} kalinlik={2.6} />
        </View>
        <Text style={s.ustMetin} numberOfLines={2} {...webCanliBolge}>
          {eklenenGun === null && listeMetni.startsWith(ad) ? (
            <>
              <Text style={s.ad}>{ad}</Text>
              {listeMetni.slice(ad.length)}
            </>
          ) : (
            ust
          )}
        </Text>
        {eklenenGun === null ? (
          <Pressable accessibilityRole="button" onPress={onGeriAl} hitSlop={GERI_AL_PAYI} disabled={mesgul}>
            <Text style={s.geriAl}>{t('guneYerlestir.geriAl')}</Text>
          </Pressable>
        ) : null}
      </View>
      {eklenenGun === null ? (
        <>
          <Text style={s.soru} {...webCanliBolge}>
            {t('guneYerlestir.soru')}
          </Text>
          <View testID="gune-yerlestir-kutular" {...dokunmaOlaylari}>
            {kayar ? (
              <ScrollView
                testID="gune-yerlestir-kayan"
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[s.kutular, { paddingHorizontal: IC }]}
                style={s.kayan}
                onScrollBeginDrag={() => setKayiyor(anahtar)}
                onScrollEndDrag={() => setKayiyor(null)}
                onMomentumScrollBegin={() => setKayiyor(anahtar)}
                onMomentumScrollEnd={() => setKayiyor(null)}>
                {kutuListesi}
              </ScrollView>
            ) : (
              <View style={s.kutular}>{kutuListesi}</View>
            )}
          </View>
          <Pressable accessibilityRole="button" onPress={onKapat} style={s.kalsin}>
            <Text style={s.kalsinMetin}>{t('guneYerlestir.kalsin')}</Text>
          </Pressable>
        </>
      ) : null}
    </BildirimKatmani>
  );
}

const s = StyleSheet.create({
  kap: { position: 'absolute', left: KENAR, right: KENAR, borderRadius: 20, backgroundColor: r.zemin, padding: IC, gap: 12, shadowColor: r.zemin, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 24, elevation: 10 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tik: { width: 22, height: 22, borderRadius: 11, backgroundColor: r.vurgu, alignItems: 'center', justifyContent: 'center' },
  ustMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 15, color: r.metin },
  ad: { fontFamily: yazi.kalin },
  geriAl: { fontFamily: yazi.ekstra, fontSize: 14, color: r.vurgu },
  soru: { fontFamily: yazi.kalin, fontSize: 13, color: r.ikincil },
  kayan: { marginHorizontal: -IC, flexGrow: 0 },
  kutular: { flexDirection: 'row', gap: ARA },
  kutu: { height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: r.kutuCizgi, alignItems: 'center', justifyContent: 'center', gap: 1 },
  kutuEsnek: { flex: 1 },
  kutuOnerilen: { borderWidth: 2, borderColor: r.onerilenCizgi },
  kutuUst: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nokta: { width: 8, height: 8, borderRadius: 4 },
  kutuGun: { fontFamily: yazi.ekstra, fontSize: 14, color: r.metin },
  kutuAlt: { fontFamily: yazi.kalin, fontSize: 11, color: r.ikincil },
  kalsin: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  kalsinMetin: { fontFamily: yazi.kalin, fontSize: 13, color: r.ikincil },
});
