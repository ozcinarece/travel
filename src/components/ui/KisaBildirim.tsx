import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';

import { t } from '@/i18n';
import { bosluk, renk, yazi } from '@/theme';
import { SURE, bildirimCikisi, bildirimGirisi, useHareketiAzalt } from '@/ui/hareket';

/**
 * #921 KK1: her bildirimin (toast, geri al bandı) kabı. Alttan 220 ms'de yavaşlayarak girer, 180 ms'de solarak çıkar
 * (Reanimated, UI iş parçacığında); hareketi azaltta yalnız kısa solma. Bildirim ekrandan kalkınca (koşullu çizim) çıkış oynar.
 * Stil Reanimated animasyonlu stili de alabilir (#961 KK2: alt boşluk kayarak değişir).
 */
export function BildirimKatmani(p: ComponentProps<typeof Animated.View>) {
  const azalt = useHareketiAzalt();
  // #939 KK3: bir bildirim kalkarken yerine yenisi gelirse ikisi 180 ms üst üste görünmez: yeni olan, eskisinin çıkışı
  // bitince girer. Karar ilk çizimde verilir ve sabit kalır.
  const [gecikme] = useState(bildirimGecikmesi);
  const kimlik = useRef({});
  useLayoutEffect(() => {
    const k = kimlik.current;
    cizilenBildirimler.add(k);
    return () => {
      cizilenBildirimler.delete(k);
      sonCikis = Date.now();
    };
  }, []);
  return <Animated.View {...p} entering={bildirimGirisi(azalt, gecikme)} exiting={bildirimCikisi()} />;
}

/** #939 KK3: çizili bildirim katmanları ve son kalkanın zamanı (çıkışı 180 ms sürer). */
const cizilenBildirimler = new Set<object>();
let sonCikis = -Infinity;

/**
 * #939 KK3: yeni bildirimin giriş gecikmesi (ms). Çizili bir bildirim varsa (aynı çizimde kalkıyor olabilir) bir çıkış süresi;
 * az önce kalkan varsa çıkışının kalan süresi; yoksa 0.
 */
export function bildirimGecikmesi(): number {
  if (cizilenBildirimler.size > 0) return SURE.bildirimCikis;
  return Math.max(0, Math.ceil(SURE.bildirimCikis - (Date.now() - sonCikis)));
}

/** Ekranın altında 3 sn görünen kısa bildirim ("Gezi silindi"); dokunmayı engellemez, ekran okuyucu okur. */
export function KisaBildirim({ metin, alt = 24 }: { metin: string | null; alt?: number }) {
  if (!metin) return null;
  return (
    <BildirimKatmani style={[s.kap, { bottom: alt }]} pointerEvents="none" accessibilityLiveRegion="polite">
      <Text style={s.metin}>{metin}</Text>
    </BildirimKatmani>
  );
}

/**
 * Ekranın kendi bildirimi: `goster(metin)` 3 sn gösterir.
 *
 * #607 KK5: bildirimin yerinde geri al bandı varken (`askida(true)`) gelen bildirim kaybolmaz; bant kapanınca (`askida(false)`)
 * 3 sn gösterilir. Bant açıldığında ekranda olan bildirim de bekler, bant kapanınca baştan 3 sn. Bekleyen birden çoksa sonuncusu.
 */
export function useKisaBildirim() {
  const [metin, setMetin] = useState<string | null>(null);
  const zaman = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askidaRef = useRef(false);
  const gorunen = useRef<string | null>(null);
  const bekleyen = useRef<string | null>(null);
  const baslat = useCallback((m: string) => {
    if (zaman.current) clearTimeout(zaman.current);
    gorunen.current = m;
    setMetin(m);
    zaman.current = setTimeout(() => {
      zaman.current = null;
      gorunen.current = null;
      setMetin(null);
    }, 3000);
  }, []);
  const goster = useCallback(
    (m: string) => {
      if (askidaRef.current) bekleyen.current = m;
      else baslat(m);
    },
    [baslat],
  );
  const askida = useCallback(
    (a: boolean) => {
      if (askidaRef.current === a) return;
      askidaRef.current = a;
      if (a) {
        // Bant, görünen bildirimin yerine geçer: süresi bant arkasında dolmasın.
        if (gorunen.current) {
          bekleyen.current = gorunen.current;
          if (zaman.current) clearTimeout(zaman.current);
          zaman.current = null;
          gorunen.current = null;
          setMetin(null);
        }
        return;
      }
      const m = bekleyen.current;
      bekleyen.current = null;
      if (m) baslat(m);
    },
    [baslat],
  );
  useEffect(
    () => () => {
      if (zaman.current) clearTimeout(zaman.current);
    },
    [],
  );
  return { metin, goster, askida };
}

/** #607 KK5: bildirimin yerinde bant çizildiği sürece bildirimi beklet (`useKisaBildirim().askida`). */
export function useBantVarkenBeklet(askida: (a: boolean) => void, bantGorunur: boolean) {
  useEffect(() => askida(bantGorunur), [askida, bantGorunur]);
}

/**
 * Seyahat içinden silince (sahip) ya da açık seyahat başkası tarafından silinince ekran `bildirim` parametresiyle açılır;
 * parametre 3 sn sonra temizlenir.
 */
export function useGelenBildirim(): string | null {
  const parametre = useLocalSearchParams<{ bildirim?: string }>();
  const metin = parametre.bildirim === 'silindi' ? t('seyahatler.silindi') : parametre.bildirim === 'silinmis' ? t('seyahatler.silinmis') : null;
  useEffect(() => {
    if (!metin) return;
    const z = setTimeout(() => router.setParams({ bildirim: undefined }), 3000);
    return () => clearTimeout(z);
  }, [metin]);
  return metin;
}

const s = StyleSheet.create({
  kap: {
    position: 'absolute',
    left: bosluk.kenar,
    right: bosluk.kenar,
    alignItems: 'center',
  },
  metin: {
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: renk.metin,
    color: renk.zemin,
    fontFamily: yazi.ekstra,
    fontSize: 13,
  },
});
