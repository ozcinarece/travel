// #401 KK5–KK8 (Marka kimliği kanvası, `Ekran07cIlOnerileri`): uygulamada il önerileri. Yayındaki il listesi sihirbazın
// "Neleri görmek istersin?" adımını, Yer ekle çekmecesini ve Şehir rehberi › Gezilecek yerler sayfasını (KK6) doldurur: sıra her zaman `sira`, üstte yalnız dolu kategorilerin altı çizili sekmeleri,
// Google yakın araması yalnız listenin altındaki "Yakındaki diğer yerler" açılınca (kapalıyken 0 istek).
// Saf kurallar üstte (testli), veri kancaları altta. PRD §7: tablodan yalnız place_id, primary_type ve konum gelir; ad ve
// `neden` Rehber'in ya da Ece'nin metni.
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { mesafeM } from '@/components/harita/geo';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { birKezDene, hafifOnbellek, oneriSirala, type HafifYer, type OneriCipi } from '@/features/yerler/api';
import { ilYeriKonumu } from '@/features/yerler/ilYeriCoz';
import { SUZGEC_SIRASI, type IlKategori } from '@/features/yonetim/ilOneri';
import { IL_BAGLAMLI_ILCE, ILCE_ILI, ILLER } from '@/features/icerik/ilTablosu';
import { slugUret } from '@/features/yonetim/gezi';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { kategoriEtiketi, varsayilanDakika } from '@/lib/kategori';
import { konaklamaMi } from '@/lib/pinIkonu';
import { puanMetni } from '@/lib/puan';
import { supabase } from '@/lib/supabase';

export type IlYeri = {
  id: string;
  sira: number;
  ad: string;
  kategori: IlKategori;
  ilce: string | null;
  merkeze_km: number | null;
  neden: string | null;
  place_id: string | null;
  primary_type: string | null;
  lat: number | null;
  lng: number | null;
  /**
   * #1285 KK14: #1318'de Ece'nin onayladığı lisanslı (Commons) fotoğraf — herkese açık `icerik` kovasında, Google fotoğrafı değil.
   * Harita listesi satırının 56 pt kutusunda; yoksa kategori renginde düz kutu. Eski önbellek ve fikstürlerde alan olmayabilir.
   */
  foto_url?: string | null;
  /** #1285 KK14 (Ürün 1. madde): onaylı fotoğrafın atfı {yazar, lisans, kaynak_url}; yer kartında şeridin altında. Atıfsız fotoğraf gösterilmez. */
  foto_atif?: unknown;
};

/** Sekme: `null` = Hepsi. */
export type IlSekmesi = IlKategori | null;

/** Kanvas: "merkeze_km 5 ve altıysa km yazmaz, yalnız ilçe". */
export const KM_ESIGI = 5;

/**
 * #777 KK1.2: il olmayan rehber şehri → il ve şehrin ilçeleri (KK2'de önce gelir). Rehberdeki her şehrin bir ile çözüldüğü
 * testte denetlenir (`icerik/yerler`, `icerik/geziler`); scripts/il-tablosu.mjs `BOLGELER` ile aynı (o da 4. yolda).
 */
export const REHBER_ILI: Readonly<Record<string, { il: string; ilceler: readonly string[] }>> = {
  kapadokya: { il: 'nevsehir', ilceler: ['Merkez', 'Ürgüp', 'Avanos', 'Derinkuyu', 'Gülşehir'] },
  safranbolu: { il: 'karabuk', ilceler: ['Safranbolu'] },
  amasra: { il: 'bartin', ilceler: ['Amasra'] },
  sapanca: { il: 'sakarya', ilceler: ['Sapanca'] },
};

/**
 * Seyahatin il listesi eşleşmesi: il slug'ı, il adı (KK3: il listesi başlıkları, "Muğla'da öne çıkanlar") ve (yalnız rehber
 * bölgesi ya da ilçe yolunda) önce gelecek ilçeler.
 */
export type IlEslesmesi = { slug: string; ad: string; ilceler: readonly string[] | null };

const eslesme = (slug: string, ilceler: readonly string[] | null): IlEslesmesi => ({ slug, ad: ILLER[slug] ?? slug, ilceler });

/**
 * #787 KK1: il belliyken ("Bodrum, Muğla", "Kemer, Antalya") etiketin kalan parçalarından o ilin ilçeleri; yoksa null.
 * Belirsiz ad (Kemer, Ortahisar) yalnız il bağlamında çözülür (`IL_BAGLAMLI_ILCE`).
 */
function ayniIlinIlceleri(parcalar: readonly string[], il: string): string[] | null {
  const ilceler = parcalar.flatMap((p) => {
    if (p === il) return [];
    if (ILCE_ILI[p]) return ILCE_ILI[p].il === il ? ILCE_ILI[p].ilceler : [];
    const baglamli = IL_BAGLAMLI_ILCE[p]?.[il];
    return baglamli ? [baglamli] : [];
  });
  return ilceler.length ? [...new Set(ilceler)] : null;
}

/**
 * #777 KK1: il listesinin anahtarı kendi verimizden (Google yok); ilk eşleşen kazanır:
 * 1. rehber şehrinin slug'ı bir il slug'ıysa o; 2. rehber şehri → il tablosu (`REHBER_ILI`); 3. `city_label`'ın virgülle
 * ayrılmış her parçası 81 il adıyla; 4. aynı parçalar ilçe → il tablosuyla (`ILCE_ILI`, icerik/iller'den üretilir; rehber
 * bölge adları da orada, rehber listesi yüklenmemişken "Kapadokya" da Nevşehir'i bulur; birden çok ilde geçen ilçe adı null).
 * Karşılaştırma BO slug kuralıyla (`slugUret`: "MUĞLA" = "Muğla" = "mugla", "İ" dahil). Eşleşme yoksa null (Google yedeği).
 */
export function ilEslesmesi(rehberSehir: { slug: string } | undefined, sehirAdi: string | null | undefined): IlEslesmesi | null {
  const rehber = rehberSehir?.slug;
  const parcalar = (sehirAdi ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length >= 2)
    .map(slugUret);
  // #787 KK1: il rehberinde de, etikette il adı yazılıysa ("Kadıköy, İstanbul") aynı ilin ilçesi önde. Yalnız ilçe yazılı
  // etiket ("Bodrum", Muğla rehberine yakınlıkla bağlı) #777 KK2 kararıyla il listesini olduğu gibi açar.
  if (rehber && ILLER[rehber]) return eslesme(rehber, parcalar.includes(rehber) ? ayniIlinIlceleri(parcalar, rehber) : null);
  if (rehber && REHBER_ILI[rehber]) return eslesme(REHBER_ILI[rehber].il, REHBER_ILI[rehber].ilceler);
  const il = parcalar.find((p) => ILLER[p]);
  if (il) return eslesme(il, ayniIlinIlceleri(parcalar, il));
  const ilce = parcalar.map((p) => ILCE_ILI[p]).find(Boolean);
  return ilce ? eslesme(ilce.il, ilce.ilceler) : null;
}

/** İl listesinin anahtarı (`ilEslesmesi` ile aynı kural; sihirbaz planı); eşleşme yoksa null. */
export function ilSlugu(rehberSehir: { slug: string } | undefined, sehirAdi: string | null | undefined): string | null {
  return ilEslesmesi(rehberSehir, sehirAdi)?.slug ?? null;
}

/**
 * #777 KK2: ilçe/bölge eşleşmesinde önce o ilçelerin yerleri, sonra ilin geri kalanı; her grupta `sira`. Dönen satırların
 * `sira`'sı görünen sıraya (1'den) yeniden verilir; sekmeler ve numaralar (Yer ekle v18 pinleri) bu sırayı izler. İl adıyla
 * eşleşmede (`ilceler` yok) liste olduğu gibi (yalnız `sira`) döner.
 */
export function ilceOnde<T extends Pick<IlYeri, 'ilce' | 'sira'>>(liste: readonly T[], ilceler: readonly string[] | null | undefined): T[] {
  if (!ilceler?.length) return [...liste];
  const onde = new Set(ilceler.map(slugUret));
  const grup = (y: T) => (y.ilce && onde.has(slugUret(y.ilce)) ? 0 : 1);
  return [...liste].sort((a, b) => grup(a) - grup(b) || a.sira - b.sira).map((y, i) => ({ ...y, sira: i + 1 }));
}

/** Kanvas sırası (BO `SUZGEC_SIRASI`); yalnız listede yeri olan kategoriler. */
export function doluKategoriler(liste: readonly Pick<IlYeri, 'kategori'>[]): IlKategori[] {
  const var_ = new Set(liste.map((y) => y.kategori));
  return SUZGEC_SIRASI.filter((k) => var_.has(k));
}

/** Seçili sekmeye göre süzer; sıra her zaman `sira`. */
export function sekmeyeGore<T extends Pick<IlYeri, 'kategori' | 'sira'>>(liste: readonly T[], sekme: IlSekmesi): T[] {
  return liste.filter((y) => !sekme || y.kategori === sekme).sort((a, b) => a.sira - b.sira);
}

export function kategoriAdi(k: IlKategori): string {
  return t(`ilOneri.kategori.${k}`);
}

/**
 * #1256: durağın türü — yer il listesindeyse listede görünen kategori ("Doğa"), değilse birincil tipin etiketi. İl listesinden
 * eklenen yerin `primary_type`'ı boştur; yalnız tipten okununca "Mekan" yazıyordu.
 */
export function durakTuru(primaryType: string | null | undefined, ilKategori: string | null | undefined): string {
  return ilKategori && (SUZGEC_SIRASI as readonly string[]).includes(ilKategori) ? kategoriAdi(ilKategori as IlKategori) : kategoriEtiketi(primaryType);
}

/** #1273 KK3: başka ilin listesinden gelen satır (yedek); il anahtarı alfabetik seçim için. */
export type YedekIlYeri = IlYeri & { il_slug?: string | null };

/**
 * #1273 KK3: durağın il listesi satırı (place_id → satır). Önce seyahatin ilinin listesi (`birincil`, liste sırasıyla ilk);
 * orada olmayan yer için diğer yayındaki listeler (`yedek`), il anahtarına göre alfabetik ilk, sonra `sira`. Sunucudaki
 * `paylasim_ozeti_govde` aynı sırayla seçer; paylaşım önizlemesi ile Plan aynı il satırını ve türü gösterir. Ad önceliği
 * farklı: Plan'da il listesi adı önce (KK4), paylaşımda rehber adı önce (KK1). Seyahatin ili sunucuda koordinattan,
 * istemcide rehber şehrinden bulunur; ikisi farklı ili gösterirse seçim ayrışabilir (bilinen sınır).
 */
export function ilYeriHaritasi(birincil: readonly IlYeri[] | undefined, yedek: readonly YedekIlYeri[] | undefined): ReadonlyMap<string, IlYeri> {
  const harita = new Map<string, IlYeri>();
  for (const y of birincil ?? []) if (y.place_id && !harita.has(y.place_id)) harita.set(y.place_id, y);
  const sirali = [...(yedek ?? [])].sort((a, b) => ((a.il_slug ?? '') < (b.il_slug ?? '') ? -1 : (a.il_slug ?? '') > (b.il_slug ?? '') ? 1 : a.sira - b.sira));
  for (const y of sirali) if (y.place_id && !harita.has(y.place_id)) harita.set(y.place_id, y);
  return harita;
}

/** Satırın alt satırı: "Doğa · Mudurnu · 31 km"; 5 km ve altında km yazmaz; ilçe yoksa atlanır. */
export function ilYeriAltSatiri(y: Pick<IlYeri, 'kategori' | 'ilce' | 'merkeze_km'>): string {
  const km = y.merkeze_km !== null && y.merkeze_km > KM_ESIGI ? t('ilOneri.km', { km: Math.round(y.merkeze_km) }) : null;
  return [kategoriAdi(y.kategori), y.ilce, km].filter(Boolean).join(' · ');
}

/** Listeye eklenebilir mi: Google kimliği ve konumu olmalı (plan kuşu uçuşu konumla hesaplanır). */
export function eklenebilir(y: IlYeri): y is IlYeri & { place_id: string; lat: number; lng: number } {
  return !!y.place_id && typeof y.lat === 'number' && typeof y.lng === 'number';
}

/** İl satırı → sihirbazın mekan kaydı (panel ve listeye ekleme). Puan yok (kendi içeriğimiz). */
export function ilYeriMekani(y: IlYeri, foto: string | null | undefined): OnerilenMekan | null {
  if (!eklenebilir(y)) return null;
  return { place_id: y.place_id, ad: y.ad, primary_type: y.primary_type, lat: y.lat, lng: y.lng, puan: null, puan_sayisi: null, foto_uri: foto ?? null, neden: 'rehber', dakika: varsayilanDakika(y.primary_type) };
}

/**
 * #1144: listeye eklenecek kayıt. Konumu boş il satırı (OSM'siz, Google konumu henüz dolmamış: #973'te Bolu'da 48 satırın
 * 26'sı) satırda "+ Ekle" ile görünür ama `ilYeriMekani` null döndüğü için dokunuş hiçbir şey yapmıyordu. #1151 KK1: konum
 * Yer ekle ile aynı yardımcıdan (`ilYeriKonumu`): ortak hafif önbellek (yoksa places-light, temel alanlar; aynı yer için ikinci
 * istek yok); KK3: satırın tipi boşsa Google'ın birincil tipi. #1151 KK2: adına dokunuşta (mekan paneli) da bu kayıt. Kimliksiz
 * satır ya da konum alınamazsa null (çağıran hata gösterir). Konum yalnız eklenen kayda yazılır (`places`, PRD §7: ≤ 30 gün).
 */
export async function ilYeriEklemeMekani(
  y: IlYeri,
  getir: (id: string) => Promise<Record<string, HafifYer>> = (id) => hafifOnbellek.getirHepsi([id]),
): Promise<OnerilenMekan | null> {
  const k = await ilYeriKonumu(y, async (id) => (await getir(id))[id]);
  return k ? ilYeriMekani({ ...y, lat: k.lat, lng: k.lng, primary_type: k.primary_type }, null) : null;
}

/**
 * #401 KK6: il satırı ya da Google satırı (sihirbaz kaydı) → Keşfet'in hafif yeri (listeye ekleme ve panel başlığı). Puan
 * yalnız Google satırında vardır; ad ve puan yalnız bellekte (PRD §7).
 */
export function mekanHafifi(m: OnerilenMekan): HafifYer {
  return { place_id: m.place_id, ad: m.ad, lat: m.lat, lng: m.lng, primary_type: m.primary_type, tz: null, puan: m.puan, puan_sayisi: m.puan_sayisi, acik: null, ulke_kodu: null, foto_uri: m.foto_uri };
}

/** #401 KK6 (`Ekran07cIlOnerileri` C): Yer ekle haritasında il listesinin seçili sekmesi — yalnız eklenebilir (kimlikli, konumlu) yerler. */
export function ilHaritaYerleri(liste: readonly IlYeri[], sekme: IlSekmesi): HafifYer[] {
  return sekmeyeGore(liste, sekme).flatMap((y) => {
    const m = ilYeriMekani(y, null);
    return m ? [mekanHafifi(m)] : [];
  });
}

/** #401 KK6: il adı bulunma ekiyle ("Bolu'da"); ek bulunamazsa adın kendisi. */
export function ilBulunma(ad: string): string {
  const temiz = ad.split(',')[0].trim();
  return bulunmaEkli(temiz) ?? temiz;
}

/** "Yakındaki diğer yerler": sekmenin Google yakın arama kümesi (Edge Function CIP_TIPLERI anahtarı). */
export const YAKIN_CIP: Record<IlKategori | 'hepsi', OneriCipi> = {
  hepsi: 'gormen',
  doga: 'park',
  yemek: 'yemek',
  tatli_kahve: 'kafe',
  muze: 'muze',
  tarih: 'turistik_tarihi',
  carsi: 'alisveris',
  aktivite: 'park',
  manzara: 'manzara',
};

/** Google sonuçlarından il listesinde olanlar ve konaklama çıkar; popülerlik sırası. */
export function yakindakiDigerleri(google: readonly HafifYer[], ilPlaceIdleri: ReadonlySet<string>): HafifYer[] {
  return oneriSirala(google.filter((y) => !ilPlaceIdleri.has(y.place_id) && !konaklamaMi(y.primary_type)));
}

/** Google satırının alt satırı: "Park · ★ 4,5 · 3 km" (seyahat merkezine kuş uçuşu; ad ve puan saklanmaz). */
export function googleAltSatiri(y: Pick<HafifYer, 'primary_type' | 'puan' | 'lat' | 'lng'>, merkez: { lat: number; lng: number } | null): string {
  const puan = puanMetni(y.puan);
  const km = merkez ? t('ilOneri.km', { km: Math.max(1, Math.round(mesafeM(merkez, y) / 1000)) }) : null;
  return [kategoriEtiketi(y.primary_type), puan ? `★ ${puan}` : null, km].filter(Boolean).join(' · ');
}

const GUN_MS = 24 * 60 * 60 * 1000;
// #1285 KK14: `foto_url` / `foto_atif` yalnız onaylı kendi fotoğrafımız ve atfı (#1318); RLS'te tablo düzeyinde okunur (yayındaki görünür satır).
const ALANLAR = 'id, sira, ad, kategori, ilce, merkeze_km, neden, place_id, primary_type, lat, lng, foto_url, foto_atif';

/**
 * Yayındaki il listesinin görünür satırları, `sira` ile; ilçe/bölge eşleşmesinde önce o ilçeler (#777 KK2, `ilceOnde`). RLS
 * anonim ve kullanıcıya zaten yalnız bunları okutur; yönetici taslağı da okuyabildiği için yayın ve görünürlük burada da süzülür
 * (Ece uygulamada taslağı görmez). Ham liste il slug'ıyla önbellekte; sıralama `select`te (istek yok).
 */
export function useIlYerleri(eslesme: IlEslesmesi | null) {
  const slug = eslesme?.slug ?? null;
  const ondeAnahtar = (eslesme?.ilceler ?? []).join('|');
  const select = useCallback((liste: IlYeri[]) => ilceOnde(liste, ondeAnahtar ? ondeAnahtar.split('|') : null), [ondeAnahtar]);
  return useQuery({
    queryKey: ['il-yerleri', slug],
    enabled: !!slug,
    staleTime: 60 * 60 * 1000,
    // Liste yoksa ya da alınamazsa Keşfet bugünkü akışa (Google şehir listesi) geçer; uzun yeniden denemeler onu geciktirmesin.
    retry: birKezDene,
    select,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('il_oneriler')
        .select(`${ALANLAR}, il_listeleri!inner(yayinda)`)
        .eq('il_slug', slug!)
        .eq('gorunur', true)
        .eq('il_listeleri.yayinda', true)
        .order('sira');
      if (error) throw error;
      return ((data ?? []) as (IlYeri & { il_listeleri?: unknown })[]).map(({ il_listeleri: _l, ...y }) => y as IlYeri);
    },
  });
}

/**
 * #1273 KK3: seyahatin ilinin listesinde olmayan durak yerlerinin diğer yayındaki listelerdeki satırları (yedek; kendi
 * veritabanımız, Google'a gidilmez). RLS zaten yalnız yayındaki listenin görünür satırını okutur; yönetici taslağı da
 * okuyabildiği için burada da süzülür. İl anahtarı alfabetik, sonra `sira` (`ilYeriHaritasi` ilkini seçer).
 */
export function useYedekIlYerleri(placeIdleri: readonly string[], etkin: boolean) {
  const ids = [...new Set(placeIdleri)].sort();
  return useQuery({
    queryKey: ['il-yerleri-yedek', ids.join(',')],
    enabled: etkin && ids.length > 0,
    // Durak eklenince anahtar değişir; yanıt gelene kadar önceki yedek kalsın (tür bir kez Google etiketine dönmesin).
    placeholderData: (onceki) => onceki,
    staleTime: 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('il_oneriler')
        .select(`il_slug, ${ALANLAR}, il_listeleri!inner(yayinda)`)
        .in('place_id', ids)
        .eq('gorunur', true)
        .eq('il_listeleri.yayinda', true)
        .order('il_slug')
        .order('sira');
      if (error) throw error;
      return ((data ?? []) as (YedekIlYeri & { il_listeleri?: unknown })[]).map(({ il_listeleri: _l, ...y }) => y as YedekIlYeri);
    },
  });
}

/**
 * Satır fotoğrafları: ortak önbellekten yalnız fotoğraf (Pro foto maskesi, 12'lik parçalar, aynı kimlik oturumda bir kez).
 * Ekran yalnız görünen ilk satırların kimliklerini verir; kaydırdıkça sınır büyür.
 */
export function useIlFotolari(placeIdleri: readonly string[]) {
  const ids = [...new Set(placeIdleri)].sort();
  return useQuery({
    queryKey: ['il-fotolari', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: GUN_MS,
    retry: birKezDene,
    placeholderData: (onceki) => onceki,
    queryFn: async () => {
      const k = await hafifOnbellek.getirHepsi(ids, ['foto']).catch(() => ({}) as Record<string, HafifYer>);
      return Object.fromEntries(ids.map((id) => [id, k[id]?.foto_uri ?? null])) as Record<string, string | null>;
    },
  });
}
