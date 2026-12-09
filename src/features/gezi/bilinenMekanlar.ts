// #181 KK13: Gezi sayfasında mekan adı ve fotoğrafı İSTEK ATILMADAN — önce bizim içeriğimiz (`icerik_mekan_bilgileri`, DB),
// sonra oturumda başka ekranın (Plan, Keşfet, Listem) zaten aldığı places-light önbelleği. İkisinde de yoksa ad yerine kategori
// gösterilir (geziOzeti.mekanAdi); Google'a gidilmez. Sekmeye her dönüşte önbellek yeniden okunur (Plan'dan gelince adlar dolar).
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useReducer } from 'react';

import { durakTuru, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useIcerikMekanDb } from '@/features/icerik/mekanBilgileri';
import { hafifOnbellek } from '@/features/yerler/api';
import type { Mekan } from '@/lib/tipler';

import type { AdKaynagi } from './geziOzeti';

/**
 * #243 KK5: `cevrimdisi` iken ad yalnız bizim içeriğimizden (yoksa çağıran kategori gösterir); fotoğraf yok (kategori ikonu).
 * Oturumdaki places-light önbelleği (Google) o sırada kullanılmaz.
 * #1256: `ilYerleri` (seyahatin il listesi, #401; ekran zaten yüklüyor) verilirse il listesindeki ad ve kategori de bizim
 * içeriğimizdir: ad Google adından önce gelir (Yer ekle kartındaki adla aynı), tür listedeki kategoridir ("Doğa").
 */
export function useBilinenMekanlar(placeIds: string[], cevrimdisi = false, ilYerleri?: readonly IlYeri[]) {
  const db = useIcerikMekanDb(placeIds);
  const [, yenile] = useReducer((n: number) => n + 1, 0);
  useFocusEffect(useCallback(() => yenile(), []));
  const il = useMemo(() => {
    const harita = new Map<string, IlYeri>();
    for (const y of ilYerleri ?? []) if (y.place_id && !harita.has(y.place_id)) harita.set(y.place_id, y);
    return harita;
  }, [ilYerleri]);
  // icerikAdi ve tur yalnız DB'yi ve il listesini okur (Google önbelleği değil): kimlikleri veri değişince değişir, useMemo
  // bağımlılığı olabilir.
  /** #248 KK2: yalnız bizim içeriğimizdeki ad (Google içeriği değil). #1256: il listesindeki ad da bizim. */
  const icerikAdi = useCallback((placeId: string): string | null => db.data?.get(placeId)?.ad ?? il.get(placeId)?.ad ?? null, [db.data, il]);
  const ad: AdKaynagi = (m) => icerikAdi(m.place_id) ?? (cevrimdisi ? null : (hafifOnbellek.oku(m.place_id)?.ad ?? null));
  const foto = (placeId: string): string | null => (cevrimdisi ? null : (db.data?.get(placeId)?.foto ?? hafifOnbellek.oku(placeId, ['foto'])?.foto_uri ?? null));
  /** #1256: durağın türü ("tür · süre"); `primaryType` verilirse (canlı Google tipi) mekanın kaydındaki yerine o okunur. */
  const tur = useCallback(
    (m: Pick<Mekan, 'place_id' | 'primary_type'>, primaryType: string | null = m.primary_type): string => durakTuru(primaryType, il.get(m.place_id)?.kategori),
    [il],
  );
  return { ad, icerikAdi, foto, tur, yukleniyor: db.isPending && placeIds.length > 0 };
}
