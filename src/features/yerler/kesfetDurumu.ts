// #79 KK2: Keşfet'in ekran durumu SEYAHAT bazlı modül belleğinde tutulur — ekran yeniden kurulsa da (yığın, sekme, hızlı
// yenileme) filtre, seçili pin ve son görünür bölge aynı kalır; pinler aynı filtreyle süzülür, kamera aynı bölgeden açılır.
// Birikim (kesfetYukleme.birikimiAl) zaten seyahat bazlı; bu dosya onun yanına ekran durumunu koyar.
import { useCallback, useState } from 'react';

import type { HaritaBolgesi } from '@/components/harita/tipler';

import type { HafifYer } from './api';
import { VARSAYILAN_FILTRE, type Filtre } from './filtre';

/**
 * #29: önizleme kartındaki mekan — çip önerisinden, arama sonucundan ya da listedeki pinden. #317 KK4: `pin` haritadaki öneri
 * pinine dokunarak, `rehber` çekmecenin "Rehberden" listesinden açılan seçim (`yer_eklendi` olayının kaynağı).
 */
// #909: `harita` = haritada dokunulan Google yerinin kartındaki "Ayrıntı"dan açıldı (panelden eklemede olay kaynağı `harita`).
export type KesfetSecimi = { place_id: string; kaynak: 'oneri' | 'arama' | 'liste' | 'pin' | 'rehber' | 'harita' };

export type KesfetDurumu = {
  filtre: Filtre;
  secim: KesfetSecimi | null;
  /** Son görünür bölge (onRegionChangeComplete); ekran yeniden kurulunca harita buradan açılır. */
  bolge: HaritaBolgesi | null;
  /** #317 KK2: aramadan seçilen yer (pini); ekran yeniden kurulunca pin geri gelir. Yalnız bellekte (PRD §7). */
  aramaSonucu: HafifYer | null;
};

const durumlar = new Map<string, KesfetDurumu>();

/**
 * #915 KK6: bu oturumda "+ Ekle" ile çözülemeyen il satırlarının kimlikleri (`ilYeriniCoz` `bulunamayan`). Yalnız bellekte;
 * tekrar dokunuşta aynı Google isteği yeniden gitmez.
 */
export const cozulemeyenIlSatirlari = new Set<string>();

export function kesfetDurumunuAl(seyahatId: string): KesfetDurumu {
  let d = durumlar.get(seyahatId);
  if (!d) {
    // #164 KK3: açılış filtresi Turistik.
    d = { filtre: VARSAYILAN_FILTRE, secim: null, bolge: null, aramaSonucu: null };
    durumlar.set(seyahatId, d);
  }
  return d;
}

/** Testler için. */
export function kesfetDurumunuSifirla() {
  durumlar.clear();
  cozulemeyenIlSatirlari.clear();
}

type Guncelleme<T> = T | ((onceki: T) => T);

/**
 * `useState` gibi, ama değer seyahatin belleğine de yazılır: bileşen yeniden kurulunca son değerle başlar.
 * Aynı seyahatin başka bir bileşeni aynı anda aboneyse onu uyarmaz (Keşfet tek örnektir).
 */
export function useKesfetDurumu<K extends keyof KesfetDurumu>(seyahatId: string, alan: K): [KesfetDurumu[K], (v: Guncelleme<KesfetDurumu[K]>) => void] {
  const [deger, setDeger] = useState<KesfetDurumu[K]>(() => kesfetDurumunuAl(seyahatId)[alan]);
  const yaz = useCallback(
    (v: Guncelleme<KesfetDurumu[K]>) => {
      setDeger((onceki) => {
        const yeni = typeof v === 'function' ? (v as (o: KesfetDurumu[K]) => KesfetDurumu[K])(onceki) : v;
        kesfetDurumunuAl(seyahatId)[alan] = yeni;
        return yeni;
      });
    },
    [seyahatId, alan],
  );
  return [deger, yaz];
}
