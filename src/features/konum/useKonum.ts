// #42 KK7 / #43 KK4: kullanıcı konumu (ön plan izni; arka plan izni v1'de istenmez). Yalnız seyahat gününde.
// #242: izin sayfa açılınca istenmez; yalnız okunur. Sistem penceresi yalnız `iste()` ile (Bugün kartındaki "Konuma izin ver")
// açılır; reddedilmişse `ayarlariAc()` Ayarlar'a götürür. Uygulama ön plana dönünce izin yeniden okunur (Ayarlar'dan dönüş).
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import type { Konum } from '@/components/harita/tipler';
import { mesafeM } from '@/components/harita/geo';

/** `bekliyor`: izin henüz okunmadı (satır gösterilmez). `sorulmadi`: sistem penceresi hiç açılmadı. */
export type KonumIzni = 'bekliyor' | 'sorulmadi' | 'verildi' | 'reddedildi';

/** "Bir durağın içinde" sayılan yarıçap (metre). #140 KK9: 60 → 100 m. */
export const DURAK_YARICAPI_M = 100;

/**
 * #242: expo-location izin durumu → uygulamanın izin hali. Android'de ilk retten sonra `canAskAgain` true kalır; sistem
 * penceresi bir kez daha açılabildiği için bu hal `sorulmadi` sayılır ("Konuma izin ver"). Yeniden sorulamıyorsa Ayarlar.
 */
export function izinHali(status: string | undefined, canAskAgain?: boolean): KonumIzni {
  if (status === 'granted') return 'verildi';
  if (status === 'undetermined') return 'sorulmadi';
  if (status === 'denied' && canAskAgain === true) return 'sorulmadi';
  return 'reddedildi';
}

export function konumAyarlariniAc(): void {
  Linking.openSettings().catch(() => undefined);
}

export function useKonum(aktif: boolean): { konum: Konum | null; izin: KonumIzni; iste: () => void; ayarlariAc: () => void } {
  const [konum, setKonum] = useState<Konum | null>(null);
  const [izin, setIzin] = useState<KonumIzni>('bekliyor');
  const bagli = useRef(true);
  useEffect(() => {
    bagli.current = true;
    return () => {
      bagli.current = false;
    };
  }, []);

  // KK1 · KK3: izin yalnız okunur (pencere açılmaz); uygulama ön plana dönünce yeniden okunur.
  useEffect(() => {
    if (!aktif) return;
    let iptal = false;
    const oku = () => {
      Location.getForegroundPermissionsAsync()
        .then((r) => {
          if (!iptal) setIzin(izinHali(r.status, r.canAskAgain));
        })
        .catch(() => {
          if (!iptal) setIzin('reddedildi');
        });
    };
    oku();
    const abone = AppState.addEventListener('change', (h) => {
      if (h === 'active') oku();
    });
    return () => {
      iptal = true;
      abone.remove();
    };
  }, [aktif]);

  const verildi = izin === 'verildi';
  useEffect(() => {
    if (!aktif || !verildi) return;
    let abonelik: Location.LocationSubscription | null = null;
    let iptal = false;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 15, timeInterval: 10_000 }, (p) =>
      setKonum({ lat: p.coords.latitude, lng: p.coords.longitude }),
    )
      .then((a) => {
        if (iptal) a.remove();
        else abonelik = a;
      })
      .catch(() => undefined);
    return () => {
      iptal = true;
      abonelik?.remove();
    };
  }, [aktif, verildi]);

  // KK1: sistem penceresi yalnız bu çağrıyla açılır.
  const iste = useCallback(() => {
    Location.requestForegroundPermissionsAsync()
      .then((r) => {
        if (bagli.current) setIzin(izinHali(r.status, r.canAskAgain));
      })
      .catch(() => {
        if (bagli.current) setIzin('reddedildi');
      });
  }, []);

  return { konum: aktif && verildi ? konum : null, izin, iste, ayarlariAc: konumAyarlariniAc };
}

/**
 * Kullanıcının 100 m içindeki en yakın durağı (kimlik); yoksa null. Çağıran yalnız tamamlanmamış (ve atlanmamış) durakları
 * verir: birbirine yakın duraklarda geçilmiş durakta "Buradasın" takılı kalmaz.
 */
export function yakinDurakId(konum: Konum | null, duraklar: { id: string; konum: Konum | null }[]): string | null {
  if (!konum) return null;
  let enYakin: { id: string; m: number } | null = null;
  for (const d of duraklar) {
    // #318: koordinatı boşalmış durakta "buradasın" algılanmaz.
    if (!d.konum) continue;
    const m = mesafeM(konum, d.konum);
    if (m <= DURAK_YARICAPI_M && (!enYakin || m < enYakin.m)) enYakin = { id: d.id, m };
  }
  return enYakin?.id ?? null;
}
