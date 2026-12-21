// #181 KK13: Gezi sayfasında mekan adı ve fotoğrafı İSTEK ATILMADAN — önce bizim içeriğimiz (`icerik_mekan_bilgileri`, DB),
// sonra oturumda başka ekranın (Plan, Keşfet, Listem) zaten aldığı places-light önbelleği. İkisinde de yoksa ad yerine kategori
// gösterilir (geziOzeti.mekanAdi); Google'a gidilmez. Sekmeye her dönüşte önbellek yeniden okunur (Plan'dan gelince adlar dolar).
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useReducer } from 'react';

import { durakTuru, ilEslesmesi, ilYeriHaritasi, useIlYerleri, useYedekIlYerleri, type IlYeri } from '@/features/icerik/ilOnerileri';
import { useIcerikMekanDb } from '@/features/icerik/mekanBilgileri';
import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { hafifOnbellek } from '@/features/yerler/api';
import { doluAd } from '@/features/gezi/gorunenAd';
import type { Mekan, Seyahat } from '@/lib/tipler';

import type { AdKaynagi } from './geziOzeti';

/**
 * Seyahatin il listesi (#401): Plan ve Gezi'deki eşleşmeyle aynı (rehber şehri, yoksa şehir etiketi); sorgu anahtarı aynı
 * olduğu için ekranlar arasında tek istek (önbellek).
 */
export function useSeyahatIlYerleri(seyahat: Pick<Seyahat, 'city_label' | 'lat' | 'lng'>) {
  const sehirler = useSehirler();
  const sehir = sehirEslestir(sehirler.data, { ad: seyahat.city_label, lat: seyahat.lat, lng: seyahat.lng });
  return useIlYerleri(ilEslesmesi(sehir, seyahat.city_label));
}

/**
 * #1273 KK2 · KK3: durak yerlerinin il listesi satırları (place_id → satır). Önce seyahatin ilinin listesi (`birincil`, ekran
 * zaten yüklüyor); orada olmayan yerler için diğer yayındaki listeler yedek olarak bir sorguda (birincil gelince; kendi
 * veritabanımız). Aynı yer birden çok ildeyse seçim sunucudaki paylaşım özetiyle aynı (`ilYeriHaritasi`).
 */
export function useDurakIlYerleri(birincil: { data?: readonly IlYeri[]; isLoading: boolean }, placeIds: readonly string[]): ReadonlyMap<string, IlYeri> {
  const birincilVeri = birincil.data;
  const eksik = useMemo(() => {
    const listede = new Set((birincilVeri ?? []).map((y) => y.place_id));
    return placeIds.filter((p) => !listede.has(p));
  }, [birincilVeri, placeIds]);
  const yedek = useYedekIlYerleri(eksik, !birincil.isLoading);
  return useMemo(() => ilYeriHaritasi(birincilVeri, yedek.data), [birincilVeri, yedek.data]);
}

/**
 * #243 KK5: `cevrimdisi` iken ad yalnız bizim içeriğimizden (yoksa çağıran kategori gösterir); fotoğraf yok (kategori ikonu).
 * Oturumdaki places-light önbelleği (Google) o sırada kullanılmaz.
 * #1256: `il` (durakların il listesi satırları, `useDurakIlYerleri`) verilirse il listesindeki ad ve kategori de bizim
 * içeriğimizdir: ad Google adından önce gelir, tür listedeki kategoridir ("Doğa").
 * #1273 KK4: yer hem rehberde (`yerler.ad`) hem il listesindeyse il listesindeki ad önce gelir — kullanıcı yeri Yer ekle'de o
 * adla ekledi; Plan ile Yer ekle aynı adı gösterir.
 */
export function useBilinenMekanlar(placeIds: string[], cevrimdisi = false, il: ReadonlyMap<string, IlYeri> = BOS_IL) {
  const db = useIcerikMekanDb(placeIds);
  const [, yenile] = useReducer((n: number) => n + 1, 0);
  useFocusEffect(useCallback(() => yenile(), []));
  // icerikAdi ve tur yalnız DB'yi ve il listesini okur (Google önbelleği değil): kimlikleri veri değişince değişir, useMemo
  // bağımlılığı olabilir.
  /** #248 KK2: yalnız bizim içeriğimizdeki ad (Google içeriği değil). #1256: il listesindeki ad da bizim; #1273 KK4: önce o. */
  // #1445 KK2: boş ya da yalnız boşluk olan ad yok sayılır (sonraki kaynağa, en son Google adına düşülür).
  const icerikAdi = useCallback((placeId: string): string | null => doluAd(il.get(placeId)?.ad) ?? doluAd(db.data?.get(placeId)?.ad), [db.data, il]);
  const ad: AdKaynagi = (m) => icerikAdi(m.place_id) ?? (cevrimdisi ? null : (hafifOnbellek.oku(m.place_id)?.ad ?? null));
  const foto = (placeId: string): string | null => (cevrimdisi ? null : (db.data?.get(placeId)?.foto ?? hafifOnbellek.oku(placeId, ['foto'])?.foto_uri ?? null));
  /** #1256: durağın türü ("tür · süre"); `primaryType` verilirse (canlı Google tipi) mekanın kaydındaki yerine o okunur. */
  const tur = useCallback(
    (m: Pick<Mekan, 'place_id' | 'primary_type'>, primaryType: string | null = m.primary_type): string => durakTuru(primaryType, il.get(m.place_id)?.kategori),
    [il],
  );
  return { ad, icerikAdi, foto, tur, yukleniyor: db.isPending && placeIds.length > 0 };
}

const BOS_IL: ReadonlyMap<string, IlYeri> = new Map();
