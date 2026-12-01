// #318 inceleme 4: seyahat merkezi (trips.lat/lng) 30 günde yenilenemeyip boşaldıysa harita Türkiye ortasında açılmasın.
// Merkez boşsa `city_place_id` ile places-light (`sehir: true`) bir kez sorulur ve konum yalnız bellekte kullanılır: DB'ye
// yazılmaz, cihazdaki kalıcı önbelleğe de girmez (anahtar `kaliciOnbellek` izin listesinde değil).
// #332 KK3: seyahatin şehri kendi içeriğimizdeki bir şehirse (`sehirler`, Google kimliği ya da adla) merkez o şehrin
// koordinatıdır; Google'a gidilmez (çevrimdışında da çalışır). KK1 · KK2: hook yükleniyor ve hata halini de döndürür.
// Google'a etki: yalnız merkezi boşalmış ve rehber şehri olmayan seyahatte, ekran oturumu başına 1 Place Details (Pro, şehir
// maskesi); merkez doluysa ya da rehber şehrindeyse 0.
import { useQuery } from '@tanstack/react-query';

import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { birKezDene, hafifYerler } from '@/features/yerler/api';
import { konumu, type KonumNoktasi } from '@/lib/konum';
import type { Sehir } from '@/lib/tipler';

type MerkezKaynagi = { lat: number | null; lng: number | null; city_place_id?: string | null; city_label?: string | null };

/** Saf seçim: kayıtlı merkez varsa o; yoksa canlı şehir konumu; o da yoksa null. */
export function seyahatMerkeziSec(seyahat: MerkezKaynagi, canli: { lat: number | null; lng: number | null } | null | undefined): KonumNoktasi | null {
  return konumu(seyahat) ?? konumu(canli);
}

/** Canlı şehir konumu gerekiyor mu (merkez boş, şehir kimliği var). */
export const canliMerkezGerekli = (seyahat: MerkezKaynagi) => !konumu(seyahat) && !!seyahat.city_place_id;

/**
 * #332 KK3: seyahatin şehri yayınlı bir rehber şehriyse o şehrin koordinatı (kendi verimiz). Eşleşme Google şehir kimliğiyle,
 * o yoksa Keşfet'in `rehberSehir`'i gibi adla (`sehirEslestir`; seyahat merkezi boş olduğundan yalnız ad). Rehber şehrinin
 * koordinatı da boşaldıysa null (Google yoluna düşülür).
 */
export function rehberMerkezi(seyahat: MerkezKaynagi, sehirler: readonly Sehir[] | undefined): KonumNoktasi | null {
  if (!sehirler) return null;
  const kimlikle = seyahat.city_place_id ? sehirler.find((s) => s.place_id === seyahat.city_place_id) : undefined;
  const sehir = kimlikle ?? (seyahat.city_label ? sehirEslestir([...sehirler], { ad: seyahat.city_label, lat: null, lng: null }) : undefined);
  return konumu(sehir);
}

export type SeyahatMerkezi = {
  /** Merkez: kayıtlı, rehber şehri ya da canlı şehir konumu; gelene kadar (ya da hiç yoksa) null. */
  merkez: KonumNoktasi | null;
  /** #332 KK1: merkez bekleniyor (rehber şehirleri ya da Google şehir konumu yolda). */
  yukleniyor: boolean;
  /** #332 KK2: Google şehir konumu alınamadı (çevrimdışı ya da Google hatası). */
  hata: boolean;
  /** Düşen şehir konumu isteğini yeniden çalıştırır (yalnız `hata` iken anlamlı). */
  yenidenDene: () => void;
};

/** Seyahat merkezi: kayıtlıysa o (istek yok); boşsa rehber şehri (istek yok), o da yoksa şehir kimliğinden anlık konum. */
export function useSeyahatMerkezi(seyahat: MerkezKaynagi): SeyahatMerkezi {
  const kayitli = konumu(seyahat);
  const sehirGerekli = canliMerkezGerekli(seyahat);
  // Aynı sorgu Keşfet ve sihirbazda da kullanılıyor (günlük önbellek); Google'a gitmez.
  const sehirler = useSehirler();
  const rehber = sehirGerekli ? rehberMerkezi(seyahat, sehirler.data) : null;
  // Rehber şehirleri gelmeden Google'a gidilmez (eşleşirse istek hiç atılmaz); şehirler alınamadıysa Google yoluna düşülür.
  const googleGerekli = sehirGerekli && !sehirler.isPending && !rehber;
  const canli = useQuery({
    queryKey: ['seyahat-merkezi', seyahat.city_place_id],
    enabled: googleGerekli,
    staleTime: Infinity,
    retry: birKezDene,
    queryFn: async () => {
      const [yer] = await hafifYerler([seyahat.city_place_id!], { sehir: true });
      return yer ? { lat: yer.lat, lng: yer.lng } : null;
    },
  });
  const merkez = kayitli ?? rehber ?? (googleGerekli ? konumu(canli.data) : null);
  const yukleniyor = !merkez && sehirGerekli && (sehirler.isPending || (googleGerekli && canli.isFetching));
  // Google şehir için sonuç döndürmezse de hata sayılır; yoksa Keşfet yine "öneri yok" der.
  const hata = !merkez && googleGerekli && !canli.isFetching && (canli.isError || (canli.isSuccess && !canli.data));
  return { merkez, yukleniyor, hata, yenidenDene: () => void canli.refetch() };
}
