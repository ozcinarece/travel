// #144: sihirbaza dışarıdan girişler — "Tekrar kur" (geçmiş seyahatin planı, yeni tarih; 2. adımdan başlar) ve Kaydettiklerim'in
// "Bu şehre seyahat kur"u (rehberli şehir seçili, kaydedilen yerler seyahat oluşunca listeye). Şehir seçimi Google kimliği ve
// saat dilimiyle (AdimNereye ile aynı yol).
import { useQuery } from '@tanstack/react-query';

import { useSehirler } from '@/features/icerik/sorgular';
import { rehberSehri } from '@/features/seyahatler/merkez';
import { birKezDene, hafifYerler, otomatikTamamla, yeniOturumJetonu } from '@/features/yerler/api';
import { aramaMerkezi } from '@/lib/konum';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { Sehir, SehirSecimi } from '@/lib/tipler';

import { sehirKonumu } from './sihirbaz';

/** Google şehir kimliğinden seçim (saat dilimi ve ülke kodu hafif yerden). */
export async function sehirSecimi(placeId: string, adi: string, ikincil: string, oturum?: string): Promise<SehirSecimi> {
  const [yer] = await hafifYerler([placeId], { sehir: true, oturum });
  if (!yer?.tz) throw new Error('tz yok');
  return { place_id: yer.place_id, ad: adi || yer.ad, ikincil, lat: yer.lat, lng: yer.lng, tz: yer.tz, country_code: yer.ulke_kodu };
}

/**
 * Rehberli şehir → seçim. #197: tabloda Google kimliği ve saat dilimi varsa Google'a gidilmez; yoksa adıyla Autocomplete (cities),
 * ilk öneri, sonra hafif yer (saat dilimi, ülke kodu). #205 Parça 1: şehrin konumu boşaldıysa (gece temizliği) seçim konumsuz
 * gelir (Google'a gidilmez); seyahat #318'deki gibi şehir koordinatı boş açılır.
 */
export async function icerikSehirSecimi(k: Pick<Sehir, 'ad' | 'lat' | 'lng' | 'place_id' | 'tz' | 'ulke_kodu' | 'google_fetched_at'>): Promise<SehirSecimi> {
  // #642 KK3: koordinat tablodan geliyorsa damgası da (seyahat now() ile değil, şehrin damgasıyla yazılır).
  if (k.place_id && k.tz)
    return { place_id: k.place_id, ad: k.ad, ikincil: '', lat: k.lat, lng: k.lng, tz: k.tz, country_code: k.ulke_kodu ?? null, google_fetched_at: k.google_fetched_at ?? null };
  const oturum = yeniOturumJetonu();
  const [o] = await otomatikTamamla({ girdi: k.ad, oturum, tur: 'cities', limit: 1, merkez: aramaMerkezi(k, 50_000) });
  if (!o) throw new Error('öneri yok');
  return sehirSecimi(o.place_id, k.ad, o.ikincil, oturum);
}

/**
 * #1058 KK2: "Nereye" listesinde rehberli olmayan il ya da ilçe → seçim. Adıyla Autocomplete (cities), ilk öneri, sonra hafif
 * yer (saat dilimi, ülke kodu); tek oturum. `girdi` ilçede il adıyla ("Mudurnu, Bolu"); seyahatin adı `ad`.
 * Liste yalnız Türkiye'nin il ve ilçeleri: aramaya ", Türkiye" eklenir; dönen şehir Türkiye'de değilse seçim yapılmaz (hata;
 * çağıran ad yedeğine, Nereye'de aranmışa düşer). Ülke sınırı olmadan "Van", "Kars" gibi kısa adlarda ilk öneri yurt dışı olabilir.
 */
export async function adlaSehirSecimi(ad: string, girdi: string = ad): Promise<SehirSecimi> {
  const oturum = yeniOturumJetonu();
  const [o] = await otomatikTamamla({ girdi: `${girdi}, ${TURKIYE}`, oturum, tur: 'cities', limit: 1 });
  if (!o) throw new Error('öneri yok');
  const secim = await sehirSecimi(o.place_id, ad, o.ikincil, oturum);
  if (secim.country_code !== 'TR') throw new Error('Türkiye dışı');
  return secim;
}

/** `adlaSehirSecimi` arama metnine eklenen ülke (Google'a giden girdi; ekranda görünmez). */
const TURKIYE = 'Türkiye';

export function useIcerikSehirSecimi(sehir: Sehir | undefined) {
  return useQuery({
    queryKey: ['sihirbaz', 'sehir', sehir?.id],
    enabled: !!sehir,
    staleTime: Infinity,
    retry: birKezDene,
    queryFn: () => icerikSehirSecimi(sehir!),
  });
}

type TekrarSatiri = {
  city_place_id: string;
  city_label: string;
  country_code: string | null;
  lat: number | null;
  lng: number | null;
  tz: string;
  google_fetched_at?: string | null;
};

/**
 * Kaynak seyahatin şehri seçim olarak; merkezi boşaldıysa null (çağıran şehri Google kimliğinden yeniden seçer). #663 KK4: seçim
 * kaynağın şehir damgasını taşır (yeni seyahat `sehirKonumu()` ile bu damgayla yazılır, now() ile değil). Damga 30 günü geçtiyse
 * (gece temizliği henüz boşaltmadıysa) merkez boşalmış sayılır: yeni seyahat null merkezle doğmaz, şehir yeniden seçilir.
 * #683 KK2: damgası olmayan kaynakta da (yaşı bilinmiyor) null; damga now() sayılıp koordinat tazelenmez, şehir yeniden seçilir
 * (en çok 1 `hafifYerler`). Karar C: kural yalnız istemcide (sunucu tetikleyicisi yok). DB'de sütun NOT NULL; damgasız insert
 * now() alır, bu yüzden null dalı canlıda savunma amaçlıdır. Elle yazılan eski koordinat açığı karar C ile kayıtlı (#683).
 */
export function tekrarSehri(d: TekrarSatiri, simdi: Date = new Date()): SehirSecimi | null {
  if (typeof d.lat !== 'number' || typeof d.lng !== 'number') return null;
  const google_fetched_at = d.google_fetched_at ?? null;
  if (!google_fetched_at) return null;
  if (sehirKonumu({ lat: d.lat, lng: d.lng, google_fetched_at }, simdi).lat === null) return null;
  return { place_id: d.city_place_id, ad: d.city_label, ikincil: '', lat: d.lat, lng: d.lng, tz: d.tz, country_code: d.country_code, google_fetched_at };
}

/**
 * #897 KK4: merkezi boşalmış kaynağın şehri yayınlı bir rehber şehriyse seçim o şehrin koordinatıyla (kendi verimiz, Google'a
 * gidilmez; #894 KK3 / `rehberMerkezi` ile aynı eşleşme). Damga şehrinki (#642 KK3); şehrin koordinatı boşsa ya da damgası 30 günü
 * geçtiyse null (çağıran Google kimliğinden yeniden seçer). Kullanıcı başına istek: rehber şehrinde 1 → 0.
 */
export function rehberTekrarSehri(d: TekrarSatiri, sehirler: readonly Sehir[] | undefined, simdi: Date = new Date()): SehirSecimi | null {
  const sehir = rehberSehri(d, sehirler);
  if (!sehir || typeof sehir.lat !== 'number' || typeof sehir.lng !== 'number') return null;
  const google_fetched_at = sehir.google_fetched_at ?? null;
  if (sehirKonumu({ lat: sehir.lat, lng: sehir.lng, google_fetched_at }, simdi).lat === null) return null;
  return { place_id: d.city_place_id, ad: d.city_label, ikincil: '', lat: sehir.lat, lng: sehir.lng, tz: d.tz, country_code: d.country_code, google_fetched_at };
}

/**
 * Tekrar kur kaynağı: adı ve şehri (seçim olarak). #727 KK1: anahtarda giriş numarası (`n`) da var; Yeni sekmesi kurulu kaldığı
 * için aynı kaynağa yeni bir girişle dönülünce ad önbellekten değil yeniden okunur. Aynı giriş içinde ikinci gözlemci çağrı yapmaz
 * (giriş başına en çok 1 `hafifYerler`).
 */
export function useTekrarKaynagi(id: string | undefined, n?: string) {
  const { hesapli } = useOturum();
  // #897 KK4: rehber şehirleri (günlük önbellek, Google'a gitmez) gelmeden kaynak okunmaz; ilk deneme düşerse beklenmez
  // (Google yoluna düşülür).
  const sehirler = useSehirler();
  const sehirlerBekliyor = sehirler.isPending && sehirler.failureCount === 0;
  return useQuery({
    queryKey: ['sihirbaz', 'tekrar', id, n ?? ''],
    enabled: hesapli && !!id && !sehirlerBekliyor,
    // #683: aynı kaynaktan Tekrar kur yeniden açıldığında yeni bir `hafifYerler` çağrısı gitmesin.
    staleTime: Infinity,
    // #717 KK5: ekran kapanınca önbellek atılır; adı değişmiş kaynakta eski ad gelmez.
    gcTime: 0,
    // #717 KK4: `sehirSecimi` Google'a (Pro Details) gidebilir; otomatik yeniden deneme yok, kullanıcı "Tekrar dene"ye dokunur
    // (Tekrar kur girişi başına en çok 1 `hafifYerler`).
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from('trips').select('id, name, city_place_id, city_label, country_code, lat, lng, tz, google_fetched_at').eq('id', id!).single();
      if (error) throw error;
      // #318 inceleme 4: kaynağın merkezi 30 günde boşaldıysa yeni seyahat null merkezle doğmasın; şehir kimliğinden yeniden seçilir.
      // #897 KK4: rehber şehrinde koordinat bizim `sehirler` verimizden; yalnız o da yoksa Google.
      const sehir: SehirSecimi = tekrarSehri(data) ?? rehberTekrarSehri(data, sehirler.data) ?? (await sehirSecimi(data.city_place_id, data.city_label, ''));
      return { id: data.id as string, ad: (data.name as string | null) ?? null, sehir };
    },
  });
}

/** Kaynak seyahatin mekanları ve gün planı yeni seyahate (gün sırasıyla); dönen: kopyalanan durak. */
export async function seyahatiKopyala(kaynak: string, hedef: string): Promise<number> {
  const { data, error } = await supabase.rpc('seyahati_kopyala', { p_kaynak: kaynak, p_hedef: hedef });
  if (error) throw error;
  return typeof data === 'number' ? data : 0;
}

let girisSayaci = 0;
/** Girişin tekil numarası (`n` parametresi): aynı seyahat için ikinci "Tekrar kur" da yeniden uygulanır. */
export function yeniGirisNo(): string {
  girisSayaci += 1;
  return String(girisSayaci);
}
