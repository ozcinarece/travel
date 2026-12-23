// #98 KK6 · "Görmen gerekenler": rehber yerleri (`yerler`) + Keşfet öne çıkan hesabı (#70) + Google kategori çipleri.
// Saf birleştirme burada (test edilir); veri çekme kancası altta.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { gormenTur, kategoriyeUyar, muzeMi, oneCikanlar } from '@/features/yerler/filtre';
import { birKezDene, hafifOnbellek, oneriSirala, yakinYerler, type HafifYer, type OneriCipi } from '@/features/yerler/api';
import { varsayilanDakika } from '@/lib/kategori';
import { konaklamaMi } from '@/lib/pinIkonu';
import type { Sehir, Yer } from '@/lib/tipler';
import { konumu, konumVar } from '@/lib/konum';

import { useSehirYerleri, yerPlaceId } from '../icerik/sorgular';

export const CIPLER = ['gormen', 'yemek', 'kafe', 'manzara', 'rehber'] as const;
export type OnerilenCipi = (typeof CIPLER)[number];

/**
 * #1065 KK5: listedeki yerin tikli pini seçili sekmeye uyar mı. Kategori sekmeleri (Yemek · Kafe · Manzara) Keşfet'in kategori
 * kuralıyla (`kategoriyeUyar`); karma sekmeler (Görmen gerekenler, Rehberden) bütün listedekiler.
 */
export function cipeUyar(cip: OnerilenCipi, primaryType: string | null | undefined): boolean {
  if (cip === 'gormen' || cip === 'rehber') return true;
  return kategoriyeUyar(cip, primaryType);
}

export type OnerilenMekan = {
  place_id: string;
  ad: string;
  primary_type: string | null;
  lat: number;
  lng: number;
  puan: number | null;
  puan_sayisi: number | null;
  foto_uri: string | null;
  /** Neden rozeti: ★ Öne çıkan (Keşfet hesabı) / ★ Rehberde (içerik ekibi). */
  neden: 'oneCikan' | 'rehber' | null;
  /** Kalınacak süre (dk) — kategoriden. */
  dakika: number;
};

/**
 * Rehber yeri → kart satırı. #172 KK7–KK9: ad, kategori ve konum DB'den; puan gösterilmez (kendi içeriğimiz); fotoğraf
 * önce bizim kapağımız, yoksa Google fotoğrafı. place_id çözülemediyse null (kart çizilmez; listeye eklenemez). #205 Parça 1:
 * konumu boşalmış yer (gece temizliği) de null: öneri kartı haritada ve mesafede konum ister.
 */
export function rehberMekani(yer: Yer, placeId: string | null, googleFoto: string | null | undefined): OnerilenMekan | null {
  if (!placeId || !konumVar(yer)) return null;
  return {
    place_id: placeId,
    ad: yer.ad,
    primary_type: yer.kategori,
    lat: yer.lat,
    lng: yer.lng,
    puan: null,
    puan_sayisi: null,
    foto_uri: yer.kapak_url ?? googleFoto ?? null,
    neden: 'rehber',
    dakika: varsayilanDakika(yer.kategori),
  };
}

export function googleMekani(y: HafifYer, oneCikan: boolean): OnerilenMekan {
  return {
    place_id: y.place_id,
    ad: y.ad,
    primary_type: y.primary_type,
    lat: y.lat,
    lng: y.lng,
    puan: y.puan,
    puan_sayisi: y.puan_sayisi,
    foto_uri: y.foto_uri ?? null,
    neden: oneCikan ? 'oneCikan' : null,
    dakika: varsayilanDakika(y.primary_type),
  };
}

/** #400 KK3: "Görmen gerekenler"de müze ve galerinin en büyük payı. */
export const MUZE_EN_COK_PAY = 0.3;

/**
 * #400 KK3: sıralamadan sonra müze ve galeri listenin en çok %30'u. Sıra korunur; sınırı aşan (sıradaki) Google müzeleri
 * çıkar, yerlerini sıradaki doğa ve tarihî yerler alır. Rehber yerleri (içerik ekibinin seçimi) çıkarılmaz ama sayılır.
 */
export function muzeSiniri(liste: OnerilenMekan[]): OnerilenMekan[] {
  const muzesiz = liste.filter((m) => !muzeMi(m.primary_type)).length;
  // m / (muzesiz + m) ≤ pay  ⇔  m ≤ pay · muzesiz / (1 − pay)
  const enCok = Math.floor((MUZE_EN_COK_PAY * muzesiz) / (1 - MUZE_EN_COK_PAY) + 1e-9);
  let muze = 0;
  return liste.filter((m) => {
    if (!muzeMi(m.primary_type)) return true;
    muze += 1;
    return m.neden === 'rehber' || muze <= enCok;
  });
}

/** #121 KK1: "Görmen gerekenler" en az bu kadar kart hedefler; öne çıkanlar yetmezse turistik liste puan sırasıyla doldurur. */
export const GORMEN_EN_AZ = 10;

/**
 * Çipe göre liste: "Görmen gerekenler" = rehberdekiler (sırayla) + öne çıkanlar (puan sırası) + turistik Nearby listesi
 * (puan sırası, tekrar yok) — en az 10 kart; "Rehberden" = yalnız rehber; kategori çipleri = Google listesi
 * puan sırası (öne çıkan rozeti korunur). #121 KK4: listede olanlar gizlenir (`havuz`), az önce eklenenler (`tut`) ✓ ile kalır.
 * #164: Google kaynaklı kartlar Keşfet'in Turistik kümesiyle aynı türlerden (tarihi yer, müze, manzara, ibadet); konaklama yok.
 */
export function cipListesi(cip: OnerilenCipi, rehber: OnerilenMekan[], hepsi: HafifYer[], kategori: HafifYer[] | undefined, turistik: HafifYer[] = [], havuz: Set<string> = new Set(), tut: Set<string> = new Set()): OnerilenMekan[] {
  const oneCikan = oneCikanlar(hepsi);
  const gizli = (id: string) => havuz.has(id) && !tut.has(id);
  if (cip === 'rehber') return rehber.filter((r) => !gizli(r.place_id));
  if (cip === 'gormen') {
    const gorulen = new Set<string>();
    const sonuc: OnerilenMekan[] = [];
    const ekle = (m: OnerilenMekan) => {
      if (gorulen.has(m.place_id) || gizli(m.place_id)) return;
      gorulen.add(m.place_id);
      sonuc.push(m);
    };
    rehber.forEach(ekle);
    // #400 KK1: Turistik + doğa (milli park, tabiat parkı, yürüyüş alanı; park ≥ 200 yorum).
    const turistikHepsi = hepsi.filter(gormenTur);
    oneriSirala(turistikHepsi.filter((y) => oneCikan.has(y.place_id))).forEach((y) => ekle(googleMekani(y, true)));
    // Turistik ve doğa türleri puan sırasıyla; hâlâ azsa `hepsi`nin kalanı.
    oneriSirala(turistik.filter(gormenTur)).forEach((y) => ekle(googleMekani(y, oneCikan.has(y.place_id))));
    if (sonuc.length < GORMEN_EN_AZ) oneriSirala(turistikHepsi).forEach((y) => sonuc.length < GORMEN_EN_AZ && ekle(googleMekani(y, oneCikan.has(y.place_id))));
    return muzeSiniri(sonuc);
  }
  return oneriSirala(kategori ?? []).map((y) => googleMekani(y, oneCikan.has(y.place_id))).filter((m) => !gizli(m.place_id));
}

/** #121 KK: 5. adımın Nearby istek sayacı (oturum başına; PR kanıtı: en çok 3). */
export const nearbySayaci = { istek: 0 };

const GOOGLE_CIP: Record<Exclude<OnerilenCipi, 'gormen' | 'rehber'>, OneriCipi> = { yemek: 'yemek', kafe: 'kafe', manzara: 'manzara' };
// #400 KK2: 6 km → 15 km (places-nearby'nin üst sınırı); merkez yine seyahatin konumu.
const YARICAP_M = 15_000;
const GUN_MS = 24 * 60 * 60 * 1000;

/** Şehir merkezi etrafında bir çipin Google listesi (fotoğraflı); 24 sa önbellek. #401: il listesinin "Yakındaki diğer yerler"i de bunu kullanır. */
export function useGoogleListesi(anahtar: string, cip: OneriCipi, merkez: { lat: number; lng: number } | null, etkin: boolean) {
  return useQuery({
    // #318: seyahat merkezinin koordinatı boşaldıysa Google listesi istenmez (rehber listesi çalışır).
    queryKey: ['sihirbaz-oneri', anahtar, cip, merkez?.lat.toFixed(3) ?? '-', merkez?.lng.toFixed(3) ?? '-'],
    enabled: etkin && !!merkez,
    staleTime: GUN_MS,
    retry: birKezDene,
    queryFn: async () => {
      nearbySayaci.istek += 1;
      if (__DEV__) console.log(`[sihirbaz] nearby istek #${nearbySayaci.istek} · ${cip}`);
      // #164 KK2: konaklama önerilmez (sunucu da dışlar).
      const yerler = (await yakinYerler({ cip, merkez: { ...merkez!, yaricapM: YARICAP_M }, enFazla: 20 })).filter((y) => !konaklamaMi(y.primary_type));
      // Kart fotoğrafı (400 px). #172 KK2–KK3: ad ve puan Nearby'den geldi — yalnız fotoğraf, ortak önbellekten (Pro foto
      // maskesi, 12'lik parçalar; aynı kimlik oturumda bir kez).
      const foto = await hafifOnbellek.getirHepsi(yerler.map((y) => y.place_id), ['foto']).catch(() => ({}) as Record<string, HafifYer>);
      return yerler.map((y) => ({ ...y, foto_uri: foto[y.place_id]?.foto_uri ?? null }));
    },
  });
}

export function useOnerilenler(seyahat: { id: string; lat: number | null; lng: number | null; city_label: string }, rehberSehir: Sehir | undefined, cip: OnerilenCipi, havuz: Set<string> = new Set(), tut: Set<string> = new Set()) {
  const merkez = konumu(seyahat);
  const yerler = useSehirYerleri(rehberSehir?.id);
  // Rehber yerleri (öne çıkanlar). #172 KK7–KK8: ad, kategori, konum DB'den; Google kimliği (listeye ekleme) DB'den ya da
  // cihazda saklı çözümden; fotoğraf yalnız kapağı olmayan yerler için Google'dan (Pro foto maskesi).
  const rehber = useQuery({
    queryKey: ['sihirbaz-rehber', rehberSehir?.id, (yerler.data ?? []).map((y) => y.id).join(',')],
    enabled: !!rehberSehir && !!yerler.data,
    staleTime: GUN_MS,
    queryFn: async () => {
      const liste = yerler.data ?? [];
      const ids = await Promise.all(liste.map((y) => yerPlaceId(y, rehberSehir!)));
      const kapaksiz = liste.flatMap((y, i) => (!y.kapak_url && ids[i] ? [ids[i]!] : []));
      const foto = kapaksiz.length ? await hafifOnbellek.getirHepsi(kapaksiz, ['foto']).catch(() => ({}) as Record<string, HafifYer>) : {};
      return liste.map((y, i) => rehberMekani(y, ids[i], ids[i] ? foto[ids[i]!]?.foto_uri : null)).filter((m): m is OnerilenMekan => !!m);
    },
  });
  // #172: "Rehberden" yalnız rehber yerlerini gösterir (Keşfet çekmecesi) — Google listesi o çipte istenmez.
  const hepsi = useGoogleListesi(seyahat.id, 'hepsi', merkez, cip !== 'rehber');
  // #121 KK1 / #164: turistik türler — Keşfet'in Turistik kümesiyle tek Nearby isteği (tarihi yer, müze, manzara, ibadet);
  // toplam 2, 24 sa önbellek.
  // #400 KK1: Turistik + doğa tek istekte (`gormen`); istek sayısı aynı.
  const turistikSorgu = useGoogleListesi(seyahat.id, 'gormen', merkez, cip === 'gormen');
  const googleCip = cip === 'gormen' || cip === 'rehber' ? null : GOOGLE_CIP[cip];
  const kategori = useGoogleListesi(seyahat.id, googleCip ?? 'hepsi', merkez, !!googleCip);
  const turistik = useMemo(() => turistikSorgu.data ?? [], [turistikSorgu.data]);
  const liste = useMemo(() => cipListesi(cip, rehber.data ?? [], hepsi.data ?? [], googleCip ? kategori.data : undefined, turistik, havuz, tut), [cip, rehber.data, hepsi.data, kategori.data, googleCip, turistik, havuz, tut]);
  // #854 KK1: seyahat merkezi yokken (#318, 30 günde boşalır) Google sorguları kapalı kalır ve `isPending` hep true olur; bu
  // durumda Google kaynağı "sonuçlandı, öneri yok" sayılır (sonsuz yükleme yok, rehberli şehirde sığdırma rehbere yapılır).
  const googleBekliyor = (q: { isPending: boolean }) => !!merkez && q.isPending;
  const yukleniyor = cip === 'rehber' ? yerler.isPending || rehber.isPending : cip === 'gormen' ? (rehberSehir ? rehber.isPending : false) || googleBekliyor(hepsi) || googleBekliyor(turistikSorgu) : googleBekliyor(kategori);
  // #848: çipin bütün kaynakları sonuçlandı mı (ham bekleme; liste dolu olsa da). Kapalı rehber sorgusu (rehbersiz şehir ya da
  // şehir yerleri alınamadı) beklenmez. Hata ve haritanın açılış sığdırması buna bakar: kısmi listeye karar verilmez.
  const rehberBekliyor = !!rehberSehir && (yerler.isPending || (yerler.isSuccess && rehber.isPending));
  const bekliyor = cip === 'rehber' ? rehberBekliyor : cip === 'gormen' ? rehberBekliyor || googleBekliyor(hepsi) || googleBekliyor(turistikSorgu) : googleBekliyor(kategori);
  // #848: rehberi olmayan şehirde rehber sorgusu hiç çalışmaz (isError hep false); "Görmen gerekenler"in Google istekleri
  // düşünce (hata ya da günlük sınır) liste boşsa bu da hata sayılır — "Haritaya geç" yolu açılsın. İstek sürerken hata denmez.
  // #850 inceleme: rehber şehir yerleri alınamadıysa rehber sorgusu hiç çalışmaz; bu da hata sayılır (yeniden denenebilsin).
  const hata = cip === 'rehber' ? rehber.isError || yerler.isError : cip === 'gormen' ? (hepsi.isError || turistikSorgu.isError || rehber.isError || yerler.isError) && !bekliyor : kategori.isError;
  // #850 KK1: yalnız düşen kaynaklar yeniden istenir (başarılı sorgular önbellekte kalır). Rehber yerleri alınamadıysa önce onlar.
  // Yalnız bu çipin kullandığı sorgular (kapalı sorgunun `refetch`'i de istek atar; başka çipin Google sorgusu tetiklenmez).
  // #874 KK1: art arda "Tekrar dene" süren isteği iptal edip yeniden başlatmaz (`cancelRefetch: false` süren isteğe katılır).
  const yenidenDene = () => {
    const yeniden = { cancelRefetch: false };
    if (cip === 'rehber' || cip === 'gormen') {
      if (yerler.isError) void yerler.refetch(yeniden);
      else if (rehber.isError) void rehber.refetch(yeniden);
    }
    const google = cip === 'rehber' ? [] : cip === 'gormen' ? [hepsi, turistikSorgu] : googleCip ? [kategori] : [];
    for (const q of google) if (q.isError) void q.refetch(yeniden);
  };
  // #854 KK1: merkez yokken adımda gösterilecek öneri yoksa (rehber de yok ya da boş; sonuçlandı) sihirbaz "Haritaya geç"li eski
  // çubuğa döner. Adım geneline bakılır, çipe değil: rehberli şehirde boş Google çipine geçince alt çubuk gidip gelmesin.
  const merkezsizBos = !merkez && !rehberBekliyor && (rehber.data ?? []).length === 0 && !bekliyor && liste.length === 0;
  return { liste, yukleniyor: yukleniyor && liste.length === 0, hata: hata && liste.length === 0, tamami: !bekliyor, yenidenDene, merkezsizBos };
}
